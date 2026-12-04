#!/usr/bin/env node
// One script for both jobs. Run it on your own computer (it needs normal internet access):
//
//   node tools/fetch-pro-data.mjs            logos + MMR
//   node tools/fetch-pro-data.mjs logos      only team logos  -> assets/logos/<team-slug>.webp
//   node tools/fetch-pro-data.mjs mmr        only player MMR  -> assets/pro-mmr.json
//
// Logos come from rocketdraft.app (the same site the rosters came from). MMR comes from tracker.gg's public
// profile endpoint; tracker.gg sits behind bot protection and may refuse, in which case nothing is written for
// that player and the game keeps its estimate. Needs Node 18 or newer. Requests are spaced out on purpose.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2] || 'all';
const UA = 'Mozilla/5.0 (compatible; road-to-pro-personal-project)';
const SITE = process.env.RD_SITE || 'https://rocketdraft.app';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// our own team and player list
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'teams.js'), 'utf8'), ctx);
const teams = ctx.window.TEAMS.filter(t => t.real);
console.log(teams.length + ' real teams, ' + teams.reduce((n, t) => n + t.players.length, 0) + ' players');

async function get(url, extra = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*', ...extra } });
  return res;
}

/* ---------------- logos ---------------- */
async function logos() {
  const outDir = path.join(root, 'assets', 'logos');
  fs.mkdirSync(outDir, { recursive: true });
  const page = await (await get(SITE + '/rlcs/2027')).text();
  // team links: <a href="/rlcs/teams/slug">Name</a>
  const links = [...page.matchAll(/<a[^>]+href="\/rlcs\/teams\/([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .map(m => ({ slug: m[1], text: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() }));
  console.log('rocketdraft lists ' + links.length + ' team links');
  let ok = 0, miss = [];
  for (const team of teams) {
    const want = norm(team.name);
    const link = links.find(l => norm(l.text) === want) || links.find(l => norm(l.slug) === want)
      || links.find(l => norm(l.text).startsWith(want) || want.startsWith(norm(l.text)) && norm(l.text).length > 3);
    if (!link) { miss.push(team.name + ' (not found on rocketdraft)'); continue; }
    try {
      const html = await (await get(SITE + '/rlcs/teams/' + link.slug)).text();
      const img = html.match(/\/img\/orgs\/[^"'\s)\\]+?\.(?:webp|png|svg)/);
      if (!img) { miss.push(team.name + ' (no logo on page)'); continue; }
      const res = await get(SITE + img[0]);
      if (!res.ok) { miss.push(team.name + ' (logo ' + res.status + ')'); continue; }
      const ext = path.extname(img[0]).slice(1);
      fs.writeFileSync(path.join(outDir, team.slug + '.' + ext), Buffer.from(await res.arrayBuffer()));
      ok++;
      console.log('logo  ' + team.name + ' -> assets/logos/' + team.slug + '.' + ext);
    } catch (e) { miss.push(team.name + ' (' + e.message + ')'); }
    await sleep(700);
  }
  console.log('\nLogos saved: ' + ok + ' of ' + teams.length);
  if (miss.length) console.log('No logo for:\n  ' + miss.join('\n  '));
}

/* ---------------- MMR ---------------- */
const TRACKER = 'https://api.tracker.gg/api/v2/rocket-league/standard';
const headers = { origin: 'https://rocketleague.tracker.network', referer: 'https://rocketleague.tracker.network/' };

// Optional: tools/pro-accounts.json  { "zen": { "platform": "epic", "id": "ExactEpicName" } } overrides the name search
function loadAccounts() {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'tools', 'pro-accounts.json'), 'utf8')); } catch { return {}; }
}

async function lookup(name, account) {
  let platform = account && account.platform, id = account && account.id;
  if (!id) {
    for (const p of ['epic', 'steam']) {
      const res = await get(TRACKER + '/search?platform=' + p + '&query=' + encodeURIComponent(name) + '&autocomplete=false', headers);
      if (!res.ok) { if (res.status === 403 || res.status === 429) throw new Error('blocked (' + res.status + ')'); continue; }
      const json = await res.json();
      const hit = (json.data || []).find(d => norm(d.platformUserHandle || '') === norm(name));
      if (hit) { platform = hit.platformSlug || p; id = hit.platformUserIdentifier || hit.platformUserHandle; break; }
      await sleep(600);
    }
  }
  if (!id) return null;
  const res = await get(TRACKER + '/profile/' + platform + '/' + encodeURIComponent(id), headers);
  if (!res.ok) throw new Error('profile ' + res.status);
  const json = await res.json();
  const lists = (json.data.segments || []).filter(s => s.type === 'playlist');
  const best = lists
    .map(s => ({ playlist: s.metadata && s.metadata.name, mmr: s.stats && s.stats.rating && s.stats.rating.value, rank: s.stats && s.stats.tier && s.stats.tier.metadata && s.stats.tier.metadata.name }))
    .filter(s => s.mmr && /ranked/i.test(s.playlist || ''))
    .sort((a, b) => b.mmr - a.mmr)[0];
  return best ? { mmr: best.mmr, rank: best.rank || '', playlist: best.playlist, handle: json.data.platformInfo && json.data.platformInfo.platformUserHandle, platform } : null;
}

async function mmr() {
  const accounts = loadAccounts();
  const outFile = path.join(root, 'assets', 'pro-mmr.json');
  let result = {};
  try { result = JSON.parse(fs.readFileSync(outFile, 'utf8')); } catch {}
  let ok = 0, failed = [];
  outer: for (const team of teams) {
    for (const name of team.players) {
      if (result[name] && result[name].mmr) continue; // keep earlier results so the script can be re-run
      try {
        const found = await lookup(name, accounts[name]);
        if (found) { result[name] = found; ok++; console.log('mmr   ' + name + ' (' + team.name + '): ' + found.mmr + ' ' + found.rank + ' as ' + found.handle); }
        else failed.push(name + ' (no profile found)');
      } catch (e) {
        failed.push(name + ' (' + e.message + ')');
        if (/blocked/.test(e.message)) { console.log('\ntracker.gg is refusing requests, stopping. Try again later or from another connection.'); break outer; }
      }
      await sleep(1500);
    }
  }
  fs.writeFileSync(outFile, JSON.stringify(result, null, 1));
  console.log('\nMMR found for ' + Object.keys(result).length + ' players (' + ok + ' new) -> assets/pro-mmr.json');
  if (failed.length) console.log('Not found:\n  ' + failed.join('\n  '));
  console.log('Matches are by name, so check wrong ones and pin them in tools/pro-accounts.json if needed.');
}

if (mode === 'all' || mode === 'logos') await logos();
if (mode === 'all' || mode === 'mmr') await mmr();
