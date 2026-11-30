// Observation and action layout of the full-match self-play bot (training/fast/train_match.py). This is the JS twin of
// build_match_obs in training/fast/src/matchenv.rs: same numbers, same order, same scales. Orange sees the field rotated
// 180 degrees about the vertical axis, so one network plays both sides.
import { PAD_POSITIONS } from './constants.js';

export const MATCH_OBS_SIZE = 95;
// throttle, steer+yaw, pitch, roll (each -1/0/1), jump, boost, handbrake (each 0/1)
export const MATCH_HEADS = [3, 3, 3, 3, 2, 2, 2];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = v => (v < -5 ? -5 : v > 5 ? 5 : v);

// padMirror[i] = the pad at the negated (x, y) of pad i (what the orange car sees as pad i).
export const PAD_MIRROR = PAD_POSITIONS.map((p, i) => {
  const j = PAD_POSITIONS.findIndex(q => Math.abs(q[0] + p[0]) < 1 && Math.abs(q[1] + p[1]) < 1 && Math.abs(q[2] - p[2]) < 1);
  return j < 0 ? i : j;
});

/** engine: RLEngine, me: car index of a 1v1 (opponent = the first car of the other team), prev: the 7 previous action values. */
export function buildMatchObs(engine, me, prev, out = new Float32Array(MATCH_OBS_SIZE)) {
  const car = engine.cars[me];
  const op = engine.cars.find(c => c.team !== car.team);
  const ball = engine.ball;
  const m = car.team === 0 ? 1 : -1;
  const mir = v => [v[0] * m, v[1] * m, v[2]];
  const cp = mir(car.pos), cv = mir(car.vel), ca = mir(car.angvel), cf = mir(car.fwd), cu = mir(car.up);
  const bp = mir(ball.pos), bv = mir(ball.vel), ba = mir(ball.angvel);
  const opp = mir(op.pos), opv = mir(op.vel);
  const right = cross(cu, cf);
  const loc = w => [dot(w, cf), dot(w, right), dot(w, cu)];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  let i = 0;
  const put = (v, s) => { out[i++] = clamp(v / s); };
  const pos3 = p => { put(p[0], 4096); put(p[1], 5120); put(p[2], 2044); };
  const vec3 = (p, s) => { put(p[0], s); put(p[1], s); put(p[2], s); };
  const loc3 = (w, s) => { const l = loc(w); put(l[0], s); put(l[1], s); put(l[2], s); };
  pos3(cp); vec3(cv, 2300); vec3(ca, 5.5); vec3(cf, 1); vec3(cu, 1);
  pos3(bp); vec3(bv, 6000); vec3(ba, 6);
  loc3(sub(bp, cp), 3000); loc3(sub(bv, cv), 3000);
  pos3(opp); vec3(opv, 2300); loc3(sub(opp, cp), 3000);
  put(op.boost, 100); put(op.onGround ? 1 : 0, 1);
  for (const gy of [5120, -5120]) {
    const g = sub([0, gy, 321], bp);
    let gl = Math.hypot(g[0], g[1], g[2]);
    if (gl === 0) gl = 1;
    loc3([g[0] / gl, g[1] / gl, g[2] / gl], 1);
    put(gl, 10000);
  }
  put(car.boost, 100); put(car.onGround ? 1 : 0, 1); put(car.canDodge ? 1 : 0, 1);
  put(car.hasJumped ? 1 : 0, 1); put(car.hasDoubleJumped ? 1 : 0, 1);
  for (let k = 0; k < 34; k++) put(engine.pads[m > 0 ? k : PAD_MIRROR[k]].active ? 1 : 0, 1);
  for (let k = 0; k < 7; k++) put(prev[k], 1);
  return out;
}
