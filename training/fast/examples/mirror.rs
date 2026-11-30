// Symmetry check for the match observation: a situation and its 180-degree rotation (with the cars swapped) must give
// the blue car and the orange car identical observations.
use airfast::engine::*;
use airfast::matchenv::*;

fn rot(v: V3) -> V3 {
    v3(-v.x, -v.y, v.z)
}

fn main() {
    let mut worst = 0.0f32;
    let mut seed = 12345u64;
    let mut rnd = |a: f64, b: f64| {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        a + (b - a) * ((seed >> 11) as f64 / (1u64 << 53) as f64)
    };
    for _ in 0..500 {
        let mut a = Engine::new(1);
        for k in 0..2 {
            let yaw = rnd(-3.0, 3.0);
            let pitch = rnd(-0.7, 0.7);
            let c = &mut a.cars[k];
            c.pos = v3(rnd(-3500.0, 3500.0), rnd(-4500.0, 4500.0), rnd(17.0, 1500.0));
            c.vel = v3(rnd(-2000.0, 2000.0), rnd(-2000.0, 2000.0), rnd(-800.0, 800.0));
            c.angvel = v3(rnd(-4.0, 4.0), rnd(-4.0, 4.0), rnd(-4.0, 4.0));
            c.fwd = v3(-yaw.sin() * pitch.cos(), yaw.cos() * pitch.cos(), pitch.sin());
            c.up = v3(yaw.sin() * pitch.sin(), -yaw.cos() * pitch.sin(), pitch.cos());
            c.boost = rnd(0.0, 100.0);
            c.on_ground = rnd(0.0, 1.0) < 0.5;
            c.can_dodge = rnd(0.0, 1.0) < 0.5;
            c.has_jumped = rnd(0.0, 1.0) < 0.5;
            c.has_double_jumped = rnd(0.0, 1.0) < 0.5;
        }
        a.ball.pos = v3(rnd(-3500.0, 3500.0), rnd(-4500.0, 4500.0), rnd(93.0, 1500.0));
        a.ball.vel = v3(rnd(-3000.0, 3000.0), rnd(-3000.0, 3000.0), rnd(-1000.0, 1000.0));
        a.ball.angvel = v3(rnd(-5.0, 5.0), rnd(-5.0, 5.0), rnd(-5.0, 5.0));
        for p in a.pads.iter_mut() {
            p.active = rnd(0.0, 1.0) < 0.6;
        }
        // b = a rotated 180 degrees with the two cars swapped (car 1 of b is car 0 of a rotated, and vice versa).
        let mut b = a.clone();
        b.cars[0] = a.cars[1].clone();
        b.cars[1] = a.cars[0].clone();
        b.cars[0].team = 0;
        b.cars[1].team = 1;
        for c in b.cars.iter_mut() {
            c.pos = rot(c.pos);
            c.vel = rot(c.vel);
            c.angvel = rot(c.angvel);
            c.fwd = rot(c.fwd);
            c.up = rot(c.up);
        }
        b.ball.pos = rot(a.ball.pos);
        b.ball.vel = rot(a.ball.vel);
        b.ball.angvel = rot(a.ball.angvel);
        // pads: position i of a maps to the pad at the rotated position in b
        let mut pads = a.pads;
        for i in 0..34 {
            for j in 0..34 {
                let (pi, pj) = (PAD_POSITIONS[i], PAD_POSITIONS[j]);
                if (pi[0] + pj[0]).abs() < 1.0 && (pi[1] + pj[1]).abs() < 1.0 {
                    pads[j] = a.pads[i];
                }
            }
        }
        b.pads = pads;
        let prev = [0.5, -1.0, 1.0, 0.0, 1.0, 0.0, 1.0];
        let mut oa = vec![0.0f32; MOBS];
        let mut ob = vec![0.0f32; MOBS];
        // car 0 (blue) in a  <->  car 1 (orange) of b is the rotated copy of a's car 0
        build_match_obs(&a, 0, &prev, &mut oa);
        build_match_obs(&b, 1, &prev, &mut ob);
        for k in 0..MOBS {
            worst = worst.max((oa[k] - ob[k]).abs());
        }
        build_match_obs(&a, 1, &prev, &mut oa);
        build_match_obs(&b, 0, &prev, &mut ob);
        for k in 0..MOBS {
            worst = worst.max((oa[k] - ob[k]).abs());
        }
    }
    println!("worst observation difference between a situation and its rotated copy: {:e}", worst);
}
