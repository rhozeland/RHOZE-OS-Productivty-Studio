# Accounts and handoff

This is the contract between rhozeland.com and Rhoze. If another note disagrees with this file, follow this file.

The live path is the browser link: rhozeland.com sends the person to `/handoff?token=JWT`. Rhoze checks the signed-in confirmed email, then `receive-rhozeland-handoff` pulls the snapshot on the server. The token is not spent while the visitor is signed out. Imported work is saved as a pitch with payments off.

The older server-to-server `import-rhozeland-pitch` function stays deployed. rhozeland.com does not call it.

The two sites do not share a database or a login.

| Site | Supabase project |
| --- | --- |
| rhozeland.com | `hdlpvcsxyxirywjkhsui` |
| RhozeOS | `puielauovddatgqvgxdy` |

One person can have two accounts. They are linked by a verified email and a signed one-time handoff. Passwords and session tokens are never sent across.

## What rhozeland.com calls

`POST https://puielauovddatgqvgxdy.supabase.co/functions/v1/import-rhozeland-pitch`

Headers:

- `Content-Type: application/json`
- `X-Rhozeos-Signature`: lowercase hex HMAC-SHA256 of the raw request body

The function does not use the caller's Supabase JWT. The signature is the authorization. Set `verify_jwt` off for this function.

Do not put the snapshot in a browser URL. The old `/pitch?from=rhozeland&...` link is still accepted as untrusted display text only. It does not create an account or a pitch.

## Secret

Name on both projects, as an edge-function secret: `RHOZEOS_HANDOFF_SECRET`.

Same value on both sides. It never goes in the browser, in git, or in a response.

## Signature

1. Build the JSON body.
2. Take the exact bytes you will send. Do not re-serialize after signing.
3. HMAC-SHA256 those bytes with `RHOZEOS_HANDOFF_SECRET`.
4. Hex-encode the digest in lowercase.
5. Send it in `X-Rhozeos-Signature`.

RhozeOS compares the header to a digest of the body it received, in constant time.

## Body, schema version 1

```json
{
  "schema_version": 1,
  "handoff_id": "uuid",
  "issued_at": "2026-12-15T15:00:00.000Z",
  "expires_at": "2026-12-15T15:10:00.000Z",
  "deliver_sign_in": false,
  "account": {
    "rhozeland_user_id": "uuid-or-string",
    "email": "person@example.com",
    "email_verified": true,
    "display_name": "Rhozeland",
    "avatar_url": "https://example.com/avatar.jpg"
  },
  "project": {
    "release_id": "uuid",
    "title": "Night Drive",
    "summary": "A short description in the creator's words.",
    "cover_url": "https://example.com/cover.jpg",
    "source_url": "https://rhozeland.com/workspace/...",
    "goal_cad": 5000,
    "deadline": "2027-06-01",
    "story": "",
    "cultural_context": "",
    "contribution": "",
    "team": [
      { "name": "Rhozeland", "role": "Creative house", "email": "person@example.com", "split_percent": 100 }
    ],
    "roadmap": [
      { "phase": "Production", "title": "Shoot", "target_date": "2027-03-01", "percent": 40 }
    ]
  }
}
```

Rules RhozeOS enforces:

- `schema_version` must be `1`.
- `email_verified` must be true. An unverified email is rejected. Nothing is created.
- `issued_at` must be within 15 minutes of RhozeOS server time. Clock skew allowance is 120 seconds.
- `expires_at` must be in the future and no later than 15 minutes after `issued_at`.
- `handoff_id` is single use. A second call with the same id does not create a second pitch.
- `cover_url` and `avatar_url`, when present, must be `https`.
- `goal_cad`, when present, must be a number greater than 0. If it is missing, the draft leaves the goal unset. Backing stays closed until the owner sets a real goal.
- Team rows copy name and role only. Do not send pay rates. RhozeOS drops unknown money fields.
- Roadmap rows become pitch milestones (phase, title, date, percent or amount). Status starts at `planned`.
- The pitch is a private draft. Nothing is public until the creator publishes it in RhozeOS.
- Re-import of the same `release_id` while the pitch is still a draft updates that draft. After the pitch is live, RhozeOS returns the existing pitch and does not overwrite it.

`deliver_sign_in` defaults to false. Set it true only when a browser is waiting. The response may then include `action_link`, a one-time sign-in URL. Treat that field as a secret. Redirect the browser to it immediately. Do not log it, store it, or show it.

## What RhozeOS does

1. Checks the signature, the clock, and `email_verified`.
2. If `handoff_id` was already used, returns the pitch from that import.
3. Finds a RhozeOS user with that email. If none exists, creates one with the email already confirmed. No password is chosen or returned.
4. Writes `account_links`: `rhozeos_user_id`, `rhozeland_user_id`, `email`, `linked_at`, `last_handoff_at`.
5. Copies display name and avatar onto the RhozeOS profile when those fields are empty. Sets `profiles.origin` to `rhozeland` only when the user was created by this call.
6. Stores the snapshot on the existing `distribution_handoffs` row (it does not create a second import table) and creates or reuses a draft pitch.
7. Marks `handoff_id` used.

Roles are not copied. A rhozeland.com team role does not grant anything on RhozeOS.

Either side may delete its own link row later. The imported pitch stays, with `distribution_handoffs.source` still `rhozeland`.

## Success

HTTP 200.

```json
{
  "ok": true,
  "pitch_id": "uuid",
  "pitch_path": "/pitch/uuid",
  "editor_path": "/pitch/uuid",
  "rhozeos_user_id": "uuid",
  "created_user": false,
  "reused": false,
  "action_link": null
}
```

`pitch_path` and `editor_path` are paths on the RhozeOS app. Prefix them with the RhozeOS origin you already use (`VITE_RHOZEOS_APP_BASE` on rhozeland.com).

`reused` is true when this `handoff_id` or this live pitch was already imported.

`action_link` is null unless `deliver_sign_in` was true and RhozeOS could mint a link.

## Errors

Every error body is `{ "ok": false, "error": "<code>", "message": "<plain sentence>" }`.

| HTTP | error | When |
| --- | --- | --- |
| 401 | `invalid_signature` | Header missing or HMAC does not match |
| 400 | `email_not_verified` | `email_verified` is not true |
| 400 | `expired` | Issued too long ago, or `expires_at` has passed |
| 400 | `validation` | Missing title, bad schema version, or bad URL |
| 409 | `handoff_reused` | This `handoff_id` already imported. `pitch_id` is included when known |
| 500 | `import_failed` | The write did not finish. No partial public pitch is left published |

A failed import does not publish a pitch. The caller can try again with a new `handoff_id` after fixing the body. Reuse the same `handoff_id` only to read the result of a call that already succeeded.

## Agreement record

Separate from this handoff. When a backer pledges on RhozeOS, `record_pledge` writes the pledge and one `agreement_acceptances` row in the same transaction:

- `agreement_version` (currently `v1`)
- `body_sha256` (SHA-256 hex of the UTF-8 agreement text)
- `accepted_at`

The acceptance row is insert-only. A pledge without that row is not created.

## Support panel

The pitch page uses Akash's five states. Follow is free in every state. Back this is the first action when the project has no coin, and when it has a coin but the wallet is not connected. Holder checks use the existing DevNet holder gate. Mainnet is not consulted.
