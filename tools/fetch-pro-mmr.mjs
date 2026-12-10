// Collect live ranked MMR for every pro in assets/pro-players.json.
// Data path: BLAST player record -> Steam ID64 -> PsyNet relay (skills + Epic name).
// Usage: node tools/fetch-pro-mmr.mjs [--force]
// Cache: tools/.cache-mmr.json (git-ignored). Safe to re-run; only stale or failed rows refetch.

import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DB = path.join(ROOT, 'assets/pro-players.json');
const CACHE = path.join(ROOT, 'tools/.cache-mmr.json');
const BLAST_CACHE = path.join(ROOT, 'tools/.cache-blast-players.json');
const OVERRIDES = path.join(ROOT, 'tools/pro-mmr-ids.json');
const RELAY = 'https://mmr.kmdw.dev';
const FORCE = process.argv.includes('--force');
const GAP_MS = 320;
const STALE_HOURS = 12;

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'road-to-pro-mmr/1.0', Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (res.status === 404) return { missing: true };
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (err) {
      if (i === tries - 1) return { error: String(err.message || err) };
      await sleep(800 * (i + 1));
    }
  }
}

async function blastPlayers() {
  if (fs.existsSync(BLAST_CACHE) && !FORCE) {
    const age = (Date.now() - fs.statSync(BLAST_CACHE).mtimeMs) / 36e5;
    if (age < 24) return JSON.parse(fs.readFileSync(BLAST_CACHE, 'utf8'));
  }
  const res = await fetch('https://api.blast.tv/v2/players?gameId=rl', {
    headers: { 'User-Agent': 'Mozilla/5.0', Origin: 'https://blast.tv', Referer: 'https://blast.tv/' },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error('BLAST players HTTP ' + res.status);
  const all = (await res.json()).filter(p => p.gameId === 'rl');
  fs.writeFileSync(BLAST_CACHE, JSON.stringify(all, null, 1));
  return all;
}

function steamIdOf(rec) {
  const ext = (rec.externalIds || []).find(x => /^steam_\d{17}$/.test(x));
  if (ext) return ext.split('_')[1];
  if (rec.ingameId && /^\d{17}$/.test(rec.ingameId)) return rec.ingameId;
  return null;
}

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
const players = Object.values(db.players);
const manual = fs.existsSync(OVERRIDES) ? JSON.parse(fs.readFileSync(OVERRIDES, 'utf8')).players || {} : {};
const blast = await blastPlayers();
const byId = new Map(blast.map(p => [p.id, p]));
const byNick = new Map();
for (const rec of blast) {
  const k = rec.nickname.toLowerCase();
  if (!byNick.has(k)) byNick.set(k, []);
  byNick.get(k).push(rec);
}

const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
const usedSteam = new Map();

let fetched = 0, cached = 0, noId = [], failed = [], epicMismatch = [];

for (const p of players) {
  const entry = cache[p.name] || (cache[p.name] = {});
  if (!entry.steamId && !entry.epicId) {
    const rec = p.blastId ? byId.get(p.blastId) : (byNick.get(p.name.toLowerCase()) || [])[0];
    if (rec) {
      entry.blastId = rec.id;
      entry.blastNick = rec.nickname;
      entry.steamId = steamIdOf(rec);
    }
    const ov = manual[p.name];
    if (ov) {
      if (!entry.steamId && ov.steamId) entry.steamId = ov.steamId;
      if (!entry.steamId && !entry.epicId && ov.epicId) entry.epicId = ov.epicId;
      entry.idConfidence = ov.confidence;
      entry.idSource = ov.source;
    }
  }
  if (!entry.steamId && !entry.epicId) { noId.push(p.name); continue; }
  const key = entry.steamId ? 'steam:' + entry.steamId : 'epic:' + entry.epicId;
  if (usedSteam.has(key)) { entry.duplicateOf = usedSteam.get(key); }
  usedSteam.set(key, p.name);

  const fresh = entry.at && (Date.now() - Date.parse(entry.at)) / 36e5 < STALE_HOURS;
  if (!FORCE && fresh && entry.playlists) { cached++; continue; }

  entry.platform = entry.steamId ? 'steam' : 'epic';
  const playerId = encodeURIComponent(entry.steamId ? 'Steam|' + entry.steamId + '|0' : 'Epic|' + entry.epicId + '|0');
  const skills = await getJson(`${RELAY}/get-skills?playerId=${playerId}`);
  await sleep(GAP_MS);
  const profile = await getJson(`${RELAY}/get-profile?playerId=${playerId}`);
  await sleep(GAP_MS);
  const epic = await getJson(`${RELAY}/player-id-to-epic-name?playerId=${playerId}`);
  await sleep(GAP_MS);

  if (skills.error) { failed.push(p.name + ': ' + skills.error); continue; }

  const byList = {};
  for (const s of skills.playlists || []) byList[s.id] = { mmr: s.mmr, tier: s.tier, division: s.division };
  entry.playlists = byList;
  entry.mmr1v1 = byList[10]?.mmr ?? null;
  entry.mmr2v2 = byList[11]?.mmr ?? null;
  entry.mmr3v3 = byList[13]?.mmr ?? null;
  entry.epicName = epic?.name ?? null;
  entry.ingameName = profile?.name ?? null;
  entry.state = profile?.state ?? null;
  entry.at = new Date().toISOString();
  entry.error = null;
  fetched++;

  // keep a light identity flag: relay name should look like the pro alias
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const pro = norm(p.name), nick = norm(entry.blastNick), ingame = norm(entry.ingameName);
  entry.nameMatch = pro && (ingame.includes(pro) || pro.includes(ingame) || (nick && ingame.includes(nick)));
  if (!entry.nameMatch) epicMismatch.push(`${p.name} (in-game "${entry.ingameName}", blast "${entry.blastNick}")`);

  fs.writeFileSync(CACHE, JSON.stringify(cache, null, 1));
  if (fetched % 20 === 0) console.log(`... ${fetched} fetched`);
}

fs.writeFileSync(CACHE, JSON.stringify(cache, null, 1));
const got = Object.values(cache).filter(x => x.mmr2v2 != null).length;
console.log(`done: fetched ${fetched}, cached ${cached}, with 2v2 MMR ${got}/${players.length}`);
console.log('no steam id:', noId.length, noId.join(', '));
if (failed.length) console.log('failed:', failed.length, failed.join(' | '));
if (epicMismatch.length) console.log('name check to review:', epicMismatch.length, epicMismatch.join(' | '));
