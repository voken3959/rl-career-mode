// Inference for the learned air-dribble policy: a small tanh MLP with one categorical head per control. The weights
// come from training/train.mjs (assets/airdribble.json). No dependencies, runs in the browser and in Node.

import { AIR_OBS_SIZE, AIR_HEADS, AIR_ACTION_COUNT } from './airobs.js';

export class AirNet {
  constructor(data) {
    if (data.obsSize !== AIR_OBS_SIZE || data.heads.join() !== AIR_HEADS.join()) {
      throw new Error('airdribble weights do not match this build (observation or action layout changed)');
    }
    this.layers = data.layers.map(l => ({ nIn: l.in, nOut: l.out, w: Float32Array.from(l.w), b: Float32Array.from(l.b) }));
    this.buf = this.layers.map(l => new Float32Array(l.nOut));
    this.trained = data.trainedSteps || 0;
  }

  static async load(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`airdribble weights not found (${response.status})`);
    return new AirNet(await response.json());
  }

  /** Returns the chosen index for each head. temperature 0 = most likely action. */
  decide(obs, temperature = 0, out = new Array(AIR_ACTION_COUNT)) {
    let x = obs;
    for (let li = 0; li < this.layers.length; li++) {
      const { nIn, nOut, w, b } = this.layers[li];
      const y = this.buf[li];
      for (let o = 0; o < nOut; o++) {
        let s = b[o];
        const row = o * nIn;
        for (let k = 0; k < nIn; k++) s += w[row + k] * x[k];
        y[o] = li < this.layers.length - 1 ? Math.tanh(s) : s;
      }
      x = y;
    }
    let at = 0;
    for (let h = 0; h < AIR_HEADS.length; h++) {
      const n = AIR_HEADS[h];
      let best = 0;
      if (temperature <= 0) {
        for (let k = 1; k < n; k++) if (x[at + k] > x[at + best]) best = k;
      } else {
        let max = -Infinity;
        for (let k = 0; k < n; k++) max = Math.max(max, x[at + k]);
        let total = 0;
        const p = [];
        for (let k = 0; k < n; k++) { const e = Math.exp((x[at + k] - max) / temperature); p.push(e); total += e; }
        let r = Math.random() * total;
        for (let k = 0; k < n; k++) { r -= p[k]; if (r <= 0) { best = k; break; } best = k; }
      }
      out[h] = best;
      at += n;
    }
    return out;
  }
}
