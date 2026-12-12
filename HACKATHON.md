# Rhozeland Backer — Superteam Earn / CoinGecko API Long Tail

Consumer Apps. RhozeOS is the existing app. The new feature is the Backer desk.

A backer opens a project, connects a Solana wallet, and sees the amount in CAD, USD, and SOL. CoinGecko supplies the rates, the history, and the liquidity check. The backer settles test SOL on DevNet. RhozeOS checks the transfer and writes a Backer Pass. A later screen splits that pool and prints unsigned DevNet payout instructions.

The sentence on the screen is: **Test network. No real funds. Not an investment.**

Price data by [CoinGecko](https://www.coingecko.com/).

## What is new since 1 Dec 2026

These three commits are the feature. Dates are the git author time.

| When | Commit | Pull request | What landed |
| --- | --- | --- | --- |
| 7 Dec 2026, 21:25 ET | [`92bfc3f7`](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/commit/92bfc3f72c6bb6fc71711322b7f5b0f00fe35f7a) | [#27](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/pull/27) | The desk, the pitch card, the CoinGecko quote, the liquidity check, the token chart, and DevNet settlement |
| 7 Dec 2026, 21:36 ET | [`f3e1bd23`](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/commit/f3e1bd23263bfe076c464c9a3ece3f8bbd95e2b6) | [#28](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/pull/28) | Pool fallback when a mint has no CoinGecko coin page, and the demo seed |
| 7 Dec 2026, 23:42 ET | [`4b722949`](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/commit/4b722949d0d5387a964d5fc75172df3caa915aef) | [#29](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/pull/29) | Splits, dry-run payouts, Backer Passes, holder gating, the distribution hand-off, and an optional project coin |

Other merges in the first days of December (wallet proof and token registration) are older product work. They are not this entry.

A project coin is optional. Leave the switch off and the desk still quotes and settles. The video does not open on a ticker.

## How CoinGecko is used

The browser never calls CoinGecko. Edge functions read the secret `COINGECKO_API_KEY` and send it as `x-cg-pro-api-key` to `https://pro-api.coingecko.com/api/v3`.

| Function | Endpoint | What the backer sees |
| --- | --- | --- |
| `coingecko-quote` | `GET /simple/price?ids=solana&vs_currencies=cad,usd&include_last_updated_at=true` | Live SOL price in CAD and USD |
| `coingecko-quote` | `GET /simple/token_price/solana` | A linked mint's USD price, only when a mint is stored |
| `coingecko-quote` | `GET /onchain/networks/solana/tokens/{mint}/pools` | Fallback price from the deepest pool when the simple token price is empty |
| `liquidity-check` | no mint | `{ "pass": null, "reason": "No token linked" }` and no CoinGecko call |
| `liquidity-check` | `GET /onchain/networks/solana/tokens/{mint}/pools` | Reserve and 24h volume of the deepest pool |
| `liquidity-check` | `GET /onchain/networks/solana/tokens/{mint}` | Symbol on the badge |
| `token-dashboard` | `GET /onchain/networks/solana/tokens/{mint}` | Price, FDV, market cap |
| `token-dashboard` | `GET /onchain/networks/solana/tokens/{mint}/pools` | Top pool and the liquidity check |
| `token-dashboard` | `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour` | Hourly historical closes |
| `token-dashboard` | `GET /onchain/networks/solana/pools/{pool}/trades` | Recent market trades |
| `token-dashboard` | `GET /simple/price` | Turns the USD price into CAD |

Quotes cache for 45 seconds. Liquidity and the dashboard cache for 60 seconds. A quote older than 15 minutes, or a SOL price that moved more than 5%, has to be fetched again before settlement.

Every price on the pitch card, the quote panel, the chart, and the liquidity badge shows **Price data by CoinGecko** and links to https://www.coingecko.com/.

## How Solana and DevNet are used

Settlement is DevNet only.

- The wallet signs a SOL transfer. The desk passes a DevNet connection (`https://api.devnet.solana.com`) into that send, so the global wallet provider can stay where the rest of RhozeOS left it.
- `verify-backer-settlement` loads the signature on DevNet. It checks that the transaction succeeded, that the treasury is in the account list, and that the lamports sit within 1% under the quote and 5% over it.
- It does not call `verify-sol-payment`. That older function watches mainnet and adds credits.
- A verified backing writes a Backer Pass row on DevNet. The on-chain mint column stays empty until a later minter.
- The Explorer link uses `cluster=devnet`.
- `run-collab-payout` takes the verified pool, applies the platform fee first (default 0), splits the rest, and writes unsigned DevNet transfer instructions. It does not sign and it does not broadcast.
- `holder-gate` unlocks a supporters-only note when the wallet holds a DevNet pass, or a DevNet balance of that project's coin. A mainnet balance does not unlock it.

## Architecture

```
rhozeland.com  --hand-off-->  distribution-handoff  -->  roster + pitch
browser        --quote----->  coingecko-quote, liquidity-check, token-dashboard
browser        --sign SOL-->  DevNet
browser        --verify---->  verify-backer-settlement  -->  backing + pass
creator        --dry run-->  run-collab-payout  -->  payout_runs + unsigned instructions
browser        --gate------>  holder-gate
```

Supabase holds the rows (`backings`, `price_cache`, `project_coins`, `backer_passes`, `payout_runs`, `distribution_handoffs`). The React app is Vite. Routes: `/pitch/:projectId` (public), `/backer` and `/backer/:projectId` (signed in), `/collab/:projectId` (signed in).

## Setup

Names only. Values stay in the Supabase secret screen or a local env file that is not committed.

Server secrets:

- `COINGECKO_API_KEY`
- `DISTRIBUTION_HANDOFF_SECRET`
- `BACKER_DEVNET_TREASURY` (optional override)
- `LIQUIDITY_MIN_RESERVE_USD` and `LIQUIDITY_MIN_VOLUME_24H_USD` (optional)
- `BACKER_DEVNET_PAYER_SECRET` (reserved for a later signer; the dry run does not read it)
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (provided by Supabase to the functions)

Client names:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_SUPABASE_PROJECT_ID`
- `VITE_BACKER_DEVNET_TREASURY` (optional public override)

Apply, in order, `supabase/migrations/20261208160000_backer_desk.sql`, `supabase/migrations/20261208173000_backer_pitch_feed.sql`, and `supabase/migrations/20261208190000_collab_payouts_passes.sql`.

Deploy `coingecko-quote`, `liquidity-check`, `token-dashboard`, `verify-backer-settlement`, `distribution-handoff`, `run-collab-payout`, and `holder-gate`.

There is no GitHub Action that deploys them. `.github/workflows/ci.yml` runs typecheck, lint, the Vite build, and tests. A Supabase job in that file is commented out and would only lint a local database. `.github/workflows/file-ext-tests.yml` runs file-extension tests. Neither workflow references `SUPABASE_ACCESS_TOKEN`.

## Demo flow

1. Sign in. Open `/pitch/<project id>`. Read the CAD goal, the USD and SOL lines, and the CoinGecko credit.
2. Open `/backer/<project id>`. Connect the wallet. It must be set to DevNet and hold test SOL.
3. Type an amount. Read CAD, USD, and SOL. If a mint is linked, read the liquidity badge or the hourly chart. If none is linked, the desk says **No token linked**.
4. Press **Settle on DevNet**. Approve in the wallet. Wait until the row is verified and the Explorer link says `cluster=devnet`.
5. Open `/collab/<project id>`. Save splits that sum to 100. Press **Dry-run payout** and show the unsigned instructions.
6. Check a wallet with **holder-gate**. A pass or a DevNet coin balance opens the supporters-only note.
7. Say that rhozeland.com sends the project in. RhozeOS stores the team and takes the money side.

The spoken version is [DEMO_SCRIPT.md](DEMO_SCRIPT.md). Stay on these three routes. Do not open credits, rewards, or the creator pass.

## What still blocks a live recording

Checked 10 Dec 2026 against Supabase project `puielauovddatgqvgxdy` and the Lovable project Rhozeland Creator OS.

- All seven functions answer **404**. They are in git and not deployed.
- The live `projects` table has none of `devnet_treasury`, `pitch_ask_cad`, `backer_tokenized`, or `collab_platform_fee_bps`. The three migrations are not applied, so passes, splits, and project coins are not there either.
- Lovable's Rhozeland Creator OS follows the branch `lovable/dev`, not `main`. Publishing that project does not pick up this desk until someone syncs `main` into it.
- `supabase/seed/backer_demo.sql` is manual. It refuses to run until `owner_id` is a real user. It only names Rhozeland $RHOZE, Server Incognito, Cozal, and Ooak.
- The desk shows CoinGecko errors until `COINGECKO_API_KEY` is set. It does not invent a price.
- The wallet app has to be on DevNet. Faucet SOL has no dollar value.

No CoinGecko key, service-role key, or hand-off secret is stored in git. Committed env files name `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, and `VITE_PAYMENTS_CLIENT_TOKEN`. The payments name is a client token (test prefix in development, live prefix in production). The Backer desk does not use it. History mentions `SUPABASE_TEST_SERVICE_ROLE_KEY` as an environment variable for integration tests, with a placeholder, not a value.
