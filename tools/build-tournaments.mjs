#!/usr/bin/env node
// Build the RLCS tournament database from the public BLAST.tv API.
//
//   node tools/build-tournaments.mjs             build from cache/network
//   node tools/build-tournaments.mjs --refresh   ignore the HTTP cache
//   node tools/build-tournaments.mjs --limit 5   small test run
//   node tools/build-tournaments.mjs --jobs 4    events fetched at once (default 4)
//
// The script never invents a result. A missing score, prize or champion stays null.
// Each event gets a type slug: worlds, major, international, regional, open, club, other.
// Upcoming RLCS 2027 events that BLAST does not list come from EXTRA_EVENTS below.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = path.join(root, 'tools', '.cache-tournaments');
const outJson = path.join(root, 'assets', 'tournaments.json');
const outJs = path.join(root, 'assets', 'tournaments.js');
const refresh = process.argv.includes('--refresh');
const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) || 0 : 0;
const TODAY = new Date().toISOString().slice(0, 10);
const BASE = 'https://api.blast.tv/v2';
const HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
  origin: 'https://blast.tv',
  referer: 'https://blast.tv/',
  accept: 'application/json'
};

fs.mkdirSync(cacheDir, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));

function cacheName(url) {
  return crypto.createHash('sha1').update(url).digest('hex') + '.json';
}

async function cachedJson(url, { allow404 = false } = {}) {
  const file = path.join(cacheDir, cacheName(url));
  if (!refresh && fs.existsSync(file)) {
    const text = fs.readFileSync(file, 'utf8');
    if (!text.trim()) return allow404 ? null : [];
    return JSON.parse(text);
  }
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
      if (res.status === 404) {
        fs.writeFileSync(file, '');
        return allow404 ? null : [];
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      fs.writeFileSync(file, text);
      await sleep(220);
      return JSON.parse(text);
    } catch (e) {
      lastErr = e;
      await sleep(900 * (attempt + 1));
    }
  }
  if (allow404) {
    console.warn('  ! skipped ' + url + ': ' + (lastErr && lastErr.message));
    return null;
  }
  throw new Error('Fetch failed for ' + url + ': ' + (lastErr && lastErr.message));
}

const day = v => (v ? String(v).slice(0, 10) : '');

// BLAST has a few names with trailing tabs or doubled spaces. Store clean text.
const clean = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();

// Event type slug + label for every event. The client reads ev.type.
const EVENT_TYPES = {
  worlds: 'Worlds',
  major: 'Majors',
  international: 'International',
  regional: 'Regional',
  open: 'Opens & qualifiers',
  club: 'Club Championship',
  other: 'Other'
};

function typeOf(name) {
  const n = clean(name);
  if (/world championship/i.test(n)) return 'worlds';
  if (/\bmajor\b/i.test(n)) return 'major';
  if (/esports world cup/i.test(n)) return 'international';
  if (/\bclub\b/i.test(n)) return 'club';
  if (/\bkick-?off tournament\b/i.test(n)) return 'international';
  if (/\bopen\b|\bqualifier\b|\blcq\b|\btiebreaker\b|\bcup\b/i.test(n)) return 'open';
  if (/\bregional\b|\binvitational\b/i.test(n)) return 'regional';
  return 'other';
}

function statusOf(start, end) {
  if (start && start > TODAY) return 'upcoming';
  if (start && end && start <= TODAY && TODAY <= end) return 'live';
  if (end && end < TODAY) return 'completed';
  if (start && start <= TODAY) return 'completed';
  return 'upcoming';
}

function seasonOf(event) {
  const c = event.circuit && String(event.circuit.name || '').trim();
  // BLAST labels a two-year season like "2021-2022". Show it the usual way: 2021-22.
  const span = /^(\d{4})-(\d{2,4})$/.exec(c || '');
  if (span) return span[1] + '-' + span[2].slice(-2);
  if (c && /^\d{4}$/.test(c)) return c;
  const y = /(\d{4})/.exec(event.name || '') || /(\d{4})/.exec(day(event.startDate));
  return y ? y[1] : '';
}

function regionOf(name) {
  const n = String(name || '');
  if (/world championship/i.test(n)) return 'Global';
  if (/club championship/i.test(n)) return 'Global';
  if (/\bmajor\b/i.test(n)) return 'Global';
  if (/esports world cup/i.test(n)) return 'Global';
  if (/kick-?off tournament|kick-?off lan/i.test(n)) return 'Global';
  if (/\bAPAC\b/i.test(n)) return 'APAC';
  if (/\bMENA\b/i.test(n)) return 'MENA';
  if (/\bSAM\b/i.test(n)) return 'SAM';
  if (/\bOCE\b/i.test(n)) return 'OCE';
  if (/\bSSA\b/i.test(n)) return 'SSA';
  if (/\bEU\b/i.test(n)) return 'EU';
  if (/\bNA\b/i.test(n)) return 'NA';
  return '';
}

/* Upcoming RLCS 2027 events that BLAST has not listed yet. Dates come from
 * Liquipedia's Club Championship 2027 pages (checked 2026-12-16). Never add an
 * event here without a source; the builder skips one if BLAST lists it too. */
const EXTRA_EVENTS = [
  { id: 'rlcs-club-league-open-eu-2027', name: 'RLCS Club League Open EU 2027', region: 'EU', start: '2027-01-15', end: '2027-01-24', page: 'Europe' },
  { id: 'rlcs-club-league-open-na-2027', name: 'RLCS Club League Open NA 2027', region: 'NA', start: '2027-01-15', end: '2027-01-24', page: 'North_America' },
  { id: 'rlcs-club-league-open-mena-2027', name: 'RLCS Club League Open MENA 2027', region: 'MENA', start: '2027-01-15', end: '2027-01-23', page: 'Middle_East_and_North_Africa' },
  { id: 'rlcs-club-league-open-sam-2027', name: 'RLCS Club League Open SAM 2027', region: 'SAM', start: '2027-01-15', end: '2027-01-24', page: 'South_America' },
  { id: 'rlcs-club-league-open-apac-2027', name: 'RLCS Club League Open APAC 2027', region: 'APAC', start: '2027-01-16', end: '2027-01-24', page: 'Asia-Pacific' },
  { id: 'rlcs-club-league-open-oce-2027', name: 'RLCS Club League Open OCE 2027', region: 'OCE', start: '2027-01-16', end: '2027-01-24', page: 'Oceania' },
  { id: 'rlcs-club-league-open-ssa-2027', name: 'RLCS Club League Open SSA 2027', region: 'SSA', start: '2027-01-16', end: '2027-01-24', page: 'Sub-Saharan_Africa' }
];

function extraEvent(x) {
  return {
    id: x.id,
    name: x.name,
    season: '2027',
    start: x.start,
    end: x.end,
    region: x.region,
    type: typeOf(x.name),
    typeLabel: EVENT_TYPES[typeOf(x.name)],
    location: 'Online',
    prize: null,
    teams: null,
    status: statusOf(x.start, x.end),
    champion: null,
    runnerUp: null,
    stages: [],
    teamList: [],
    standings: [],
    matches: [],
    source: 'https://liquipedia.net/rocketleague/Rocket_League_Championship_Series/Club_Championship/2027/Club_League/' + x.page + '/Open'
  };
}

// BLAST may add the same event later, with its own id and name. Skip our copy then.
function alreadyListed(x, list) {
  return list.some(e => {
    if (e.id === x.id) return true;
    if (clean(e.name).toLowerCase() === clean(x.name).toLowerCase()) return true;
    if (e.region !== x.region) return false;
    if (!/club league/i.test(clean(e.name) + ' ' + clean(x.name))) return false;
    return e.start <= x.end && e.end >= x.start;
  });
}

function pairOf(match) {
  const teams = (match.teams || []).slice(0, 2);
  if (teams.length < 2) return null;
  const a = teams[0];
  const b = teams[1];
  const sa = Number.isFinite(a.score) ? Number(a.score) : null;
  const sb = Number.isFinite(b.score) ? Number(b.score) : null;
  if (!a.team || !b.team) return null;
  return {
    a: { name: clean(a.team.name), id: a.team.id },
    b: { name: clean(b.team.name), id: b.team.id },
    sa,
    sb
  };
}

function buildStandings(stages, matches) {
  const out = [];
  for (const stage of stages) {
    // Only true tables: round robin and Swiss. A double-elim group is a bracket, not a table.
    if (!/round.?robin|swiss/i.test(stage.name + ' ' + stage.format)) continue;
    const rows = new Map();
    const touch = name => {
      if (!rows.has(name)) rows.set(name, { team: name, w: 0, l: 0, gw: 0, gl: 0 });
      return rows.get(name);
    };
    for (const m of matches) {
      if (m.stageIndex !== stage.index) continue;
      if (!m.a || !m.b || m.sa == null || m.sb == null || m.sa === m.sb) continue;
      const A = touch(m.a);
      const B = touch(m.b);
      A.gw += m.sa;
      A.gl += m.sb;
      B.gw += m.sb;
      B.gl += m.sa;
      if (m.sa > m.sb) { A.w++; B.l++; } else { B.w++; A.l++; }
    }
    if (!rows.size) continue;
    out.push({
      stage: stage.name,
      rows: [...rows.values()].sort((x, y) =>
        y.w - x.w || (y.gw - y.gl) - (x.gw - x.gl) || y.gw - x.gw || x.team.localeCompare(y.team))
    });
  }
  return out;
}

function findFinal(matches) {
  let best = null;
  for (const m of matches) {
    const n = m.matchName || '';
    if (!/grand finals?|\bGF\b/i.test(n)) continue;
    if (!best || (m.stageIndex || 0) > (best.stageIndex || 0) || ((m.stageIndex || 0) === (best.stageIndex || 0) && (m.matchIndex || 0) > (best.matchIndex || 0))) best = m;
  }
  if (!best) return { champion: null, runnerUp: null };
  const p = pairOf(best);
  if (!p || p.sa == null || p.sb == null || p.sa === p.sb) return { champion: null, runnerUp: null };
  return p.sa > p.sb
    ? { champion: p.a.name, runnerUp: p.b.name }
    : { champion: p.b.name, runnerUp: p.a.name };
}

/* ------------------------------ main ------------------------------ */

const all = await cachedJson(BASE + '/tournaments');
const rl = (all || []).filter(t => t.gameId === 'rl' || (t.circuit && t.circuit.gameId === 'rl'));
rl.sort((a, b) => new Date(b.startDate || 0) - new Date(a.startDate || 0));
const picked = limit ? rl.slice(0, limit) : rl;
console.log('RL events: ' + rl.length + (limit ? ' (limited to ' + picked.length + ')' : ''));

// Fetch a few events at a time (each event's three requests also run together).
// Every request still waits 220 ms; cache hits skip the network.
const jobsArg = process.argv.indexOf('--jobs');
const JOBS = jobsArg > 0 ? Math.max(1, Math.min(8, Number(process.argv[jobsArg + 1]) || 4)) : 4;

async function buildOne(t, i) {
  const id = t.id;
  process.stdout.write('[' + (i + 1) + '/' + picked.length + '] ' + id + '\n');
  const [stagesRes, teamsRes, matchesRes] = await Promise.all([
    cachedJson(BASE + '/tournaments/' + id + '/stages', { allow404: true }),
    cachedJson(BASE + '/tournaments/' + id + '/teams', { allow404: true }),
    cachedJson(BASE + '/tournaments/' + id + '/matches', { allow404: true })
  ]);
  const stagesRaw = stagesRes || [];
  const teamsRaw = teamsRes || [];
  const matchesRaw = matchesRes || [];

  const final = findFinal(matchesRaw);
  const stages = stagesRaw.map(s => ({
    name: clean(s.name),
    format: clean(s.format),
    start: day(s.startDate),
    end: day(s.endDate),
    index: Number.isFinite(s.index) ? s.index : 0
  })).sort((a, b) => a.index - b.index);

  const teamMap = new Map();
  for (const row of teamsRaw) {
    if (!row || !row.team || !row.team.name) continue;
    const tname = clean(row.team.name);
    if (!tname) continue;
    teamMap.set(row.team.id || tname, {
      name: tname,
      short: clean(row.team.shortName),
      country: clean(row.team.nationality).toLowerCase()
    });
  }

  const matches = [];
  for (const m of matchesRaw) {
    const p = pairOf(m);
    if (!p) continue;
    const winner = p.sa != null && p.sb != null && p.sa !== p.sb ? (p.sa > p.sb ? 'a' : 'b') : '';
    if (!teamMap.has(p.a.id)) teamMap.set(p.a.id, { name: p.a.name, short: '', country: '' });
    if (!teamMap.has(p.b.id)) teamMap.set(p.b.id, { name: p.b.name, short: '', country: '' });
    // BLAST sends 0-0 for a match that has not been played. That is not a score.
    const unplayed = p.sa === 0 && p.sb === 0;
    matches.push({
      stage: clean(m.stageName),
      name: clean(m.matchName),
      type: clean(m.matchType),
      date: day(m.scheduledAt),
      at: m.scheduledAt || '',
      a: p.a.name,
      b: p.b.name,
      sa: unplayed ? null : p.sa,
      sb: unplayed ? null : p.sb,
      winner,
      stageIndex: Number.isFinite(m.stageIndex) ? m.stageIndex : 0,
      matchIndex: Number.isFinite(m.matchIndex) ? m.matchIndex : 0
    });
  }
  matches.sort((x, y) => x.stageIndex - y.stageIndex || x.matchIndex - y.matchIndex);

  const start = day(t.startDate);
  const end = day(t.endDate);
  const eventName = clean(t.name);
  const eventType = typeOf(eventName);
  const event = {
    id,
    name: eventName,
    season: seasonOf(t),
    start,
    end,
    region: regionOf(t.name),
    type: eventType,
    typeLabel: EVENT_TYPES[eventType],
    location: clean(t.location),
    // Some qualifiers put a slot ("Worlds Qualification") in prizePool. That is not money, so keep it null.
    prize: t.prizePool && /\$\s*\d/.test(t.prizePool) ? clean(t.prizePool) : null,
    teams: Number.isFinite(t.numberOfTeams) ? t.numberOfTeams : (teamMap.size || null),
    status: statusOf(start, end),
    champion: final.champion,
    runnerUp: final.runnerUp,
    stages: stages.map(({ index, ...rest }) => rest),
    teamList: [...teamMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
    standings: buildStandings(stages, matches),
    matches: matches.map(({ stageIndex, matchIndex, ...rest }) => rest),
    source: 'https://rocketleague.blast.tv/tournaments/' + id
  };
  return event;
}

async function mapPool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, () => worker()));
  return out;
}

const events = await mapPool(picked, JOBS, buildOne);

for (const x of EXTRA_EVENTS) {
  if (!alreadyListed(x, events)) events.push(extraEvent(x));
}

events.sort((a, b) => (b.start || '').localeCompare(a.start || '') || a.name.localeCompare(b.name));

// A bad fetch can return an empty list for an event and still look like a normal run.
// Stop before writing a degraded database.
if (!limit) {
  const scored = events.reduce((n, e) => n + e.matches.filter(m => Number.isFinite(m.sa) && Number.isFinite(m.sb)).length, 0);
  const completed = events.filter(e => e.status === 'completed');
  const missingStages = completed.filter(e => !e.stages.length);
  if (events.length < 290) throw new Error('Only ' + events.length + ' events. Expected at least 290.');
  if (scored < 9000) throw new Error('Only ' + scored + ' scored matches. Expected at least 9000.');
  if (missingStages.length) throw new Error(missingStages.length + ' completed events have no stages. Refusing to write.');
}

const dates = events.map(e => e.start).filter(Boolean).sort();
let generated = TODAY;
try {
  const old = JSON.parse(fs.readFileSync(outJson, 'utf8'));
  if (old.source === 'BLAST.tv public API' && JSON.stringify(old.events) === JSON.stringify(events)) generated = old.generated;
} catch (e) {}
const data = {
  generated,
  source: 'BLAST.tv public API',
  coverage: { from: dates[0] || '', to: dates[dates.length - 1] || '' },
  events
};

const json = JSON.stringify(data);
const js = 'window.RL_TOURNAMENTS = ' + json + ';\n';
fs.writeFileSync(outJson, json);
fs.writeFileSync(outJs, js);

const byStatus = events.reduce((m, e) => (m[e.status] = (m[e.status] || 0) + 1, m), {});
const matchCount = events.reduce((n, e) => n + e.matches.length, 0);
console.log('---');
const byType = events.reduce((m, e) => (m[e.type] = (m[e.type] || 0) + 1, m), {});
console.log('events: ' + events.length, byStatus);
console.log('by type:', byType);
console.log('with champion: ' + events.filter(e => e.champion).length);
console.log('with standings: ' + events.filter(e => e.standings.length).length);
console.log('matches: ' + matchCount);
console.log('json: ' + (fs.statSync(outJson).size / 1024).toFixed(1) + ' KB');
console.log('js: ' + (fs.statSync(outJs).size / 1024).toFixed(1) + ' KB');
console.log('coverage: ' + data.coverage.from + ' .. ' + data.coverage.to);

const sample = [
  events.find(e => e.status === 'upcoming'),
  events.find(e => /major|world championship/i.test(e.name) && e.standings.length),
  events.find(e => e.start < '2022-01-01')
].filter(Boolean);
for (const e of sample) {
  console.log('sample:', e.name, '|', e.start, '|', e.status, '|', e.region, '|', e.prize, '|', e.teams, '| champ:', e.champion, '| stages:', e.stages.length, '| matches:', e.matches.length, '| standings:', e.standings.length);
}
