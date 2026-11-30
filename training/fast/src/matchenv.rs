// 1v1 self-play match environment. Both cars are controlled by the same policy; every agent sees the field as if it were
// attacking +y (orange is mirrored, see mirror in build_match_obs). The twin of this observation is rl/matchobs.js.
//
// Rewards per agent: goals (+/-), shots, saves, aerial goals, aerial saves, a very small touch reward, and three dense
// terms that make early learning much faster (ball moving toward the opponent goal, driving toward the ball, boost pickup).

use crate::engine::*;
use crate::env::Rng;
use std::sync::OnceLock;

pub const MOBS: usize = 95;
pub const MACT: usize = 7;
pub const MINFO: usize = 12;
pub const TICKS_PER_STEP: usize = 8;
pub const MAX_STEPS: u32 = 1800; // 120 s
const NO_TOUCH_STEPS: u32 = 150; // 10 s without any touch ends the episode

// Reward weights.
const W_GOAL: f64 = 10.0;
const W_SHOT: f64 = 1.0;
const W_SAVE: f64 = 2.0;
const W_AERIAL_GOAL: f64 = 5.0; // extra, on top of the goal
const W_AERIAL_SAVE: f64 = 3.0; // extra, on top of the save
const W_TOUCH: f64 = 0.02;
const W_BALL_TO_GOAL: f64 = 0.5; // per step, times ball speed toward the opponent goal / 6000
const W_CHASE: f64 = 0.1; // per step, times car speed toward the ball / 2300
const W_BOOST: f64 = 0.3; // times boost gained / 100

const SHOT_COOLDOWN: f64 = 1.5;
const SAVE_COOLDOWN: f64 = 1.0;

fn pad_mirror() -> &'static [usize; 34] {
    static MAP: OnceLock<[usize; 34]> = OnceLock::new();
    MAP.get_or_init(|| {
        let mut m = [0usize; 34];
        for i in 0..34 {
            for j in 0..34 {
                if (PAD_POSITIONS[i][0] + PAD_POSITIONS[j][0]).abs() < 1.0
                    && (PAD_POSITIONS[i][1] + PAD_POSITIONS[j][1]).abs() < 1.0
                    && (PAD_POSITIONS[i][2] - PAD_POSITIONS[j][2]).abs() < 1.0
                {
                    m[i] = j;
                }
            }
        }
        m
    })
}

#[inline(always)]
fn cl(v: f64, s: f64) -> f32 {
    ((v / s).max(-5.0).min(5.0)) as f32
}

/// Observation for car `me` (95 numbers). Orange sees the field rotated 180 degrees about the vertical axis.
pub fn build_match_obs(e: &Engine, me: usize, prev: &[f64; MACT], out: &mut [f32]) {
    let car = &e.cars[me];
    let op = &e.cars[1 - me];
    let m = if car.team == 0 { 1.0 } else { -1.0 };
    let mir = |v: V3| v3(v.x * m, v.y * m, v.z);
    let (cp, cv, ca, cf, cu) = (mir(car.pos), mir(car.vel), mir(car.angvel), mir(car.fwd), mir(car.up));
    let (bp, bv, ba) = (mir(e.ball.pos), mir(e.ball.vel), mir(e.ball.angvel));
    let (opp, opv) = (mir(op.pos), mir(op.vel));
    let right = cross(cu, cf);
    let loc = |w: V3| [dot(w, cf), dot(w, right), dot(w, cu)];
    let mut i = 0;
    let mut put = |v: f64, s: f64, out: &mut [f32]| {
        out[i] = cl(v, s);
        i += 1;
    };
    macro_rules! pos3 {
        ($p:expr) => {
            put($p.x, 4096.0, out);
            put($p.y, 5120.0, out);
            put($p.z, 2044.0, out);
        };
    }
    macro_rules! vec3 {
        ($p:expr, $s:expr) => {
            put($p.x, $s, out);
            put($p.y, $s, out);
            put($p.z, $s, out);
        };
    }
    macro_rules! loc3 {
        ($w:expr, $s:expr) => {
            let l = loc($w);
            put(l[0], $s, out);
            put(l[1], $s, out);
            put(l[2], $s, out);
        };
    }
    pos3!(cp);
    vec3!(cv, 2300.0);
    vec3!(ca, 5.5);
    vec3!(cf, 1.0);
    vec3!(cu, 1.0);
    pos3!(bp);
    vec3!(bv, 6000.0);
    vec3!(ba, 6.0);
    loc3!(bp - cp, 3000.0);
    loc3!(bv - cv, 3000.0);
    pos3!(opp);
    vec3!(opv, 2300.0);
    loc3!(opp - cp, 3000.0);
    put(op.boost, 100.0, out);
    put(if op.on_ground { 1.0 } else { 0.0 }, 1.0, out);
    for gy in [5120.0, -5120.0] {
        let g = v3(0.0, gy, 321.0) - bp;
        let gl = length(g);
        let gl = if gl == 0.0 { 1.0 } else { gl };
        loc3!(v3(g.x / gl, g.y / gl, g.z / gl), 1.0);
        put(gl, 10000.0, out);
    }
    put(car.boost, 100.0, out);
    put(if car.on_ground { 1.0 } else { 0.0 }, 1.0, out);
    put(if car.can_dodge { 1.0 } else { 0.0 }, 1.0, out);
    put(if car.has_jumped { 1.0 } else { 0.0 }, 1.0, out);
    put(if car.has_double_jumped { 1.0 } else { 0.0 }, 1.0, out);
    let map = pad_mirror();
    for k in 0..34 {
        let idx = if m > 0.0 { k } else { map[k] };
        put(if e.pads[idx].active { 1.0 } else { 0.0 }, 1.0, out);
    }
    for k in 0..MACT {
        put(prev[k], 1.0, out);
    }
}

fn on_target(b: &Ball, sign: f64) -> bool {
    let vy = b.vel.y * sign;
    if vy < 300.0 {
        return false;
    }
    let t = (sign * 5120.0 - b.pos.y) / b.vel.y;
    if t <= 0.0 || t > 3.0 {
        return false;
    }
    let x = b.pos.x + b.vel.x * t;
    let z = b.pos.z + b.vel.z * t - 325.0 * t * t;
    x.abs() < 900.0 && z > -500.0 && z < 740.0
}

pub struct MatchEnv {
    pub e: Engine,
    rng: Rng,
    pub p_kickoff: f64,
    prev: [[f64; MACT]; 2],
    steps: u32,
    last_touch_step: u32,
    last_toucher: i32,
    last_touch_aerial: bool,
    last_shot: [f64; 2],
    last_save: [f64; 2],
    kind: u8,
    // episode statistics
    goal: [u32; 2],
    touches: u32,
    shots: u32,
    saves: u32,
    aerial_goals: u32,
    aerial_saves: u32,
    ball_speed_sum: f64,
    timeout: bool,
    ret0: f64,
}

impl MatchEnv {
    pub fn new(seed: u64, p_kickoff: f64) -> MatchEnv {
        let mut env = MatchEnv {
            e: Engine::new(1),
            rng: Rng::new(seed),
            p_kickoff,
            prev: [[0.0; MACT]; 2],
            steps: 0,
            last_touch_step: 0,
            last_toucher: -1,
            last_touch_aerial: false,
            last_shot: [-99.0; 2],
            last_save: [-99.0; 2],
            kind: 0,
            goal: [0; 2],
            touches: 0,
            shots: 0,
            saves: 0,
            aerial_goals: 0,
            aerial_saves: 0,
            ball_speed_sum: 0.0,
            timeout: false,
            ret0: 0.0,
        };
        env.reset();
        env
    }

    pub fn reset(&mut self) {
        let kickoff = self.rng.f() < self.p_kickoff;
        self.kind = if kickoff { 0 } else { 1 };
        let rng = &mut self.rng;
        let e = &mut self.e;
        e.cars[0] = new_car(0);
        e.cars[1] = new_car(1);
        e.ball = new_ball();
        e.time = 0.0;
        for p in e.pads.iter_mut() {
            p.active = true;
            p.time_left = 0.0;
        }
        e.clear_events();
        if kickoff {
            let spawns = [[-2048.0, -2560.0], [2048.0, -2560.0], [-256.0, -3840.0], [256.0, -3840.0], [0.0, -4608.0]];
            for team in 0..2usize {
                let base = spawns[(rng.f() * 5.0) as usize % 5];
                let sign = if team == 0 { 1.0 } else { -1.0 };
                let pos = v3(base[0] * sign, base[1] * sign, CAR_REST_HEIGHT);
                e.cars[team].pos = pos;
                e.cars[team].fwd = normalize(v3(-pos.x, -pos.y, 0.0), v3(0.0, 1.0, 0.0));
            }
        } else {
            // A random game situation: ball anywhere (sometimes in the air), cars anywhere, random boost and speed.
            let air = rng.f() < 0.3;
            e.ball.pos = v3(rng.range(-3400.0, 3400.0), rng.range(-4400.0, 4400.0), if air { rng.range(300.0, 1400.0) } else { BALL_RADIUS });
            e.ball.vel = v3(rng.range(-1500.0, 1500.0), rng.range(-1500.0, 1500.0), if air { rng.range(-500.0, 700.0) } else { rng.range(0.0, 400.0) });
            for team in 0..2usize {
                loop {
                    let pos = v3(rng.range(-3400.0, 3400.0), rng.range(-4400.0, 4400.0), CAR_REST_HEIGHT);
                    let far_from_ball = length(v3(pos.x - e.ball.pos.x, pos.y - e.ball.pos.y, 0.0)) > 350.0;
                    let far_from_other = team == 0 || length(pos - e.cars[0].pos) > 350.0;
                    if far_from_ball && far_from_other {
                        let yaw = rng.range(-std::f64::consts::PI, std::f64::consts::PI);
                        let fwd = v3(-yaw.sin(), yaw.cos(), 0.0);
                        let speed = rng.range(0.0, 1400.0);
                        let c = &mut e.cars[team];
                        c.pos = pos;
                        c.fwd = fwd;
                        c.vel = fwd * speed;
                        c.boost = rng.range(0.0, 100.0);
                        break;
                    }
                }
            }
        }
        self.prev = [[0.0; MACT]; 2];
        self.steps = 0;
        self.last_touch_step = 0;
        self.last_toucher = -1;
        self.last_touch_aerial = false;
        self.last_shot = [-99.0; 2];
        self.last_save = [-99.0; 2];
        self.goal = [0; 2];
        self.touches = 0;
        self.shots = 0;
        self.saves = 0;
        self.aerial_goals = 0;
        self.aerial_saves = 0;
        self.ball_speed_sum = 0.0;
        self.timeout = false;
        self.ret0 = 0.0;
    }

    pub fn observe(&self, car: usize, out: &mut [f32]) {
        build_match_obs(&self.e, car, &self.prev[car], out);
    }

    /// act: 2 cars x 7 head indices. Returns the two rewards and whether the episode ended.
    pub fn step(&mut self, act: &[i32]) -> ([f64; 2], bool) {
        let mut ctl = [Ctl::default(); 2];
        for k in 0..2 {
            let a = &act[k * MACT..(k + 1) * MACT];
            let n = [(a[0] - 1) as f64, (a[1] - 1) as f64, (a[2] - 1) as f64, (a[3] - 1) as f64, a[4] as f64, a[5] as f64, a[6] as f64];
            self.prev[k] = n;
            ctl[k] = Ctl { throttle: n[0], steer: n[1], yaw: n[1], pitch: n[2], roll: n[3], jump: n[4] == 1.0, boost: n[5] == 1.0, handbrake: n[6] == 1.0 };
        }
        let boost_before = [self.e.cars[0].boost, self.e.cars[1].boost];
        let mut r = [0.0f64; 2];
        let mut done = false;
        let mut goal_paid = false;
        for _ in 0..TICKS_PER_STEP {
            let pre = self.e.ball.clone();
            self.e.tick(&ctl);
            let touches: Vec<usize> = self.e.touches.drain(..).collect();
            let goal = self.e.goal;
            self.e.goal = GOAL_NONE;
            let time = self.e.time;
            for k in touches {
                let own_sign = if k == 0 { -1.0 } else { 1.0 }; // y direction of the car's own goal
                let opp_sign = -own_sign;
                let aerial = !self.e.cars[k].on_ground && self.e.ball.pos.z > 130.0;
                r[k] += W_TOUCH;
                self.touches += 1;
                let post = &self.e.ball;
                // Shot: the touch leaves the ball heading at the opponent's goal, fast.
                if on_target(post, opp_sign) && post.vel.y * opp_sign >= 800.0 && time - self.last_shot[k] > SHOT_COOLDOWN {
                    r[k] += W_SHOT;
                    self.last_shot[k] = time;
                    self.shots += 1;
                }
                // Save: the ball was heading at this car's goal (after the opponent's touch) and no longer is.
                if on_target(&pre, own_sign) && !on_target(post, own_sign) && self.last_toucher != k as i32 && time - self.last_save[k] > SAVE_COOLDOWN {
                    r[k] += W_SAVE;
                    self.last_save[k] = time;
                    self.saves += 1;
                    if aerial {
                        r[k] += W_AERIAL_SAVE;
                        self.aerial_saves += 1;
                    }
                }
                self.last_toucher = k as i32;
                self.last_touch_aerial = aerial;
                self.last_touch_step = self.steps;
            }
            if goal != GOAL_NONE && !goal_paid {
                goal_paid = true;
                let scorer = if goal == GOAL_BLUE { 0 } else { 1 };
                r[scorer] += W_GOAL;
                r[1 - scorer] -= W_GOAL;
                self.goal[scorer] += 1;
                if self.last_toucher == scorer as i32 && self.last_touch_aerial {
                    r[scorer] += W_AERIAL_GOAL;
                    self.aerial_goals += 1;
                }
                done = true;
            }
        }
        self.steps += 1;

        let ball = &self.e.ball;
        self.ball_speed_sum += length(ball.vel);
        for k in 0..2 {
            let car = &self.e.cars[k];
            let sign = if k == 0 { 1.0 } else { -1.0 };
            let goal_dir = normalize(v3(0.0, sign * 5120.0, 321.0) - ball.pos, v3(0.0, sign, 0.0));
            r[k] += W_BALL_TO_GOAL * clampf(dot(ball.vel, goal_dir) / 6000.0, -1.0, 1.0);
            let to_ball = normalize(ball.pos - car.pos, v3(0.0, 1.0, 0.0));
            r[k] += W_CHASE * clampf(dot(car.vel, to_ball) / 2300.0, -1.0, 1.0);
            let gained = (car.boost - boost_before[k]).max(0.0);
            r[k] += W_BOOST * gained / 100.0;
        }
        if self.steps - self.last_touch_step >= NO_TOUCH_STEPS {
            done = true;
            self.timeout = true;
        }
        if self.steps >= MAX_STEPS {
            done = true;
            self.timeout = true;
        }
        self.ret0 += r[0];
        (r, done)
    }

    /// Episode statistics: goals blue/orange, steps, touches, shots, saves, aerial goals, aerial saves, kind, mean ball speed, timeout, blue return.
    pub fn info(&self, out: &mut [f32]) {
        out[0] = self.goal[0] as f32;
        out[1] = self.goal[1] as f32;
        out[2] = self.steps as f32;
        out[3] = self.touches as f32;
        out[4] = self.shots as f32;
        out[5] = self.saves as f32;
        out[6] = self.aerial_goals as f32;
        out[7] = self.aerial_saves as f32;
        out[8] = self.kind as f32;
        out[9] = (self.ball_speed_sum / self.steps.max(1) as f64) as f32;
        out[10] = if self.timeout { 1.0 } else { 0.0 };
        out[11] = self.ret0 as f32;
    }
}

#[inline(always)]
fn clampf(v: f64, lo: f64, hi: f64) -> f64 {
    hi.min(lo.max(v))
}
