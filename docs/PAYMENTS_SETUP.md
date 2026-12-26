# Square payments on RhozeOS

Fan pledges and brand packages charge a card through Square. Investor interest does not take a payment. The access token lives only in Supabase secrets.

Project: `puielauovddatgqvgxdy`
Location: `DDWDTXBFW3T4R`

## 1. Run the SQL

In the Supabase SQL editor, run `docs/apply_payments.sql` once. It adds Square ids on pledges and sponsorship requests, publishes fan agreement v2, and makes public totals count only paid pledges.

## 2. Set secrets

```bash
supabase secrets set \
  SQUARE_ACCESS_TOKEN="your production access token" \
  SQUARE_LOCATION_ID="DDWDTXBFW3T4R" \
  SQUARE_ENVIRONMENT="production" \
  SQUARE_WEBHOOK_SIGNATURE_KEY="the signature key from the Square webhook" \
  SQUARE_WEBHOOK_URL="https://puielauovddatgqvgxdy.supabase.co/functions/v1/square-webhook" \
  --project-ref puielauovddatgqvgxdy
```

`SQUARE_WEBHOOK_URL` must be the exact notification URL saved in the Square webhook. The signature check uses that string plus the raw body.

Do not put `SQUARE_ACCESS_TOKEN` in the browser, in Vite env, or in this repo.

## 3. Deploy these functions

```bash
supabase functions deploy square-pledge-checkout --project-ref puielauovddatgqvgxdy
supabase functions deploy square-webhook --project-ref puielauovddatgqvgxdy
supabase functions deploy square-refund-pitch --project-ref puielauovddatgqvgxdy
supabase functions deploy square-brand-invoice --project-ref puielauovddatgqvgxdy
```

| Function | Who calls it | What it does |
| --- | --- | --- |
| `square-pledge-checkout` | Signed-in fan | Saves a pending pledge and opens a Square payment link in CAD. |
| `square-webhook` | Square | Verifies the HMAC. A completed payment marks the pledge paid. A completed refund marks it refunded. |
| `square-refund-pitch` | Admin | Refunds every paid pledge on a pitch whose goal was missed. |
| `square-brand-invoice` | Pitch creator | Accepts a sponsorship request and emails a Square invoice for the full package. |

## 4. Square dashboard

Create a webhook subscription for `payment.updated`, `refund.created`, and `refund.updated`, pointed at the URL above. Copy its signature key into `SQUARE_WEBHOOK_SIGNATURE_KEY`.

After a fan pays, Square sends them back to `/pitch/<slug>?pledged=1`. The page says the charge is being confirmed. The public total moves only when the webhook marks the pledge paid.

## USDC on Solana (second rail)

Square stays the card path. Fans can also pay USDC from the same Back sheet.

1. Run `docs/apply_phase2_backer_pass.sql` once.
2. Run `docs/apply_mainnet_payment_security.sql` once. It allows mainnet cluster strings, binds each USDC signature to one pledge, and stops browsers from writing settlement columns.
3. Deploy `usdc-pledge-start`, `verify-backer-settlement`, `holder-gate`, and `square-webhook`.
4. Set production Vite env: `VITE_SOLANA_ENV=mainnet-beta` and a mainnet `VITE_SOLANA_RPC_URL`.
5. Set Edge secrets: `SOLANA_ENV=mainnet`, `SOLANA_RPC_URL`, `BACKER_USDC_TREASURY` (or `SOLANA_TREASURY_WALLET`), and `BACKER_PASS_SIGNER_SECRET` for the memo receipt. If the signer secret is missing, the pass row still issues and Backstage still unlocks.
