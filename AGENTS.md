

- The global `Buffer` in `src/main.tsx` comes from `safe-buffer`, never a direct `"buffer"` import: the preview dev server treats `buffer*` specifiers in app code as an empty Node built-in, which breaks the Solana libraries at startup.
- Typography and colour come only from the tokens in `src/index.css` (`--font-sans`, `--brand-*`, `--canvas-*`, `--glass`); `tailwind.config.ts` maps every font family to the one sans and every weight above medium to 500, so brand rules hold even where old classes remain.
- Full-bleed cards with white text over art use `src/components/CoverCard.tsx` (stable per-id fallback gradient, scrim, spring motion): one implementation keeps contrast and motion consistent across Pitch Room, Backer and SmartBoards.
- Browsing routes carry no auth guard; a write action calls `useAuthGate().requireAuth("Sign in to …")`, which opens the inline dialog and returns the visitor to the same URL after sign-in.
- `coingecko-quote` serves cached SOL rates to guests and looks up a token mint only for signed-in callers: each new mint costs a paid CoinGecko call.
- Privy is imported only in `src/components/wallet/PrivyLoyaltyWallet.tsx`, lazy-loaded by `LoyaltyWalletCard` for signed-in users when `privyAppId()` resolves: the env override/default stays centralized in `src/lib/loyalty-wallet.ts` to keep it additive to existing auth and wallet flows.
- Launch Helper rules (ticker, mint check, pricing states, the `linked_token_*` patch) live in `src/lib/launch-helper.ts`; user-facing copy there names no third-party launch brand, only "Launch on Solana".
- Interface motion uses the one `spring` exported from `src/lib/motion.ts`; no per-component stiffness/damping values, so every surface moves alike.
- Canvas surfaces (SmartBoard detail, release canvas, project board) share `src/components/canvas/{PillToolbar,SelectionFrame,CanvasInspector}.tsx`, the `.rz-canvas` / `.rz-liquid` / `.rz-sel` styles in `src/index.css` and the math in `src/lib/canvas-geometry.ts`: drags and resizes move the DOM node directly and write state/database once on release.
- Waitlist writes and first-visit welcome persistence live in `src/lib/waitlist.ts`: all waitlist forms share email validation, duplicate handling and the one browser-storage key so a dismissed or completed welcome stays closed.
