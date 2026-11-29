// Training environment for the air-dribble policy: one car (blue, attacking +y) on the game's own physics.
// The policy chooses an action 15 times a second (every 8 engine ticks), exactly as in the game.

import { RLEngine } from '../rl/engine.js';
import { buildAirObs, airActionToControls, AIR_OBS_SIZE } from '../rl/airobs.js';

const GOAL = [0, 5120, 321];
const MAX_PAID_TOUCHES = 8; // touches beyond this earn no touch reward, so tapping can't be farmed

export const TICKS_PER_STEP = 8;
export const MAX_STEPS = 135; // 9 s

export const DEFAULT_MIX = { fly: 0.15, loft: 0.3, bounce: 0.15, roll: 0.25, wall: 0.15 };

const rnd = (a, b) => a + (b - a) * Math.random();
const pick = mix => {
  let r = Math.random() * Object.values(mix).reduce((s, v) => s + v, 0);
  for (const [k, v] of Object.entries(mix)) { r -= v; if (r <= 0) return k; }
  return Object.keys(mix)[0];
};

function faceYaw(car, yaw) {
  car.fwd = [-Math.sin(yaw), Math.cos(yaw), 0];
  car.up = [0, 0, 1];
}

export class AirEnv {
  constructor(options = {}) {
    this.mix = options.mix || DEFAULT_MIX;
    this.engine = new RLEngine(1);
    this.car = this.engine.cars[0];
    this.obs = new Float32Array(AIR_OBS_SIZE);
    this.prev = new Float32Array(6);
    this.idx = new Array(6);
    this.stats = { touches: 0, streak: 0, bestStreak: 0, carry: 0, scenario: '', goal: false, airTouchFirst: -1 };
  }

  reset() {
    const e = this.engine;
    const c = this.car;
    const opp = e.cars[1];
    opp.pos = [3600, 4600, 17];
    opp.vel = [0, 0, 0];
    e.ball.angvel = [0, 0, 0];
    e.time = 0;
    e.consumeEvents();
    Object.assign(c, { vel: [0, 0, 0], angvel: [0, 0, 0], onGround: true, hasJumped: false, hasDoubleJumped: false, hasFlipped: false, isJumping: false, isFlipping: false, canDodge: false, isDemoed: false, boost: rnd(30, 100), jumpTimer: 0, timeSinceJump: 0, flipTimer: 0, leaveTimer: 0, surfaceTime: 0, jumpHeldPrev: false });

    const kind = pick(this.mix);
    const yaw = rnd(-0.6, 0.6); // roughly toward the opponent's goal
    const x0 = rnd(-2200, 2200);
    const y0 = rnd(-3600, 1500);
    const speed = rnd(0, 1400);
    const fwd = [-Math.sin(yaw), Math.cos(yaw)];
    const ahead = d => [x0 + fwd[0] * d + rnd(-500, 500), y0 + fwd[1] * d];

    c.pos = [x0, y0, 17];
    faceYaw(c, yaw);
    c.vel = [fwd[0] * speed, fwd[1] * speed, 0];

    if (kind === 'fly') {
      const v = rnd(400, 1000), vz = rnd(0, 400);
      c.pos = [x0, y0, rnd(450, 800)];
      c.onGround = false;
      c.hasJumped = true;
      c.timeSinceJump = 1;
      c.hasDoubleJumped = true;
      const pitch = rnd(0.3, 0.8);
      c.fwd = [-Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)];
      c.up = [Math.sin(yaw) * Math.sin(pitch), -Math.cos(yaw) * Math.sin(pitch), Math.cos(pitch)];
      c.vel = [fwd[0] * v, fwd[1] * v, vz];
      const d = rnd(180, 350);
      e.ball.pos = [c.pos[0] + fwd[0] * d + rnd(-80, 80), c.pos[1] + fwd[1] * d, c.pos[2] + rnd(80, 260)];
      e.ball.vel = [c.vel[0] * rnd(0.8, 1.05), c.vel[1] * rnd(0.8, 1.05), vz * rnd(0.6, 1)];
    } else if (kind === 'loft') {
      const b = ahead(rnd(900, 2400));
      e.ball.pos = [b[0], b[1], rnd(200, 600)];
      e.ball.vel = [rnd(-300, 300), rnd(0, 600), rnd(250, 950)];
    } else if (kind === 'bounce') {
      const b = ahead(rnd(700, 2000));
      e.ball.pos = [b[0], b[1], rnd(400, 1000)];
      e.ball.vel = [rnd(-200, 200), rnd(0, 500), rnd(-300, 200)];
    } else if (kind === 'wall') {
      // Driving up a side wall with the ball ahead and above on the wall: the policy has to leave the wall and meet it.
      const side = Math.random() < 0.5 ? -1 : 1;
      const climb = rnd(0.25, 0.9);
      const sp = rnd(900, 1700);
      c.pos = [side * (4096 - 17), rnd(-3200, 800), rnd(250, 500)];
      c.fwd = [0, Math.cos(climb), Math.sin(climb)];
      c.up = [-side, 0, 0];
      c.vel = [0, c.fwd[1] * sp, c.fwd[2] * sp];
      e.ball.pos = [side * (4096 - 93 - rnd(0, 80)), c.pos[1] + rnd(500, 1600), rnd(550, 1200)];
      e.ball.vel = [-side * rnd(0, 120), rnd(200, 900), rnd(-100, 450)];
    } else {
      const b = ahead(rnd(500, 1600));
      const bs = rnd(0, 800);
      e.ball.pos = [b[0], b[1], 93];
      e.ball.vel = [fwd[0] * bs + rnd(-100, 100), fwd[1] * bs, 0];
      c.vel = [fwd[0] * rnd(500, 1400), fwd[1] * rnd(500, 1400), 0];
    }
    if (kind !== 'wall') e.ball.pos[0] = Math.max(-3500, Math.min(3500, e.ball.pos[0]));
    e.ball.pos[1] = Math.max(-4600, Math.min(4600, e.ball.pos[1]));

    this.prev.fill(0);
    this.steps = 0;
    this.touchedInAir = false;
    this.paidTouches = 0;
    this.goalPot = this.goalDist();
    this.lastAirTouch = -99;
    this.airborneEver = !c.onGround;
    this.potential = this.dist();
    this.stats = { touches: 0, streak: 0, bestStreak: 0, carry: 0, scenario: kind, goal: false, airTouchFirst: -1, maxHeight: 0 };
    return buildAirObs(c, e.ball, 1, this.prev, this.obs);
  }

  goalDist() {
    const b = this.engine.ball;
    return Math.hypot(GOAL[0] - b.pos[0], GOAL[1] - b.pos[1], GOAL[2] - b.pos[2]);
  }

  dist() {
    const c = this.car, b = this.engine.ball;
    return Math.hypot(b.pos[0] - c.pos[0], b.pos[1] - c.pos[1], b.pos[2] - c.pos[2]);
  }

  /** idx: one chosen index per head. Returns { obs, reward, done }. */
  step(idx) {
    const e = this.engine, c = this.car, ball = e.ball;
    const ctl = airActionToControls(idx, this.prev);
    let reward = 0;
    let done = false;
    for (let t = 0; t < TICKS_PER_STEP; t++) {
      e.tick([ctl, {}]);
      const ev = e.consumeEvents();
      for (const touch of ev.touches) {
        if (touch.car !== 0) continue;
        if (!c.onGround && ball.pos[2] > 130) {
          const time = this.steps / 15;
          this.stats.touches++;
          this.stats.streak = time - this.lastAirTouch < 1.3 ? this.stats.streak + 1 : 1;
          this.stats.bestStreak = Math.max(this.stats.bestStreak, this.stats.streak);
          if (this.stats.airTouchFirst < 0) this.stats.airTouchFirst = time;
          this.lastAirTouch = time;
          this.touchedInAir = true;
          // Touches pay little by themselves; the streak bonus is only for touches that send the ball toward the goal.
          if (this.paidTouches < MAX_PAID_TOUCHES) {
            this.paidTouches++;
            const g = [GOAL[0] - ball.pos[0], GOAL[1] - ball.pos[1], GOAL[2] - ball.pos[2]];
            const gl = Math.hypot(g[0], g[1], g[2]) || 1;
            const toward = (ball.vel[0] * g[0] + ball.vel[1] * g[1] + ball.vel[2] * g[2]) / gl;
            reward += 0.3 + (toward > 300 ? 1.0 * Math.min(this.stats.streak, 6) : 0);
          }
        }
      }
      if (ev.goal === 'blue') {
        // A goal pays little for a single hit and a lot after a real air dribble (longer streak = more).
        const run = this.stats.bestStreak;
        reward += run >= 2 ? 6 + 3 * Math.min(run, 5) : 2;
        this.stats.goal = true;
        done = true;
      }
      else if (ev.goal === 'orange') { done = true; }
      if (!c.onGround) this.airborneEver = true;
    }
    this.steps++;

    // Shaping: close the gap, keep the ball on the nose while airborne, send it toward the goal, spend boost sparingly.
    const d = this.dist();
    reward += 0.6 * (this.potential - d) / 1000;
    this.potential = d;
    // Moving the ball toward the goal after it has been played in the air pays; moving it back costs the same.
    const gd = this.goalDist();
    if (this.touchedInAir) reward += 0.8 * (this.goalPot - gd) / 1000;
    this.goalPot = gd;
    const rel = [ball.pos[0] - c.pos[0], ball.pos[1] - c.pos[1], ball.pos[2] - c.pos[2]];
    if (!c.onGround && d < 330 && rel[2] > 0) {
      // Carrying pays most with the ball out on the nose (well ahead of the car's centre) and little on the roof or back,
      // which forces the car to drive the ball forward instead of balancing it slowly.
      const ahead = rel[0] * c.fwd[0] + rel[1] * c.fwd[1] + rel[2] * c.fwd[2];
      reward += 0.03 * Math.max(0.1, Math.min(1, ahead / 120));
      this.stats.carry++;
    }
    // Faster toward the goal pays more (was 0.00004).
    reward += 0.00012 * Math.max(-1500, Math.min(1500, ball.vel[1]));
    if (ctl.boost) reward -= 0.002;
    reward -= 0.003;
    this.stats.maxHeight = Math.max(this.stats.maxHeight, ball.pos[2]);

    // Episode ends when the ball is back on the floor after having been played in the air, if nothing has been
    // achieved after a while, when the car lands for good after leaving the floor, or at the time limit.
    const time = this.steps / 15;
    if (this.touchedInAir && ball.pos[2] < 115 && time - this.lastAirTouch > 0.3) done = true;
    if (!this.touchedInAir && time > 5) done = true;
    if (this.airborneEver && c.onGround && time > 1.5 && !this.touchedInAir) done = true;
    if (this.steps >= MAX_STEPS) done = true;
    if (c.isDemoed) done = true;

    buildAirObs(c, ball, 1, this.prev, this.obs);
    return { obs: this.obs, reward, done };
  }
}
