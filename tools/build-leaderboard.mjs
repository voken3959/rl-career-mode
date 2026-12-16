/* Build assets/rlcs-leaderboard.js for the season points page.
 *
 * Usage:
 *   node tools/build-leaderboard.mjs                build the current RLCS season
 *   node tools/build-leaderboard.mjs --year 2027    build a given season
 *   node tools/build-leaderboard.mjs --club         force the Club Points snapshot
 *   node tools/build-leaderboard.mjs --blast        force the BLAST leaderboard pages
 *
 * Two sources:
 *
 * 1. Club Championship Club Points (2027 onward)
 *    tools/club-points-<year>.json holds the standings verified from the public
 *    results pages named inside it. It needs no browser and no network. Update
 *    that file when the Club League or the Club Finale adds points; this script
 *    re-ranks the teams and derives each row's total.
 *
 * 2. BLAST regional leaderboard pages (2026)
 *    The pages are server-rendered at rocketleague.blast.tv/leaderboard/<year>/<stage>/<region>.
 *    One table has rows shaped like:
 *      #1 Karmine Corp [bibbaba] [M0nkey M00n] [reyyn] 40 pts
 *    and a "Major 1 EU Qualifying Cut" marker somewhere in the list.
 *    Needs jsdom. If the repo has no node_modules, this falls back to the jsdom
 *    copy used by the local test harness at /tmp/rtpjsdom.
 *
 * The default year is the newest `season` in assets/tournaments.json (the same
 * data the site shows), so the builder does not stop on an old hard-coded year.
 */

import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets', 'rlcs-leaderboard.js');

const args = process.argv.slice(2);
function hasFlag(name) { return args.includes('--' + name); }
function argValue(name) {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : '';
}

const STAGES = [
  { id: 'major-1', label: 'Major 1', page: 'Major 1' },
  { id: 'major-2', label: 'Major 2', page: 'Major 2' },
  { id: 'world-championship', label: 'Worlds', page: 'World Champs' }
];
const REGIONS = [
  { id: 'eu', label: 'EU', page: 'EU' },
  { id: 'na', label: 'NA', page: 'NA' },
  { id: 'mena', label: 'MENA', page: 'MENA' },
  { id: 'oce', label: 'OCE', page: 'OCE' },
  { id: 'sam', label: 'SAM', page: 'SAM' },
  { id: 'apac', label: 'APAC', page: 'APAC' },
  { id: 'ssa', label: 'SSA', page: 'SSA' }
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);

async function activeSeasonYear() {
  try {
    const data = JSON.parse(await fs.readFile(path.join(ROOT, 'assets', 'tournaments.json'), 'utf8'));
    const years = (data.events || [])
      .map((e) => String(e && e.season != null ? e.season : ''))
      .filter((s) => /^\d{4}$/.test(s))
      .map(Number);
    if (years.length) return String(Math.max.apply(null, years));
  } catch (err) { /* fall through to the calendar year */ }
  return String(new Date().getFullYear());
}

/* 2027 team names, regions and rosters come from the same teams.js the site uses,
   so every row links to a real team page and shows the current roster. */
function loadTeams() {
  const map = new Map();
  try {
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(fsSync.readFileSync(path.join(ROOT, 'teams.js'), 'utf8'), ctx);
    for (const t of ctx.window.TEAMS || []) {
      if (t && t.real && t.name) {
        const list = Array.isArray(t.players) ? t.players.slice() : [];
        if (t.sub && !list.includes(t.sub)) list.push(t.sub);
        map.set(t.name, {
          region: t.region || '',
          players: list
        });
      }
    }
  } catch (err) {
    console.warn('teams.js could not be read for rosters: ' + err.message);
  }
  return map;
}

function asNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

/* ---------- Club Championship Club Points snapshot ---------- */

async function buildClub(year) {
  const snapPath = path.join(ROOT, 'tools', 'club-points-' + year + '.json');
  let snap;
  try {
    snap = JSON.parse(await fs.readFile(snapPath, 'utf8'));
  } catch (err) {
    return null;
  }
  if (!Array.isArray(snap.rows) || !snap.rows.length) {
    throw new Error(snapPath + ' has no rows');
  }

  const teams = loadTeams();
  const seen = new Set();
  const rows = snap.rows.map((r, i) => {
    const team = String(r.team || '').trim();
    const place = String(r.place || '').trim();
    const kickOff = asNumber(r.kickOff == null ? 0 : r.kickOff);
    const clubLeague = asNumber(r.clubLeague == null ? 0 : r.clubLeague);
    const clubFinale = asNumber(r.clubFinale == null ? 0 : r.clubFinale);
    const points = r.points != null ? asNumber(r.points) : kickOff + clubLeague + clubFinale;
    const prize = r.prize == null ? null : asNumber(r.prize);
    if (!team) throw new Error('row ' + (i + 1) + ' has no team');
    if (seen.has(team)) throw new Error('duplicate team: ' + team);
    if (!/^\d/.test(place)) throw new Error(team + ' has no placement');
    if (![kickOff, clubLeague, clubFinale, points].every(Number.isFinite)) throw new Error(team + ' has invalid points');
    if (points < 0 || kickOff < 0 || clubLeague < 0 || clubFinale < 0) throw new Error(team + ' has negative points');
    if (Math.abs(kickOff + clubLeague + clubFinale - points) > 1e-9) {
      throw new Error(team + ': kickOff + clubLeague + clubFinale does not equal points');
    }
    if (prize != null && !Number.isFinite(prize)) throw new Error(team + ' has invalid prize');
    seen.add(team);
    const info = teams.get(team);
    return {
      team: team,
      place: place,
      placeStart: parseInt(place, 10),
      region: info && info.region ? info.region : '',
      players: info ? info.players : [],
      points: points,
      prize: prize,
      breakdown: { kickOff: kickOff, clubLeague: clubLeague, clubFinale: clubFinale }
    };
  });

  rows.sort((a, b) =>
    b.points - a.points ||
    a.placeStart - b.placeStart ||
    a.team.localeCompare(b.team, 'en', { sensitivity: 'base' })
  );

  /* Shared ranks, the same way league tables show ties: 1, 2, 2, 4. */
  let rank = 0;
  let prevPoints = null;
  let count = 0;
  rows.forEach((r) => {
    count++;
    if (prevPoints === null || r.points !== prevPoints) {
      rank = count;
      prevPoints = r.points;
    }
    r.rank = rank;
  });

  const outRows = rows.map((r) => ({
    rank: r.rank,
    team: r.team,
    region: r.region,
    players: r.players,
    points: r.points,
    place: r.place.replace(/-/g, '–'),
    prize: r.prize,
    breakdown: r.breakdown
  }));

  const noTeam = rows.filter((r) => !teams.has(r.team)).map((r) => r.team);
  const noRoster = rows.filter((r) => !r.players.length).map((r) => r.team);
  console.log('club points ' + year + ': ' + rows.length + ' teams, leader ' + rows[0].team + ' (' + rows[0].points + ' pts)');
  if (noTeam.length) console.log('  not in teams.js (no team link/region): ' + noTeam.join(', '));
  if (noRoster.length) console.log('  no roster in teams.js: ' + noRoster.join(', '));

  return {
    generated: snap.updated || today(),
    year: String(year),
    seasonName: snap.name || ('RLCS ' + year + ' Club Championship'),
    source: snap.source || '',
    sourceLabel: snap.sourceLabel || snap.name || '',
    sources: Array.isArray(snap.sources) ? snap.sources : [],
    dataThrough: snap.dataThrough || null,
    note: snap.note || '',
    stages: [{ id: 'club-championship', label: 'Club Championship' }],
    regions: [{ id: 'club-points', label: 'Club Points' }],
    tables: { 'club-championship': { 'club-points': outRows } },
    cuts: {},
    missing: [],
    upcoming: Array.isArray(snap.upcoming) ? snap.upcoming : [],
    events: Array.isArray(snap.events) ? snap.events : []
  };
}

/* ---------- BLAST regional leaderboard pages ---------- */

async function loadJSDOM() {
  try {
    return (await import('jsdom')).JSDOM;
  } catch (err) {
    return (await import('/tmp/rtpjsdom/node_modules/jsdom/lib/api.js')).JSDOM;
  }
}

function parseBlast(html, stage, region, JSDOM) {
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  const rows = Array.from(doc.querySelectorAll('div'))
    .filter((el) => String(el.className || '').includes('relative flex h-12'))
    .filter((el) => el.querySelector('span[title]') && /\d+\s*pts/.test(el.textContent || ''));

  const teams = rows.map((row) => {
    // Read the rank from its own span. A team can be named "1000", and a
    // row-wide regex would turn "#36" + "1000" into rank 361000.
    const rankEl = Array.from(row.querySelectorAll('span')).find((el) =>
      /^#\d{1,3}$/.test((el.textContent || '').trim())
    );
    const rank = Number((rankEl ? rankEl.textContent.trim() : '').slice(1));
    // Read the points from their own span too. A player name can end in digits
    // ("trk511" + "44 pts") and points can be negative ("-3 pts").
    const ptsEl = Array.from(row.querySelectorAll('span')).find((el) =>
      !el.classList.contains('bg-tone-20') && /^-?\d+\s*pts$/.test((el.textContent || '').trim())
    );
    const points = Number((/(-?\d+)\s*pts/.exec(ptsEl ? ptsEl.textContent : '') || [])[1]);
    const team = row.querySelector('span[title]').getAttribute('title') || '';
    const players = Array.from(row.querySelectorAll('span'))
      .filter((el) => String(el.className || '').includes('bg-tone-20'))
      .map((el) => (el.textContent || '').trim())
      .filter(Boolean);
    return { rank, team, players, points };
  }).filter((t) => t.rank && t.team && Number.isFinite(t.points) && t.points >= -1000 && t.points <= 10000);

  teams.sort((a, b) => a.rank - b.rank);

  // The cut is a tiny text node, e.g. "Major 1 EU Qualifying Cut".
  const wanted = stage.page + ' ' + region.page;
  const leaves = Array.from(doc.querySelectorAll('*')).filter((el) => {
    if (el.children.length) return false;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    return t.length < 90 && /qualifying cut/i.test(t);
  });
  const cutEl = leaves.find((el) => (el.textContent || '').includes(wanted)) || leaves[0] || null;
  let cut = null;
  let cutLabel = '';
  if (cutEl) {
    cutLabel = (cutEl.textContent || '').replace(/\s+/g, ' ').trim();
    const before = rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => Boolean(row.compareDocumentPosition(cutEl) & 4))
      .map(({ index }) => index + 1);
    const n = before.length;
    if (n > 0 && n < teams.length) cut = n;
  }

  return { teams, cut, cutLabel };
}

async function getPage(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        headers: {
          'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
          accept: 'text/html,application/xhtml+xml'
        },
        signal: AbortSignal.timeout(20000)
      });
      if (res.status === 404) return { notFound: true };
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return { html: await res.text() };
    } catch (err) {
      last = err;
      await sleep(500 + i * 900);
    }
  }
  throw last;
}

async function buildBlast(year) {
  const JSDOM = await loadJSDOM();
  const base = 'https://rocketleague.blast.tv/leaderboard/' + year;
  const data = {
    generated: today(),
    source: base,
    year: String(year),
    stages: STAGES.map(({ id, label }) => ({ id, label })),
    regions: REGIONS.map(({ id, label }) => ({ id, label })),
    tables: {},
    cuts: {},
    missing: []
  };

  for (const stage of STAGES) {
    data.tables[stage.id] = {};
    data.cuts[stage.id] = {};
    for (const region of REGIONS) {
      const url = base + '/' + stage.id + '/' + region.id;
      try {
        const page = await getPage(url);
        if (page.notFound) throw new Error('HTTP 404');
        const out = parseBlast(page.html, stage, region, JSDOM);
        if (!out.teams.length) throw new Error('no rows parsed');
        data.tables[stage.id][region.id] = out.teams;
        data.cuts[stage.id][region.id] = out.cut;
        console.log(
          'ok  ' + stage.id + '/' + region.id + ': ' + out.teams.length + ' teams' +
          (out.cut ? ', cut after #' + out.cut + ' (' + out.cutLabel + ')' : ', no cut marker')
        );
      } catch (err) {
        data.missing.push(stage.id + '/' + region.id);
        console.log('MISS ' + stage.id + '/' + region.id + ': ' + (err && err.message));
      }
      await sleep(250);
    }
  }

  if (data.missing.length === STAGES.length * REGIONS.length) {
    throw new Error('BLAST published no leaderboard tables for ' + year + ' (try the Club Points snapshot with --club)');
  }
  return data;
}

/* ---------- main ---------- */

const year = argValue('year') || await activeSeasonYear();
const forceClub = hasFlag('club');
const forceBlast = hasFlag('blast');
const snapPath = path.join(ROOT, 'tools', 'club-points-' + year + '.json');
const hasSnapshot = fsSync.existsSync(snapPath);

let data = null;
let sourceKind = 'club';
if (!forceBlast && hasSnapshot) {
  data = await buildClub(year);
} else {
  sourceKind = 'blast';
  console.log('reading BLAST leaderboard pages for ' + year + ' ...');
  data = await buildBlast(year);
}

if (!data) throw new Error('No source for RLCS season ' + year);

const sourceText = sourceKind === 'club'
  ? 'the RLCS Club Championship ' + data.year + ' Club Points snapshot (sources in tools/club-points-' + data.year + '.json)'
  : 'BLAST public leaderboard pages';
const file = '/* Generated by tools/build-leaderboard.mjs from ' + sourceText + '. Do not edit by hand. */\n' +
  'window.RLCS_LEADERBOARD = ' + JSON.stringify(data) + ';\n';
await fs.writeFile(OUT, file);
console.log('wrote assets/rlcs-leaderboard.js (' + file.length + ' bytes)');
if (data.missing && data.missing.length) console.log('missing: ' + data.missing.join(', '));
