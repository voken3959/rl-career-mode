#!/usr/bin/env node
// Build the start.gg live-score and upcoming-event list for Rocket League.
//
//   node tools/build-startgg.mjs         fetch and write assets/startgg.json + .js
//   node tools/build-startgg.mjs --dry   print what it found, write nothing
//
// Needs STARTGG_TOKEN: a personal token from start.gg Developer Settings
// (https://start.gg/admin/profile/developer). Never write the token in a file.
// When STARTGG_TOKEN is not set the script prints a note and exits 0, so a
// workflow without the secret leaves the last good data in place.
//
// Live scores come from sets in the ACTIVE state. Upcoming entries are Rocket
// League tournaments that start in the next 14 days. Nothing is guessed: a
// missing score, entrant count or place stays null.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outJson = path.join(root, 'assets', 'startgg.json');
const outJs = path.join(root, 'assets', 'startgg.js');
const DRY = process.argv.includes('--dry');
const TOKEN = process.env.STARTGG_TOKEN || '';
const API = 'https://api.start.gg/gql/alpha';
const GAME_ID = 14; // Rocket League on start.gg
const NOW = Math.floor(Date.now() / 1000);
const FROM = NOW - 2 * 86400; // include events that started up to 2 days ago and still run
const TO = NOW + 14 * 86400; // next 14 days
const MIN_ENTRANTS = 4; // drop 1-2 player test brackets
const MAX_UPCOMING = 20;
const MAX_LIVE = 12;
const MAX_SET_EVENTS = 20;

if (!TOKEN) {
  console.log('STARTGG_TOKEN is not set. Skipped; existing start.gg data stays.');
  process.exit(0);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clean = (value) => String(value == null ? '' : value).replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
const clamp = (text, max) => (text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text);
const iso = (ts) => (ts ? new Date(ts * 1000).toISOString() : null);
const urlOf = (slug) => (slug ? 'https://www.start.gg/' + String(slug).replace(/^\/+/, '') : '');

/* One GraphQL request. Retries once on a network or server error. */
async function gql(query, variables, label) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(30000)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const body = await res.json();
      if (body.errors && body.errors.length) throw new Error(body.errors.map((e) => e.message).join('; ').slice(0, 300));
      await sleep(260);
      return body.data;
    } catch (e) {
      lastErr = e;
      if (attempt === 0) await sleep(1200);
    }
  }
  throw new Error('start.gg request failed (' + label + '): ' + (lastErr && lastErr.message));
}

const TOURNAMENTS_QUERY = `
  query Tournaments($page: Int!, $after: Timestamp, $before: Timestamp) {
    tournaments(query: { page: $page, perPage: 50, filter: { videogameIds: [14], afterDate: $after, beforeDate: $before } }) {
      pageInfo { totalPages }
      nodes {
        id
        name
        slug
        startAt
        endAt
        isOnline
        city
        addrState
        countryCode
        numAttendees
        events {
          id
          name
          slug
          state
          startAt
          numEntrants
          videogame { id }
        }
      }
    }
  }
`;

const SETS_QUERY = `
  query EventLiveSets($slug: String!) {
    event(slug: $slug) {
      id
      name
      state
      sets(perPage: 12, sortType: RECENT, filters: { state: [2] }) {
        nodes {
          id
          state
          fullRoundText
          bestOf
          startAt
          startedAt
          slots {
            entrant { id name }
            standing { stats { score { value displayValue } } }
          }
        }
      }
    }
  }
`;

const raw = [];
for (let page = 1; page <= 8; page++) {
  const data = await gql(TOURNAMENTS_QUERY, { page, after: FROM, before: TO }, 'tournaments page ' + page);
  const conn = data && data.tournaments;
  if (!conn || !Array.isArray(conn.nodes)) throw new Error('start.gg returned no tournament list');
  raw.push(...conn.nodes);
  const totalPages = Number(conn.pageInfo && conn.pageInfo.totalPages) || 1;
  if (page >= totalPages) break;
}
if (!raw.length) throw new Error('start.gg returned 0 tournaments in the window. Keeping the old data.');

/* Keep only Rocket League events inside multi-game tournaments, clean the text. */
function rlTournament(t) {
  const events = (Array.isArray(t.events) ? t.events : [])
    .filter((ev) => ev && Number(ev.videogame && ev.videogame.id) === GAME_ID)
    .map((ev) => ({
      id: Number(ev.id),
      name: clean(ev.name),
      slug: clean(ev.slug),
      state: clean(ev.state).toUpperCase(),
      startAt: Number(ev.startAt) || null,
      numEntrants: Number.isFinite(Number(ev.numEntrants)) ? Number(ev.numEntrants) : null
    }))
    .filter((ev) => ev.slug && ev.name);
  if (!events.length) return null;

  const entrantSum = events.reduce((n, ev) => n + (ev.numEntrants || 0), 0);
  const attendees = Number.isFinite(Number(t.numAttendees)) ? Number(t.numAttendees) : 0;
  const knownCount = Math.max(entrantSum, attendees);
  if (knownCount < MIN_ENTRANTS) return null;

  const where = [clean(t.city), clean(t.addrState), clean(t.countryCode)].filter(Boolean).join(', ');
  return {
    id: Number(t.id),
    name: clean(t.name),
    slug: clean(t.slug),
    url: urlOf(t.slug),
    startAt: Number(t.startAt) || null,
    endAt: Number(t.endAt) || null,
    online: !!t.isOnline,
    where,
    teams: entrantSum > 0 ? entrantSum : null,
    events
  };
}

const tournaments = raw.map(rlTournament).filter(Boolean);
if (!tournaments.length) throw new Error('start.gg returned 0 Rocket League tournaments. Keeping the old data.');

/* ---------- live sets ---------- */
const liveEvents = [];
for (const t of tournaments) {
  const running = t.startAt && t.startAt <= NOW + 1800 && (t.endAt || t.startAt + 7200) >= NOW - 1800;
  const active = t.events.some((ev) => ev.state === 'ACTIVE');
  if (!running && !active) continue;
  for (const ev of t.events) {
    if (ev.state === 'COMPLETED') continue;
    liveEvents.push({ tournament: t, event: ev });
    if (liveEvents.length >= MAX_SET_EVENTS) break;
  }
  if (liveEvents.length >= MAX_SET_EVENTS) break;
}

const live = [];
for (const item of liveEvents) {
  let data;
  try {
    data = await gql(SETS_QUERY, { slug: item.event.slug }, 'sets ' + item.event.slug);
  } catch (e) {
    console.warn('  ! ' + e.message);
    continue;
  }
  const sets = (data && data.event && data.event.sets && data.event.sets.nodes) || [];
  for (const set of sets) {
    if (Number(set.state) !== 2) continue;
    const slots = (Array.isArray(set.slots) ? set.slots : []).filter((s) => s && s.entrant && clean(s.entrant.name));
    if (slots.length < 2) continue;
    const side = (s) => {
      const score = s.standing && s.standing.stats && s.standing.stats.score;
      const value = score && Number.isFinite(Number(score.value)) ? Number(score.value) : null;
      return { name: clamp(clean(s.entrant.name), 80), score: value };
    };
    const a = side(slots[0]);
    const b = side(slots[1]);
    live.push({
      id: String(set.id),
      tournament: clamp(item.tournament.name, 120),
      event: clamp(item.event.name, 80),
      round: clamp(clean(set.fullRoundText), 60),
      bestOf: Number.isFinite(Number(set.bestOf)) ? Number(set.bestOf) : null,
      startedAt: iso(Number(set.startedAt) || Number(set.startAt) || 0),
      a: a.name,
      b: b.name,
      sa: a.score,
      sb: b.score,
      url: urlOf(item.event.slug)
    });
  }
}
live.sort((x, y) => String(y.startedAt || '').localeCompare(String(x.startedAt || '')) || x.id.localeCompare(y.id));
const liveOut = live.slice(0, MAX_LIVE);

/* ---------- upcoming events ---------- */
const upcomingOut = tournaments
  .filter((t) => t.startAt && t.startAt > NOW && (t.endAt || t.startAt) >= NOW)
  .sort((a, b) => a.startAt - b.startAt || (b.teams || 0) - (a.teams || 0) || a.name.localeCompare(b.name))
  .slice(0, MAX_UPCOMING)
  .map((t) => ({
    id: t.id,
    name: clamp(t.name, 140),
    url: t.url,
    startAt: iso(t.startAt),
    endAt: iso(t.endAt || t.startAt),
    online: t.online,
    where: clamp(t.where, 80),
    teams: t.teams,
    events: t.events.map((ev) => ({ name: clamp(ev.name, 80), url: urlOf(ev.slug), state: ev.state }))
  }));

/* Keep the old "generated" time when nothing changed, so a scheduled run
 * with the same scores does not create an empty commit every 20 minutes. */
let generated = new Date().toISOString();
try {
  const old = JSON.parse(fs.readFileSync(outJson, 'utf8'));
  if (old && old.source === 'start.gg GraphQL API' &&
      JSON.stringify(old.live || []) === JSON.stringify(liveOut) &&
      JSON.stringify(old.upcoming || []) === JSON.stringify(upcomingOut)) {
    generated = old.generated || generated;
  }
} catch (e) { /* first run */ }

const data = {
  generated,
  source: 'start.gg GraphQL API',
  window: { from: iso(FROM), to: iso(TO) },
  live: liveOut,
  upcoming: upcomingOut
};
const json = JSON.stringify(data);

console.log('start.gg: ' + tournaments.length + ' Rocket League tournaments in window, ' +
  liveEvents.length + ' live event checks');
console.log('live sets: ' + liveOut.length + ', upcoming events: ' + upcomingOut.length);
for (const row of liveOut.slice(0, 5)) console.log('  live:', row.a, row.sa + '-' + row.sb, row.b, '|', row.round, '|', row.event);
for (const row of upcomingOut.slice(0, 6)) console.log('  next:', row.startAt, '|', row.name, '|', (row.teams || '?') + ' teams');

if (DRY) {
  console.log('(dry run: no files written)');
} else {
  fs.writeFileSync(outJson, json);
  fs.writeFileSync(outJs, 'window.RL_STARTGG = ' + json + ';\n');
  console.log('json: ' + (fs.statSync(outJson).size / 1024).toFixed(1) + ' KB');
}
