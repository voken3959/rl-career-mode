#!/usr/bin/env node
// Build our own Elo power ranking from the tournament match database.
//
//   node tools/build-team-elo.mjs
//
// The rating is a form guide, not an official RLCS ranking. It uses every
// completed series in the last 12 months: start at 1500, standard Elo K=24,
// with a margin bonus of up to +25% of K for a one-sided series (a 4-0 win
// moves a rating more than a 4-3 win). Teams with fewer than 5 series are
// left out because their rating is too noisy to publish.
//
// Each team also gets its rank 30 days ago (prevRank, delta) and a rating
// history for the last 8 weekly checkpoints.
//
// Output: assets/team-elo.js -> window.TEAM_ELO
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'assets', 'team-elo.js');

const DAY_MS = 24 * 60 * 60 * 1000;
const START = 1500;
const K = 24;
const MARGIN_BONUS = 0.25;
const MIN_MATCHES = 5;
const WINDOW_DAYS = 365;
const MOVE_DAYS = 30;
const HISTORY_WEEKS = 8;
const NOW = new Date();
const FROM = new Date(NOW.getTime() - WINDOW_DAYS * DAY_MS);
const fromMs = FROM.getTime();
const toMs = NOW.getTime();

function loadWindow(file) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx);
  return ctx.window;
}

// Team names differ between sources: "Vitality" and "Team Vitality",
// "Spacestation" and "Spacestation Gaming". Drop the generic words so a
// pro roster can still give the team its region. This is only a lookup
// key; the ranking shows the name from the match data.
const GENERIC = new Set(['team', 'esports', 'esport', 'gaming', 'gameing', 'club', 'clan', 'corp', 'corporation', 'org', 'organization']);
function normTeam(name) {
  return String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/i)
    .filter(function (part) { return part && !GENERIC.has(part.toLowerCase()); })
    .join('')
    .toLowerCase();
}

// Country codes used on BLAST team lists, grouped by RLCS region.
// "eu" is BLAST's code for a European team with no single home country.
const COUNTRY_REGION = {
  ae: 'MENA', af: 'APAC', ar: 'SAM', au: 'OCE', bd: 'APAC', be: 'EU', br: 'SAM',
  ca: 'NA', ch: 'EU', cl: 'SAM', cn: 'APAC', co: 'SAM', de: 'EU', dk: 'EU',
  dz: 'MENA', eg: 'MENA', es: 'EU', eu: 'EU', fi: 'EU', fr: 'EU', gb: 'EU',
  hk: 'APAC', id: 'APAC', ie: 'EU', in: 'APAC', it: 'EU', jp: 'APAC', kr: 'APAC',
  kw: 'MENA', mn: 'APAC', mv: 'APAC', my: 'APAC', nl: 'EU', no: 'EU', nz: 'OCE',
  om: 'MENA', ph: 'APAC', pk: 'APAC', pl: 'EU', pt: 'EU', qa: 'MENA', re: 'SSA',
  ru: 'EU', sa: 'MENA', se: 'EU', sg: 'APAC', th: 'APAC', tn: 'MENA', tr: 'MENA',
  tv: 'OCE', ua: 'EU', us: 'NA', uy: 'SAM', za: 'SSA'
};

function day(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function dayLabel(iso) {
  const d = new Date(iso);
  if (!isFinite(d.getTime())) return 'Unknown';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/* ------------------------------ data ------------------------------ */
const windowData = loadWindow('assets/tournaments.js');
const tournaments = windowData.RL_TOURNAMENTS || {};
const events = Array.isArray(tournaments.events) ? tournaments.events : [];

const proWindow = loadWindow('assets/pro-players.js');
const players = proWindow.PRO_PLAYERS || {};

/* ------------------------------ regions ------------------------------ */
// A team's region comes from where it plays, not from its current roster.
// 1) Regional events it appeared in during the 12-month window (Global events skipped).
// 2) If none, regional events from any season in our archive.
// 3) If none, the players on its current roster in the pro database.
// 4) If none, the country code on its event team lists.
const rosterRegionVotes = new Map();
Object.keys(players).forEach(function (key) {
  const p = players[key];
  if (!p || !p.team || !p.region) return;
  const k = normTeam(p.team);
  const votes = rosterRegionVotes.get(k) || {};
  votes[p.region] = (votes[p.region] || 0) + 1;
  rosterRegionVotes.set(k, votes);
});

const windowRegionVotes = new Map();
const allRegionVotes = new Map();
const countryVotes = new Map();

function addVote(map, team, region) {
  if (!team || !region || region === 'Global') return;
  let votes = map.get(team);
  if (!votes) { votes = {}; map.set(team, votes); }
  votes[region] = (votes[region] || 0) + 1;
}

function winRegion(votes) {
  if (!votes) return '';
  const keys = Object.keys(votes);
  if (!keys.length) return '';
  keys.sort(function (a, b) {
    return (votes[b] - votes[a]) || a.localeCompare(b);
  });
  return keys[0];
}

events.forEach(function (ev) {
  if (!ev) return;
  const region = String(ev.region || '').trim();
  const evTime = Date.parse(ev.start);
  const inWindow = isFinite(evTime) && evTime >= fromMs && evTime <= toMs;
  const names = new Set();
  (ev.matches || []).forEach(function (m) {
    if (m && m.a) names.add(m.a);
    if (m && m.b) names.add(m.b);
  });
  (ev.teamList || []).forEach(function (t) {
    if (!t || !t.name) return;
    names.add(t.name);
    const cr = COUNTRY_REGION[String(t.country || '').toLowerCase()];
    if (cr) addVote(countryVotes, t.name, cr);
  });
  if (!region || region === 'Global') return;
  names.forEach(function (name) {
    addVote(allRegionVotes, name, region);
    if (inWindow) addVote(windowRegionVotes, name, region);
  });
});

function regionFor(team) {
  return winRegion(windowRegionVotes.get(team)) ||
    winRegion(allRegionVotes.get(team)) ||
    winRegion(rosterRegionVotes.get(normTeam(team))) ||
    winRegion(countryVotes.get(team)) ||
    'Unknown';
}

/* ------------------------------ matches ------------------------------ */
const rows = [];
const seen = new Set();
let skippedDup = 0;

events.forEach(function (ev) {
  if (!ev) return;
  (ev.matches || []).forEach(function (m) {
    if (!m || !m.a || !m.b) return;
    if (typeof m.sa !== 'number' || typeof m.sb !== 'number' || m.sa === m.sb) return;
    const t = Date.parse(m.at || m.date);
    if (!isFinite(t) || t < fromMs || t > toMs) return;
    // Some events repeat a series (a stage and its parent event). Count it once.
    const key = [t, m.a, m.b, m.sa, m.sb].join('|');
    if (seen.has(key)) { skippedDup += 1; return; }
    seen.add(key);
    rows.push({
      t: t,
      a: m.a,
      b: m.b,
      sa: m.sa,
      sb: m.sb,
      ev: ev.name || 'Unknown event',
      date: m.date || day(t)
    });
  });
});
rows.sort(function (a, b) { return a.t - b.t || a.a.localeCompare(b.a); });

/* ------------------------------ Elo ------------------------------ */
// A 4-0 moves the rating more than a 4-3. The bonus scales with how many
// games the winner dropped: winner 4, loser 0 -> +25% of K; winner 4,
// loser 3 -> +6.25% of K.
function marginFactor(sa, sb) {
  const hi = Math.max(sa, sb);
  const lo = Math.min(sa, sb);
  if (!(hi > 0) || lo < 0) return 1;
  return 1 + MARGIN_BONUS * ((hi - lo) / hi);
}

const table = new Map();

function entry(team) {
  if (!table.has(team)) {
    table.set(team, {
      team: team,
      rating: START,
      wins: 0,
      losses: 0,
      matches: 0,
      lastEvent: '',
      lastDate: '',
      lastT: 0
    });
  }
  return table.get(team);
}

function playRow(r) {
  const a = entry(r.a);
  const b = entry(r.b);
  const expectedA = 1 / (1 + Math.pow(10, (b.rating - a.rating) / 400));
  const scoreA = r.sa > r.sb ? 1 : 0;
  const delta = K * marginFactor(r.sa, r.sb) * (scoreA - expectedA);
  a.rating += delta;
  b.rating -= delta;
  a.matches += 1;
  b.matches += 1;
  if (scoreA) { a.wins += 1; b.losses += 1; } else { a.losses += 1; b.wins += 1; }
  if (r.t >= a.lastT) { a.lastT = r.t; a.lastEvent = r.ev; a.lastDate = r.date; }
  if (r.t >= b.lastT) { b.lastT = r.t; b.lastEvent = r.ev; b.lastDate = r.date; }
}

function rankedNow() {
  return Array.from(table.values())
    .filter(function (r) { return r.matches >= MIN_MATCHES; })
    .sort(function (a, b) {
      return (b.rating - a.rating) || (b.wins - a.wins) || a.team.localeCompare(b.team);
    });
}

/* Snapshots: a weekly rating per team (last 8 weeks) and the ranking 30 days ago. */
const WEEK_MS = 7 * DAY_MS;
const snapshots = [];
for (let w = HISTORY_WEEKS - 1; w >= 1; w--) {
  snapshots.push({ time: toMs - w * WEEK_MS, history: true });
}
snapshots.push({ time: toMs - MOVE_DAYS * DAY_MS, move: true });
snapshots.push({ time: toMs, history: true });
snapshots.sort(function (a, b) { return a.time - b.time; });

const ratingHistory = [];
let prevRanks = new Map();
let idx = 0;
snapshots.forEach(function (snap) {
  while (idx < rows.length && rows[idx].t <= snap.time) {
    playRow(rows[idx]);
    idx += 1;
  }
  if (snap.move) {
    prevRanks = new Map();
    rankedNow().forEach(function (t, i) { prevRanks.set(t.team, i + 1); });
  } else {
    const snapRatings = new Map();
    table.forEach(function (t, name) { snapRatings.set(name, t.rating); });
    ratingHistory.push(snapRatings);
  }
});
while (idx < rows.length) {
  playRow(rows[idx]);
  idx += 1;
}

const teams = rankedNow().map(function (r, i) {
  const rank = i + 1;
  const prevRank = prevRanks.has(r.team) ? prevRanks.get(r.team) : null;
  return {
    rank: rank,
    team: r.team,
    region: regionFor(r.team),
    rating: Math.round(r.rating * 10) / 10,
    wins: r.wins,
    losses: r.losses,
    matches: r.matches,
    lastEvent: r.lastEvent || 'Unknown',
    lastDate: r.lastDate || '',
    prevRank: prevRank,
    delta: prevRank == null ? null : prevRank - rank,
    history: ratingHistory.map(function (snap) {
      return Math.round((snap.has(r.team) ? snap.get(r.team) : START) * 10) / 10;
    })
  };
});

/* ------------------------------ output ------------------------------ */
const fromDay = day(fromMs);
const toDay = day(toMs);
const generated = NOW.toISOString();
const payload = {
  generated: generated,
  window: {
    from: fromDay,
    to: toDay,
    label: dayLabel(fromDay) + ' – ' + dayLabel(toDay)
  },
  source: 'BLAST.tv public match data (our tournament database)',
  matches: rows.length,
  minMatches: MIN_MATCHES,
  start: START,
  k: K,
  marginBonus: MARGIN_BONUS,
  moveDays: MOVE_DAYS,
  historyWeeks: HISTORY_WEEKS,
  teams: teams
};

const header = '/* Generated by tools/build-team-elo.mjs on ' + generated + '.\n' +
  '   Our own Elo form rating from completed match results. Not an official RLCS ranking.\n' +
  '   Source: BLAST.tv public match data (our tournament database). */\n';

fs.writeFileSync(OUT, header + 'window.TEAM_ELO = ' + JSON.stringify(payload, null, 2) + ';\n');

const rated = teams.length;
const regions = {};
teams.forEach(function (t) { regions[t.region] = (regions[t.region] || 0) + 1; });
console.log('Window: ' + fromDay + ' -> ' + toDay);
console.log('Completed series: ' + rows.length + ' (duplicates skipped: ' + skippedDup + ')');
console.log('Teams rated: ' + rated + ' of ' + table.size + ' (min ' + MIN_MATCHES + ' series)');
console.log('Regions: ' + JSON.stringify(regions));
console.log('Top 10:');
teams.slice(0, 10).forEach(function (t) {
  console.log('  ' + String(t.rank).padStart(2) + '. ' + t.team + ' — ' + Math.round(t.rating) +
    ' (' + t.wins + '–' + t.losses + ', ' + t.matches + ' series, ' + t.region + ')');
});
console.log('Wrote ' + path.relative(root, OUT));
