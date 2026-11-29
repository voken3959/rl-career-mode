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

## Using two or more computers

Start the main run with `--listen`, then lend the other computers' cores with the helper. Each computer needs its own copy
of the repo (same version) and Node 20+, on the same network.

```
node training/train.mjs --listen 7777                 # main computer; press Enter to start once the helper has joined
node training/helper.mjs 192.168.1.20:7777            # other computer (the main one prints this line with its address)
```

With `--remote N` it starts by itself once N remote workers (cores, not computers) have joined. Optional `--key secret` on both sides keeps strangers
out, and `--workers N` on the helper sets how many cores it lends. All computers must be on the same fast local network
(wifi works, ethernet is better). Training runs in lock-step, so a much slower computer holds the others back: give it fewer
workers. If a helper drops out, the main run saves and stops; restart it with `--resume`. Only the main computer writes
`training/out/`. Stopping the main run stops the helpers.

## Watching progress

One line per iteration: mean return, **air touches per episode**, **streak>=3** (share of episodes with 3+ air touches
in a row, the real air-dribble signal), carry seconds, goals, and mean touches per scenario (fly = already carrying,
loft = ball popped up, bounce = ball dropped, roll = ball on the ground, wall = driving up a side wall toward a ball on the wall: the hardest ones). Checkpoints are written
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
