/* Manager mode: take over a real RLCS org, run the squad and answer to the board.
   Shares the calendar (state.day) and the pro league results with the player career. Own save: rtp-manager-v1. */
(function () {
  const KEY = 'rtp-manager-v1';
  let M = {};
  try { M = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { M = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(M)); } catch (e) { /* ignore */ } };
  let pick = 'EU';

  const seasonOf = d => Math.floor(d / 280) + 1;
  const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4) % 4] || 'th');
  const money = n => (n >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'M' : '$' + Math.round(n / 1000) + 'k');
  const leagueOf = team => LEAGUES.find(l => l.regions.includes(team.region)) || LEAGUES[0];
  const rnd = (seed, lo, hi) => lo + (hashStr(seed) % (hi - lo + 1));
  const ovrOf = req => clamp(Math.round(48 + (req - 2000) * 0.03), 40, 97);

  /* ---------- squad (generated from the team rating, stable per player and season) ---------- */
  function squad(team, season) {
    const base = ovrOf(team.req);
    const mk = (name, role, i) => {
      const s = team.name + '|' + name + '|';
      const attrs = ['Mechanics', 'Positioning', 'Game sense', 'Boost', 'Consistency'].map((a, k) => clamp(base + rnd(s + a, -9, 9) + (role === 'player' ? 0 : -6), 35, 99));
      const ovr = Math.round(attrs.reduce((a, b) => a + b, 0) / attrs.length);
      return {
        name, role, ovr, attrs, age: rnd(s + 'age', role === 'coach' ? 27 : 17, role === 'coach' ? 41 : 28),
        salary: Math.round(((ovr - 40) ** 2 * 180) / 1000) * 1000 * (role === 'coach' ? 0.6 : role === 'sub' ? 0.5 : 1),
        until: Math.max(season, 1) + rnd(s + 'contract' + season, 0, 2), moodBase: rnd(s + 'mood', 45, 75)
      };
    };
    const list = team.players.map((n, i) => mk(n, 'player', i));
    if (team.sub) list.push(mk(team.sub, 'sub', 0));
    if (team.coach) list.push(mk(team.coach, 'coach', 0));
    return list;
  }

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
  // the board's confidence now: where the club is against what was asked
  function confidence(carry, man, rank, played, winPct) {
    if (!played) return carry;
    return Math.round(clamp(carry + (man.target - rank) * 3 + (winPct - man.winTarget) * 0.35, 3, 100));
  }
  // close finished seasons: reward or punish, and sack a manager the board has lost faith in
  function settleSeasons() {
    if (!M.org) return;
    const team = TEAM_BY_NAME.get(M.org); if (!team) return;
    const league = leagueOf(team), man = mandate(team, league);
    const cur = seasonOf(state.day);
    if (M.since > state.day) { M.since = state.day; M.seen = cur; M.carry = 60; }
    while (M.seen < cur) {
      const from = (M.seen - 1) * 280, to = from + 279;
      const table = tableFor(league, from, to), rank = table.findIndex(r => r.name === M.org) + 1;
      const rec = seriesOf(M.org, league, from, to), wins = rec.filter(s => s.mine > s.theirs).length;
      const winPct = rec.length ? Math.round(wins / rec.length * 100) : 0;
      const met = rank <= man.target;
      const conf = clamp(Math.round(M.carry + (met ? 12 : -16) + (winPct >= man.winTarget ? 6 : -4)), 0, 100);
      M.history = (M.history || []).concat([{ season: M.seen, rank, wins, played: rec.length, met, conf }]);
      M.carry = conf; M.seen++;
      if (conf < 12) {
        M.org = null; save();
        showToast('The board sacked you after season ' + (M.seen - 1) + '.', 'warn');
        return;
      }
      showToast('Season ' + (M.seen - 1) + ': finished ' + ord(rank) + ' — mandate ' + (met ? 'met' : 'missed') + '.', met ? 'good' : 'warn');
    }
    save();
  }

  /* ---------- screens ---------- */
  const bar = (v, color) => '<div class="progress"><div class="progress-fill" style="width:' + clamp(v, 0, 100) + '%;' + (color ? 'background:' + color : '') + '"></div></div>';
  const crest = (t, size) => '<span class="crest" data-slug="' + (t.real ? t.slug : '') + '" data-domains="' + (t.domains || []).join(',') + '">' + crestSvg(t, size) + '</span>';

  function renderPick() {
    const league = LEAGUES.find(l => l.id === pick) || LEAGUES[0];
    const teams = (window.TEAMS || []).filter(t => t.real && league.regions.includes(t.region)).sort((a, b) => b.req - a.req);
    const cards = teams.map(t => {
      const sq = squad(t, seasonOf(state.day));
      const wages = sq.reduce((a, p) => a + p.salary, 0);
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

  function renderClub() {
    const team = TEAM_BY_NAME.get(M.org), league = leagueOf(team), man = mandate(team, league);
    const cur = seasonOf(state.day), from = (cur - 1) * 280;
    const table = tableFor(league, from, state.day), rank = table.findIndex(r => r.name === M.org) + 1;
    const rec = seriesOf(M.org, league, from, state.day);
    const wins = rec.filter(s => s.mine > s.theirs).length, played = rec.length;
    const winPct = played ? Math.round(wins / played * 100) : 0;
    const conf = confidence(M.carry, man, rank, played, winPct);
    const recent = rec.slice(-5), form = recent.reduce((a, s) => a + (s.mine > s.theirs ? 1 : -1), 0) / Math.max(1, recent.length);
    const sq = squad(team, cur), wages = sq.reduce((a, p) => a + p.salary, 0);
    const wageBudget = Math.round(wages * 1.2 / 1000) * 1000, transfer = Math.max(100000, (team.req - 1800) * 400);
    const next = nextSeries(M.org, league);
    const ok = rank && rank <= man.target;

    const players = sq.map(p => {
      const mood = moodOf(p, form), face = moodFace(mood);
      return '<div class="mgr-row"><div class="mgr-name"><b>' + esc(p.name) + '</b><span class="card-note">' + (p.role === 'player' ? 'Starter' : p.role === 'sub' ? 'Substitute' : 'Coach') + ' · ' + p.age + 'y</span></div>' +
        '<div class="mgr-ovr">' + p.ovr + '</div>' +
        '<div class="mgr-attrs">' + p.attrs.map((a, i) => '<span title="' + ['Mechanics', 'Positioning', 'Game sense', 'Boost', 'Consistency'][i] + '">' + a + '</span>').join('') + '</div>' +
        '<div class="mgr-con">' + money(p.salary) + '<span class="card-note">to S' + p.until + '</span></div>' +
        '<div class="mgr-mood" title="' + face[1] + '">' + face[0] + ' <span class="card-note">' + face[1] + '</span></div></div>';
    }).join('');

    const results = recent.slice().reverse().map(s =>
      '<div class="match-row"><div class="result-pill ' + (s.mine > s.theirs ? 'win' : 'loss') + '">' + (s.mine > s.theirs ? 'W' : 'L') + '</div>' +
      '<div class="match-main"><div class="match-name">' + smallCrest(s.opp, 18) + ' ' + esc(s.opp) + '</div><div class="card-note">' + esc(fmtDate(s.day)) + '</div></div>' +
      '<div class="match-score">' + s.mine + ' - ' + s.theirs + '</div></div>').join('') || '<div class="card-note">No series played this season yet.</div>';

    const hist = (M.history || []).slice(-4).reverse().map(h => '<div class="card-note">Season ' + h.season + ': ' + ord(h.rank) + ', ' + h.wins + '/' + h.played + ' series won, mandate ' + (h.met ? 'met' : 'missed') + '</div>').join('');
    const statement = conf >= 75 ? 'The board is delighted. You have its full backing.' : conf >= 50 ? 'The board is satisfied but wants the mandate delivered.' : conf >= 25 ? 'The board is getting nervous. Results need to turn.' : 'The board is close to making a change.';

    $('#app').innerHTML =
      '<div class="mgr-head">' + crest(team, 72) + '<div style="flex:1"><div class="page-title" style="margin:0">' + esc(team.name) + '</div>' +
      '<div class="card-note">' + esc(league.name) + ' · season ' + cur + ' · ' + (rank ? ord(rank) + ' of ' + man.size : 'no games yet') + ' · ' + wins + '-' + (played - wins) + ' in series</div></div>' +
      '<button class="btn" data-action="mgr" data-act="resign">Resign</button></div>' +
      '<div class="mgr-grid">' +
      '<div class="card card-pad"><div class="card-title">Board</div>' +
        '<div class="mgr-conf"><b>' + conf + '</b><span class="card-note">confidence</span></div>' + bar(conf, conf < 25 ? 'var(--red)' : '') +
        '<p class="card-note" style="margin:10px 0">' + esc(statement) + '</p>' +
        '<div class="mgr-obj"><span class="tag ' + (played ? (ok ? 'green' : 'red') : '') + '">' + (man.target === 1 ? 'Win the league' : 'Finish top ' + man.target) + '</span><span class="card-note">now ' + (rank ? ord(rank) : '–') + '</span></div>' +
        '<div class="mgr-obj"><span class="tag ' + (played ? (winPct >= man.winTarget ? 'green' : 'red') : '') + '">Win ' + man.winTarget + '% of series</span><span class="card-note">now ' + (played ? winPct + '%' : '–') + '</span></div>' +
        (hist ? '<div style="margin-top:12px">' + hist + '</div>' : '') + '</div>' +
      '<div class="card card-pad"><div class="card-title">Fixtures</div>' +
        (next ? '<div class="mgr-next">' + smallCrest(next.opp, 26) + '<div><b>vs ' + esc(next.opp) + '</b><div class="card-note">' + esc(fmtDate(next.day, true)) + ' · ' + (next.day - state.day) + ' day' + (next.day - state.day === 1 ? '' : 's') + '</div></div></div>' +
        '<button class="btn btn-primary btn-block" data-action="mgr" data-act="next">Play to next series</button>' : '<div class="card-note">No fixtures scheduled.</div>') +
        '<div style="margin-top:14px">' + results + '</div></div>' +
      '<div class="card card-pad"><div class="card-title">Finances</div>' +
        '<div class="mgr-fin"><span>Transfer budget</span><b>' + money(transfer) + '</b></div>' +
        '<div class="mgr-fin"><span>Wage budget</span><b>' + money(wageBudget) + '</b></div>' +
        '<div class="mgr-fin"><span>Wage bill</span><b>' + money(wages) + '</b></div>' +
        '<div class="mgr-fin"><span>Headroom</span><b>' + money(wageBudget - wages) + '</b></div>' +
        '<p class="card-note" style="margin-top:10px">Transfers, sponsors and training arrive next.</p></div>' +
      '</div>' +
      '<div class="card card-pad" style="margin-top:14px"><div class="card-title">Squad <span class="card-note">overall · mechanics, positioning, game sense, boost, consistency</span></div><div class="mgr-table">' + players + '</div></div>';
    applyLogos();
  }

  function render() {
    settleSeasons();
    if (M.org && TEAM_BY_NAME.get(M.org)) renderClub(); else renderPick();
  }

  function action(el) {
    const act = el.dataset.act;
    if (act === 'league') { pick = el.dataset.id; render(); return; }
    if (act === 'take') {
      const name = el.dataset.team;
      openModal({
        title: 'Take over ' + name + '?',
        html: '<p>You will manage this roster from season ' + seasonOf(state.day) + '. The board will set its mandate straight away.</p>',
        buttons: [
          { label: 'Cancel', onClick: closeModal },
          { label: 'Take over', class: 'btn-primary', onClick: () => { M = { org: name, since: state.day, seen: seasonOf(state.day), carry: 60, history: [] }; save(); closeModal(); render(); } }
        ]
      });
      return;
    }
    if (act === 'next') {
      const team = TEAM_BY_NAME.get(M.org), next = team && nextSeries(M.org, leagueOf(team));
      if (next) { jumpDays(next.day - state.day); }
      return;
    }
    if (act === 'resign') {
      openModal({
        title: 'Resign from ' + M.org + '?', html: '<p>You leave the club and can take over another one. Your history here is lost.</p>',
        buttons: [{ label: 'Stay', onClick: closeModal }, { label: 'Resign', class: 'btn-primary', onClick: () => { M = {}; save(); closeModal(); render(); } }]
      });
    }
  }

  window.Manager = { render, action };
})();
