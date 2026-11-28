// Observation and action layout for the learned air-dribble policy. Shared by the trainer (training/) and the game
// (rl/airnet.js) so the two can never disagree about what the network sees.
//
// Everything is expressed in the car's own frame and mirrored so the car always attacks toward +y (for the orange
// team the field is rotated 180 degrees about the vertical axis, which is a symmetry of the arena).

export const AIR_OBS_SIZE = 34;
// Action heads, in order: throttle, steer+yaw, pitch, roll (each -1/0/1), jump, boost (each 0/1).
export const AIR_HEADS = [3, 3, 3, 3, 2, 2];
export const AIR_ACTION_COUNT = AIR_HEADS.length;

const GOAL = [0, 5120, 321];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** attackSign: +1 when the car attacks toward +y (blue), -1 when it attacks toward -y (orange). */
export function buildAirObs(car, ball, attackSign, prev, out = new Float32Array(AIR_OBS_SIZE)) {
  const m = attackSign;
  const mir = v => [v[0] * m, v[1] * m, v[2]];
  const cp = mir(car.pos), cv = mir(car.vel), cf = mir(car.fwd), cu = mir(car.up), ca = mir(car.angvel);
  const bp = mir(ball.pos), bv = mir(ball.vel);
  const right = cross(cu, cf);
  const loc = w => [dot(w, cf), dot(w, right), dot(w, cu)];

  let i = 0;
  const put = (v, s) => { out[i++] = clamp(v / s, -5, 5); };
  const put3 = (w, s) => { put(w[0], s); put(w[1], s); put(w[2], s); };

  put3(loc([bp[0] - cp[0], bp[1] - cp[1], bp[2] - cp[2]]), 2000);
  put3(loc([bv[0] - cv[0], bv[1] - cv[1], bv[2] - cv[2]]), 2000);
  put3(loc(cv), 2300);
  put3(loc(ca), 5.5);
  put(cp[2], 2000);
  put(bp[2], 2000);
  put(cf[2], 1);
  put(cu[2], 1);
  const g = [GOAL[0] - bp[0], GOAL[1] - bp[1], GOAL[2] - bp[2]];
  const gl = Math.hypot(g[0], g[1], g[2]) || 1;
  put3(loc([g[0] / gl, g[1] / gl, g[2] / gl]), 1);
  put(gl, 10000);
  put(bp[0], 4096);
  put(bp[1], 5120);
  put(cp[0], 4096);
  put(cp[1], 5120);
  put(car.boost, 100);
  put(car.onGround ? 1 : 0, 1);
  put(car.canDodge ? 1 : 0, 1);
  put(car.hasJumped ? 1 : 0, 1);
  for (let k = 0; k < 6; k++) put(prev ? prev[k] : 0, 1);
  return out;
}

/** Turn head choices (indices) into controls for the engine, plus the numeric action used as the next 'prev'. */
export function airActionToControls(idx, prevOut) {
  const a = [idx[0] - 1, idx[1] - 1, idx[2] - 1, idx[3] - 1, idx[4], idx[5]];
  if (prevOut) for (let k = 0; k < 6; k++) prevOut[k] = a[k];
  return {
    throttle: a[0], steer: a[1], yaw: a[1], pitch: a[2], roll: a[3], jump: a[4] === 1, boost: a[5] === 1, handbrake: false
  };
}
