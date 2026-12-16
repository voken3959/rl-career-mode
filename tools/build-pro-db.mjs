#!/usr/bin/env node
// Build the real pro player database for career mode.
//
//   node tools/build-pro-db.mjs            build assets/pro-players.json + .js
//   node tools/build-pro-db.mjs --refresh  ignore the HTTP cache
//   node tools/build-pro-db.mjs --limit 5  small test run
//
// Sources:
//   BLAST.tv      career totals, per-game stats, rating, nationality, date of birth
//   Rocket Draft  RLCS season-by-season team history and hand-reviewed overalls
//
// The script never guesses a missing stat: a player without public data keeps
// stats: null, a flat attribute line and the role "All-Round".
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = path.join(root, 'tools', '.cache-pro-db');
const refresh = process.argv.includes('--refresh');
const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) || 0 : 0;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));
// The build date is today (UTC), never a fixed day: ages and meta.updated stay current.
const TODAY = new Date();
const TODAY_ISO = TODAY.toISOString().slice(0, 10);

fs.mkdirSync(cacheDir, { recursive: true });

/* ------------------------------ helpers ------------------------------ */

function loadWindow(file) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx);
  return ctx.window;
}

function decode(s) {
  return String(s || '')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#160;|&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function norm(s) {
  return String(s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

function ageOn(birth) {
  if (!birth) return null;
  const d = new Date(birth + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return null;
  let age = TODAY.getUTCFullYear() - d.getUTCFullYear();
  const m = TODAY.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && TODAY.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

function pct(list, value) {
  const clean = list.filter(v => Number.isFinite(v)).sort((a, b) => a - b);
  if (!clean.length || !Number.isFinite(value)) return 0.5;
  let lo = 0, hi = clean.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (clean[mid] <= value) lo = mid + 1; else hi = mid; }
  return clean.length === 1 ? 0.5 : (lo - 1) / (clean.length - 1);
}

async function cached(url, name, opts = {}) {
  const file = path.join(cacheDir, name);
  if (!refresh && fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': UA, accept: '*/*', ...(opts.headers || {}) },
        signal: AbortSignal.timeout(30000)
      });
      if (res.status === 404) { const text = ''; fs.writeFileSync(file, text); return text; }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      fs.writeFileSync(file, text);
      await sleep(280);
      return text;
    } catch (e) {
      lastErr = e;
      await sleep(1200 * (attempt + 1));
    }
  }
  throw new Error('Fetch failed for ' + url + ': ' + (lastErr && lastErr.message));
}

async function cachedJson(url, name, opts) {
  const text = await cached(url, name, opts);
  if (!text.trim()) return null;
  return JSON.parse(text);
}

/* ------------------------------ roster ------------------------------ */

const teamsWindow = loadWindow('teams.js');
const proWindow = fs.existsSync(path.join(root, 'pro-nats.js')) ? loadWindow('pro-nats.js') : { PRO_NATS: {} };
const PRO_NATS = proWindow.PRO_NATS || {};
const teams = (teamsWindow.TEAMS || []).filter(t => t.real);
let roster = [];
teams.forEach(t => {
  (t.players || []).forEach(name => roster.push({ name, team: t.name, region: t.region, req: t.req }));
  if (t.sub && !roster.some(r => r.name === t.sub)) roster.push({ name: t.sub, team: t.name, region: t.region, req: t.req });
});
if (limit) roster = roster.slice(0, limit);
const names = roster.map(r => r.name);
console.log(roster.length + ' real pros on ' + teams.length + ' teams');

const ovrOfReq = req => Math.max(52, Math.min(96, Math.round(74 + (req - 2170) * 0.0149)));

/* ------------------------------ BLAST directory ------------------------------ */

const blastAll = await cachedJson('https://api.blast.tv/v2/players', 'blast-players.json', {
  headers: { origin: 'https://blast.tv', referer: 'https://blast.tv/' }
});
const blastRl = (blastAll || []).filter(p => p.gameId === 'rl');
const byNick = new Map();
for (const p of blastRl) {
  const k = norm(p.nickname);
  if (!k) continue;
  if (!byNick.has(k)) byNick.set(k, []);
  byNick.get(k).push(p);
}
console.log(blastRl.length + ' Rocket League players in the BLAST directory');

const BLAST_ALIAS = { sucoo: 'suco', wistyy: 'wisty', rmn: 'Rmnn.' };
const BLAST_CONFIDENT = new Set(Object.keys(BLAST_ALIAS));

function blastCandidates(name) {
  const key = norm(name);
  const alias = BLAST_ALIAS[key];
  const hits = byNick.get(norm(alias || name)) || [];
  if (hits.length) return { hits, match: alias ? 'alias' : 'exact' };
  return { hits: [], match: 'none' };
}

/* ------------------------------ Rocket Draft ------------------------------ */

const sitemap = await cached('https://rocketdraft.app/sitemap.xml', 'rocketdraft-sitemap.xml');
const rdSlugs = [...sitemap.matchAll(/<loc>https:\/\/rocketdraft\.app\/rlcs\/players\/([^<]+)<\/loc>/g)].map(m => m[1]);
const rdBySlug = new Map();
rdSlugs.forEach(slug => {
  const k = norm(slug);
  if (!rdBySlug.has(k)) rdBySlug.set(k, []);
  rdBySlug.get(k).push(slug);
});
const RD_ALIAS = { ghaazi: 'ghaazi0', sucoo: 'suco', wistyy: 'wisty', shadow: 'shadow-br', fiberr: 'fiberr', justin: 'jstn' };
console.log(rdSlugs.length + ' Rocket Draft player pages');

function rdSlugFor(name) {
  const key = norm(name);
  const alias = RD_ALIAS[key];
  const list = rdBySlug.get(norm(alias || name)) || [];
  if (!list.length) return null;
  if (list.length === 1) return list[0];
  return list.find(s => norm(s) === key) || list[0];
}

// Rocket Draft names old splits by letter or season number ("RLCS X", "RLCS Season 9"),
// so a plain year lookup is not enough to keep the table in time order.
function seasonRank(label) {
  const s = String(label || '');
  if (/^RLCS\s*X$/i.test(s)) return 2020.5;
  const sm = /^RLCS\s*Season\s*(\d+)/i.exec(s);
  if (sm) return ({ 1: 2016.2, 2: 2016.8, 3: 2017.2, 4: 2017.7, 5: 2018.2, 6: 2018.8, 7: 2019.3, 8: 2019.8, 9: 2020.1 })[Number(sm[1])] || 2016;
  const ym = /(\d{4})/.exec(s);
  return ym ? Number(ym[1]) : 0;
}

function parseRocketDraft(html) {
  if (!html) return null;
  const peak = Number((/Peak overall<\/p><p[^>]*>(\d+)<\/p>/.exec(html) || [])[1]) || null;
  const seasons = Number((/RLCS seasons<\/p><p[^>]*>(\d+)<\/p>/.exec(html) || [])[1]) || null;
  const country = ((/·\s*<!-- -->([A-Z]{2})<\/h2>/.exec(html) || [])[1] || '').toLowerCase();
  const history = [];
  for (const row of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const body = row[1];
    const seasonM = /<a[^>]*href="\/rlcs\/([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/.exec(body);
    if (!seasonM) continue;
    const teamM = /<a[^>]*href="\/rlcs\/teams\/[^"]+"[^>]*>([\s\S]*?)<\/a>/.exec(body);
    const overallM = /<td class="display[^>]*>(\d+)<\/td>/.exec(body);
    if (!teamM || !overallM) continue;
    history.push({
      season: decode(seasonM[2]) || ('RLCS ' + seasonM[1]),
      team: decode(teamM[1]),
      overall: Number(overallM[1])
    });
  }
  const seen = new Set();
  const unique = history.filter(h => { if (seen.has(h.season)) return false; seen.add(h.season); return true; });
  unique.sort((a, b) => seasonRank(b.season) - seasonRank(a.season));
  return { peak, seasons, country, history: unique };
}

/* ------------------------------ collect BLAST stats ------------------------------ */

const blastStats = new Map(); // name -> { profile, summary, match }
let blastDone = 0;
for (const entry of roster) {
  const { hits, match } = blastCandidates(entry.name);
  if (!hits.length) { blastStats.set(entry.name, { profile: null, summary: null, match: 'none' }); continue; }
  let chosen = null, bestGames = -1, bestSummary = null;
  for (const hit of hits.slice(0, 3)) {
    const summary = await cachedJson(
      'https://api.blast.tv/v1/statistics/rl/players/' + hit.id + '/summary',
      'blast-summary-' + hit.id + '.json',
      { headers: { origin: 'https://blast.tv', referer: 'https://blast.tv/' } }
    );
    const games = summary && Number(summary.gamesPlayed) || 0;
    if (games > bestGames) { bestGames = games; chosen = hit; bestSummary = summary; }
  }
  blastStats.set(entry.name, { profile: chosen, summary: bestSummary, match });
  blastDone++;
  if (blastDone % 20 === 0) console.log('  BLAST ' + blastDone + '/' + roster.length);
}
const blastMatched = [...blastStats.values()].filter(v => v.summary && Number(v.summary.gamesPlayed) > 0).length;
console.log('BLAST stats matched for ' + blastMatched + ' of ' + roster.length);

/* ------------------------------ collect Rock Draft history ------------------------------ */

const rdData = new Map();
let rdDone = 0;
for (const entry of roster) {
  const slug = rdSlugFor(entry.name);
  if (!slug) { rdData.set(entry.name, null); continue; }
  const html = await cached('https://rocketdraft.app/rlcs/players/' + slug, 'rd-' + slug + '.html');
  rdData.set(entry.name, parseRocketDraft(html));
  rdDone++;
  if (rdDone % 20 === 0) console.log('  Rocket Draft ' + rdDone + '/' + roster.length);
}
const rdMatched = [...rdData.values()].filter(Boolean).length;
console.log('Rocket Draft history matched for ' + rdMatched + ' of ' + roster.length);

/* ------------------------------ metrics ------------------------------ */

const statsByName = new Map();
const statRows = [];
for (const entry of roster) {
  const b = blastStats.get(entry.name);
  const s = b.summary;
  if (!s || !Number(s.gamesPlayed)) continue;
  const games = Number(s.gamesPlayed) || 0;
  const wins = Number(s.gameWins) || 0;
  const losses = Number(s.gameLosses) || 0;
  const goals = Number(s.totalGoals) || 0;
  const xg = Number(s.totalXg) || 0;
  const shots = Number(s.totalShots) || 0;
  const row = {
    games,
    matches: Number(s.matchesPlayed) || 0,
    wins: Number(s.matchWins) || 0,
    losses: Number(s.matchLosses) || 0,
    winPct: games ? +(100 * wins / games).toFixed(2) : 0,
    goals,
    xg: +xg.toFixed(2),
    assists: Number(s.totalAssists) || 0,
    saves: Number(s.totalSaves) || 0,
    shots,
    demos: Number(s.totalDemosInflicted) || 0,
    demosTaken: Number(s.totalDemosTaken) || 0,
    goalsPerGame: +(Number(s.avgGoals) || 0).toFixed(3),
    assistsPerGame: +(Number(s.avgAssists) || 0).toFixed(3),
    savesPerGame: +(Number(s.avgSaves) || 0).toFixed(3),
    shotsPerGame: +(Number(s.avgShots) || 0).toFixed(3),
    shootingPct: +(Number(s.shootingPercentage) || 0).toFixed(2),
    xgPerGame: +(Number(s.avgXg) || 0).toFixed(3),
    gpar: +(Number(s.gparPercentage) || 0).toFixed(2),
    scorePerGame: +(Number(s.avgScore) || 0).toFixed(1),
    demosPerGame: +(Number(s.avgDemosInflicted) || 0).toFixed(3),
    demosTakenPerGame: +(Number(s.avgDemosTaken) || 0).toFixed(3),
    rating: +(Number(s.rating) || 0).toFixed(3),
    savesPerGoalAllowed: +(Number(s.savesPerGoalAllowed) || 0).toFixed(3),
    finishing: +(goals - xg).toFixed(1),
    finishingPerGame: games ? +((goals - xg) / games).toFixed(3) : 0
  };
  statsByName.set(entry.name, row);
  statRows.push(row);
}

const col = key => statRows.map(r => r[key]);
const G = col('goalsPerGame');
const XG = col('xgPerGame');
const A = col('assistsPerGame');
const SV = col('savesPerGame');
const SH = col('shotsPerGame');
const SHP = col('shootingPct');
const SCORE = col('scorePerGame');
const DEM = col('demosPerGame');
const DEMT = col('demosTakenPerGame');
const WIN = col('winPct');
const GAMES = col('games');
const RATING = col('rating');
const FIN = col('finishingPerGame');
const SPGA = col('savesPerGoalAllowed');

/* ------------------------------ build players ------------------------------ */

const out = {};
for (const entry of roster) {
  const rd = rdData.get(entry.name) || null;
  const b = blastStats.get(entry.name) || { profile: null, summary: null, match: 'none' };
  const s = statsByName.get(entry.name) || null;
  const history = (rd && rd.history && rd.history.length)
    ? rd.history.map(h => ({ ...h }))
    : [{ season: 'RLCS 2027', team: entry.team, overall: ovrOfReq(entry.req), estimated: true }];
  // Keep the current-season row on the same org name as teams.js (some sources still use an older brand).
  if (history[0] && history[0].season === 'RLCS 2027') history[0].team = entry.team;
  const current = history[0] || null;
  const rdOvr = current && Number(current.overall) ? Number(current.overall) : null;
  const fallbackOvr = ovrOfReq(entry.req);
  let ovr = rdOvr || fallbackOvr;
  if (!rdOvr && s) ovr = Math.max(65, Math.min(96, Math.round(fallbackOvr + (pct(RATING, s.rating) - 0.5) * 4)));
  const peak = Math.max(ovr, Number(rd && rd.peak) || ovr);
  const country = (b.profile && b.profile.nationality ? String(b.profile.nationality).toLowerCase() : '')
    || (rd && rd.country) || String(PRO_NATS[entry.name] || '').toLowerCase();
  const age = ageOn(b.profile && b.profile.dateOfBirth);

  let role = 'All-Round';
  let tags = [];
  let attrs = {
    Offense: ovr, Defense: ovr, Mechanics: ovr,
    Consistency: ovr, Experience: ovr, Clutch: ovr
  };
  let calcStats = null;

  if (s) {
    const pct100 = v => Math.round(100 * v);
    const reliable = s.games >= 200;
    const sampleWeight = Math.min(1, s.games / 300);
    const shrink = v => 0.5 + (v - 0.5) * sampleWeight;
    const goalsPct = pct100(pct(G, s.goalsPerGame));
    const assistsPct = pct100(pct(A, s.assistsPerGame));
    const savesPct = pct100(pct(SV, s.savesPerGame));
    const demosPct = pct100(pct(DEM, s.demosPerGame));
    const ratingPct = pct100(pct(RATING, s.rating));
    const lastManIndex = Math.round(100 * (0.65 * pct(SV, s.savesPerGame) + 0.35 * (1 - pct(G, s.goalsPerGame))));
    const openNetIndex = Math.round(100 * (0.6 * pct(SHP, s.shootingPct) + 0.4 * pct(FIN, s.finishingPerGame)));
    // Season-to-season overall variance is a better consistency proxy than career games alone.
    const overalls = (rd && rd.history ? rd.history : []).map(h => Number(h.overall)).filter(Number.isFinite);
    let stability = 0.5;
    if (overalls.length >= 3) {
      const avgO = overalls.reduce((a, b) => a + b, 0) / overalls.length;
      const sd = Math.sqrt(overalls.reduce((a, b) => a + (b - avgO) ** 2, 0) / overalls.length);
      stability = Math.max(0, Math.min(1, 1 - sd / 6));
    }
    const scores = {
      Offense: shrink(0.50 * pct(G, s.goalsPerGame) + 0.30 * pct(SHP, s.shootingPct) + 0.20 * pct(XG, s.xgPerGame)),
      Defense: shrink(0.65 * pct(SV, s.savesPerGame) + 0.35 * pct(SPGA, s.savesPerGoalAllowed)),
      Mechanics: shrink(0.40 * pct(SCORE, s.scorePerGame) + 0.30 * pct(DEM, s.demosPerGame) + 0.30 * pct(SH, s.shotsPerGame)),
      Consistency: shrink(0.55 * stability + 0.25 * pct(GAMES, s.games) + 0.20 * pct(WIN, s.winPct)),
      Experience: shrink(0.70 * Math.min(1, (rd && rd.seasons ? rd.seasons : 1) / 7) + 0.30 * pct(GAMES, s.games)),
      Clutch: shrink(0.75 * pct(RATING, s.rating) + 0.25 * pct(WIN, s.winPct))
    };
    for (const key of Object.keys(attrs)) attrs[key] = Math.round(ovr + (scores[key] - 0.5) * 18);
    const mean = Object.values(attrs).reduce((a, b) => a + b, 0) / 6;
    const shift = Math.round(ovr - mean);
    for (const key of Object.keys(attrs)) attrs[key] = Math.max(40, Math.min(99, attrs[key] + shift));

    const seasons = rd && rd.seasons ? rd.seasons : history.length;
    // A 16-game cameo is not enough to label a specialist. Small samples stay All-Round and get neutral attributes.
    if (reliable) {
      const leadership = [
        ['Last man', lastManIndex, savesPct >= 70],
        ['Open net threat', openNetIndex, true],
        ['Playmaker', assistsPct, true],
        ['Demo specialist', demosPct, true],
        ['Veteran', pct100(Math.min(1, seasons / 7)), true],
        ['Clutch', ratingPct, true]
      ].filter(([, v, ok]) => ok && v >= 72).sort((a, b) => b[1] - a[1]);
      tags = leadership.slice(0, 3).map(([t]) => t);

      if (lastManIndex >= 75 && savesPct >= 70) role = 'Last Man';
      else if (goalsPct >= 80) role = 'Striker';
      else if (openNetIndex >= 80) role = 'Open Net Threat';
      else if (assistsPct >= 85 && assistsPct - goalsPct >= 5) role = 'Playmaker';
      else if (demosPct >= 85) role = 'Demo Specialist';
    }

    calcStats = {
      ...s,
      lastManIndex,
      openNetIndex,
      percentiles: {
        goals: goalsPct,
        assists: assistsPct,
        saves: savesPct,
        demos: demosPct,
        shots: pct100(pct(SH, s.shotsPerGame)),
        shooting: pct100(pct(SHP, s.shootingPct)),
        rating: ratingPct,
        games: pct100(pct(GAMES, s.games)),
        stability: Math.round(100 * stability)
      }
    };
  }

  out[entry.name] = {
    name: entry.name,
    team: entry.team,
    region: entry.region,
    country: /^[a-z]{2}$/.test(country) ? country : '',
    birth: (b.profile && b.profile.dateOfBirth) || null,
    age,
    role,
    tags,
    ovr,
    pot: peak,
    peak,
    attrs,
    stats: calcStats,
    history,
    blastId: (b.profile && b.profile.id) || null,
    match: b.match || 'none'
  };
}

const sorted = {};
Object.keys(out).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })).forEach(k => { sorted[k] = out[k]; });
const db = {
  meta: {
    updated: TODAY_ISO,
    version: crypto.createHash('sha1').update(JSON.stringify(sorted)).digest('hex').slice(0, 12),
    rosterAsOf: teamsWindow.ROSTERS_AS_OF || null,
    players: Object.keys(sorted).length,
    withStats: Object.values(sorted).filter(p => p.stats).length,
    withHistory: Object.values(sorted).filter(p => p.history && p.history.some(h => !h.estimated)).length,
    estimatedHistory: Object.values(sorted).filter(p => p.history && p.history.some(h => h.estimated)).length,
    sources: ['BLAST.tv career stats', 'Rocket Draft RLCS history and overalls']
  },
  players: sorted
};

fs.writeFileSync(path.join(root, 'assets', 'pro-players.json'), JSON.stringify(db, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'assets', 'pro-players.js'),
  '/* Real pro database: career stats from BLAST.tv, season history and overalls from Rocket Draft.\n' +
  '   Rebuild with: node tools/build-pro-db.mjs */\n' +
  'window.PRO_PLAYERS = ' + JSON.stringify(sorted) + ';\n' +
  'window.PRO_PLAYERS_META = ' + JSON.stringify(db.meta) + ';\n');

const missingStats = Object.values(sorted).filter(p => !p.stats).map(p => p.name);
const missingHistory = Object.values(sorted).filter(p => p.history.length <= 1 && p.history[0] && p.history[0].estimated).map(p => p.name);
console.log('\nWrote assets/pro-players.json and assets/pro-players.js');
console.log('Players: ' + db.meta.players + ' | with BLAST stats: ' + db.meta.withStats + ' | with researched history: ' + db.meta.withHistory);
console.log('No public stats (' + missingStats.length + '): ' + missingStats.join(', '));
console.log('Estimated history only (' + missingHistory.length + '): ' + missingHistory.join(', '));
const roles = {};
Object.values(sorted).forEach(p => { roles[p.role] = (roles[p.role] || 0) + 1; });
console.log('Roles: ' + Object.entries(roles).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(' | '));
