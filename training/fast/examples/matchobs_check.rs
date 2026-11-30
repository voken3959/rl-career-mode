// Compares the Rust match observation with the JS one (rl/matchobs.js) on states from matchobs_record.mjs.
//   cargo run --release --example matchobs_check -- states.txt
use airfast::engine::*;
use airfast::matchenv::*;

fn main() {
    let path = std::env::args().nth(1).expect("states file");
    let text = std::fs::read_to_string(path).unwrap();
    let mut worst = 0.0f32;
    let mut n = 0;
    for line in text.lines() {
        let v: Vec<f64> = line.split_whitespace().map(|s| s.parse().unwrap()).collect();
        let mut at = 0;
        let mut take = |k: usize| {
            let s = &v[at..at + k];
            at += k;
            s.to_vec()
        };
        let mut e = Engine::new(1);
        for k in 0..2 {
            let c = take(20);
            let car = &mut e.cars[k];
            car.pos = v3(c[0], c[1], c[2]);
            car.vel = v3(c[3], c[4], c[5]);
            car.angvel = v3(c[6], c[7], c[8]);
            car.fwd = v3(c[9], c[10], c[11]);
            car.up = v3(c[12], c[13], c[14]);
            car.boost = c[15];
            car.on_ground = c[16] == 1.0;
            car.can_dodge = c[17] == 1.0;
            car.has_jumped = c[18] == 1.0;
            car.has_double_jumped = c[19] == 1.0;
        }
        let b = take(9);
        e.ball.pos = v3(b[0], b[1], b[2]);
        e.ball.vel = v3(b[3], b[4], b[5]);
        e.ball.angvel = v3(b[6], b[7], b[8]);
        let pads = take(34);
        for i in 0..34 {
            e.pads[i].active = pads[i] == 1.0;
        }
        let mut prev = [[0.0f64; MACT]; 2];
        for k in 0..2 {
            let p = take(7);
            prev[k].copy_from_slice(&p);
        }
        for k in 0..2 {
            let expect = take(MOBS);
            let mut out = vec![0.0f32; MOBS];
            build_match_obs(&e, k, &prev[k], &mut out);
            for i in 0..MOBS {
                let d = (out[i] as f64 - expect[i]).abs() as f32;
                if d > worst {
                    worst = d;
                    if d > 1e-4 {
                        println!("state {} car {} obs[{}]: rust {} js {}", n, k, i, out[i], expect[i]);
                    }
                }
            }
        }
        n += 1;
    }
    println!("{} states, worst difference between Rust and JS observations: {:e}", n, worst);
}
