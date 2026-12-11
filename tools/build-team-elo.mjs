#!/usr/bin/env node
// Build our own Elo power ranking from the tournament match database.
//
//   node tools/build-team-elo.mjs
//
// The rating is a form guide, not an official RLCS ranking. It uses every
// completed series in the last 12 months: start at 1500, standard Elo K=24,
// no margin multiplier. Teams with fewer than 5 series are left out because
// their rating is too noisy to publish.
//
// Output: assets/team-elo.js -> window.TEAM_ELO
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'assets', 'team-elo.js');

const START = 1500;
const K = 24;
const MIN_MATCHES = 5;
const WINDOW_DAYS = 365;
const NOW = new Date();
const FROM = new Date(NOW.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000);

function loadWindow(file) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx);
  return ctx.window;
}

// Team names differ between sources: "Vitality" and "Team Vitality",
// "Spacestation" and "Spacestation Gaming". Drop the generic words so a
// current pro roster can still give the team its region. This is only a lookup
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

// Current team region from the pro database. A team can have players from
// several regions on the roster; the most common one wins.
const regionVotes = new Map();
Object.keys(players).forEach(function (key) {
  const p = players[key];
  if (!p || !p.team || !p.region) return;
  const k = normTeam(p.team);
  const votes = regionVotes.get(k) || {};
  votes[p.region] = (votes[p.region] || 0) + 1;
  regionVotes.set(k, votes);
});

function regionFor(team) {
  const votes = regionVotes.get(normTeam(team));
  if (!votes) return 'Unknown';
  return Object.keys(votes).sort(function (a, b) {
    return (votes[b] - votes[a]) || a.localeCompare(b);
  })[0];
}

/* ------------------------------ matches ------------------------------ */
const fromMs = FROM.getTime();
const toMs = NOW.getTime();
const rows = [];
const seen = new Set();
let skippedDup = 0;

events.forEach(function (ev) {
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

rows.forEach(function (r) {
  const a = entry(r.a);
  const b = entry(r.b);
  const expectedA = 1 / (1 + Math.pow(10, (b.rating - a.rating) / 400));
  const scoreA = r.sa > r.sb ? 1 : 0;
  const delta = K * (scoreA - expectedA);
  a.rating += delta;
  b.rating -= delta;
  a.matches += 1;
  b.matches += 1;
  if (scoreA) { a.wins += 1; b.losses += 1; } else { a.losses += 1; b.wins += 1; }
  if (r.t >= a.lastT) { a.lastT = r.t; a.lastEvent = r.ev; a.lastDate = r.date; }
  if (r.t >= b.lastT) { b.lastT = r.t; b.lastEvent = r.ev; b.lastDate = r.date; }
});

const teams = Array.from(table.values())
  .filter(function (r) { return r.matches >= MIN_MATCHES; })
  .sort(function (a, b) {
    return (b.rating - a.rating) || (b.wins - a.wins) || a.team.localeCompare(b.team);
  })
  .map(function (r, i) {
    return {
      rank: i + 1,
      team: r.team,
      region: regionFor(r.team),
      rating: Math.round(r.rating * 10) / 10,
      wins: r.wins,
      losses: r.losses,
      matches: r.matches,
      lastEvent: r.lastEvent || 'Unknown',
      lastDate: r.lastDate || ''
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
