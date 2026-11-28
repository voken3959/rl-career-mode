// A small dependency-free PPO: tanh MLPs with manual backpropagation and Adam, multi-head categorical policy.

import { AIR_OBS_SIZE, AIR_HEADS } from '../rl/airobs.js';

const LOGITS = AIR_HEADS.reduce((s, n) => s + n, 0);

function randn() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export class MLP {
  /** sizes e.g. [34, 64, 64, 16]; the last layer is linear, the others tanh. */
  constructor(sizes, outScale = 1) {
    this.sizes = sizes;
    this.w = [];
    this.b = [];
    for (let l = 0; l < sizes.length - 1; l++) {
      const nIn = sizes[l], nOut = sizes[l + 1];
      const scale = (l === sizes.length - 2 ? 0.01 * outScale : 1) * Math.sqrt(1 / nIn);
      this.w.push(Float32Array.from({ length: nIn * nOut }, () => randn() * scale));
      this.b.push(new Float32Array(nOut));
    }
    this.layers = sizes.length - 1;
  }

  params() { return [...this.w, ...this.b]; }

  flat() {
    const parts = this.params();
    const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }

  load(flat) {
    let at = 0;
    for (const p of this.params()) { p.set(flat.subarray(at, at + p.length)); at += p.length; }
  }

  /** Forward pass; acts (one array per layer incl. the input) is kept for backward. */
  forward(x, acts) {
    acts[0] = x;
    for (let l = 0; l < this.layers; l++) {
      const nIn = this.sizes[l], nOut = this.sizes[l + 1];
      const w = this.w[l], b = this.b[l];
      const y = acts[l + 1] || (acts[l + 1] = new Float32Array(nOut));
      const last = l === this.layers - 1;
      for (let o = 0; o < nOut; o++) {
        let s = b[o];
        const row = o * nIn;
        for (let k = 0; k < nIn; k++) s += w[row + k] * acts[l][k];
        y[o] = last ? s : Math.tanh(s);
      }
    }
    return acts[this.layers];
  }

  /** Accumulates gradients into grads (same layout as params()) given dLoss/dOutput. */
  backward(dOut, acts, grads) {
    let d = dOut;
    for (let l = this.layers - 1; l >= 0; l--) {
      const nIn = this.sizes[l], nOut = this.sizes[l + 1];
      const w = this.w[l];
      const gw = grads[l], gb = grads[this.layers + l];
      const dIn = l > 0 ? new Float32Array(nIn) : null;
      for (let o = 0; o < nOut; o++) {
        const g = d[o];
        if (g === 0) continue;
        gb[o] += g;
        const row = o * nIn;
        for (let k = 0; k < nIn; k++) {
          gw[row + k] += g * acts[l][k];
          if (dIn) dIn[k] += g * w[row + k];
        }
      }
      if (dIn) {
        const a = acts[l];
        for (let k = 0; k < nIn; k++) dIn[k] *= 1 - a[k] * a[k];
        d = dIn;
      }
    }
  }

  zeroGrads() { return this.params().map(p => new Float32Array(p.length)); }
}

export class Adam {
  constructor(params, lr) {
    this.lr = lr;
    this.t = 0;
    this.m = params.map(p => new Float32Array(p.length));
    this.v = params.map(p => new Float32Array(p.length));
  }

  step(params, grads, scale = 1, maxNorm = 0.5) {
    let norm = 0;
    for (const g of grads) for (let i = 0; i < g.length; i++) norm += g[i] * g[i] * scale * scale;
    norm = Math.sqrt(norm);
    const clip = norm > maxNorm ? maxNorm / norm : 1;
    this.t++;
    const b1 = 0.9, b2 = 0.999, eps = 1e-8;
    const c1 = 1 - Math.pow(b1, this.t), c2 = 1 - Math.pow(b2, this.t);
    for (let p = 0; p < params.length; p++) {
      const w = params[p], g = grads[p], m = this.m[p], v = this.v[p];
      for (let i = 0; i < w.length; i++) {
        const gi = g[i] * scale * clip;
        m[i] = b1 * m[i] + (1 - b1) * gi;
        v[i] = b2 * v[i] + (1 - b2) * gi * gi;
        w[i] -= this.lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + eps);
      }
    }
  }
}

export class Agent {
  constructor(hidden = 64) {
    this.hidden = hidden;
    this.policy = new MLP([AIR_OBS_SIZE, hidden, hidden, LOGITS]);
    this.value = new MLP([AIR_OBS_SIZE, hidden, hidden, 1]);
    this.polActs = [];
    this.valActs = [];
  }

  weights() { return { policy: this.policy.flat(), value: this.value.flat() }; }
  setWeights(w) { this.policy.load(w.policy); this.value.load(w.value); }

  /** Sample an action; fills idx (one index per head) and returns the total log probability. */
  act(obs, idx) {
    const logits = this.policy.forward(obs, this.polActs);
    let at = 0, logp = 0;
    for (let h = 0; h < AIR_HEADS.length; h++) {
      const n = AIR_HEADS[h];
      let max = -Infinity;
      for (let k = 0; k < n; k++) max = Math.max(max, logits[at + k]);
      let total = 0;
      for (let k = 0; k < n; k++) total += Math.exp(logits[at + k] - max);
      let r = Math.random() * total, pick = n - 1;
      for (let k = 0; k < n; k++) { r -= Math.exp(logits[at + k] - max); if (r <= 0) { pick = k; break; } }
      idx[h] = pick;
      logp += logits[at + pick] - max - Math.log(total);
      at += n;
    }
    return logp;
  }

  valueOf(obs) { return this.value.forward(obs, this.valActs)[0]; }
}

/**
 * Adds the PPO gradients of samples order[start..end) of batch to polGrads / valGrads and sums statistics into stats.
 * batch: { obs, acts, logp, adv, ret } typed arrays.
 */
export function accumulateGradients(agent, batch, order, start, end, cfg, polGrads, valGrads, stats) {
  const nHeads = AIR_HEADS.length;
  const dLogits = new Float32Array(LOGITS);
  const dVal = new Float32Array(1);
  const probs = new Float32Array(LOGITS);
  for (let s = start; s < end; s++) {
    const i = order[s];
    const x = batch.obs.subarray(i * AIR_OBS_SIZE, (i + 1) * AIR_OBS_SIZE);
    const logits = agent.policy.forward(x, agent.polActs);
    let at = 0, newLogp = 0, entropy = 0;
    for (let h = 0; h < nHeads; h++) {
      const n = AIR_HEADS[h];
      let max = -Infinity;
      for (let k = 0; k < n; k++) max = Math.max(max, logits[at + k]);
      let total = 0;
      for (let k = 0; k < n; k++) { probs[at + k] = Math.exp(logits[at + k] - max); total += probs[at + k]; }
      for (let k = 0; k < n; k++) probs[at + k] /= total;
      newLogp += Math.log(probs[at + batch.acts[i * nHeads + h]] + 1e-12);
      for (let k = 0; k < n; k++) entropy -= probs[at + k] * Math.log(probs[at + k] + 1e-12);
      at += n;
    }
    const ratio = Math.exp(newLogp - batch.logp[i]);
    const adv = batch.adv[i];
    const clipped = adv >= 0 ? ratio > 1 + cfg.clip : ratio < 1 - cfg.clip;
    // d(-surrogate)/d(newLogp) is zero when clipped.
    const gLogp = clipped ? 0 : -adv * ratio;
    at = 0;
    for (let h = 0; h < nHeads; h++) {
      const n = AIR_HEADS[h];
      const a = batch.acts[i * nHeads + h];
      let hEntropy = 0;
      for (let k = 0; k < n; k++) hEntropy -= probs[at + k] * Math.log(probs[at + k] + 1e-12);
      for (let k = 0; k < n; k++) {
        const p = probs[at + k];
        // gradient through log-softmax plus the entropy bonus
        dLogits[at + k] = gLogp * ((k === a ? 1 : 0) - p) + cfg.entropy * p * (Math.log(p + 1e-12) + hEntropy);
      }
      at += n;
    }
    agent.policy.backward(dLogits, agent.polActs, polGrads);

    const err = agent.value.forward(x, agent.valActs)[0] - batch.ret[i];
    dVal[0] = err;
    agent.value.backward(dVal, agent.valActs, valGrads);

    stats.policyLoss += -Math.min(ratio * adv, Math.max(1 - cfg.clip, Math.min(1 + cfg.clip, ratio)) * adv);
    stats.valueLoss += 0.5 * err * err;
    stats.entropy += entropy;
    stats.clipFrac += clipped ? 1 : 0;
    stats.kl += batch.logp[i] - newLogp;
    stats.n++;
  }
}

export const newStats = () => ({ policyLoss: 0, valueLoss: 0, entropy: 0, clipFrac: 0, kl: 0, n: 0 });

export function shuffle(order) {
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
}

export function exportPolicy(agent, trainedSteps) {
  const round = a => Array.from(a, v => Math.round(v * 1e5) / 1e5);
  const m = agent.policy;
  return {
    version: 1,
    obsSize: AIR_OBS_SIZE,
    heads: AIR_HEADS,
    hidden: agent.hidden,
    trainedSteps,
    layers: m.w.map((w, l) => ({ in: m.sizes[l], out: m.sizes[l + 1], w: round(w), b: round(m.b[l]) }))
  };
}
