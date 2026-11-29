# Fast training (Rust environment + PyTorch)

The same air-dribble training as `training/train.mjs`, about 10-20x faster per core: the physics, the environment and the
observation are a line-by-line Rust port of `rl/engine.js`, `training/airenv.js` and `rl/airobs.js` (checked against the
JavaScript engine: positions agree to 1e-11 uu, touches and observations match), and PyTorch does the learning, on a
GPU if you have one. It writes the same `airdribble.json` the game already loads.

## Setup (once)

1. Install Python 3.10+ and PyTorch: `pip install numpy torch` (for an NVIDIA GPU use the command from pytorch.org).
2. The Rust library: on Windows, `training/fast/airfast.dll` is built for you by GitHub Actions after the Rust sources
   change (Actions tab, "build-fast", or wait for the commit "Build airfast.dll"; re-download the repo afterwards). On
   Linux/macOS, or to build it yourself: install Rust (rustup.rs) and run `cargo build --release` in `training/fast`.

## Run

```
python training/fast/train.py --resume-js training/out/state.json    # continue the policy trained with train.mjs
python training/fast/train.py                                        # new policy
python training/fast/train.py --resume                              # continue a fast run
```

It uses all cores for the simulation and the GPU (if any) for learning. Ctrl+C saves. Output: `training/out/airdribble.json`
(copy to `assets/airdribble.json`) and `training/out/fast_state.pt`. The progress line is the same as before. Options:
`--envs` (cars at once, default 1024), `--horizon`, `--minibatch`, `--epochs`, `--lr`, `--entropy`, `--mix`, `--minutes`,
`--max-steps`, `--device cpu|cuda`, `--threads`. More `--envs` (4096+) makes better use of many cores and a GPU.

## Differences from the JavaScript trainer

- A goal is rewarded once. In `airenv.js` the goal event repeats on every remaining tick of the step, which multiplied the
  goal reward by up to 8, so `return` here is lower than in the old logs for the same play. Compare `streak>=3`, touches
  and carry instead.
- Adam optimiser state is not carried over from `state.json`, so the first minutes after switching are a little rough.
- Keep `training/fast/src` in step with `rl/engine.js`: if the game's physics change, update the Rust and re-run
  `node training/fast/parity_record.mjs 100 40 > parity.txt` then `cargo run --release --example parity -- parity.txt`
  (all errors should be about 1e-11).
