// Records episodes from the JS engine for the Rust parity check:
//   node training/fast/parity_record.mjs 60 40 > parity.txt      (episodes, steps per episode)
import { AirEnv } from '../airenv.js';
import { airActionToControls, buildAirObs } from '../../rl/airobs.js';

const episodes = Number(process.argv[2] || 60), steps = Number(process.argv[3] || 40);
const f = a => a.map(x => (Number.isFinite(x) ? x : 0).toString()).join(' ');
const b = x => (x ? 1 : 0);
const kinds = ['fly', 'loft', 'bounce', 'roll', 'wall'];
const out = [];
for (let k = 0; k < episodes; k++) {
  const kind = kinds[k % kinds.length];
  const env = new AirEnv({ mix: { [kind]: 1 } });
  env.reset();
  const e = env.engine, c = env.car, opp = e.cars[1];
  out.push(`E ${kind} ${steps}`);
  out.push('I ' + f([...c.pos, ...c.vel, ...c.angvel, ...c.fwd, ...c.up, c.boost, b(c.onGround), b(c.hasJumped), b(c.hasDoubleJumped), b(c.hasFlipped), b(c.isJumping), b(c.isFlipping), b(c.canDodge), c.timeSinceJump, ...e.ball.pos, ...e.ball.vel, ...e.ball.angvel, ...opp.pos]));
  let action = [1, 1, 1, 1, 0, 1];
  const prev = new Float32Array(6), obs = new Float32Array(34);
  for (let s = 0; s < steps; s++) {
    // Hold each action for a few steps, like a real policy does; mostly boost, with pitch, roll and jumps mixed in.
    if (s % 3 === 0) action = [Math.random() < 0.8 ? 2 : Math.floor(Math.random() * 3), Math.floor(Math.random() * 3), Math.floor(Math.random() * 3), Math.floor(Math.random() * 3), Math.random() < 0.15 ? 1 : 0, Math.random() < 0.75 ? 1 : 0];
    const ctl = airActionToControls(action, prev);
    let touches = 0, goal = 0;
    for (let t = 0; t < 8; t++) {
      e.tick([ctl, {}]);
      const ev = e.consumeEvents();
      touches += ev.touches.filter(x => x.car === 0).length;
      if (ev.goal) goal = 1;
    }
    out.push('A ' + f([ctl.throttle, ctl.steer, ctl.pitch, ctl.roll, b(ctl.jump), b(ctl.boost)]));
    out.push('S ' + f([...c.pos, ...c.vel, ...c.angvel, ...c.fwd, ...c.up, c.boost, b(c.onGround), ...e.ball.pos, ...e.ball.vel, ...e.ball.angvel, touches, goal]));
    out.push('O ' + f(Array.from(buildAirObs(c, e.ball, 1, prev, obs))));
  }
}
console.log(out.join('\n'));
