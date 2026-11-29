// Trains the air-dribble policy with PPO on the game's own physics.
//   node training/train.mjs                      (uses all but one CPU core, runs until stopped with Ctrl+C)
//   node training/train.mjs --minutes 60 --workers 8 --hidden 128
//   node training/train.mjs --resume             (continue from training/out/state.json)
//   node training/train.mjs --listen 7777        (also use other computers running training/helper.mjs)
// Checkpoints: training/out/airdribble.json is the policy the game loads (copy it to assets/airdribble.json).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { Agent, Adam, exportPolicy } from './ppo.js';
import { DEFAULT_MIX } from './airenv.js';
import { listenForHelpers } from './net.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : fallback; };
const has = name => args.includes('--' + name);

const workers = Number(arg('workers', Math.max(1, os.cpus().length - 1)));
const hidden = Number(arg('hidden', 64));
const stepsPerWorker = Number(arg('steps', 4096));
const minutes = Number(arg('minutes', 0));
const lr = Number(arg('lr', 3e-4));
const outDir = path.resolve(arg('out', path.join(here, 'out')));
fs.mkdirSync(outDir, { recursive: true });

const cfg = { epochs: 3, minibatch: 2048, clip: 0.2, entropy: Number(arg('entropy', 0.01)), valueCoef: 0.5, gamma: 0.99, lambda: 0.95 };
let mix = { ...DEFAULT_MIX };
if (arg('mix')) mix = JSON.parse(arg('mix'));

const agent = new Agent(hidden);
let totalSteps = 0, iteration = 0;
const statePath = path.join(outDir, 'state.json');
if (has('resume') && fs.existsSync(statePath)) {
  const s = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  agent.setWeights({ policy: Float32Array.from(s.policy), value: Float32Array.from(s.value) });
  totalSteps = s.totalSteps; iteration = s.iteration;
  console.log(`resumed at ${totalSteps} steps`);
}
const optPolicy = new Adam(agent.policy.params(), lr);
const optValue = new Adam(agent.value.params(), lr);

const pool = Array.from({ length: workers }, () => new Worker(new URL('./worker.js', import.meta.url), { workerData: { hidden, mix, cfg } }));
let closing = false;
if (has('listen')) {
  await listenForHelpers({
    port: Number(arg('listen', 7777)), key: arg('key', ''), expect: Number(arg('remote', 0)), pool,
    init: { hidden, mix, cfg },
    onLost: w => { if (closing) return; console.log(`\nhelper ${w.name} disconnected. Saving; restart with --resume`); save('after helper loss'); process.exit(1); }
  });
  console.log(`${pool.length} workers in total (${pool.length - workers} remote)`);
}
const ask = (w, msg) => new Promise(resolve => { w.once('message', resolve); w.postMessage(msg); });
const askAll = msg => Promise.all(pool.map(w => ask(w, msg)));

// Splits a flat gradient vector back into the parameter layout.
const unflatten = (flat, target) => { let at = 0; for (const g of target) { g.set(flat.subarray(at, at + g.length)); at += g.length; } };
const polGrads = agent.policy.zeroGrads(), valGrads = agent.value.zeroGrads();
const tmpP = agent.policy.zeroGrads(), tmpV = agent.value.zeroGrads();

// Each worker computes the gradient for its own slice of every minibatch; the results are summed and applied here.
async function learn(n) {
  const perWorker = n / pool.length;
  const mb = Math.max(64, Math.floor(cfg.minibatch / pool.length));
  const stats = { policyLoss: 0, valueLoss: 0, entropy: 0, clipFrac: 0, kl: 0, n: 0 };
  for (let epoch = 0; epoch < cfg.epochs; epoch++) {
    await askAll({ type: 'epoch' });
    for (let start = 0; start < perWorker; start += mb) {
      const results = await askAll({ type: 'grad', weights: agent.weights(), start, end: start + mb });
      let count = 0;
      for (const g of polGrads) g.fill(0);
      for (const g of valGrads) g.fill(0);
      for (const r of results) {
        unflatten(r.pg, tmpP); unflatten(r.vg, tmpV);
        polGrads.forEach((g, k) => { for (let i = 0; i < g.length; i++) g[i] += tmpP[k][i]; });
        valGrads.forEach((g, k) => { for (let i = 0; i < g.length; i++) g[i] += tmpV[k][i]; });
        count += r.stats.n;
        for (const key of Object.keys(stats)) stats[key] += r.stats[key];
      }
      optPolicy.step(agent.policy.params(), polGrads, 1 / count);
      optValue.step(agent.value.params(), valGrads, cfg.valueCoef / count, 1.0);
    }
  }
  const c = stats.n || 1;
  return { policyLoss: stats.policyLoss / c, valueLoss: stats.valueLoss / c, entropy: stats.entropy / c, clipFrac: stats.clipFrac / c, kl: stats.kl / c };
}

function save(tag = '') {
  fs.writeFileSync(path.join(outDir, 'airdribble.json'), JSON.stringify(exportPolicy(agent, totalSteps)));
  fs.writeFileSync(statePath, JSON.stringify({ policy: Array.from(agent.policy.flat()), value: Array.from(agent.value.flat()), totalSteps, iteration }));
  if (tag) console.log(`  saved ${tag}`);
}

let stop = false;
process.on('SIGINT', () => { stop = true; console.log('\nstopping after this iteration...'); });
const startedAt = Date.now();
console.log(`training with ${pool.length} workers, hidden ${hidden}, ${stepsPerWorker} steps per worker per iteration, mix ${JSON.stringify(mix)}`);

while (!stop) {
  const t0 = Date.now();
  const segs = await askAll({ type: 'collect', weights: agent.weights(), steps: stepsPerWorker });
  const tCollect = Date.now() - t0;
  const n = segs.reduce((s, g) => s + g.n, 0);
  const eps = segs.flatMap(g => g.episodes);
  const sum = segs.reduce((s, g) => s + g.sum, 0), sumSq = segs.reduce((s, g) => s + g.sumSq, 0);
  const mean = sum / n, sd = Math.sqrt(Math.max(1e-12, sumSq / n - mean * mean)) + 1e-8;
  await askAll({ type: 'normalize', mean, sd });
  const st = await learn(n);
  totalSteps += n;
  iteration++;

  const avg = f => (eps.length ? eps.reduce((s, e) => s + f(e), 0) / eps.length : 0);
  const byKind = k => { const e = eps.filter(x => x.kind === k); return e.length ? (e.reduce((s, x) => s + x.touches, 0) / e.length).toFixed(1) : '-'; };
  console.log(
    `it ${iteration}  steps ${(totalSteps / 1e6).toFixed(2)}M  return ${avg(e => e.ret).toFixed(2)}  air touches/ep ${avg(e => e.touches).toFixed(2)}` +
    `  streak>=3 ${(100 * avg(e => (e.streak >= 3 ? 1 : 0))).toFixed(0)}%  carry ${avg(e => e.carry / 15).toFixed(2)}s  goals ${(100 * avg(e => (e.goal ? 1 : 0))).toFixed(1)}%` +
    `  [fly ${byKind('fly')} loft ${byKind('loft')} bounce ${byKind('bounce')} roll ${byKind('roll')} wall ${byKind('wall')}]` +
    `  ent ${st.entropy.toFixed(2)} kl ${st.kl.toFixed(3)}  ${Math.round(n / ((Date.now() - t0) / 1000))} steps/s (collect ${(tCollect / 1000).toFixed(1)}s, learn ${((Date.now() - t0 - tCollect) / 1000).toFixed(1)}s)`
  );
  if (iteration % 5 === 0) save();
  if (minutes && (Date.now() - startedAt) / 60000 >= minutes) stop = true;
}
save('final');
closing = true;
for (const w of pool) w.terminate();
console.log(`done: ${totalSteps} steps. Policy: ${path.join(outDir, 'airdribble.json')}`);
