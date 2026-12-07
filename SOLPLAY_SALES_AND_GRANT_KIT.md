# SolPlay Grant, Devnet League & B2B Licensing Kit
**Product:** SolPlay (`https://solplay-delta.vercel.app`)  
**Rule #1:** Pitch SolPlay strictly as a **Free-to-Play Solana Devnet Beta** to users/grants — and pitch its **3 standalone technical modules** to licensed sportsbooks and investors. Never market an unlicensed site as a live real-money casino.  
**Rule #2:** Keep SolPlay strictly separated from SolWork B2B data sales.

---

## 1. What Is Live & Verifiable Today (100% Truthful Inventory)
* **Native Solana SBF Rust Program** (`src/lib.rs`, 11 instructions, Devnet `84AVToEkDwsMXNh77n156DYHaWJa2zVqi8han3qqVdAk`): Markets, non-custodial PDA wagers, 2% on-chain tipster copy royalty (`copy_creator`), LP liquidity pool (`DepositLp` / `WithdrawLp`), and refunds.
* **EA Sports FC Pro Open Odds Engine** (`FC_PRO_OPEN_ODDS_RATING_SYSTEM.md` + `/api/esports-sync`): Elo + Poisson model across 24 competitors + live Liquipedia tournament parser.
* **MultiHopper Devnet API** (`/api/multihopper.js`): Token-2022 ephemeral hop payout routing preview.
* **Live Devnet Telemetry & Tipster League** (`/api/telemetry.js` + Tipsters tab): Aggregates real connected wallets, wagers, volume, and 1-click cloned slips from Supabase (when env vars are active) with honest fallback labeling.
* **Edge Arcade Preview** (`solplay_edge.js`): Client-side interactive preview of SolCrash, SolMines, Bet Mentor, and Cut-1/1UP/DrawSave slip protections (moving to signed backend/Anchor PDAs on Mainnet).

---

## 2. 7-Day Free-to-Play Devnet Tipster Competition Playbook
**Goal:** Generate 50–200 real connected wallets, on-chain bets, and 1-click cloned slips in 7 days with **zero gambling license risk** and **zero house bankroll risk** (everyone bets free Devnet SOL; prizes are funded as a flat $100–$150 tournament marketing prize).

### Setup Checklist (2 Hours)
1. Confirm `SOLPLAY_SUPABASE_URL` and `SOLPLAY_SUPABASE_ANON_KEY` are set in Vercel environment variables so `/api/telemetry` reports `SOURCE: SUPABASE LIVE`.
2. Create a Telegram group (`SolPlay Devnet Tipster Cup`) and pin the rules:
   * Entry: 100% Free. Open `https://solplay-delta.vercel.app`, connect Phantom on **Solana Devnet** (or Instant Sandbox), claim free Devnet SOL.
   * Requirement: Minimum 10 settled Devnet wagers + share at least 2 slips in live chat so others can clone them.
   * Scoring: Top 3 wallets on the **Live Devnet Telemetry Leaderboard** by Net Profit (with bonus tie-breaker on **Copies Generated**) split **$150 USDC** ($75 / $50 / $25).
3. Post daily screenshots of the live `/api/telemetry` leaderboard in Telegram and on X to trigger FOMO and slip-cloning loops.
4. Export the final `/api/telemetry` numbers (`uniqueWallets`, `totalWagers`, `clonedWagersCount`) straight into your grant & investor applications.

---

## 3. Refreshed $15,000 Solana Foundation Grant Pitch
**Hook:**
> Traditional Web3 betting apps are text-only, lonely, and fail to retain users. **SolPlay** turns Solana's 400ms finality into a social, streaming-first Devnet sportsbook featuring **on-chain 1-click bet cloning with automatic 2% tipster royalties** (`src/lib.rs`), an **Elo/Poisson esports odds feed**, and **MultiHopper Token-2022 stealth payout routing**.

**Why Grant Reviewers Fund This:**
1. **Working Rust Smart Contract, Not Vaporware:** 11 compiled instructions on Devnet with real `WagerAccount.copy_creator` royalty accounting and LP reserve tracking (`reserved_liabilities`).
2. **Real Consumer Viral Mechanic:** Every winning copied slip generates multiple on-chain transactions (original wager + cloned wagers + 2% royalty payout).
3. **Verifiable Telemetry:** `/api/telemetry` exposes real Devnet user/wager/clone counts directly in the UI.
4. **Clear Milestone Plan ($15k):**
   * **M1 ($5k):** Complete automated oracle settlement hardening & move Edge Arcade (SolCrash/Mines + Cut-1) from client-side preview to signed server/PDA execution.
   * **M2 ($5k):** Run 2 structured Free-to-Play Devnet Tipster Tournaments targeting 500+ unique wallets and 5,000+ Devnet transactions.
   * **M3 ($5k):** Security audit prep & open-source SDK release for the 2% On-Chain Copy-Betting & MultiHopper routing primitives.

---

## 4. B2B White-Label / Module Licensing One-Pager (For Licensed Operators)
Instead of waiting for $140k liquidity + a Curaçao license to run B2C real-money betting yourself, pitch **already-licensed African & crypto sportsbooks** on licensing any of your 3 modules:

| Module | What the Licensed Operator Gets | Why They Buy It |
| :--- | :--- | :--- |
| **1. Social Bet-Cloning + 2% Royalty Engine** | Live chat slip cards + 1-click clone + automatic 2% tipster commission tracking (`src/lib.rs`) | Turns top bettors into unpaid affiliates who bring friends into the app every matchday. |
| **2. EA FC Pro Open Elo/Poisson Odds Feed** | 24-player rating model + automated Liquipedia/Battlefy parser (`/api/esports-sync`) | High-frequency 24/7 virtual football markets averaging 7.2 goals/match with sharp 5% margin. |
| **3. MultiHopper Stealth Payout Rail** | Token-2022 multi-hop payout routing API (`/api/multihopper`) with compliance screening hooks | Protects VIP high-roller winners from public wallet doxxing without touching illegal mixers. |

