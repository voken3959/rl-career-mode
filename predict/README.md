# 2027 Season Predictor

The game lives at `/predict`. Players sign in with Google, fill out the whole bracket for each 2027 tournament before it starts, and lock the bracket once. The whole bracket locks at the event start time. Locked picks cannot be changed. The leaderboard ranks players by points (1 point per correct fixture pick), and the top player at the end of the 2027 season wins.

## How the lock works

- The browser only sends `INSERT` requests to `predict_picks`. It never calls update or delete.
- Supabase Row Level Security lets a player read only their own picks and insert only their own picks before the event starts.
- `anon` and `authenticated` have no `UPDATE` or `DELETE` grant on `predict_picks`.
- A `BEFORE UPDATE OR DELETE` trigger raises an error even if a grant is added by mistake.
- The insert policy also rejects picks for completed events, events that have already started, and teams that are not in the fixture.
- The public leaderboard is a `SECURITY DEFINER` function. It returns names, points and counts, not other players' picks.

## Setup

1. Create a Supabase project.
2. Open **SQL Editor** and run `supabase/schema.sql`. This creates the tables, rules, leaderboard function and the current 2027 events. It is safe to run again. If you ran an older version of this file, run it again to add the fixture tables.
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
5. Open **Project Settings → API Keys** and copy the project URL and the public key into `assets/predict-config.js`. Use the **Publishable key** (`sb_publishable_...`) or the legacy **anon** `public` key. Never put the secret/service_role key in that file. Supabase is retiring the legacy `anon` key, so the publishable key is the better choice.
6. Load the fixtures into Supabase (see below).
7. Deploy. The CSP in `vercel.json` already allows `https://*.supabase.co` for API calls.

## Updating fixtures and results

Fixtures are stored in `predict_fixtures`. The page reads them from Supabase. After `assets/tournaments.json` gets new 2027 fixtures or results, sync them to Supabase:

```bash
SUPABASE_URL=https://<project-ref>.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=... \
node tools/sync-predict-events.mjs
```

Use the new secret key (`sb_secret_...`) or the legacy `service_role` key for `SUPABASE_SERVICE_ROLE_KEY`. This is a server secret. Keep it in your shell or CI secrets, never in the site files. The script syncs all 2027 events and every fixture, including winners.

## Notes

- Fixtures appear when the tournament schedule has matches with two teams. Events without published fixtures show a waiting note.
- Players must pick a winner for every fixture in an event before the Lock bracket button submits the picks.
- The whole bracket is locked at `00:00 UTC` on the event start date.
- Completed events show the official winner for every fixture and cannot be picked.
