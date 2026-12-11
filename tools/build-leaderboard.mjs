/* Build assets/rlcs-leaderboard.js from the public BLAST RLCS leaderboard pages.
 *
 * Usage: node tools/build-leaderboard.mjs
 * Needs jsdom. If the repo has no node_modules, this falls back to the jsdom
 * copy used by the local test harness at /tmp/rtpjsdom.
 *
 * The pages are server-rendered. One table has rows shaped like:
 *   #1 Karmine Corp [bibbaba] [M0nkey M00n] [reyyn] 40 pts
 * and a "Major 1 EU Qualifying Cut" marker somewhere in the list.
 */

import fs from 'node:fs/promises';

let JSDOM;
try {
  ({ JSDOM } = await import('jsdom'));
} catch {
  ({ JSDOM } = await import('/tmp/rtpjsdom/node_modules/jsdom/lib/api.js'));
}

const YEAR = '2026';
const BASE = 'https://rocketleague.blast.tv/leaderboard/' + YEAR;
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

async function get(url) {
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
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (err) {
      last = err;
      await sleep(500 + i * 900);
    }
  }
  throw last;
}

function parse(html, stage, region) {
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

const data = {
  generated: new Date().toISOString().slice(0, 10),
  source: BASE,
  year: YEAR,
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
    const url = BASE + '/' + stage.id + '/' + region.id;
    try {
      const html = await get(url);
      const out = parse(html, stage, region);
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

const file = '/* Generated by tools/build-leaderboard.mjs from BLAST public leaderboard pages. Do not edit by hand. */\n' +
  'window.RLCS_LEADERBOARD = ' + JSON.stringify(data) + ';\n';
await fs.writeFile('assets/rlcs-leaderboard.js', file);
console.log('wrote assets/rlcs-leaderboard.js (' + file.length + ' bytes)');
if (data.missing.length) console.log('missing: ' + data.missing.join(', '));
