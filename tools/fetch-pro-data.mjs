#!/usr/bin/env node
// One script for both jobs. Run it on your own computer (it needs normal internet access):
//
//   node tools/fetch-pro-data.mjs            logos + MMR
//   node tools/fetch-pro-data.mjs logos      only team logos  -> assets/logos/<team-slug>.webp
//   node tools/fetch-pro-data.mjs mmr        only player MMR  -> assets/pro-mmr.json
//   node tools/fetch-pro-data.mjs countries  only player countries -> assets/pro-countries.json
//
// Logos come from rocketdraft.app (the same site the rosters came from). MMR comes from tracker.gg's public
// profile endpoint; tracker.gg sits behind bot protection and may refuse, in which case nothing is written for
// that player and the game keeps its estimate. Needs Node 18 or newer. Requests are spaced out on purpose.
//
// MMR runs through your own installed Chrome (a window opens; if tracker.gg shows a "verify you are human" box,
// tick it once and the script carries on). One-time setup:  npm i playwright   (no browser download needed)
// Add --node to skip Chrome and use plain requests instead.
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
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*', ...extra }, signal: AbortSignal.timeout(20000) });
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
  // teams.js reads this list, so every screen (clubs, fixtures, news, profile) shows the real badge.
  const have = {};
  for (const f of fs.readdirSync(outDir)) {
    const m = /^(.+)\.(webp|png|svg)$/i.exec(f);
    if (!m) continue;
    const slug = m[1], ext = m[2].toLowerCase();
    if (!have[slug] || (ext !== 'webp' && have[slug] === 'webp')) have[slug] = ext;
  }
  const logosFile = path.join(root, 'assets', 'team-logos.js');
  let keysLine = '';
  try {
    const old = fs.readFileSync(logosFile, 'utf8');
    const m = old.match(/\nwindow\.TEAM_LOGO_KEYS = .*?;\n?/s);
    if (m) keysLine = m[0].trim() + '\n';
  } catch {}
  fs.writeFileSync(logosFile,
    '/* Real club logos that exist in assets/logos/. teams.js reads this so every screen shows the real badge.\n' +
    '   Historic team logos come from Liquipedia (https://liquipedia.net/rocketleague) and are stored locally as webp files.\n' +
    '   Regenerate the list with: node tools/fetch-pro-data.mjs logos  (or edit by hand when you drop in your own file).\n' +
    '   TEAM_LOGO_KEYS maps archived team names and aliases (lower case) to their file slug. */\n' +
    'window.TEAM_LOGOS = ' + JSON.stringify(have, null, 1) + ';\n' + keysLine);
  console.log('\nLogos saved: ' + ok + ' of ' + teams.length + ' (' + Object.keys(have).length + ' in assets/team-logos.js)');
  if (miss.length) console.log('No logo for:\n  ' + miss.join('\n  '));
}


/* ---------------- browser (your own Chrome) ---------------- */
let page = null, context = null;
async function openBrowser() {
  let chromium;
  try { ({ chromium } = await import('playwright')); }
  catch { console.log('Playwright is not installed. Run:  npm i playwright   then run this again (or add --node).'); process.exit(1); }
  context = await chromium.launchPersistentContext(path.join(root, 'tools', '.browser-profile'), { channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-automation'], args: ['--disable-blink-features=AutomationControlled'], viewport: { width: 1100, height: 800 } });
  page = context.pages()[0] || await context.newPage();
  await page.goto('https://rocketleague.tracker.network/', { waitUntil: 'domcontentloaded' }).catch(() => {});
  for (let i = 0; i < 120; i++) { // wait for any human-check to be passed
    const t = await page.title().catch(() => '');
    if (!/just a moment|attention required|verify/i.test(t)) break;
    if (i === 0) console.log('tracker.gg is checking the browser. Tick the box in the Chrome window if it shows one...');
    await sleep(1000);
  }
}
async function closeBrowser() { if (context) await context.close().catch(() => {}); }
// same as get(), but by opening the URL in Chrome itself (a normal page visit gets past the bot check far more often than a script request)
async function pageGet(url) {
  let res = null;
  try { res = await page.goto(url, { waitUntil: 'domcontentloaded' }); } catch { return { ok: false, status: 0, json: async () => ({}) }; }
  for (let i = 0; i < 90; i++) { // a human-check may appear: wait for it to be ticked
    const t = await page.title().catch(() => '');
    if (!/just a moment|attention required|verify/i.test(t)) break;
    if (i === 0) console.log('Tick the human-check in the Chrome window...');
    await sleep(1000);
    if (i === 89) return { ok: false, status: 403, json: async () => ({}) };
  }
  const text = await page.evaluate(() => document.body ? document.body.innerText : '').catch(() => '');
  let data = null; try { data = JSON.parse(text); } catch {}
  const status = data ? (data.errors ? 404 : 200) : (res ? res.status() : 0);
  return { ok: !!data && !data.errors, status: data ? status : (res && res.status() === 200 ? 403 : res ? res.status() : 0), json: async () => data };
}
const useNode = process.argv.includes('--node');
const fetcher = (url, h) => useNode ? get(url, h) : pageGet(url);

/* ---------------- MMR ---------------- */
const TRACKER = 'https://api.tracker.gg/api/v2/rocket-league/standard';
const headers = { origin: 'https://rocketleague.tracker.network', referer: 'https://rocketleague.tracker.network/' };

// Optional: tools/pro-accounts.json  { "zen": { "platform": "epic", "id": "ExactEpicName" } } overrides the name search
function loadAccounts() {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'tools', 'pro-accounts.json'), 'utf8')); } catch { return {}; }
}

async function lookup(name, account) {
  let platform = account && account.platform, id = account && account.id;
  if (id) { /* pinned in pro-accounts.json */ }
  else {
    // pros usually use the same name everywhere, so open the profile with the name as the username
    for (const p of ['epic', 'steam', 'psn', 'xbl']) {
      const res = await fetcher(TRACKER + '/profile/' + p + '/' + encodeURIComponent(name), headers);
      if (res.ok) { const json = await res.json(); return summarize(json, p); }
      if (res.status === 403 || res.status === 429 || res.status === 0) throw new Error('blocked (' + res.status + ')');
      await sleep(500);
    }
    return null;
  }
  const res = await fetcher(TRACKER + '/profile/' + platform + '/' + encodeURIComponent(id), headers);
  if (!res.ok) { if (res.status === 403 || res.status === 429 || res.status === 0) throw new Error('blocked (' + res.status + ')'); throw new Error('profile ' + res.status); }
  return summarize(await res.json(), platform);
}

function summarize(json, platform) {
  const lists = (json.data.segments || []).filter(s => s.type === 'playlist');
  const best = lists
    .map(s => ({ playlist: s.metadata && s.metadata.name, mmr: s.stats && s.stats.rating && s.stats.rating.value, rank: s.stats && s.stats.tier && s.stats.tier.metadata && s.stats.tier.metadata.name }))
    .filter(s => s.mmr && /ranked/i.test(s.playlist || ''))
    .sort((a, b) => b.mmr - a.mmr)[0];
  return best ? { mmr: best.mmr, rank: best.rank || '', playlist: best.playlist, handle: json.data.platformInfo && json.data.platformInfo.platformUserHandle, platform } : null;
}

async function mmr() {
  if (!useNode) await openBrowser();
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
        if (/blocked/.test(e.message)) { console.log('\ntracker.gg is refusing requests, stopping. Try again later, or tick the human-check in the Chrome window next time.'); break outer; }
      }
      await sleep(1500);
    }
  }
  await closeBrowser();
  fs.writeFileSync(outFile, JSON.stringify(result, null, 1));
  console.log('\nMMR found for ' + Object.keys(result).length + ' players (' + ok + ' new) -> assets/pro-mmr.json');
  if (failed.length) console.log('Not found:\n  ' + failed.join('\n  '));
  console.log('Matches are by name, so check wrong ones and pin them in tools/pro-accounts.json if needed.');
}

/* ---------------- countries ---------------- */
// rocketdraft's player pages carry a heading like "EU · Europe · FR"; the last part is the country code
async function countries() {
  const outFile = path.join(root, 'assets', 'pro-countries.json');
  let result = {};
  try { result = JSON.parse(fs.readFileSync(outFile, 'utf8')); } catch {}
  console.log('Reading ' + SITE + '/rlcs/2027 ...');
  const home = await (await get(SITE + '/rlcs/2027')).text();
  const teamLinks = [...home.matchAll(/<a[^>]+href="\/rlcs\/teams\/([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .map(m => ({ slug: m[1], text: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() }));
  let ok = 0, debugged = false; const miss = [];
  for (const team of teams) {
    const want = norm(team.name);
    const tl = teamLinks.find(l => norm(l.text) === want) || teamLinks.find(l => norm(l.slug) === want);
    let playerLinks = [];
    console.log('team  ' + team.name + (tl ? '' : ' (not found on rocketdraft, guessing player pages)'));
    if (tl) {
      const html = await (await get(SITE + '/rlcs/teams/' + tl.slug)).text();
      playerLinks = [...html.matchAll(/<a[^>]+href="\/rlcs\/players\/([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/g)]
        .map(m => ({ slug: m[1], text: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() }));
      await sleep(500);
    }
    for (const name of team.players.concat(team.coach ? [team.coach] : [], team.sub ? [team.sub] : [])) {
      if (result[name]) continue;
      const link = playerLinks.find(l => norm(l.text) === norm(name) || norm(l.slug) === norm(name));
      const slugs = [link && link.slug, name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')].filter(Boolean);
      let code = null;
      for (const slug of slugs) {
        try {
          const res = await get(SITE + '/rlcs/players/' + encodeURIComponent(slug));
          if (!res.ok) continue;
          const html = await res.text();
          // look at the visible text (tags removed) for "EU · Europe · FR"; fall back to flag icons or country fields in the page data
          const text = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&middot;|&#183;|&#xb7;|&bull;|\u2022|\|/g, '·').replace(/\s+/g, ' ');
          const m = html.match(/\\?"country\\?"\s*:\s*\\?"([A-Za-z]{2})\\?"/)   // page data: "country":"JP"
            || text.match(/\b(?:EU|NA|SAM|MENA|OCE|APAC|SSA)\s*·\s*([A-Z]{2})\b/)  // visible text: "APAC · JP"
            || html.match(/flags?\/(?:[0-9x]+\/)?([a-z]{2})\.(?:svg|png|webp)/i);
          if (m) m[1] = m[1].toUpperCase();
          else if (!debugged) { debugged = true; fs.writeFileSync(path.join(root, 'tools', 'debug-player.html'), html); console.log('  (saved this page to tools/debug-player.html to see what it looks like; send me the first 3000 characters of it)'); }
          if (m) { code = m[1]; break; }
        } catch {}
        await sleep(300);
      }
      if (code) { result[name] = code; ok++; console.log('country ' + name + ' (' + team.name + '): ' + code); } else { miss.push(name); console.log('no country found for ' + name + ' (tried ' + slugs.join(', ') + ')'); }
      await sleep(500);
    }
    fs.writeFileSync(outFile, JSON.stringify(result, null, 1));
  }
  console.log('\nCountries saved: ' + Object.keys(result).length + ' (' + ok + ' new) -> assets/pro-countries.json');
  if (miss.length) console.log('No country for:\n  ' + miss.join('\n  '));
}

if (mode === 'all' || mode === 'logos') await logos();
if (mode === 'all' || mode === 'mmr') await mmr();
if (mode === 'all' || mode === 'countries') await countries();
