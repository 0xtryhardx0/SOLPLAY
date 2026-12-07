// SolPlay Protocol — Live Devnet Telemetry & Tipster Leaderboard API
// Endpoint: GET /api/telemetry
//
// Security controls:
// - Strict CORS origin allow-list (no wildcard '*')
// - GET / OPTIONS method allow-list
// - Per-IP in-memory rate limiter (TODO(security): back with Redis/Upstash in prod)
// - Supabase credentials read strictly from environment variables (no hardcoded keys)
// - TODO(security): For Mainnet production, restrict Supabase RLS policies and route
//   all balance/wager writes through authenticated server-side RPCs.

const ALLOWED_ORIGINS = new Set([
  'https://solplay-delta.vercel.app',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
]);

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 60;
const rateBuckets = new Map();

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const prev = rateBuckets.get(ip) || [];
  const recent = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(ip, recent);
  return true;
}

function applySecurityHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
}

function maskWallet(addr) {
  if (!addr || typeof addr !== 'string' || addr.length < 10) return 'Unknown';
  return `${addr.slice(0, 4)}...${addr.slice(-4)}`;
}

async function fetchSupabaseJson(baseUrl, anonKey, pathAndQuery, signal) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const resp = await fetch(`${cleanBase}/rest/v1/${pathAndQuery}`, {
    method: 'GET',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      Accept: 'application/json'
    },
    signal
  });
  if (!resp.ok) {
    throw new Error(`Supabase REST status ${resp.status}`);
  }
  return resp.json();
}

function aggregateTipsters(wagers) {
  const byWallet = new Map();
  const copiesByCreator = new Map();

  for (const w of wagers) {
    if (w.copy_creator) {
      copiesByCreator.set(w.copy_creator, (copiesByCreator.get(w.copy_creator) || 0) + 1);
    }
    const wallet = w.user_wallet;
    if (!wallet) continue;
    let entry = byWallet.get(wallet);
    if (!entry) {
      entry = {
        wallet,
        wagersCount: 0,
        winsCount: 0,
        settledCount: 0,
        stakedSol: 0,
        netProfitSol: 0
      };
      byWallet.set(wallet, entry);
    }
    const amt = Number(w.amount_lamports || 0) / 1e9;
    const payout = Number(w.potential_payout_lamports || 0) / 1e9;
    entry.wagersCount += 1;
    entry.stakedSol += amt;

    if (w.status === 'WON' || w.status === 'CASHED_OUT') {
      entry.settledCount += 1;
      entry.winsCount += 1;
      entry.netProfitSol += Math.max(0, payout - amt);
    } else if (w.status === 'LOST') {
      entry.settledCount += 1;
      entry.netProfitSol -= amt;
    }
  }

  const list = [];
  for (const [wallet, entry] of byWallet.entries()) {
    const winRatePct = entry.settledCount > 0 ? Number(((entry.winsCount / entry.settledCount) * 100).toFixed(1)) : 0;
    list.push({
      walletMasked: maskWallet(wallet),
      wagersCount: entry.wagersCount,
      winRatePct,
      netProfitSol: Number(entry.netProfitSol.toFixed(4)),
      copiesGenerated: copiesByCreator.get(wallet) || 0
    });
  }

  list.sort((a, b) => {
    if (b.netProfitSol !== a.netProfitSol) return b.netProfitSol - a.netProfitSol;
    if (b.copiesGenerated !== a.copiesGenerated) return b.copiesGenerated - a.copiesGenerated;
    return b.winRatePct - a.winRatePct;
  });

  return list.slice(0, 10);
}

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!checkRateLimit(getClientIp(req))) {
    return res.status(429).json({ error: 'Rate limit exceeded. Try again shortly.' });
  }

  const supabaseUrl = process.env.SOLPLAY_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SOLPLAY_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(200).json({
      ok: true,
      network: 'solana-devnet',
      programId: '84AVToEkDwsMXNh77n156DYHaWJa2zVqi8han3qqVdAk',
      dataSource: 'unavailable_fallback',
      uniqueWallets: 0,
      totalWagers: 0,
      totalVolumeSol: 0,
      clonedWagersCount: 0,
      topTipsters: [],
      note: 'Configure SOLPLAY_SUPABASE_URL and SOLPLAY_SUPABASE_ANON_KEY env vars for live Devnet DB telemetry.'
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const [users, wagers] = await Promise.all([
      fetchSupabaseJson(supabaseUrl, supabaseAnonKey, 'users?select=wallet_address&limit=5000', controller.signal),
      fetchSupabaseJson(
        supabaseUrl,
        supabaseAnonKey,
        'wagers?select=user_wallet,amount_lamports,potential_payout_lamports,status,copy_creator&order=created_at.desc&limit=5000',
        controller.signal
      )
    ]);

    const safeUsers = Array.isArray(users) ? users : [];
    const safeWagers = Array.isArray(wagers) ? wagers : [];
    const totalVolumeLamports = safeWagers.reduce((acc, w) => acc + Number(w.amount_lamports || 0), 0);
    const clonedWagersCount = safeWagers.filter((w) => Boolean(w.copy_creator)).length;

    return res.status(200).json({
      ok: true,
      network: 'solana-devnet',
      programId: '84AVToEkDwsMXNh77n156DYHaWJa2zVqi8han3qqVdAk',
      dataSource: 'supabase_live',
      uniqueWallets: safeUsers.length,
      totalWagers: safeWagers.length,
      totalVolumeSol: Number((totalVolumeLamports / 1e9).toFixed(4)),
      clonedWagersCount,
      topTipsters: aggregateTipsters(safeWagers),
      fetchedAt: new Date().toISOString()
    });
  } catch (err) {
    console.warn('[SolPlay Telemetry] Live DB unavailable:', err?.name || 'error');
    return res.status(200).json({
      ok: true,
      network: 'solana-devnet',
      programId: '84AVToEkDwsMXNh77n156DYHaWJa2zVqi8han3qqVdAk',
      dataSource: 'unavailable_fallback',
      uniqueWallets: 0,
      totalWagers: 0,
      totalVolumeSol: 0,
      clonedWagersCount: 0,
      topTipsters: [],
      note: 'Telemetry service temporarily unreachable; showing honest fallback state.'
    });
  } finally {
    clearTimeout(timer);
  }
};

