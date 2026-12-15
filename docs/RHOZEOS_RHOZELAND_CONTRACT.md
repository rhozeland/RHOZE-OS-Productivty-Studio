# RhozeOS and rhozeland.com

Secret on both projects: `RHOZEOS_HANDOFF_SECRET`. It stays on the server.

## Continue to rhozeland.com

RhozeOS signs. rhozeland.com checks.

Browser path: `https://rhozeland.com/auth/handoff?token=`

`token` is `base64url(json) + "." + hex_hmac_sha256(secret, base64url_json)`.

JSON fields, in this order:

- `v` is `1`
- `email`
- `rhozeos_user_id`
- `email_verified` is true
- `issued_at`
- `expires_at` is 10 minutes later
- `nonce`

Reject a bad signature, a false `email_verified`, or an expired token. Then sign that email into rhozeland.com.

## Points

RhozeOS calls rhozeland.com. 1 point is 1 cent CAD. A pledge can use points for at most half its amount.

`GET https://hdlpvcsxyxirywjkhsui.supabase.co/functions/v1/points-balance?email=`

Header `X-Rhozeos-Signature` is hex HMAC-SHA256 of the exact query string `email=` plus the URL-encoded lowercase email.

Answer `{ "ok": true, "points": 1200 }`. Any other answer means RhozeOS hides points.

`POST https://hdlpvcsxyxirywjkhsui.supabase.co/functions/v1/points-redeem`

Body, this key order: `email`, `points`, `pledge_id`, `idempotency_key`.

Header `X-Rhozeos-Signature` is hex HMAC-SHA256 of those raw body bytes, same rule as the pitch handoff.

`idempotency_key` equals `pledge_id`. A second call with the same key must not spend the points twice.

Answer `{ "ok": true }` when the points are spent.
