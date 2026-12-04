/* Road To Pro: playable 2D top-down match.
   Window.Play2D.start({ mode: 1|2|3, difficulty: 0..1, attrs, cosmetics, name, onFinish(result) })
   Your car (blue, attacking right) is driven by the AI, whose skill comes from your attributes, so a rank is never blocked by
   thumb skill. Tab (or the Take over button) lets you drive: W/S or Up/Down = throttle/reverse, A/D or Left/Right = steer,
   Shift = boost, Space = handbrake drift, Esc = pause. A gamepad works too (stick, RT/LT, B/X boost, RB handbrake). */
(function () {
  'use strict';

  const W = 1000, H = 600, GH = 85, GD = 70, CH = 60; // field, goal half-width, goal depth, corner chamfer
  const BALL_R = 16, CAR_R = 12;
  const MATCH_TIME = 150;

  /* ---------- cosmetics (also used by the Garage tab) ---------- */
  const COSMETICS = [
    { id: 'body-octane', kind: 'body', name: 'Octane', price: 0, mmr: 0, len: 30, wid: 18, desc: 'The all-rounder.' },
    { id: 'body-dominus', kind: 'body', name: 'Dominus', price: 300, mmr: 600, len: 34, wid: 17, desc: 'Long and low.' },
    { id: 'body-fennec', kind: 'body', name: 'Fennec', price: 450, mmr: 1200, len: 28, wid: 21, desc: 'Boxy and wide.' },
    { id: 'body-breakout', kind: 'body', name: 'Breakout', price: 700, mmr: 1800, len: 38, wid: 15, desc: 'A needle.' },
    { id: 'color-sky', kind: 'color', name: 'Sky', price: 0, mmr: 0, value: '#2f9bff', desc: '' },
    { id: 'color-lime', kind: 'color', name: 'Lime', price: 120, mmr: 0, value: '#d5f43c', desc: '' },
    { id: 'color-pink', kind: 'color', name: 'Pink', price: 120, mmr: 0, value: '#ff5fa2', desc: '' },
    { id: 'color-white', kind: 'color', name: 'White', price: 200, mmr: 600, value: '#f2f4fa', desc: '' },
    { id: 'color-purple', kind: 'color', name: 'Purple', price: 250, mmr: 1200, value: '#9b6bff', desc: '' },
    { id: 'color-gold', kind: 'color', name: 'Gold', price: 800, mmr: 2400, value: '#ffd23c', desc: '' },
    { id: 'trail-none', kind: 'trail', name: 'No trail', price: 0, mmr: 0, desc: '' },
    { id: 'trail-sparks', kind: 'trail', name: 'Sparks', price: 250, mmr: 600, desc: 'Orange sparks when you boost.' },
    { id: 'trail-comet', kind: 'trail', name: 'Comet', price: 500, mmr: 1800, desc: 'A long blue tail.' },
    { id: 'trail-rainbow', kind: 'trail', name: 'Rainbow', price: 1200, mmr: 3000, desc: 'Cycles through every colour.' },
    { id: 'goal-burst', kind: 'goal', name: 'Burst', price: 0, mmr: 0, desc: '' },
    { id: 'goal-shockwave', kind: 'goal', name: 'Shockwave', price: 350, mmr: 1200, desc: 'A ring that rolls across the pitch.' },
    { id: 'goal-fireworks', kind: 'goal', name: 'Fireworks', price: 600, mmr: 2400, desc: '' },
    { id: 'goal-pixels', kind: 'goal', name: 'Pixels', price: 900, mmr: 3000, desc: '' }
  ];
  const DEFAULT_GARAGE = { owned: ['body-octane', 'color-sky', 'trail-none', 'goal-burst'], equipped: { body: 'body-octane', color: 'color-sky', trail: 'trail-none', goal: 'goal-burst' } };
  const item = id => COSMETICS.find(c => c.id === id);

  /* ---------- helpers ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  const walls = (function () {
    const m = H / 2, pts = [];
    const seg = (x1, y1, x2, y2) => pts.push([x1, y1, x2, y2]);
    seg(CH, 0, W - CH, 0); seg(W - CH, 0, W, CH);
    seg(W, CH, W, m - GH); seg(W, m - GH, W + GD, m - GH); seg(W + GD, m - GH, W + GD, m + GH); seg(W + GD, m + GH, W, m + GH);
    seg(W, m + GH, W, H - CH); seg(W, H - CH, W - CH, H); seg(W - CH, H, CH, H); seg(CH, H, 0, H - CH);
    seg(0, H - CH, 0, m + GH); seg(0, m + GH, -GD, m + GH); seg(-GD, m + GH, -GD, m - GH); seg(-GD, m - GH, 0, m - GH);
    seg(0, m - GH, 0, CH); seg(0, CH, CH, 0);
    return pts;
  })();

  function wallHit(o, r, e) {
    for (const [x1, y1, x2, y2] of walls) {
      const dx = x2 - x1, dy = y2 - y1;
      const t = clamp(((o.x - x1) * dx + (o.y - y1) * dy) / (dx * dx + dy * dy), 0, 1);
      const px = x1 + dx * t, py = y1 + dy * t;
      const d = dist(o.x, o.y, px, py);
      if (d < r && d > 0.0001) {
        const nx = (o.x - px) / d, ny = (o.y - py) / d;
        o.x = px + nx * r; o.y = py + ny * r;
        const vn = o.vx * nx + o.vy * ny;
        if (vn < 0) { o.vx -= (1 + e) * vn * nx; o.vy -= (1 + e) * vn * ny; return Math.abs(vn); }
      }
    }
    return 0;
  }

  /* ---------- the match ---------- */
  function start(opts) {
    const mode = clamp(opts.mode || 1, 1, 3);
    const diff = clamp(opts.difficulty == null ? 0.5 : opts.difficulty, 0.05, 0.98);
    const attrs = Object.assign({ speed: 30, aerial: 30, shooting: 30, defense: 30, boost: 30, teamwork: 30 }, opts.attrs || {});
    const garage = opts.cosmetics || DEFAULT_GARAGE.equipped;
    const body = item(garage.body) || item('body-octane');
    const color = (item(garage.color) || item('color-sky')).value;
    const trailKind = garage.trail || 'trail-none';
    const goalKind = garage.goal || 'goal-burst';
    const timeScale = opts.speed || 1;
    const playerSkill = clamp(opts.skill == null ? 0.5 : opts.skill, 0.05, 0.98);
    let userSpeed = 1;

    const speedMul = 0.92 + attrs.speed / 330;
    const kickMul = 0.9 + attrs.shooting / 260;
    const boostDrain = 34 / (1 + attrs.boost / 160);

    // overlay
    const root = document.createElement('div');
    root.className = 'p2d';
    const touchy = ('ontouchstart' in window) || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
    root.innerHTML = '<canvas class="p2d-canvas"></canvas><div class="p2d-menu" hidden></div>' +
      '<div class="p2d-top"><button class="p2d-chip on" data-speed="1">1x</button><button class="p2d-chip" data-speed="2">2x</button><button class="p2d-chip" data-speed="4">4x</button>' +
      '<button class="p2d-chip take" id="p2dTake">Take over</button></div>' + (touchy
      ? '<div class="p2d-stick" id="p2dStick"><div class="p2d-base"><div class="p2d-knob"></div></div><div class="p2d-stick-hint">Drag to steer</div></div>' +
        '<div class="p2d-btns"><button class="p2d-btn boost" id="p2dBoost">Boost</button><button class="p2d-btn" id="p2dDrift">Drift</button></div>' +
        '<button class="p2d-pause" id="p2dPauseBtn" aria-label="Pause">II</button>' +
        '<div class="p2d-rotate">Turn your phone sideways to play</div>'
      : '');
    document.body.appendChild(root);
    const canvas = root.querySelector('canvas');
    const menu = root.querySelector('.p2d-menu');
    const ctx = canvas.getContext('2d');
    root.classList.toggle('ai', !opts.manual);

    root.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => {
      userSpeed = Number(b.dataset.speed);
      root.querySelectorAll('[data-speed]').forEach(x => x.classList.toggle('on', x === b));
    }));
    function setManual(on) {
      if (opts.auto) return;
      player.human = on; root.classList.toggle('ai', !on);
      const t = root.querySelector('#p2dTake'); t.textContent = on ? 'Let AI drive' : 'Take over'; t.classList.toggle('on', on);
      if (on) { userSpeed = 1; root.querySelectorAll('[data-speed]').forEach(x => x.classList.toggle('on', x.dataset.speed === '1')); }
    }
    root.querySelector('#p2dTake').addEventListener('click', () => setManual(!player.human));

    const spawns = [[330, 300, 0], [250, 190, 0], [250, 410, 0]];
    const cars = [];
    function makeCar(team, idx, human) {
      const sp = spawns[idx];
      const c = {
        team, idx, human, x: team === 0 ? sp[0] : W - sp[0], y: sp[1], a: team === 0 ? 0 : Math.PI, vx: 0, vy: 0, boost: 33, boosting: false, dead: 0,
        color: human ? color : team === 0 ? '#5a8fd6' : '#ff8a3c', len: human ? body.len : 30, wid: human ? body.wid : 18,
        trail: [], ai: { think: 0, tx: 0, ty: 0, role: 'lead', roleT: 0, stuck: 0, unstick: 0, unDir: 1, noise: 0, naive: false, mode: '' },
        skill: human ? playerSkill : team === 0 ? (playerSkill + diff) / 2 : diff, mul: human ? speedMul : 0.78 + 0.27 * diff
      };
      cars.push(c); return c;
    }
    const player = makeCar(0, 0, true);
    for (let i = 1; i < mode; i++) makeCar(0, i, false);
    for (let i = 0; i < mode; i++) makeCar(1, i, false);
    player.human = !!opts.manual && !opts.auto; // by default the AI drives your car; Tab (or the button) takes over

    const ball = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
    const pads = [];
    [[250, 90], [250, 510], [750, 90], [750, 510], [500, 150], [500, 450]].forEach(p => pads.push({ x: p[0], y: p[1], big: false, t: 0 }));
    [[48, 48], [48, 552], [952, 48], [952, 552]].forEach(p => pads.push({ x: p[0], y: p[1], big: true, t: 0 }));

    const S = { score: [0, 0], time: MATCH_TIME, state: 'countdown', timer: 3, ot: false, touch: [], stats: { goals: 0, assists: 0, saves: 0 }, shotBy: -1, saveCool: 0, flash: '', particles: [], finished: false, lead: [null, null], lastShooterTeam: -1, clock: 0 };
    const keys = {};
    let last = 0, raf = 0;
    // touch: a floating stick says where you want to go, and the car turns towards it
    const tc = { active: false, sx: 0, sy: 0, boost: false, hand: false };
    if (touchy) {
      const area = root.querySelector('#p2dStick'), base = area.querySelector('.p2d-base'), knob = area.querySelector('.p2d-knob');
      let pid = null, cx = 0, cy = 0;
      const R = 58;
      const move = e => {
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const l = Math.hypot(dx, dy);
        if (l > R) { dx = dx / l * R; dy = dy / l * R; }
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        tc.sx = dx / R; tc.sy = dy / R; tc.active = Math.hypot(tc.sx, tc.sy) > 0.18;
      };
      area.addEventListener('pointerdown', e => {
        if (pid !== null) return;
        pid = e.pointerId; area.setPointerCapture(pid);
        cx = e.clientX; cy = e.clientY;
        base.style.left = cx - 70 + 'px'; base.style.top = cy - 70 + 'px'; base.classList.add('on');
        move(e); e.preventDefault();
      });
      area.addEventListener('pointermove', e => { if (e.pointerId === pid) move(e); });
      const end = e => { if (e.pointerId !== pid) return; pid = null; tc.active = false; base.classList.remove('on'); knob.style.transform = ''; };
      area.addEventListener('pointerup', end); area.addEventListener('pointercancel', end);
      const hold = (id, key) => {
        const b = root.querySelector(id);
        b.addEventListener('pointerdown', e => { tc[key] = true; b.classList.add('down'); b.setPointerCapture(e.pointerId); e.preventDefault(); });
        const up = () => { tc[key] = false; b.classList.remove('down'); };
        b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      };
      hold('#p2dBoost', 'boost'); hold('#p2dDrift', 'hand');
      root.querySelector('#p2dPauseBtn').addEventListener('click', () => setPause(!paused));
    }

    function kickoff() {
      cars.forEach(c => {
        const sp = spawns[c.idx];
        c.x = c.team === 0 ? sp[0] : W - sp[0]; c.y = sp[1]; c.a = c.team === 0 ? 0 : Math.PI; c.vx = c.vy = 0; c.boost = 33; c.dead = 0; c.trail = [];
      });
      ball.x = W / 2; ball.y = H / 2; ball.vx = ball.vy = 0;
      S.touch = []; S.shotBy = -1; S.state = 'countdown'; S.timer = 3; S.lead = [null, null]; S.lastShooterTeam = -1;
      cars.forEach(c => { c.ai.think = 0; c.ai.stuck = 0; c.ai.unstick = 0; });
    }

    /* ---------- input ---------- */
    function humanInput() {
      let steer = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      let throttle = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      let boost = !!(keys.ShiftLeft || keys.ShiftRight), hand = !!keys.Space;
      if (tc.active || tc.boost || tc.hand) {
        if (tc.boost) boost = true;
        if (tc.hand) hand = true;
        if (tc.active) {
          const diffA = wrap(Math.atan2(tc.sy, tc.sx) - player.a);
          steer = clamp(diffA * 2.4, -1, 1);
          const mag = Math.hypot(tc.sx, tc.sy);
          throttle = Math.abs(diffA) > 2.5 && mag > 0.7 ? -0.6 : clamp(mag * 1.6, 0.4, 1);
          if (Math.abs(diffA) > 2.5 && mag > 0.7) steer = -steer;
        }
      }
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const gp = pads && pads[0];
      if (gp) {
        if (Math.abs(gp.axes[0]) > 0.15) steer = gp.axes[0];
        const rt = gp.buttons[7] ? gp.buttons[7].value : 0, lt = gp.buttons[6] ? gp.buttons[6].value : 0;
        if (rt || lt) throttle = rt - lt;
        if ((gp.buttons[1] && gp.buttons[1].pressed) || (gp.buttons[2] && gp.buttons[2].pressed)) boost = true;
        if (gp.buttons[5] && gp.buttons[5].pressed) hand = true;
      }
      return { steer, throttle, boost, hand };
    }

    /* ---------- AI driver (bots, and your own car unless you take over) ---------- */
    // The ball's path for the next 1.5 s, refreshed a few times a second and shared by every driver.
    let predAt = -1;
    const pred = [];
    function refreshPrediction() {
      if (S.clock - predAt < 0.07) return;
      predAt = S.clock; pred.length = 0;
      const t = { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy };
      for (let k = 0; k < 30; k++) {
        for (let i = 0; i < 2; i++) { t.x += t.vx * 0.025; t.y += t.vy * 0.025; t.vx *= 1 - 0.32 * 0.025; t.vy *= 1 - 0.32 * 0.025; wallHit(t, BALL_R, 0.78); }
        pred.push({ x: t.x, y: t.y });
      }
    }
    const goalX = team => (team === 0 ? 0 : W);
    const dirOf = team => (team === 0 ? 1 : -1);
    const carSpeed = c => (c.boost > 12 ? 430 : 310) * c.mul * 0.78;

    // when could this car get a touch on the ball, and where
    function intercept(c) {
      let best = pred[pred.length - 1], bestT = 1.5;
      const turnPenalty = Math.abs(wrap(Math.atan2(ball.y - c.y, ball.x - c.x) - c.a)) / 3.2 * 0.5;
      for (let k = 0; k < pred.length; k++) {
        const T = (k + 1) * 0.05, P = pred[k];
        if ((dist(c.x, c.y, P.x, P.y) - 26) / carSpeed(c) + turnPenalty <= T) { best = P; bestT = T; break; }
      }
      return { x: best.x, y: best.y, t: bestT, eta: Math.max(0, (dist(c.x, c.y, ball.x, ball.y) - 26) / carSpeed(c)) + turnPenalty };
    }

    function nearestPad(c, preferBig) {
      let best = null, bs = 1e9;
      for (const p of pads) {
        if (p.t > 0.8) continue;
        const sc = dist(c.x, c.y, p.x, p.y) - (p.big && preferBig ? 140 : 0) + (Math.abs(p.x - goalX(c.team)) > W / 2 ? 90 : 0);
        if (sc < bs) { bs = sc; best = p; }
      }
      return best;
    }

    // steer and throttle towards a point; reverses or powerslides when the point is behind or inside the turning circle
    function driveTo(c, tx, ty, o) {
      const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
      const err = wrap(Math.atan2(dy, dx) - c.a);
      const speed = Math.hypot(c.vx, c.vy), fwd = c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a);
      let steer, throttle = 1, boost = false, hand = false;
      const ai = c.ai;
      if (ai.unstick > 0) { return { steer: ai.unDir, throttle: -1, boost: false, hand: false }; }
      if (o.reverseOk !== false && Math.abs(err) > 2.15 && d < 320) {
        const e2 = wrap(Math.atan2(dy, dx) - (c.a + Math.PI));
        return { steer: clamp(-e2 * 2.8, -1, 1), throttle: -1, boost: false, hand: false };
      }
      steer = clamp(err * 3.1, -1, 1);
      if (Math.abs(err) > 1.25 && speed > 190) { throttle = 0; hand = Math.abs(err) > 1.6; }
      else if (Math.abs(err) > 0.6 && d < 110 && speed > 150) { throttle = 0.2; }
      if (o.arrive && d < 140) throttle = Math.min(throttle, d < 60 ? 0 : 0.35);
      if (o.arrive && d < 140 && speed > 160 && d < 90) throttle = -0.5;
      const skillBoost = c.skill > 0.2 && Math.random() < 0.25 + c.skill * 0.75;
      if (o.boost !== false && skillBoost && Math.abs(err) < 0.1 && d > 220 && c.boost > 8 && fwd > 140 && throttle > 0) boost = true;
      return { steer, throttle, boost, hand };
    }

    function aiInput(c, dt) {
      const ai = c.ai;
      const dir = dirOf(c.team), ownX = goalX(c.team), enemyX = goalX(1 - c.team);
      const speed = Math.hypot(c.vx, c.vy);
      // stuck detection: wedged against a wall or another car
      if (S.state === 'play') {
        if (speed < 28 && ai.mode !== 'idle') ai.stuck += dt; else ai.stuck = 0;
        if (ai.stuck > 0.55 && ai.unstick <= 0) { ai.unstick = 0.65; ai.unDir = Math.random() < 0.5 ? -1 : 1; ai.stuck = 0; }
        if (ai.unstick > 0) ai.unstick -= dt;
      }
      ai.think -= dt;
      if (ai.think <= 0) { ai.think = 0.26 - 0.17 * c.skill; ai.noise = (Math.random() - 0.5) * (1 - c.skill) * 0.5; decide(c); }
      // drive to whatever decide() picked
      if (ai.mode === 'idle') return { steer: 0, throttle: 0, boost: false, hand: true };
      const o = { arrive: ai.mode === 'support' || ai.mode === 'back' || ai.mode === 'pad', boost: ai.mode !== 'back' };
      const input = driveTo(c, ai.tx, ai.ty, o);
      input.steer = clamp(input.steer + ai.noise * 0.4, -1, 1);
      return input;
    }

    function decide(c) {
      const ai = c.ai;
      if (c.dead > 0) { ai.mode = 'idle'; return; }
      const dir = dirOf(c.team), ownX = goalX(c.team), enemyX = goalX(1 - c.team);
      refreshPrediction();
      const mates = cars.filter(m => m.team === c.team && m.dead <= 0);
      const mine = intercept(c);
      // kickoff: the nearest car goes for the ball, the others collect boost
      const ballStill = Math.hypot(ball.vx, ball.vy) < 25 && Math.abs(ball.x - W / 2) < 6 && Math.abs(ball.y - H / 2) < 6;
      if (S.state === 'countdown' || (ballStill && S.touch.length === 0)) {
        const first = mates.slice().sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
        if (S.state === 'countdown') { ai.mode = 'idle'; return; }
        if (first === c) { ai.mode = 'lead'; ai.tx = ball.x; ai.ty = ball.y; return; }
        const p = nearestPad(c, false); ai.mode = 'pad'; ai.tx = p ? p.x : ownX + dir * 200; ai.ty = p ? p.y : H / 2; return;
      }
      // who goes for the ball: lowest arrival time, with a margin so roles do not flip back and forth
      const bias = c === player ? (opts.role === 'striker' ? 0.85 : opts.role === 'defender' ? 1.25 : 1) : 1;
      const etas = mates.map(m => ({ m, eta: (m === c ? mine.eta : intercept(m).eta) * (m === player ? bias : 1) }));
      const leadNow = S.lead[c.team] && S.lead[c.team].dead <= 0 ? S.lead[c.team] : null;
      let lead = leadNow;
      const best = etas.slice().sort((a, b) => a.eta - b.eta)[0];
      const leadEta = lead ? (etas.find(e => e.m === lead) || best).eta : 9;
      if (!lead || best.eta < leadEta - 0.28) lead = best.m;
      S.lead[c.team] = lead;
      const rank = etas.slice().sort((a, b) => a.eta - b.eta).findIndex(e => e.m === c);
      const isLead = lead === c;

      // an incoming shot: the car closest to the goal line gets in the way
      const toGoal = ball.vx * -dir > 220;
      let shotY = null;
      if (toGoal) { const tt = (ownX - ball.x) / ball.vx; if (tt > 0 && tt < 2.2) { const y = ball.y + ball.vy * tt; if (Math.abs(y - H / 2) < GH + 40) shotY = clamp(y, H / 2 - GH + 14, H / 2 + GH - 14); } }
      if (shotY !== null && S.lastShooterTeam !== c.team) {
        const keeper = mates.slice().sort((a, b) => dist(a.x, a.y, ownX, shotY) - dist(b.x, b.y, ownX, shotY))[0];
        if (keeper === c && (c.idx !== 0 || mates.length === 1 || Math.abs(c.x - ownX) < 380)) { ai.mode = 'save'; ai.tx = ownX + dir * 34; ai.ty = shotY; return; }
      }

      if (isLead) {
        ai.mode = 'lead';
        // a low-skill driver sometimes just chases the ball
        if (!(ai.naiveT > S.clock)) { ai.naive = Math.random() > c.skill * 1.15 + 0.2; ai.naiveT = S.clock + 1.4; }
        const naive = ai.naive;
        const P = naive ? { x: ball.x, y: ball.y } : mine;
        if (naive) { ai.tx = P.x; ai.ty = P.y; return; }
        // where to hit it: at the far corner of the enemy goal, or clear it away from our own goal
        let aimX, aimY;
        const deep = Math.abs(P.x - ownX) < 300;
        if (deep) { aimX = W / 2 + dir * 160; aimY = P.y < H / 2 ? 30 : H - 30; }
        else {
          const keepers = cars.filter(k => k.team !== c.team && k.dead <= 0 && Math.abs(k.x - enemyX) < 260);
          const ky = keepers.length ? keepers[0].y : H / 2;
          aimX = enemyX; aimY = H / 2 + (ky > H / 2 ? -1 : 1) * GH * 0.55 + (Math.random() - 0.5) * (1 - c.skill) * GH;
        }
        let hx = aimX - P.x, hy = aimY - P.y; const hl = Math.hypot(hx, hy) || 1; hx /= hl; hy /= hl;
        const cx = P.x - c.x, cy = P.y - c.y, cl = Math.hypot(cx, cy) || 1;
        const align = (cx * hx + cy * hy) / cl;          // 1 = already lined up behind the ball
        const behind = (c.x - P.x) * hx + (c.y - P.y) * hy < 0; // car is on the approach side of the ball
        if (behind && align > 0.7) { ai.tx = P.x; ai.ty = P.y; return; }
        if (!behind && cl < 520) {
          // we are in front of the ball: loop around it instead of driving into it or orbiting
          if (!(ai.sideT > S.clock)) { ai.side = ((c.x - P.x) * -hy + (c.y - P.y) * hx) >= 0 ? 1 : -1; ai.sideT = S.clock + 1.2; }
          const side = ai.side;
          ai.tx = clamp(P.x + -hy * side * 190 - hx * 70, 40, W - 40); ai.ty = clamp(P.y + hx * side * 190 - hy * 70, 40, H - 40);
          return;
        }
        const stage = clamp(cl * 0.7, 90, 230);
        ai.tx = clamp(P.x - hx * stage, 30, W - 30); ai.ty = clamp(P.y - hy * stage, 30, H - 30);
        return;
      }
      if (c.boost < 28 && Math.abs(ball.x - ownX) > 260) {
        const p = nearestPad(c, true);
        if (p && dist(c.x, c.y, p.x, p.y) < 480) { ai.mode = 'pad'; ai.tx = p.x; ai.ty = p.y; return; }
      }
      if (rank === 1 || mates.length === 2) {
        ai.mode = 'support';
        ai.tx = clamp(ball.x - dir * 230, 90, W - 90); ai.ty = clamp(H / 2 + (ball.y - H / 2) * 0.55 + (c.idx % 2 ? 110 : -110), 80, H - 80);
        return;
      }
      ai.mode = 'back';
      ai.tx = ownX + dir * 170; ai.ty = clamp(H / 2 + (ball.y - H / 2) * 0.5, H / 2 - 130, H / 2 + 130);
    }

    /* ---------- physics ---------- */
    function stepCar(c, inp, dt) {
      if (c.dead > 0) { c.dead -= dt; if (c.dead <= 0) { const sp = spawns[c.idx]; c.x = c.team === 0 ? sp[0] : W - sp[0]; c.y = sp[1]; c.a = c.team === 0 ? 0 : Math.PI; c.vx = c.vy = 0; } return; }
      const fx = Math.cos(c.a), fy = Math.sin(c.a);
      const speed = Math.hypot(c.vx, c.vy);
      const fwd = c.vx * fx + c.vy * fy;
      const boosting = inp.boost && c.boost > 0 && inp.throttle >= 0;
      c.boosting = boosting;
      const max = (boosting ? 520 : 330) * c.mul;
      let acc = inp.throttle * 560 * c.mul;
      if (boosting) { acc = Math.max(acc, 0) + 900; c.boost = Math.max(0, c.boost - boostDrain * (c === player ? 1 : 1.2) * dt); }
      if (acc) { c.vx += fx * acc * dt; c.vy += fy * acc * dt; }
      // grip: kill sideways velocity (less when handbrake is on)
      const side = -c.vx * fy + c.vy * fx;
      const grip = inp.hand ? 1.2 : 7;
      c.vx -= (-fy) * side * Math.min(1, grip * dt); c.vy -= fx * side * Math.min(1, grip * dt);
      const drag = inp.throttle === 0 && !boosting ? 1.4 : 0.35;
      c.vx *= 1 - drag * dt; c.vy *= 1 - drag * dt;
      const sp2 = Math.hypot(c.vx, c.vy);
      if (sp2 > max) { const k = Math.max(max / sp2, 1 - 6 * dt); c.vx *= k; c.vy *= k; }
      const turn = 3.4 * clamp(0.35 + sp2 / 260, 0.35, 1) * (inp.hand ? 1.5 : 1);
      c.a += inp.steer * turn * dt * (fwd < -20 ? -1 : 1);
      c.x += c.vx * dt; c.y += c.vy * dt;
      wallHit(c, CAR_R, 0.25);
      if (c.human || c.team === 0) { c.trail.push([c.x, c.y, boosting]); if (c.trail.length > 16) c.trail.shift(); }
      // boost pads
      for (const p of pads) {
        if (p.t <= 0 && dist(c.x, c.y, p.x, p.y) < (p.big ? 26 : 18)) {
          c.boost = Math.min(100, c.boost + (p.big ? 100 : 12)); p.t = p.big ? 8 : 4;
        }
      }
    }

    function carBall(c) {
      if (c.dead > 0) return;
      const fx = Math.cos(c.a), fy = Math.sin(c.a);
      for (const off of [-6, 9]) {
        const cx = c.x + fx * off, cy = c.y + fy * off;
        const d = dist(cx, cy, ball.x, ball.y), min = BALL_R + CAR_R - 1;
        if (d < min && d > 0.001) {
          const nx = (ball.x - cx) / d, ny = (ball.y - cy) / d;
          ball.x = cx + nx * min; ball.y = cy + ny * min;
          const rvx = ball.vx - c.vx, rvy = ball.vy - c.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const k = c === player ? kickMul : 0.9 + c.skill * 0.25;
            ball.vx += -(1.0 + 0.75) * vn * nx; ball.vy += -(1.0 + 0.75) * vn * ny;
            const sp = Math.hypot(c.vx, c.vy);
            ball.vx += nx * (70 + sp * 0.2 * k); ball.vy += ny * (70 + sp * 0.2 * k);
            const bs = Math.hypot(ball.vx, ball.vy), cap = 900;
            if (bs > cap) { ball.vx *= cap / bs; ball.vy *= cap / bs; }
            touch(c);
          }
        }
      }
    }

    function touch(c) {
      const last = S.touch[S.touch.length - 1];
      if (last && last.car === c) { last.t = S.clock || 0; return; }
      // a save: a fast opposing shot heading for our goal is stopped by the player
      if (c === player && S.shotBy === 1 && S.saveCool <= 0) { S.stats.saves++; S.flash = 'Save!'; S.flashT = 1.2; S.saveCool = 2; }
      S.touch.push({ car: c, t: 0 }); if (S.touch.length > 3) S.touch.shift();
      S.lastShooterTeam = c.team;
      S.shotBy = -1;
    }

    function stepBall(dt) {
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      const drag = 0.32;
      ball.vx *= 1 - drag * dt; ball.vy *= 1 - drag * dt;
      wallHit(ball, BALL_R, 0.78);
      // track dangerous shots at either goal
      const sp = Math.hypot(ball.vx, ball.vy);
      const lastT = S.touch[S.touch.length - 1];
      if (lastT && sp > 320) {
        const towardOwn = ball.vx < -250 && Math.abs(ball.y - H / 2) < GH + 70 && ball.x < W * 0.4;
        S.shotBy = lastT.car.team === 1 && towardOwn ? 1 : -1;
      } else if (sp <= 320) S.shotBy = -1;
    }

    function carCar() {
      for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        if (a.dead > 0 || b.dead > 0) continue;
        const d = dist(a.x, a.y, b.x, b.y);
        if (d < CAR_R * 2 && d > 0.001) {
          const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d, push = (CAR_R * 2 - d) / 2;
          a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
          if (a.team !== b.team) {
            const sa = Math.hypot(a.vx, a.vy), sb = Math.hypot(b.vx, b.vy);
            if (sa > 420 && a.boosting && sa > sb + 90) demolish(b, a);
            else if (sb > 420 && b.boosting && sb > sa + 90) demolish(a, b);
          }
          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vn < 0) { a.vx += vn * nx * 0.6; a.vy += vn * ny * 0.6; b.vx -= vn * nx * 0.6; b.vy -= vn * ny * 0.6; }
        }
      }
    }
    function demolish(victim, by) {
      victim.dead = 3; burst(victim.x, victim.y, victim.team === 0 ? '#5a8fd6' : '#ff8a3c', 24);
      if (victim === player) { S.flash = 'Demolished'; S.flashT = 1.5; }
      else if (by === player) { S.flash = 'Demolition!'; S.flashT = 1.2; }
    }

    /* ---------- goals, clock, end ---------- */
    function checkGoal() {
      let team = -1;
      if (ball.x < -BALL_R) team = 1; else if (ball.x > W + BALL_R) team = 0;
      if (team < 0) return;
      S.score[team]++;
      const scorerCar = [...S.touch].reverse().find(t => t.car.team === team);
      if (team === 0) {
        const lastT = S.touch[S.touch.length - 1];
        if (lastT && lastT.car === player) S.stats.goals++;
        else if (lastT && lastT.car.team === 0) {
          const before = S.touch[S.touch.length - 2];
          if (before && before.car === player) S.stats.assists++;
        }
      }
      S.flash = team === 0 ? 'GOAL!' : 'Conceded'; S.flashT = 2.4;
      const gx = team === 0 ? W : 0;
      explode(gx, ball.y, team === 0 ? goalKind : 'goal-burst', team === 0 ? color : '#ff8a3c');
      void scorerCar;
      if (S.ot) return endMatch();
      S.state = 'goal'; S.timer = 2.6;
    }
    function burst(x, y, col, n) {
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = 80 + Math.random() * 260; S.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.8 + Math.random() * 0.7, max: 1.5, col, sz: 2 + Math.random() * 3 }); }
    }
    function explode(x, y, kind, col) {
      const cx = x < 0 ? 20 : x > W ? W - 20 : x, cy = clamp(y, 60, H - 60);
      if (kind === 'goal-shockwave') S.particles.push({ ring: true, x: cx, y: cy, r: 10, life: 1.4, max: 1.4, col });
      else if (kind === 'goal-fireworks') for (let k = 0; k < 4; k++) burst(cx + (Math.random() - 0.5) * 160, cy + (Math.random() - 0.5) * 200, `hsl(${Math.random() * 360} 90% 60%)`, 26);
      else if (kind === 'goal-pixels') for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283, s = 60 + Math.random() * 300; S.particles.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.4, max: 1.4, col: i % 2 ? col : '#d5f43c', sz: 6, sq: true }); }
      else burst(cx, cy, col, 50);
    }

    function endMatch(forfeit) {
      if (S.finished) return;
      S.finished = true; S.state = 'over';
      let mine = S.score[0], theirs = S.score[1];
      if (forfeit) theirs = Math.max(theirs, mine + 1);
      const result = { won: mine > theirs, yourScore: mine, theirScore: theirs, goals: S.stats.goals, assists: S.stats.assists, saves: S.stats.saves, forfeit: !!forfeit };
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey); removeEventListener('keyup', onKeyUp); removeEventListener('resize', resize);
      if (opts.auto) { root.remove(); if (opts.onFinish) opts.onFinish(result); return; }
      draw();
      menu.hidden = false;
      menu.innerHTML = '<div class="p2d-card"><div class="p2d-big">' + (result.won ? 'Victory' : 'Defeat') + '</div>' +
        '<div class="p2d-score">' + result.yourScore + ' – ' + result.theirScore + '</div>' +
        '<div class="p2d-sub">' + result.goals + ' goal' + (result.goals === 1 ? '' : 's') + ' · ' + result.assists + ' assist' + (result.assists === 1 ? '' : 's') + ' · ' + result.saves + ' save' + (result.saves === 1 ? '' : 's') + '</div>' +
        '<button class="btn btn-primary" id="p2dDone">Continue</button></div>';
      menu.querySelector('#p2dDone').addEventListener('click', () => { root.remove(); if (opts.onFinish) opts.onFinish(result); });
    }

    /* ---------- loop ---------- */
    function update(dt) {
      for (const p of pads) if (p.t > 0) p.t -= dt;
      S.clock += dt;
      S.saveCool -= dt;
      if (S.flashT > 0) S.flashT -= dt;
      for (const q of S.particles) { q.life -= dt; if (q.ring) q.r += 520 * dt; else { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.97; q.vy *= 0.97; } }
      S.particles = S.particles.filter(q => q.life > 0);
      if (S.state === 'countdown') { S.timer -= dt; if (S.timer <= 0) S.state = 'play'; return; }
      if (S.state === 'goal') { S.timer -= dt; if (S.timer <= 0) kickoff(); return; }
      if (S.state !== 'play') return;
      if (!S.ot) { S.time -= dt; if (S.time <= 0) { S.time = 0; if (S.score[0] === S.score[1]) { S.ot = true; S.flash = 'Overtime'; S.flashT = 2; } else return endMatch(); } }
      const steps = 3, h = dt / steps;
      for (let s = 0; s < steps; s++) {
        for (const c of cars) stepCar(c, c.human ? humanInput() : aiInput(c, h), h);
        carCar(); stepBall(h);
        for (const c of cars) carBall(c);
        if (S.state !== 'play') break;
        checkGoal();
        if (S.finished || S.state !== 'play') break;
      }
    }

    /* ---------- drawing ---------- */
    let scale = 1, ox = 0, oy = 0;
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
      canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scale = Math.min(innerWidth / (W + GD * 2 + 60), (innerHeight - (touchy ? 70 : 90)) / (H + 40));
      ox = innerWidth / 2 - (W / 2) * scale; oy = innerHeight / 2 - (H / 2) * scale + 20;
    }
    function fieldPath() {
      ctx.beginPath();
      walls.forEach(([x1, y1, x2, y2], i) => { if (i === 0) ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); });
      ctx.closePath();
    }
    function drawCar(c) {
      if (c.dead > 0) return;
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
      if (c.boosting) { ctx.fillStyle = 'rgba(255,170,60,0.9)'; ctx.beginPath(); ctx.moveTo(-c.len / 2, -4); ctx.lineTo(-c.len / 2 - 14 - Math.random() * 8, 0); ctx.lineTo(-c.len / 2, 4); ctx.fill(); }
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-c.len / 2 + 2, -c.wid / 2 + 3, c.len, c.wid);
      ctx.fillStyle = c.color; ctx.beginPath(); ctx.roundRect(-c.len / 2, -c.wid / 2, c.len, c.wid, 5); ctx.fill();
      ctx.fillStyle = 'rgba(10,14,30,0.75)'; ctx.fillRect(-c.len * 0.1, -c.wid / 2 + 3, c.len * 0.28, c.wid - 6);
      ctx.fillStyle = '#fff'; ctx.fillRect(c.len / 2 - 4, -c.wid / 2 + 2, 3, 4); ctx.fillRect(c.len / 2 - 4, c.wid / 2 - 6, 3, 4);
      if (c === player) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(-c.len / 2 - 2, -c.wid / 2 - 2, c.len + 4, c.wid + 4, 6); ctx.stroke(); }
      ctx.restore();
    }
    function drawTrail(c) {
      if (c !== player || trailKind === 'trail-none') return;
      const t = c.trail;
      for (let i = 1; i < t.length; i++) {
        const a = i / t.length;
        if (trailKind === 'trail-sparks') { if (!t[i][2]) continue; ctx.fillStyle = 'rgba(255,' + (120 + Math.random() * 100 | 0) + ',40,' + a + ')'; ctx.fillRect(t[i][0] + (Math.random() - 0.5) * 6, t[i][1] + (Math.random() - 0.5) * 6, 3, 3); }
        else { ctx.strokeStyle = trailKind === 'trail-rainbow' ? 'hsl(' + ((i * 24 + performance.now() / 6) % 360) + ' 90% 60%)' : 'rgba(80,190,255,' + a * 0.8 + ')'; ctx.lineWidth = 3 + a * 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(t[i - 1][0], t[i - 1][1]); ctx.lineTo(t[i][0], t[i][1]); ctx.stroke(); }
      }
    }
    function draw() {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.save(); ctx.translate(ox, oy); ctx.scale(scale, scale);
      // floor
      fieldPath(); ctx.fillStyle = '#161b34'; ctx.fill();
      ctx.save(); fieldPath(); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.025)'; for (let i = 0; i < 10; i += 2) ctx.fillRect(i * 100, 0, 100, H);
      ctx.strokeStyle = 'rgba(213,244,60,0.35)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
      ctx.beginPath(); ctx.arc(W / 2, H / 2, 90, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(47,155,255,0.12)'; ctx.fillRect(-GD, H / 2 - GH, GD, GH * 2);
      ctx.fillStyle = 'rgba(255,138,60,0.12)'; ctx.fillRect(W, H / 2 - GH, GD, GH * 2);
      ctx.restore();
      // pads
      for (const p of pads) { ctx.fillStyle = p.t > 0 ? 'rgba(213,244,60,0.15)' : 'rgba(213,244,60,0.9)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.big ? 14 : 7, 0, 7); ctx.fill(); }
      // walls
      ctx.strokeStyle = '#f2f4fa'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; fieldPath(); ctx.stroke();
      ctx.strokeStyle = '#2f9bff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, H / 2 - GH); ctx.lineTo(-GD, H / 2 - GH); ctx.lineTo(-GD, H / 2 + GH); ctx.lineTo(0, H / 2 + GH); ctx.stroke();
      ctx.strokeStyle = '#ff8a3c'; ctx.beginPath(); ctx.moveTo(W, H / 2 - GH); ctx.lineTo(W + GD, H / 2 - GH); ctx.lineTo(W + GD, H / 2 + GH); ctx.lineTo(W, H / 2 + GH); ctx.stroke();
      cars.forEach(drawTrail);
      // ball shadow + ball
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(ball.x + 3, ball.y + 4, BALL_R, 0, 7); ctx.fill();
      ctx.fillStyle = '#f7f8fc'; ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_R, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8b93b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ball.x, ball.y, BALL_R - 5, 0, 7); ctx.stroke();
      cars.forEach(drawCar);
      for (const q of S.particles) {
        const a = clamp(q.life / q.max, 0, 1);
        if (q.ring) { ctx.strokeStyle = q.col; ctx.globalAlpha = a; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.stroke(); }
        else { ctx.fillStyle = q.col; ctx.globalAlpha = a; if (q.sq) ctx.fillRect(q.x, q.y, q.sz, q.sz); else { ctx.beginPath(); ctx.arc(q.x, q.y, q.sz, 0, 7); ctx.fill(); } }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      drawHud();
    }
    function drawHud() {
      const cx = innerWidth / 2;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(11,14,26,0.92)'; ctx.fillRect(cx - 140, 10, 280, 58);
      ctx.fillStyle = '#2f9bff'; ctx.fillRect(cx - 140, 64, 140, 4); ctx.fillStyle = '#ff8a3c'; ctx.fillRect(cx, 64, 140, 4);
      ctx.fillStyle = '#f2f4fa'; ctx.font = 'italic 800 40px "Barlow Condensed", Arial Narrow, sans-serif';
      ctx.fillText(S.score[0], cx - 95, 52); ctx.fillText(S.score[1], cx + 95, 52);
      const t = Math.ceil(S.time), clock = S.ot ? 'OT' : Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
      ctx.font = 'italic 800 28px "Barlow Condensed", Arial Narrow, sans-serif'; ctx.fillText(clock, cx, 46);
      // boost bar
      const bw = touchy ? 150 : 220, bx = touchy ? innerWidth / 2 - bw / 2 : 24, by = innerHeight - 40;
      ctx.fillStyle = 'rgba(11,14,26,0.85)'; ctx.fillRect(bx - 8, by - 28, bw + 16, 50);
      ctx.textAlign = 'left'; ctx.fillStyle = '#9aa3c4'; ctx.font = '600 12px Geist, system-ui, sans-serif'; ctx.fillText('BOOST', bx, by - 12);
      ctx.fillStyle = 'rgba(242,244,250,0.14)'; ctx.fillRect(bx, by - 4, bw, 12);
      ctx.fillStyle = '#d5f43c'; ctx.fillRect(bx, by - 4, bw * player.boost / 100, 12);
      ctx.fillStyle = '#f2f4fa'; ctx.font = 'italic 800 26px "Barlow Condensed", Arial Narrow, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(Math.round(player.boost), bx + bw, by - 10);
      ctx.textAlign = 'center';
      if (S.state === 'countdown') { ctx.font = 'italic 800 120px "Barlow Condensed", Arial Narrow, sans-serif'; ctx.fillStyle = '#d5f43c'; ctx.fillText(Math.ceil(S.timer), cx, innerHeight / 2 + 40); }
      if (S.flashT > 0 && S.flash) { ctx.font = 'italic 800 90px "Barlow Condensed", Arial Narrow, sans-serif'; ctx.fillStyle = S.flash === 'Conceded' || S.flash === 'Demolished' ? '#ff8a3c' : '#d5f43c'; ctx.globalAlpha = clamp(S.flashT, 0, 1); ctx.fillText(S.flash.toUpperCase(), cx, innerHeight / 2 - 150); ctx.globalAlpha = 1; }
      if (!opts.auto && !touchy) { ctx.textAlign = 'right'; ctx.font = '500 12px Geist, system-ui, sans-serif'; ctx.fillStyle = '#9aa3c4'; ctx.fillText(player.human ? 'WASD / arrows drive · Shift boost · Space drift · Tab AI drives · Esc pause' : 'The AI is driving your car · Tab to take over · Esc pause', innerWidth - 20, innerHeight - 16); }
    }

    let paused = false;
    function setPause(on) {
      if (S.finished) return;
      paused = on; menu.hidden = !on;
      if (on) {
        menu.innerHTML = '<div class="p2d-card"><div class="p2d-big">Paused</div><div class="p2d-actions"><button class="btn btn-primary" id="p2dResume">Resume</button><button class="btn" id="p2dForfeit">Forfeit match</button></div></div>';
        menu.querySelector('#p2dResume').addEventListener('click', () => setPause(false));
        menu.querySelector('#p2dForfeit').addEventListener('click', () => endMatch(true));
      } else last = performance.now();
    }
    function onKey(e) {
      if (e.code === 'Escape') { setPause(!paused); e.preventDefault(); return; }
      if (e.code === 'Tab') { setManual(!player.human); e.preventDefault(); return; }
      keys[e.code] = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    }
    function onKeyUp(e) { keys[e.code] = false; }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000) * timeScale * (player.human ? 1 : userSpeed); last = now;
      if (!paused) { let left = dt; while (left > 0 && !S.finished) { const h = Math.min(left, 1 / 40); update(h); left -= h; } }
      draw();
    }
    addEventListener('keydown', onKey); addEventListener('keyup', onKeyUp); addEventListener('resize', resize);
    resize(); kickoff(); last = performance.now(); raf = requestAnimationFrame(frame);
    return { state: S, cars, ball, stop: () => { cancelAnimationFrame(raf); root.remove(); } };
  }

  window.Play2D = { start, COSMETICS, DEFAULT_GARAGE, item };
})();
