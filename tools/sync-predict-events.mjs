#!/usr/bin/env node
/* Sync the 2027 events and every 2027 fixture from assets/tournaments.json into
   Supabase. Run after the tournament data updates so the bracket predictor has
   the latest schedule and winners.

   Needs two environment variables:
     SUPABASE_URL=https://<project-ref>.supabase.co
     SUPABASE_SERVICE_ROLE_KEY=...   (server-only secret; never put it in the site)
       Use the new secret key (sb_secret_...) or the legacy service_role key.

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

const clean = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const slug = (v) => clean(v).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'match';

const data = JSON.parse(fs.readFileSync(new URL('../assets/tournaments.json', import.meta.url), 'utf8'));
const events2027 = (data.events || []).filter((e) => e && String(e.season) === '2027');

const eventRows = events2027.map((e) => {
  const start = String(e.start || '').slice(0, 10);
  const completed = e.status === 'completed' || !!e.champion;
  return {
    event_id: String(e.id),
    name: String(e.name || 'Untitled event'),
    season: '2027',
    start_at: start ? start + 'T00:00:00Z' : new Date().toISOString(),
    status: completed ? 'completed' : 'upcoming',
    champion: e.champion || null,
    runner_up: e.runnerUp || null,
    updated_at: new Date().toISOString()
  };
});

function startsAtOf(match, eventStart) {
  if (match && match.at) {
    const t = Date.parse(match.at);
    if (Number.isFinite(t)) return new Date(t).toISOString();
  }
  const day = String((match && match.date) || eventStart || '').slice(0, 10);
  return day ? day + 'T00:00:00Z' : '';
}

function winnerOf(match) {
  const a = clean(match.a);
  const b = clean(match.b);
  if (match.winner === 'a') return a;
  if (match.winner === 'b') return b;
  const sa = Number(match.sa);
  const sb = Number(match.sb);
  if (match.sa != null && match.sb != null && Number.isFinite(sa) && Number.isFinite(sb) && sa !== sb) {
    return sa > sb ? a : b;
  }
  return null;
}

const fixtureRows = [];
for (const e of events2027) {
  const eventId = String(e.id);
  const eventStart = String(e.start || '').slice(0, 10);
  const seen = {};
  (Array.isArray(e.matches) ? e.matches : []).forEach((m, index) => {
    if (!m) return;
    const teamA = clean(m.a);
    const teamB = clean(m.b);
    if (!teamA || !teamB) return;
    const startsAt = startsAtOf(m, eventStart);
    if (!startsAt) return;
    const stage = clean(m.stage);
    const name = clean(m.name) || 'Match ' + (index + 1);
    const base = eventId + '::' + slug(stage) + '::' + slug(name);
    seen[base] = (seen[base] || 0) + 1;
    const fixtureId = seen[base] > 1 ? base + '-' + seen[base] : base;
    fixtureRows.push({
      fixture_id: fixtureId,
      event_id: eventId,
      stage: stage,
      name: name,
      match_type: clean(m.type),
      starts_at: startsAt,
      team_a: teamA,
      team_b: teamB,
      winner: winnerOf(m),
      sort_order: index,
      updated_at: new Date().toISOString()
    });
  });
}

if (!eventRows.length) {
  console.error('No 2027 events found in assets/tournaments.json.');
  process.exit(1);
}

async function upsert(table, rows, conflict) {
  if (!rows.length) return;
  const headers = {
    apikey: key,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal'
  };
  // Legacy service_role keys are JWTs. New sb_secret_ keys go in apikey only.
  if (!key.startsWith('sb_')) headers.Authorization = 'Bearer ' + key;
  const res = await fetch(url + '/rest/v1/' + table + '?on_conflict=' + conflict, {
    method: 'POST',
    headers,
    body: JSON.stringify(rows)
  });
  if (!res.ok) {
    console.error('Sync failed for ' + table + ':', res.status, await res.text());
    process.exit(1);
  }
}

await upsert('predict_events', eventRows, 'event_id');
await upsert('predict_fixtures', fixtureRows, 'fixture_id');
console.log('Synced', eventRows.length, '2027 events and', fixtureRows.length, 'fixtures.');
