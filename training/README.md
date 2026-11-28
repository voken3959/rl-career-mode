# Air-dribble training

Trains a small neural network (PPO, pure Node, no GPU or Python needed) to air dribble, on the same physics the game
uses, so there is no sim-to-sim gap. The game loads the result as an optional controller.

## Run

```
node training/train.mjs                       # all cores but one, until Ctrl+C
node training/train.mjs --workers 12 --hidden 128 --minutes 240
node training/train.mjs --resume              # continue from training/out/state.json
```

Needs Node 20+. Every worker simulates and computes gradients, so speed scales with cores (about 3k steps/s per core).
Reaching useful skill takes on the order of 100M-1B steps: leave it running for hours on a many-core machine.

Options: `--steps` (per worker per iteration, default 4096), `--lr`, `--entropy`, `--mix '{"fly":0.2,"loft":0.35,"bounce":0.2,"roll":0.25}'`.

## Watching progress

One line per iteration: mean return, **air touches per episode**, **streak>=3** (share of episodes with 3+ air touches
in a row, the real air-dribble signal), carry seconds, goals, and mean touches per scenario (fly = already carrying,
loft = ball popped up, bounce = ball dropped, roll = ball on the ground: the hardest one). Checkpoints are written
every 5 iterations to `training/out/airdribble.json`.

If it plateaus on `roll`/`loft`, raise their share with `--mix`, or raise `--entropy` (0.02) if the policy collapses early.

## Use it in the game

Copy `training/out/airdribble.json` to `assets/airdribble.json` and reload. The console prints
"Learned air-dribble policy loaded." and bots then use it instead of the scripted air dribble (same start rules, the
ranks that air dribble are unchanged). Delete the file to go back to the scripted controller.

## Files

- `rl/airobs.js`: observation (34 numbers, car frame, mirrored for orange) and action layout, shared with the game.
- `rl/airnet.js`: inference in the game. `training/airenv.js`: environment, scenarios and reward. `training/ppo.js`,
  `training/worker.js`, `training/train.mjs`: the learner.
- Changing the observation or action layout invalidates old weights (the game refuses mismatched files).
