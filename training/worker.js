// Worker: collects rollouts with the latest policy, keeps its own batch, and computes PPO gradients on request, so
// both the simulation and the learning use every core.
import { parentPort, workerData } from 'node:worker_threads';
import { AirEnv } from './airenv.js';
import { Agent, accumulateGradients, newStats, shuffle } from './ppo.js';
import { AIR_OBS_SIZE, AIR_HEADS } from '../rl/airobs.js';

const { hidden, mix, cfg } = workerData;
const agent = new Agent(hidden);
const env = new AirEnv({ mix });
const nHeads = AIR_HEADS.length;
let obs = env.reset();
const idx = new Array(nHeads);
let batch = null;
let order = [];
let polGrads = agent.policy.zeroGrads();
let valGrads = agent.value.zeroGrads();

function collect(msg) {
  agent.setWeights(msg.weights);
  const n = msg.steps;
  const b = {
    obs: new Float32Array(n * AIR_OBS_SIZE), acts: new Uint8Array(n * nHeads),
    logp: new Float32Array(n), val: new Float32Array(n), rew: new Float32Array(n), done: new Uint8Array(n),
    adv: new Float32Array(n), ret: new Float32Array(n)
  };
  const episodes = [];
  for (let t = 0; t < n; t++) {
    b.obs.set(obs, t * AIR_OBS_SIZE);
    b.val[t] = agent.valueOf(obs);
    b.logp[t] = agent.act(obs, idx);
    for (let h = 0; h < nHeads; h++) b.acts[t * nHeads + h] = idx[h];
    const r = env.step(idx);
    b.rew[t] = r.reward;
    b.done[t] = r.done ? 1 : 0;
    env.epReturn = (env.epReturn || 0) + r.reward;
    if (r.done) {
      const s = env.stats;
      episodes.push({ ret: env.epReturn, kind: s.scenario, touches: s.touches, streak: s.bestStreak, carry: s.carry, goal: s.goal, steps: env.steps, maxHeight: s.maxHeight });
      env.epReturn = 0;
      obs = env.reset();
    } else {
      obs = r.obs;
    }
  }
  // Generalised advantage estimation over this worker's segment (bootstrapped from the value of the last state).
  let last = 0;
  const lastVal = agent.valueOf(obs);
  let sum = 0, sumSq = 0;
  for (let t = n - 1; t >= 0; t--) {
    const nextVal = t === n - 1 ? lastVal : b.val[t + 1];
    const notDone = b.done[t] ? 0 : 1;
    const delta = b.rew[t] + cfg.gamma * nextVal * notDone - b.val[t];
    last = delta + cfg.gamma * cfg.lambda * notDone * last;
    b.adv[t] = last;
    b.ret[t] = last + b.val[t];
    sum += last; sumSq += last * last;
  }
  batch = b;
  order = Array.from({ length: n }, (_, i) => i);
  return { episodes, n, sum, sumSq };
}

parentPort.on('message', msg => {
  if (msg.type === 'collect') {
    parentPort.postMessage(collect(msg));
  } else if (msg.type === 'normalize') {
    for (let i = 0; i < batch.adv.length; i++) batch.adv[i] = (batch.adv[i] - msg.mean) / msg.sd;
    parentPort.postMessage({});
  } else if (msg.type === 'epoch') {
    shuffle(order);
    parentPort.postMessage({});
  } else if (msg.type === 'grad') {
    agent.setWeights(msg.weights);
    for (const g of polGrads) g.fill(0);
    for (const g of valGrads) g.fill(0);
    const stats = newStats();
    accumulateGradients(agent, batch, order, msg.start, Math.min(batch.logp.length, msg.end), cfg, polGrads, valGrads, stats);
    const flat = gs => { const out = new Float32Array(gs.reduce((s, g) => s + g.length, 0)); let at = 0; for (const g of gs) { out.set(g, at); at += g.length; } return out; };
    const pg = flat(polGrads), vg = flat(valGrads);
    parentPort.postMessage({ pg, vg, stats }, [pg.buffer, vg.buffer]);
  } else if (msg.type === 'mix') {
    env.mix = msg.mix;
  }
});
