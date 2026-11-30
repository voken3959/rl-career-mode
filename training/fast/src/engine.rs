// Faithful Rust port of rl/engine.js (the game's physics). Same constants, same formulas, f64 throughout, so a policy
// trained here plays the same game. Keep the two in sync: training/fast/examples/parity.rs checks them against each other.

use std::ops::{Add, Mul, Sub};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct V3 {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}
pub const fn v3(x: f64, y: f64, z: f64) -> V3 {
    V3 { x, y, z }
}
impl Add for V3 {
    type Output = V3;
    #[inline(always)]
    fn add(self, o: V3) -> V3 {
        v3(self.x + o.x, self.y + o.y, self.z + o.z)
    }
}
impl Sub for V3 {
    type Output = V3;
    #[inline(always)]
    fn sub(self, o: V3) -> V3 {
        v3(self.x - o.x, self.y - o.y, self.z - o.z)
    }
}
impl Mul<f64> for V3 {
    type Output = V3;
    #[inline(always)]
    fn mul(self, s: f64) -> V3 {
        v3(self.x * s, self.y * s, self.z * s)
    }
}
#[inline(always)]
pub fn dot(a: V3, b: V3) -> f64 {
    a.x * b.x + a.y * b.y + a.z * b.z
}
#[inline(always)]
pub fn cross(a: V3, b: V3) -> V3 {
    v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
}
#[inline(always)]
pub fn length(a: V3) -> f64 {
    (a.x * a.x + a.y * a.y + a.z * a.z).sqrt()
}
#[inline(always)]
pub fn normalize(a: V3, fallback: V3) -> V3 {
    let l = length(a);
    if l > 1e-9 {
        v3(a.x / l, a.y / l, a.z / l)
    } else {
        fallback
    }
}
const UP: V3 = v3(0.0, 0.0, 1.0);
const FWD: V3 = v3(0.0, 1.0, 0.0);
#[inline(always)]
fn clamp(v: f64, lo: f64, hi: f64) -> f64 {
    hi.min(lo.max(v))
}
#[inline(always)]
fn sign(x: f64) -> f64 {
    if x > 0.0 {
        1.0
    } else if x < 0.0 {
        -1.0
    } else {
        0.0
    }
}

fn rotate_around(v: V3, axis: V3, angle: f64) -> V3 {
    let c = angle.cos();
    let s = angle.sin();
    let d = dot(axis, v) * (1.0 - c);
    let x = cross(axis, v);
    v3(v.x * c + x.x * s + axis.x * d, v.y * c + x.y * s + axis.y * d, v.z * c + x.z * s + axis.z * d)
}

fn lerp_table(table: &[(f64, f64)], x: f64) -> f64 {
    if x <= table[0].0 {
        return table[0].1;
    }
    for i in 1..table.len() {
        if x <= table[i].0 {
            let t = (x - table[i - 1].0) / (table[i].0 - table[i - 1].0);
            return table[i - 1].1 + (table[i].1 - table[i - 1].1) * t;
        }
    }
    table[table.len() - 1].1
}

/* ------------------------------ constants ------------------------------ */

pub const FIELD_X: f64 = 4096.0;
pub const FIELD_Y: f64 = 5120.0;
pub const FIELD_Z: f64 = 2044.0;
pub const GOAL_HALF_WIDTH: f64 = 893.0;
pub const GOAL_HEIGHT: f64 = 642.0;
pub const GOAL_DEPTH: f64 = 880.0;
pub const CORNER_RADIUS: f64 = 1152.0;
pub const RAMP_RADIUS: f64 = 260.0;
pub const GRAVITY: f64 = 650.0;
pub const TICK_RATE: f64 = 120.0;
pub const DT: f64 = 1.0 / TICK_RATE;
pub const BALL_RADIUS: f64 = 91.25;
pub const BALL_MASS: f64 = 30.0;
pub const BALL_MAX_SPEED: f64 = 6000.0;
pub const BALL_MAX_ANG: f64 = 6.0;
pub const BALL_DRAG: f64 = 0.03;
pub const BALL_RESTITUTION: f64 = 0.6;
pub const BALL_FRICTION: f64 = 0.35;
pub const CAR_MASS: f64 = 180.0;
pub const CAR_MAX_SPEED: f64 = 2300.0;
pub const SUPERSONIC_START: f64 = 2200.0;
pub const CAR_MAX_ANG: f64 = 5.5;
pub const CAR_REST_HEIGHT: f64 = 17.0;
const HITBOX_HALF: [f64; 3] = [59.0, 42.1, 18.1];
const HITBOX_OFFSET: [f64; 3] = [13.9, 0.0, 20.75];
pub const BOOST_MAX: f64 = 100.0;
const BOOST_USE_RATE: f64 = 100.0 / 3.0;
const BOOST_ACCEL: f64 = 991.667;
const DODGE_WINDOW: f64 = 1.25;

pub const PAD_POSITIONS: [[f64; 3]; 34] = [
    [0.0, -4240.0, 70.0], [-1792.0, -4184.0, 70.0], [1792.0, -4184.0, 70.0], [-3072.0, -4096.0, 73.0], [3072.0, -4096.0, 73.0],
    [-940.0, -3308.0, 70.0], [940.0, -3308.0, 70.0], [0.0, -2816.0, 70.0], [-3584.0, -2484.0, 70.0], [3584.0, -2484.0, 70.0],
    [-1788.0, -2300.0, 70.0], [1788.0, -2300.0, 70.0], [-2048.0, -1036.0, 70.0], [2048.0, -1036.0, 70.0], [0.0, -1024.0, 70.0],
    [-3584.0, 0.0, 73.0], [-1024.0, 0.0, 70.0], [1024.0, 0.0, 70.0], [3584.0, 0.0, 73.0], [0.0, 1024.0, 70.0],
    [-2048.0, 1036.0, 70.0], [2048.0, 1036.0, 70.0], [-1788.0, 2300.0, 70.0], [1788.0, 2300.0, 70.0], [-3584.0, 2484.0, 70.0],
    [3584.0, 2484.0, 70.0], [0.0, 2816.0, 70.0], [-940.0, 3308.0, 70.0], [940.0, 3308.0, 70.0], [-3072.0, 4096.0, 73.0],
    [3072.0, 4096.0, 73.0], [-1792.0, 4184.0, 70.0], [1792.0, 4184.0, 70.0], [0.0, 4240.0, 70.0],
];

const WHEELS: [V3; 4] = [
    v3(51.0, 30.0, -CAR_REST_HEIGHT),
    v3(51.0, -30.0, -CAR_REST_HEIGHT),
    v3(-34.0, 30.0, -CAR_REST_HEIGHT),
    v3(-34.0, -30.0, -CAR_REST_HEIGHT),
];
const WHEELBASE: f64 = 85.0;
const STEER_TABLE: [(f64, f64); 6] = [(0.0, 0.53356), (500.0, 0.3193), (1000.0, 0.18203), (1500.0, 0.1057), (1750.0, 0.08507), (3000.0, 0.03454)];
const HIT_FACTOR_TABLE: [(f64, f64); 4] = [(0.0, 0.65), (500.0, 0.65), (2300.0, 0.55), (4600.0, 0.3)];
const THROTTLE_ACCEL: f64 = 1600.0;
const THROTTLE_MAX_SPEED: f64 = 1410.0;
const BRAKE_ACCEL: f64 = 3500.0;
const COAST_DECEL: f64 = 525.0;
const JUMP_IMPULSE: f64 = 350.0;
const JUMP_HOLD_ACCEL: f64 = 1650.0;
const JUMP_HOLD_MAX: f64 = 0.2;
const FLIP_IMPULSE: f64 = 500.0;
const FLIP_TIME: f64 = 0.65;
const FLIP_SPIN: f64 = 8.8;
const AIR_ROLL: f64 = 36.08;
const AIR_PITCH: f64 = 12.146;
const AIR_YAW: f64 = 8.92;
const DAMP_ROLL: f64 = 4.472;
const DAMP_PITCH: f64 = 2.798;
const DAMP_YAW: f64 = 1.886;
const DODGE_RESET_DELAY: f64 = 0.45;
const BODY_RESTITUTION: f64 = 0.05;

fn inertia() -> [f64; 3] {
    [
        CAR_MASS / 12.0 * (84.2f64.powi(2) + 36.2f64.powi(2)),
        CAR_MASS / 12.0 * (118.0f64.powi(2) + 36.2f64.powi(2)),
        CAR_MASS / 12.0 * (118.0f64.powi(2) + 84.2f64.powi(2)),
    ]
}

/* ------------------------------ arena ------------------------------ */

#[inline(always)]
fn edge_distance(u: f64, v: f64, r: f64) -> f64 {
    if u < r && v < r {
        r - ((r - u) * (r - u) + (r - v) * (r - v)).sqrt()
    } else {
        u.min(v)
    }
}

#[inline(always)]
fn main_distance(x: f64, y: f64, z: f64) -> f64 {
    let qx = x.abs() - (FIELD_X - CORNER_RADIUS);
    let qy = y.abs() - (FIELD_Y - CORNER_RADIUS);
    let ox = if qx > 0.0 { qx } else { 0.0 };
    let oy = if qy > 0.0 { qy } else { 0.0 };
    let outside = (ox * ox + oy * oy).sqrt();
    let inside = qx.max(qy).min(0.0);
    let wall = CORNER_RADIUS - outside - inside;
    let ramp_weight = clamp((x.abs() - (GOAL_HALF_WIDTH - 150.0)) / 150.0, 0.0, 1.0);
    let floor_ramp = edge_distance(wall, z, RAMP_RADIUS);
    let floor = if ramp_weight >= 1.0 {
        floor_ramp
    } else {
        wall.min(z) + (floor_ramp - wall.min(z)) * ramp_weight
    };
    floor.min(edge_distance(wall, FIELD_Z - z, RAMP_RADIUS))
}

#[inline(always)]
fn goal_distance(x: f64, y: f64, z: f64) -> f64 {
    (GOAL_HALF_WIDTH - x.abs()).min(GOAL_HEIGHT - z).min(z).min(FIELD_Y + GOAL_DEPTH - y.abs())
}

#[inline(always)]
fn in_goal_zone(x: f64, y: f64, z: f64) -> bool {
    x.abs() < GOAL_HALF_WIDTH && z < GOAL_HEIGHT && y.abs() > FIELD_Y - 120.0
}

#[inline(always)]
fn distance_at(zone: bool, x: f64, y: f64, z: f64) -> f64 {
    if zone {
        goal_distance(x, y, z)
    } else {
        main_distance(x, y, z)
    }
}

/// Signed distance to the arena surface and the inward unit normal there.
#[inline]
pub fn arena_query(x: f64, y: f64, z: f64) -> (f64, V3) {
    let zone = in_goal_zone(x, y, z);
    let d = distance_at(zone, x, y, z);
    if d > 150.0 {
        return (d, UP);
    }
    let e = 2.0;
    let n = normalize(
        v3(
            distance_at(zone, x + e, y, z) - distance_at(zone, x - e, y, z),
            distance_at(zone, x, y + e, z) - distance_at(zone, x, y - e, z),
            distance_at(zone, x, y, z + e) - distance_at(zone, x, y, z - e),
        ),
        UP,
    );
    (d, n)
}

/* ------------------------------ car ------------------------------ */

#[derive(Clone, Copy, Debug, Default)]
pub struct Ctl {
    pub throttle: f64,
    pub steer: f64,
    pub pitch: f64,
    pub yaw: f64,
    pub roll: f64,
    pub jump: bool,
    pub boost: bool,
    pub handbrake: bool,
}

#[derive(Clone, Debug)]
pub struct Car {
    pub team: u8,
    pub pos: V3,
    pub vel: V3,
    pub angvel: V3,
    pub fwd: V3,
    pub up: V3,
    pub boost: f64,
    pub on_ground: bool,
    pub has_jumped: bool,
    pub has_double_jumped: bool,
    pub has_flipped: bool,
    pub is_jumping: bool,
    pub is_flipping: bool,
    pub can_dodge: bool,
    pub dodge_time_left: f64,
    pub is_supersonic: bool,
    pub is_demoed: bool,
    pub yaw_rate: f64,
    pub jump_timer: f64,
    pub time_since_jump: f64,
    pub flip_timer: f64,
    pub flip_local: [f64; 2],
    pub leave_timer: f64,
    pub surface_time: f64,
    pub contact_now: bool,
    pub jump_held_prev: bool,
    pub touching_ball: bool,
    pub boosting: bool,
    pub last_touch_time: f64,
}

pub fn new_car(team: u8) -> Car {
    Car {
        team,
        pos: v3(0.0, 0.0, CAR_REST_HEIGHT),
        vel: v3(0.0, 0.0, 0.0),
        angvel: v3(0.0, 0.0, 0.0),
        fwd: FWD,
        up: UP,
        boost: 33.333,
        on_ground: true,
        has_jumped: false,
        has_double_jumped: false,
        has_flipped: false,
        is_jumping: false,
        is_flipping: false,
        can_dodge: false,
        dodge_time_left: 0.0,
        is_supersonic: false,
        is_demoed: false,
        yaw_rate: 0.0,
        jump_timer: 0.0,
        time_since_jump: 0.0,
        flip_timer: 0.0,
        flip_local: [0.0, 0.0],
        leave_timer: 0.0,
        surface_time: 0.0,
        contact_now: false,
        jump_held_prev: false,
        touching_ball: false,
        boosting: false,
        last_touch_time: -999.0,
    }
}

#[inline(always)]
fn car_right(car: &Car) -> V3 {
    cross(car.up, car.fwd)
}
#[inline(always)]
fn local_point(car: &Car, right: V3, p: V3) -> V3 {
    v3(
        car.pos.x + car.fwd.x * p.x + right.x * p.y + car.up.x * p.z,
        car.pos.y + car.fwd.y * p.x + right.y * p.y + car.up.y * p.z,
        car.pos.z + car.fwd.z * p.x + right.z * p.y + car.up.z * p.z,
    )
}
fn hitbox_center(car: &Car, right: V3) -> V3 {
    local_point(car, right, v3(HITBOX_OFFSET[0], HITBOX_OFFSET[1], HITBOX_OFFSET[2]))
}
fn hitbox_corners() -> [V3; 8] {
    let mut out = [V3::default(); 8];
    let mut k = 0;
    for sx in [-1.0, 1.0] {
        for sy in [-1.0, 1.0] {
            for sz in [-1.0, 1.0] {
                out[k] = v3(HITBOX_OFFSET[0] + sx * HITBOX_HALF[0], HITBOX_OFFSET[1] + sy * HITBOX_HALF[1], HITBOX_OFFSET[2] + sz * HITBOX_HALF[2]);
                k += 1;
            }
        }
    }
    out
}

fn can_dodge_now(car: &Car) -> bool {
    !car.has_double_jumped && !car.has_flipped && car.time_since_jump < DODGE_WINDOW
}

fn land_car(car: &mut Car) {
    car.has_jumped = false;
    car.has_double_jumped = false;
    car.has_flipped = false;
    car.is_jumping = false;
    car.is_flipping = false;
    car.flip_timer = 0.0;
    car.time_since_jump = 0.0;
    car.jump_timer = 0.0;
}

fn update_flags(car: &mut Car) {
    let speed = length(car.vel);
    car.is_supersonic = if car.is_supersonic { speed > SUPERSONIC_START - 50.0 } else { speed >= SUPERSONIC_START };
    car.can_dodge = !car.on_ground && can_dodge_now(car);
    car.dodge_time_left = if car.can_dodge { (DODGE_WINDOW - car.time_since_jump).max(0.0) } else { 0.0 };
}

fn contact_impulse(car: &mut Car, p: V3, n: V3) {
    let lever = p - car.pos;
    let point_vel = car.vel + cross(car.angvel, lever);
    let closing = dot(point_vel, n);
    if closing >= 0.0 {
        return;
    }
    let right = car_right(car);
    let torque_arm = cross(lever, n);
    let inr = inertia();
    let spin_change = car.fwd * (dot(torque_arm, car.fwd) / inr[0])
        + right * (dot(torque_arm, right) / inr[1])
        + car.up * (dot(torque_arm, car.up) / inr[2]);
    let effective = 1.0 / CAR_MASS + dot(cross(spin_change, lever), n);
    let j = -(1.0 + BODY_RESTITUTION) * closing / effective;
    car.vel = car.vel + n * (j / CAR_MASS);
    car.angvel = car.angvel + spin_change * j;
    let spin = length(car.angvel);
    if spin > CAR_MAX_ANG {
        car.angvel = car.angvel * (CAR_MAX_ANG / spin);
    }
}

fn step_car(car: &mut Car, ctl: &Ctl, dt: f64) {
    let jump_pressed = ctl.jump && !car.jump_held_prev;
    car.jump_held_prev = ctl.jump;
    if car.leave_timer > 0.0 {
        car.leave_timer -= dt;
    }

    let mut right = car_right(car);
    let mut lowest_d = f64::INFINITY;
    let mut lowest_n = UP;
    let mut first = true;
    for w in WHEELS.iter() {
        let p = local_point(car, right, *w);
        let (d, n) = arena_query(p.x, p.y, p.z);
        if first || d < lowest_d {
            lowest_d = d;
            lowest_n = n;
            first = false;
        }
    }
    let grounded = car.leave_timer <= 0.0 && lowest_d <= 3.0 && dot(car.up, lowest_n) > 0.35 && lowest_n.z > -0.3;

    let boosting = ctl.boost && car.boost > 0.0;
    car.boosting = boosting;
    if boosting {
        car.boost = (car.boost - BOOST_USE_RATE * dt).max(0.0);
    }

    if grounded {
        if !car.on_ground {
            land_car(car);
        }
        car.on_ground = true;
        let n = lowest_n;

        car.up = normalize(car.up + (n - car.up) * (1.0f64).min(18.0 * dt), UP);
        car.fwd = normalize(car.fwd - car.up * dot(car.fwd, car.up), FWD);
        car.pos = car.pos - n * lowest_d;
        car.vel = car.vel - n * dot(car.vel, n);

        let vf = dot(car.vel, car.fwd);
        let throttle = ctl.throttle;
        let accel;
        if throttle.abs() > 0.01 {
            accel = if vf * throttle >= 0.0 {
                throttle * THROTTLE_ACCEL * (0.0f64).max(1.0 - vf.abs() / THROTTLE_MAX_SPEED)
            } else {
                throttle * BRAKE_ACCEL
            };
        } else {
            accel = -sign(vf) * COAST_DECEL;
        }
        let mut vf_new = vf + accel * dt;
        if throttle.abs() <= 0.01 && vf * vf_new < 0.0 {
            vf_new = 0.0;
        }
        if boosting {
            vf_new += BOOST_ACCEL * dt;
        }
        car.vel = car.vel + car.fwd * (vf_new - vf);

        let vf_now = dot(car.vel, car.fwd);
        let angle = lerp_table(&STEER_TABLE, vf_now.abs()) * if ctl.handbrake { 1.5 } else { 1.0 };
        let target_yaw = vf_now * (angle * ctl.steer).tan() / WHEELBASE;
        car.yaw_rate += (target_yaw - car.yaw_rate) * (1.0f64).min(16.0 * dt);
        let turn = car.yaw_rate * dt;
        car.fwd = rotate_around(car.fwd, car.up, turn);
        car.vel = rotate_around(car.vel, car.up, turn * if ctl.handbrake { 0.15 } else { 1.0 });

        let side = cross(car.fwd, car.up);
        let slip = dot(car.vel, side);
        car.vel = car.vel - side * (slip * (1.0 - (-(if ctl.handbrake { 1.2 } else { 14.0 }) * dt).exp()));

        let g = v3(0.0, 0.0, -GRAVITY);
        car.vel = car.vel + (g - n * dot(g, n)) * dt;
        car.angvel = car.up * car.yaw_rate;

        if jump_pressed {
            car.vel = car.vel + car.up * JUMP_IMPULSE;
            car.is_jumping = true;
            car.jump_timer = 0.0;
            car.has_jumped = true;
            car.time_since_jump = 0.0;
            car.leave_timer = 0.08;
            car.on_ground = false;
        }
    } else {
        car.on_ground = false;
        car.yaw_rate = 0.0;
        car.time_since_jump += dt;

        if car.is_jumping {
            if ctl.jump && car.jump_timer < JUMP_HOLD_MAX {
                car.vel = car.vel + car.up * (JUMP_HOLD_ACCEL * dt);
                car.jump_timer += dt;
            } else if !ctl.jump && car.jump_timer >= 0.025 {
                car.is_jumping = false;
            }
            if car.jump_timer >= JUMP_HOLD_MAX {
                car.is_jumping = false;
            }
        }

        if jump_pressed && can_dodge_now(car) {
            let dir_in = [-ctl.pitch, ctl.roll];
            let magnitude = dir_in[0].hypot(dir_in[1]);
            car.has_jumped = true;
            if magnitude < 0.1 {
                car.vel = car.vel + car.up * JUMP_IMPULSE;
                car.has_double_jumped = true;
            } else {
                let d = [dir_in[0] / magnitude, dir_in[1] / magnitude];
                let flat_fwd = normalize(v3(car.fwd.x, car.fwd.y, 0.0), FWD);
                let flat_right = v3(-flat_fwd.y, flat_fwd.x, 0.0);
                let vf = dot(car.vel, flat_fwd);
                let ratio = (1.0f64).min(vf.abs() / CAR_MAX_SPEED);
                let mut impulse_forward = FLIP_IMPULSE * d[0];
                if d[0] * vf >= 0.0 {
                    impulse_forward *= 1.0 + 0.9 * ratio;
                }
                let impulse_side = FLIP_IMPULSE * d[1] * 0.9;
                car.vel = car.vel + (flat_fwd * impulse_forward + flat_right * impulse_side);
                car.has_flipped = true;
                car.is_flipping = true;
                car.is_jumping = false;
                car.flip_timer = 0.0;
                car.flip_local = d;
            }
        }

        car.vel.z -= GRAVITY * dt;
        if boosting {
            car.vel = car.vel + car.fwd * (BOOST_ACCEL * dt);
        }

        right = car_right(car);
        if car.is_flipping {
            car.flip_timer += dt;
            if car.flip_timer < FLIP_TIME {
                let d = car.flip_local;
                let mut cancel = 0.0;
                if d[0].abs() > 0.1 {
                    cancel = clamp(ctl.pitch * sign(d[0]), 0.0, 1.0);
                }
                let w_right = FLIP_SPIN * d[0] * (1.0 - cancel);
                let w_fwd = -FLIP_SPIN * d[1];
                car.angvel = right * w_right + car.fwd * w_fwd;
                if car.flip_timer >= 0.15 && car.flip_timer < 0.21 {
                    car.vel.z *= (0.5f64).powf(dt / 0.06);
                }
            } else {
                car.is_flipping = false;
            }
        } else {
            let pitch = ctl.pitch;
            let roll = ctl.roll;
            let yaw = ctl.yaw;
            let mut w_f = dot(car.angvel, car.fwd);
            let mut w_r = dot(car.angvel, right);
            let mut w_u = dot(car.angvel, car.up);
            w_r += (-pitch * AIR_PITCH - DAMP_PITCH * w_r * (1.0 - pitch.abs())) * dt;
            w_f += (-roll * AIR_ROLL - DAMP_ROLL * w_f * (1.0 - roll.abs())) * dt;
            w_u += (yaw * AIR_YAW - DAMP_YAW * w_u * (1.0 - yaw.abs())) * dt;
            car.angvel = car.fwd * w_f + right * w_r + car.up * w_u;
        }
        let spin = length(car.angvel);
        let spin_limit = if car.is_flipping { FLIP_SPIN } else { CAR_MAX_ANG };
        if spin > spin_limit {
            car.angvel = car.angvel * (spin_limit / spin);
        }

        if spin > 1e-6 {
            let axis = car.angvel * (1.0 / length(car.angvel));
            let angle = length(car.angvel) * dt;
            car.fwd = rotate_around(car.fwd, axis, angle);
            car.up = rotate_around(car.up, axis, angle);
            car.up = normalize(car.up - car.fwd * dot(car.up, car.fwd), UP);
            car.fwd = normalize(car.fwd, FWD);
        }
    }

    let speed = length(car.vel);
    if speed > CAR_MAX_SPEED {
        car.vel = car.vel * (CAR_MAX_SPEED / speed);
    }
    car.pos = car.pos + car.vel * dt;

    right = car_right(car);
    let mut touching = false;
    if !grounded {
        let corners = hitbox_corners();
        for probe in WHEELS.iter().chain(corners.iter()) {
            let p = local_point(car, right, *probe);
            let (d, n) = arena_query(p.x, p.y, p.z);
            if d < 0.5 {
                touching = true;
            }
            if d < 0.0 {
                car.pos = car.pos - n * (d * 0.8);
                contact_impulse(car, p, n);
            }
        }
    }
    car.contact_now = touching && !grounded;
    car.surface_time = if car.contact_now { car.surface_time + dt } else { (car.surface_time - dt * 4.0).max(0.0) };
    if car.contact_now && car.surface_time > DODGE_RESET_DELAY && !can_dodge_now(car) {
        car.has_double_jumped = false;
        car.has_flipped = false;
        car.is_flipping = false;
        car.flip_timer = 0.0;
        car.time_since_jump = 0.0;
    }
    update_flags(car);
}

/* ------------------------------ car / car ------------------------------ */

fn car_car_overlap(a: &Car, b: &Car) -> Option<(f64, V3)> {
    let ra = car_right(a);
    let rb = car_right(b);
    let ca = hitbox_center(a, ra);
    let cb = hitbox_center(b, rb);
    let axes_a = [a.fwd, ra, a.up];
    let axes_b = [b.fwd, rb, b.up];
    let centre = cb - ca;
    if length(centre) > 200.0 {
        return None;
    }
    let mut candidates: Vec<V3> = Vec::with_capacity(15);
    candidates.extend_from_slice(&axes_a);
    candidates.extend_from_slice(&axes_b);
    for x in axes_a.iter() {
        for y in axes_b.iter() {
            let c = cross(*x, *y);
            if length(c) > 1e-4 {
                candidates.push(normalize(c, UP));
            }
        }
    }
    let mut best: Option<(f64, V3)> = None;
    for axis in candidates {
        let mut radius_a = 0.0;
        let mut radius_b = 0.0;
        for i in 0..3 {
            radius_a += dot(axes_a[i], axis).abs() * HITBOX_HALF[i];
            radius_b += dot(axes_b[i], axis).abs() * HITBOX_HALF[i];
        }
        let distance = dot(centre, axis);
        let overlap = radius_a + radius_b - distance.abs();
        if overlap <= 0.0 {
            return None;
        }
        if best.is_none() || overlap < best.unwrap().0 {
            best = Some((overlap, if distance >= 0.0 { axis } else { axis * -1.0 }));
        }
    }
    best
}

fn resolve_car_car(a: &mut Car, b: &mut Car) {
    if let Some((depth, normal)) = car_car_overlap(a, b) {
        let half = depth / 2.0 + 0.01;
        a.pos = a.pos - normal * half;
        b.pos = b.pos + normal * half;
        let closing = dot(b.vel - a.vel, normal);
        if closing < 0.0 {
            let j = -(1.0 + 0.15) * closing / 2.0;
            a.vel = a.vel - normal * j;
            b.vel = b.vel + normal * j;
        }
    }
}

/* ------------------------------ ball ------------------------------ */

#[derive(Clone, Debug)]
pub struct Ball {
    pub pos: V3,
    pub vel: V3,
    pub angvel: V3,
}

pub fn new_ball() -> Ball {
    Ball { pos: v3(0.0, 0.0, BALL_RADIUS), vel: v3(0.0, 0.0, 0.0), angvel: v3(0.0, 0.0, 0.0) }
}

fn ball_surface_contact(ball: &mut Ball, n: V3, penetration: f64) {
    ball.pos = ball.pos + n * penetration;
    let vn = dot(ball.vel, n);
    if vn >= 0.0 {
        return;
    }
    let jn = -(1.0 + BALL_RESTITUTION) * vn * BALL_MASS;
    ball.vel = ball.vel + n * (-(1.0 + BALL_RESTITUTION) * vn);
    let contact_offset = n * -BALL_RADIUS;
    let surface_vel = ball.vel + cross(ball.angvel, contact_offset);
    let tangent = surface_vel - n * dot(surface_vel, n);
    let slide = length(tangent);
    if slide > 1e-6 {
        let direction = tangent * (1.0 / slide);
        let needed = slide * BALL_MASS / 3.5;
        let impulse = needed.min(BALL_FRICTION * jn);
        let jt = direction * -impulse;
        ball.vel = ball.vel + jt * (1.0 / BALL_MASS);
        let inertia = 0.4 * BALL_MASS * BALL_RADIUS * BALL_RADIUS;
        ball.angvel = ball.angvel + cross(contact_offset, jt) * (1.0 / inertia);
    }
}

fn step_ball(ball: &mut Ball, dt: f64) {
    ball.vel.z -= GRAVITY * dt;
    ball.vel = ball.vel * (1.0 - BALL_DRAG).powf(dt);
    let speed = length(ball.vel);
    if speed > BALL_MAX_SPEED {
        ball.vel = ball.vel * (BALL_MAX_SPEED / speed);
    }
    let spin = length(ball.angvel);
    if spin > BALL_MAX_ANG {
        ball.angvel = ball.angvel * (BALL_MAX_ANG / spin);
    }
    ball.pos = ball.pos + ball.vel * dt;
    let (d, n) = arena_query(ball.pos.x, ball.pos.y, ball.pos.z);
    if d < BALL_RADIUS {
        ball_surface_contact(ball, n, BALL_RADIUS - d);
    }
}

struct BallCarContact {
    normal: V3,
    penetration: f64,
    point: V3,
    rel_pos: V3,
}

fn ball_car_contact(ball: &Ball, car: &Car) -> Option<BallCarContact> {
    let right = car_right(car);
    let centre = hitbox_center(car, right);
    let rel = ball.pos - centre;
    if length(rel) > 300.0 {
        return None;
    }
    let axes = [car.fwd, right, car.up];
    let local = [dot(axes[0], rel), dot(axes[1], rel), dot(axes[2], rel)];
    let clamped = [
        clamp(local[0], -HITBOX_HALF[0], HITBOX_HALF[0]),
        clamp(local[1], -HITBOX_HALF[1], HITBOX_HALF[1]),
        clamp(local[2], -HITBOX_HALF[2], HITBOX_HALF[2]),
    ];
    let delta = [local[0] - clamped[0], local[1] - clamped[1], local[2] - clamped[2]];
    let mut distance = (delta[0] * delta[0] + delta[1] * delta[1] + delta[2] * delta[2]).sqrt();
    let normal;
    if distance < 1e-6 {
        let mut axis_index = 0;
        let mut best = f64::INFINITY;
        for i in 0..3 {
            let gap = HITBOX_HALF[i] - local[i].abs();
            if gap < best {
                best = gap;
                axis_index = i;
            }
        }
        normal = axes[axis_index] * if local[axis_index] >= 0.0 { 1.0 } else { -1.0 };
        distance = -best;
    } else {
        normal = normalize(axes[0] * delta[0] + axes[1] * delta[1] + axes[2] * delta[2], UP);
    }
    if distance >= BALL_RADIUS {
        return None;
    }
    let point = centre + (axes[0] * clamped[0] + axes[1] * clamped[1] + axes[2] * clamped[2]);
    Some(BallCarContact { normal, penetration: BALL_RADIUS - distance, point, rel_pos: rel })
}

fn resolve_ball_car(ball: &mut Ball, car: &mut Car, index: usize, time: f64, touches: &mut Vec<usize>) {
    let contact = match ball_car_contact(ball, car) {
        Some(c) => c,
        None => {
            car.touching_ball = false;
            return;
        }
    };
    let n = contact.normal;
    ball.pos = ball.pos + n * contact.penetration;

    let lever = contact.point - car.pos;
    let car_point_vel = car.vel + cross(car.angvel, lever);
    let rel_vel = ball.vel - car_point_vel;
    let closing = dot(rel_vel, n);
    if closing < 0.0 {
        let effective_mass = 1.0 / (1.0 / BALL_MASS + 1.0 / CAR_MASS);
        let j = -(1.0 + 0.1) * closing * effective_mass;
        ball.vel = ball.vel + n * (j / BALL_MASS);
        car.vel = car.vel - n * (j / CAR_MASS);
    }

    if !car.touching_ball {
        let rel_speed = length(rel_vel).min(4600.0);
        let scaled = v3(contact.rel_pos.x, contact.rel_pos.y, contact.rel_pos.z * 0.35);
        let mut hit_dir = normalize(scaled, UP);
        hit_dir = normalize(hit_dir - car.fwd * (dot(car.fwd, hit_dir) * 0.35), UP);
        ball.vel = ball.vel + hit_dir * (rel_speed * lerp_table(&HIT_FACTOR_TABLE, rel_speed));
        touches.push(index);
        car.last_touch_time = time;
    }
    car.touching_ball = true;
    let speed = length(ball.vel);
    if speed > BALL_MAX_SPEED {
        ball.vel = ball.vel * (BALL_MAX_SPEED / speed);
    }
}

/* ------------------------------ engine ------------------------------ */

#[derive(Clone, Copy, Debug)]
pub struct Pad {
    pub active: bool,
    pub time_left: f64,
}

pub const GOAL_NONE: u8 = 0;
pub const GOAL_BLUE: u8 = 1; // ball in the +y goal: blue scored
pub const GOAL_ORANGE: u8 = 2;

#[derive(Clone)]
pub struct Engine {
    pub cars: Vec<Car>,
    pub ball: Ball,
    pub pads: [Pad; 34],
    pub time: f64,
    /// Touches (car indices) since the caller last cleared it, and the goal seen this tick.
    pub touches: Vec<usize>,
    pub goal: u8,
}

impl Engine {
    /// Two cars (blue = index 0, orange = index 1) as in the one-car training environment; kickoff spawns are not used.
    pub fn new(cars_per_team: usize) -> Engine {
        let mut cars = Vec::new();
        for team in 0..2u8 {
            for _ in 0..cars_per_team {
                cars.push(new_car(team));
            }
        }
        Engine { cars, ball: new_ball(), pads: [Pad { active: true, time_left: 0.0 }; 34], time: 0.0, touches: Vec::new(), goal: GOAL_NONE }
    }

    pub fn tick(&mut self, controls: &[Ctl]) {
        let dt = DT;
        self.time += dt;
        let default = Ctl::default();
        for (i, car) in self.cars.iter_mut().enumerate() {
            step_car(car, controls.get(i).unwrap_or(&default), dt);
        }
        let n = self.cars.len();
        for i in 0..n {
            for j in (i + 1)..n {
                let (left, right) = self.cars.split_at_mut(j);
                resolve_car_car(&mut left[i], &mut right[0]);
            }
        }
        step_ball(&mut self.ball, dt);
        let time = self.time;
        for i in 0..n {
            resolve_ball_car(&mut self.ball, &mut self.cars[i], i, time, &mut self.touches);
        }
        self.update_pads(dt);
        if self.goal == GOAL_NONE {
            if self.ball.pos.y > FIELD_Y + BALL_RADIUS {
                self.goal = GOAL_BLUE;
            } else if self.ball.pos.y < -FIELD_Y - BALL_RADIUS {
                self.goal = GOAL_ORANGE;
            }
        }
    }

    fn update_pads(&mut self, dt: f64) {
        for i in 0..34 {
            let big = (PAD_POSITIONS[i][2] - 73.0).abs() < 0.5;
            if !self.pads[i].active {
                self.pads[i].time_left -= dt;
                if self.pads[i].time_left <= 0.0 {
                    self.pads[i].active = true;
                    self.pads[i].time_left = 0.0;
                }
                continue;
            }
            let position = PAD_POSITIONS[i];
            let radius = if big { 208.0 } else { 144.0 };
            for car in self.cars.iter_mut() {
                if car.boost >= BOOST_MAX {
                    continue;
                }
                if (car.pos.z - position[2]).abs() > 165.0 {
                    continue;
                }
                if (car.pos.x - position[0]).hypot(car.pos.y - position[1]) > radius {
                    continue;
                }
                car.boost = (car.boost + if big { 100.0 } else { 12.0 }).min(BOOST_MAX);
                self.pads[i].active = false;
                self.pads[i].time_left = if big { 10.0 } else { 4.0 };
                break;
            }
        }
    }

    pub fn clear_events(&mut self) {
        self.touches.clear();
        self.goal = GOAL_NONE;
    }
}
