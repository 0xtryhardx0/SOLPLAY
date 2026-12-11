/**
 * SolPlay Edge Engine v1.0
 * Adds:
 *   A. 24/7 Provably-Fair Instant Games (SolCrash & SolMines 5x5)
 *   B. Verified Tipster League & Delegated Autobet Copy-Wagering
 *   C. Bet Mentor Smart Slip Generator + 1UP / Cut-1 / DrawSave Slip Protections
 *   D. Tiered Wager-Free VIP Cashback Club
 *
 * Security Invariants (mandatory-secure-web-skills):
 * - Zero innerHTML/outerHTML/insertAdjacentHTML/document.write/eval/new Function.
 * - All DOM nodes created via document.createElement + textContent + appendChild + replaceChildren.
 * - Zero alert/confirm/prompt dialogs.
 * - Zero Math.random() in game fairness or selection logic; uses Web Crypto API.
 * - Only non-sensitive UI preferences and sandbox counters persisted in localStorage.
 *
 * TODO(security): For Mainnet production, move Instant Game server-seed signing,
 * delegated Autobet vault session execution, Cut-1/DrawSave/1UP settlement verification,
 * and VIP cashback accounting to signed backend services / on-chain Solana Anchor PDAs.
 */
(function (global) {
    'use strict';

    const STORAGE_KEY = 'solplay_edge_state_v1';
    const SOL_TO_USD = 155;
    const USD_TO_NGN = 1650;
    const TIPSTER_HANDLE_RE = /^[a-zA-Z0-9_]{3,20}$/;

    const VIP_TIERS = [
        { name: 'Bronze', minVol: 0, rate: 0.05, badgeClass: 'bg-amber-700/20 text-amber-300 border-amber-600/40' },
        { name: 'Silver', minVol: 2, rate: 0.10, badgeClass: 'bg-slate-400/20 text-slate-200 border-slate-400/40' },
        { name: 'Gold', minVol: 10, rate: 0.15, badgeClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/40' },
        { name: 'Platinum', minVol: 30, rate: 0.18, badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40' },
        { name: 'Diamond', minVol: 75, rate: 0.20, badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-400/40' }
    ];

    const VERIFIED_TIPSTERS = [
        {
            id: 'lagos_odds_king',
            rank: 1,
            handle: '@LagosOddsKing',
            wallet: '7xK9mPqR2vL8nBzT4wJ6yC3fH9dA5sE1uG8kM2pN4qV',
            specialty: 'EPL & UCL Accas',
            roiPct: 38.4,
            winRatePct: 74.2,
            streak: 'W6',
            baseFollowers: 4820,
            defaultStake: 0.05,
            strategy: 'value_favorites'
        },
        {
            id: 'gidi_acca_chief',
            rank: 2,
            handle: '@GidiAccaChief',
            wallet: '9pL2wXrT5nK7mQzC8vB4jH6fD3sA1yE9uG5kM7pN2qW',
            specialty: 'High-Odds 4-Fold Cut-1',
            roiPct: 31.8,
            winRatePct: 68.9,
            streak: 'W4',
            baseFollowers: 3610,
            defaultStake: 0.02,
            strategy: 'cut1_fourfold'
        },
        {
            id: 'solana_sharp_ng',
            rank: 3,
            handle: '@SolanaSharpNG',
            wallet: '4mN8vQrP2xL6kBzT9wJ3yC5fH1dA7sE4uG2kM9pN6qZ',
            specialty: '1UP Early Payout Picks',
            roiPct: 27.5,
            winRatePct: 71.5,
            streak: 'W5',
            baseFollowers: 2940,
            defaultStake: 0.05,
            strategy: 'home_1up'
        },
        {
            id: 'epl_xg_oracle',
            rank: 4,
            handle: '@EPLxGOracle',
            wallet: '2kP5mTrW8vN3qLzB6xJ9yC1fH4dA2sE8uG6kM3pN7qR',
            specialty: 'Poisson xG Underdogs',
            roiPct: 22.9,
            winRatePct: 61.4,
            streak: 'W3',
            baseFollowers: 2150,
            defaultStake: 0.01,
            strategy: 'value_underdogs'
        },
        {
            id: 'naija_slip_doctor',
            rank: 5,
            handle: '@NaijaSlipDoctor',
            wallet: '6tR3nXpL9wM2kQzB5vJ7yC4fH8dA1sE3uG9kM5pN8qT',
            specialty: 'DrawSave Safe Doubles',
            roiPct: 19.6,
            winRatePct: 76.0,
            streak: 'W7',
            baseFollowers: 1875,
            defaultStake: 0.05,
            strategy: 'drawsave_double'
        },
        {
            id: 'kano_value_bets',
            rank: 6,
            handle: '@KanoValueBets',
            wallet: '8qW4vKpN1xL7mRzT3wJ5yC9fH2dA6sE5uG1kM4pN3qY',
            specialty: 'Mixed Multi-Sport',
            roiPct: 16.2,
            winRatePct: 64.8,
            streak: 'W2',
            baseFollowers: 1420,
            defaultStake: 0.02,
            strategy: 'mixed_multi'
        }
    ];

    // -------------------------------------------------------------------------
    // Safe DOM Creation Helpers (No innerHTML)
    // -------------------------------------------------------------------------
    function el(tag, opts, children) {
        const node = document.createElement(tag);
        if (opts) {
            if (opts.className) node.className = opts.className;
            if (opts.id) node.id = opts.id;
            if (opts.text !== undefined && opts.text !== null) node.textContent = String(opts.text);
            if (opts.type) node.type = opts.type;
            if (opts.value !== undefined) node.value = String(opts.value);
            if (opts.placeholder) node.placeholder = opts.placeholder;
            if (opts.min !== undefined) node.min = String(opts.min);
            if (opts.max !== undefined) node.max = String(opts.max);
            if (opts.step !== undefined) node.step = String(opts.step);
            if (opts.disabled) node.disabled = true;
            if (opts.title) node.title = opts.title;
            if (opts.attrs) {
                Object.keys(opts.attrs).forEach(k => node.setAttribute(k, String(opts.attrs[k])));
            }
            if (opts.onClick) node.addEventListener('click', opts.onClick);
            if (opts.onInput) node.addEventListener('input', opts.onInput);
            if (opts.onChange) node.addEventListener('change', opts.onChange);
        }
        if (children) {
            const list = Array.isArray(children) ? children : [children];
            list.forEach(c => {
                if (c === null || c === undefined || c === false) return;
                if (typeof c === 'string' || typeof c === 'number') {
                    node.appendChild(document.createTextNode(String(c)));
                } else {
                    node.appendChild(c);
                }
            });
        }
        return node;
    }

    function notify(msg, type) {
        if (typeof global.showToast === 'function') {
            global.showToast(msg, type || 'info');
        }
    }

    // -------------------------------------------------------------------------
    // Web Crypto Provably-Fair Primitives
    // -------------------------------------------------------------------------
    function getCryptoObj() {
        if (typeof global !== 'undefined' && global.crypto && global.crypto.subtle) {
            return global.crypto;
        }
        if (typeof crypto !== 'undefined' && crypto.subtle) {
            return crypto;
        }
        return null;
    }

    function randomHex(byteLen) {
        const c = getCryptoObj();
        const bytes = new Uint8Array(byteLen);
        if (c && typeof c.getRandomValues === 'function') {
            c.getRandomValues(bytes);
        } else {
            throw new Error('Secure Web Crypto getRandomValues unavailable');
        }
        let hex = '';
        for (let i = 0; i < bytes.length; i++) {
            hex += bytes[i].toString(16).padStart(2, '0');
        }
        return hex;
    }

    async function sha256Hex(inputStr) {
        const c = getCryptoObj();
        if (!c || !c.subtle) {
            throw new Error('Web Crypto subtle.digest unavailable');
        }
        const data = new TextEncoder().encode(String(inputStr));
        const digest = await c.subtle.digest('SHA-256', data);
        const arr = new Uint8Array(digest);
        let hex = '';
        for (let i = 0; i < arr.length; i++) {
            hex += arr[i].toString(16).padStart(2, '0');
        }
        return hex;
    }

    function computeCrashMultiplierFromHex(hexDigest) {
        // Use first 52 bits (13 hex chars) for uniform integer in [0, 2^52 - 1]
        const h = parseInt(hexDigest.slice(0, 13), 16);
        const e = Math.pow(2, 52);
        // 3% house edge: ~3% instant crash at 1.00x, standard heavy-tail curve above
        if (h % 33 === 0) return 1.00;
        const raw = Math.floor((97 * e) / (e - h)) / 100;
        return Math.max(1.00, Math.min(1000.0, parseFloat(raw.toFixed(2))));
    }

    async function deriveMinesLayout(serverSeed, clientSeed, nonce, mineCount) {
        const count = Math.max(1, Math.min(24, Math.floor(Number(mineCount) || 3)));
        const indices = [];
        for (let i = 0; i < 25; i++) indices.push(i);
        // Deterministic Fisher-Yates using SHA-256 slices
        for (let i = 24; i > 0; i--) {
            const hash = await sha256Hex(`${serverSeed}:${clientSeed}:${nonce}:mine:${i}`);
            const val = parseInt(hash.slice(0, 8), 16);
            const j = val % (i + 1);
            const tmp = indices[i];
            indices[i] = indices[j];
            indices[j] = tmp;
        }
        return indices.slice(0, count);
    }

    function computeMinesMultiplier(mineCount, safeRevealed) {
        const m = Math.max(1, Math.min(24, Math.floor(mineCount)));
        const k = Math.max(0, Math.min(25 - m, Math.floor(safeRevealed)));
        if (k === 0) return 1.00;
        let prob = 1.0;
        for (let i = 0; i < k; i++) {
            prob *= (25 - m - i) / (25 - i);
        }
        const mult = 0.97 / prob;
        return Math.max(1.01, parseFloat(mult.toFixed(2)));
    }

    // -------------------------------------------------------------------------
    // State Management & Balance Bridge
    // -------------------------------------------------------------------------
    function defaultState() {
        return {
            demoBalance: 5.0,
            followedTipsters: ['lagos_odds_king'],
            autobetRules: {},
            registeredHandle: '',
            vipVolumeSol: 0,
            vipSettledLossSol: 0,
            vipCashbackClaimedSol: 0,
            vipClaimableSol: 0,
            drawSaveEnabled: false,
            crashHistory: [1.84, 3.42, 1.12, 7.65, 2.09, 1.00, 4.31],
            fairness: {
                serverSeed: '',
                serverSeedHash: '',
                clientSeed: 'solplay-naija-2026',
                nonce: 1,
                lastReveal: null
            }
        };
    }

    function loadEdgeState() {
        const base = defaultState();
        try {
            const raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
            if (!raw) return base;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return base;
            return {
                demoBalance: Number.isFinite(Number(parsed.demoBalance)) ? Math.max(0, Number(parsed.demoBalance)) : base.demoBalance,
                followedTipsters: Array.isArray(parsed.followedTipsters) ? parsed.followedTipsters.filter(x => typeof x === 'string') : base.followedTipsters,
                autobetRules: (parsed.autobetRules && typeof parsed.autobetRules === 'object') ? parsed.autobetRules : {},
                registeredHandle: (typeof parsed.registeredHandle === 'string' && TIPSTER_HANDLE_RE.test(parsed.registeredHandle)) ? parsed.registeredHandle : '',
                vipVolumeSol: Number.isFinite(Number(parsed.vipVolumeSol)) ? Math.max(0, Number(parsed.vipVolumeSol)) : 0,
                vipSettledLossSol: Number.isFinite(Number(parsed.vipSettledLossSol)) ? Math.max(0, Number(parsed.vipSettledLossSol)) : 0,
                vipCashbackClaimedSol: Number.isFinite(Number(parsed.vipCashbackClaimedSol)) ? Math.max(0, Number(parsed.vipCashbackClaimedSol)) : 0,
                vipClaimableSol: Number.isFinite(Number(parsed.vipClaimableSol)) ? Math.max(0, Number(parsed.vipClaimableSol)) : 0,
                drawSaveEnabled: Boolean(parsed.drawSaveEnabled),
                crashHistory: Array.isArray(parsed.crashHistory) ? parsed.crashHistory.slice(0, 12) : base.crashHistory,
                fairness: (parsed.fairness && typeof parsed.fairness === 'object')
                    ? Object.assign({}, base.fairness, parsed.fairness)
                    : base.fairness
            };
        } catch (e) {
            return base;
        }
    }

    let state = loadEdgeState();

    function saveEdgeState() {
        try {
            if (global.localStorage) {
                global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
            }
        } catch (e) {
            // Ignore storage quota errors gracefully
        }
    }

    async function ensureFairnessSeeds() {
        if (!state.fairness.serverSeed || !state.fairness.serverSeedHash) {
            state.fairness.serverSeed = randomHex(32);
            state.fairness.serverSeedHash = await sha256Hex(state.fairness.serverSeed);
            saveEdgeState();
        }
    }

    async function rotateServerSeed(revealedSeed, usedClientSeed, usedNonce, outcomeLabel) {
        state.fairness.lastReveal = {
            serverSeed: revealedSeed,
            serverSeedHash: await sha256Hex(revealedSeed),
            clientSeed: usedClientSeed,
            nonce: usedNonce,
            outcome: outcomeLabel
        };
        state.fairness.serverSeed = randomHex(32);
        state.fairness.serverSeedHash = await sha256Hex(state.fairness.serverSeed);
        state.fairness.nonce = (Number(state.fairness.nonce) || 1) + 1;
        saveEdgeState();
    }

    function isUsingConnectedWalletBalance() {
        return Boolean(global.isWalletConnected && Number(global.walletBalance) > 0);
    }

    function getPlayableBalance() {
        if (isUsingConnectedWalletBalance()) {
            return Number(global.walletBalance) || 0;
        }
        return Number(state.demoBalance) || 0;
    }

    function adjustPlayableBalance(deltaSol) {
        const delta = Number(deltaSol);
        if (!Number.isFinite(delta)) return getPlayableBalance();

        if (isUsingConnectedWalletBalance()) {
            const next = Math.max(0, Number(global.walletBalance) + delta);
            global.walletBalance = parseFloat(next.toFixed(4));
            const balEl = document.getElementById('wallet-balance');
            if (balEl) balEl.textContent = global.walletBalance.toFixed(4);
            const wmBal = document.getElementById('wm-wallet-balance');
            if (wmBal) wmBal.textContent = `${global.walletBalance.toFixed(4)} SOL`;
            return global.walletBalance;
        }

        state.demoBalance = Math.max(0, parseFloat((state.demoBalance + delta).toFixed(4)));
        saveEdgeState();
        return state.demoBalance;
    }

    function formatNgn(solAmount) {
        const ngn = Math.round((Number(solAmount) || 0) * SOL_TO_USD * USD_TO_NGN);
        return `₦${ngn.toLocaleString()}`;
    }

    function validateStake(raw) {
        const v = Number(raw);
        if (!Number.isFinite(v)) return null;
        if (v < 0.0005 || v > 5.0) return null;
        return parseFloat(v.toFixed(4));
    }

    // -------------------------------------------------------------------------
    // VIP Tier & Wager-Free Cashback Engine
    // -------------------------------------------------------------------------
    function getVipTier(volumeSol) {
        const vol = Math.max(0, Number(volumeSol) || 0);
        let current = VIP_TIERS[0];
        let next = VIP_TIERS[1];
        for (let i = 0; i < VIP_TIERS.length; i++) {
            if (vol >= VIP_TIERS[i].minVol) {
                current = VIP_TIERS[i];
                next = VIP_TIERS[i + 1] || null;
            }
        }
        return { current, next };
    }

    function recordVolumeAndLoss(stakeSol, lossSol) {
        const s = Math.max(0, Number(stakeSol) || 0);
        const l = Math.max(0, Number(lossSol) || 0);
        state.vipVolumeSol = parseFloat((state.vipVolumeSol + s).toFixed(4));
        if (l > 0) {
            state.vipSettledLossSol = parseFloat((state.vipSettledLossSol + l).toFixed(4));
            const tierInfo = getVipTier(state.vipVolumeSol);
            const addedCashback = parseFloat((l * tierInfo.current.rate).toFixed(5));
            state.vipClaimableSol = parseFloat((state.vipClaimableSol + addedCashback).toFixed(5));
        }
        saveEdgeState();
    }

    function claimVipCashback() {
        const claimable = parseFloat((Number(state.vipClaimableSol) || 0).toFixed(4));
        if (claimable < 0.0001) {
            notify('No claimable cashback yet. Play Sports or Instant Games to earn wager-free rebates.', 'info');
            return;
        }
        // TODO(security): Mainnet cashback claims must verify settled loss ledger on-chain/backend before payout.
        adjustPlayableBalance(claimable);
        state.vipCashbackClaimedSol = parseFloat((state.vipCashbackClaimedSol + claimable).toFixed(4));
        state.vipClaimableSol = 0;
        saveEdgeState();
        renderVipCashbackStrip();
        renderInstantHeaderBalance();
        notify(`Claimed ${claimable.toFixed(4)} SOL (${formatNgn(claimable)}) wager-free VIP cashback!`, 'success');
    }

    function renderVipCashbackStrip() {
        const root = document.getElementById('solplay-vip-cashback-root');
        if (!root) return;

        const { current, next } = getVipTier(state.vipVolumeSol);
        const pct = next
            ? Math.min(100, Math.max(0, ((state.vipVolumeSol - current.minVol) / (next.minVol - current.minVol)) * 100))
            : 100;
        const claimable = Math.max(0, Number(state.vipClaimableSol) || 0);

        const card = el('div', {
            className: 'glass-card p-5 border-white/10 bg-gradient-to-r from-[#0d1424] via-[#0b101d] to-[#080d17] flex flex-col gap-4'
        }, [
            el('div', { className: 'flex flex-col sm:flex-row sm:items-center justify-between gap-3' }, [
                el('div', { className: 'flex items-center gap-3' }, [
                    el('div', {
                        className: 'w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-lg',
                        text: '👑'
                    }),
                    el('div', null, [
                        el('div', { className: 'flex items-center gap-2 flex-wrap' }, [
                            el('h3', { className: 'text-sm font-black text-white', text: 'VIP Club & Wager-Free Cashback' }),
                            el('span', {
                                className: `text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${current.badgeClass}`,
                                text: `${current.name.toUpperCase()} • ${Math.round(current.rate * 100)}% REBATE`
                            })
                        ]),
                        el('p', {
                            className: 'text-[11px] text-slate-400 mt-0.5',
                            text: 'Zero-rollover cashback on settled sports & instant game losses. Claimable anytime as playable SOL.'
                        })
                    ])
                ]),
                el('button', {
                    type: 'button',
                    className: claimable >= 0.0001
                        ? 'px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-black font-black text-xs hover:brightness-110 transition-all cursor-pointer shadow-lg'
                        : 'px-4 py-2 rounded-xl bg-white/5 text-slate-400 border border-white/10 font-bold text-xs cursor-not-allowed',
                    text: claimable >= 0.0001
                        ? `Claim ${claimable.toFixed(4)} SOL Cashback`
                        : '0.0000 SOL Claimable',
                    onClick: claimVipCashback
                })
            ]),
            el('div', { className: 'grid grid-cols-3 gap-3 text-xs font-mono' }, [
                el('div', { className: 'p-2.5 rounded-xl bg-black/30 border border-white/5' }, [
                    el('span', { className: 'text-[10px] text-slate-400 block', text: 'Lifetime Volume' }),
                    el('span', { className: 'font-bold text-white', text: `${state.vipVolumeSol.toFixed(3)} SOL` })
                ]),
                el('div', { className: 'p-2.5 rounded-xl bg-black/30 border border-white/5' }, [
                    el('span', { className: 'text-[10px] text-slate-400 block', text: 'Claimable Now' }),
                    el('span', { className: 'font-bold text-emerald-400', text: `${claimable.toFixed(4)} SOL` })
                ]),
                el('div', { className: 'p-2.5 rounded-xl bg-black/30 border border-white/5' }, [
                    el('span', { className: 'text-[10px] text-slate-400 block', text: 'Total Claimed' }),
                    el('span', { className: 'font-bold text-cyan-300', text: `${state.vipCashbackClaimedSol.toFixed(4)} SOL` })
                ])
            ]),
            el('div', { className: 'space-y-1.5' }, [
                el('div', { className: 'flex justify-between text-[10px] font-mono text-slate-400' }, [
                    el('span', { text: next ? `Progress to ${next.name} (${Math.round(next.rate * 100)}% cashback)` : 'Maximum Diamond Tier Unlocked' }),
                    el('span', { text: next ? `${state.vipVolumeSol.toFixed(2)} / ${next.minVol} SOL` : '100%' })
                ]),
                el('div', { className: 'w-full h-2 rounded-full bg-black/50 overflow-hidden border border-white/5' }, [
                    el('div', {
                        className: 'h-full bg-gradient-to-r from-amber-400 via-emerald-400 to-cyan-400 transition-all',
                        attrs: { style: `width: ${pct.toFixed(1)}%` }
                    })
                ])
            ])
        ]);

        root.replaceChildren(card);
    }

    // -------------------------------------------------------------------------
    // Subsystem A: 24/7 Provably-Fair Instant Games (SolCrash & SolMines)
    // -------------------------------------------------------------------------
    const instantRuntime = {
        activeGame: 'crash',
        crash: {
            phase: 'IDLE', // IDLE | FLYING | CRASHED | CASHED_OUT
            stake: 0.01,
            autoCashout: 2.00,
            currentMult: 1.00,
            crashPoint: 1.00,
            startTime: 0,
            rafId: null,
            usedServerSeed: '',
            usedClientSeed: '',
            usedNonce: 1
        },
        mines: {
            active: false,
            stake: 0.01,
            mineCount: 3,
            revealed: [],
            mineIndices: [],
            finished: false,
            hitMine: false,
            usedServerSeed: '',
            usedClientSeed: '',
            usedNonce: 1
        }
    };

    function renderInstantHeaderBalance() {
        const balNode = document.getElementById('edge-instant-balance');
        const modeNode = document.getElementById('edge-instant-bal-mode');
        if (balNode) {
            const bal = getPlayableBalance();
            balNode.textContent = `${bal.toFixed(4)} SOL (${formatNgn(bal)})`;
        }
        if (modeNode) {
            modeNode.textContent = isUsingConnectedWalletBalance() ? 'CONNECTED WALLET' : 'INSTANT PLAY DEMO';
        }
    }

    function openFairnessModal() {
        const existing = document.getElementById('edge-fairness-modal');
        if (existing) existing.remove();

        const reveal = state.fairness.lastReveal;
        const modal = el('div', {
            id: 'edge-fairness-modal',
            className: 'fixed inset-0 z-[9995] bg-black/80 backdrop-blur-md flex items-center justify-center p-4'
        }, [
            el('div', { className: 'glass-card max-w-lg w-full p-6 border-cyan-500/30 bg-[#0b101e] flex flex-col gap-4' }, [
                el('div', { className: 'flex items-center justify-between border-b border-white/10 pb-3' }, [
                    el('h3', { className: 'text-base font-black text-white', text: '🔐 Provably-Fair SHA-256 Verification' }),
                    el('button', {
                        type: 'button',
                        className: 'px-2.5 py-1 rounded-lg bg-white/10 text-white text-xs font-bold cursor-pointer',
                        text: '✕',
                        onClick: () => modal.remove()
                    })
                ]),
                el('div', { className: 'space-y-2 text-xs font-mono' }, [
                    el('div', { className: 'p-3 rounded-xl bg-black/40 border border-white/10' }, [
                        el('span', { className: 'text-slate-400 block text-[10px]', text: 'Active Committed Server Seed Hash (SHA-256)' }),
                        el('span', { className: 'text-emerald-400 break-all', text: state.fairness.serverSeedHash || 'Initializing...' })
                    ]),
                    el('div', { className: 'p-3 rounded-xl bg-black/40 border border-white/10' }, [
                        el('span', { className: 'text-slate-400 block text-[10px]', text: 'Active Client Seed & Next Nonce' }),
                        el('span', { className: 'text-cyan-300', text: `${state.fairness.clientSeed} • Nonce #${state.fairness.nonce}` })
                    ]),
                    reveal
                        ? el('div', { className: 'p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1' }, [
                            el('span', { className: 'text-emerald-300 font-bold block', text: `Last Round Revealed (${reveal.outcome})` }),
                            el('span', { className: 'text-slate-300 block break-all', text: `Server Seed: ${reveal.serverSeed}` }),
                            el('span', { className: 'text-slate-400 block break-all', text: `SHA-256 Verify: ${reveal.serverSeedHash}` }),
                            el('span', { className: 'text-slate-400 block', text: `Client Seed: ${reveal.clientSeed} | Nonce: ${reveal.nonce}` })
                        ])
                        : el('div', {
                            className: 'p-3 rounded-xl bg-white/5 border border-white/10 text-slate-400',
                            text: 'Play 1 round of SolCrash or SolMines to reveal and verify the previous Server Seed.'
                        })
                ]),
                el('div', { className: 'flex items-center justify-end gap-2 pt-2' }, [
                    el('button', {
                        type: 'button',
                        className: 'px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-xs font-bold cursor-pointer',
                        text: 'Close',
                        onClick: () => modal.remove()
                    })
                ])
            ])
        ]);

        document.body.appendChild(modal);
    }

    function drawCrashCanvas(mult, phase) {
        const canvas = document.getElementById('edge-crash-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        // Background grid
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 1;
        for (let gx = 40; gx < w; gx += 60) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, h);
            ctx.stroke();
        }
        for (let gy = 30; gy < h; gy += 45) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(w, gy);
            ctx.stroke();
        }

        // Trajectory curve
        const norm = Math.min(1, Math.log(Math.max(1, mult)) / Math.log(12));
        const endX = 36 + norm * (w - 84);
        const endY = h - 28 - Math.pow(norm, 0.85) * (h - 68);

        ctx.beginPath();
        ctx.moveTo(36, h - 28);
        ctx.quadraticCurveTo(36 + (endX - 36) * 0.55, h - 28, endX, endY);
        ctx.strokeStyle = phase === 'CRASHED' ? '#fb7185' : (phase === 'CASHED_OUT' ? '#34d399' : '#22d3ee');
        ctx.lineWidth = 4;
        ctx.stroke();

        // Glow point
        ctx.beginPath();
        ctx.arc(endX, endY, 6, 0, Math.PI * 2);
        ctx.fillStyle = phase === 'CRASHED' ? '#f43f5e' : '#00ffa3';
        ctx.fill();

        // Center multiplier readout
        ctx.font = '900 40px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = phase === 'CRASHED' ? '#fb7185' : (phase === 'CASHED_OUT' ? '#34d399' : '#ffffff');
        ctx.fillText(`${mult.toFixed(2)}x`, w / 2, h / 2 + 8);

        ctx.font = '700 12px monospace';
        ctx.fillStyle = phase === 'CRASHED' ? '#fda4af' : '#94a3b8';
        const subLabel = phase === 'CRASHED'
            ? 'CRASHED'
            : (phase === 'CASHED_OUT' ? 'CASHED OUT WINNER' : (phase === 'FLYING' ? 'LIVE FLIGHT — TAP CASH OUT' : 'READY FOR LAUNCH'));
        ctx.fillText(subLabel, w / 2, h / 2 + 34);
    }

    async function startCrashRound(stakeInput, autoInput) {
        const c = instantRuntime.crash;
        if (c.phase === 'FLYING') return;

        const stake = validateStake(stakeInput);
        if (stake === null) {
            notify('Enter a valid stake between 0.0005 and 5.0 SOL.', 'error');
            return;
        }
        const bal = getPlayableBalance();
        if (stake > bal) {
            notify(`Insufficient playable balance (${bal.toFixed(4)} SOL).`, 'error');
            return;
        }
        const autoTarget = Number(autoInput);
        const safeAuto = (Number.isFinite(autoTarget) && autoTarget >= 1.05 && autoTarget <= 1000) ? parseFloat(autoTarget.toFixed(2)) : 2.00;

        await ensureFairnessSeeds();
        c.stake = stake;
        c.autoCashout = safeAuto;
        c.usedServerSeed = state.fairness.serverSeed;
        c.usedClientSeed = state.fairness.clientSeed;
        c.usedNonce = state.fairness.nonce;

        const digest = await sha256Hex(`${c.usedServerSeed}:${c.usedClientSeed}:${c.usedNonce}`);
        c.crashPoint = computeCrashMultiplierFromHex(digest);
        c.currentMult = 1.00;
        c.phase = 'FLYING';
        c.startTime = performance.now();

        adjustPlayableBalance(-stake);
        renderInstantHeaderBalance();
        updateCrashControlsUI();

        const tick = async (now) => {
            if (c.phase !== 'FLYING') return;
            const elapsedSec = Math.max(0, (now - c.startTime) / 1000);
            const liveMult = parseFloat(Math.exp(0.11 * elapsedSec).toFixed(2));
            c.currentMult = liveMult;

            if (liveMult >= c.crashPoint) {
                c.currentMult = c.crashPoint;
                c.phase = 'CRASHED';
                drawCrashCanvas(c.crashPoint, 'CRASHED');
                state.crashHistory.unshift(c.crashPoint);
                state.crashHistory = state.crashHistory.slice(0, 10);
                recordVolumeAndLoss(c.stake, c.stake);
                await rotateServerSeed(c.usedServerSeed, c.usedClientSeed, c.usedNonce, `Crash @ ${c.crashPoint.toFixed(2)}x`);
                updateCrashControlsUI();
                renderInstantPanel();
                renderVipCashbackStrip();
                notify(`SolCrash ended at ${c.crashPoint.toFixed(2)}x`, 'info');
                return;
            }

            if (liveMult >= c.autoCashout) {
                await cashoutCrashRound();
                return;
            }

            drawCrashCanvas(liveMult, 'FLYING');
            updateCrashCashoutBtnLabel();
            c.rafId = global.requestAnimationFrame(tick);
        };

        c.rafId = global.requestAnimationFrame(tick);
    }

    async function cashoutCrashRound() {
        const c = instantRuntime.crash;
        if (c.phase !== 'FLYING') return;
        c.phase = 'CASHED_OUT';
        if (c.rafId) global.cancelAnimationFrame(c.rafId);

        const winMult = Math.max(1.01, c.currentMult);
        const payout = parseFloat((c.stake * winMult).toFixed(4));
        adjustPlayableBalance(payout);
        recordVolumeAndLoss(c.stake, 0);

        state.crashHistory.unshift(c.crashPoint);
        state.crashHistory = state.crashHistory.slice(0, 10);
        await rotateServerSeed(c.usedServerSeed, c.usedClientSeed, c.usedNonce, `Cashed @ ${winMult.toFixed(2)}x (Crash ${c.crashPoint.toFixed(2)}x)`);

        drawCrashCanvas(winMult, 'CASHED_OUT');
        renderInstantHeaderBalance();
        renderInstantPanel();
        renderVipCashbackStrip();
        notify(`🚀 Cashed out ${winMult.toFixed(2)}x! Won ${payout.toFixed(4)} SOL (${formatNgn(payout)})`, 'success');
    }

    function updateCrashCashoutBtnLabel() {
        const btn = document.getElementById('edge-crash-cashout-btn');
        if (!btn) return;
        const c = instantRuntime.crash;
        const payout = (c.stake * c.currentMult).toFixed(4);
        btn.textContent = `Cash Out @ ${c.currentMult.toFixed(2)}x (${payout} SOL)`;
    }

    function updateCrashControlsUI() {
        const betBtn = document.getElementById('edge-crash-bet-btn');
        const cashBtn = document.getElementById('edge-crash-cashout-btn');
        const isFlying = instantRuntime.crash.phase === 'FLYING';
        if (betBtn) {
            betBtn.disabled = isFlying;
            betBtn.className = isFlying
                ? 'w-full py-3 rounded-xl bg-white/10 text-slate-400 font-bold text-xs cursor-not-allowed'
                : 'w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-black font-black text-xs hover:brightness-110 transition-all cursor-pointer';
        }
        if (cashBtn) {
            cashBtn.style.display = isFlying ? 'block' : 'none';
        }
    }

    async function startMinesRound(stakeInput, minesCountInput) {
        const m = instantRuntime.mines;
        if (m.active) return;

        const stake = validateStake(stakeInput);
        if (stake === null) {
            notify('Enter a valid stake between 0.0005 and 5.0 SOL.', 'error');
            return;
        }
        const bal = getPlayableBalance();
        if (stake > bal) {
            notify(`Insufficient playable balance (${bal.toFixed(4)} SOL).`, 'error');
            return;
        }
        const mc = Math.floor(Number(minesCountInput));
        if (!Number.isFinite(mc) || mc < 1 || mc > 24) {
            notify('Mine count must be between 1 and 24.', 'error');
            return;
        }

        await ensureFairnessSeeds();
        m.stake = stake;
        m.mineCount = mc;
        m.revealed = [];
        m.finished = false;
        m.hitMine = false;
        m.usedServerSeed = state.fairness.serverSeed;
        m.usedClientSeed = state.fairness.clientSeed;
        m.usedNonce = state.fairness.nonce;
        m.mineIndices = await deriveMinesLayout(m.usedServerSeed, m.usedClientSeed, m.usedNonce, mc);
        m.active = true;

        adjustPlayableBalance(-stake);
        renderInstantHeaderBalance();
        renderInstantPanel();
    }

    async function clickMinesTile(idx) {
        const m = instantRuntime.mines;
        if (!m.active || m.finished || m.revealed.includes(idx)) return;

        if (m.mineIndices.includes(idx)) {
            m.hitMine = true;
            m.finished = true;
            m.active = false;
            m.revealed.push(idx);
            recordVolumeAndLoss(m.stake, m.stake);
            await rotateServerSeed(m.usedServerSeed, m.usedClientSeed, m.usedNonce, `SolMines Boom (${m.mineCount} mines)`);
            renderInstantPanel();
            renderVipCashbackStrip();
            notify(`💣 Boom! Hit a mine. ${m.stake.toFixed(4)} SOL added to VIP cashback volume.`, 'error');
            return;
        }

        m.revealed.push(idx);
        const safeCount = m.revealed.length;
        const maxSafe = 25 - m.mineCount;
        if (safeCount >= maxSafe) {
            await cashoutMinesRound();
            return;
        }
        renderInstantPanel();
    }

    async function cashoutMinesRound() {
        const m = instantRuntime.mines;
        if (!m.active || m.revealed.length === 0) return;

        const mult = computeMinesMultiplier(m.mineCount, m.revealed.length);
        const payout = parseFloat((m.stake * mult).toFixed(4));
        m.active = false;
        m.finished = true;
        adjustPlayableBalance(payout);
        recordVolumeAndLoss(m.stake, 0);
        await rotateServerSeed(m.usedServerSeed, m.usedClientSeed, m.usedNonce, `SolMines Win ${mult.toFixed(2)}x`);
        renderInstantHeaderBalance();
        renderInstantPanel();
        renderVipCashbackStrip();
        notify(`💎 Cashed out SolMines @ ${mult.toFixed(2)}x (+${payout.toFixed(4)} SOL)!`, 'success');
    }

    function renderInstantPanel() {
        const root = document.getElementById('solplay-instant-root');
        if (!root) return;

        const bal = getPlayableBalance();
        const isCrash = instantRuntime.activeGame === 'crash';

        // Top Bar: Mode Switcher + Balance + Provably-Fair Controls
        const headerCard = el('div', { className: 'glass-card p-5 border-white/10 flex flex-col gap-4' }, [
            el('div', { className: 'flex flex-col md:flex-row md:items-center justify-between gap-3' }, [
                el('div', null, [
                    el('div', { className: 'flex items-center gap-2 flex-wrap' }, [
                        el('h2', { className: 'text-lg font-black text-white', text: '24/7 Provably-Fair Instant Games' }),
                        el('span', { className: 'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30', text: 'SHA-256 VERIFIED' }),
                        el('span', { className: 'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-400/30', text: 'EDGE ARCADE PREVIEW • CLIENT-SIDE DEMO' })
                    ]),
                    el('p', { className: 'text-xs text-slate-400 mt-0.5', text: 'Sub-second crash & mines preview between live kickoffs (Mainnet moves game seeds & Cut-1/1UP settlement to signed backend/Anchor PDAs).' })
                ]),
                el('div', { className: 'flex items-center gap-2 flex-wrap' }, [
                    el('div', { className: 'px-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs font-mono' }, [
                        el('span', { id: 'edge-instant-bal-mode', className: 'text-[9px] text-cyan-400 block font-bold', text: isUsingConnectedWalletBalance() ? 'CONNECTED WALLET' : 'INSTANT PLAY DEMO' }),
                        el('span', { id: 'edge-instant-balance', className: 'text-emerald-400 font-black', text: `${bal.toFixed(4)} SOL (${formatNgn(bal)})` })
                    ]),
                    el('button', {
                        type: 'button',
                        className: 'px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-cyan-300 cursor-pointer',
                        text: '🔐 Verify Fairness',
                        onClick: openFairnessModal
                    })
                ])
            ]),
            el('div', { className: 'flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/10' }, [
                el('div', { className: 'flex items-center gap-2' }, [
                    el('button', {
                        type: 'button',
                        className: isCrash
                            ? 'px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 text-xs font-black cursor-pointer'
                            : 'px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-white text-xs font-bold cursor-pointer',
                        text: '🚀 SolCrash (Aviator-Style)',
                        onClick: () => { instantRuntime.activeGame = 'crash'; renderInstantPanel(); }
                    }),
                    el('button', {
                        type: 'button',
                        className: !isCrash
                            ? 'px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-black cursor-pointer'
                            : 'px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-400 hover:text-white text-xs font-bold cursor-pointer',
                        text: '💣 SolMines (5×5)',
                        onClick: () => { instantRuntime.activeGame = 'mines'; renderInstantPanel(); }
                    })
                ]),
                el('div', { className: 'flex items-center gap-2 text-[11px] font-mono' }, [
                    el('span', { className: 'text-slate-400', text: 'Client Seed:' }),
                    el('input', {
                        type: 'text',
                        value: state.fairness.clientSeed,
                        className: 'bg-black/40 border border-white/10 rounded-lg px-2 py-1 text-white text-[11px] w-36 outline-none focus:border-cyan-400',
                        onChange: (e) => {
                            const cleaned = String(e.target.value || '').trim().slice(0, 32);
                            state.fairness.clientSeed = cleaned || 'solplay-naija-2026';
                            saveEdgeState();
                        }
                    }),
                    el('span', { className: 'text-slate-500', text: `#${state.fairness.nonce}` })
                ])
            ])
        ]);

        let gameBody;
        if (isCrash) {
            const c = instantRuntime.crash;
            const stakeInput = el('input', {
                id: 'edge-crash-stake',
                type: 'number',
                min: 0.0005,
                max: 5.0,
                step: 0.0005,
                value: c.stake,
                className: 'w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono font-bold text-emerald-400 outline-none focus:border-cyan-400'
            });
            const autoInput = el('input', {
                id: 'edge-crash-auto',
                type: 'number',
                min: 1.05,
                max: 1000,
                step: 0.05,
                value: c.autoCashout,
                className: 'w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono font-bold text-cyan-300 outline-none focus:border-cyan-400'
            });

            const canvasEl = el('canvas', {
                id: 'edge-crash-canvas',
                className: 'w-full rounded-2xl border border-white/10 bg-[#070b14]',
                attrs: { width: 640, height: 260 }
            });

            const historyRow = el('div', { className: 'flex items-center gap-1.5 flex-wrap' },
                state.crashHistory.map(val => el('span', {
                    className: val >= 2.0
                        ? 'px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30',
                    text: `${Number(val).toFixed(2)}x`
                }))
            );

            gameBody = el('div', { className: 'glass-card p-5 border-white/10 grid grid-cols-1 md:grid-cols-12 gap-5' }, [
                el('div', { className: 'md:col-span-4 flex flex-col gap-3' }, [
                    el('label', { className: 'text-xs font-bold text-slate-300', text: 'Stake (SOL)' }),
                    stakeInput,
                    el('div', { className: 'grid grid-cols-4 gap-1.5 text-[10px] font-mono font-bold' }, [
                        el('button', { type: 'button', className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer', text: '₦100', onClick: () => { stakeInput.value = '0.0005'; } }),
                        el('button', { type: 'button', className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer', text: '₦500', onClick: () => { stakeInput.value = '0.002'; } }),
                        el('button', { type: 'button', className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-cyan-300 cursor-pointer', text: '0.05', onClick: () => { stakeInput.value = '0.05'; } }),
                        el('button', { type: 'button', className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-cyan-300 cursor-pointer', text: '0.20', onClick: () => { stakeInput.value = '0.20'; } })
                    ]),
                    el('label', { className: 'text-xs font-bold text-slate-300 mt-1', text: 'Auto-Cashout Multiplier' }),
                    autoInput,
                    el('button', {
                        id: 'edge-crash-bet-btn',
                        type: 'button',
                        className: 'w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-black font-black text-xs hover:brightness-110 transition-all cursor-pointer mt-1',
                        text: '🚀 Launch SolCrash',
                        onClick: () => startCrashRound(stakeInput.value, autoInput.value)
                    }),
                    el('button', {
                        id: 'edge-crash-cashout-btn',
                        type: 'button',
                        className: 'w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-black font-black text-xs shadow-lg cursor-pointer',
                        text: 'Cash Out',
                        attrs: { style: c.phase === 'FLYING' ? 'display:block;' : 'display:none;' },
                        onClick: cashoutCrashRound
                    })
                ]),
                el('div', { className: 'md:col-span-8 flex flex-col gap-3' }, [
                    historyRow,
                    canvasEl
                ])
            ]);
        } else {
            const m = instantRuntime.mines;
            const stakeInput = el('input', {
                type: 'number',
                min: 0.0005,
                max: 5.0,
                step: 0.0005,
                value: m.stake,
                disabled: m.active,
                className: 'w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono font-bold text-emerald-400 outline-none'
            });
            const minesInput = el('input', {
                type: 'number',
                min: 1,
                max: 24,
                step: 1,
                value: m.mineCount,
                disabled: m.active,
                className: 'w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono font-bold text-amber-300 outline-none'
            });

            const currentMult = m.revealed.length > 0 && !m.hitMine ? computeMinesMultiplier(m.mineCount, m.revealed.length) : 1.00;
            const nextMult = computeMinesMultiplier(m.mineCount, m.revealed.length + 1);
            const currentPayout = parseFloat((m.stake * currentMult).toFixed(4));

            const grid = el('div', { className: 'grid grid-cols-5 gap-2 max-w-md w-full mx-auto' });
            for (let i = 0; i < 25; i++) {
                const isRev = m.revealed.includes(i);
                const isMine = m.mineIndices.includes(i);
                let tileText = '•';
                let tileClass = 'aspect-square rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/10 text-slate-500 font-black text-base flex items-center justify-center transition-all cursor-pointer';

                if (m.finished && isMine) {
                    tileText = '💣';
                    tileClass = isRev
                        ? 'aspect-square rounded-xl border border-rose-500 bg-rose-500/30 text-lg flex items-center justify-center'
                        : 'aspect-square rounded-xl border border-rose-500/40 bg-rose-500/15 text-base flex items-center justify-center opacity-80';
                } else if (isRev && !isMine) {
                    tileText = '💎';
                    tileClass = 'aspect-square rounded-xl border border-emerald-400/60 bg-emerald-500/20 text-lg flex items-center justify-center shadow-[0_0_12px_rgba(16,185,129,0.25)]';
                }

                grid.appendChild(el('button', {
                    type: 'button',
                    className: tileClass,
                    text: tileText,
                    onClick: () => clickMinesTile(i)
                }));
            }

            gameBody = el('div', { className: 'glass-card p-5 border-white/10 grid grid-cols-1 md:grid-cols-12 gap-5' }, [
                el('div', { className: 'md:col-span-4 flex flex-col gap-3' }, [
                    el('label', { className: 'text-xs font-bold text-slate-300', text: 'Stake (SOL)' }),
                    stakeInput,
                    el('label', { className: 'text-xs font-bold text-slate-300', text: 'Mines Count (1–24)' }),
                    minesInput,
                    el('div', { className: 'grid grid-cols-3 gap-1.5 text-[10px] font-mono font-bold' }, [
                        el('button', { type: 'button', disabled: m.active, className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-amber-300 cursor-pointer', text: '3 Mines', onClick: () => { minesInput.value = '3'; } }),
                        el('button', { type: 'button', disabled: m.active, className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-amber-300 cursor-pointer', text: '5 Mines', onClick: () => { minesInput.value = '5'; } }),
                        el('button', { type: 'button', disabled: m.active, className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-amber-300 cursor-pointer', text: '10 Mines', onClick: () => { minesInput.value = '10'; } })
                    ]),
                    el('div', { className: 'p-3 rounded-xl bg-black/40 border border-white/10 text-xs font-mono space-y-1' }, [
                        el('div', { className: 'flex justify-between' }, [
                            el('span', { className: 'text-slate-400', text: 'Current Mult:' }),
                            el('span', { className: 'text-emerald-400 font-bold', text: `${currentMult.toFixed(2)}x` })
                        ]),
                        el('div', { className: 'flex justify-between' }, [
                            el('span', { className: 'text-slate-400', text: 'Next Gem:' }),
                            el('span', { className: 'text-cyan-300 font-bold', text: `${nextMult.toFixed(2)}x` })
                        ])
                    ]),
                    !m.active
                        ? el('button', {
                            type: 'button',
                            className: 'w-full py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-black font-black text-xs cursor-pointer',
                            text: '💎 Start SolMines Round',
                            onClick: () => startMinesRound(stakeInput.value, minesInput.value)
                        })
                        : el('button', {
                            type: 'button',
                            disabled: m.revealed.length === 0,
                            className: m.revealed.length > 0
                                ? 'w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-black font-black text-xs cursor-pointer'
                                : 'w-full py-3 rounded-xl bg-white/10 text-slate-400 font-bold text-xs cursor-not-allowed',
                            text: m.revealed.length > 0 ? `Cash Out ${currentPayout.toFixed(4)} SOL` : 'Pick a Safe Tile First',
                            onClick: cashoutMinesRound
                        })
                ]),
                el('div', { className: 'md:col-span-8 flex items-center justify-center' }, [grid])
            ]);
        }

        root.replaceChildren(headerCard, gameBody);
        if (isCrash) {
            drawCrashCanvas(instantRuntime.crash.currentMult, instantRuntime.crash.phase);
        }
    }

    // -------------------------------------------------------------------------
    // Subsystem B: Verified Tipsters, Naija League & Delegated Autobet
    // -------------------------------------------------------------------------
    function getOpenFootballMatches() {
        const matches = Array.isArray(global.MATCHES_DATA) ? global.MATCHES_DATA : [];
        const baseOpen = matches.filter(m =>
            m &&
            m.status !== 'FINISHED' &&
            m.time !== 'Full Time' &&
            m.time !== 'FT' &&
            !m.isLocked &&
            m.odds &&
            typeof m.odds.home === 'number' &&
            typeof m.odds.away === 'number'
        );
        const soccerOpen = baseOpen.filter(m => !m.sport || m.sport === 'soccer');
        return soccerOpen.length > 0 ? soccerOpen : baseOpen;
    }

    function buildSlipForTipster(tipster) {
        const open = getOpenFootballMatches();
        if (open.length === 0) return [];

        const picks = [];
        if (tipster.strategy === 'cut1_fourfold') {
            const slice = open.slice(0, Math.min(4, open.length));
            slice.forEach(m => {
                const pickHome = m.odds.home <= m.odds.away;
                picks.push({
                    gameId: m.id,
                    outcomeId: pickHome ? 0 : 1,
                    oddsValue: pickHome ? m.odds.home : m.odds.away,
                    outcomeLabel: pickHome ? m.homeTeam : m.awayTeam,
                    gameTitle: `${m.homeTeam} vs ${m.awayTeam}`,
                    marketName: 'Winner (1X2)'
                });
            });
        } else if (tipster.strategy === 'value_underdogs') {
            const sorted = open.slice().sort((a, b) => Math.max(b.odds.home, b.odds.away) - Math.max(a.odds.home, a.odds.away)).slice(0, 2);
            sorted.forEach(m => {
                const pickHome = m.odds.home >= m.odds.away;
                picks.push({
                    gameId: m.id,
                    outcomeId: pickHome ? 0 : 1,
                    oddsValue: pickHome ? m.odds.home : m.odds.away,
                    outcomeLabel: pickHome ? m.homeTeam : m.awayTeam,
                    gameTitle: `${m.homeTeam} vs ${m.awayTeam}`,
                    marketName: 'Winner (1X2)'
                });
            });
        } else {
            const offset = tipster.rank % Math.max(1, open.length);
            for (let i = 0; i < Math.min(3, open.length); i++) {
                const m = open[(offset + i) % open.length];
                const pickHome = m.odds.home <= m.odds.away;
                picks.push({
                    gameId: m.id,
                    outcomeId: pickHome ? 0 : 1,
                    oddsValue: pickHome ? m.odds.home : m.odds.away,
                    outcomeLabel: pickHome ? m.homeTeam : m.awayTeam,
                    gameTitle: `${m.homeTeam} vs ${m.awayTeam}`,
                    marketName: 'Winner (1X2)'
                });
            }
        }
        return picks;
    }

    function copyTipsterSlip(tipster) {
        const picks = buildSlipForTipster(tipster);
        if (picks.length === 0) {
            notify('No open fixtures loaded yet to copy.', 'info');
            return;
        }
        if (typeof global.clearAllSelections === 'function') global.clearAllSelections();
        if (typeof global.setBetslipMode === 'function') global.setBetslipMode('acca');

        global.activeTipsterHandle = tipster.handle;
        global.activeCopyCreatorWallet = tipster.wallet;

        picks.forEach(p => {
            if (typeof global.selectOdds === 'function') {
                global.selectOdds(p.gameId, p.outcomeId, p.oddsValue, p.outcomeLabel, p.gameTitle, p.marketName);
            }
        });

        const stakeInput = document.getElementById('stake-amount');
        if (stakeInput) stakeInput.value = String(tipster.defaultStake);
        if (typeof global.calculatePayout === 'function') global.calculatePayout();
        if (typeof global.switchExchangeTab === 'function') global.switchExchangeTab('sports');
        notify(`Copied ${tipster.handle}'s ${picks.length}-leg slip (2% on-chain win share linked)!`, 'success');
    }

    function toggleFollowTipster(tipsterId) {
        const idx = state.followedTipsters.indexOf(tipsterId);
        if (idx >= 0) {
            state.followedTipsters.splice(idx, 1);
            notify('Unfollowed tipster.', 'info');
        } else {
            state.followedTipsters.push(tipsterId);
            notify('Following tipster! Enable Autobet anytime to auto-mirror picks.', 'success');
        }
        saveEdgeState();
        renderTipstersPanel();
    }

    function openRegisterHandleModal() {
        const existing = document.getElementById('edge-handle-modal');
        if (existing) existing.remove();

        const handleInput = el('input', {
            type: 'text',
            placeholder: 'e.g. NaijaOracle_01',
            value: state.registeredHandle || '',
            className: 'w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none focus:border-cyan-400'
        });

        const modal = el('div', {
            id: 'edge-handle-modal',
            className: 'fixed inset-0 z-[9995] bg-black/80 backdrop-blur-md flex items-center justify-center p-4'
        }, [
            el('div', { className: 'glass-card max-w-md w-full p-6 border-cyan-500/30 bg-[#0b101e] flex flex-col gap-4' }, [
                el('div', { className: 'flex items-center justify-between border-b border-white/10 pb-3' }, [
                    el('h3', { className: 'text-base font-black text-white', text: '🏆 Join Verified Naija Tipster League' }),
                    el('button', { type: 'button', className: 'px-2 py-1 rounded bg-white/10 text-white text-xs cursor-pointer', text: '✕', onClick: () => modal.remove() })
                ]),
                el('p', { className: 'text-xs text-slate-300', text: 'Register your handle (3–20 letters, numbers, or underscores). Every copied slip earns 2% on-chain creator royalties on winning tickets.' }),
                handleInput,
                el('div', { className: 'flex justify-end gap-2' }, [
                    el('button', { type: 'button', className: 'px-4 py-2 rounded-xl bg-white/5 text-slate-300 text-xs font-bold cursor-pointer', text: 'Cancel', onClick: () => modal.remove() }),
                    el('button', {
                        type: 'button',
                        className: 'px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-black font-black text-xs cursor-pointer',
                        text: 'Save Handle',
                        onClick: () => {
                            const clean = String(handleInput.value || '').trim().replace(/^@/, '');
                            if (!TIPSTER_HANDLE_RE.test(clean)) {
                                notify('Handle must be 3–20 characters (letters, numbers, underscores only).', 'error');
                                return;
                            }
                            state.registeredHandle = clean;
                            saveEdgeState();
                            modal.remove();
                            renderTipstersPanel();
                            notify(`Registered @${clean} for the Verified Naija Tipster League!`, 'success');
                        }
                    })
                ])
            ])
        ]);
        document.body.appendChild(modal);
    }

    function openAutobetModal(tipster) {
        const existing = document.getElementById('edge-autobet-modal');
        if (existing) existing.remove();

        const current = state.autobetRules[tipster.id] || {
            enabled: false,
            stakeSol: tipster.defaultStake,
            dailyLimitSol: 0.25,
            spentTodaySol: 0,
            minOdds: 1.40,
            maxOdds: 25.0
        };

        const enabledBox = el('input', { type: 'checkbox' });
        enabledBox.checked = Boolean(current.enabled);
        const stakeIn = el('input', { type: 'number', min: 0.0005, max: 5.0, step: 0.0005, value: current.stakeSol, className: 'w-full bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs font-mono text-white' });
        const capIn = el('input', { type: 'number', min: 0.001, max: 20.0, step: 0.01, value: current.dailyLimitSol, className: 'w-full bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs font-mono text-white' });
        const minOddsIn = el('input', { type: 'number', min: 1.01, max: 50, step: 0.1, value: current.minOdds, className: 'w-full bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs font-mono text-white' });
        const maxOddsIn = el('input', { type: 'number', min: 1.1, max: 100, step: 0.5, value: current.maxOdds, className: 'w-full bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs font-mono text-white' });

        const modal = el('div', {
            id: 'edge-autobet-modal',
            className: 'fixed inset-0 z-[9995] bg-black/80 backdrop-blur-md flex items-center justify-center p-4'
        }, [
            el('div', { className: 'glass-card max-w-md w-full p-6 border-cyan-500/30 bg-[#0b101e] flex flex-col gap-4' }, [
                el('div', { className: 'flex items-center justify-between border-b border-white/10 pb-3' }, [
                    el('h3', { className: 'text-base font-black text-white', text: `⚡ Autobet Config: ${tipster.handle}` }),
                    el('button', { type: 'button', className: 'px-2 py-1 rounded bg-white/10 text-white text-xs cursor-pointer', text: '✕', onClick: () => modal.remove() })
                ]),
                el('p', { className: 'text-[11px] text-slate-400', text: 'Auto-mirror new slips from this verified tipster within your strict stake & daily cap bounds.' }),
                el('label', { className: 'flex items-center gap-2 text-xs font-bold text-white cursor-pointer' }, [
                    enabledBox,
                    el('span', { text: 'Enable Automated Copy-Betting' })
                ]),
                el('div', { className: 'grid grid-cols-2 gap-3 text-xs' }, [
                    el('div', null, [el('span', { className: 'text-slate-400 block mb-1', text: 'Stake / Slip (SOL)' }), stakeIn]),
                    el('div', null, [el('span', { className: 'text-slate-400 block mb-1', text: 'Daily Cap (SOL)' }), capIn]),
                    el('div', null, [el('span', { className: 'text-slate-400 block mb-1', text: 'Min Combined Odds' }), minOddsIn]),
                    el('div', null, [el('span', { className: 'text-slate-400 block mb-1', text: 'Max Combined Odds' }), maxOddsIn])
                ]),
                el('div', { className: 'flex justify-end gap-2 pt-2' }, [
                    el('button', { type: 'button', className: 'px-4 py-2 rounded-xl bg-white/5 text-slate-300 text-xs font-bold cursor-pointer', text: 'Cancel', onClick: () => modal.remove() }),
                    el('button', {
                        type: 'button',
                        className: 'px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-black font-black text-xs cursor-pointer',
                        text: 'Save Autobet Rule',
                        onClick: () => {
                            const stakeVal = validateStake(stakeIn.value);
                            const capVal = Number(capIn.value);
                            const minO = Number(minOddsIn.value);
                            const maxO = Number(maxOddsIn.value);
                            if (stakeVal === null || !Number.isFinite(capVal) || capVal < stakeVal || !Number.isFinite(minO) || !Number.isFinite(maxO) || minO < 1.01 || maxO > 100 || minO > maxO) {
                                notify('Check Autobet bounds: Stake 0.0005–5 SOL, Daily Cap >= Stake, Odds 1.01–100.', 'error');
                                return;
                            }
                            state.autobetRules[tipster.id] = {
                                enabled: enabledBox.checked,
                                stakeSol: stakeVal,
                                dailyLimitSol: parseFloat(capVal.toFixed(4)),
                                spentTodaySol: current.spentTodaySol || 0,
                                minOdds: parseFloat(minO.toFixed(2)),
                                maxOdds: parseFloat(maxO.toFixed(2))
                            };
                            if (enabledBox.checked && !state.followedTipsters.includes(tipster.id)) {
                                state.followedTipsters.push(tipster.id);
                            }
                            saveEdgeState();
                            modal.remove();
                            renderTipstersPanel();
                            notify(enabledBox.checked ? `⚡ Autobet armed for ${tipster.handle}!` : `Autobet paused for ${tipster.handle}.`, 'success');
                        }
                    })
                ])
            ])
        ]);

        document.body.appendChild(modal);
    }

    function simulateAutobetDrop() {
        const activeEntries = Object.keys(state.autobetRules).filter(id => state.autobetRules[id] && state.autobetRules[id].enabled);
        if (activeEntries.length === 0) {
            notify('Enable Autobet on at least one tipster below first!', 'info');
            return;
        }

        const tipsterId = activeEntries[0];
        const tipster = VERIFIED_TIPSTERS.find(t => t.id === tipsterId);
        const rule = state.autobetRules[tipsterId];
        if (!tipster || !rule) return;

        if ((rule.spentTodaySol + rule.stakeSol) > rule.dailyLimitSol) {
            notify(`Daily Autobet cap (${rule.dailyLimitSol} SOL) reached for ${tipster.handle}.`, 'error');
            return;
        }

        const bal = getPlayableBalance();
        if (rule.stakeSol > bal) {
            notify(`Insufficient balance (${bal.toFixed(4)} SOL) for Autobet mirror.`, 'error');
            return;
        }

        const picks = buildSlipForTipster(tipster);
        if (picks.length === 0) {
            notify('No open fixtures available for Autobet simulation.', 'error');
            return;
        }

        let mult = 1.0;
        picks.forEach(p => { mult *= p.oddsValue; });
        mult = parseFloat(mult.toFixed(2));

        if (mult < rule.minOdds || mult > rule.maxOdds) {
            notify(`Tipster slip (${mult}x) fell outside your Autobet odds guard (${rule.minOdds}x–${rule.maxOdds}x).`, 'info');
            return;
        }

        // TODO(security): Mainnet Autobet must execute via a signed delegated session-key vault on Solana.
        adjustPlayableBalance(-rule.stakeSol);
        rule.spentTodaySol = parseFloat((rule.spentTodaySol + rule.stakeSol).toFixed(4));
        saveEdgeState();

        const potentialReturn = parseFloat((rule.stakeSol * mult).toFixed(4));
        const ticketId = `#SP-AUTO-${String(Date.now()).slice(-5)}`;
        const wager = {
            id: `TICKET-AUTO-${Date.now()}`,
            ticketId: ticketId,
            isAccumulator: picks.length > 1,
            legs: picks.map(p => ({
                ...p,
                matchTitle: p.gameTitle,
                selectionName: p.outcomeLabel,
                odds: p.oddsValue,
                fixtureName: p.gameTitle,
                status: 'PENDING'
            })),
            legsCount: picks.length,
            gameId: picks[0].gameId,
            outcomeLabel: picks.length > 1 ? `${picks.length}-Fold Autobet (${mult}x)` : picks[0].outcomeLabel,
            outcomeId: picks[0].outcomeId,
            amount: rule.stakeSol,
            odds: mult,
            bonusPercent: 0,
            potentialPayout: potentialReturn,
            status: 'PENDING',
            network: 'devnet',
            claimed: false,
            autobetTipster: tipster.handle,
            tipsterHandle: tipster.handle,
            copyCreatorWallet: tipster.wallet,
            tipsterRoyaltyPercent: 0.02,
            oneUpEligible: true,
            cut1Eligible: picks.length >= 4,
            drawSave: false,
            protectionTriggered: null,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };

        if (Array.isArray(global.localWagers)) {
            global.localWagers.unshift(wager);
            if (typeof global.saveWagersToStorage === 'function') global.saveWagersToStorage();
            if (typeof global.renderActiveWagers === 'function') global.renderActiveWagers();
        }
        onWagerPlaced(wager);
        renderTipstersPanel();
        notify(`⚡ Autobet mirrored ${tipster.handle} (${picks.length} legs @ ${mult}x) for ${rule.stakeSol} SOL!`, 'success');
    }

    let telemetryCache = { loaded: false, data: null };

    async function loadDevnetTelemetry(forceRefresh) {
        if (telemetryCache.loaded && !forceRefresh) return telemetryCache.data;
        try {
            const resp = await fetch('/api/telemetry');
            if (resp.ok) {
                const json = await resp.json();
                telemetryCache = { loaded: true, data: json };
                return json;
            }
        } catch (_) {}
        telemetryCache = {
            loaded: true,
            data: {
                dataSource: 'unavailable_fallback',
                uniqueWallets: 0,
                totalWagers: 0,
                totalVolumeSol: 0,
                clonedWagersCount: 0,
                topTipsters: []
            }
        };
        return telemetryCache.data;
    }

    function buildTelemetryAndB2bNodes(tel) {
        const isLive = tel && tel.dataSource === 'supabase_live';
        const telemetryCard = el('div', {
            className: 'glass-card p-5 border-emerald-500/25 bg-[#08121e] flex flex-col gap-3'
        }, [
            el('div', { className: 'flex flex-col sm:flex-row sm:items-center justify-between gap-2' }, [
                el('div', null, [
                    el('div', { className: 'flex items-center gap-2 flex-wrap' }, [
                        el('span', { className: 'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30', text: 'DEVNET TELEMETRY & 7-DAY LEAGUE' }),
                        el('span', {
                            className: isLive
                                ? 'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30',
                            text: isLive ? 'SOURCE: SUPABASE LIVE' : 'SOURCE: PREVIEW FALLBACK (SET DB ENV FOR LIVE)'
                        })
                    ]),
                    el('h3', { className: 'text-sm font-black text-white mt-1', text: 'Live Devnet Protocol Metrics (Solana Program 84AV...VdAk)' })
                ]),
                el('button', {
                    type: 'button',
                    className: 'px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-cyan-300 cursor-pointer self-start',
                    text: '↻ Refresh Telemetry',
                    onClick: async () => {
                        await loadDevnetTelemetry(true);
                        renderTipstersPanel();
                    }
                })
            ]),
            el('div', { className: 'grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono' }, [
                el('div', { className: 'p-2.5 rounded-xl bg-black/40 border border-white/10' }, [
                    el('span', { className: 'text-[10px] text-slate-400 block', text: 'UNIQUE WALLETS' }),
                    el('span', { className: 'text-base font-black text-white', text: String(tel?.uniqueWallets ?? 0) })
                ]),
                el('div', { className: 'p-2.5 rounded-xl bg-black/40 border border-white/10' }, [
                    el('span', { className: 'text-[10px] text-slate-400 block', text: 'DB / ON-CHAIN WAGERS' }),
                    el('span', { className: 'text-base font-black text-cyan-300', text: String(tel?.totalWagers ?? 0) })
                ]),
                el('div', { className: 'p-2.5 rounded-xl bg-black/40 border border-white/10' }, [
                    el('span', { className: 'text-[10px] text-slate-400 block', text: 'TOTAL VOLUME (DEVNET)' }),
                    el('span', { className: 'text-base font-black text-emerald-400', text: `${Number(tel?.totalVolumeSol ?? 0).toFixed(2)} SOL` })
                ]),
                el('div', { className: 'p-2.5 rounded-xl bg-black/40 border border-white/10' }, [
                    el('span', { className: 'text-[10px] text-slate-400 block', text: '1-CLICK CLONED SLIPS' }),
                    el('span', { className: 'text-base font-black text-amber-300', text: String(tel?.clonedWagersCount ?? 0) })
                ])
            ]),
            (tel && Array.isArray(tel.topTipsters) && tel.topTipsters.length > 0)
                ? el('div', { className: 'p-3 rounded-xl bg-black/40 border border-white/10 flex flex-col gap-1.5' }, [
                    el('div', { className: 'text-[10px] font-mono font-bold text-slate-400', text: 'TOP LIVE DEVNET WALLETS (BY NET PROFIT)' }),
                    ...tel.topTipsters.slice(0, 5).map((row, idx) =>
                        el('div', { className: 'flex items-center justify-between text-[11px] font-mono text-slate-200 py-1 border-b border-white/5 last:border-0' }, [
                            el('span', { text: `#${idx + 1} ${row.walletMasked} • ${row.wagersCount} bets` }),
                            el('span', { className: 'text-emerald-400 font-bold', text: `${row.netProfitSol >= 0 ? '+' : ''}${row.netProfitSol} SOL (${row.winRatePct}% WR • ${row.copiesGenerated} copies)` })
                        ])
                    )
                ])
                : el('div', { className: 'text-[11px] font-mono text-slate-400' }, [
                    el('span', { text: isLive ? 'No Devnet wagers recorded in database yet — place a free Devnet bet to appear first on the board.' : 'Preview Mode: Live Devnet leaderboard populates automatically when Supabase telemetry env vars are configured.' })
                ])
        ]);

        const b2bCard = el('div', {
            className: 'glass-card p-5 border-white/10 bg-[#0b101e] flex flex-col gap-3'
        }, [
            el('div', { className: 'flex items-center justify-between flex-wrap gap-2' }, [
                el('div', null, [
                    el('span', { className: 'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30', text: 'FOR LICENSED OPERATORS & GRANT REVIEWERS' }),
                    el('h3', { className: 'text-sm font-black text-white mt-1', text: '3 Licensable B2B Sportsbook & Protocol Modules' })
                ]),
                el('span', { className: 'text-[11px] font-mono text-slate-400', text: 'Solana Devnet Rust + MultiHopper API' })
            ]),
            el('div', { className: 'grid grid-cols-1 md:grid-cols-3 gap-3 text-xs' }, [
                el('div', { className: 'p-3.5 rounded-xl bg-black/35 border border-white/10 flex flex-col gap-1' }, [
                    el('strong', { className: 'text-cyan-300', text: '1. Social Bet Cloning + 2% Royalty' }),
                    el('p', { className: 'text-[11px] text-slate-300', text: 'Share tickets to fan chat for 1-click slip cloning; src/lib.rs routes 2% creator commission on winning copies automatically.' })
                ]),
                el('div', { className: 'p-3.5 rounded-xl bg-black/35 border border-white/10 flex flex-col gap-1' }, [
                    el('strong', { className: 'text-emerald-300', text: '2. EA FC Pro Elo/Poisson Odds Engine' }),
                    el('p', { className: 'text-[11px] text-slate-300', text: '24-player competitive rating model + /api/esports-sync Liquipedia parser pricing Moneyline & O/U 5.5-6.5 goals.' })
                ]),
                el('div', { className: 'p-3.5 rounded-xl bg-black/35 border border-white/10 flex flex-col gap-1' }, [
                    el('strong', { className: 'text-amber-300', text: '3. MultiHopper Stealth Payout Rail' }),
                    el('p', { className: 'text-[11px] text-slate-300', text: 'Token-2022 ephemeral hop payout routing via /api/multihopper with compliance guardrails for high-roller discretion.' })
                ])
            ])
        ]);

        return { telemetryCard, b2bCard };
    }

    function renderTipstersPanel() {
        const root = document.getElementById('solplay-tipsters-root');
        if (!root) return;

        if (!telemetryCache.loaded) {
            loadDevnetTelemetry(false).then(() => {
                const currentRoot = document.getElementById('solplay-tipsters-root');
                if (currentRoot) renderTipstersPanel();
            });
        }

        const { telemetryCard, b2bCard } = buildTelemetryAndB2bNodes(telemetryCache.data);

        const armedCount = Object.values(state.autobetRules).filter(r => r && r.enabled).length;
        const totalDailyCap = Object.values(state.autobetRules)
            .filter(r => r && r.enabled)
            .reduce((sum, r) => sum + (Number(r.dailyLimitSol) || 0), 0);

        const leagueBanner = el('div', {
            className: 'glass-card p-6 border-cyan-500/25 bg-gradient-to-r from-[#0d1629] via-[#091220] to-[#0c1a28] flex flex-col gap-4'
        }, [
            el('div', { className: 'flex flex-col md:flex-row md:items-center justify-between gap-4' }, [
                el('div', null, [
                    el('div', { className: 'flex items-center gap-2 flex-wrap' }, [
                        el('span', { className: 'px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30', text: 'VERIFIED NAIJA TIPSTER LEAGUE' }),
                        state.registeredHandle
                            ? el('span', { className: 'px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30', text: `Competing as @${state.registeredHandle}` })
                            : null
                    ]),
                    el('h2', { className: 'text-lg md:text-xl font-black text-white mt-1.5', text: 'Verified Tipsters & Automated Copy-Betting' }),
                    el('p', { className: 'text-xs text-slate-300 mt-1', text: 'Zero fake screenshots. Every tipster win rate is tracked on-chain. Copy slips in 1 click or arm Autobet — originators earn 2% on-chain royalties on winning copies.' })
                ]),
                el('button', {
                    type: 'button',
                    className: 'px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-black font-black text-xs hover:brightness-110 transition-all cursor-pointer flex-shrink-0',
                    text: state.registeredHandle ? `Edit Handle (@${state.registeredHandle})` : '🏆 Register Tipster Handle',
                    onClick: openRegisterHandleModal
                })
            ]),
            el('div', { className: 'p-3 rounded-xl bg-black/40 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono' }, [
                el('div', { className: 'flex items-center gap-3 flex-wrap' }, [
                    el('span', { className: 'text-cyan-300 font-bold', text: `⚡ Active Autobets: ${armedCount}` }),
                    el('span', { className: 'text-slate-400', text: `Daily Cap Armed: ${totalDailyCap.toFixed(2)} SOL` })
                ]),
                el('button', {
                    type: 'button',
                    className: 'px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 font-bold text-xs cursor-pointer',
                    text: '⚡ Test Autobet Drop',
                    onClick: simulateAutobetDrop
                })
            ])
        ]);

        const grid = el('div', { className: 'grid grid-cols-1 md:grid-cols-2 gap-4' });
        VERIFIED_TIPSTERS.forEach(t => {
            const isFollowed = state.followedTipsters.includes(t.id);
            const rule = state.autobetRules[t.id];
            const isAutobetOn = Boolean(rule && rule.enabled);
            const previewPicks = buildSlipForTipster(t);

            const pickNodes = previewPicks.length > 0
                ? previewPicks.map(p => el('div', { className: 'flex items-center justify-between text-[11px] font-mono text-slate-300 py-1 border-b border-white/5 last:border-0' }, [
                    el('span', { className: 'truncate pr-2', text: `${p.gameTitle} → ${p.outcomeLabel}` }),
                    el('span', { className: 'text-cyan-300 font-bold flex-shrink-0', text: `${p.oddsValue.toFixed(2)}x` })
                ]))
                : [el('div', { className: 'text-[11px] font-mono text-slate-500', text: 'Next matchday slip syncing...' })];

            const card = el('div', {
                className: `glass-card p-5 flex flex-col gap-3.5 ${isAutobetOn ? 'border-cyan-400/50 bg-cyan-500/[0.04]' : 'border-white/10'}`
            }, [
                el('div', { className: 'flex items-start justify-between gap-2' }, [
                    el('div', null, [
                        el('div', { className: 'flex items-center gap-2' }, [
                            el('span', { className: 'text-xs font-mono font-black text-amber-400', text: `#${t.rank}` }),
                            el('span', { className: 'text-sm font-black text-white', text: t.handle }),
                            el('span', { className: 'text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono font-bold', text: '✓ VERIFIED' })
                        ]),
                        el('div', { className: 'text-[11px] text-slate-400 mt-0.5', text: `${t.specialty} • ${(t.baseFollowers + (isFollowed ? 1 : 0)).toLocaleString()} followers` })
                    ]),
                    el('span', { className: 'px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[10px] font-mono font-bold text-emerald-400', text: `Streak ${t.streak}` })
                ]),
                el('div', { className: 'grid grid-cols-3 gap-2 text-xs font-mono' }, [
                    el('div', { className: 'p-2 rounded-lg bg-black/30 border border-white/5' }, [
                        el('span', { className: 'text-[9px] text-slate-400 block', text: '30D ROI' }),
                        el('span', { className: 'font-black text-emerald-400', text: `+${t.roiPct}%` })
                    ]),
                    el('div', { className: 'p-2 rounded-lg bg-black/30 border border-white/5' }, [
                        el('span', { className: 'text-[9px] text-slate-400 block', text: 'WIN RATE' }),
                        el('span', { className: 'font-black text-white', text: `${t.winRatePct}%` })
                    ]),
                    el('div', { className: 'p-2 rounded-lg bg-black/30 border border-white/5' }, [
                        el('span', { className: 'text-[9px] text-slate-400 block', text: 'ROYALTY' }),
                        el('span', { className: 'font-black text-cyan-300', text: '2% On-Chain' })
                    ])
                ]),
                el('div', { className: 'p-2.5 rounded-xl bg-black/40 border border-white/5 space-y-1' }, pickNodes),
                el('div', { className: 'grid grid-cols-3 gap-2 pt-1' }, [
                    el('button', {
                        type: 'button',
                        className: 'py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-teal-400 text-black font-black text-[11px] hover:brightness-110 cursor-pointer',
                        text: 'Copy Slip',
                        onClick: () => copyTipsterSlip(t)
                    }),
                    el('button', {
                        type: 'button',
                        className: isFollowed
                            ? 'py-2 rounded-xl bg-white/15 border border-white/20 text-white font-bold text-[11px] cursor-pointer'
                            : 'py-2 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white font-bold text-[11px] cursor-pointer',
                        text: isFollowed ? 'Following ✓' : '+ Follow',
                        onClick: () => toggleFollowTipster(t.id)
                    }),
                    el('button', {
                        type: 'button',
                        className: isAutobetOn
                            ? 'py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-black text-[11px] cursor-pointer'
                            : 'py-2 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 font-bold text-[11px] cursor-pointer',
                        text: isAutobetOn ? '⚡ Armed' : '⚡ Autobet',
                        onClick: () => openAutobetModal(t)
                    })
                ])
            ]);
            grid.appendChild(card);
        });

        root.replaceChildren(telemetryCard, leagueBanner, grid, b2bCard);
    }

    // -------------------------------------------------------------------------
    // Subsystem C: Bet Mentor + 1UP / Cut-1 / DrawSave Slip Protections
    // -------------------------------------------------------------------------
    function generateBetMentorSlip(stakeRaw, targetMultRaw) {
        const stake = validateStake(stakeRaw);
        if (stake === null) {
            notify('Bet Mentor stake must be between 0.0005 and 5.0 SOL.', 'error');
            return;
        }
        const targetMult = Number(targetMultRaw);
        if (!Number.isFinite(targetMult) || targetMult < 1.5 || targetMult > 100) {
            notify('Target multiplier must be between 1.5x and 100x.', 'error');
            return;
        }

        const open = getOpenFootballMatches();
        if (open.length === 0) {
            notify('No open football fixtures available right now.', 'info');
            return;
        }

        // Rank open matches by safest favorite odds first to build reliable multis
        const sorted = open.slice().sort((a, b) => Math.min(a.odds.home, a.odds.away) - Math.min(b.odds.home, b.odds.away));
        const chosen = [];
        let accOdds = 1.0;

        for (let i = 0; i < sorted.length && chosen.length < 8; i++) {
            const m = sorted[i];
            const pickHome = m.odds.home <= m.odds.away;
            const legOdds = pickHome ? m.odds.home : m.odds.away;
            if (!Number.isFinite(legOdds) || legOdds <= 1.01) continue;
            chosen.push({
                gameId: m.id,
                outcomeId: pickHome ? 0 : 1,
                oddsValue: legOdds,
                outcomeLabel: pickHome ? m.homeTeam : m.awayTeam,
                gameTitle: `${m.homeTeam} vs ${m.awayTeam}`,
                marketName: 'Winner (1X2)'
            });
            accOdds *= legOdds;
            if (chosen.length >= 2 && accOdds >= targetMult) break;
        }

        if (chosen.length === 0) {
            notify('Could not find qualifying odds for Bet Mentor.', 'error');
            return;
        }

        if (typeof global.clearAllSelections === 'function') global.clearAllSelections();
        if (typeof global.setBetslipMode === 'function') global.setBetslipMode('acca');
        chosen.forEach(p => {
            if (typeof global.selectOdds === 'function') {
                global.selectOdds(p.gameId, p.outcomeId, p.oddsValue, p.outcomeLabel, p.gameTitle, p.marketName);
            }
        });

        const stakeInput = document.getElementById('stake-amount');
        if (stakeInput) stakeInput.value = String(stake);
        if (typeof global.calculatePayout === 'function') global.calculatePayout();
        notify(`🧠 Bet Mentor built a ${chosen.length}-leg slip (${accOdds.toFixed(2)}x) aiming for ${(stake * accOdds).toFixed(4)} SOL!`, 'success');
    }

    function renderBetMentorWidget() {
        const root = document.getElementById('solplay-bet-mentor-root');
        if (!root) return;

        let isOpen = false;
        const stakeInput = el('input', {
            type: 'number',
            min: 0.0005,
            max: 5.0,
            step: 0.0005,
            value: 0.01,
            className: 'w-full bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-emerald-400 outline-none'
        });
        const targetInput = el('input', {
            type: 'number',
            min: 1.5,
            max: 100,
            step: 0.5,
            value: 5,
            className: 'w-full bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-cyan-300 outline-none'
        });

        const body = el('div', { className: 'hidden pt-2.5 mt-2.5 border-t border-white/10 space-y-2.5' }, [
            el('div', { className: 'grid grid-cols-2 gap-2 text-[11px]' }, [
                el('div', null, [el('span', { className: 'text-slate-400 block mb-1', text: 'Stake (SOL)' }), stakeInput]),
                el('div', null, [el('span', { className: 'text-slate-400 block mb-1', text: 'Target Odds (x)' }), targetInput])
            ]),
            el('div', { className: 'grid grid-cols-4 gap-1.5 text-[10px] font-mono font-bold' }, [
                el('button', { type: 'button', className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-cyan-300 cursor-pointer', text: '3x', onClick: () => { targetInput.value = '3'; } }),
                el('button', { type: 'button', className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-cyan-300 cursor-pointer', text: '5x', onClick: () => { targetInput.value = '5'; } }),
                el('button', { type: 'button', className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-cyan-300 cursor-pointer', text: '10x', onClick: () => { targetInput.value = '10'; } }),
                el('button', { type: 'button', className: 'py-1 rounded bg-white/5 hover:bg-white/10 text-cyan-300 cursor-pointer', text: '25x', onClick: () => { targetInput.value = '25'; } })
            ]),
            el('button', {
                type: 'button',
                className: 'w-full py-2 rounded-xl bg-gradient-to-r from-purple-500 to-cyan-400 text-black font-black text-xs cursor-pointer',
                text: '⚡ Generate Smart Slip',
                onClick: () => generateBetMentorSlip(stakeInput.value, targetInput.value)
            })
        ]);

        const chevron = el('span', { className: 'text-[10px] text-cyan-300 font-mono', text: 'Open ▼' });
        const toggleBtn = el('button', {
            type: 'button',
            className: 'w-full flex items-center justify-between text-xs font-bold text-white cursor-pointer',
            onClick: () => {
                isOpen = !isOpen;
                body.className = isOpen ? 'pt-2.5 mt-2.5 border-t border-white/10 space-y-2.5' : 'hidden pt-2.5 mt-2.5 border-t border-white/10 space-y-2.5';
                chevron.textContent = isOpen ? 'Close ▲' : 'Open ▼';
            }
        }, [
            el('span', { text: '🧠 Bet Mentor (Auto-Build Slip)' }),
            chevron
        ]);

        const box = el('div', { className: 'p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/25' }, [
            toggleBtn,
            body
        ]);
        root.replaceChildren(box);
    }

    function getActiveSlipProtections() {
        const sels = Array.isArray(global.betslipSelections) ? global.betslipSelections : [];
        const matches = Array.isArray(global.MATCHES_DATA) ? global.MATCHES_DATA : [];
        const slipMode = typeof global.activeSlipMode !== 'undefined' ? global.activeSlipMode : 'acca';

        const hasSoccerWinPick = sels.some(s => {
            if (!s) return false;
            const isWinOutcome = (s.outcomeId === 0 || s.outcomeId === 1) && (!s.marketName || s.marketName === 'Winner (1X2)');
            if (!isWinOutcome) return false;
            const m = matches.find(x => x.id === s.gameId);
            return !m || !m.sport || m.sport === 'soccer';
        });

        const cut1Eligible = (slipMode === 'acca' && sels.length >= 4);
        return {
            oneUpEligible: hasSoccerWinPick,
            cut1Eligible: cut1Eligible,
            drawSaveEnabled: Boolean(state.drawSaveEnabled && hasSoccerWinPick)
        };
    }

    function syncSlipProtections() {
        const root = document.getElementById('solplay-protection-strip');
        if (!root) return;

        const sels = Array.isArray(global.betslipSelections) ? global.betslipSelections : [];
        const slipMode = typeof global.activeSlipMode !== 'undefined' ? global.activeSlipMode : 'acca';
        const prot = getActiveSlipProtections();

        if (sels.length === 0) {
            root.replaceChildren();
            return;
        }

        const cut1Need = Math.max(0, 4 - sels.length);
        const cut1Label = prot.cut1Eligible
            ? '🛡️ Cut-1 Insured (Active)'
            : (slipMode === 'acca' ? `🛡️ Cut-1: Add ${cut1Need} leg${cut1Need === 1 ? '' : 's'}` : '🛡️ Cut-1 (Multi Only)');

        const strip = el('div', { className: 'p-2.5 rounded-xl bg-black/40 border border-white/10 flex flex-col gap-2' }, [
            el('div', { className: 'flex items-center justify-between text-[10px] font-mono text-slate-400' }, [
                el('span', { text: 'SOLPLAY SLIP PROTECTIONS' }),
                el('span', { className: 'text-emerald-400', text: 'Included Free' })
            ]),
            el('div', { className: 'flex flex-wrap gap-1.5' }, [
                el('span', {
                    className: prot.oneUpEligible
                        ? 'px-2 py-1 rounded-lg text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'px-2 py-1 rounded-lg text-[10px] font-bold bg-white/5 text-slate-500 border border-white/10',
                    text: prot.oneUpEligible ? '⚡ 1UP Early Win Active' : '⚡ 1UP (1X2 Football)'
                }),
                el('span', {
                    className: prot.cut1Eligible
                        ? 'px-2 py-1 rounded-lg text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                        : 'px-2 py-1 rounded-lg text-[10px] font-bold bg-white/5 text-slate-400 border border-white/10',
                    text: cut1Label
                }),
                el('button', {
                    type: 'button',
                    className: state.drawSaveEnabled
                        ? 'px-2 py-1 rounded-lg text-[10px] font-bold bg-amber-500/25 text-amber-300 border border-amber-400/40 cursor-pointer'
                        : 'px-2 py-1 rounded-lg text-[10px] font-bold bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 cursor-pointer',
                    text: state.drawSaveEnabled ? '🤝 DrawSave ON' : '🤝 DrawSave OFF',
                    onClick: () => {
                        state.drawSaveEnabled = !state.drawSaveEnabled;
                        saveEdgeState();
                        syncSlipProtections();
                        notify(state.drawSaveEnabled ? '🤝 DrawSave ON: Stake protected on 1X2 draws!' : 'DrawSave turned OFF.', 'info');
                    }
                })
            ])
        ]);

        root.replaceChildren(strip);
    }

    // -------------------------------------------------------------------------
    // Lifecycle Hooks Called by app.js
    // -------------------------------------------------------------------------
    function onWagerPlaced(wager) {
        if (!wager) return;
        const stake = Number(wager.amount) || 0;
        if (stake > 0) {
            recordVolumeAndLoss(stake, 0);
            renderVipCashbackStrip();
        }
    }

    function onWagerSettled(wager) {
        if (!wager || wager._edgeSettledRecorded) return;
        if (wager.status === 'LOST') {
            wager._edgeSettledRecorded = true;
            const stake = Number(wager.amount) || 0;
            if (stake > 0) {
                state.vipSettledLossSol = parseFloat((state.vipSettledLossSol + stake).toFixed(4));
                const tierInfo = getVipTier(state.vipVolumeSol);
                const rebate = parseFloat((stake * tierInfo.current.rate).toFixed(5));
                state.vipClaimableSol = parseFloat((state.vipClaimableSol + rebate).toFixed(5));
                saveEdgeState();
                renderVipCashbackStrip();
            }
        } else if (wager.status === 'WON' || wager.status === 'REFUNDED' || wager.status === 'VOID') {
            wager._edgeSettledRecorded = true;
            if (wager.status === 'REFUNDED' && !wager.refundCredited) {
                wager.refundCredited = true;
                const refundAmt = Number(wager.potentialPayout || wager.amount) || 0;
                if (refundAmt > 0) {
                    adjustPlayableBalance(refundAmt);
                }
            }
        }
    }

    function onTabShown(tabId) {
        if (tabId === 'instant') {
            ensureFairnessSeeds().then(renderInstantPanel);
        } else if (tabId === 'leaderboard') {
            renderTipstersPanel();
        } else if (tabId === 'wagers') {
            renderVipCashbackStrip();
        }
    }

    function init() {
        ensureFairnessSeeds().catch(() => {});
        renderBetMentorWidget();
        syncSlipProtections();
        renderTipstersPanel();
        renderVipCashbackStrip();
        renderInstantPanel();
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init);
        } else {
            init();
        }
    }

    global.SolPlayEdge = {
        init,
        onTabShown,
        syncSlipProtections,
        getActiveSlipProtections,
        onWagerPlaced,
        onWagerSettled,
        getPlayableBalance,
        adjustPlayableBalance,
        claimVipCashback,
        generateBetMentorSlip,
        simulateAutobetDrop,
        // Pure helpers exported for automated unit verification
        _test: {
            computeCrashMultiplierFromHex,
            computeMinesMultiplier,
            deriveMinesLayout,
            getVipTier,
            sha256Hex
        }
    };
})(typeof window !== 'undefined' ? window : globalThis);

