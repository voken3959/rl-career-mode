#!/usr/bin/env node
// Build the pre-BLAST RLCS event list from Wikipedia.
//
//   node tools/build-rlcs-history.mjs
//
// Wikipedia is the only public source this machine can read for the old era:
// Liquipedia answers HTTP 429 from this IP. The article's winners table gives
// the world finals for Seasons 1-8 (2016-2019). Season 9 (2020) was cancelled
// and RLCS X (2020-21) ended with regional majors and no world final, so they
// have no event row.
//
// The script never fills a gap by hand: a missing date or prize stays null.
// Prize pools are written only when the amount appears in the article text.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = 'Rocket_League_Championship_Series';
const PAGE_URL = 'https://en.wikipedia.org/wiki/Rocket_League_Championship_Series';
const API = 'https://en.wikipedia.org/w/api.php?action=parse&page=' + PAGE + '&format=json&formatversion=2&prop=wikitext';
const UA = 'RoadToProDatabase/1.0 (RLCS history builder; contact: site admin)';
const TODAY = new Date().toISOString().slice(0, 10);

const MONTHS = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12
};

function iso(day, month, year) {
  const m = MONTHS[String(month || '').toLowerCase()];
  if (!m || !day || !year) return null;
  const d = new Date(Date.UTC(Number(year), m - 1, Number(day)));
  if (Number.isNaN(d.getTime()) || d.getUTCDate() !== Number(day)) return null;
  return d.toISOString().slice(0, 10);
}

function clean(value) {
  let s = String(value || '');
  s = s.replace(/<ref[^>]*\/>/gi, '');
  s = s.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  // {{center|4–2}} -> 4–2, {{fbaicon|USA}} -> '', {{USD}} -> $
  s = s.replace(/\{\{fbaicon\|[^}]*\}\}/gi, '');
  s = s.replace(/\{\{USD\}\}/gi, '$');
  s = s.replace(/\{\{(?:center|centre)\|([^}]*)\}\}/gi, '$1');
  s = s.replace(/\{\{interlanguage link\|([^|}]*)\|lt=([^|}]*)[^}]*\}\}/gi, '$2');
  // [[Target|Label]] -> Label, [[Target]] -> Target
  s = s.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2');
  s = s.replace(/\[\[([^\]]*)\]\]/g, '$1');
  s = s.replace(/<\/?s>/gi, '');
  s = s.replace(/'''?/g, '');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/&nbsp;|&#160;/gi, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

async function fetchWikitext() {
  let last;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(API, { headers: { 'user-agent': UA, accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const text = json && json.parse && json.parse.wikitext;
      if (!text) throw new Error('No wikitext in reply');
      return text;
    } catch (e) {
      last = e;
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw new Error('Wikipedia fetch failed: ' + (last && last.message));
}

function winnersTable(wikitext) {
  const start = wikitext.indexOf('{| class="wikitable plainrowheaders"');
  if (start < 0) throw new Error('Winners table not found');
  const end = wikitext.indexOf('\n|}', start);
  if (end < 0) throw new Error('Winners table has no end');
  return wikitext.slice(start, end);
}

// The table has one row per season. Cells that are not merged:
// dates, winner, finals score, runner-up, location, reference.
function parseRows(table) {
  const rows = [];
  for (const chunk of table.split(/\n\|-/)) {
    const seasonM = /!\s*(?:rowspan="\d+"\s*)?(?:scope="row"[^\n]*?)?\|\s*(\d{1,2}|X)\s*$/m.exec(chunk);
    if (!seasonM) continue;
    const season = seasonM[1];
    const cells = [];
    for (const line of chunk.split('\n')) {
      if (/^\|[-}]/.test(line) || /^!/.test(line)) continue; // row/header lines
      if (/^\|/.test(line)) cells.push(line.replace(/^\|/, ''));
      else if (cells.length && line.trim()) cells[cells.length - 1] += ' ' + line;
    }
    // Skip merged/cancelled rows (Season 9 and X carry a colspan cell).
    if (!cells.length || /cancelled|canceled/i.test(chunk)) continue;
    rows.push({ season, cells });
  }
  return rows;
}

function parseEvent(row, wikitext) {
  const season = Number(row.season);
  const dates = clean(row.cells[0] || '');
  const champion = clean(row.cells[1] || '');
  const runnerUp = clean(row.cells[3] || '');
  const location = clean(row.cells[4] || '').replace(/\s*\[\[.*$/, '').trim();
  if (!champion || !runnerUp) return null;

  // "Worlds: 6 — 7 August 2016" (day range), or a single day.
  let start = null, end = null;
  let m = /worlds?:\s*(\d{1,2})\s*[–—-]\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i.exec(dates);
  if (m) {
    start = iso(m[1], m[3], m[4]);
    end = iso(m[2], m[3], m[4]);
  } else {
    m = /worlds?:\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i.exec(dates);
    if (m) start = end = iso(m[1], m[2], m[3]);
  }
  if (!start) return null;

  const placements = [{ place: '1', team: champion }];
  if (runnerUp) placements.push({ place: '2', team: runnerUp });

  // Prize pools named in the article prose. Only used when the text still
  // contains the amount; a changed article drops the prize instead of guessing.
  const PRIZES = {
    1: { amount: '$55,000', proof: /55,000/ },
    2: { amount: '$125,000', proof: /125,000/ },
    3: { amount: '$300,000', proof: /300,000/ }
  };
  const prize = PRIZES[season] && PRIZES[season].proof.test(wikitext) ? PRIZES[season].amount : null;

  return {
    id: 'rlcs-season-' + season + '-finals',
    name: 'RLCS Season ' + season + ' Finals',
    season: 'Season ' + season,
    start,
    end,
    region: 'Global',
    location: location || '',
    prize,
    teams: null,
    status: 'completed',
    champion,
    runnerUp,
    placements,
    source: PAGE_URL
  };
}

const wikitext = await fetchWikitext();
const table = winnersTable(wikitext);
const rows = parseRows(table);
const events = rows.map(r => parseEvent(r, wikitext)).filter(Boolean)
  .sort((a, b) => a.start.localeCompare(b.start));

if (events.length < 6) {
  throw new Error('Only ' + events.length + ' pre-2021 events parsed; expected at least 6');
}
for (const e of events) {
  if (!e.champion || !e.runnerUp || !e.start) throw new Error('Incomplete event: ' + e.id);
}

let generated = TODAY;
try {
  const old = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'rlcs-history.json'), 'utf8'));
  if (JSON.stringify(old.events) === JSON.stringify(events)) generated = old.generated;
} catch (e) {}
const data = {
  generated,
  source: 'Wikipedia',
  sourceUrl: PAGE_URL,
  coverage: '2016-08 to 2019-12 (RLCS world finals, Seasons 1-8)',
  coverageNote: 'Wikipedia lists the world finals only. The Season 9 final (2020) was cancelled and RLCS X (2020-21) ended with regional majors and no world final, so those seasons have no event row here. Events from October 2021 onward come from the BLAST.tv dataset.',
  events
};

const outJson = path.join(root, 'assets', 'rlcs-history.json');
const outJs = path.join(root, 'assets', 'rlcs-history.js');
fs.writeFileSync(outJson, JSON.stringify(data, null, 2) + '\n');
fs.writeFileSync(outJs, 'window.RLCS_HISTORY = ' + JSON.stringify(data) + ';\n');

console.log(events.length + ' events written');
for (const e of events) {
  console.log([e.season, e.start + '..' + e.end, e.champion, 'def. ' + e.runnerUp, e.location || '?', e.prize || 'prize unknown'].join(' | '));
}
console.log('json ' + fs.statSync(outJson).size + ' bytes, js ' + fs.statSync(outJs).size + ' bytes');
