// Replays episodes recorded by training/fast/parity_record.mjs (from the JS engine) in the Rust engine and reports how
// far the two drift apart. Usage: cargo run --release --example parity -- parity.txt
use airfast::engine::*;
use airfast::env::{build_obs, OBS};
use std::fs;

fn nums(line: &str) -> Vec<f64> {
    line.split_whitespace().skip(1).map(|t| t.parse::<f64>().unwrap()).collect()
}
fn v(a: &[f64]) -> V3 {
    v3(a[0], a[1], a[2])
}

fn main() {
    let path = std::env::args().nth(1).expect("recording file");
    let text = fs::read_to_string(path).unwrap();
    let mut lines = text.lines().peekable();
    let mut worst_by_step = vec![0.0f64; 64];
    let mut touch_mismatch = 0;
    let mut touch_total = 0;
    let mut episodes = 0;
    let mut obs_worst = 0.0f32;
    let mut obs_idx = vec![0.0f32; OBS];
    let mut ep_report: Vec<(String, f64)> = Vec::new();
    while let Some(head) = lines.next() {
        if !head.starts_with('E') {
            continue;
        }
        let name = head.split_whitespace().nth(1).unwrap().to_string();
        let steps: usize = head.split_whitespace().nth(2).unwrap().parse().unwrap();
        let init = nums(lines.next().unwrap());
        let mut e = Engine::new(1);
        {
            let c = &mut e.cars[0];
            c.pos = v(&init[0..3]);
            c.vel = v(&init[3..6]);
            c.angvel = v(&init[6..9]);
            c.fwd = v(&init[9..12]);
            c.up = v(&init[12..15]);
            c.boost = init[15];
            c.on_ground = init[16] > 0.5;
            c.has_jumped = init[17] > 0.5;
            c.has_double_jumped = init[18] > 0.5;
            c.has_flipped = init[19] > 0.5;
            c.is_jumping = init[20] > 0.5;
            c.is_flipping = init[21] > 0.5;
            c.can_dodge = init[22] > 0.5;
            c.time_since_jump = init[23];
        }
        e.ball.pos = v(&init[24..27]);
        e.ball.vel = v(&init[27..30]);
        e.ball.angvel = v(&init[30..33]);
        e.cars[1].pos = v(&init[33..36]);
        e.cars[1].vel = v3(0.0, 0.0, 0.0);
        let mut ep_worst = 0.0f64;
        let mut touched_rust = 0;
        for s in 0..steps {
            let a = nums(lines.next().unwrap());
            let ctl = Ctl { throttle: a[0], steer: a[1], yaw: a[1], pitch: a[2], roll: a[3], jump: a[4] > 0.5, boost: a[5] > 0.5, handbrake: false };
            let mut touches = 0;
            for _ in 0..8 {
                e.tick(&[ctl, Ctl::default()]);
                touches += e.touches.iter().filter(|&&c| c == 0).count();
                e.clear_events();
            }
            touched_rust += touches;
            let snap = nums(lines.next().unwrap());
            let cp = v(&snap[0..3]);
            let bp = v(&snap[17..20]);
            let err = length(e.cars[0].pos - cp).max(length(e.ball.pos - bp));
            ep_worst = ep_worst.max(err);
            if s < worst_by_step.len() {
                worst_by_step[s] = worst_by_step[s].max(err);
            }
            let o = nums(lines.next().unwrap());
            let mut mine = vec![0.0f32; OBS];
            let prev = [a[0], a[1], a[2], a[3], a[4], a[5]];
            build_obs(&e.cars[0], &e.ball, &prev, &mut mine);
            for k in 0..OBS {
                let dd = (mine[k] - o[k] as f32).abs();
                obs_worst = obs_worst.max(dd);
                if err < 1.0 { obs_idx[k] = obs_idx[k].max(dd); }
            }
            let js_touches = snap[snap.len() - 2] as usize;
            touch_total += 1;
            if js_touches != touches {
                touch_mismatch += 1;
            }
        }
        let _ = touched_rust;
        ep_report.push((name, ep_worst));
        episodes += 1;
    }
    println!("episodes {}", episodes);
    for k in [0usize, 1, 4, 9, 19, 29, 39] {
        if k < worst_by_step.len() {
            println!("worst position error after step {:>2}: {:.4} uu", k + 1, worst_by_step[k]);
        }
    }
    println!("worst observation difference (any of the 34 numbers): {:.6}", obs_worst);
    println!("worst obs difference per index (episodes that did not diverge): {:?}", obs_idx.iter().map(|x| (x * 1e5).round() / 1e5).collect::<Vec<_>>());
    println!("steps where the touch count differs: {} / {}", touch_mismatch, touch_total);
    let mut sorted = ep_report.clone();
    sorted.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap());
    println!("worst episodes: {:?}", &sorted[..sorted.len().min(5)]);
    let n_bad = ep_report.iter().filter(|e| e.1 > 5.0).count();
    println!("episodes with error > 5 uu at any point: {} / {}", n_bad, episodes);
}
