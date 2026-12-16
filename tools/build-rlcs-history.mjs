#!/usr/bin/env node
// Build the pre-BLAST RLCS event list from Wikipedia.
//
//   node tools/build-rlcs-history.mjs
//
// Wikipedia is the only public source this machine can read for the old era:
// Liquipedia answers HTTP 429 from this IP. The article's winners table gives
// the world finals for Seasons 1-8 (2016-2019). The Season 9 World Championship
// (April 2020) was cancelled because of the COVID-19 pandemic, and RLCS X ended
// with regional championships (15-20 June 2021) instead of a world final. Those
// eight regional titles are listed below with their public sources (checked
// 16 Dec 2026); everything else comes from the Wikipedia table.
//
// The script never guesses: a missing date or prize stays null. Prize pools
// are written only when the amount appears in the source text.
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
    source: PAGE_URL,
    type: 'worlds',
    typeLabel: 'Worlds'
  };
}

/* The two seasons with no world final. Sources, checked 16 Dec 2026:
   - Season 9: the World Championship (Dallas, 24-26 April 2020) was cancelled
     and the four Regional Championships became the season's titles.
   - RLCS X: no in-person World Championship; the RLCS X Championships ran
     15-20 June 2021 with one champion per region. */
const RL_S9 = 'https://www.rocketleague.com/news/congratulations-to-the-season-9-regional-champions-';
const RL_X = 'https://www.rocketleague.com/news/congratulations-to-the-rlcs-x-champions-';
const REGIONAL_CHAMPS = [
  { id: 'rlcs-season-9-regional-eu', name: 'RLCS Season 9 Regional Championship — Europe', season: 'Season 9', start: '2020-03-29', end: '2020-03-29', region: 'EU', champion: 'Dignitas', runnerUp: 'Renault Vitality', source: RL_S9 },
  { id: 'rlcs-season-9-regional-na', name: 'RLCS Season 9 Regional Championship — North America', season: 'Season 9', start: '2020-03-29', end: '2020-03-29', region: 'NA', champion: 'G2 Esports', runnerUp: 'Spacestation Gaming', source: RL_S9 },
  { id: 'rlcs-season-9-regional-oce', name: 'RLCS Season 9 Regional Championship — Oceania', season: 'Season 9', start: '2020-04-19', end: '2020-04-19', region: 'OCE', champion: 'Ground Zero Gaming', runnerUp: 'FURY', source: 'https://www.esportsearnings.com/tournaments/41147-rlcs-season-9-oce' },
  { id: 'rlcs-season-9-regional-sam', name: 'RLCS Season 9 Regional Championship — South America', season: 'Season 9', start: '2020-03-22', end: '2020-03-22', region: 'SAM', champion: 'Ellevens Esports', runnerUp: 'Avidity Esports', source: 'https://www.esportsearnings.com/tournaments/41106-rlcs-season-9-sa' },
  { id: 'rlcs-x-championship-eu', name: 'RLCS X Championship — Europe', season: 'RLCS X', start: '2021-06-15', end: '2021-06-20', region: 'EU', champion: 'Team Vitality', runnerUp: 'Team BDS', source: RL_X },
  { id: 'rlcs-x-championship-na', name: 'RLCS X Championship — North America', season: 'RLCS X', start: '2021-06-15', end: '2021-06-20', region: 'NA', champion: 'NRG Esports', runnerUp: 'Spacestation Gaming', source: RL_X },
  { id: 'rlcs-x-championship-oce', name: 'RLCS X Championship — Oceania', season: 'RLCS X', start: '2021-06-15', end: '2021-06-20', region: 'OCE', champion: 'Ground Zero Gaming', runnerUp: 'Cringe Society', source: RL_X },
  { id: 'rlcs-x-championship-sam', name: 'RLCS X Championship — South America', season: 'RLCS X', start: '2021-06-15', end: '2021-06-20', region: 'SAM', champion: 'True Neutral', runnerUp: 'FURIA', source: RL_X }
];

function regionalEvent(d) {
  const e = {
    id: d.id,
    name: d.name,
    season: d.season,
    start: d.start,
    end: d.end,
    region: d.region,
    location: 'Online',
    prize: null,
    teams: null,
    status: 'completed',
    champion: d.champion,
    runnerUp: d.runnerUp,
    placements: [{ place: '1', team: d.champion }, { place: '2', team: d.runnerUp }],
    source: d.source,
    type: 'regional',
    typeLabel: 'Regional'
  };
  if (!e.id || !e.champion || !e.runnerUp || !e.start) throw new Error('Incomplete regional event: ' + e.id);
  return e;
}

const wikitext = await fetchWikitext();
const table = winnersTable(wikitext);
const rows = parseRows(table);
const events = rows.map(r => parseEvent(r, wikitext)).filter(Boolean)
  .concat(REGIONAL_CHAMPS.map(regionalEvent))
  .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));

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
  coverage: '2016-08 to 2021-06 (RLCS world finals Seasons 1-8; Season 9 and RLCS X regional championships)',
  coverageNote: 'Seasons 1-8 (2016-2019) are the RLCS world finals from Wikipedia. The Season 9 World Championship (Dallas, April 2020) was cancelled because of the COVID-19 pandemic, so the four Regional Championships became the season\'s titles. RLCS X had no in-person World Championship; it ended with the RLCS X Championships (15-20 June 2021), one champion per region. Those eight regional titles come from Rocket League Esports and Esports Earnings and are listed here. Events from October 2021 onward come from the BLAST.tv dataset.',
  sources: [
    { label: 'Wikipedia: Rocket League Championship Series', url: PAGE_URL },
    { label: 'Rocket League Esports: Season 9 Regional Champions', url: RL_S9 },
    { label: 'Rocket League Esports: RLCS X Champions', url: RL_X },
    { label: 'Esports Earnings: RLCS Season 9 OCE', url: 'https://www.esportsearnings.com/tournaments/41147-rlcs-season-9-oce' },
    { label: 'Esports Earnings: RLCS Season 9 SA', url: 'https://www.esportsearnings.com/tournaments/41106-rlcs-season-9-sa' }
  ],
  gaps: [
    { season: 'Season 9', dates: '2020-02 to 2020-04', reason: 'The World Championship (Dallas, 24-26 April 2020) was cancelled because of the COVID-19 pandemic. The four Regional Championships are listed as the season\'s titles.' },
    { season: 'RLCS X', dates: '2020-08 to 2021-06', reason: 'No world final was played. The season ended with the regional RLCS X Championships (15-20 June 2021), listed here.' }
  ],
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
