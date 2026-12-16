# RhozeOS

For fans and small brands in Toronto who want to back a real creative project (a game, a show, a campaign) but do not hold crypto and cannot read a long-tail Solana token chart. RhozeOS lets them back in Canadian dollars. CoinGecko data makes the small tokens behind those projects readable.

The live code for rhozeland.app is on the `lovable/dev` branch. The file paths below point there.

Rhozeland is a Toronto content house. The live site is [rhozeland.app](https://rhozeland.app).

## Try it in 2 minutes

No sign-in.

1. Open [rhozeland.app/pitch](https://rhozeland.app/pitch) in Flow. Swipe the live pitches: Cozal: Live Run, FUS Freestyles: Season 2 (the card loops a short clip), Rhozeland, Solstalgia Mall, and Server Incognito.
2. On a card, open the deal room. Solstalgia is [rhozeland.app/pitch/solstalgia-mall](https://rhozeland.app/pitch/solstalgia-mall). You see the goal in CAD, how the project makes money, and Back this.
3. Open [rhozeland.app/pitch/solstalgia-mall/studio?demo=1](https://rhozeland.app/pitch/solstalgia-mall/studio?demo=1). The Studio page shows the planned allocation, then a live CoinGecko card: price, FDV, market cap, liquidity, holders, a 24 hour and 7 day chart, and a compare of $SOLSTALGIA, Server Incognito, and $RHOZE.

## CoinGecko data

The browser does not call CoinGecko. [`src/lib/studio-market.ts`](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/blob/lovable/dev/src/lib/studio-market.ts) calls the `studio-market` function with a mint. That function is [`supabase/functions/studio-market/index.ts`](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/blob/lovable/dev/supabase/functions/studio-market/index.ts). It uses [`supabase/functions/_shared/coingecko.ts`](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/blob/lovable/dev/supabase/functions/_shared/coingecko.ts), which calls `https://pro-api.coingecko.com/api/v3` with the server key `COINGECKO_API_KEY`.

For each of the three mints it requests:

- `/onchain/networks/solana/tokens/{mint}` for `price_usd`, `fdv_usd`, `market_cap_usd`, `volume_usd.h24`, and `total_reserve_in_usd`
- `/onchain/networks/solana/tokens/{mint}/pools` for the deepest pool, then the same price, FDV, market cap, volume, and `reserve_in_usd`
- `/onchain/networks/solana/tokens/{mint}/info` for `holders.count`
- `/onchain/networks/solana/pools/{pool}/ohlcv/hour?aggregate=1&limit=168&currency=usd` for the chart

Liquidity on the card is `total_reserve_in_usd` from the token, or `reserve_in_usd` from the pool when the token field is empty.

Parsing lives in [`supabase/functions/_shared/backer-math.ts`](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/blob/lovable/dev/supabase/functions/_shared/backer-math.ts) (`parseTokenSnapshot`, `pickTopPool`, `parseOhlcv`). A 429 is retried up to four times. A fresh row is stored for 60 seconds in `public.price_cache` ([`supabase/functions/_shared/price-cache.ts`](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/blob/lovable/dev/supabase/functions/_shared/price-cache.ts)). The browser keeps the same payload in memory for 60 seconds. If the key is missing the function says CoinGecko is not configured. If there is no price it does not invent one, and the card keeps checking.

When `market_cap_usd` is empty and `fdv_usd` is present, [`src/components/pitch/StudioMarket.tsx`](https://github.com/rhozeland/RHOZE-OS-Productivty-Studio/blob/lovable/dev/src/components/pitch/StudioMarket.tsx) still labels a Market cap slot, fills it with the FDV number, and prints: "Market cap was not in this feed, so that figure is the FDV."

## Solana

These three SPL tokens are already on Solana. Holder count and price come from the CoinGecko on-chain calls above, not from a wallet in the browser.

| Token | Mint | Solscan | GeckoTerminal |
| --- | --- | --- | --- |
| $SOLSTALGIA | `BCvZGbtXwBxUGuKQnLAhaa2gKFCYGAYm5g9zUdbJpump` | [Solscan](https://solscan.io/token/BCvZGbtXwBxUGuKQnLAhaa2gKFCYGAYm5g9zUdbJpump) | [GeckoTerminal](https://www.geckoterminal.com/solana/tokens/BCvZGbtXwBxUGuKQnLAhaa2gKFCYGAYm5g9zUdbJpump) |
| Server Incognito | `FTsoBhqgzNGjDSdcwMTn75N867twqeeDhYVPHcaKpump` | [Solscan](https://solscan.io/token/FTsoBhqgzNGjDSdcwMTn75N867twqeeDhYVPHcaKpump) | [GeckoTerminal](https://www.geckoterminal.com/solana/tokens/FTsoBhqgzNGjDSdcwMTn75N867twqeeDhYVPHcaKpump) |
| $RHOZE | `7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump` | [Solscan](https://solscan.io/token/7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump) | [GeckoTerminal](https://www.geckoterminal.com/solana/tokens/7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump) |

Backing stays in CAD because the people this is for do not hold a wallet, and the public back button does not ask for one. A new token is not part of that path. In `src/pages/LaunchHelperPage.tsx` a creator can paste a mint later. That screen is labeled DevNet and pre-audit: a bonding-curve launch stays on Solana DevNet until a mainnet audit. The public Start a Pitch flow does not create a token.

Not live: there is no CAD to SOL conversion on the public back flow, no live liquidity check, no Phantom prompt, and no distribution hand-off.

## Run it locally

The judge path above needs no install. To run the app yourself:

```sh
npm install
npm run dev
```

`npm run dev` is Vite in development mode. It reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (`src/integrations/supabase/client.ts`). This repo's committed development env file supplies those public names, so pitches load without you pasting a key. `.env.example` only names `VITE_PRIVY_APP_ID`. Leave that empty and the loyalty wallet stays off.

`COINGECKO_API_KEY` is not a browser variable. The hosted `studio-market` function reads it. Point the app at that hosted project and the Studio page returns CoinGecko numbers without a key on your machine. A local function with no key returns "CoinGecko is not configured."

Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, Vite still starts, and the pitch list cannot load.

## Stack

Vite, React, TypeScript, Supabase, Square, CoinGecko.
