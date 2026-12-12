# Rhozeland Backer

Rhozeland Backer is a desk inside RhozeOS. A backer opens a project, types an amount, and sees that amount in CAD, USD, and SOL. CoinGecko supplies the rates. If the project has a linked Solana token, the desk also shows a liquidity check. The backer then sends test SOL on Devnet to the project's Devnet treasury. RhozeOS checks the signature, the treasury, and the amount, and marks the backing verified.

This is a test-network tool for the Superteam x CoinGecko Long Tail hackathon (Consumer Apps). It does not sell tokens and it does not touch mainnet. The people who support a project are backers. The act is a backing.

The line on the desk says it plainly: **Test network. No real funds. Not an investment.**

## What you click

1. Sign in to RhozeOS.
2. rhozeland.com sends a project to distribution with its `project_id`. Open `/pitch/<project_id>` for the pitch card, then `/backer/<project_id>` for the desk. A project with no mint shows **No token linked**. A project with Tokenize on shows the dashboard.
3. The pitch card leads with the CAD goal. CoinGecko fills in USD and SOL. On the desk, type an amount (CAD first) and read the quote.
4. Read the quote panel. It links **Price data by CoinGecko**.
5. If the project has a mint, read the liquidity badge (reserve, 24h volume, pass or fail).
6. The project owner pastes a Devnet treasury address and saves it.
7. Set your wallet to Devnet, then press **Settle on DevNet**.
8. Open the Solana Explorer link (`cluster=devnet`).

A failed liquidity check does not block the test transfer. It is a warning, not a buy button.

## CoinGecko

The browser never calls CoinGecko. Four edge functions read the secret `COINGECKO_API_KEY` and send it as the `x-cg-pro-api-key` header to `https://pro-api.coingecko.com/api/v3`.

| Function | Endpoint | What it is for |
| --- | --- | --- |
| `coingecko-quote` | `GET /simple/price?ids=solana&vs_currencies=cad,usd` | SOL price in CAD and USD |
| `coingecko-quote` (only if a mint is linked) | `GET /simple/token_price/solana` | That token's USD price |
| `liquidity-check` | no mint in the body | `{ "pass": null, "reason": "No token linked" }` with no CoinGecko call |
| `liquidity-check` | `GET /onchain/networks/solana/tokens/{mint}/pools` | Reserve and 24h volume of the deepest pool |
| `liquidity-check` | `GET /onchain/networks/solana/tokens/{mint}` | Token symbol on the badge |
| `token-dashboard` | `GET /onchain/networks/solana/tokens/{mint}` | Price, FDV, market cap, 24h volume |
| `token-dashboard` | `GET /onchain/networks/solana/tokens/{mint}/pools` | Top pool, reserve, liquidity check |
| `token-dashboard` | `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour` | Hourly price chart |
| `token-dashboard` | `GET /onchain/networks/solana/pools/{pool}/trades` | Recent market trades |
| `token-dashboard` | `GET /simple/price` (shared with the quote) | Turns the USD price into CAD |

`coingecko-quote` draws the CAD / USD / SOL panel on the desk. When a mint has no coin page, the token price falls back to the deepest pool on `/onchain/networks/solana/tokens/{mint}/pools`. `liquidity-check` is the badge when a mint is linked but the token dashboard is off. Thin liquidity is called out in words. A pool with no volume says "No trading yet" instead of a zero or an error. `token-dashboard` is the read-only market view when Tokenize is on. It does not buy, sell, or mint.

If a project has no DevNet treasury of its own, settlement uses the $RHOZE deployer `6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr`. Set `VITE_BACKER_DEVNET_TREASURY` or the function secret `BACKER_DEVNET_TREASURY` to override it. That address is already public in this repo. The CoinGecko key stays a secret.

Rates are cached in `price_cache` for 45 seconds. Liquidity and the token dashboard are cached for 60 seconds. That keeps the Analyst plan inside a small call budget.

These endpoints are real and documented, and this desk does not call them on every keystroke:

- `GET /key` confirms the secret. Use it once when you set the key, not on every quote.
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour` is the hourly chart. The desk does not draw that chart.

Default liquidity gates are 1,000 USD reserve and 250 USD of 24h volume on the deepest pool. Override them with the function secrets `LIQUIDITY_MIN_RESERVE_USD` and `LIQUIDITY_MIN_VOLUME_24H_USD` if a demo mint is smaller.

## Solana

Settlement is Devnet only.

- The wallet signs a SOL transfer to `projects.devnet_treasury`.
- The connection is `https://api.devnet.solana.com` (`clusterApiUrl("devnet")` in `src/lib/solana-devnet.ts`).
- `verify-backer-settlement` loads that signature on Devnet. It checks the same three things as the existing `verify-sol-payment` function: the transaction succeeded, the treasury is in the account list, and the lamports are within 1% of the quote. It also refuses a transfer more than 5% above the quote.
- It does **not** call `verify-sol-payment`. That function watches mainnet and adds RhozeOS credits against one platform wallet. The desk must not do either.
- The Explorer link is `https://explorer.solana.com/tx/<signature>?cluster=devnet`.
- The `backings.network` column can only be `devnet`.

Before you approve, switch the wallet to Devnet. In Phantom: Settings, Developer Settings, Testnet Mode, then Devnet. Fund it from a Devnet faucet. Those coins have no dollar value.

## Setup

Work on the branch `feature/backer-desk`. Do not merge it to `main`. Main syncs to the live Lovable app.

From the repo root, with the [Supabase CLI](https://supabase.com/docs/guides/cli) logged in to project `puielauovddatgqvgxdy`:

```sh
# Secret stays on the server. Do not put it in a client env file or commit it.
supabase secrets set COINGECKO_API_KEY=your_key_here --project-ref puielauovddatgqvgxdy

supabase functions deploy coingecko-quote --project-ref puielauovddatgqvgxdy
supabase functions deploy liquidity-check --project-ref puielauovddatgqvgxdy
supabase functions deploy verify-backer-settlement --project-ref puielauovddatgqvgxdy
supabase functions deploy token-dashboard --project-ref puielauovddatgqvgxdy

supabase db push --project-ref puielauovddatgqvgxdy
```

`db push` applies `supabase/migrations/20261208160000_backer_desk.sql` and `supabase/migrations/20261208173000_backer_pitch_feed.sql`. You can paste both files into the Supabase SQL editor, desk migration first. They add `projects.devnet_treasury`, the pitch and tokenize columns, `backings`, and `price_cache`. They do not change credit purchases.

Also deploy `token-dashboard` with the other three functions. All four live under `supabase/functions/`.

The four verified campaigns are in `supabase/seed/backer_demo.sql`. Run that file yourself in the SQL editor. It is not a migration, so a database push will not insert it. It adds Rhozeland $RHOZE, Server Incognito, Cozal, and Ooak. Fill in your user id before you run it. Only $RHOZE is given a mint, because that address is already public.

Optional, once, to see that the key is alive:

```sh
curl -s -H "x-cg-pro-api-key: $COINGECKO_API_KEY" \
  https://pro-api.coingecko.com/api/v3/key
```

Then:

```sh
npm install
npm test
npm run dev
```

Open `http://localhost:8080/backer`.

### What you still have to do

1. Set `COINGECKO_API_KEY` on the Supabase project. The repo does not contain it.
2. Deploy the three edge functions above.
3. Apply the migration.
4. On the project you will demo, paste a Devnet address you control into **Devnet treasury** and save.
5. Put Devnet SOL in the wallet you will click with.
6. Record the demo from `docs/backer-demo-script.md` (about three minutes).

The new tables are additive. The live app keeps working if you apply them before this branch is merged. Merging to `main` is a separate decision, because that branch publishes to Lovable.

## Data rules

- A backer can insert a row only as `quoted` on `devnet`.
- They can move it to `signed` (with a signature) or `failed`.
- They cannot set `verified`. `verify-backer-settlement` does that with the service role after the chain check, and it rewrites the CAD, USD, and SOL figures from the SOL that actually arrived.
- A quote older than 15 minutes, or a SOL price that moved more than 5%, has to be fetched again.
- `price_cache` has no client policy. Only the edge functions read it.
- Verified rows on a public project can be read by anyone. Other rows are visible to the backer and the project owner.

## Tests

```sh
npm test
```

`src/lib/backer-quote.test.ts` covers the conversion math, lamport rounding, quote age, the payment band, and the liquidity reasons. `src/components/backer/QuotePanel.test.tsx` covers the CAD, USD, and SOL panel, the CoinGecko credit, and the test-network sentence.
