/* Manager mode: take over a real RLCS org, run the squad and answer to the board.
   Shares the calendar (state.day) and the pro league results with the player career. Own save: rtp-manager-v1. */
(function () {
  const KEY = 'rtp-manager-v1';
  const MAX_PLAYERS = 6, MIN_PLAYERS = 3;
  const ATTRS = ['Mechanics', 'Positioning', 'Game sense', 'Boost', 'Consistency'];
  let M = {};
  try { M = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { M = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(M)); } catch (e) { /* ignore */ } };
  let pick = 'EU', view = 'hq', mtab = 'fa', sort = 'ovr';

  const seasonOf = d => Math.floor(d / 280) + 1;
  const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4) % 4] || 'th');
  const money = n => (Math.abs(n) >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'M' : '$' + Math.round(n / 1000) + 'k');
  const leagueOf = team => LEAGUES.find(l => l.regions.includes(team.region)) || LEAGUES[0];
  const rnd = (seed, lo, hi) => lo + (hashStr(seed) % (hi - lo + 1));
  const ovrOf = req => clamp(Math.round(48 + (req - 2000) * 0.03), 40, 97);
  const salaryFor = ovr => Math.round(((ovr - 40) ** 2 * 180) / 1000) * 1000;
  const valueOf = p => Math.round(p.salary * (p.age <= 21 ? 3.2 : p.age >= 27 ? 1.6 : 2.4) / 1000) * 1000;
  const flag = n => (window.flagOf ? window.flagOf(n) : '');
  const cur = () => seasonOf(state.day);
  const budgetOf = req => Math.max(300000, (req - 1500) * 1200);

  /* ---------- squads (generated from the team rating, stable per player) ---------- */
  function mkPlayer(team, name, role, season, ovrBase) {
    const s = team + '|' + name + '|';
    const base = ovrBase + (role === 'coach' ? -4 : 0);
    const attrs = ATTRS.map(a => clamp(base + rnd(s + a, -9, 9), 35, 99));
    const ovr = Math.round(attrs.reduce((a, b) => a + b, 0) / attrs.length);
    return {
      name, role, ovr, attrs, age: rnd(s + 'age', role === 'coach' ? 27 : 16, role === 'coach' ? 41 : 30),
      salary: Math.round(salaryFor(ovr) * (role === 'coach' ? 0.6 : 1) / 1000) * 1000,
      until: Math.max(season, 1) + rnd(s + 'contract' + season, 0, 2), moodBase: rnd(s + 'mood', 45, 75)
    };
  }
  function squad(team, season) {
    const base = ovrOf(team.req);
    const list = team.players.concat(team.sub ? [team.sub] : []).map(n => mkPlayer(team.name, n, 'player', season, base));
    if (team.coach) list.push(mkPlayer(team.name, team.coach, 'coach', season, base));
    return list;
  }

  /* ---------- the managed club's own state ---------- */
  const starters = () => (M.players || []).slice().sort((a, b) => b.ovr - a.ovr).slice(0, 3);
  const avgTop = () => { const s = starters(); return s.length ? s.reduce((a, p) => a + p.ovr, 0) / s.length : 40; };
  const wageBill = () => (M.players || []).concat(M.coach ? [M.coach] : []).reduce((a, p) => a + p.salary, 0);

  function initClub(name) {
    const team = TEAM_BY_NAME.get(name), sq = squad(team, cur());
    M = { org: name, since: state.day, seen: cur(), carry: 60, history: [], players: sq.filter(p => p.role === 'player'), coach: sq.find(p => p.role === 'coach') || null,
      cash: budgetOf(team.req), taken: {}, sold: {}, fa: [], reqLog: [] };
    M.wageBudget = Math.round(wageBill() * 1.2 / 1000) * 1000;
    M.baseAvg = avgTop();
    save();
  }
  // the squad changed: from tomorrow the club plays at the new strength (earlier results stay as they were)
  function commitRoster() {
    const team = TEAM_BY_NAME.get(M.org), req = Math.round(team.req + (avgTop() - M.baseAvg) / 0.03);
    M.reqLog = (M.reqLog || []).filter(e => e.d !== state.day + 1).concat([{ d: state.day + 1, req }]);
    save();
  }
  function reqAt(name, day, base) {
    if (!M.org || name !== M.org || !M.reqLog) return base;
    let r = base; M.reqLog.forEach(e => { if (e.d <= day) r = e.req; });
    return r;
  }

  /* ---------- transfer market ---------- */
  const SYL = ['Zy', 'Kro', 'Vex', 'Nim', 'Tal', 'Rio', 'Dax', 'Ful', 'Mox', 'Qui'], SUF = ['ro', 'ne', 'lix', 'tt', 'ze', 'ko', 'xo', 'sh', 'vy', 'an'];
  function freeAgents() {
    const season = cur(), list = [];
    for (let i = 0; i < 30; i++) {
      const k = (i * 37 + season * 11) % 100, name = SYL[Math.floor(k / 10)] + SUF[k % 10] + (season > 1 ? '' : '');
      if ((M.taken || {})[name]) continue;
      const p = mkPlayer('FA' + season, name, 'player', season, rnd('fa|' + season + '|' + i, 52, 78));
      p.until = 0; p.org = null; list.push(p);
    }
    (M.fa || []).forEach(p => { if (!(M.taken || {})[p.name]) list.push(Object.assign({}, p, { org: null })); });
    return list;
  }
  function otherPlayers() {
    const out = [], season = cur();
    (window.TEAMS || []).filter(t => t.real && t.name !== M.org).forEach(t => squad(t, season).filter(p => p.role === 'player').forEach(p => {
      if (!(M.taken || {})[p.name] && !(M.sold || {})[p.name]) out.push(Object.assign(p, { org: t.name }));
    }));
    return out;
  }
  const sellerNeed = p => valueOf(p) * (0.85 + 0.3 * ((hashStr(p.name + '|' + cur()) % 100) / 100));
  const playerAsk = p => Math.round(salaryFor(p.ovr) * (1 + clamp((p.ovr - avgTop()) / 60, 0, 0.3)) / 1000) * 1000;

  /* ---------- league table and the club's own results ---------- */
  function tableFor(league, from, to) {
    const rows = new Map(teamsOf(league).map(n => [n, { name: n, pld: 0, w: 0, l: 0, gw: 0, gl: 0 }]));
    for (let day = from; day <= to; day++) {
      if (day % 7 !== league.dow) continue;
      proMatchesOn(day).filter(m => m.league === league.id).forEach(m => {
        const a = rows.get(m.a), b = rows.get(m.b);
        a.pld++; b.pld++; a.gw += m.sa; a.gl += m.sb; b.gw += m.sb; b.gl += m.sa;
        if (m.sa > m.sb) { a.w++; b.l++; } else { b.w++; a.l++; }
      });
    }
    return [...rows.values()].sort((x, y) => y.w - x.w || (y.gw - y.gl) - (x.gw - x.gl) || (x.name < y.name ? -1 : 1));
  }
  function seriesOf(org, league, from, to) {
    const out = [];
    for (let day = from; day <= to; day++) {
      if (day % 7 !== league.dow) continue;
      proMatchesOn(day).filter(m => m.league === league.id && (m.a === org || m.b === org)).forEach(m => {
        const home = m.a === org;
        out.push({ day, opp: home ? m.b : m.a, mine: home ? m.sa : m.sb, theirs: home ? m.sb : m.sa });
      });
    }
    return out;
  }
  function nextSeries(org, league) {
    for (let day = state.day + 1; day <= state.day + 280; day++) {
      if (day % 7 !== league.dow) continue;
      const m = proMatchesOn(day).find(x => x.league === league.id && (x.a === org || x.b === org));
      if (m) return { day, opp: m.a === org ? m.b : m.a };
    }
    return null;
  }

  /* ---------- the board ---------- */
  function mandate(team, league) {
    const order = teamsOf(league).slice().sort((a, b) => reqOf(b) - reqOf(a));
    const expected = order.indexOf(team.name) + 1;
    const target = clamp(Math.ceil(expected * 0.8), 1, order.length); // a little better than the squad's rating
    const winTarget = Math.round(clamp(72 - expected * 1.7, 35, 75));
    return { expected, target, winTarget, size: order.length };
  }
  function confidence(carry, man, rank, played, winPct) {
    if (!played) return carry;
    return Math.round(clamp(carry + (man.target - rank) * 3 + (winPct - man.winTarget) * 0.35, 3, 100));
  }
  // a season ended: contracts run out, young players grow and veterans fade, the board gives its verdict
  function rollSquad(closing) {
    const team = TEAM_BY_NAME.get(M.org), notes = [], left = {};
    M.players = M.players.filter(p => {
      if (p.until <= closing) { M.fa.push(Object.assign({}, p, { until: 0 })); left[p.name] = 1; notes.push(p.name + ' left as a free agent'); return false; }
      return true;
    });
    if (M.coach && M.coach.until <= closing) { notes.push('coach ' + M.coach.name + ' left'); M.coach = null; }
    M.players.concat(M.coach ? [M.coach] : []).forEach(p => {
      const d = p.age <= 21 ? rnd(p.name + closing + 'g', 2, 4) : p.age <= 25 ? rnd(p.name + closing + 'g', 0, 2) : p.age <= 29 ? rnd(p.name + closing + 'g', -1, 1) : rnd(p.name + closing + 'g', -2, 0);
      p.age++; p.attrs = p.attrs.map(a => clamp(a + d, 30, 99)); p.ovr = Math.round(p.attrs.reduce((a, b) => a + b, 0) / p.attrs.length);
    });
    let guard = 0;
    while (M.players.length < MIN_PLAYERS && guard++ < 5) { // the assistant manager patches the gap
      const fa = freeAgents().filter(x => !left[x.name]).sort((a, b) => b.ovr - a.ovr)[0]; if (!fa) break;
      M.players.push(Object.assign({}, fa, { until: closing + 2 })); M.taken[fa.name] = 'me'; notes.push('your assistant signed ' + fa.name);
    }
    M.fa = M.fa.filter(p => !M.taken[p.name]).slice(-30);
    return notes;
  }
  function settleSeasons() {
    if (!M.org) return;
    const team = TEAM_BY_NAME.get(M.org); if (!team) { M = {}; return; }
    if (!M.players) { const keep = M.org; initClub(keep); }
    const league = leagueOf(team), man = mandate(team, league), now = cur();
    if (M.since > state.day) { M.since = state.day; M.seen = now; M.carry = 60; }
    while (M.seen < now) {
      const from = (M.seen - 1) * 280, to = from + 279;
      const table = tableFor(league, from, to), rank = table.findIndex(r => r.name === M.org) + 1;
      const rec = seriesOf(M.org, league, from, to), wins = rec.filter(s => s.mine > s.theirs).length;
      const winPct = rec.length ? Math.round(wins / rec.length * 100) : 0;
      const met = rank <= man.target, overspent = wageBill() > M.wageBudget;
      const conf = clamp(Math.round(M.carry + (met ? 12 : -16) + (winPct >= man.winTarget ? 6 : -4) - (overspent ? 8 : 0)), 0, 100);
      M.history = (M.history || []).concat([{ season: M.seen, rank, wins, played: rec.length, met, conf }]);
      M.cash += Math.round(budgetOf(team.req) * (met ? 0.8 : 0.5)); // the board tops up the budget
      const notes = rollSquad(M.seen);
      M.carry = conf; M.seen++;
      if (conf < 12) {
        M.org = null; save();
        showToast('The board sacked you after season ' + (M.seen - 1) + '.', 'warn');
        return;
      }
      showToast('Season ' + (M.seen - 1) + ': ' + ord(rank) + ', mandate ' + (met ? 'met' : 'missed') + (overspent ? ' (over the wage budget)' : '') + '.', met ? 'good' : 'warn');
      if (notes.length) showToast(notes.join('; ') + '.', 'info');
      commitRoster();
    }
    save();
  }

  /* ---------- screens ---------- */
  const bar = (v, color) => '<div class="progress"><div class="progress-fill" style="width:' + clamp(v, 0, 100) + '%;' + (color ? 'background:' + color : '') + '"></div></div>';
  const crest = (t, size) => '<span class="crest" data-slug="' + (t.real ? t.slug : '') + '" data-domains="' + (t.domains || []).join(',') + '">' + crestSvg(t, size) + '</span>';
  const attrCells = p => '<div class="mgr-attrs">' + p.attrs.map((a, i) => '<span title="' + ATTRS[i] + '">' + a + '</span>').join('') + '</div>';
  const btn = (label, act, name, cls) => '<button class="btn ' + (cls || '') + ' btn-sm" data-action="mgr" data-act="' + act + '" data-name="' + esc(name) + '">' + label + '</button>';

  function renderPick() {
    const league = LEAGUES.find(l => l.id === pick) || LEAGUES[0];
    const teams = (window.TEAMS || []).filter(t => t.real && league.regions.includes(t.region)).sort((a, b) => b.req - a.req);
    const cards = teams.map(t => {
      const wages = squad(t, cur()).reduce((a, p) => a + p.salary, 0);
      return '<div class="club-card"><div class="club-row">' + crest(t, 52) +
        '<div style="flex:1"><div class="card-title-lg" style="margin-top:0">' + esc(t.name) + '</div>' +
        '<div class="card-note">' + esc(t.players.join(' · ')) + (t.coach ? ' · coach ' + esc(t.coach) : '') + '</div></div></div>' +
        '<div class="card-meta" style="margin-top:12px"><span class="tag cyan">Rating ' + ovrOf(t.req) + '</span>' +
        '<span class="tag gold">Wages ' + money(wages) + '</span><span class="tag">' + esc(t.region) + '</span></div>' +
        '<button class="btn btn-primary btn-block" data-action="mgr" data-act="take" data-team="' + esc(t.name) + '">Take over ' + esc(t.name) + '</button></div>';
    }).join('');
    $('#app').innerHTML =
      '<div class="page-title">Manager</div><p class="card-note" style="margin:6px 0 16px">Take over a real RLCS organisation: its roster is under contract, the board sets a mandate every season and your results come from the same pro calendar as the rest of the game.</p>' +
      '<div class="mgr-tabs">' + LEAGUES.map(l => '<button class="chip' + (l.id === pick ? ' on' : '') + '" data-action="mgr" data-act="league" data-id="' + l.id + '">' + esc(l.name) + '</button>').join('') + '</div>' +
      '<div class="club-grid">' + cards + '</div>';
    applyLogos();
  }

  function moodOf(p, form) { return clamp(Math.round(p.moodBase + form * 7 + (p.ovr % 5) - 2), 5, 100); }
  const moodFace = m => m >= 75 ? ['😀', 'Happy'] : m >= 50 ? ['🙂', 'Content'] : m >= 30 ? ['😐', 'Restless'] : ['😠', 'Unhappy'];
  let lastForm = 0;

  function renderClub() {
    const team = TEAM_BY_NAME.get(M.org), league = leagueOf(team), man = mandate(team, league);
    const now = cur(), from = (now - 1) * 280;
    const table = tableFor(league, from, state.day), rank = table.findIndex(r => r.name === M.org) + 1;
    const rec = seriesOf(M.org, league, from, state.day);
    const wins = rec.filter(s => s.mine > s.theirs).length, played = rec.length;
    const winPct = played ? Math.round(wins / played * 100) : 0;
    const conf = confidence(M.carry, man, rank, played, winPct);
    const recent = rec.slice(-5), form = lastForm = recent.reduce((a, s) => a + (s.mine > s.theirs ? 1 : -1), 0) / Math.max(1, recent.length);
    const wages = wageBill(), next = nextSeries(M.org, league), ok = rank && rank <= man.target;
    const top3 = new Set(starters().map(p => p.name));

    const row = p => {
      const mood = moodOf(p, form), face = moodFace(mood), left = p.until - now;
      const tag = p.role === 'coach' ? 'Coach' : top3.has(p.name) ? 'Starter' : 'Bench';
      return '<div class="mgr-row"><div class="mgr-name"><b>' + flag(p.name) + esc(p.name) + '</b><span class="card-note">' + tag + ' · ' + p.age + 'y</span></div>' +
        '<div class="mgr-ovr">' + p.ovr + '</div>' + attrCells(p) +
        '<div class="mgr-con">' + money(p.salary) + '<span class="card-note' + (left <= 0 ? ' mgr-warn' : '') + '">' + (left <= 0 ? 'expires this season' : 'to season ' + p.until) + '</span></div>' +
        '<div class="mgr-mood" title="' + face[1] + '">' + face[0] + ' <span class="card-note">' + face[1] + '</span></div>' +
        '<div class="mgr-acts">' + btn('Renew', 'renew', p.name) + (p.role === 'player' ? btn('Sell', 'sell', p.name) + btn('Release', 'release', p.name) : '') + '</div></div>';
    };
    const people = M.players.slice().sort((a, b) => b.ovr - a.ovr).concat(M.coach ? [M.coach] : []);

    const results = recent.slice().reverse().map(s =>
      '<div class="match-row"><div class="result-pill ' + (s.mine > s.theirs ? 'win' : 'loss') + '">' + (s.mine > s.theirs ? 'W' : 'L') + '</div>' +
      '<div class="match-main"><div class="match-name">' + smallCrest(s.opp, 18) + ' ' + esc(s.opp) + '</div><div class="card-note">' + esc(fmtDate(s.day)) + '</div></div>' +
      '<div class="match-score">' + s.mine + ' - ' + s.theirs + '</div></div>').join('') || '<div class="card-note">No series played this season yet.</div>';
    const hist = (M.history || []).slice(-4).reverse().map(h => '<div class="card-note">Season ' + h.season + ': ' + ord(h.rank) + ', ' + h.wins + '/' + h.played + ' series won, mandate ' + (h.met ? 'met' : 'missed') + '</div>').join('');
    const statement = conf >= 75 ? 'The board is delighted. You have its full backing.' : conf >= 50 ? 'The board is satisfied but wants the mandate delivered.' : conf >= 25 ? 'The board is getting nervous. Results need to turn.' : 'The board is close to making a change.';
    const short = M.players.length < MIN_PLAYERS;

    $('#app').innerHTML =
      '<div class="mgr-head">' + crest(team, 72) + '<div style="flex:1"><div class="page-title" style="margin:0">' + esc(team.name) + '</div>' +
      '<div class="card-note">' + esc(league.name) + ' · season ' + now + ' · ' + (rank ? ord(rank) + ' of ' + man.size : 'no games yet') + ' · ' + wins + '-' + (played - wins) + ' in series</div></div>' +
      '<button class="btn btn-primary" data-action="mgr" data-act="market">Transfer market</button><button class="btn" data-action="mgr" data-act="resign">Resign</button></div>' +
      '<div class="mgr-grid">' +
      '<div class="card card-pad"><div class="card-title">Board</div>' +
        '<div class="mgr-conf"><b>' + conf + '</b><span class="card-note">confidence</span></div>' + bar(conf, conf < 25 ? 'var(--red)' : '') +
        '<p class="card-note" style="margin:10px 0">' + esc(statement) + '</p>' +
        '<div class="mgr-obj"><span class="tag ' + (played ? (ok ? 'green' : 'red') : '') + '">' + (man.target === 1 ? 'Win the league' : 'Finish top ' + man.target) + '</span><span class="card-note">now ' + (rank ? ord(rank) : '–') + '</span></div>' +
        '<div class="mgr-obj"><span class="tag ' + (played ? (winPct >= man.winTarget ? 'green' : 'red') : '') + '">Win ' + man.winTarget + '% of series</span><span class="card-note">now ' + (played ? winPct + '%' : '–') + '</span></div>' +
        '<div class="mgr-obj"><span class="tag ' + (wages <= M.wageBudget ? 'green' : 'red') + '">Stay inside the wage budget</span><span class="card-note">' + money(wages) + ' / ' + money(M.wageBudget) + '</span></div>' +
        (hist ? '<div style="margin-top:12px">' + hist + '</div>' : '') + '</div>' +
      '<div class="card card-pad"><div class="card-title">Fixtures</div>' +
        (next ? '<div class="mgr-next">' + smallCrest(next.opp, 26) + '<div><b>vs ' + esc(next.opp) + '</b><div class="card-note">' + esc(fmtDate(next.day, true)) + ' · ' + (next.day - state.day) + ' day' + (next.day - state.day === 1 ? '' : 's') + '</div></div></div>' +
        '<button class="btn btn-primary btn-block" data-action="mgr" data-act="next"' + (short ? ' disabled' : '') + '>' + (short ? 'Sign ' + (MIN_PLAYERS - M.players.length) + ' more player(s) first' : 'Play to next series') + '</button>' : '<div class="card-note">No fixtures scheduled.</div>') +
        '<div style="margin-top:14px">' + results + '</div></div>' +
      '<div class="card card-pad"><div class="card-title">Finances</div>' +
        '<div class="mgr-fin"><span>Transfer budget</span><b>' + money(M.cash) + '</b></div>' +
        '<div class="mgr-fin"><span>Wage budget</span><b>' + money(M.wageBudget) + '</b></div>' +
        '<div class="mgr-fin"><span>Wage bill</span><b>' + money(wages) + '</b></div>' +
        '<div class="mgr-fin"><span>Headroom</span><b class="' + (M.wageBudget - wages < 0 ? 'mgr-warn' : '') + '">' + money(M.wageBudget - wages) + '</b></div>' +
        '<p class="card-note" style="margin-top:10px">The board tops up the transfer budget each season, more when you meet the mandate. Sponsors and training arrive next.</p></div>' +
      '</div>' +
      '<div class="card card-pad" style="margin-top:14px"><div class="card-title">Squad <span class="card-note">the best three play · overall, then mechanics, positioning, game sense, boost, consistency</span></div><div class="mgr-table">' + people.map(row).join('') + '</div></div>';
    applyLogos();
  }

  function renderMarket() {
    const list = (mtab === 'fa' ? freeAgents() : otherPlayers());
    const key = { ovr: (a, b) => b.ovr - a.ovr, age: (a, b) => a.age - b.age || b.ovr - a.ovr, price: (a, b) => valueOf(a) - valueOf(b) || b.ovr - a.ovr }[sort];
    const rows = list.slice().sort(key).slice(0, 40).map(p => {
      const fee = mtab === 'fa' ? 0 : valueOf(p), afford = fee <= M.cash;
      return '<div class="mgr-row mgr-mrow"><div class="mgr-name"><b>' + flag(p.name) + esc(p.name) + '</b><span class="card-note">' + (p.org ? esc(p.org) : 'Free agent') + ' · ' + p.age + 'y</span></div>' +
        '<div class="mgr-ovr">' + p.ovr + '</div>' + attrCells(p) +
        '<div class="mgr-con">' + (mtab === 'fa' ? 'Free' : money(fee)) + '<span class="card-note">asks ' + money(playerAsk(p)) + '/yr</span></div>' +
        '<div class="mgr-acts">' + btn(mtab === 'fa' ? 'Sign' : 'Bid', 'offer', p.name, afford ? 'btn-primary' : '') + '</div></div>';
    }).join('');
    $('#app').innerHTML =
      '<div class="mgr-head"><div style="flex:1"><div class="page-title" style="margin:0">Transfer market</div>' +
      '<div class="card-note">Budget ' + money(M.cash) + ' · wage bill ' + money(wageBill()) + ' / ' + money(M.wageBudget) + ' · squad ' + M.players.length + '/' + MAX_PLAYERS + '</div></div>' +
      '<button class="btn" data-action="mgr" data-act="hq">Back to club</button></div>' +
      '<div class="mgr-tabs"><button class="chip' + (mtab === 'fa' ? ' on' : '') + '" data-action="mgr" data-act="mtab" data-id="fa">Free agents</button>' +
      '<button class="chip' + (mtab === 'org' ? ' on' : '') + '" data-action="mgr" data-act="mtab" data-id="org">Other clubs</button>' +
      '<span class="mgr-sp"></span>' +
      [['ovr', 'Best'], ['age', 'Youngest'], ['price', 'Cheapest']].map(s => '<button class="chip' + (sort === s[0] ? ' on' : '') + '" data-action="mgr" data-act="sort" data-id="' + s[0] + '">' + s[1] + '</button>').join('') + '</div>' +
      '<div class="card card-pad"><div class="mgr-table">' + (rows || '<div class="card-note">Nobody available.</div>') + '</div></div>';
  }

  function render() {
    settleSeasons();
    if (!M.org || !TEAM_BY_NAME.get(M.org)) renderPick();
    else if (view === 'market') renderMarket();
    else renderClub();
  }

  /* ---------- deals ---------- */
  const find = name => M.players.find(p => p.name === name) || (M.coach && M.coach.name === name ? M.coach : null);
  const num = id => Math.round(Number(String(($('#' + id) || {}).value || '').replace(/[^0-9.]/g, '')) || 0);
  const yearsSel = () => '<label class="card-note">Contract length</label><select id="mgrYears" class="input"><option value="1">1 season</option><option value="2" selected>2 seasons</option><option value="3">3 seasons</option></select>';
  const field = (label, id, val) => '<label class="card-note">' + label + '</label><input id="' + id + '" class="input" value="' + val + '" inputmode="numeric" />';

  function offerModal(name) {
    const p = (mtab === 'fa' ? freeAgents() : otherPlayers()).find(x => x.name === name); if (!p) return;
    const fee = p.org ? valueOf(p) : 0;
    openModal({
      title: (p.org ? 'Bid for ' : 'Sign ') + p.name,
      html: '<p class="card-note">' + p.ovr + ' overall, ' + p.age + 'y' + (p.org ? ' · ' + esc(p.org) + ' value ' + money(fee) : ' · free agent') + '. Budget ' + money(M.cash) + '.</p>' +
        (p.org ? field('Transfer fee ($)', 'mgrFee', fee) : '') + field('Yearly wage ($)', 'mgrWage', playerAsk(p)) + yearsSel(),
      buttons: [{ label: 'Cancel', onClick: closeModal }, { label: 'Make offer', class: 'btn-primary', onClick: () => resolveOffer(p) }]
    });
  }
  function resolveOffer(p) {
    const wage = num('mgrWage'), feeIn = p.org ? num('mgrFee') : 0, years = Number(($('#mgrYears') || {}).value) || 2;
    closeModal();
    if (M.players.length >= MAX_PLAYERS) return showToast('Your squad is full (' + MAX_PLAYERS + '). Release or sell someone first.', 'warn');
    if (feeIn > M.cash) return showToast('You cannot afford a ' + money(feeIn) + ' fee.', 'warn');
    if (p.org && feeIn < sellerNeed(p)) return showToast(p.org + ' rejected the bid for ' + p.name + '. They value him more than ' + money(feeIn) + '.', 'warn');
    if (wage < playerAsk(p) * 0.95) return showToast(p.name + ' turned down ' + money(wage) + ' a year. He wants about ' + money(playerAsk(p)) + '.', 'warn');
    M.cash -= feeIn; M.taken[p.name] = 'me';
    M.players.push(Object.assign({}, p, { salary: wage, until: cur() + years - 1 }));
    delete M.players[M.players.length - 1].org;
    commitRoster();
    showToast(p.name + ' signed ' + (feeIn ? 'for ' + money(feeIn) : 'on a free transfer') + ', on ' + money(wage) + ' a year' + (wageBill() > M.wageBudget ? ' (you are over the wage budget)' : '') + '.', 'good');
    render();
  }
  function renewModal(name) {
    const p = find(name); if (!p) return;
    const mood = moodOf(p, lastForm), ask = Math.round(Math.max(p.salary, salaryFor(p.ovr) * (p.role === 'coach' ? 0.6 : 1)) * (mood < 35 ? 1.15 : mood > 70 ? 0.95 : 1) / 1000) * 1000;
    openModal({
      title: 'Renew ' + p.name,
      html: '<p class="card-note">Currently ' + money(p.salary) + ' a year until season ' + p.until + '. Mood: ' + moodFace(mood)[1] + '.</p>' + field('Yearly wage ($)', 'mgrWage', ask) + yearsSel(),
      buttons: [{ label: 'Cancel', onClick: closeModal }, { label: 'Offer', class: 'btn-primary', onClick: () => {
        const wage = num('mgrWage'), years = Number(($('#mgrYears') || {}).value) || 2; closeModal();
        if (wage < ask * 0.95) return showToast(p.name + ' wants about ' + money(ask) + ' a year to stay.', 'warn');
        p.salary = wage; p.until = Math.max(p.until, cur()) + years; save(); showToast(p.name + ' signed until season ' + p.until + '.', 'good'); render();
      } }]
    });
  }
  function leaveCheck(name) {
    if (M.players.length <= MIN_PLAYERS) { showToast('You need at least ' + MIN_PLAYERS + ' players.', 'warn'); return false; }
    return !!find(name);
  }
  function releaseModal(name) {
    if (!leaveCheck(name)) return;
    const p = find(name), cost = Math.round(p.salary * Math.max(0.5, p.until - cur() + 1) * 0.5 / 1000) * 1000;
    openModal({
      title: 'Release ' + p.name + '?', html: '<p>Cancelling the contract costs ' + money(cost) + ' from the transfer budget.</p>',
      buttons: [{ label: 'Keep', onClick: closeModal }, { label: 'Release', class: 'btn-primary', onClick: () => {
        closeModal(); if (cost > M.cash) return showToast('You cannot afford the ' + money(cost) + ' pay-off.', 'warn');
        M.cash -= cost; M.players = M.players.filter(x => x !== p); M.fa.push(Object.assign({}, p, { until: 0 })); commitRoster(); showToast(p.name + ' released.', 'info'); render();
      } }]
    });
  }
  function sellModal(name) {
    if (!leaveCheck(name)) return;
    const p = find(name), fee = Math.round(valueOf(p) * (0.8 + 0.3 * ((hashStr(p.name + '|sell|' + cur()) % 100) / 100)) / 1000) * 1000;
    openModal({
      title: 'Sell ' + p.name + '?', html: '<p>An offer of <b>' + money(fee) + '</b> has come in. The money goes into your transfer budget.</p>',
      buttons: [{ label: 'Keep', onClick: closeModal }, { label: 'Accept', class: 'btn-primary', onClick: () => {
        closeModal(); M.cash += fee; M.players = M.players.filter(x => x !== p); M.sold[p.name] = 1; commitRoster(); showToast(p.name + ' sold for ' + money(fee) + '.', 'good'); render();
      } }]
    });
  }

  function action(el) {
    const act = el.dataset.act, name = el.dataset.name;
    switch (act) {
      case 'league': pick = el.dataset.id; render(); break;
      case 'take': {
        const t = el.dataset.team;
        openModal({
          title: 'Take over ' + t + '?', html: '<p>You will manage this roster from season ' + cur() + '. The board will set its mandate straight away.</p>',
          buttons: [{ label: 'Cancel', onClick: closeModal }, { label: 'Take over', class: 'btn-primary', onClick: () => { initClub(t); view = 'hq'; closeModal(); render(); } }]
        });
        break;
      }
      case 'next': {
        const team = TEAM_BY_NAME.get(M.org), next = team && nextSeries(M.org, leagueOf(team));
        if (next && M.players.length >= MIN_PLAYERS) jumpDays(next.day - state.day);
        break;
      }
      case 'market': view = 'market'; render(); break;
      case 'hq': view = 'hq'; render(); break;
      case 'mtab': mtab = el.dataset.id; render(); break;
      case 'sort': sort = el.dataset.id; render(); break;
      case 'offer': offerModal(name); break;
      case 'renew': renewModal(name); break;
      case 'release': releaseModal(name); break;
      case 'sell': sellModal(name); break;
      case 'resign':
        openModal({
          title: 'Resign from ' + M.org + '?', html: '<p>You leave the club and can take over another one. Your history here is lost.</p>',
          buttons: [{ label: 'Stay', onClick: closeModal }, { label: 'Resign', class: 'btn-primary', onClick: () => { M = {}; view = 'hq'; save(); closeModal(); render(); } }]
        });
        break;
      default: break;
    }
  }

  window.Manager = { render, action, reqAt };
})();
