// C API used by the Python trainer (training/fast/train.py): a batch of air-dribble environments stepped in parallel.
pub mod engine;
pub mod env;

use env::*;

pub struct Batch {
    envs: Vec<AirEnv>,
}

/// mix: 5 weights (fly, loft, bounce, roll, wall).
#[no_mangle]
pub extern "C" fn airfast_new(n: i32, seed: u64, mix: *const f64) -> *mut Batch {
    let m = unsafe { std::slice::from_raw_parts(mix, KINDS) };
    let mut mm = [0.0; KINDS];
    mm.copy_from_slice(m);
    let envs = (0..n as u64).map(|i| AirEnv::new(seed.wrapping_add(i.wrapping_mul(0x9E3779B97F4A7C15)), mm)).collect();
    Box::into_raw(Box::new(Batch { envs }))
}

#[no_mangle]
pub extern "C" fn airfast_free(p: *mut Batch) {
    if !p.is_null() {
        unsafe { drop(Box::from_raw(p)) };
    }
}

#[no_mangle]
pub extern "C" fn airfast_set_mix(p: *mut Batch, mix: *const f64) {
    let b = unsafe { &mut *p };
    let m = unsafe { std::slice::from_raw_parts(mix, KINDS) };
    for e in b.envs.iter_mut() {
        e.mix.copy_from_slice(m);
    }
}

/// Resets every environment and writes the first observations (n * 34 floats).
#[no_mangle]
pub extern "C" fn airfast_reset(p: *mut Batch, obs: *mut f32) {
    let b = unsafe { &mut *p };
    let n = b.envs.len();
    let obs = unsafe { std::slice::from_raw_parts_mut(obs, n * OBS) };
    for (i, e) in b.envs.iter_mut().enumerate() {
        e.reset();
        e.observe(&mut obs[i * OBS..(i + 1) * OBS]);
    }
}

/// Steps every environment once. actions: n * 6 int32. Finished episodes are reset automatically: their statistics
/// are written to info (n * 8 floats) and obs holds the first observation of the next episode.
#[no_mangle]
pub extern "C" fn airfast_step(p: *mut Batch, threads: i32, actions: *const i32, obs: *mut f32, rew: *mut f32, done: *mut u8, info: *mut f32) {
    let b = unsafe { &mut *p };
    let n = b.envs.len();
    let actions = unsafe { std::slice::from_raw_parts(actions, n * 6) };
    let obs = unsafe { std::slice::from_raw_parts_mut(obs, n * OBS) };
    let rew = unsafe { std::slice::from_raw_parts_mut(rew, n) };
    let done = unsafe { std::slice::from_raw_parts_mut(done, n) };
    let info = unsafe { std::slice::from_raw_parts_mut(info, n * INFO) };
    let t = (threads.max(1) as usize).min(n.max(1));
    let chunk = (n + t - 1) / t;
    std::thread::scope(|s| {
        for ((((envs, obs), (rew, done)), info), actions) in b
            .envs
            .chunks_mut(chunk)
            .zip(obs.chunks_mut(chunk * OBS))
            .zip(rew.chunks_mut(chunk).zip(done.chunks_mut(chunk)))
            .zip(info.chunks_mut(chunk * INFO))
            .zip(actions.chunks(chunk * 6))
        {
            s.spawn(move || {
                for (i, e) in envs.iter_mut().enumerate() {
                    let (r, d) = e.step(&actions[i * 6..(i + 1) * 6]);
                    rew[i] = r as f32;
                    done[i] = d as u8;
                    if d {
                        e.info(&mut info[i * INFO..(i + 1) * INFO]);
                        e.reset();
                    }
                    e.observe(&mut obs[i * OBS..(i + 1) * OBS]);
                }
            });
        }
    });
}
