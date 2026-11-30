#!/usr/bin/env python3
"""Self-play training of a full 1v1 match bot (Rust match environment + PyTorch PPO).

  python training/fast/train_match.py                 # new bot, all cores, until Ctrl+C
  python training/fast/train_match.py --resume       # continue
Writes training/out/ownbot.json (copy to assets/ownbot.json, play it with ?tier=own) and training/out/match_state.pt.
Both cars are played by the same network (the orange car sees the field rotated), so it plays itself.
"""
import argparse
import json
import os
import signal
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from fastenv import MACT, MATCH_HEADS, MOBS, FastMatch

HEADS = MATCH_HEADS
LOGITS = sum(HEADS)
SLOTS = []
for h, n in enumerate(HEADS):
    SLOTS += [h * 3 + k for k in range(n)]


def mlp(hidden, layers, out, last_scale):
    mods, nin = [], MOBS
    for _ in range(layers):
        mods += [nn.Linear(nin, hidden), nn.Tanh()]
        nin = hidden
    mods.append(nn.Linear(nin, out))
    net = nn.Sequential(*mods)
    with torch.no_grad():
        net[-1].weight.mul_(last_scale)
        net[-1].bias.zero_()
    return net


class Agent(nn.Module):
    def __init__(self, hidden, layers):
        super().__init__()
        self.hidden, self.layers = hidden, layers
        self.pi = mlp(hidden, layers, LOGITS, 0.01)
        self.v = mlp(hidden, layers, 1, 1.0)
        self.register_buffer("slots", torch.tensor(SLOTS, dtype=torch.long), persistent=False)

    def dist(self, obs):
        logits = self.pi(obs)
        out = torch.full((obs.shape[0], len(HEADS) * 3), -1e9, device=obs.device, dtype=logits.dtype)
        out[:, self.slots] = logits
        return torch.distributions.Categorical(logits=out.view(-1, len(HEADS), 3))

    def value(self, obs):
        return self.v(obs).squeeze(-1)


def export_policy(agent, steps, path):
    layers = []
    for layer in [m for m in agent.pi if isinstance(m, nn.Linear)]:
        w, b = layer.weight.detach().cpu().numpy(), layer.bias.detach().cpu().numpy()
        layers.append({"in": int(w.shape[1]), "out": int(w.shape[0]), "w": np.round(w, 5).ravel().tolist(), "b": np.round(b, 5).tolist()})
    data = {"version": 1, "kind": "match", "obsSize": MOBS, "heads": HEADS, "hidden": agent.hidden, "trainedSteps": int(steps), "layers": layers}
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(data, f)
    os.replace(tmp, path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--matches", type=int, default=512, help="1v1 matches simulated at once (2 agents each)")
    ap.add_argument("--horizon", type=int, default=128)
    ap.add_argument("--hidden", type=int, default=256)
    ap.add_argument("--layers", type=int, default=3)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--entropy", type=float, default=0.01)
    ap.add_argument("--gamma", type=float, default=0.995)
    ap.add_argument("--reward-scale", type=float, default=0.2)
    ap.add_argument("--minibatch", type=int, default=8192)
    ap.add_argument("--epochs", type=int, default=3)
    ap.add_argument("--kickoff", type=float, default=0.35, help="share of matches that start from a real kickoff (the rest start in random situations)")
    ap.add_argument("--minutes", type=float, default=0)
    ap.add_argument("--max-steps", type=float, default=0)
    ap.add_argument("--device", default="auto")
    ap.add_argument("--threads", type=int, default=0)
    ap.add_argument("--out", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out"))
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--save-every", type=int, default=10)
    a = ap.parse_args()

    device = torch.device("cuda" if (a.device == "auto" and torch.cuda.is_available()) else ("cpu" if a.device == "auto" else a.device))
    cores = os.cpu_count() or 1
    torch.set_num_threads(cores)
    torch.manual_seed(a.seed)
    os.makedirs(a.out, exist_ok=True)
    state_path = os.path.join(a.out, "match_state.pt")

    steps_total, iteration, hidden, layers = 0, 0, a.hidden, a.layers
    ckpt = None
    if a.resume and os.path.exists(state_path):
        ckpt = torch.load(state_path, map_location="cpu")
        hidden, layers = ckpt["hidden"], ckpt["layers"]
        steps_total, iteration = ckpt["steps"], ckpt["iteration"]
    agent = Agent(hidden, layers).to(device)
    opt_pi = torch.optim.Adam(agent.pi.parameters(), lr=a.lr)
    opt_v = torch.optim.Adam(agent.v.parameters(), lr=a.lr)
    if ckpt is not None:
        agent.load_state_dict(ckpt["model"])
        opt_pi.load_state_dict(ckpt["opt_pi"])
        opt_v.load_state_dict(ckpt["opt_v"])
        print(f"resumed at {steps_total/1e6:.1f}M steps")

    N, T = a.matches, a.horizon
    A = 2 * N
    env = FastMatch(N, seed=a.seed * 1000003 + iteration, p_kickoff=a.kickoff, threads=a.threads or cores)
    gamma, lam, clip, vcoef = a.gamma, 0.95, 0.2, 0.5

    stop = {"now": False}
    signal.signal(signal.SIGINT, lambda *_: (stop.__setitem__("now", True), print("\nstopping after this iteration...")))

    def save(tag=""):
        export_policy(agent, steps_total, os.path.join(a.out, "ownbot.json"))
        torch.save({"model": agent.state_dict(), "opt_pi": opt_pi.state_dict(), "opt_v": opt_v.state_dict(), "hidden": hidden, "layers": layers, "steps": steps_total, "iteration": iteration}, state_path)
        if tag:
            print(f"  saved {tag}")

    print(f"self-play: {N} matches ({A} agents) x {T} steps per iteration on {device}, {a.threads or cores} environment threads, network {MOBS}-{'-'.join([str(hidden)] * layers)}-{LOGITS}")
    started = time.time()
    obs_b = torch.zeros((T, A, MOBS), device=device)
    act_b = torch.zeros((T, A, len(HEADS)), dtype=torch.long, device=device)
    logp_b = torch.zeros((T, A), device=device)
    val_b = torch.zeros((T, A), device=device)
    rew_b = torch.zeros((T, A), device=device)
    done_b = torch.zeros((T, A), device=device)

    while not stop["now"]:
        t0 = time.time()
        rows = []
        with torch.no_grad():
            for t in range(T):
                o = torch.from_numpy(env.obs).to(device, copy=True)
                d = agent.dist(o)
                act = d.sample()
                obs_b[t], act_b[t] = o, act
                logp_b[t] = d.log_prob(act).sum(1)
                val_b[t] = agent.value(o)
                _, rew, done, info = env.step(act.to("cpu").numpy().astype(np.int32).reshape(N, 2 * len(HEADS)))
                rew_b[t] = torch.from_numpy(rew).to(device) * a.reward_scale
                done_b[t] = torch.from_numpy(np.repeat(done, 2).astype(np.float32)).to(device)
                if done.any():
                    rows.append(info[done == 1].copy())
            last_val = agent.value(torch.from_numpy(env.obs).to(device, copy=True))
            adv = torch.zeros((T, A), device=device)
            gae = torch.zeros(A, device=device)
            for t in reversed(range(T)):
                nv = last_val if t == T - 1 else val_b[t + 1]
                nonterm = 1.0 - done_b[t]
                delta = rew_b[t] + gamma * nv * nonterm - val_b[t]
                gae = delta + gamma * lam * nonterm * gae
                adv[t] = gae
            ret = adv + val_b
        t_collect = time.time() - t0

        B = T * A
        fo, fa, fl, fadv, fret = obs_b.view(B, MOBS), act_b.view(B, -1), logp_b.view(B), adv.view(B), ret.view(B)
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
        steps_total += B
        iteration += 1
        dt = time.time() - t0

        eps = np.concatenate(rows) if rows else np.zeros((0, 12), dtype=np.float32)

        def mean(col):
            return float(eps[:, col].mean()) if len(eps) else 0.0

        goals = (eps[:, 0] + eps[:, 1]).sum() if len(eps) else 0.0
        print(
            f"it {iteration}  steps {steps_total/1e6:.2f}M  eps {len(eps)}  len {mean(2)/15:.1f}s  goals/ep {goals/max(1,len(eps)):.2f}  touches {mean(3):.1f}  "
            f"shots {mean(4):.2f}  saves {mean(5):.2f}  aerial goals {100*mean(6):.1f}%  aerial saves {100*mean(7):.1f}%  ball {mean(9):.0f}uu/s  timeouts {100*mean(10):.0f}%"
            f"  ent {ent_sum/max(1,batches):.2f} kl {kl_sum/max(1,batches):.3f}  {int(B/dt):,} steps/s (collect {t_collect:.1f}s, learn {dt-t_collect:.1f}s)",
            flush=True,
        )
        if iteration % a.save_every == 0:
            save()
        if a.minutes and (time.time() - started) / 60 >= a.minutes:
            stop["now"] = True
        if a.max_steps and steps_total >= a.max_steps:
            stop["now"] = True
    save("final")
    print(f"done: {steps_total} steps. Bot: {os.path.join(a.out, 'ownbot.json')}")


if __name__ == "__main__":
    main()
