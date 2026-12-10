// Apply live ranked MMR to the pro database and rebuild ratings from it.
// Input:  tools/.cache-mmr.json  (from node tools/fetch-pro-mmr.mjs)
// Output: assets/pro-mmr.json, assets/pro-players.json, assets/pro-players.js
// Rating model: 55% career OVR (ovrBase) + 45% live MMR curve, capped at +/-6 points from ovrBase.
// ovrBase never changes, so repeated runs (the daily GitHub Action) stay stable when MMR barely moves.
// Players with no linked ranked account keep their career OVR and are marked ratingBasis "career".
// Usage: node tools/apply-mmr-ratings.mjs [--dry]

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const DRY = process.argv.includes('--dry');
const TODAY = new Date().toISOString().slice(0, 10);

const cache = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/.cache-mmr.json'), 'utf8'));
const db = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/pro-players.json'), 'utf8'));
// A failed fetch must never delete a row we already published.
let prevMmr = {};
try { prevMmr = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/pro-mmr.json'), 'utf8')); } catch {}

const RANKS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Champion', 'Grand Champion'];
function rankName(tier, division) {
  if (!tier) return 'Unranked';
  if (tier >= 22) return 'Supersonic Legend';
  const name = RANKS[Math.floor((tier - 1) / 3)] || 'Unranked';
  return name + ' ' + ['I', 'II', 'III', 'IV'][division] || name;
}

// Each playlist is normalised inside the pro group, so a 1v1 main still gets credit.
// 2v2 carries most weight because it is the pro ladder that matters; OVR curve is 6.5 points per SD.
const rows = Object.values(cache).filter(m => m.mmr2v2 != null);
function statsOf(pick) {
  const a = rows.map(pick).filter(v => v != null);
  const mean = a.reduce((x, y) => x + y, 0) / a.length;
  const sd = Math.sqrt(a.reduce((t, x) => t + (x - mean) ** 2, 0) / a.length) || 1;
  return { mean, sd };
}
const norm = { ones: statsOf(m => m.mmr1v1), twos: statsOf(m => m.mmr2v2), threes: statsOf(m => m.mmr3v3) };
const zOf = (value, s) => (value == null ? null : (value - s.mean) / s.sd);
function skillZ(m) {
  const parts = [[zOf(m.mmr2v2, norm.twos), 0.6], [zOf(m.mmr1v1, norm.ones), 0.25], [zOf(m.mmr3v3, norm.threes), 0.15]]
    .filter(([z]) => z != null);
  if (!parts.length) return null;
  const w = parts.reduce((t, [, x]) => t + x, 0);
  return parts.reduce((t, [z, x]) => t + z * x, 0) / w;
}
const skillToOvr = z => Math.max(64, Math.min(97, 84 + 6.5 * z));

const mmrFile = {};
const movers = [];
let withMmr = 0, missing = [];

for (const p of Object.values(db.players)) {
  const m = cache[p.name];
  const twos = m && m.mmr2v2;
  if (!twos) {
    if (prevMmr[p.name] && prevMmr[p.name].mmr) { mmrFile[p.name] = prevMmr[p.name]; withMmr++; continue; }
    missing.push(p.name);
    p.ratingBasis = 'career';
    p.mmr = null;
    p.mmrOvr = null;
    continue;
  }
  withMmr++;
  p.ratingBasis = 'mmr+career';

  const rounded = x => (x == null ? null : Math.round(x));
  mmrFile[p.name] = {
    mmr: rounded(twos),
    rank: rankName((m.playlists?.[11] || {}).tier, (m.playlists?.[11] || {}).division),
    playlist: 'Ranked Doubles 2v2',
    handle: m.epicName || m.ingameName || p.name,
    platform: m.platform,
    ones: rounded(m.mmr1v1),
    twos: rounded(m.mmr2v2),
    threes: rounded(m.mmr3v3),
    steamId: m.steamId || null,
    epicId: m.epicId || null,
    accountConfidence: m.idConfidence || 'high',
    source: 'psynet-live',
    updated: TODAY,
  };

  p.mmr = {
    ones: rounded(m.mmr1v1),
    twos: rounded(m.mmr2v2),
    threes: rounded(m.mmr3v3),
    rank: mmrFile[p.name].rank,
    updated: TODAY,
  };

  const target = skillToOvr(skillZ(m));
  const base = p.ovrBase != null ? p.ovrBase : (p.ovrBase = p.ovr);
  const blended = 0.55 * base + 0.45 * target;
  const capped = Math.max(base - 6, Math.min(base + 6, blended));
  const next = Math.max(60, Math.min(99, Math.round(capped)));
  if (next !== p.ovr) movers.push({ name: p.name, from: p.ovr, to: next, twos: Math.round(twos), target: Math.round(target) });
  p.mmrOvr = Math.round(target);
  p.ovr = next;
  p.pot = Math.max(p.pot || next, next);

  // keep the current-season career row in step with the new overall
  if (Array.isArray(p.history) && p.history.length) {
    p.history[0].overall = next;
  }
}

movers.sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));

const meta = db.meta;
meta.updated = TODAY;
meta.withMmr = withMmr;
meta.withoutMmr = missing.length;
meta.mmrSource = 'Rocket League PsyNet live skill data (via mmr.kmdw.dev relay)';
meta.version = crypto.createHash('sha1').update(JSON.stringify(db.players)).digest('hex').slice(0, 12);
if (!meta.sources.includes('Live ranked MMR (PsyNet)')) meta.sources.push('Live ranked MMR (PsyNet)');

if (!DRY) {
  fs.writeFileSync(path.join(ROOT, 'assets/pro-mmr.json'), JSON.stringify(mmrFile, null, 1) + '\n');
  fs.writeFileSync(path.join(ROOT, 'assets/pro-players.json'), JSON.stringify(db, null, 2) + '\n');
  fs.writeFileSync(path.join(ROOT, 'assets/pro-players.js'),
    '/* Real pro database: career stats from BLAST.tv, season history from Rocket Draft,\n' +
    '   live ranked MMR from Rocket League skill data.\n' +
    '   Rebuild with: node tools/build-pro-db.mjs then node tools/apply-mmr-ratings.mjs */\n' +
    'window.PRO_PLAYERS = ' + JSON.stringify(db.players) + ';\n' +
    'window.PRO_PLAYERS_META = ' + JSON.stringify(meta) + ';\n');
}

console.log(`MMR rows: ${withMmr}/${Object.keys(db.players).length} (missing ${missing.length})`);
if (missing.length) console.log('missing:', missing.join(', '));
console.log('highest 2v2:', Object.entries(mmrFile).sort((a, b) => b[1].twos - a[1].twos).slice(0, 5).map(([n, v]) => `${n} ${v.twos}`).join(', '));
console.log('biggest movers:');
for (const m of movers.slice(0, 12)) console.log(`  ${m.name}: ${m.from} -> ${m.to} (2v2 ${m.twos}, curve ${m.target})`);
if (DRY) console.log('dry run, no files written');
