#!/usr/bin/env node
// A champion comes from the last named final. BLAST sends the current
// series score, so a best-of-seven at 2-1 is not a winner yet. Clear a
// champion that the final has not earned.
//
//   node tools/check-champions.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outJson = path.join(root, 'assets', 'tournaments.json');
const outJs = path.join(root, 'assets', 'tournaments.js');

const data = JSON.parse(fs.readFileSync(outJson, 'utf8'));
let cleared = 0;

for (const event of data.events || []) {
  if (!event.champion) continue;
  // The builder sorts matches by stage and match index, so the last named
  // final is the match it used.
  const finals = (event.matches || []).filter(m => /grand finals?|\bGF\b/i.test(m.name || ''));
  const final = finals[finals.length - 1];
  if (!final) continue;
  const bo = Number((String(final.type || '').match(/BO\s*(\d+)/i) || [])[1]);
  if (!bo) continue;
  const best = Math.max(Number(final.sa) || 0, Number(final.sb) || 0);
  if (best * 2 <= bo) {
    console.log('still running: ' + event.id + ' ' + event.champion + ' ' + final.sa + '-' + final.sb + ' ' + final.type);
    event.champion = null;
    event.runnerUp = null;
    cleared++;
  }
}

if (cleared) {
  const json = JSON.stringify(data);
  fs.writeFileSync(outJson, json);
  fs.writeFileSync(outJs, 'window.RL_TOURNAMENTS = ' + json + ';\n');
}
console.log('champions cleared: ' + cleared);
