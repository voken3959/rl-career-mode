// Rust port of training/airenv.js (air-dribble training environment) plus the 34-number observation of rl/airobs.js.
// One blue car attacking +y; the orange car is parked. The policy acts every 8 ticks (15 Hz).
//
// One deliberate difference from the JS version: a goal pays once. In JS the goal event repeats on every remaining tick
// of the step while the ball is beyond the line, so the goal reward was multiplied by up to 8.

use crate::engine::*;

pub const OBS: usize = 34;
pub const INFO: usize = 8;
pub const TICKS_PER_STEP: usize = 8;
pub const MAX_STEPS: u32 = 135;
const MAX_PAID_TOUCHES: u32 = 8;
const GOAL: V3 = v3(0.0, 5120.0, 321.0);
pub const KINDS: usize = 5; // fly, loft, bounce, roll, wall

pub struct Rng(u64);
impl Rng {
    pub fn new(seed: u64) -> Rng {
        let mut r = Rng(seed.wrapping_mul(0x9E3779B97F4A7C15) ^ 0xD1B54A32D192ED03);
        for _ in 0..8 {
            r.next();
        }
        r
    }
    fn next(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545F4914F6CDD1D)
    }
    #[inline]
    pub fn f(&mut self) -> f64 {
        (self.next() >> 11) as f64 / (1u64 << 53) as f64
    }
    #[inline]
    pub fn range(&mut self, a: f64, b: f64) -> f64 {
        a + (b - a) * self.f()
    }
}

pub struct AirEnv {
    pub e: Engine,
    rng: Rng,
    pub mix: [f64; KINDS],
    prev: [f64; 6],
    steps: u32,
    touched_in_air: bool,
    paid_touches: u32,
    goal_pot: f64,
    potential: f64,
    last_air_touch: f64,
    airborne_ever: bool,
    kind: usize,
    touches: u32,
    streak: u32,
    best_streak: u32,
    carry: u32,
    goal: bool,
    max_height: f64,
    ep_ret: f64,
}

fn dist3(a: V3, b: V3) -> f64 {
    length(a - b)
}

impl AirEnv {
    pub fn new(seed: u64, mix: [f64; KINDS]) -> AirEnv {
        let mut e = Engine::new(1);
        e.cars[1].pos = v3(3600.0, 4600.0, 17.0);
        let mut env = AirEnv {
            e,
            rng: Rng::new(seed),
            mix,
            prev: [0.0; 6],
            steps: 0,
            touched_in_air: false,
            paid_touches: 0,
            goal_pot: 0.0,
            potential: 0.0,
            last_air_touch: -99.0,
            airborne_ever: false,
            kind: 0,
            touches: 0,
            streak: 0,
            best_streak: 0,
            carry: 0,
            goal: false,
            max_height: 0.0,
            ep_ret: 0.0,
        };
        env.reset();
        env
    }

    fn pick(&mut self) -> usize {
        let total: f64 = self.mix.iter().sum();
        let mut r = self.rng.f() * total;
        for k in 0..KINDS {
            r -= self.mix[k];
            if r <= 0.0 {
                return k;
            }
        }
        0
    }

    pub fn reset(&mut self) {
        let kind = self.pick();
        let rng = &mut self.rng;
        let e = &mut self.e;
        e.cars[1].pos = v3(3600.0, 4600.0, 17.0);
        e.cars[1].vel = v3(0.0, 0.0, 0.0);
        e.ball.angvel = v3(0.0, 0.0, 0.0);
        e.time = 0.0;
        e.clear_events();
        let mut c = new_car(0);
        c.boost = rng.range(30.0, 100.0);

        let yaw = rng.range(-0.6, 0.6);
        let x0 = rng.range(-2200.0, 2200.0);
        let y0 = rng.range(-3600.0, 1500.0);
        let speed = rng.range(0.0, 1400.0);
        let fwd = [-yaw.sin(), yaw.cos()];

        c.pos = v3(x0, y0, 17.0);
        c.fwd = v3(fwd[0] * 1.0, fwd[1], 0.0);
        c.up = v3(0.0, 0.0, 1.0);
        c.vel = v3(fwd[0] * speed, fwd[1] * speed, 0.0);

        match kind {
            0 => {
                let v = rng.range(400.0, 1000.0);
                let vz = rng.range(0.0, 400.0);
                c.pos = v3(x0, y0, rng.range(450.0, 800.0));
                c.on_ground = false;
                c.has_jumped = true;
                c.time_since_jump = 1.0;
                c.has_double_jumped = true;
                let pitch = rng.range(0.3, 0.8);
                c.fwd = v3(-yaw.sin() * pitch.cos(), yaw.cos() * pitch.cos(), pitch.sin());
                c.up = v3(yaw.sin() * pitch.sin(), -yaw.cos() * pitch.sin(), pitch.cos());
                c.vel = v3(fwd[0] * v, fwd[1] * v, vz);
                let d = rng.range(180.0, 350.0);
                e.ball.pos = v3(c.pos.x + fwd[0] * d + rng.range(-80.0, 80.0), c.pos.y + fwd[1] * d, c.pos.z + rng.range(80.0, 260.0));
                e.ball.vel = v3(c.vel.x * rng.range(0.8, 1.05), c.vel.y * rng.range(0.8, 1.05), vz * rng.range(0.6, 1.0));
            }
            1 => {
                let d = rng.range(900.0, 2400.0);
                let bx = x0 + fwd[0] * d + rng.range(-500.0, 500.0);
                let by = y0 + fwd[1] * d;
                e.ball.pos = v3(bx, by, rng.range(200.0, 600.0));
                e.ball.vel = v3(rng.range(-300.0, 300.0), rng.range(0.0, 600.0), rng.range(250.0, 950.0));
            }
            2 => {
                let d = rng.range(700.0, 2000.0);
                let bx = x0 + fwd[0] * d + rng.range(-500.0, 500.0);
                let by = y0 + fwd[1] * d;
                e.ball.pos = v3(bx, by, rng.range(400.0, 1000.0));
                e.ball.vel = v3(rng.range(-200.0, 200.0), rng.range(0.0, 500.0), rng.range(-300.0, 200.0));
            }
            4 => {
                let side = if rng.f() < 0.5 { -1.0 } else { 1.0 };
                let climb = rng.range(0.25, 0.9);
                let sp = rng.range(900.0, 1700.0);
                c.pos = v3(side * (4096.0 - 17.0), rng.range(-3200.0, 800.0), rng.range(250.0, 500.0));
                c.fwd = v3(0.0, climb.cos(), climb.sin());
                c.up = v3(-side, 0.0, 0.0);
                c.vel = v3(0.0, c.fwd.y * sp, c.fwd.z * sp);
                e.ball.pos = v3(side * (4096.0 - 93.0 - rng.range(0.0, 80.0)), c.pos.y + rng.range(500.0, 1600.0), rng.range(550.0, 1200.0));
                e.ball.vel = v3(-side * rng.range(0.0, 120.0), rng.range(200.0, 900.0), rng.range(-100.0, 450.0));
            }
            _ => {
                let d = rng.range(500.0, 1600.0);
                let bx = x0 + fwd[0] * d + rng.range(-500.0, 500.0);
                let by = y0 + fwd[1] * d;
                let bs = rng.range(0.0, 800.0);
                e.ball.pos = v3(bx, by, 93.0);
                e.ball.vel = v3(fwd[0] * bs + rng.range(-100.0, 100.0), fwd[1] * bs, 0.0);
                c.vel = v3(fwd[0] * rng.range(500.0, 1400.0), fwd[1] * rng.range(500.0, 1400.0), 0.0);
            }
        }
        if kind != 4 {
            e.ball.pos.x = (-3500.0f64).max(3500.0f64.min(e.ball.pos.x));
        }
        e.ball.pos.y = (-4600.0f64).max(4600.0f64.min(e.ball.pos.y));

        self.airborne_ever = !c.on_ground;
        e.cars[0] = c;
        self.prev = [0.0; 6];
        self.steps = 0;
        self.touched_in_air = false;
        self.paid_touches = 0;
        self.goal_pot = dist3(self.e.ball.pos, GOAL);
        self.last_air_touch = -99.0;
        self.potential = dist3(self.e.ball.pos, self.e.cars[0].pos);
        self.kind = kind;
        self.touches = 0;
        self.streak = 0;
        self.best_streak = 0;
        self.carry = 0;
        self.goal = false;
        self.max_height = 0.0;
        self.ep_ret = 0.0;
    }

    pub fn observe(&self, out: &mut [f32]) {
        build_obs(&self.e.cars[0], &self.e.ball, &self.prev, out);
    }

    /// act: one index per head (throttle, steer+yaw, pitch, roll in 0..3; jump, boost in 0..2).
    /// Returns (reward, done).
    pub fn step(&mut self, act: &[i32]) -> (f64, bool) {
        let a = [(act[0] - 1) as f64, (act[1] - 1) as f64, (act[2] - 1) as f64, (act[3] - 1) as f64, act[4] as f64, act[5] as f64];
        self.prev = a;
        let ctl = Ctl { throttle: a[0], steer: a[1], yaw: a[1], pitch: a[2], roll: a[3], jump: a[4] == 1.0, boost: a[5] == 1.0, handbrake: false };
        let mut reward = 0.0;
        let mut done = false;
        let mut goal_paid = false;
        for _ in 0..TICKS_PER_STEP {
            self.e.tick(&[ctl, Ctl::default()]);
            let touches: Vec<usize> = self.e.touches.drain(..).collect();
            let goal = self.e.goal;
            self.e.goal = GOAL_NONE;
            let c = &self.e.cars[0];
            let ball = &self.e.ball;
            for t in touches {
                if t != 0 {
                    continue;
                }
                if !c.on_ground && ball.pos.z > 130.0 {
                    let time = self.steps as f64 / 15.0;
                    self.touches += 1;
                    self.streak = if time - self.last_air_touch < 1.3 { self.streak + 1 } else { 1 };
                    self.best_streak = self.best_streak.max(self.streak);
                    self.last_air_touch = time;
                    self.touched_in_air = true;
                    if self.paid_touches < MAX_PAID_TOUCHES {
                        self.paid_touches += 1;
                        let g = GOAL - ball.pos;
                        let gl = length(g);
                        let gl = if gl == 0.0 { 1.0 } else { gl };
                        let toward = dot(ball.vel, g) / gl;
                        reward += 0.3 + if toward > 300.0 { 1.0 * (self.streak.min(6) as f64) } else { 0.0 };
                    }
                }
            }
            if goal == GOAL_BLUE {
                if !goal_paid {
                    let run = self.best_streak;
                    reward += if run >= 2 { 6.0 + 3.0 * (run.min(5) as f64) } else { 2.0 };
                    goal_paid = true;
                }
                self.goal = true;
                done = true;
            } else if goal == GOAL_ORANGE {
                done = true;
            }
            if !c.on_ground {
                self.airborne_ever = true;
            }
        }
        self.steps += 1;

        let c = &self.e.cars[0];
        let ball = &self.e.ball;
        let d = dist3(ball.pos, c.pos);
        reward += 0.6 * (self.potential - d) / 1000.0;
        self.potential = d;
        let gd = dist3(ball.pos, GOAL);
        if self.touched_in_air {
            reward += 0.8 * (self.goal_pot - gd) / 1000.0;
        }
        self.goal_pot = gd;
        let rel = ball.pos - c.pos;
        if !c.on_ground && d < 330.0 && rel.z > 0.0 {
            let ahead = dot(rel, c.fwd);
            reward += 0.03 * (0.1f64).max((1.0f64).min(ahead / 120.0));
            self.carry += 1;
        }
        reward += 0.00012 * (-1500.0f64).max((1500.0f64).min(ball.vel.y));
        if ctl.boost {
            reward -= 0.002;
        }
        reward -= 0.003;
        self.max_height = self.max_height.max(ball.pos.z);

        let time = self.steps as f64 / 15.0;
        if self.touched_in_air && ball.pos.z < 115.0 && time - self.last_air_touch > 0.3 {
            done = true;
        }
        if !self.touched_in_air && time > 5.0 {
            done = true;
        }
        if self.airborne_ever && c.on_ground && time > 1.5 && !self.touched_in_air {
            done = true;
        }
        if self.steps >= MAX_STEPS {
            done = true;
        }
        if c.is_demoed {
            done = true;
        }
        self.ep_ret += reward;
        (reward, done)
    }

    /// Episode statistics, valid when step() returned done: touches, best streak, carry steps, goal, scenario, steps, return, max ball height.
    pub fn info(&self, out: &mut [f32]) {
        out[0] = self.touches as f32;
        out[1] = self.best_streak as f32;
        out[2] = self.carry as f32;
        out[3] = if self.goal { 1.0 } else { 0.0 };
        out[4] = self.kind as f32;
        out[5] = self.steps as f32;
        out[6] = self.ep_ret as f32;
        out[7] = self.max_height as f32;
    }
}

#[inline(always)]
fn cl(v: f64, s: f64) -> f32 {
    ((v / s).max(-5.0).min(5.0)) as f32
}

/// The observation of rl/airobs.js for a blue car (attack sign +1, nothing to mirror).
pub fn build_obs(car: &Car, ball: &Ball, prev: &[f64; 6], out: &mut [f32]) {
    let right = cross(car.up, car.fwd);
    let loc = |w: V3| [dot(w, car.fwd), dot(w, right), dot(w, car.up)];
    let mut i = 0;
    let mut put = |v: f64, s: f64, out: &mut [f32]| {
        out[i] = cl(v, s);
        i += 1;
    };
    for (w, s) in [
        (ball.pos - car.pos, 2000.0),
        (ball.vel - car.vel, 2000.0),
        (car.vel, 2300.0),
        (car.angvel, 5.5),
    ] {
        let l = loc(w);
        put(l[0], s, out);
        put(l[1], s, out);
        put(l[2], s, out);
    }
    put(car.pos.z, 2000.0, out);
    put(ball.pos.z, 2000.0, out);
    put(car.fwd.z, 1.0, out);
    put(car.up.z, 1.0, out);
    let g = GOAL - ball.pos;
    let gl = length(g);
    let gl = if gl == 0.0 { 1.0 } else { gl };
    let l = loc(v3(g.x / gl, g.y / gl, g.z / gl));
    put(l[0], 1.0, out);
    put(l[1], 1.0, out);
    put(l[2], 1.0, out);
    put(gl, 10000.0, out);
    put(ball.pos.x, 4096.0, out);
    put(ball.pos.y, 5120.0, out);
    put(car.pos.x, 4096.0, out);
    put(car.pos.y, 5120.0, out);
    put(car.boost, 100.0, out);
    put(if car.on_ground { 1.0 } else { 0.0 }, 1.0, out);
    put(if car.can_dodge { 1.0 } else { 0.0 }, 1.0, out);
    put(if car.has_jumped { 1.0 } else { 0.0 }, 1.0, out);
    for k in 0..6 {
        put(prev[k], 1.0, out);
    }
}
