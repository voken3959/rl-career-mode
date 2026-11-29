#!/usr/bin/env python3
"""Fast air-dribble PPO: the Rust environment (training/fast) steps thousands of cars at once, PyTorch learns (CPU or GPU).

  python training/fast/train.py                                   # new run, all cores, until Ctrl+C
  python training/fast/train.py --resume-js training/out/state.json   # continue the policy trained by train.mjs
  python training/fast/train.py --resume                          # continue a previous fast run
Writes training/out/airdribble.json (copy it to assets/airdribble.json) and training/out/fast_state.pt.
"""
import argparse
import json
import math
import os
import signal
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from fastenv import DEFAULT_MIX, HEADS, KINDS, OBS, FastEnv

LOGITS = sum(HEADS)
# Position of each head's logits inside a padded (6 heads x 3) layout; the two-way heads leave one slot masked.
SLOTS = []
for h, n in enumerate(HEADS):
    SLOTS += [h * 3 + k for k in range(n)]


def mlp(hidden, out, last_scale):
    net = nn.Sequential(nn.Linear(OBS, hidden), nn.Tanh(), nn.Linear(hidden, hidden), nn.Tanh(), nn.Linear(hidden, out))
    with torch.no_grad():
        net[4].weight.mul_(last_scale)
        net[4].bias.zero_()
    return net


class Agent(nn.Module):
    def __init__(self, hidden):
        super().__init__()
        self.hidden = hidden
        self.pi = mlp(hidden, LOGITS, 0.01)
        self.v = mlp(hidden, 1, 1.0)
        self.register_buffer("slots", torch.tensor(SLOTS, dtype=torch.long), persistent=False)

    def padded(self, obs):
        logits = self.pi(obs)
        out = torch.full((obs.shape[0], len(HEADS) * 3), -1e9, device=obs.device, dtype=logits.dtype)
        out[:, self.slots] = logits
        return out.view(-1, len(HEADS), 3)

    def dist(self, obs):
        return torch.distributions.Categorical(logits=self.padded(obs))

    def value(self, obs):
        return self.v(obs).squeeze(-1)


def load_flat(net, flat):
    """Loads the flat layout of train.mjs (all weight matrices, then all biases)."""
    sizes = [OBS, net[0].out_features, net[2].out_features, net[4].out_features]
    ws, bs, at = [], [], 0
    for i in range(3):
        n = sizes[i] * sizes[i + 1]
        ws.append(np.array(flat[at:at + n], dtype=np.float32).reshape(sizes[i + 1], sizes[i]))
        at += n
    for i in range(3):
        n = sizes[i + 1]
        bs.append(np.array(flat[at:at + n], dtype=np.float32))
        at += n
    with torch.no_grad():
        for i, layer in enumerate((net[0], net[2], net[4])):
            layer.weight.copy_(torch.from_numpy(ws[i]))
            layer.bias.copy_(torch.from_numpy(bs[i]))


def export_policy(agent, steps, path):
    layers = []
    for layer in (agent.pi[0], agent.pi[2], agent.pi[4]):
        w = layer.weight.detach().cpu().numpy()
        b = layer.bias.detach().cpu().numpy()
        layers.append({"in": int(w.shape[1]), "out": int(w.shape[0]), "w": np.round(w, 5).ravel().tolist(), "b": np.round(b, 5).tolist()})
    data = {"version": 1, "obsSize": OBS, "heads": HEADS, "hidden": agent.hidden, "trainedSteps": int(steps), "layers": layers}
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f)
    os.replace(tmp, path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--envs", type=int, default=1024, help="cars simulated at once")
    ap.add_argument("--horizon", type=int, default=64, help="steps per car per iteration")
    ap.add_argument("--hidden", type=int, default=64)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--entropy", type=float, default=0.01)
    ap.add_argument("--minibatch", type=int, default=4096)
    ap.add_argument("--epochs", type=int, default=3)
    ap.add_argument("--mix", type=str, default=None, help='e.g. {"fly":0.15,"loft":0.3,"bounce":0.15,"roll":0.25,"wall":0.15}')
    ap.add_argument("--minutes", type=float, default=0)
    ap.add_argument("--max-steps", type=float, default=0, help="stop after this many steps")
    ap.add_argument("--device", default="auto")
    ap.add_argument("--threads", type=int, default=0, help="environment threads (default: all cores)")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out"))
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--resume-js", default=None, help="state.json written by train.mjs")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--save-every", type=int, default=10)
    a = ap.parse_args()

    device = torch.device("cuda" if (a.device == "auto" and torch.cuda.is_available()) else ("cpu" if a.device == "auto" else a.device))
    cores = os.cpu_count() or 1
    torch.set_num_threads(cores)
    torch.manual_seed(a.seed)
    os.makedirs(a.out, exist_ok=True)
    state_path = os.path.join(a.out, "fast_state.pt")

    mix = list(DEFAULT_MIX)
    if a.mix:
        m = json.loads(a.mix)
        mix = [float(m.get(k, 0)) for k in KINDS]

    total_steps = 0
    iteration = 0
    hidden = a.hidden
    js = None
    if a.resume_js:
        js = json.load(open(a.resume_js))
        n = len(js["policy"])
        hidden = int(round((-52 + math.sqrt(52 * 52 + 4 * (n - 16))) / 2))
        total_steps = int(js.get("totalSteps", 0))
        iteration = int(js.get("iteration", 0))
    ckpt = None
    if a.resume and os.path.exists(state_path):
        ckpt = torch.load(state_path, map_location="cpu")
        hidden = ckpt["hidden"]
        total_steps, iteration = ckpt["steps"], ckpt["iteration"]

    agent = Agent(hidden).to(device)
    if js is not None:
        load_flat(agent.pi, js["policy"])
        load_flat(agent.v, js["value"])
        print(f"continuing the policy from {a.resume_js} ({total_steps/1e6:.1f}M steps, hidden {hidden})")
    opt_pi = torch.optim.Adam(agent.pi.parameters(), lr=a.lr)
    opt_v = torch.optim.Adam(agent.v.parameters(), lr=a.lr)
    if ckpt is not None:
        agent.load_state_dict(ckpt["model"])
        opt_pi.load_state_dict(ckpt["opt_pi"])
        opt_v.load_state_dict(ckpt["opt_v"])
        print(f"resumed at {total_steps/1e6:.1f}M steps")

    N, T = a.envs, a.horizon
    env = FastEnv(N, seed=a.seed * 1000003 + iteration, mix=mix, threads=a.threads or cores)
    gamma, lam, clip, vcoef = 0.99, 0.95, 0.2, 0.5

    stop = {"now": False}
    signal.signal(signal.SIGINT, lambda *_: (stop.__setitem__("now", True), print("\nstopping after this iteration...")))

    def save(tag=""):
        export_policy(agent, total_steps, os.path.join(a.out, "airdribble.json"))
        torch.save({"model": agent.state_dict(), "opt_pi": opt_pi.state_dict(), "opt_v": opt_v.state_dict(), "hidden": hidden, "steps": total_steps, "iteration": iteration}, state_path)
        if tag:
            print(f"  saved {tag}")

    print(f"fast training: {N} cars x {T} steps per iteration on {device}, {a.threads or cores} environment threads, hidden {hidden}, mix {dict(zip(KINDS, mix))}")
    started = time.time()
    obs_b = torch.zeros((T, N, OBS), device=device)
    act_b = torch.zeros((T, N, len(HEADS)), dtype=torch.long, device=device)
    logp_b = torch.zeros((T, N), device=device)
    val_b = torch.zeros((T, N), device=device)
    rew_b = torch.zeros((T, N), device=device)
    done_b = torch.zeros((T, N), device=device)

    while not stop["now"]:
        t0 = time.time()
        rows = []
        with torch.no_grad():
            for t in range(T):
                o = torch.from_numpy(env.obs).to(device, copy=True)
                d = agent.dist(o)
                act = d.sample()
                obs_b[t] = o
                act_b[t] = act
                logp_b[t] = d.log_prob(act).sum(1)
                val_b[t] = agent.value(o)
                _, rew, done, info = env.step(act.to("cpu").numpy().astype(np.int32))
                rew_b[t] = torch.from_numpy(rew).to(device)
                done_b[t] = torch.from_numpy(done.astype(np.float32)).to(device)
                if done.any():
                    rows.append(info[done == 1].copy())
            last_val = agent.value(torch.from_numpy(env.obs).to(device, copy=True))
            adv = torch.zeros((T, N), device=device)
            gae = torch.zeros(N, device=device)
            for t in reversed(range(T)):
                nv = last_val if t == T - 1 else val_b[t + 1]
                nonterm = 1.0 - done_b[t]
                delta = rew_b[t] + gamma * nv * nonterm - val_b[t]
                gae = delta + gamma * lam * nonterm * gae
                adv[t] = gae
            ret = adv + val_b
        t_collect = time.time() - t0

        B = T * N
        fo, fa, fl, fadv, fret = obs_b.view(B, OBS), act_b.view(B, -1), logp_b.view(B), adv.view(B), ret.view(B)
        fadv = (fadv - fadv.mean()) / (fadv.std() + 1e-8)
        ent_sum = kl_sum = 0.0
        batches = 0
        for _ in range(a.epochs):
            perm = torch.randperm(B, device=device)
            for s in range(0, B, a.minibatch):
                idx = perm[s:s + a.minibatch]
                d = agent.dist(fo[idx])
                new_logp = d.log_prob(fa[idx]).sum(1)
                ratio = torch.exp(new_logp - fl[idx])
                ad = fadv[idx]
                surr = torch.min(ratio * ad, torch.clamp(ratio, 1 - clip, 1 + clip) * ad)
                ent = d.entropy().sum(1).mean()
                loss_pi = -surr.mean() - a.entropy * ent
                opt_pi.zero_grad(set_to_none=True)
                loss_pi.backward()
                nn.utils.clip_grad_norm_(agent.pi.parameters(), 0.5)
                opt_pi.step()
                loss_v = vcoef * 0.5 * F.mse_loss(agent.value(fo[idx]), fret[idx])
                opt_v.zero_grad(set_to_none=True)
                loss_v.backward()
                nn.utils.clip_grad_norm_(agent.v.parameters(), 1.0)
                opt_v.step()
                ent_sum += ent.item()
                kl_sum += (fl[idx] - new_logp).mean().item()
                batches += 1
        total_steps += B
        iteration += 1
        dt = time.time() - t0

        eps = np.concatenate(rows) if rows else np.zeros((0, 8), dtype=np.float32)

        def avg(f):
            return float(f(eps).mean()) if len(eps) else 0.0

        def kind_touches(k):
            e = eps[eps[:, 4] == k]
            return f"{e[:, 0].mean():.1f}" if len(e) else "-"

        print(
            f"it {iteration}  steps {total_steps/1e6:.2f}M  return {avg(lambda e: e[:, 6]):.2f}  air touches/ep {avg(lambda e: e[:, 0]):.2f}"
            f"  streak>=3 {100*avg(lambda e: (e[:, 1] >= 3)):.0f}%  carry {avg(lambda e: e[:, 2] / 15):.2f}s  goals {100*avg(lambda e: e[:, 3]):.1f}%"
            f"  [{' '.join(f'{n} {kind_touches(k)}' for k, n in enumerate(KINDS))}]"
            f"  ent {ent_sum/max(1,batches):.2f} kl {kl_sum/max(1,batches):.3f}  {int(B/dt):,} steps/s (collect {t_collect:.1f}s, learn {dt-t_collect:.1f}s)",
            flush=True,
        )
        if iteration % a.save_every == 0:
            save()
        if a.minutes and (time.time() - started) / 60 >= a.minutes:
            stop["now"] = True
        if a.max_steps and total_steps >= a.max_steps:
            stop["now"] = True
    save("final")
    print(f"done: {total_steps} steps. Policy: {os.path.join(a.out, 'airdribble.json')}")


if __name__ == "__main__":
    main()
