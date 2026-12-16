# 2027 Season Predictor

The game lives at `/predict`. Players sign in with Google or Epic Games, pick the champion of every 2027 tournament, and lock each pick once. Locked picks cannot be changed. The leaderboard ranks players by points (3 points per correct champion pick), and the top player at the end of the 2027 season wins.

## How the lock works

- The browser only sends `INSERT` requests to `predictions`. It never calls update or delete.
- Supabase Row Level Security lets a player read only their own picks and insert only their own pick before the event starts.
- `anon` and `authenticated` have no `UPDATE` or `DELETE` grant on `predictions`.
- A `BEFORE UPDATE OR DELETE` trigger raises an error even if a grant is added by mistake.
- The insert policy also rejects picks for completed events and events that have already started.
- The public leaderboard is a `SECURITY DEFINER` function. It returns names, points and counts, not other players' picks.

## Setup

1. Create a Supabase project.
2. Open **SQL Editor** and run `supabase/schema.sql`. This creates the tables, rules, leaderboard function and the current 2027 events. It is safe to run again.
3. Open **Authentication → URL Configuration**:
   - Set **Site URL** to `https://rl-career-mode.vercel.app`.
   - Add redirect URLs:
     - `https://rl-career-mode.vercel.app/predict`
     - `http://localhost:3000/predict/` (for local preview)
4. Turn on **Google**:
   - In **Authentication → Providers → Google**, enable Google.
   - Create a Google Cloud OAuth client (Web application).
   - Add `https://<project-ref>.supabase.co/auth/v1/callback` as an authorized redirect URI.
   - Paste the Google client ID and client secret into Supabase.
5. Turn on **Epic Games**:
   - Create an Epic Games Developer Portal app with Epic Account Services.
   - Add `https://<project-ref>.supabase.co/auth/v1/callback` as a redirect URI.
   - In **Authentication → Providers → New Provider**, choose **Auto-discovery (OIDC)**.
   - Identifier: `custom:epic`
   - Issuer URL: `https://api.epicgames.dev/epic/oauth/v2`
   - Scopes: `openid basic_profile`
   - Client ID and secret: from the Epic app.
   - Turn on **Email optional** (Epic may not return an email address).
   - If Supabase returns `invalid_client`, regenerate the Epic client secret until it contains only `A-Z a-z 0-9 - _ . ~`. Supabase URL-encodes the secret in the Basic auth header, and Epic expects the raw value (known Supabase Auth issue #2623).
6. Open **Project Settings → API** and copy the project URL and `anon` public key into `assets/predict-config.js`. Never put the `service_role` key in that file.
7. Deploy. The CSP in `vercel.json` already allows `https://*.supabase.co` for API calls.

## Updating results

After `assets/tournaments.json` gets new 2027 results, sync them to Supabase:

```bash
SUPABASE_URL=https://<project-ref>.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=... \
node tools/sync-predict-events.mjs
```

The service role key is a server secret. Keep it in your shell or CI secrets, never in the site files. Re-running `supabase/schema.sql` also refreshes the seeded 2027 events.

## Notes

- Events with a published team list use that list. Events without one use the 2027 pro team pool from `assets/pro-players.json` plus teams already listed in 2027 events.
- Completed events show the official champion and cannot be picked.
- Picks close at `00:00 UTC` on the event start date.
