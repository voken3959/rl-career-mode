#!/usr/bin/env node
/* Sync the 2027 events and champions from assets/tournaments.json into Supabase.
   Run after the tournament data updates so the 2027 Season Predictor leaderboard
   scores new results.

   Needs two environment variables:
     SUPABASE_URL=https://<project-ref>.supabase.co
     SUPABASE_SERVICE_ROLE_KEY=...   (server-only secret; never put it in the site)

   Usage:
     SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node tools/sync-predict-events.mjs
*/
import fs from 'node:fs';

const url = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '');
if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(new URL('../assets/tournaments.json', import.meta.url), 'utf8'));
const rows = (data.events || [])
  .filter((e) => e && String(e.season) === '2027')
  .map((e) => {
    const start = String(e.start || '').slice(0, 10);
    const completed = e.status === 'completed' || !!e.champion;
    return {
      event_id: String(e.id),
      name: String(e.name || 'Untitled event'),
      season: '2027',
      start_at: start ? start + 'T00:00:00Z' : new Date().toISOString(),
      status: completed ? 'completed' : 'upcoming',
      champion: e.champion || null,
      runner_up: e.runnerUp || null
    };
  });

if (!rows.length) {
  console.error('No 2027 events found in assets/tournaments.json.');
  process.exit(1);
}

const res = await fetch(url + '/rest/v1/predict_events?on_conflict=event_id', {
  method: 'POST',
  headers: {
    apikey: key,
    Authorization: 'Bearer ' + key,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal'
  },
  body: JSON.stringify(rows)
});

if (!res.ok) {
  console.error('Sync failed:', res.status, await res.text());
  process.exit(1);
}
console.log('Synced', rows.length, '2027 events.');
