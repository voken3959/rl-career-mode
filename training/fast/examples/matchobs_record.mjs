// Writes random 1v1 states plus the JS observations for both cars; examples/matchobs_check.rs recomputes them in Rust.
//   node training/fast/examples/matchobs_record.mjs out.txt
import fs from 'node:fs';
import { RLEngine } from '../../../rl/engine.js';
import { buildMatchObs } from '../../../rl/matchobs.js';

let seed = 777;
const rnd = (a, b) => { seed = (seed * 1664525 + 1013904223) >>> 0; return a + (b - a) * (seed / 4294967296); };
const lines = [];
for (let n = 0; n < 200; n++) {
  const e = new RLEngine(1);
  for (const c of e.cars) {
    const yaw = rnd(-3, 3), pitch = rnd(-0.7, 0.7);
    c.pos = [rnd(-3500, 3500), rnd(-4500, 4500), rnd(17, 1500)];
    c.vel = [rnd(-2000, 2000), rnd(-2000, 2000), rnd(-800, 800)];
    c.angvel = [rnd(-4, 4), rnd(-4, 4), rnd(-4, 4)];
    c.fwd = [-Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)];
    c.up = [Math.sin(yaw) * Math.sin(pitch), -Math.cos(yaw) * Math.sin(pitch), Math.cos(pitch)];
    c.boost = rnd(0, 100);
    c.onGround = rnd(0, 1) < 0.5; c.canDodge = rnd(0, 1) < 0.5; c.hasJumped = rnd(0, 1) < 0.5; c.hasDoubleJumped = rnd(0, 1) < 0.5;
  }
  e.ball.pos = [rnd(-3500, 3500), rnd(-4500, 4500), rnd(93, 1500)];
  e.ball.vel = [rnd(-3000, 3000), rnd(-3000, 3000), rnd(-1000, 1000)];
  e.ball.angvel = [rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)];
  e.pads.forEach(p => { p.active = rnd(0, 1) < 0.6; });
  const prev = [0, 1].map(() => Array.from({ length: 7 }, (_, k) => (k < 4 ? Math.floor(rnd(0, 3)) - 1 : Math.floor(rnd(0, 2)))));
  const row = [];
  for (const c of e.cars) row.push(...c.pos, ...c.vel, ...c.angvel, ...c.fwd, ...c.up, c.boost, +c.onGround, +c.canDodge, +c.hasJumped, +c.hasDoubleJumped);
  row.push(...e.ball.pos, ...e.ball.vel, ...e.ball.angvel, ...e.pads.map(p => +p.active), ...prev[0], ...prev[1]);
  for (let i = 0; i < 2; i++) row.push(...buildMatchObs(e, i, prev[i]));
  lines.push(row.join(' '));
}
fs.writeFileSync(process.argv[2], lines.join('\n'));
console.log('wrote', lines.length, 'states');
