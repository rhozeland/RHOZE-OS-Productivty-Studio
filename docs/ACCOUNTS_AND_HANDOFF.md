# Accounts and Distribute handoff

rhozeland.com and rhozeland.app keep separate logins. A person is the same person when both sites have the same **verified email**. rhozeland.com does not send the project body in the browser. It sends a short signed link. rhozeland.app checks that link, asks rhozeland.com for the project once, and connects the two accounts.

This file is the contract for `https://rhozeland.app/handoff`. If `docs/HANDOFF_TO_RHOZEOS.md` on rhozeland.com disagrees with this file, change rhozeland.com.

## Preview before secrets

These routes work with no `RHOZEOS_HANDOFF_SECRET` and write nothing:

- `https://rhozeland.app/handoff?demo=1` — sample project, profile, and rewards, plus the publish form
- `https://rhozeland.app/profile?demo=1` — connected-account card on the profile
- `https://rhozeland.app/credits?tab=how&demo=1` — same card on rewards
- `https://rhozeland.app/fan/rewards?demo=1` — forwards to Credits and keeps the preview card

## Browser link

rhozeland.com sends the browser to:

```
https://rhozeland.app/handoff?token=<jwt>
```

The button on rhozeland.com is **Distribute**.

## Token

HS256 JWT. Both sides use the same secret name: `RHOZEOS_HANDOFF_SECRET`.

| Claim | Value |
| --- | --- |
| `iss` | `rhozeland.com` |
| `aud` | `rhozeos` |
| `sub` | rhozeland.com user id |
| `email` | verified email |
| `email_verified` | `true` |
| `handoff_id` | `rz_handoffs` id |
| `snapshot_hash` | hash rhozeland.com stored with the snapshot |
| `schema_version` | `1` |
| `exp` | 15 minutes |
| `jti` | same as `handoff_id` |
| `points_balance` | optional number |

A bad signature, wrong issuer, or expired clock is `401` and `token_expired`.

## Export

rhozeland.app calls this **after** the signed-in email matches the token. The browser never calls it.

```
GET {RHOZELAND_COM_BASE}/functions/v1/handoff-export?token=<jwt>
```

`RHOZELAND_COM_BASE` defaults to `https://www.rhozeland.com`.

Success body: `{ "snapshot": { ... }, "handoff_id": "..." }`.

rhozeland.com marks the row `used`. A second call is `409` `token_reused`. A bad or expired token is `401` `token_expired`. A hash or shape problem on their side is `400` `validation`.

rhozeland.app does not hash the snapshot again. Postgres does not keep JSON key order, so a second hash would reject good packets. The export already compared `snapshot_hash` to the token.

## Snapshot

Required:

- `schema_version` `1`
- `source` `"rhozeland"`
- `source_ref` release id
- `project`: `title`, `summary`, `creator_name`, `cover_url` (https only), `categories`
- `pitch`: `goal_cad`, `deadline_at`, `backers_get` (may be empty; the person still confirms goal and deadline on rhozeland.app)
- `roadmap`: `title`, `deliverable`, `due_on`, `status` (no amounts)
- `team`: `name`, `role` (no email)
- `files`: `id`, `name`, `url`, `kind`
- `payments`: only when the owner ticked them. Each row has `visibility: "owner"` and `source: "square"`. They stay on the private import. They are not copied onto the public pitch.

Account extension. Send this when you can. rhozeland.app still links the account from the token if it is missing.

```json
{
  "profile": {
    "display_name": "Amina Cole",
    "avatar_url": "https://...",
    "bio": "",
    "headline": "Singer and producer",
    "location": "Toronto",
    "username": "aminacole",
    "website": "https://www.rhozeland.com"
  },
  "rewards": {
    "balance": 1240,
    "ledger": [
      { "id": "p1", "amount": 600, "reason": "Cover approved", "occurred_at": "2026-12-01T00:00:00.000Z", "balance_after": 1240 }
    ]
  },
  "account": { "user_id": "<sub>", "email": "<verified email>", "points_balance": 1240 }
}
```

`account.user_id` must match `sub`. `account.email` must match the token email. An older packet that only has `account.points_balance` is enough for the balance.

## What rhozeland.app does

1. If nobody is signed in, the page asks them to sign in and returns them to the same link.
2. The signed-in email must be confirmed and must match the token. A mismatch is `403` `email_mismatch` and includes a masked address. The token is not spent.
3. The edge function `receive-rhozeland-handoff` calls the export once and stores:
   - `rhozeland_account_links` — the rhozeland.com user, profile fields, and points balance
   - `rhozeland_points_ledger` — the copied points lines
   - `rhozeland_handoff_imports` — the snapshot, including owner-only payments
   - a draft `projects` row plus `project_goals` and `project_handoff_files`
4. Empty profile fields on rhozeland.app are filled from the packet. A name the person already set is left alone.
5. Points are **not** added to `user_credits`. The rewards screen shows RhozeOS credits, rhozeland.com points, and a together number that is those two added up.
6. The person adds the funding goal (CAD), deadline, what backers get, reward tiers, and an optional tokenize switch. A mint is optional and does not launch a coin.
7. `publish-rhozeland-handoff` makes the project public. The pitch URL is `https://rhozeland.app/pitch/<project id>` and is stored on `rhozeland_handoff_imports.pitch_url`.

rhozeland.com shows "On RhozeOS" from `rz_handoffs.rhozeos_url` only after that column is set by a later update. This side stores the URL. It does not write back yet.

## Errors the page understands

| Code | When |
| --- | --- |
| `sign_in_required` | No RhozeOS session |
| `email_unverified` | RhozeOS email is not confirmed |
| `email_mismatch` | Verified emails differ |
| `token_expired` | Bad or expired token |
| `token_reused` | Export already spent the token |
| `validation` | Packet shape does not match the token |
| `handoff_not_configured` | `RHOZEOS_HANDOFF_SECRET` is missing |
| `export_unavailable` | rhozeland.com did not answer |
| `import_in_progress` | Another tab is still importing |
| `already_linked` | This RhozeOS login is tied to a different rhozeland.com user |
| `account_taken` | That rhozeland.com user is tied to a different RhozeOS login |

If the export succeeds and the save fails, the token is already spent. Press Distribute again for a new link.

## Production setup

Apply this migration before using a real Distribute link:

`supabase/migrations/20261218120000_rhozeland_account_handoff.sql`

Deploy these edge functions (JWT check is inside the function):

- `receive-rhozeland-handoff`
- `publish-rhozeland-handoff`

Secrets on the rhozeland.app Supabase project:

| Name | Value |
| --- | --- |
| `RHOZEOS_HANDOFF_SECRET` | Same secret rhozeland.com uses to sign the token |
| `RHOZELAND_COM_BASE` | Optional. Defaults to `https://www.rhozeland.com` |

Do not put the secret in the browser or in a `VITE_` variable.

The older `distribution-handoff` function is a different server-to-server path. Leave it in place.
