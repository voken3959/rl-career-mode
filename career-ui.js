/* Road to Worlds: career UI. Renders the club career into #app. */
(function () {
  'use strict';
  const RD = window.RD;
  const H = RD.helpers;
  const {
    esc, money, fullMoney, fmtDate, fmtMonth, dateOf, dow, monthLength, ord, clamp,
    crest, regionName, teamOf, regionTeams, teamRating, wageBill, staffCost, weeklyIncome, upkeep,
    statusOf, chemistryLabel, boardProgress, nextEvent, qualifiedFor, pointsFor, prizeFor, daysToNext, squadOf,
    careerTotals, seasonRows, archiveOf
  } = H;

  const DIFF = RD.DIFFS;
  const STYLE = RD.STYLES;

  let lastKey = '';
  let lastLiveKey = '';
  let liveTimer = null, liveLast = 0;
  function stopLiveTimer() { if (liveTimer) { clearInterval(liveTimer); liveTimer = null; } }
  function ensureLiveTimer() {
    if (liveTimer) return;
    liveLast = performance.now();
    liveTimer = setInterval(() => {
      const now = performance.now();
      const dt = (now - liveLast) / 1000;
      liveLast = now;
      const C = RD.C;
      const L = C && C.match && C.match.live;
      if (RD.view !== 'live' || !L || L.done || L.paused) { stopLiveTimer(); return; }
      if (RD.tickLive && RD.tickLive(dt)) paint();
    }, 100);
  }
  function liveKeyFor(C) {
    const m = C && C.match, L = m && m.live;
    return L ? [m.eventId, m.round, L.index, L.done ? 1 : 0, L.paused ? 1 : 0, L.speed, L.boxTab == null ? -1 : L.boxTab, L.playerTab == null ? 0 : L.playerTab].join('|') : '';
  }
  function updateLiveDom() {
    const C = RD.C, L = C && C.match && C.match.live;
    const page = document.querySelector('.rd-page.live');
    if (!L || !page) return false;
    const put = (sel, value) => {
      const el = page.querySelector(sel);
      if (el && el.textContent !== String(value)) el.textContent = value;
    };
    put('[data-live-game]', 'GAME ' + (L.index + 1));
    put('[data-live-a]', L.score[0]);
    put('[data-live-clock]', liveClock(L.clock));
    put('[data-live-b]', L.score[1]);
    put('[data-live-series]', 'SERIES ' + L.a + '–' + L.b);
    const pills = page.querySelector('[data-live-pills]');
    const pillState = [L.games.length, L.a, L.b, L.index].join('|');
    if (pills && pills.dataset.state !== pillState) { pills.dataset.state = pillState; pills.innerHTML = livePillsHtml(L, false, L.result); }
    const feed = page.querySelector('[data-live-feed]');
    const feedState = L.feed.length + '|' + (L.feed[0] ? L.feed[0].elapsed : '');
    if (feed && feed.dataset.state !== feedState) { feed.dataset.state = feedState; feed.innerHTML = liveFeedHtml(L); }
    return true;
  }
  function paint() {
    const app = document.getElementById('app');
    if (!app) return;
    const C = RD.C;
    if (RD.view === 'live' && C && C.match && C.match.live && !C.match.live.done) ensureLiveTimer();
    else stopLiveTimer();
    const key = C ? RD.view + '|' + (C.match ? C.match.round + ':' + (C.match.finished ? 1 : 0) : '') + '|' + C.season : 'setup|' + (RD.setup && RD.setup.step) + '|' + (RD.setup && RD.setup.mode);
    if (key !== lastKey) { lastKey = key; window.scrollTo(0, 0); window.uiEnter && window.uiEnter(); }
    else app.classList.remove('enter');
    const liveKey = liveKeyFor(C);
    if (RD.view === 'live' && liveKey && liveKey === lastLiveKey && app.querySelector('.rd-page.live') && updateLiveDom()) return;
    lastLiveKey = liveKey;
    if (!C) { app.innerHTML = setupHtml(); return; }
    if (RD.view === 'review') { app.innerHTML = shell(reviewHtml()); return; }
    app.innerHTML = shell(pageHtml());
  }

  /* ------------------------------ shell ------------------------------ */

  function shell(content) {
    const C = RD.C;
    const view = RD.view;
    const nav = [
      ['hq', 'HQ'], ['squad', 'Squad'], ['market', 'Market'], ['training', 'Training'], ['more', 'More']
    ];
    const on = name => view === 'profile' ? name === ({ market: 'market', training: 'training', hq: 'hq', live: 'hq', matchday: 'hq', review: 'hq', inbox: 'more', finances: 'more', board: 'more', calendar: 'more', legacy: 'more', more: 'more' }[RD.profileBack] || 'squad') : name === 'more' ? ['more', 'finances', 'board', 'calendar', 'ops', 'inbox', 'legacy'].includes(view) : view === name;
    return '<div class="rd">' +
      '<header class="rd-top">' +
        '<button class="rd-icon" data-action="career" data-act="exit" title="Exit to menu" aria-label="Exit to menu">‹</button>' +
        '<span class="rd-crest">' + crest(C.org, 38) + '</span>' +
        '<div class="rd-org"><span>RLCS ' + (2026 + C.season) + (C.season > 1 ? ' · Season ' + C.season : '') + '</span><strong>' + esc(C.org) + '</strong></div>' +
        '<div class="rd-date">' + fmtDate(C.day) + '</div>' +
        '<button class="rd-play" data-action="career" data-act="play">▶ Play</button>' +
        '<button class="rd-skip" data-action="career" data-act="skip" title="Skip to the next event">»</button>' +
      '</header>' +
      '<nav class="rd-nav" aria-label="Career">' +
        nav.map(([id, label]) => '<button class="' + (on(id) ? 'on' : '') + '" data-action="career" data-act="go" data-view="' + id + '">' + label + '</button>').join('') +
      '</nav>' +
      '<main class="rd-main">' + content + '</main>' +
      '<footer class="rd-foot"><span>Road to Worlds · career mode</span><button data-action="leave-career">Player career ›</button></footer>' +
    '</div>';
  }

  function pageHtml() {
    switch (RD.view) {
      case 'squad': return squadHtml();
      case 'profile': return profileHtml();
      case 'market': return marketHtml();
      case 'training': return trainingHtml();
      case 'more': return moreHtml();
      case 'finances': return financesHtml();
      case 'board': return boardHtml();
      case 'calendar': return calendarHtml();
      case 'ops': return opsHtml();
      case 'inbox': return inboxHtml();
      case 'legacy': return legacyHtml();
      case 'matchday': return matchdayHtml();
      case 'live': return liveHtml();
      default: return hqHtml();
    }
  }

  /* ------------------------------ setup ------------------------------ */

  function setupHtml() {
    const setup = RD.setup || { step: 'choose', mode: 'takeover', region: 'NA', found: {}, diff: 'normal' };
    if (setup.step === 'choose') return startHtml();
    if (setup.step === 'found') return foundHtml();
    if (setup.step === 'details') return detailsHtml();
    return takeoverHtml();
  }

  function slotsHtml() {
    const slots = RD.slotInfo();
    return '<section class="rd-slots"><h2 class="rd-h2">Save slots</h2><div class="rd-slotgrid">' +
      slots.map(s => s.empty
        ? '<div class="rd-slot empty"><span>Slot ' + s.n + '</span><b>Empty</b><small>Start a career to fill it</small></div>'
        : '<div class="rd-slotwrap"><button class="rd-slot" data-action="career" data-act="slot-open" data-slot="' + s.n + '">' +
            '<span>Slot ' + s.n + '</span><b>' + esc(s.org) + '</b>' +
            '<small>' + esc(s.manager) + ' · ' + (s.mode === 'found' ? 'Founded' : 'Takeover') + ' · S' + s.season + ', day ' + (s.day + 1) + '</small>' +
            '<em>Continue</em>' +
          '</button><button class="rd-slotdel" data-action="career" data-act="slot-delete" data-slot="' + s.n + '" title="Delete this save">×</button></div>').join('') +
      '</div><p class="rd-fine"><button class="rd-link" data-action="career" data-act="import">Import a backup file</button></p></section>';
  }

  function startHtml() {
    return '<div class="rd rd-setup">' +
      '<div class="rd-setup-inner">' +
        '<div class="rd-kicker">Road to Worlds</div>' +
        '<h1 class="rd-display">Start a manager career</h1>' +
        '<p class="rd-lede">Build a club from nothing, or take the job at an organization that already exists.</p>' +
        '<div class="rd-startcards">' +
          '<button class="rd-startcard found" data-action="career" data-act="setup-mode" data-mode="found">' +
            '<span class="rd-startart">' + [0,1,2].map(i => crest('Founders ' + i, 46)).join('') + '</span>' +
            '<h2>Found a club</h2><p>Name it, draw its crest and sign three unknowns. The road runs from the amateur scene to Worlds.</p><em>Found a club</em>' +
          '</button>' +
          '<button class="rd-startcard takeover" data-action="career" data-act="setup-mode" data-mode="takeover">' +
            '<span class="rd-startart">' + ['Team Vitality','Karmine Corp','Nrg','Spacestation Gaming','Gentle Mates'].map(n => crest(n, 40)).join('') + '</span>' +
            '<h2>Take over an organization</h2><p>A real roster under contract, a coach, a budget and a board with a plan for every season.</p><em>Choose an organization</em>' +
          '</button>' +
        '</div>' +
        slotsHtml() +
        '<p class="rd-fine">Fan-made, non-commercial project. Saves stay in this browser. <button class="rd-link" data-action="leave-career">Player career ›</button></p>' +
      '</div>' +
    '</div>';
  }

  function takeoverHtml() {
    const setup = RD.setup;
    const region = setup.region || 'NA';
    const teams = regionTeams(region).slice().sort((a, b) => b.req - a.req);
    const selected = setup.team ? H.teamOf(setup.team) : null;
    const selectedRank = selected ? teams.findIndex(t => t.name === selected.name) + 1 : 0;
    const list = teams.map(t => '<button class="rd-teamrow ' + (setup.team === t.name ? 'on' : '') + '" data-action="career" data-act="setup-team" data-name="' + esc(t.name) + '">' +
      '<span class="rd-teamcrest">' + crest(t.name, 38) + '</span>' +
      '<span class="rd-teamname"><b>' + esc(t.name) + '</b><small>' + (t.coach ? 'Coach ' + esc(t.coach) : 'No head coach') + '</small></span>' +
      '<span class="rd-teamovr">' + H.ovrOf(t.req) + '<small>OVR</small></span>' +
      '</button>').join('');
    let detail = '<div class="rd-detail-empty">Pick an organization to read its file.</div>';
    if (selected) {
      const squad = H.squadOf(selected, 'rlcs27|' + selected.name);
      const base = H.ovrOf(selected.req);
      const wage = Math.round((squad.reduce((s, p) => s + p.wage, 0) + (selected.coach ? H.wageFor(Math.max(55, base - 2)) * 0.55 : 0)) / 100) * 100;
      const budget = Math.round(((wage * 19 + 550000) * (DIFF[setup.diff] || DIFF.normal).budget) / 100000) * 100000;
      detail = '<div class="rd-detail">' +
        '<div class="rd-detailhead">' + crest(selected.name, 64) + '<div><h2>' + esc(selected.name) + '</h2><p>' + regionName(selected.region) + ' · #' + selectedRank + ' of ' + teams.length + '</p></div></div>' +
        '<div class="rd-tagrow"><span class="rd-tag hot">' + (base >= 90 ? 'Elite' : base >= 84 ? 'Contender' : base >= 79 ? 'Mid-table' : 'Underdog') + '</span><span class="rd-tag">Squad ' + base + ' OVR</span><span class="rd-tag">' + (base >= 90 ? 'High' : base >= 84 ? 'Medium' : 'Patient') + ' Demand</span></div>' +
        '<h3 class="rd-h3">The roster</h3>' +
        '<div class="rd-mini">' + squad.slice(0, 4).map(p => '<div class="rd-mini-row"><span class="rd-mini-ovr">' + p.ovr + '</span><span class="rd-mini-name">' + esc(p.name) + '<small>' + p.age + 'y · ' + esc(p.archetype) + ' · POT ' + p.pot + '</small></span><small class="rd-mini-tag">' + statusOf(p).label + '</small></div>').join('') + '</div>' +
        '<div class="rd-kv"><span>Inherited cash</span><b>' + money(Math.round(budget * 0.45 / 100000) * 100000) + '</b></div>' +
        '<div class="rd-kv"><span>Season budget</span><b>' + money(budget) + '</b></div>' +
        '<div class="rd-kv"><span>Weekly wages</span><b>' + money(wage) + '</b></div>' +
        '<p class="rd-note" style="margin:8px 0 4px">The board pays the season budget into the account when you take over.</p>' +
        '<div class="rd-kv"><span>Training centre</span><b>Level 3 of 3</b></div>' +
        '<div class="rd-kv"><span>Departments</span><b>Analysis · Sports psychology</b></div>' +
        '<div class="rd-kv"><span>Performance centre</span><b>Not built</b></div>' +
        '<div class="rd-kv"><span>Sponsor in force</span><b>' + esc(H.pick(selected.name + 'sponsor', RD.SPONSORS)) + ' · ' + money(Math.round(wage * 0.058 / 1000) * 1000) + ' a week</b></div>' +
        '<div class="rd-kv"><span>The board asks</span><b>' + (base >= 90 ? 'Majors and Worlds' : base >= 84 ? 'A Major' : 'A regional run') + '</b></div>' +
        '<button class="rd-btn primary block" data-action="career" data-act="setup-next">Next</button>' +
      '</div>';
    }
    return '<div class="rd rd-setup"><div class="rd-setup-inner wide">' +
      '<button class="rd-back" data-action="career" data-act="setup-mode" data-mode="takeover">‹ All organizations</button>' +
      '<h1 class="rd-display small">Take over an organization</h1>' +
      '<p class="rd-lede">The organizations as they stand in RLCS 2027. Pick one to read its file.</p>' +
      '<div class="rd-regions">' + RD.REGIONS.map(r => '<button class="' + (r.id === region ? 'on' : '') + '" data-action="career" data-act="setup-region" data-id="' + r.id + '">' + r.id + '</button>').join('') + '</div>' +
      '<div class="rd-takeover"><div class="rd-teamlist">' + list + '</div>' + detail + '</div>' +
    '</div></div>';
  }

  function foundHtml() {
    const setup = RD.setup;
    const f = setup.found || {};
    return '<div class="rd rd-setup"><div class="rd-setup-inner">' +
      '<button class="rd-back" data-action="career" data-act="setup-back">‹ Back</button>' +
      '<h1 class="rd-display small">Found a club</h1>' +
      '<p class="rd-lede">Name it, draw its crest and sign three unknowns. The road runs from the amateur scene to Worlds.</p>' +
      '<div class="rd-form">' +
        '<label>Club name<input id="rdClub" maxlength="24" placeholder="Orbit Rising" value="' + esc(f.name || '') + '" /></label>' +
        '<label>Short tag<input id="rdTag" maxlength="3" placeholder="Orb" value="' + esc(f.tag || '') + '" /></label>' +
        '<label>Region<select id="rdRegion">' + RD.REGIONS.map(r => '<option value="' + r.id + '"' + (setup.region === r.id ? ' selected' : '') + '>' + r.name + '</option>').join('') + '</select></label>' +
        '<label>Colour<select id="rdColor"><option value="hsl(18 85% 55%)">Orange</option><option value="hsl(210 85% 58%)">Blue</option><option value="hsl(150 65% 48%)">Green</option><option value="hsl(280 65% 60%)">Purple</option><option value="hsl(0 0% 90%)">White</option></select></label>' +
      '</div>' +
      '<div class="rd-detail" style="margin-top:18px"><h3 class="rd-h3">The founding roster</h3><p class="rd-note">Three unknowns around 64 OVR with room to grow, no reserve, no coach, a small budget and owners who give you time.</p>' +
        '<div class="rd-kv"><span>Starting cash</span><b>Board-funded</b></div><div class="rd-kv"><span>Board</span><b>A regional top 8</b></div></div>' +
      '<button class="rd-btn primary" style="margin-top:18px" data-action="career" data-act="setup-next">Continue</button>' +
    '</div></div>';
  }

  function detailsHtml() {
    const setup = RD.setup;
    const team = setup.mode === 'found' ? null : H.teamOf(setup.team);
    const title = setup.mode === 'found' ? (setup.found && setup.found.name ? setup.found.name : 'Your club') : (team ? team.name : 'Club');
    return '<div class="rd rd-setup"><div class="rd-setup-inner">' +
      '<button class="rd-back" data-action="career" data-act="setup-back">‹ Back</button>' +
      '<div class="rd-kicker">Set up your career</div>' +
      '<h1 class="rd-display small">' + esc(title) + '</h1>' +
      '<p class="rd-lede">' + (team ? regionName(team.region) + ' · ' + (H.ovrOf(team.req) >= 90 ? 'Elite' : H.ovrOf(team.req) >= 84 ? 'Contender' : 'Mid-table') : 'A new club') + '</p>' +
      '<div class="rd-form">' +
        '<label>Your name<input id="rdManager" maxlength="22" placeholder="' + esc(pickName()) + '" value="' + esc(setup.manager || '') + '" /></label>' +
        '<label>Manager nationality<select id="rdNat">' + RD.NATIONS.map(n => '<option value="' + n.code + '"' + (setup.nat === n.code ? ' selected' : '') + '>' + n.name + '</option>').join('') + '</select></label>' +
      '</div>' +
      '<h2 class="rd-h2" style="margin-top:22px">Difficulty</h2>' +
      '<div class="rd-diffs">' + Object.values(DIFF).map(d => '<label class="rd-diff ' + (setup.diff === d.id ? 'on' : '') + '">' +
        '<input type="radio" name="rdDiff" value="' + d.id + '"' + (setup.diff === d.id ? ' checked' : '') + ' />' +
        '<b>' + d.name + (d.id === 'normal' ? ' <em>Recommended</em>' : '') + '</b><span>' + d.desc + '</span>' +
        '<small>' + (d.id === 'easy' ? 'Matches lean your way. Up to three bank loans.' : d.id === 'normal' ? 'Fair matches. Up to two bank loans.' : 'Tougher rivals. One bank loan, no training hints.') + '</small>' +
      '</label>').join('') + '</div>' +
      '<button class="rd-btn primary" style="margin-top:18px" data-action="career" data-act="setup-start">' + (setup.mode === 'found' ? 'Found the club' : 'Take over') + '</button>' +
    '</div></div>';
  }

  function pickName() {
    const first = ['Lena', 'Mateo', 'Nora', 'Kai', 'Iris', 'Hugo', 'Mila', 'Noah'];
    const last = ['Vogel', 'Costa', 'Bauer', 'Nakamura', 'Silva', 'Moreau'];
    return first[H.rnd('mgr' + Date.now(), 0, first.length - 1)] + ' ' + last[H.rnd('mgr2' + Date.now(), 0, last.length - 1)];
  }

  /* ------------------------------ HQ ------------------------------ */

  function hqHtml() {
    const C = RD.C;
    const rating = teamRating();
    const next = nextEvent(C.day);
    const unread = (C.inbox || []).filter(m => !m.read).length;
    const week = weekHtml();
    const tiles = [
      { view: 'squad', label: 'SQUAD', value: rating + '<small> OVR</small>', sub: 'Chemistry ' + Math.round(C.chemistry) + '% · ' + chemistryLabel(C.chemistry), accent: true },
      { view: 'training', label: 'Training', value: C.training.objective === 'evolve' ? 'Evolve' : C.training.objective === 'chemistry' ? 'Chemistry' : 'Recovery', sub: (28 - C.training.day + 1) + ' days left' },
      { view: 'calendar', label: 'Road to Worlds', value: C.points + '<small> pts</small>', sub: C.points >= 150 ? 'Worlds in reach' : 'No Worlds place yet' },
      { view: 'finances', label: 'Finances', value: money(C.cash), sub: netWeek() >= 0 ? '+' + money(netWeek()) + ' a week' : money(netWeek()) + ' a week' },
      { view: 'board', label: 'Board', value: Math.round(C.board.confidence) + '<small> / 100</small>', sub: confidenceWord(C.board.confidence) },
      { view: 'ops', label: 'Operations', value: money(staffCost() + upkeep()) + '<small> / wk</small>', sub: staffCost() === 0 && !upkeep() ? 'No staff hired yet' : C.facilities.performance ? 'Performance centre built' : 'Next: Performance centre' }
    ];
    const goal = boardProgress();
    const moneyGoal = C.board.goals[1];
    const squadGoal = C.board.goals[2];
    const tot = careerTotals();
    return '<div class="rd-page">' +
      tickerHtml() +
      '<div class="rd-week">' + week + '</div>' +
      '<div class="rd-playrow">' +
        (next ? '<button class="rd-btn ghost big" data-action="career" data-act="skip">Skip to ' + esc(next.name) + '</button>' : '') +
        '<button class="rd-btn ghost" data-action="career" data-act="day">+1 day</button>' +
      '</div>' +
      (next ? '<p class="rd-next">Next stop: <b>' + esc(next.name) + '</b> · ' + fmtDate(next.day) + ' · in ' + (next.day - C.day) + ' day' + (next.day - C.day === 1 ? '' : 's') + '</p>' : '<p class="rd-next">The season is over.</p>') +
      '<div class="rd-grid">' + tiles.map(tile).join('') + '</div>' +
      '<section class="rd-card rd-sofar"><div class="rd-card-h">Career so far <span><button class="rd-link" data-action="career" data-act="go" data-view="legacy">Trophy cabinet</button></span></div>' +
        '<div class="rd-sofarrow">' +
          [['Seasons', String(tot.seasons)], ['Trophies', String(tot.trophies)], ['Best finish', tot.best ? ord(tot.best) : '—'], ['Career win rate', tot.winRate == null ? '—' : tot.winRate + '%']]
            .map(([label, value]) => '<div><b>' + value + '</b><span>' + label + '</span></div>').join('') +
        '</div></section>' +
      '<div class="rd-cols">' +
        '<section class="rd-card"><h2 class="rd-card-h">Season goal <span>' + esc('RLCS ' + (2026 + C.season)) + '</span></h2>' +
          '<div class="rd-goal"><div><span class="rd-tag hot">Target</span><b>' + linkText(goal.label) + '</b><small>' + linkText(goal.text) + '</small></div><div class="rd-goalbar"><i style="width:' + goal.pct + '%"></i></div></div>' +
          '<div class="rd-goal"><div><span class="rd-tag">Stretch</span><b>Win Worlds</b><small>' + (C.best.worlds < 99 ? ord(C.best.worlds) + ' at Worlds' : 'Worlds still open') + '</small></div></div>' +
          '<div class="rd-goal mini"><span>Money</span><b>' + esc(moneyGoal.label.replace('Keep net transfer spending within ', 'Net spend limit ')) + '</b><em>' + ((C.transfer.in - C.transfer.out) <= moneyGoal.limit ? 'On track' : 'Over') + '</em></div>' +
          '<div class="rd-goal mini"><span>Squad</span><b>' + linkText(squadGoal.label) + '</b><em>' + (squadGoal.keep.every(n => C.players.some(p => p.name === n)) ? 'On track' : 'At risk') + '</em></div>' +
        '</section>' +
        '<section class="rd-card"><h2 class="rd-card-h">Inbox <span class="' + (unread ? 'hot' : '') + '">' + unread + ' unread · <button class="rd-link" data-action="career" data-act="full-feed">View all</button></span></h2>' +
          (C.inbox || []).slice(0, 4).map((m, i) => '<button class="rd-inboxrow ' + (m.read ? '' : 'unread') + '" data-action="career" data-act="inbox" data-i="' + i + '"><b>' + esc(m.title) + '</b><small>' + esc(m.from) + ' · ' + fmtDate(m.day) + '</small></button>').join('') +
        '</section>' +
        '<section class="rd-card"><h2 class="rd-card-h">Season stats <span>' + (C.seasonStats.series ? C.seasonStats.wins + '–' + (C.seasonStats.series - C.seasonStats.wins) : 'No series') + '</span></h2>' +
          (C.seasonStats.series
            ? '<div class="rd-statgrid"><div><b>' + C.seasonStats.series + '</b><span>series</span></div><div><b>' + C.seasonStats.games + '</b><span>games</span></div><div><b>' + C.seasonStats.goals + '</b><span>goals</span></div><div><b>' + C.seasonStats.assists + '</b><span>assists</span></div><div><b>' + C.seasonStats.saves + '</b><span>saves</span></div><div><b>' + C.seasonStats.mvps + '</b><span>MVPs</span></div></div>'
            : '<p class="rd-empty">No series played yet. The box scores of your first event fill this in.</p>') +
        '</section>' +
      '</div>' +
      '<section class="rd-card newsroom"><h2 class="rd-card-h">Newsroom <span>' + (C.news || []).length + '</span></h2>' +
        (C.news || []).slice(0, 4).map((n, i) => '<article class="rd-news ' + (i === 0 ? 'top' : '') + '"><span class="rd-tag">' + esc(n.tag) + '</span><b>' + linkText(n.title) + '</b><small>' + fmtDate(n.day) + ' · ' + linkText(n.body) + '</small></article>').join('') +
      '</section>' +
    '</div>';
  }

  function tile(t) {
    return '<button class="rd-tile ' + (t.accent ? 'accent' : '') + '" data-action="career" data-act="go" data-view="' + t.view + '">' +
      '<span>' + t.label + '</span><b>' + t.value + '</b><small>' + esc(t.sub) + '</small><i>›</i>' +
    '</button>';
  }

  function tickerHtml() {
    const C = RD.C;
    const items = (C.news || []).slice(0, 3);
    return '<div class="rd-ticker">' + (items.length ? items.map(n => '<span><b>' + esc(n.tag) + '</b> ' + esc(n.title) + '</span>').join('') : '<span>No news yet.</span>') + '</div>';
  }

  function weekHtml() {
    const C = RD.C;
    const monday = C.day - dow(C.day);
    let out = '';
    for (let i = 0; i < 7; i++) {
      const day = monday + i;
      const d = dateOf(day);
      const ev = (C.events || []).find(e => e.day === day);
      let label = 'Rest';
      if (day < 0) label = '—';
      else if (day >= RD.SEASON_DAYS) label = 'Off-season';
      else if (ev) label = ev.name;
      else if (dow(day) === 0) label = 'Payday';
      else if (dow(day) === 1 || dow(day) === 2) label = 'Scrim';
      else if (dow(day) === 3 || dow(day) === 4) label = 'Training';
      const cls = ['rd-day'];
      if (day === C.day) cls.push('today');
      if (day < C.day) cls.push('past');
      if (ev) cls.push('event');
      const diff = day - C.day;
      out += '<button class="' + cls.join(' ') + '"' + (diff > 0 && day < RD.SEASON_DAYS ? ' data-action="career" data-act="jump" data-n="' + diff + '"' : '') + '>' +
        '<span>' + d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'Utc' }) + '</span>' +
        '<b>' + d.getUTCDate() + '</b>' +
        '<small>' + esc(label) + '</small>' +
      '</button>';
    }
    return out;
  }

  function netWeek() { return weeklyIncome() - wageBill() - staffCost() - upkeep() - (RD.C.loans || []).reduce((s, l) => s + (l.weekly || 0), 0); }
  function confidenceWord(v) { return v >= 85 ? 'Delighted' : v >= 65 ? 'Steady' : v >= 40 ? 'Nervous' : v >= 25 ? 'Pressure' : 'Crisis'; }

  /* ------------------------------ squad ------------------------------ */

  function squadHtml() {
    const C = RD.C;
    const starters = C.players.filter(p => p.starter);
    const bench = C.players.filter(p => !p.starter);
    const cards = list => list.map(p => playerCard(p)).join('');
    return '<div class="rd-page">' +
      '<div class="rd-pagehead"><div><h1 class="rd-h1">SQUAD</h1><p class="rd-sub">' + C.players.length + ' / ' + RD.MAX_SQUAD + ' · ' + money(wageBill()) + ' / week</p></div><div class="rd-rating"><b>' + teamRating() + '</b><span>Team rating</span></div></div>' +
      '<section class="rd-card"><div class="rd-card-h">Starters <span>' + starters.length + ' of 3</span></div><div class="rd-players">' + cards(starters) + '</div></section>' +
      '<section class="rd-card"><div class="rd-card-h">Bench <span><button class="rd-link" data-action="career" data-act="go" data-view="market">Market</button></span></div>' +
        (bench.length ? '<div class="rd-players">' + cards(bench) + '</div>' : '<p class="rd-empty">No substitute. If a starter is missing, the team misses the event. A reserve only signs in a transfer window.</p>') +
      '</section>' +
      '<section class="rd-card"><div class="rd-card-h">Coach <span><button class="rd-link" data-action="career" data-act="go" data-view="market">Coaches</button></span></div>' +
        (C.coach
          ? '<div class="rd-coach"><div class="rd-coachovr">' + C.coach.ovr + '<small>OVR</small></div><div><b>' + esc(C.coach.name) + '</b><small>' + money(C.coach.wage) + ' / week · +' + Math.round(C.coach.bonus * 100) + '% training growth · +' + (C.coach.rating * 0.35).toFixed(1) + ' team rating</small></div><button class="rd-btn ghost" data-action="career" data-act="renew" data-id="' + esc(C.coach.id) + '">Renew</button></div>'
          : '<p class="rd-empty">No head coach. A coach plans each training cycle, lifts growth and adds team rating.</p>') +
      '</section>' +
      '<section class="rd-card"><div class="rd-card-h">Contracts <span>Earliest expiry: season ' + Math.min.apply(null, C.players.map(p => p.until).concat(C.coach ? [C.coach.until] : [])) + '</span></div><div class="rd-table">' +
        C.players.concat(C.coach ? [C.coach] : []).map(p => '<div class="rd-crow"><div class="rd-cname"><b>' + (p === C.coach ? esc(p.name) : '<button class="rd-namelink" data-action="career" data-act="profile" data-id="' + esc(p.id) + '">' + esc(p.name) + '</button>') + '</b><small>' + (p === C.coach ? 'Head coach' : (p.starter ? 'Starter' : 'Bench') + ' · ' + (p.age || '—') + 'y') + '</small></div><div class="rd-ccon"><span>Ends season ' + p.until + '</span><b>' + money(p.wage) + ' / week</b></div><div class="rd-cacts"><button data-action="career" data-act="renew" data-id="' + esc(p.id) + '">Renew</button>' + (p !== C.coach ? '<button data-action="career" data-act="sell" data-id="' + esc(p.id) + '">Sell</button><button class="danger" data-action="career" data-act="release" data-id="' + esc(p.id) + '">Release</button>' : '') + '</div></div>').join('') +
      '</div></section>' +
      seasonStatsHtml() +
    '</div>';
  }


  /* ------------------------------ player profile ------------------------------ */

  // Any player name can open a profile. Squad and market players use their id; anyone else (opponents, other pros)
  // is rebuilt from their team with the same seed the match used, so the numbers match what was played.
  function refId(name, team, seed) { return 'ref::' + (seed || 'live|' + team) + '::' + team + '::' + name; }
  function pidFor(name, team, seed) {
    const C = RD.C;
    if (!C || !name) return null;
    if (!team || team === C.org) {
      const own = (C.players || []).find(p => p.name === name);
      if (own) return own.id;
      if (!team && C.market) for (const k of ['free', 'signed']) { const m = (C.market[k] || []).find(p => p.name === name); if (m) return m.id; }
      return team ? null : null;
    }
    return refId(name, team, seed);
  }
  function who(name, team, seed) {
    const id = pidFor(name, team, seed);
    return id ? '<button class="rd-namelink" data-action="career" data-act="profile" data-id="' + esc(id) + '">' + esc(name) + '</button>' : esc(name);
  }
  // Escapes text and turns the names of current squad players inside it into profile links.
  function linkText(str) {
    const C = RD.C, text = String(str == null ? '' : str);
    let out = esc(text);
    const parts = [];
    (C && C.players ? C.players.slice() : []).sort((a, b) => b.name.length - a.name.length).forEach(p => {
      const e = esc(p.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!e) return;
      out = out.replace(new RegExp('(?<![\\w])' + e + '(?![\\w])', 'g'), () => { parts.push(p); return '\u0001' + (parts.length - 1) + '\u0001'; });
    });
    return out.replace(/\u0001(\d+)\u0001/g, (_, i) => '<button class="rd-namelink" data-action="career" data-act="profile" data-id="' + esc(parts[+i].id) + '">' + esc(parts[+i].name) + '</button>');
  }

  const refCache = new Map();
  function findPlayer(id) {
    const C = RD.C;
    if (String(id).indexOf('ref::') === 0) {
      if (refCache.has(id)) return refCache.get(id);
      const bits = String(id).split('::');
      const t = teamOf(bits[2]);
      const p = t ? squadOf(t, bits[1]).find(x => x.name === bits.slice(3).join('::')) : null;
      if (p) { p.external = true; p.team = bits[2]; p.seed = bits[1]; }
      if (refCache.size > 200) refCache.clear();
      refCache.set(id, p || null);
      return p || null;
    }
    const lists = [C.players || []];
    if (C.market) ['free', 'signed'].forEach(k => lists.push(C.market[k] || []));
    for (const l of lists) { const p = l.find(x => String(x.id) === String(id)); if (p) return p; }
    return null;
  }

  let POOL = null;
  function proPool() {
    if (POOL) return POOL;
    POOL = [];
    (window.TEAMS || []).filter(t => t.real).forEach(t => {
      const seed = 'pro|' + t.name;
      squadOf(t, seed).forEach(p => POOL.push({ p, team: t.name, region: t.region, seed }));
    });
    return POOL;
  }
  let PRO_MMR = null;
  function proMmr() {
    if (PRO_MMR) return PRO_MMR;
    PRO_MMR = {};
    try {
      const v = (window.PRO_PLAYERS_META && window.PRO_PLAYERS_META.version) || '2';
      fetch('/assets/pro-mmr.json?v=' + encodeURIComponent(v)).then(r => r.ok ? r.json() : {}).then(j => { PRO_MMR = j || {}; if (RD.view === 'profile' && RD.draw) RD.draw(); }).catch(() => {});
    } catch (e) { /* offline */ }
    return PRO_MMR;
  }
  function countryName(code) {
    try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(String(code).toUpperCase()); } catch (e) { return String(code).toUpperCase(); }
  }

  function radarSvg(p, avg) {
    const A = RD.ATTRS, n = A.length, cx = 130, cy = 130, R = 92;
    const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * (v - 30) / 70; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
    const ring = v => A.map((_, i) => pt(i, v).map(x => x.toFixed(1)).join(',')).join(' ');
    const shape = vals => A.map((_, i) => pt(i, vals[i]).map(x => x.toFixed(1)).join(',')).join(' ');
    const labels = A.map((a, i) => { const [x, y] = pt(i, 108); return '<text x="' + x.toFixed(1) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="middle">' + a.slice(0, 3).toUpperCase() + '</text>'; }).join('');
    return '<svg class="rd-radar" viewBox="0 0 260 260" role="img" aria-label="Attribute chart">' +
      [50, 70, 90].map(v => '<polygon class="ring" points="' + ring(v) + '"/>').join('') +
      A.map((_, i) => { const [x, y] = pt(i, 100); return '<line class="spoke" x1="' + cx + '" y1="' + cy + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>'; }).join('') +
      (avg ? '<polygon class="avg" points="' + shape(avg) + '"/>' : '') +
      '<polygon class="me" points="' + shape(A.map(a => p.attrs[a])) + '"/>' +
      A.map((a, i) => { const [x, y] = pt(i, p.attrs[a]); return '<circle class="dot" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.2"/>'; }).join('') +
      labels + '</svg>';
  }

  function traitsOf(p) {
    const A = RD.ATTRS, v = a => Math.round(p.attrs[a]);
    const sorted = A.slice().sort((a, b) => v(b) - v(a));
    const top = sorted[0], low = sorted[sorted.length - 1];
    const t = [];
    if (v('Clutch') >= p.ovr + 5) t.push(['Clutch performer', 'Rises in deciders and overtime']);
    if (v('Clutch') <= p.ovr - 6) t.push(['Shaky under pressure', 'Drops off in elimination games']);
    if (v('Mechanics') >= p.ovr + 6) t.push(['Mechanical talent', 'Wins the 50/50s and the air']);
    if (v('Consistency') >= p.ovr + 6) t.push(['Rock steady', 'Rarely has a bad series']);
    if (v('Consistency') <= p.ovr - 6) t.push(['Streaky', 'Brilliant one night, quiet the next']);
    if (v('Experience') >= p.ovr + 6) t.push(['Veteran mind', 'Reads the game early']);
    if (v('Offense') >= p.ovr + 6) t.push(['Goal threat', 'Finishes what he starts']);
    if (v('Defense') >= p.ovr + 6) t.push(['Last line', 'Saves what others cannot']);
    if (p.age <= 20 && p.pot - p.ovr >= 8) t.push(['Rising star', 'Could be one of the best in the region']);
    if (p.age >= 29) t.push(['Veteran', 'Decline can set in any season']);
    return { top, low, traits: t.slice(0, 4), sorted };
  }

  function meter(label, value, cls, note) {
    return '<div class="rd-meter"><div class="rd-meter-h"><span>' + label + '</span><b>' + note + '</b></div><div class="rd-bar ' + (cls || '') + '"><i style="width:' + Math.max(2, Math.min(100, value)) + '%"></i></div></div>';
  }

  const GRADES = [[90, 'S', 'gold'], [84, 'A', 'pos'], [78, 'B', ''], [72, 'C', ''], [66, 'D', 'neg'], [0, 'E', 'neg']];
  const gradeOf = v => GRADES.find(g => v >= g[0]);
  const ATTR_STRONG = { Offense: 'Creates and finishes chances', Defense: 'Reads shots and clears danger', Mechanics: 'Wins aerials and 50/50s', Consistency: 'Rarely has a bad series', Experience: 'Calm in rotations and big moments', Clutch: 'Delivers in deciders' };
  const ATTR_WEAK = { Offense: 'Struggles to threaten the goal', Defense: 'Leaks goals under pressure', Mechanics: 'Loses mechanical duels', Consistency: 'Form swings from series to series', Experience: 'Still learning rotations', Clutch: 'Tightens up in elimination games' };
  const ROLE_FIT = { Striker: 'Best in the front role, first to the ball', Anchor: 'Best as last man back', Mechanical: 'Best as the high-risk playmaker', 'Ice Cold': 'Best as the steady link in the middle', 'Veteran Mind': 'Best as the team’s shot-caller', 'Clutch Player': 'Best saved for the big series', 'All-Around': 'Fits any role in the rotation', 'All-Round': 'Fits any role in the rotation', 'Last Man': 'Best as the last man back, reads the play early', 'Open Net Threat': 'Best as the finisher on open nets', 'Demo Specialist': 'Best at creating space with demos', Playmaker: 'Best as the link between attack and defence' };

  const sum = (rows, k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
  const per = (n, g, d) => g ? (n / g).toFixed(d == null ? 2 : d) : '—';
  const pct = (n, d) => d ? Math.round(n / d * 100) + '%' : '—';
  const gamePoints = r => (r.goals || 0) * 100 + (r.assists || 0) * 50 + (r.saves || 0) * 50 + (r.shots || 0) * 20;

  function kv(label, value) { return '<div class="rd-dbrow"><span>' + label + '</span><b>' + value + '</b></div>'; }
  function dtable(head, rows, cls) {
    const left = head.map((h, i) => i === 0 || ['Club', 'Team', 'Archetype'].indexOf(h) >= 0);
    return '<div class="rd-dwrap"><table class="rd-dtable ' + (cls || '') + '"><thead><tr>' + head.map((h, i) => '<th' + (left[i] ? '' : ' class="n"') + '>' + h + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr class="' + (r.cls || '') + '">' + r.cells.map((c, i) => '<td' + (left[i] ? '' : ' class="n"') + '>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }
  function card(title, note, body, cls) { return '<section class="rd-card ' + (cls || '') + '"><div class="rd-card-h">' + title + (note ? ' <span>' + note + '</span>' : '') + '</div>' + body + '</section>'; }

  function ovrChart(points, projected) {
    const all = points.concat(projected);
    if (all.length < 2) return '<p class="rd-note">The chart fills in after a full season with this player.</p>';
    const W = 360, Hh = 130, padX = 26, padY = 18;
    const lo = Math.min.apply(null, all.map(x => x.ovr)) - 3, hi = Math.max.apply(null, all.map(x => x.ovr)) + 3;
    const xs = i => padX + i * (W - padX * 2) / Math.max(1, all.length - 1);
    const ys = v => padY + (hi - v) * (Hh - padY * 2) / Math.max(1, hi - lo);
    const line = arr => arr.map((x, i) => (i ? 'L' : 'M') + xs(all.indexOf(x)).toFixed(1) + ' ' + ys(x.ovr).toFixed(1)).join(' ');
    const bridge = points.length && projected.length ? [points[points.length - 1]].concat(projected) : [];
    return '<svg class="rd-chart" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Overall rating by season">' +
      [0, 1, 2].map(i => '<line class="grid" x1="' + padX + '" x2="' + (W - padX) + '" y1="' + (padY + i * (Hh - padY * 2) / 2).toFixed(1) + '" y2="' + (padY + i * (Hh - padY * 2) / 2).toFixed(1) + '"/>').join('') +
      (bridge.length ? '<path class="proj" d="' + line(bridge) + '"/>' : '') +
      (points.length > 1 ? '<path class="real" d="' + line(points) + '"/>' : '') +
      all.map((x, i) => '<circle class="' + (projected.includes(x) ? 'pdot' : 'rdot') + '" cx="' + xs(i).toFixed(1) + '" cy="' + ys(x.ovr).toFixed(1) + '" r="3.6"/><text x="' + xs(i).toFixed(1) + '" y="' + (ys(x.ovr) - 8).toFixed(1) + '" text-anchor="middle">' + x.ovr + '</text>' +
        '<text class="ax" x="' + xs(i).toFixed(1) + '" y="' + (Hh - 3) + '" text-anchor="middle">S' + x.season + '</text>').join('') +
      '</svg>';
  }

  const PROFILE_TABS = [['overview', 'Overview'], ['stats', 'Stats'], ['history', 'History'], ['contract', 'Contract'], ['scouting', 'Scouting']];
  const BACK_LABEL = { market: 'Market', squad: 'Squad', hq: 'HQ', live: 'Live match', matchday: 'Matchday', review: 'Season review', training: 'Training', finances: 'Finances', board: 'Board', inbox: 'Inbox', more: 'More', calendar: 'Calendar' };

  function profileHtml() {
    const C = RD.C;
    const p = findPlayer(RD.profileId);
    const back = '<button class="rd-link rd-back" data-action="career" data-act="profile-back">‹ ' + (RD.profileDepth ? 'Previous profile' : (BACK_LABEL[RD.profileBack] || 'Back')) + '</button>';
    if (!p) return '<div class="rd-page">' + back + '<p class="rd-empty">This player is no longer available.</p></div>';
    proMmr();
    const A = RD.ATTRS;
    const mine = C.players.some(x => x.id === p.id);
    const ext = !!p.external;
    const teamName = mine ? C.org : ext ? p.team : (p.origin && p.origin !== 'Free agent' ? p.origin : '');
    const st = statusOf(p), d = daysToNext(p);
    const T = traitsOf(p);
    const s = p.stats || {};
    const tab = PROFILE_TABS.some(t => t[0] === RD.profileTab) ? RD.profileTab : 'overview';
    const pool = proPool();
    const poolSelf = pool.find(x => x.p.name === p.name);
    const isPro = !!p.real || !!poolSelf || (window.PRO_NATS && Object.prototype.hasOwnProperty.call(window.PRO_NATS, p.name));
    const teamObj = teamName ? teamOf(teamName) : null;
    const region = mine ? C.region : (teamObj && teamObj.region) || (poolSelf && poolSelf.region) || '';
    const squadMates = mine ? C.players.filter(x => x.id !== p.id) : [];
    const avg = squadMates.length ? A.map(a => squadMates.reduce((t, x) => t + x.attrs[a], 0) / squadMates.length) : null;
    const form = s.games ? clamp(Math.round((s.rating - 5) * 25), 5, 100) : 50, morale = clamp(Math.round(p.morale == null ? 70 : p.morale), 0, 100);
    const formLabel = !s.games ? 'No games yet' : form >= 70 ? 'On fire' : form >= 55 ? 'Good' : form >= 40 ? 'Steady' : 'Cold';
    const moraleLabel = morale >= 80 ? 'Happy' : morale >= 60 ? 'Content' : morale >= 40 ? 'Uneasy' : 'Unhappy';
    const role = mine ? (p.starter ? 'Starter' : 'Reserve') : ext ? 'Signed to ' + esc(teamName) : (p.origin === 'Free agent' ? 'Free agent' : 'Signed to ' + esc(p.origin));
    const growth = p.ovr >= p.pot ? 'At potential' : d > 900 ? 'Declining' : 'Next OVR in about ' + d + (d === 1 ? ' day' : ' days');
    const acts = mine
      ? '<button class="rd-btn" data-action="career" data-act="squad-start" data-id="' + esc(p.id) + '">' + (p.starter ? 'Move to bench' : 'Make starter') + '</button><button class="rd-btn" data-action="career" data-act="renew" data-id="' + esc(p.id) + '">Renew contract</button><button class="rd-btn" data-action="career" data-act="sell" data-id="' + esc(p.id) + '">Sell</button><button class="rd-btn danger" data-action="career" data-act="release" data-id="' + esc(p.id) + '">Release</button>'
      : ext ? '<p class="rd-note">Playing for ' + esc(teamName) + '. Their contract is not for sale in this window.</p>'
      : '<button class="rd-btn primary" data-action="career" data-act="offer" data-id="' + esc(p.id) + '">' + (p.origin === 'Free agent' ? 'Sign for ' + money(p.wage) + ' / week' : 'Bid ' + money(p.fee || H.valueOf(p.ovr))) + '</button>';

    /* ---------- shared numbers ---------- */
    const seasons = (p.career || []).concat([{ season: C.season, club: C.org, current: true, ovr: p.ovr, pot: p.pot, age: p.age, wage: p.wage, ...s }]);
    const played = seasons.filter(r => r.games || r.current);
    const tot = { series: sum(seasons, 'series'), games: sum(seasons, 'games'), goals: sum(seasons, 'goals'), assists: sum(seasons, 'assists'), saves: sum(seasons, 'saves'), shots: sum(seasons, 'shots'), mvp: sum(seasons, 'mvp'), wins: sum(seasons, 'wins'), gameWins: sum(seasons, 'gameWins') };
    tot.rating = tot.games ? seasons.reduce((t, r) => t + (r.rating || 0) * (r.games || 0), 0) / tot.games : 0;
    const rankIn = (metric, list) => {
      if (!mine) return '';
      const rows = list.filter(x => x.stats && x.stats.games).sort((a, b) => metric(b) - metric(a));
      const i = rows.findIndex(x => x.id === p.id);
      return i >= 0 ? '#' + (i + 1) + ' of ' + rows.length : '';
    };
    const myPG = fn => { const g = s.games || 0; return g ? fn(s) / g : 0; };

    /* ---------- hero ---------- */
    const hero = '<section class="rd-phero">' +
      '<div class="rd-phero-ovr"><b>' + p.ovr + '</b><span>OVR</span></div>' +
      '<div class="rd-phero-main">' +
        '<h1 class="rd-h1">' + esc(p.name) + '</h1>' +
        '<p class="rd-sub">' + (p.nat ? flag(p.nat) + ' ' : '') + (teamName ? '<span class="rd-pteam">' + crest(teamName, 22) + esc(teamName) + '</span> · ' : '') + p.age + ' years · ' + esc(p.archetype) + ' · ' + role + '</p>' +
        '<div class="rd-ptags"><span class="rd-tag ' + (st.id === 'down' ? 'red' : st.id === 'peak' ? 'gold' : '') + '">' + st.label + '</span>' + (isPro ? '<span class="rd-tag hot">Pro</span>' : '') + (Array.isArray(p.tags) ? p.tags.filter(t => t && String(t).toLowerCase() !== String(p.archetype).toLowerCase()).slice(0, 4).map(t => '<span class="rd-tag">' + esc(t) + '</span>').join('') : '') + T.traits.map(t => '<span class="rd-tag" title="' + esc(t[1]) + '">' + t[0] + '</span>').join('') + '</div>' +
      '</div>' +
      '<div class="rd-phero-pot"><span>Potential</span><b>' + p.pot + '</b><small>' + growth + '</small></div>' +
    '</section>';
    const tabs = '<div class="rd-ptabs" role="tablist">' + PROFILE_TABS.map(t => '<button role="tab" class="' + (t[0] === tab ? 'on' : '') + '" aria-selected="' + (t[0] === tab) + '" data-action="career" data-act="ptab" data-tab="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';

    /* ---------- overview ---------- */
    const mm = PRO_MMR && PRO_MMR[p.name];
    const mmrRank = mm ? Object.values(PRO_MMR).filter(x => x.mmr > mm.mmr).length + 1 : 0;
    const joined = mine ? (p.joined ? 'Season ' + p.joined.season + ' · from ' + esc(p.joined.from) + (p.joined.fee ? ' · ' + money(p.joined.fee) : '') : 'Original squad') : '';
    const file = card('Player file', '', '<div class="rd-db">' +
      kv('Handle', esc(p.name)) +
      kv('Nationality', p.nat ? flag(p.nat) + ' ' + esc(countryName(p.nat)) : 'Not announced') +
      kv('Age', p.age + ' years') +
      kv('Team', teamName ? crest(teamName, 20) + ' ' + esc(teamName) : 'Free agent') +
      (region ? kv('Region', esc(regionName(region))) : '') +
      kv('Role', role) +
      kv('Archetype', esc(p.archetype) + ' · ' + esc(ROLE_FIT[p.archetype] || '')) +
      (p.real && p.history && p.history.length ? kv('RLCS career', esc(seasonLabel(p.history[p.history.length - 1].season)) + '–' + esc(seasonLabel(p.history[0].season)) + ' · ' + p.history.length + (p.history.length === 1 ? ' season' : ' seasons')) : '') +
      kv('Development', st.label.charAt(0) + st.label.slice(1).toLowerCase()) +
      kv('Player type', isPro ? 'Real pro' : 'Generated player') +
      (mine ? kv('Joined', joined) : '') +
      (mine ? kv('Squad number', '#' + (C.players.indexOf(p) + 1)) : '') +
    '</div>');
    const ranked = mm
      ? card('Ranked profile', 'Live', '<div class="rd-db">' +
          kv('Rank', esc(mm.rank)) +
          kv('2v2 MMR', Number(mm.mmr).toLocaleString('en-US')) +
          ((mm.ones != null || mm.threes != null) ? kv('1v1 / 3v3', [mm.ones, mm.threes].map(v => v == null ? '—' : Number(v).toLocaleString('en-US')).join(' / ')) : '') +
          kv('Platform', esc(String(mm.platform || '').charAt(0).toUpperCase() + String(mm.platform || '').slice(1))) + kv('Account', esc(mm.handle)) +
          kv('Among pros', '#' + mmrRank + ' of ' + Object.keys(PRO_MMR).length + ' by 2v2') +
          (mm.updated ? kv('Checked', esc(mm.updated)) : '') +
        '</div><p class="rd-note">Live ranked MMR from the Rocket League servers. OVR weighs 2v2 most, then 1v1 and 3v3, and blends it with career stats.</p>')
      : (isPro ? card('Ranked profile', 'Unknown', '<div class="rd-db">' +
          kv('Rank', 'Unknown') +
          kv('2v2 MMR', 'Unknown') +
          kv('1v1 / 3v3', 'Unknown / Unknown') +
          kv('Rated from', p.ratingBasis === 'career' ? 'Career results' : 'Career results and role') +
        '</div><p class="rd-note">No public ranked account is linked to this player, so the MMR is unknown. The OVR comes from RLCS career results and role, not from ranked MMR.</p>') : '');
    const rate = (v, label) => v >= 90 ? 'Elite' : v >= 84 ? 'Excellent' : v >= 78 ? 'Strong' : v >= 72 ? 'Solid' : v >= 66 ? 'Weak' : 'Poor';
    const attrs = card('Attributes', avg ? 'Grey outline: squad average' : '',
      '<div class="rd-pattr">' + radarSvg(p, avg) + '<div class="rd-pattr-list">' +
        T.sorted.map(a => { const g = gradeOf(Math.round(p.attrs[a])); const r = mine ? (() => { const all = C.players.map(x => x.attrs[a]).sort((x, y) => y - x); return '#' + (all.indexOf(p.attrs[a]) + 1); })() : ''; return '<div class="rd-pa"><span>' + a + '</span><div class="rd-bar"><i style="width:' + Math.round((p.attrs[a] - 30) / 0.7) + '%"></i></div><b>' + Math.round(p.attrs[a]) + '</b><em class="g ' + g[2] + '" title="' + rate(p.attrs[a]) + '">' + g[1] + '</em><em>' + r + '</em></div>'; }).join('') +
      '</div></div><p class="rd-note">Best at ' + T.top.toLowerCase() + ', weakest at ' + T.low.toLowerCase() + '. Grades: S 90+, A 84+, B 78+, C 72+.</p>');
    const condition = mine
      ? card('Condition', '', '<div class="rd-pcond">' +
          meter('Form', form, !s.games || form >= 55 ? '' : 'low', formLabel) + meter('Morale', morale, morale >= 60 ? '' : 'low', moraleLabel) +
          meter('Growth to next OVR', Math.round((p.prog || 0) * 100), '', growth) +
          meter('Reach potential', Math.round(100 * (p.ovr - 40) / Math.max(1, p.pot - 40)), '', p.ovr + ' of ' + p.pot) +
        '</div>')
      : card('Development', '', '<div class="rd-pcond">' + meter('Reach potential', Math.round(100 * (p.ovr - 40) / Math.max(1, p.pot - 40)), '', p.ovr + ' of ' + p.pot) + '</div><p class="rd-note">Form and morale are tracked for your own squad.</p>');
    const strong = T.sorted.slice(0, 2), weak = T.sorted.slice(-2).reverse();
    const report = card('Scouting report', '',
      '<div class="rd-report"><div><h4>Strengths</h4>' + strong.map(a => '<p><b>' + a + ' ' + Math.round(p.attrs[a]) + '</b>' + ATTR_STRONG[a] + '</p>').join('') + '</div>' +
      '<div><h4>Weaknesses</h4>' + weak.map(a => '<p><b>' + a + ' ' + Math.round(p.attrs[a]) + '</b>' + ATTR_WEAK[a] + '</p>').join('') + '</div></div>' +
      '<p class="rd-note">' + esc(ROLE_FIT[p.archetype] || '') + '.' + (T.traits.length ? ' ' + T.traits.map(t => esc(t[0]) + ': ' + esc(t[1].toLowerCase())).join('. ') + '.' : '') + '</p>');

    /* ---------- stats ---------- */
    const cur = s;
    const seasonTable = dtable(['Series', 'Games', 'Goals', 'Assists', 'Saves', 'Shots', 'MVP', 'Rating'], [{ cells: [cur.series || 0, cur.games || 0, cur.goals || 0, cur.assists || 0, cur.saves || 0, cur.shots || 0, cur.mvp || 0, cur.rating ? cur.rating.toFixed(2) : '—'] }]);
    const rates = [
      ['Goals', per(cur.goals, cur.games), tot.games ? per(tot.goals, tot.games) : '—', rankIn(x => x.stats.goals / x.stats.games, C.players)],
      ['Assists', per(cur.assists, cur.games), per(tot.assists, tot.games), rankIn(x => x.stats.assists / x.stats.games, C.players)],
      ['Saves', per(cur.saves, cur.games), per(tot.saves, tot.games), rankIn(x => x.stats.saves / x.stats.games, C.players)],
      ['Shots', per(cur.shots || 0, cur.games), per(tot.shots, tot.games), rankIn(x => (x.stats.shots || 0) / x.stats.games, C.players)],
      ['Shooting accuracy', pct(cur.goals || 0, cur.shots || 0), pct(tot.goals, tot.shots), ''],
      ['Score', cur.games ? Math.round(gamePoints(cur) / cur.games) : '—', tot.games ? Math.round(gamePoints(tot) / tot.games) : '—', rankIn(x => gamePoints(x.stats) / x.stats.games, C.players)],
      ['Series win rate', pct(cur.wins || 0, cur.series || 0), pct(tot.wins, tot.series), ''],
      ['Game win rate', pct(cur.gameWins || 0, cur.games || 0), pct(tot.gameWins, tot.games), ''],
      ['MVP rate (per series)', pct(cur.mvp || 0, cur.series || 0), pct(tot.mvp, tot.series), '']
    ];
    const rateTable = dtable(['Per game', 'This season', 'Career', 'Squad rank'], rates.map(r => ({ cells: r })));
    const recentRows = (p.recent || []).map(r => ({ cls: r.won ? 'w' : 'l', cells: [esc(r.opp || '—') + '<small>' + esc(r.event || '') + (r.season ? ' · S' + r.season : '') + '</small>', '<em class="res ' + (r.won ? 'pos' : 'neg') + '">' + (r.won ? 'W' : 'L') + ' ' + r.score[0] + '–' + r.score[1] + '</em>', r.goals, r.assists, r.saves, r.shots, (r.rating || 0).toFixed(1) + (r.mvp ? ' <span class="mvp">MVP</span>' : '')] }));
    const recent = recentRows.length ? dtable(['Opponent', 'Result', 'G', 'A', 'Sv', 'Sh', 'Rating'], recentRows, 'recent') : '<p class="rd-empty">No series played yet.</p>';
    const vs = mine && C.players.length > 1
      ? dtable(['Player', 'OVR', 'Games', 'G / gm', 'A / gm', 'Sv / gm', 'Rating'], C.players.map(x => ({ cls: x.id === p.id ? 'me' : '', cells: [who(x.name), x.ovr, x.stats.games || 0, per(x.stats.goals, x.stats.games), per(x.stats.assists, x.stats.games), per(x.stats.saves, x.stats.games), x.stats.rating ? x.stats.rating.toFixed(2) : '—'] })))
      : '';
    const statsTab = '<div class="rd-pgrid">' + (p.real ? proStatsCard(p) : '') +
      (mine ? card('This season', 'Season ' + C.season, seasonTable + (cur.games ? '' : '<p class="rd-note">No games played this season yet.</p>')) +
          card('Rates', 'Season and career', rateTable) +
          card('Recent series', 'Last ' + Math.min(12, (p.recent || []).length || 0), recent, 'wide') +
          (vs ? card('Compared with the squad', '', vs, 'wide') : '')
        : (p.real ? '' : card('Stats', '', '<p class="rd-empty">Stats are tracked for players at your club. Sign or scout this player to start a record.</p>'))) + '</div>';

    /* ---------- history ---------- */
    const careerRows = seasons.map(r => ({ cls: r.current ? 'me' : '', cells: ['S' + r.season + (r.current ? ' <small>now</small>' : ''), esc(r.club || C.org), r.age || '—', r.ovr, r.series || 0, r.games || 0, r.goals || 0, r.assists || 0, r.saves || 0, r.mvp || 0, r.rating ? Number(r.rating).toFixed(2) : '—'] }));
    careerRows.push({ cls: 'tot', cells: ['Career', '', '', '', tot.series, tot.games, tot.goals, tot.assists, tot.saves, tot.mvp, tot.rating ? tot.rating.toFixed(2) : '—'] });
    const careerTable = dtable(['Season', 'Club', 'Age', 'OVR', 'Series', 'Games', 'G', 'A', 'Sv', 'MVP', 'Rating'], careerRows);
    const hist = (p.career || []).map(r => ({ season: r.season, ovr: r.ovr })).concat([{ season: C.season, ovr: p.ovr }]);
    const proj = [1, 2, 3].reduce((acc, i) => { const prev = acc.length ? acc[acc.length - 1] : { ovr: p.ovr, age: p.age, season: C.season }; const age = prev.age + 1; const gr = age <= 20 ? 2 : age <= 23 ? 1 : age <= 26 ? 0 : -1; acc.push({ season: C.season + i, age, ovr: clamp(prev.ovr + gr, 40, 99) }); return acc; }, []);
    const miles = [['Goals', tot.goals, [25, 50, 100, 250, 500]], ['Assists', tot.assists, [25, 50, 100, 250]], ['Saves', tot.saves, [50, 100, 250, 500]], ['Series played', tot.series, [10, 25, 50, 100]], ['MVP awards', tot.mvp, [3, 10, 25, 50]]];
    const milestones = '<div class="rd-miles">' + miles.map(m => { const next = m[2].find(x => x > m[1]); const done = m[2].filter(x => x <= m[1]).pop(); return '<div><span>' + m[0] + '</span><b>' + m[1] + '</b><div class="rd-bar"><i style="width:' + (next ? Math.round(m[1] / next * 100) : 100) + '%"></i></div><small>' + (next ? next - m[1] + ' to ' + next : 'All milestones reached') + (done ? ' · reached ' + done : '') + '</small></div>'; }).join('') + '</div>';
    const logRows = (p.log || []).length
      ? '<div class="rd-timeline">' + p.log.map(l => '<div><span>S' + l.season + ' · ' + fmtDate(l.day) + '</span><p>' + esc(l.text) + '</p></div>').join('') + '</div>'
      : '<p class="rd-empty">Nothing logged yet. Signings, renewals and rating changes appear here.</p>';
    const historyTab = '<div class="rd-pgrid">' + (p.real ? proHistoryCard(p) : '') +
      (mine ? card('Career totals', played.length + (played.length === 1 ? ' season' : ' seasons'), careerTable, 'wide') +
          card('Overall by season', 'Dashed: ageing only, before training', ovrChart(hist, proj)) +
          card('Milestones', '', milestones) +
          card('Career log', '', logRows, 'wide')
        : (p.real ? '' : card('History', '', '<p class="rd-empty">Career records are kept for players at your club.</p>' + (p.origin && p.origin !== 'Free agent' ? '<div class="rd-db">' + kv('Current team', esc(p.origin)) + '</div>' : '')))) + '</div>';

    /* ---------- contract ---------- */
    const bill = wageBill();
    const expect = H.wageFor(p.ovr);
    const releaseCost = Math.round(p.wage * Math.max(1, p.until - C.season) / 100) * 100 * 2;
    const wageRank = mine ? '#' + (C.players.slice().sort((a, b) => b.wage - a.wage).findIndex(x => x.id === p.id) + 1) + ' of ' + C.players.length : '';
    const contractRows = mine
      ? kv('Weekly wage', money(p.wage)) + kv('Annual cost', money(p.wage * 52)) + kv('Contract runs until', 'Season ' + p.until) + kv('Seasons left', Math.max(0, p.until - C.season + 1)) +
        kv('Share of wage bill', pct(p.wage, bill)) + kv('Wage rank in squad', wageRank) + kv('Fair wage for ' + p.ovr + ' OVR', money(expect) + ' <small class="' + (p.wage <= expect ? 'pos' : 'neg') + '">' + (p.wage <= expect ? 'under' : 'over') + ' by ' + Math.abs(Math.round((p.wage / Math.max(1, expect) - 1) * 100)) + '%</small>') +
        kv('Market value', money(H.valueOf(p.ovr))) + kv('Release pay-off', money(releaseCost)) + kv('Joined', joined)
      : kv('Estimated weekly wage', money(p.wage || expect)) + kv('Estimated value', money(H.valueOf(p.ovr))) + kv('Team', teamName ? esc(teamName) : 'Free agent') + (p.fee ? kv('Asking fee', money(p.fee)) : '') + (p.until ? kv('Contract runs until', 'Season ' + p.until) : kv('Contract', 'Not public'));
    const contractTab = '<div class="rd-pgrid">' + card('Contract', mine ? '' : 'Estimate', '<div class="rd-db">' + contractRows + '</div>') +
      card('Actions', '', '<div class="rd-pacts-row">' + acts + '</div>') + '</div>';

    /* ---------- scouting ---------- */
    const rest = pool.filter(x => x.p.name !== p.name);
    const worldRank = rest.filter(x => x.p.ovr > p.ovr).length + 1;
    const regionList = rest.filter(x => region && x.region === region);
    const regionRank = regionList.filter(x => x.p.ovr > p.ovr).length + 1;
    const meanOf = (list, a) => list.length ? list.reduce((t, x) => t + x.p.attrs[a], 0) / list.length : 0;
    const league = dtable(['Attribute', 'Player', 'Pro average', 'Difference', 'Percentile'], A.map(a => {
      const m = meanOf(rest, a), diff = p.attrs[a] - m, below = rest.filter(x => x.p.attrs[a] < p.attrs[a]).length;
      return { cells: [a, Math.round(p.attrs[a]), Math.round(m), '<em class="' + (diff >= 0 ? 'pos' : 'neg') + '">' + (diff >= 0 ? '+' : '') + diff.toFixed(1) + '</em>', Math.round(below / Math.max(1, rest.length) * 100) + 'th'] };
    }));
    const ranks = '<div class="rd-db">' + kv('World rank by OVR', '#' + worldRank + ' of ' + (rest.length + 1)) + (region ? kv(esc(regionName(region)) + ' rank', '#' + regionRank + ' of ' + (regionList.length + 1)) : '') + kv('Age group', p.age <= 20 ? 'Prospect' : p.age <= 24 ? 'Young' : p.age <= 28 ? 'Prime' : 'Veteran') + '</div>';
    const outlook = dtable(['Season', 'Age', 'Expected OVR', 'Change'], [{ cls: 'me', cells: ['S' + C.season + ' <small>now</small>', p.age, p.ovr, '—'] }].concat(proj.map((r, i) => ({ cells: ['S' + r.season, r.age, r.ovr, (r.ovr - (i ? proj[i - 1].ovr : p.ovr) >= 0 ? '+' : '') + (r.ovr - (i ? proj[i - 1].ovr : p.ovr))] })))) + '<p class="rd-note">Ageing only. Training, coaching and potential (' + p.pot + ') can lift this.</p>';
    const dist = x => Math.sqrt(A.reduce((t, a) => t + Math.pow(p.attrs[a] - x.attrs[a], 2), 0) / A.length) + Math.abs(p.age - (x.age || p.age)) * 0.4;
    const cands = [];
    rest.forEach(x => { if (!(mine && x.team === C.org)) cands.push({ p: x.p, team: x.team, id: refId(x.p.name, x.team, x.seed) }); });
    if (C.market) ['free', 'signed'].forEach(k => (C.market[k] || []).forEach(x => { if (x.name !== p.name && !C.players.some(y => y.name === x.name)) cands.push({ p: x, team: x.origin === 'Free agent' ? '' : x.origin, id: x.id }); }));
    const seen = new Set();
    const similar = cands.map(c => ({ ...c, dist: dist(c.p) })).sort((a, b) => a.dist - b.dist).filter(c => { if (seen.has(c.p.name)) return false; seen.add(c.p.name); return true; }).slice(0, 6);
    const simTable = dtable(['Player', 'Team', 'Age', 'OVR', 'Match'], similar.map(c => ({ cells: ['<button class="rd-namelink" data-action="career" data-act="profile" data-id="' + esc(c.id) + '">' + esc(c.p.name) + '</button>', c.team ? esc(c.team) : 'Free agent', c.p.age || '—', c.p.ovr, clamp(Math.round(100 - c.dist * 4), 0, 99) + '%'] })));
    const mates = mine ? C.players.filter(x => x.id !== p.id).map(x => ({ p: x, id: x.id })) : (teamObj ? squadOf(teamObj, p.seed || 'live|' + teamName).filter(x => x.name !== p.name).map(x => ({ p: x, id: refId(x.name, teamName, p.seed || 'live|' + teamName) })) : []);
    const matesTable = mates.length ? dtable(['Teammate', 'Age', 'OVR', 'Archetype'], mates.map(m => ({ cells: ['<button class="rd-namelink" data-action="career" data-act="profile" data-id="' + esc(m.id) + '">' + esc(m.p.name) + '</button>', m.p.age, m.p.ovr, esc(m.p.archetype)] }))) : '<p class="rd-empty">No teammates.</p>';
    const scoutTab = '<div class="rd-pgrid">' + card('Rankings', 'Against ' + (rest.length + 1) + ' pros', ranks + league) + card('Outlook', 'Next three seasons', outlook) +
      card('Similar players', 'Closest attribute profile', simTable) + card('Teammates', teamName ? esc(teamName) : '', matesTable) + '</div>';

    const body = tab === 'stats' ? statsTab : tab === 'history' ? historyTab : tab === 'contract' ? contractTab : tab === 'scouting' ? scoutTab
      : '<div class="rd-pgrid">' + file + attrs + condition + (ranked || report) + (ranked ? report : '') + card('Season so far', mine ? 'Season ' + C.season : '', mine ? seasonTable : '<p class="rd-empty">Stats are tracked for players at your club.</p>') + card('Actions', '', '<div class="rd-pacts-row">' + acts + '</div>') + '</div>';
    return '<div class="rd-page rd-profile">' + back + hero + tabs + body + '</div>';
  }

  function seasonLabel(season) { return String(season == null ? '' : season).replace(/^RLCS\s+/i, ''); }

  function proStatsCard(p) {
    const st = p.proStats;
    if (!st) return card('Real career stats', 'No public match data', '<p class="rd-empty">No public match stats for this player. Ratings follow the overall.</p>');
    const n = (v, d) => v == null || v === '' || !Number.isFinite(Number(v)) ? '—' : Number(v).toFixed(d == null ? 0 : d);
    const plus = v => v == null || !Number.isFinite(Number(v)) ? '—' : (Number(v) > 0 ? '+' : '') + Number(v).toFixed(1);
    const pct = st.percentiles || {};
    return card('Real career stats', 'BLAST · ' + n(st.games) + ' games', '<div class="rd-db">' +
      kv('Record', n(st.wins) + '–' + n(st.losses) + ' · ' + n(st.winPct, 1) + '% wins') +
      kv('Goals', n(st.goals) + ' · ' + n(st.goalsPerGame, 2) + ' per game') +
      kv('Assists', n(st.assists) + ' · ' + n(st.assistsPerGame, 2) + ' per game') +
      kv('Saves', n(st.saves) + ' · ' + n(st.savesPerGame, 2) + ' per game') +
      kv('Shots', n(st.shots) + ' · ' + n(st.shootingPct, 1) + '% accuracy') +
      kv('Demos', n(st.demos) + ' · ' + n(st.demosPerGame, 2) + ' per game') +
      kv('Demos taken', n(st.demosTaken) + ' · ' + n(st.demosTakenPerGame, 2) + ' per game') +
      kv('Score', n(st.scorePerGame, 1) + ' per game') +
      kv('Rating', n(st.rating, 2)) +
      kv('GPAR', n(st.gpar, 1) + '%') +
      kv('Finishing', plus(st.finishing) + ' goals vs xG') +
      kv('Saves per goal allowed', n(st.savesPerGoalAllowed, 2)) +
      kv('Last-man index', n(st.lastManIndex) + (pct.saves == null ? '' : ' <small>' + pct.saves + 'th percentile saves</small>')) +
      kv('Open-net index', n(st.openNetIndex) + (pct.shooting == null ? '' : ' <small>' + pct.shooting + 'th percentile shooting</small>')) +
      '</div><p class="rd-note">Career totals and per-game rates from BLAST. Last-man index: 65% saves percentile plus 35% low goals share. Open-net index: 60% shooting percentile plus 40% finishing above expected.</p>');
  }

  function proHistoryCard(p) {
    const rows = (Array.isArray(p.history) ? p.history : []).map((h, i) => ({ cls: i === 0 ? 'me' : '', cells: [esc(seasonLabel(h.season)) + (i === 0 ? ' <small>latest</small>' : ''), esc(h.team || '—'), h.overall != null ? esc(String(h.overall)) : '—', h.estimated ? '<em class="neg">est.</em>' : ''] }));
    return card('Real RLCS career', rows.length ? rows.length + (rows.length === 1 ? ' season' : ' seasons') : 'No data', rows.length ? dtable(['Season', 'Team', 'OVR', 'Source'], rows) : '<p class="rd-empty">No researched RLCS team history.</p>');
  }

  function playerCard(p) {
    const st = statusOf(p);
    const gainDays = daysToNext(p);
    const tags = Array.isArray(p.tags) ? p.tags.filter(t => t && String(t).toLowerCase() !== String(p.archetype).toLowerCase()).slice(0, 3) : [];
    const tagLine = tags.length ? '<div style="display:flex;flex-wrap:wrap;gap:3px;margin-top:4px">' + tags.map(t => '<span class="rd-tag">' + esc(t) + '</span>').join('') + '</div>' : '';
    return '<div class="rd-player ' + (p.starter ? 'starter' : '') + '">' +
      '<div class="rd-povr">' + p.ovr + '<small>OVR</small></div>' +
      '<div class="rd-pmain"><div class="rd-pname"><b><button class="rd-namelink" data-action="career" data-act="profile" data-id="' + esc(p.id) + '">' + esc(p.name) + '</button></b><span>' + (p.nat ? flag(p.nat) : '') + '</span></div>' +
        '<small class="rd-pmeta">' + (p.age || '—') + 'y · ' + esc(p.role || p.archetype) + ' · POT ' + p.pot + '</small>' +
        tagLine +
        '<div class="rd-prow"><span class="rd-tag ' + (st.id === 'down' ? 'red' : st.id === 'peak' ? 'gold' : '') + '">' + st.label + '</span><small>' + (p.ovr >= p.pot ? 'At potential' : gainDays > 900 ? 'Declining' : 'Next ' + (p.ovr + 1) + ' OVR · about ' + gainDays + (gainDays === 1 ? ' day' : ' days')) + '</small></div>' +
        '<div class="rd-bar"><i style="width:' + Math.max(0, Math.min(100, Math.round((p.prog || 0) * 100))) + '%"></i></div>' +
        '<div class="rd-pfoot"><span>' + money(p.wage) + ' / wk · to S' + p.until + '</span><span>' + p.stats.goals + ' G · ' + p.stats.assists + ' A · ' + p.stats.mvp + ' MVP</span></div>' +
      '</div>' +
      '<div class="rd-pacts"><button data-action="career" data-act="squad-start" data-id="' + esc(p.id) + '">' + (p.starter ? 'Bench' : 'Start') + '</button><button data-action="career" data-act="renew" data-id="' + esc(p.id) + '">Renew</button></div>' +
    '</div>';
  }

  function seasonStatsHtml() {
    const C = RD.C;
    const rows = C.players.slice().sort((a, b) => b.stats.goals - a.stats.goals).slice(0, 5);
    return '<section class="rd-card"><div class="rd-card-h">Season stats</div>' +
      (C.seasonStats.series ? '<div class="rd-table"><div class="rd-statrow head"><span>Player</span><span>Series</span><span>G</span><span>A</span><span>SV</span><span>Rating</span></div>' +
        rows.map(p => '<div class="rd-statrow"><span>' + who(p.name) + '</span><span>' + p.stats.series + '</span><span>' + p.stats.goals + '</span><span>' + p.stats.assists + '</span><span>' + p.stats.saves + '</span><span>' + (p.stats.rating ? p.stats.rating.toFixed(1) : '—') + '</span></div>').join('') + '</div>'
        : '<p class="rd-empty">No series played yet this season.</p>') +
    '</section>';
  }

  function attributesHtml() {
    const C = RD.C;
    return '<section class="rd-card"><div class="rd-card-h">Attributes <span>Six attributes behind every OVR</span></div><div class="rd-attrhead"><span>Player</span>' +
      RD.ATTRS.map(a => '<span>' + a.slice(0, 3).toUpperCase() + '</span>').join('') + '</div>' +
      C.players.map(p => '<div class="rd-attrrow"><span><button class="rd-namelink" data-action="career" data-act="profile" data-id="' + esc(p.id) + '">' + esc(p.name) + '</button></span>' + RD.ATTRS.map(a => '<span>' + Math.round(p.attrs[a]) + '</span>').join('') + '</div>').join('') +
    '</div></section>';
  }

  function flag(code) {
    var c = String(code || '').toLowerCase();
    if (!/^[a-z]{2}$/.test(c)) return '';
    var cc = c.toUpperCase();
    if (typeof window.rtpFlagHtml === 'function') return window.rtpFlagHtml(c, 'rd-flag');
    return '<span class="rtp-flag rd-flag" role="img" aria-label="' + cc + '" title="' + cc + '">' + cc + '</span>';
  }

  /* ------------------------------ market ------------------------------ */

  function marketHtml() {
    const C = RD.C;
    const m = C.market;
    const windowOpen = C.day <= 13 || (C.day >= 112 && C.day <= 125);
    const closes = C.day <= 13 ? 14 - C.day : C.day >= 112 ? 126 - C.day : 0;
    let rows = [];
    if (m.tab === 'free') rows = m.free;
    else if (m.tab === 'signed') rows = m.signed;
    else rows = m.coaches;
    if (m.region && m.tab !== 'coaches' && m.region !== 'ALL') rows = rows.filter(p => { const t = teamOf(p.origin); return !t || t.region === m.region; });
    const sort = m.sort || 'ovr';
    rows = rows.slice().sort((a, b) => sort === 'age' ? a.age - b.age || b.ovr - a.ovr : sort === 'wage' ? (a.wage || 0) - (b.wage || 0) : b.ovr - a.ovr);
    const list = rows.map(p => '<div class="rd-mrow">' +
      '<div class="rd-movr">' + p.ovr + '<small>OVR</small></div>' +
      '<div class="rd-mmain"><b>' + (p.isCoach ? esc(p.name) : '<button class="rd-namelink" data-action="career" data-act="profile" data-id="' + esc(p.id) + '">' + esc(p.name) + '</button>') + ' ' + flag(p.nat) + '</b><small>' + (p.age || '—') + 'y · ' + esc(p.role || p.archetype || 'Coach') + ' · POT ' + (p.pot || p.ovr) + ' · ' + esc(p.origin || 'Free agent') + '</small></div>' +
      '<div class="rd-mwage">' + money(p.wage) + '<small>/ week</small></div>' +
      '<div class="rd-mfee">' + (p.isCoach ? '—' : p.origin === 'Free agent' ? 'Free' : money(p.fee || H.valueOf(p.ovr))) + '</div>' +
      '<button class="rd-btn small ' + (p.isCoach || p.origin === 'Free agent' || H.valueOf(p.ovr) <= C.cash ? 'primary' : '') + '" data-action="career" data-act="offer" data-id="' + esc(p.id) + '">' + (p.isCoach ? 'Hire' : p.origin === 'Free agent' ? 'Sign' : 'Bid') + '</button>' +
    '</div>').join('');
    return '<div class="rd-page">' +
      '<div class="rd-pagehead"><div><h1 class="rd-h1">Market</h1><p class="rd-sub">' + (windowOpen ? 'Window closes in ' + closes + ' day' + (closes === 1 ? '' : 's') : 'Window closed') + ' · ' + money(C.cash) + ' cash</p></div></div>' +
      '<div class="rd-tabs">' +
        [['free', 'Free'], ['signed', 'Signed'], ['coaches', 'Coaches']].map(([id, label]) => '<button class="' + (m.tab === id ? 'on' : '') + '" data-action="career" data-act="market-tab" data-tab="' + id + '">' + label + '</button>').join('') +
      '</div>' +
      '<div class="rd-filters"><span>Region</span>' + ['ALL', C.region, 'EU', 'NA', 'SAM', 'MENA', 'OCE', 'APAC', 'SSA'].filter((v, i, a) => a.indexOf(v) === i).map(r => '<button class="' + (m.region === r ? 'on' : '') + '" data-action="career" data-act="market-region" data-id="' + r + '">' + r + '</button>').join('') +
        '<span style="margin-left:auto">Sort</span>' + [['ovr', 'OVR'], ['age', 'Age'], ['wage', 'Wage']].map(([id, label]) => '<button class="' + (m.sort === id ? 'on' : '') + '" data-action="career" data-act="market-sort" data-id="' + id + '">' + label + '</button>').join('') + '</div>' +
      '<section class="rd-card"><div class="rd-mhead"><span>Player</span><span>Wage</span><span>Fee</span><span></span></div>' + (list || '<p class="rd-empty">Nobody matches this filter.</p>') + '</section>' +
      '<p class="rd-note">A squad holds four players: three starters and up to one reserve. Fees are paid once; wages leave the account every Monday.</p>' +
    '</div>';
  }

  /* ------------------------------ training ------------------------------ */

  function trainingHtml() {
    const C = RD.C;
    const t = C.training;
    const objectives = [['evolve', 'Evolve', 'Faster growth toward each player’s peak'], ['chemistry', 'Chemistry', 'Build the squad’s understanding'], ['recovery', 'Recovery', 'Protect morale and freshness']];
    const intensities = [['light', 'Light', 'Less growth, no added risk'], ['normal', 'Normal', 'Standard growth, no added risk'], ['hard', 'Hard', 'More growth, more wear']];
    const scrims = [['light', 'Light', 'No added chemistry'], ['even', 'Even', 'Builds chemistry · +1 a week'], ['heavy', 'Heavy', '+2 chemistry a week, more wear']];
    return '<div class="rd-page">' +
      '<div class="rd-pagehead"><div><h1 class="rd-h1">Training</h1><p class="rd-sub">' + fmtDate(C.day) + '</p></div><div class="rd-cycle"><b>Cycle ' + t.cycle + ' of 8</b><span>' + (28 - t.day + 1) + ' days left</span></div></div>' +
      '<section class="rd-card"><div class="rd-card-h">' + esc(objectives.find(o => o[0] === t.objective)[1]) + ' <span>Day ' + t.day + ' of 28 · ends ' + fmtDate(C.day + (28 - t.day + 1)) + '</span></div>' +
        '<div class="rd-cyclegrid"><div><span>Cycle gain / player</span><b>+' + ((t.cycleGain || 0) / Math.max(1, C.players.length)).toFixed(2) + '</b><small>day ' + t.day + ' of 28</small></div><div><span>Coach</span><b>' + (C.coach ? '+' + Math.round(C.coach.bonus * 100) + '%' : '—') + '</b><small>' + (C.coach ? esc(C.coach.name) + ' plans the cycle' : 'No coach: growth is slower') + '</small></div><div><span>Facility</span><b>Level ' + C.facilities.training + '</b><small>+' + ((C.facilities.training - 1) * 10) + '% training</small></div></div>' +
      '</section>' +
      '<section class="rd-card"><div class="rd-card-h">Plan <span>Adjust any part of the cycle</span></div>' +
        '<div class="rd-planrow"><span>Objective</span><div class="rd-chips">' + objectives.map(o => '<button class="' + (t.objective === o[0] ? 'on' : '') + '" data-action="career" data-act="train" data-field="objective" data-id="' + o[0] + '">' + o[1] + '</button>').join('') + '</div></div>' +
        '<div class="rd-planrow"><span>Focus</span><div class="rd-chips">' + RD.ATTRS.map(a => '<button class="' + (t.focus === a ? 'on' : '') + '" data-action="career" data-act="train" data-field="focus" data-id="' + a + '">' + a + '</button>').join('') + '</div></div>' +
        '<div class="rd-planrow"><span>Intensity</span><div class="rd-chips">' + intensities.map(o => '<button class="' + (t.intensity === o[0] ? 'on' : '') + '" data-action="career" data-act="train" data-field="intensity" data-id="' + o[0] + '">' + o[1] + '</button>').join('') + '</div></div>' +
        '<div class="rd-planrow"><span>Scrims</span><div class="rd-chips">' + scrims.map(o => '<button class="' + (t.scrims === o[0] ? 'on' : '') + '" data-action="career" data-act="train" data-field="scrims" data-id="' + o[0] + '">' + o[1] + '</button>').join('') + '</div></div>' +
        '<p class="rd-note">' + esc(objectives.find(o => o[0] === t.objective)[2]) + ' · ' + esc(intensities.find(o => o[0] === t.intensity)[2]) + ' · ' + esc(scrims.find(o => o[0] === t.scrims)[2]) + '.</p>' +
      '</section>' +
      '<section class="rd-card"><div class="rd-card-h">Squad growth</div><div class="rd-growlist">' + C.players.map(p => { const st = statusOf(p); const d = daysToNext(p); return '<div class="rd-grow"><div><b>' + who(p.name) + '</b><small>' + p.age + 'y · POT ' + p.pot + '</small></div><span class="rd-tag">' + st.label + '</span><div class="rd-bar"><i style="width:' + Math.max(0, Math.min(100, Math.round((p.prog || 0) * 100))) + '%"></i></div><small>' + (p.ovr >= p.pot ? 'At potential' : d > 900 ? 'Declining' : 'Next in ' + d + 'd') + '</small></div>'; }).join('') + '</div></section>' +
      attributesHtml() +
      '<section class="rd-card"><div class="rd-card-h">Matchday <span>Plan before every series</span></div><p class="rd-note">Open the next event from HQ or the calendar. Pick a play style and three starters; the coach tags the plan he would use.</p></section>' +
    '</div>';
  }

  /* ------------------------------ more / finances / board / calendar / ops ------------------------------ */

  function moreHtml() {
    const unread = (RD.C.inbox || []).filter(m => !m.read).length;
    const cards = [
      ['legacy', 'Legacy', (function (t) { return t.trophies + ' troph' + (t.trophies === 1 ? 'y' : 'ies') + ' · ' + (t.best ? 'best ' + placementLabel(t.best) : 'no event finished yet'); })(careerTotals())],
      ['finances', 'Finances', money(RD.C.cash) + ' cash · ' + (netWeek() >= 0 ? '+' : '') + money(netWeek()) + ' a week'],
      ['inbox', 'Inbox', unread ? unread + ' unread message' + (unread === 1 ? '' : 's') : 'No unread messages'],
      ['board', 'Board', Math.round(RD.C.board.confidence) + '/100 · ' + confidenceWord(RD.C.board.confidence)],
      ['calendar', 'Calendar', 'The RLCS ' + (2026 + RD.C.season) + ' season'],
      ['ops', 'Operations', money(staffCost() + upkeep()) + ' / week · facilities and staff'],
      ['legacy', 'Legacy', (function (t) { return t.trophies + ' troph' + (t.trophies === 1 ? 'y' : 'ies') + ' · ' + (t.best ? 'best ' + ord(t.best) : 'no event finished yet'); })(careerTotals())]
    ];
    return '<div class="rd-page"><h1 class="rd-h1">More</h1><div class="rd-grid two">' +
      cards.map(([v, t, s]) => '<button class="rd-tile" data-action="career" data-act="go" data-view="' + v + '"><span>' + t + '</span><b>' + s + '</b><i>›</i></button>').join('') +
              '<button class="rd-tile" data-action="career" data-act="export"><span>Save</span><b>Download a backup file</b><i>›</i></button>' +
      '<button class="rd-tile" data-action="career" data-act="exit"><span>Menu</span><b>Save and exit to career menu</b><i>›</i></button>' +
      '<button class="rd-tile" data-action="leave-career"><span>Player</span><b>Go to the player career</b><i>›</i></button>' +
      '</div></div>';
  }

  function inboxHtml() {
    const C = RD.C;
    const unread = (C.inbox || []).filter(m => !m.read).length;
    return '<div class="rd-page">' +
      '<button class="rd-back" data-action="career" data-act="go" data-view="hq">‹ HQ</button>' +
      '<div class="rd-pagehead"><div><h1 class="rd-h1">Inbox</h1><p class="rd-sub">Every message this season</p></div><div class="rd-rating"><b>' + unread + '</b><span>Unread</span></div></div>' +
      '<section class="rd-card"><div class="rd-card-h">Messages <span>' + (C.inbox || []).length + ' total</span></div>' +
        ((C.inbox || []).length ? C.inbox.map((m, i) => '<button class="rd-inboxrow ' + (m.read ? '' : 'unread') + '" data-action="career" data-act="inbox" data-i="' + i + '"><b>' + esc(m.title) + '</b><small>' + esc(m.from) + ' · ' + fmtDate(m.day) + '</small></button>').join('') : '<p class="rd-empty">No messages yet.</p>') +
      '</section></div>';
  }

  function financesHtml() {
    const C = RD.C;
    const wages = wageBill(), coach = C.coach ? C.coach.wage : 0, squadWages = Math.max(0, wages - coach);
    const staff = staffCost(), up = upkeep(), loans = (C.loans || []).reduce((s, l) => s + l.weekly, 0);
    const income = weeklyIncome();
    const net = income - wages - staff - up - loans;
    return '<div class="rd-page">' +
      '<div class="rd-pagehead"><div><h1 class="rd-h1">Finances</h1><p class="rd-sub">The season’s money</p></div></div>' +
      '<div class="rd-moneytop"><div><span>The board’s budget</span><b>' + money(C.budget) + '</b><small>Paid into the account · +' + money(Math.round(C.budget * 0.17)) + ' if the objective is met</small></div><div><span>Cash today</span><b>' + money(C.cash) + '</b><small>Payday: Monday</small></div><div><span>Net / week</span><b class="' + (net < 0 ? 'neg' : 'pos') + '">' + (net >= 0 ? '+' : '') + money(net) + '</b><small>' + (net < 0 ? 'The balance is falling' : 'The balance is rising') + '</small></div></div>' +
      '<div class="rd-cols">' +
        '<section class="rd-card"><div class="rd-card-h">Income <span>+ ' + money(income) + ' / week</span></div>' +
          '<div class="rd-kv"><span>' + esc(C.sponsor ? C.sponsor.name : 'No sponsor') + '</span><b>' + money(income) + '</b></div>' +
          '<div class="rd-kv"><span>Board funding this season</span><b>' + money(C.budget) + '</b></div>' +
          '<div class="rd-kv"><span>Prize money this season</span><b>' + money((C.events || []).reduce((s, e) => s + (e.award || 0), 0)) + '</b></div>' +
          '<div class="rd-kv"><span>Transfer spending</span><b>' + money(C.transfer.in) + '</b></div>' +
          '<div class="rd-kv"><span>Transfer sales</span><b>' + money(C.transfer.out) + '</b></div>' +
        '</section>' +
        '<section class="rd-card"><div class="rd-card-h">Still to pay <span>− ' + money(wages + staff + up + loans) + ' / week</span></div>' +
          '<div class="rd-kv"><span>Squad wages</span><b>' + money(squadWages) + '</b></div>' +
          '<div class="rd-kv"><span>Coach</span><b>' + money(coach) + '</b></div>' +
          '<div class="rd-kv"><span>Departments</span><b>' + money(staff) + '</b></div>' +
          '<div class="rd-kv"><span>Facility upkeep</span><b>' + money(up) + '</b></div>' +
          (loans ? '<div class="rd-kv"><span>Loan repayments</span><b>' + money(loans) + '</b></div>' : '') +
        '</section>' +
        '<section class="rd-card"><div class="rd-card-h">Wage bill <span>' + money(wages) + ' / week</span></div>' +
          '<div class="rd-bar"><i style="width:' + Math.min(100, Math.round(wages / Math.max(1, C.ceiling) * 100)) + '%"></i></div>' +
          '<p class="rd-note">The board’s ceiling is ' + money(C.ceiling) + ' a week. ' + money(Math.max(0, C.ceiling - wages)) + ' of room.</p>' +
          '<button class="rd-btn ghost" data-action="career" data-act="loan">Request loan · ' + money(Math.round(C.budget * 0.2 / 100000) * 100000) + '</button>' +
        '</section>' +
        '<section class="rd-card"><div class="rd-card-h">Sponsor <span>' + (C.sponsor ? 'In force' : 'None') + '</span></div>' +
          (C.sponsor ? '<div class="rd-sponsor"><b>' + esc(C.sponsor.name) + '</b><small>' + money(C.sponsor.weekly) + ' a week · until season ' + C.sponsor.until + '</small><small>Goal: ' + esc(C.sponsor.goal) + '</small><small>' + C.sponsor.paid + ' payments made</small>' + (C.staff.commercial ? '<small>Commercial department +' + money(1500) + ' a week</small>' : '') + '</div>' : '<p class="rd-empty">No sponsor.</p>') +
        '</section>' +
      '</div>' +
      '<section class="rd-card"><div class="rd-card-h">Movements</div><div class="rd-table">' +
        (C.news || []).filter(n => ['Transfer', 'Finance', 'Club'].includes(n.tag)).slice(0, 8).map(n => '<div class="rd-move"><span>' + fmtDate(n.day) + '</span><b>' + linkText(n.title) + '</b><small>' + linkText(n.body) + '</small></div>').join('') +
      '</div></section>' +
    '</div>';
  }

  function boardHtml() {
    const C = RD.C;
    const b = C.board;
    const prog = boardProgress();
    const goals = b.goals;
    return '<div class="rd-page">' +
      '<div class="rd-pagehead"><div><h1 class="rd-h1">Board</h1><p class="rd-sub">' + b.demand + ' demand · ' + (C.mode === 'found' ? 'the owners give you time' : 'the board sets the mandate') + '</p></div><div class="rd-conf"><b>' + Math.round(b.confidence) + '<small>/ 100</small></b><span>' + confidenceWord(b.confidence) + '</span></div></div>' +
      '<section class="rd-card"><div class="rd-card-h">Classification <span>' + Math.round(prog.pct) + '%</span></div>' +
        '<p class="rd-goallabel">' + esc(goals[0].label) + '</p><div class="rd-bar big"><i style="width:' + prog.pct + '%"></i></div><p class="rd-note">' + esc(prog.text) + '. Bonus ' + money(Math.round(C.budget * 0.17)) + ' and +5% next budget if met. Confidence +14 if met, −28 if missed.</p>' +
      '</section>' +
      '<div class="rd-cols">' +
        '<section class="rd-card"><div class="rd-card-h">What needs fixing</div>' + boardIssues() + '</section>' +
        '<section class="rd-card"><div class="rd-card-h">The board’s mandate</div>' +
          goals.slice(1).map(g => '<div class="rd-mandate"><span>' + g.kind + '</span><b>' + linkText(g.label) + '</b><small>' + (g.kind === 'MONEY' ? money(C.transfer.in - C.transfer.out) + ' spent net so far' : g.keep.filter(n => C.players.some(p => p.name === n)).length + ' of ' + g.keep.length + ' still at the club') + '</small><em class="' + ((g.kind === 'MONEY' ? C.transfer.in - C.transfer.out <= g.limit : g.keep.every(n => C.players.some(p => p.name === n))) ? 'ok' : 'bad') + '">' + ((g.kind === 'MONEY' ? C.transfer.in - C.transfer.out <= g.limit : g.keep.every(n => C.players.some(p => p.name === n))) ? 'On track' : 'At risk') + '</em></div>').join('') +
        '</section>' +
        '<section class="rd-card"><div class="rd-card-h">Confidence</div><div class="rd-bar big"><i style="width:' + b.confidence + '%"></i></div><p class="rd-note">Below 40 the board warns you. Below 25, after a warning, it sets an ultimatum.</p>' +
          '<div class="rd-stand"><span>Standing</span><b>' + (C.mode === 'found' ? 'New club' : (H.regionRank ? H.regionRank(C.org) : '—') <= 2 ? 'Elite' : 'Mid-table') + '</b></div>' +
          '<div class="rd-stand"><span>Reputation</span><b>' + C.reputation + '</b></div>' +
          '<div class="rd-stand"><span>Manager</span><b>' + esc(C.manager) + '</b></div>' +
          '<div class="rd-stand"><span>Contract</span><b>Through season ' + C.season + '</b></div>' +
          '<p class="rd-note" style="margin-top:10px">' + (C.season <= 1 ? 'The board does not issue an ultimatum in the first season. Finish the season and it will review the mandate.' : 'A confidence below 25 after a warning opens an ultimatum. Below 25 after that, the board can end your tenure.') + '</p>' +
        '</section>' +
      '</div>' +
    '</div>';
  }

  function boardIssues() {
    const C = RD.C;
    const items = [];
    if (!C.players.some(p => !p.starter)) items.push(['No reserve', 'Nobody on the bench: an absent starter leaves a seat empty.']);
    if (C.ceiling && wageBill() / C.ceiling > 0.8) items.push(['Little wage room', 'The wage bill is ' + Math.round(wageBill() / C.ceiling * 100) + '% of the board’s ceiling.']);
    if (!C.facilities.performance) items.push(['No performance centre', 'The flagship project is not built: +15% training is on the table.']);
    if (!C.staff || !C.staff.analysis) items.push(['No analysis department', 'A data analyst would add 0.25 team rating in playoff rounds.']);
    if (!items.length) items.push(['Nothing urgent', 'The board has no complaints about the structure today.']);
    return items.map(([title, body]) => '<div class="rd-fix"><b>' + esc(title) + '</b><small>' + esc(body) + '</small></div>').join('');
  }

  function calendarHtml() {
    const C = RD.C;
    const today = dateOf(C.day);
    const monthIndex = d => d.getUTCFullYear() * 12 + d.getUTCMonth();
    const baseMonth = monthIndex(today);
    const minMonth = monthIndex(dateOf(0));
    const maxMonth = monthIndex(dateOf(RD.SEASON_DAYS - 1));
    const offset = clamp(Number(C.calOffset) || 0, minMonth - baseMonth, maxMonth - baseMonth);
    const targetMonth = baseMonth + offset;
    const baseFirst = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1);
    const targetFirst = Date.UTC(Math.floor(targetMonth / 12), targetMonth % 12, 1);
    const monthStart = H.dayIndexFromMonthStart(C.day) + Math.round((targetFirst - baseFirst) / 86400000);
    const len = monthLength(monthStart);
    const firstDow = dow(monthStart);
    const prev = offset > minMonth - baseMonth;
    const next = offset < maxMonth - baseMonth;
    let cells = '';
    for (let i = 0; i < firstDow; i++) cells += '<span class="rd-calcell blank"></span>';
    for (let i = 0; i < len; i++) {
      const day = monthStart + i;
      if (day < 0 || day >= RD.SEASON_DAYS) { cells += '<span class="rd-calcell blank"></span>'; continue; }
      const ev = (C.events || []).find(e => e.day === day);
      const cls = ['rd-calcell'];
      if (day === C.day) cls.push('today');
      if (day < C.day) cls.push('past');
      if (ev) cls.push('event');
      cells += '<button class="' + cls.join(' ') + '"' + (day > C.day ? ' data-action="career" data-act="jump" data-n="' + (day - C.day) + '"' : '') + '><b>' + (i + 1) + '</b>' + (ev ? '<small>' + esc(ev.name.split(' ')[0]) + '</small>' : '') + '</button>';
    }
    const upcoming = (C.events || []).filter(e => !e.played && e.day >= C.day);
    return '<div class="rd-page">' +
      '<div class="rd-pagehead"><div><h1 class="rd-h1">Calendar</h1><p class="rd-sub">RLCS ' + (2026 + C.season) + ' · ' + fmtMonth(monthStart) + '</p></div><div class="rd-rating"><b>' + C.points + '</b><span>Season points</span></div></div>' +
      '<div class="rd-cols">' +
        '<section class="rd-card"><div class="rd-card-h"><span class="rd-calnav"><button data-action="career" data-act="cal-month" data-n="-1"' + (prev ? '' : ' disabled') + ' aria-label="Previous month">‹</button><b>' + fmtMonth(monthStart) + '</b><button data-action="career" data-act="cal-month" data-n="1"' + (next ? '' : ' disabled') + ' aria-label="Next month">›</button></span><span>' + (C.day <= 13 && offset === 0 ? 'Transfer window · until Jan 17' : '') + '</span></div>' +
          '<div class="rd-cal">' + ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => '<span class="rd-calhead">' + d + '</span>').join('') + cells + '</div>' +
          '<p class="rd-note" style="margin-top:10px">Jumping ahead stops at the next matchday so a series is never skipped.</p>' +
          '<div class="rd-legend"><span class="dot event"></span>Matchday <span class="dot"></span>Training / rest</div>' +
        '</section>' +
        '<section class="rd-card"><div class="rd-card-h">After that</div>' +
          (upcoming.length ? upcoming.map(e => '<div class="rd-up"><div><b>' + esc(e.name) + '</b><small>' + fmtDate(e.day) + ' · ' + (e.type === 'regional' ? 'Regional' : e.type === 'major' ? 'Major' : e.type === 'worlds' ? 'Worlds' : 'Cup') + '</small></div><em>' + (qualifiedFor(e) ? 'in ' + (e.day - C.day) + ' days' : 'qualification at risk') + '</em></div>').join('') : '<p class="rd-empty">No events left this season.</p>') +
        '</section>' +
      '</div>' +
      '<section class="rd-card"><div class="rd-card-h">Season progress</div><div class="rd-progress">' +
        [['Split 1', 0, 74], ['Split 2', 75, 149], ['Split 3', 150, 223], ['Worlds', 205, 205]].map(([n, a, z]) => '<div><span>' + n + '</span><div class="rd-bar"><i style="width:' + (C.day >= z ? 100 : C.day <= a ? 0 : Math.round((C.day - a) / (z - a) * 100)) + '%"></i></div></div>').join('') +
      '</div></section>' +
    '</div>';
  }

  function opsHtml() {
    const C = RD.C;
    return '<div class="rd-page">' +
      '<div class="rd-pagehead"><div><h1 class="rd-h1">Operations</h1><p class="rd-sub">Facilities and staff</p></div></div>' +
      '<section class="rd-card"><div class="rd-card-h">Facilities</div>' +
        '<div class="rd-fac"><div><b>Training centre</b><small>Level ' + C.facilities.training + ' of 3 · +' + ((C.facilities.training - 1) * 10) + '% training</small></div><span class="rd-tag">Built</span></div>' +
        '<div class="rd-fac"><div><b>Performance centre</b><small>' + (C.facilities.performance ? '+15% training, +0.5 team rating' : 'Analysts, gym and review theatre. +15% training, +0.5 team rating.') + '</small></div>' +
          (C.facilities.performance ? '<span class="rd-tag">Built</span>' : '<button class="rd-btn small primary" data-action="career" data-act="upgrade">Build · $90k</button>') + '</div>' +
      '</section>' +
      '<section class="rd-card"><div class="rd-card-h">Departments <span>' + money(staffCost()) + ' / week</span></div>' +
        Object.entries(RD.STAFF).map(([id, s]) => '<div class="rd-fac"><div><b>' + s.name + '</b><small>' + s.desc + '</small></div><span class="rd-ww">' + money(s.cost) + ' / wk</span><button class="rd-btn small ' + (C.staff[id] ? 'ghost' : 'primary') + '" data-action="career" data-act="staff" data-id="' + id + '">' + (C.staff[id] ? 'Close' : 'Staff it') + '</button></div>').join('') +
      '</section>' +
      '<section class="rd-card"><div class="rd-card-h">Loans</div>' + ((C.loans || []).length ? C.loans.map(l => '<div class="rd-kv"><span>Loan · ' + l.left + ' weeks left</span><b>' + money(l.amount) + ' · ' + money(l.weekly) + ' / wk</b></div>').join('') : '<p class="rd-empty">No loans. The bank is there if a Monday closes below zero.</p>') + '</section>' +
    '</div>';
  }

  /* ------------------------------ matchday ------------------------------ */

  function matchdayHtml() {
    const C = RD.C;
    if (!C.match) {
      const ev = nextEvent(C.day);
      return '<div class="rd-page"><h1 class="rd-h1">Matchday</h1>' +
        (ev ? '<section class="rd-card"><div class="rd-card-h">Next event</div><div class="rd-eventbig">' + crest(C.org, 60) + '<div><b>' + esc(ev.name) + '</b><small>' + fmtDate(ev.day) + ' · ' + (ev.type === 'worlds' ? 'World Championship' : ev.type === 'major' ? 'Major' : ev.type === 'regional' ? 'Regional' : 'Cup') + '</small></div></div>' +
          '<p class="rd-note">' + (qualifiedFor(ev) ? 'The squad is in. Set the plan when the day comes.' : 'Not enough season points to qualify — the squad will miss this one.') + '</p>' +
          '<button class="rd-btn primary" data-action="career" data-act="event-start" data-id="' + ev.id + '">Open matchday</button></section>' : '<p class="rd-empty">No event left this season.</p>') +
      '</div>';
    }
    if (C.match.finished) return resultHtml();
    const ev = C.events.find(e => e.id === C.match.eventId);
    const opp = C.match.opponents[C.match.round];
    const starters = C.players.filter(p => C.match.plan.starters.includes(p.id));
    const rating = teamRating(starters);
    if (C.match.live) return liveHtml();
    return '<div class="rd-page match">' +
      '<div class="rd-matchhead"><span class="rd-tag hot">' + (ev.type === 'worlds' ? 'World Championship' : ev.type === 'major' ? 'Major' : ev.type === 'regional' ? 'Regional' : 'Cup') + '</span><h1 class="rd-h1">' + esc(ev.name) + '</h1><p class="rd-sub">Round ' + (C.match.round + 1) + ' of ' + C.match.opponents.length + ' · best of ' + ((ev.type === 'major' || ev.type === 'worlds') ? 7 : 5) + '</p></div>' +
      '<div class="rd-versus"><div class="rd-vteam">' + crest(C.org, 72) + '<b>' + esc(C.org) + '</b><small>Rating ' + rating + '</small></div><span class="rd-vs">VS</span><div class="rd-vteam">' + crest(opp.name, 72) + '<b>' + esc(opp.name) + '</b><small>Rating ' + opp.rating + ' · ' + esc(opp.style.name) + '</small></div></div>' +
      (function () {
        const ot = teamOf(opp.name);
        if (!ot) return '';
        const lineup = squadOf(ot, 'live|' + opp.name).slice(0, 3);
        return '<section class="rd-card"><div class="rd-card-h">Their lineup <span>' + esc(opp.name) + '</span></div><div class="rd-lineup">' +
          lineup.map(q => '<div><b>' + who(q.name, opp.name) + '</b><small>' + (q.nat ? flag(q.nat) + ' ' : '') + q.age + 'y · ' + esc(q.archetype) + '</small><em>' + q.ovr + '<i>OVR</i></em></div>').join('') + '</div></section>';
      })() +
      '<section class="rd-card"><div class="rd-card-h">Your plan <span>The coach tags the plan he would use</span></div>' +
        '<div class="rd-planrow"><span>Play style</span><div class="rd-chips">' + Object.values(STYLE).map(s => '<button class="' + (C.match.plan.style === s.id ? 'on' : '') + '" data-action="career" data-act="style" data-id="' + s.id + '">' + s.name + '</button>').join('') + '</div></div>' +
        '<div class="rd-planrow"><span>Starters</span><div class="rd-chips">' + C.players.map(p => '<button class="' + (C.match.plan.starters.includes(p.id) ? 'on' : '') + '" data-action="career" data-act="starter" data-id="' + esc(p.id) + '">' + esc(p.name) + ' · ' + p.ovr + '</button>').join('') + '</div></div>' +
        '<p class="rd-note">' + esc(STYLE[C.match.plan.style].desc) + ' ' + esc(opp.style.name) + ' is their style: ' + esc(opp.style.desc) + '</p>' +
      '</section>' +
      '<div class="rd-actions"><button class="rd-btn primary big" data-action="career" data-act="series-play">Play series</button><button class="rd-btn ghost" data-action="career" data-act="series-sim">Simulate event</button></div>' +
      '<p class="rd-note">Play series opens the live match center with a running clock, play-by-play and series controls. Simulate event resolves the whole event instantly.</p>' +
    '</div>';
  }

  function resultHtml() {
    const C = RD.C;
    const m = C.match;
    const r = m.last;
    if (!r) return '<div class="rd-page"><p class="rd-empty">No result.</p><button class="rd-btn" data-action="career" data-act="go" data-view="hq">Back to hq</button></div>';
    const won = r.won;
    const ev = C.events.find(e => e.id === m.eventId);
    const champion = m.placement === 1;
    const mvpOurs = r.mvp && (r.box || []).some(b => b.id === r.mvp.id);
    const mvpLabel = r.mvp ? 'MVP ' + who(r.mvp.name, mvpOurs ? RD.C.org : (r.mvp.team || r.opponent)) + (mvpOurs ? '' : ' · ' + esc(r.mvp.team || r.opponent)) : 'MVP —';
    return '<div class="rd-page match">' +
      '<div class="rd-resultbanner ' + (champion ? 'win' : 'loss') + '"><span>' + (champion ? 'Champions' : 'Series lost') + '</span><b>' + r.score[0] + ' – ' + r.score[1] + '</b><small>' + esc(ev ? ev.name : '') + ' · vs ' + esc(r.opponent) + '</small></div>' +
      '<section class="rd-card"><div class="rd-card-h">Series games</div><div class="rd-games">' + r.games.map((g, i) => '<div class="rd-game"><span>Game ' + (i + 1) + '</span><b class="' + (g.win ? 'pos' : 'neg') + '">' + g.a + ' – ' + g.b + '</b><small>' + (g.ot ? 'Overtime' : '') + '</small></div>').join('') + '</div></section>' +
      '<section class="rd-card"><div class="rd-card-h">Box score <span>' + mvpLabel + '</span></div><div class="rd-table"><div class="rd-statrow head"><span>Player</span><span>G</span><span>A</span><span>SV</span><span>Rating</span></div>' +
        r.box.map(b => '<div class="rd-statrow"><span>' + who(b.name) + '</span><span>' + b.goals + '</span><span>' + b.assists + '</span><span>' + b.saves + '</span><span class="' + (b.rating >= 8 ? 'pos' : '') + '">' + b.rating.toFixed(1) + '</span></div>').join('') + '</div></section>' +
      '<div class="rd-rewards"><div><span>Points</span><b>+' + pointsFor(C.events.find(e => e.id === m.eventId) || { size: 16, type: 'regional' }, m.placement) + '</b></div><div><span>Prize</span><b>' + money(prizeFor(C.events.find(e => e.id === m.eventId) || { prize: 100000 }, m.placement)) + '</b></div><div><span>Confidence</span><b>' + Math.round(C.board.confidence) + '/100</b></div></div>' +
      '<div class="rd-actions"><button class="rd-btn primary big" data-action="career" data-act="back-hq">Back to hq</button></div>' +
    '</div>';
  }

  /* ------------------------------ live match center ------------------------------ */

  const LIVE_ROUND_NAMES = {
    4: ['ROUND OF 16', 'QUARTERFINAL', 'SEMIFINAL', 'FINAL'],
    3: ['QUARTERFINAL', 'SEMIFINAL', 'FINAL']
  };
  function liveRoundName(count, round) {
    const names = LIVE_ROUND_NAMES[count] || LIVE_ROUND_NAMES[3];
    return names[round] || 'MATCH';
  }
  function liveClock(sec) {
    const s = Math.max(0, Math.ceil(sec || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function liveEventHtml(e) {
    const goal = e.type === 'GOAL';
    const C0 = RD.C, m0 = C0 && C0.match, o0 = m0 && m0.opponents ? m0.opponents[m0.round] : null;
    const tm = e.team === 1 ? (o0 ? o0.name : '') : C0.org;
    const nm = n => who(n, tm);
    const label = goal ? 'GOAL' : e.type;
    const body = goal
      ? '<b class="who">' + nm(e.player) + '</b>' + (e.assist ? ' <span>assist ' + nm(e.assist) + '</span>' : '') + ' <b class="sc">' + e.score[0] + '–' + e.score[1] + '</b>'
      : nm(e.player) + ' ' + (e.type === 'SAVE' ? 'makes the save' : 'gets a shot away');
    const cell = '<div class="cell"><em>' + label + '</em><div>' + body + '</div></div>';
    const side = e.team === 1 ? 1 : 0;
    return '<div class="rd-live-event t' + side + (goal ? ' goal' : '') + '">' + (side ? '<span class="gap"></span>' : cell) + '<time>' + liveClock(e.clock) + '</time>' + (side ? cell : '<span class="gap"></span>') + '</div>';
  }
  function liveColors(C, opp) {
    const hues = name => { const t = (window.TEAMS || []).find(x => x.name === name) || { name, color: '' }; return window.teamHues ? window.teamHues(t) : [210, 30]; };
    const a = hues(C.org), b = hues(opp.name);
    const dist = Math.min(Math.abs(a[0] - b[0]), 360 - Math.abs(a[0] - b[0]));
    const bh = dist < 50 ? b[1] : b[0];
    const col = h => 'hsl(' + h + ' 82% 58%)';
    return '--home:' + col(a[0]) + ';--home-soft:hsl(' + a[0] + ' 82% 58% / .2);--away:' + col(bh) + ';--away-soft:hsl(' + bh + ' 82% 58% / .2);';
  }
  function liveBoxTable(rows, title, mvp) {
    return '<div class="rd-live-boxhead">' + esc(title) + '</div><table class="rd-live-box"><thead><tr><th>Player</th><th>G</th><th>A</th><th>Sv</th><th>Sh</th><th>Rtg</th></tr></thead><tbody>' +
      (rows || []).map(r => '<tr><td>' + who(r.name, title) + (mvp && mvp.name === r.name ? '<span class="mvp">MVP</span>' : '') + '</td><td>' + r.goals + '</td><td>' + r.assists + '</td><td>' + r.saves + '</td><td>' + r.shots + '</td><td>' + Number(r.rating || 0).toFixed(1) + '</td></tr>').join('') +
      '</tbody></table>';
  }
  function liveMomentsHtml(L) {
    const lines = (L.script || []).map((g, i) => {
      const goals = (g.events || []).filter(e => e.type === 'GOAL');
      const last = goals[goals.length - 1];
      if (!last) return '';
      const finalGame = i === (L.script || []).length - 1;
      const decisive = finalGame && ((g.win && last.team === 0) || (!g.win && last.team === 1));
      const verb = decisive ? ' scores the decider' : ' scores late';
      return '<div><b>G' + (i + 1) + '</b>' + who(last.player, last.team === 1 ? ((RD.C.match.opponents[RD.C.match.round] || {}).name || '') : RD.C.org) + verb + ', ' + liveClock(last.clock) + '.</div>';
    }).filter(Boolean).slice(-3);
    return lines.length ? '<div class="rd-live-moments">' + lines.join('') + '</div>' : '';
  }
  function liveBracketHtml(C, m, res, done) {
    const names = LIVE_ROUND_NAMES[m.opponents.length] || LIVE_ROUND_NAMES[3];
    const field = (m.field || []).slice();
    const team = name => field.find(t => t.name === name) || { name, seed: null };
    const firstOpp = m.opponents[0] ? m.opponents[0].name : 'TBD';
    const pairs = [[team(C.org), team(firstOpp)]];
    const rest = field.filter(t => t.name !== C.org && t.name !== firstOpp).sort((a, b) => (a.seed || 99) - (b.seed || 99));
    while (rest.length) {
      const a = rest.shift(), b = rest.pop();
      if (a) pairs.push([a, b || { name: 'TBD', seed: null }]);
    }
    const slotCount = r => Math.max(1, Math.floor((field.length || 8) / Math.pow(2, r + 1)));
    const row = t => '<div><b>' + esc(t.name) + '</b><em>' + (t.seed ? '#' + t.seed : '') + '</em></div>';
    const tbd = '<div><b>TBD</b><em></em></div><div><b>TBD</b><em></em></div>';
    const match = (r, i) => {
      if (r > m.round) return '<div class="rd-live-bmatch">' + tbd + '</div>';
      if (r === 0) {
        const pair = pairs[i];
        if (!pair) return '<div class="rd-live-bmatch">' + tbd + '</div>';
        const current = i === 0 && m.round === 0;
        const played = i === 0 ? (m.round > 0 ? m.results[0] : (m.round === 0 && done ? res : null)) : null;
        return '<div class="rd-live-bmatch ' + (current ? 'on' : '') + '">' + row(pair[0]) + row(pair[1]) +
          (played ? '<div class="rd-live-bscore"><span>' + played.score[0] + '–' + played.score[1] + '</span><em class="' + (played.won ? 'win' : 'loss') + '">' + (played.won ? 'W' : 'L') + '</em></div>' : '') +
        '</div>';
      }
      if (i !== 0) return '<div class="rd-live-bmatch">' + tbd + '</div>';
      const opp = m.opponents[r];
      if (!opp) return '<div class="rd-live-bmatch">' + tbd + '</div>';
      const current = r === m.round;
      const played = r < m.round ? m.results[r] : (current && done ? res : null);
      return '<div class="rd-live-bmatch ' + (current ? 'on' : '') + '">' + row(team(C.org)) + row(team(opp.name)) +
        (played ? '<div class="rd-live-bscore"><span>' + played.score[0] + '–' + played.score[1] + '</span><em class="' + (played.won ? 'win' : 'loss') + '">' + (played.won ? 'W' : 'L') + '</em></div>' : '') +
      '</div>';
    };
    return '<section class="rd-card"><div class="rd-card-h">BRACKET <span>Your run</span></div><div class="rd-live-bracket">' +
      names.map((name, r) => '<div class="rd-live-bround"><span>' + name + '</span>' +
        Array.from({ length: slotCount(r) }, (_, i) => match(r, i)).join('') +
      '</div>').join('') + '</div></section>';
  }
  function livePlayerBox(C, m, L, tab) {
    if (tab === 1) return L.box || [];
    const rows = {};
    ((m.results || []).length ? m.results : [{ box: L.box || [] }]).forEach(r => (r.box || []).forEach(p => {
      const row = rows[p.id] || (rows[p.id] = { id: p.id, name: p.name, goals: 0, assists: 0, saves: 0, shots: 0, rating: 0, n: 0 });
      row.goals += p.goals || 0; row.assists += p.assists || 0; row.saves += p.saves || 0; row.shots += p.shots || 0;
      row.rating += p.rating || 0; row.n++;
    }));
    return Object.values(rows).map(r => ({ ...r, rating: +(r.rating / Math.max(1, r.n)).toFixed(1) }));
  }
  function livePlayersHtml(C, m, L, done) {
    if (done && L.box) {
      const tab = Number.isInteger(L.playerTab) ? L.playerTab : 0;
      const tabs = '<div class="rd-live-boxtabs"><button class="' + (tab === 0 ? 'on' : '') + '" data-action="career" data-act="live-player" data-i="0">THIS EVENT</button>' +
        '<button class="' + (tab === 1 ? 'on' : '') + '" data-action="career" data-act="live-player" data-i="1">LAST SERIES</button></div>';
      return '<section class="rd-card"><div class="rd-card-h">YOUR PLAYERS</div>' + tabs + liveBoxTable(livePlayerBox(C, m, L, tab), C.org, null) + '</section>';
    }
    return '<section class="rd-card"><div class="rd-card-h">YOUR PLAYERS <span>Live</span></div><div class="rd-live-roster">' +
      (L.ourRoster || []).map(p => '<div><b>' + who(p.name) + '</b><em>' + Math.round(p.ovr) + ' OVR</em></div>').join('') +
      '</div><p class="rd-note" style="margin-top:10px">Series stats fill in when the series ends.</p></section>';
  }
  function liveFieldHtml(C, m) {
    let field = m.field && m.field.length ? m.field.slice() : [{ name: C.org, rating: teamRating(C.players.filter(p => p.starter)) }].concat(m.opponents.map(o => ({ name: o.name, rating: o.rating })));
    const total = field.length;
    field = field.sort((a, b) => b.rating - a.rating).slice(0, 8);
    return '<section class="rd-card"><div class="rd-card-h">THE FIELD <span>' + total + ' teams</span></div><div class="rd-live-field">' +
      field.map(t => '<div class="rd-live-fieldrow">' + crest(t.name, 22) + '<b>' + esc(t.name) + '</b><em>' + Math.round(t.rating) + '</em></div>').join('') +
      '</div></section>';
  }

  function livePillsHtml(L, done, res) {
    return Array.from({ length: L.bo || 5 }, (_, i) => {
      const g = done ? ((res && res.games) || [])[i] : (L.games || [])[i];
      const active = !done && i === L.index;
      if (g) return '<span class="rd-live-pill done"><b>G' + (i + 1) + '</b>' + g.a + '–' + g.b + '</span>';
      return '<span class="rd-live-pill ' + (active ? 'on' : '') + '">G' + (i + 1) + '</span>';
    }).join('');
  }
  function liveFeedHtml(L) {
    return (L.feed || []).length ? L.feed.slice(0, 9).map(liveEventHtml).join('') : '<p class="rd-empty">Kickoff. The feed starts when the first chance lands.</p>';
  }
  function liveBoxSection(C, L, opp, res) {
    const gameBoxes = L.gameBoxes || [];
    const tab = Number.isInteger(L.boxTab) ? L.boxTab : -1;
    const chosen = tab >= 0 && gameBoxes[tab] ? gameBoxes[tab] : { box: L.box, oppBox: L.oppBox };
    const tabs = '<div class="rd-live-boxtabs"><button class="' + (tab < 0 ? 'on' : '') + '" data-action="career" data-act="live-box" data-i="-1">SERIES</button>' +
      ((res && res.games) || []).map((g, i) => '<button class="' + (tab === i ? 'on' : '') + '" data-action="career" data-act="live-box" data-i="' + i + '">G' + (i + 1) + ' ' + g.a + '–' + g.b + '</button>').join('') +
      '</div>';
    return '<section class="rd-card"><div class="rd-card-h">BOX SCORE <span>' + (tab < 0 ? 'Series' : 'Game ' + (tab + 1)) + '</span></div>' + tabs + liveBoxTable(chosen.box, C.org, tab < 0 && res.won ? res.mvp : null) + liveBoxTable(chosen.oppBox, opp.name, tab < 0 && !res.won ? res.mvp : null) + liveMomentsHtml(L) + '</section>';
  }

  function liveHtml() {
    const C = RD.C;
    const m = C && C.match;
    const L = m && m.live;
    if (!L) return '<div class="rd-page"><p class="rd-empty">No live series. Open the matchday to start one.</p><button class="rd-btn" data-action="career" data-act="go" data-view="matchday">MATCHDAY</button></div>';
    const ev = C.events.find(e => e.id === m.eventId);
    const opp = m.opponents[m.round];
    if (!ev || !opp) return '<div class="rd-page"><p class="rd-empty">This event is no longer available.</p></div>';
    const done = !!L.done;
    const res = L.result || { score: [L.a, L.b], games: L.games, box: L.box, oppBox: L.oppBox, mvp: null, won: L.a > L.b };
    const score = done ? res.score : L.score;
    const type = ev.type === 'worlds' ? 'WORLD CHAMPIONSHIP' : ev.type === 'major' ? 'MAJOR' : ev.type === 'regional' ? 'REGIONAL' : ev.type === 'inv' ? 'INVITATIONAL' : 'CUP';
    const round = liveRoundName(m.opponents.length, m.round);
    const roster = (L.ourRoster || []).map(p => who(p.name)).join(' · ');
    const oppRoster = (L.oppRoster || []).map(p => who(p.name, opp.name)).join(' · ');
    const gameLabel = done ? 'MATCH CENTER' : 'GAME ' + (L.index + 1);
    const clock = done ? '=' : liveClock(L.clock);
    const controls = '<div class="rd-live-controls">' +
      (done ? '' : '<button class="rd-btn ghost small" data-action="career" data-act="live-pause">' + (L.paused ? 'RESUME' : 'PAUSE') + '</button>' +
        [1, 2, 4].map(s => '<button class="rd-live-speed ' + (L.speed === s ? 'on' : '') + '" data-action="career" data-act="live-speed" data-speed="' + s + '">' + s + '×</button>').join('') +
        '<button class="rd-btn ghost small" data-action="career" data-act="live-skip">SKIP SERIES</button>') +
      '<button class="rd-btn ghost small" data-action="career" data-act="live-sim-end">SIM TO END</button>' +
      (done ? '<button class="rd-btn primary" data-action="career" data-act="live-continue">CONTINUE</button>' : '') +
    '</div>';
    const pills = livePillsHtml(L, done, res);
    const feed = '<div class="rd-live-feed" data-live-feed>' + liveFeedHtml(L) + '</div>';
    const finalWin = !!res.won;
    const clean = res.score[0] === 0 || res.score[1] === 0;
    const verdict = finalWin ? (clean ? 'A CLEAN SWEEP' : 'SERIES CLOSED OUT') : (clean ? 'SWEPT AWAY' : 'SERIES LOST');
    const result = '<div class="rd-live-result ' + (finalWin ? 'win' : 'loss') + '"><div class="rd-live-result-head"><b>' + esc(C.org) + (finalWin ? ' TAKE THE SERIES' : ' ARE OUT') + '</b><span>' + verdict + '</span></div>' +
      '<p>' + (finalWin ? 'Your team closes it out with room to spare.' : 'The run ends here. The next event is on the calendar.') + '</p>' +
      '<div class="rd-live-mvp">Player of the series: <b>' + (res.mvp ? who(res.mvp.name, res.won ? C.org : opp.name) : '—') + '</b></div>' +
      '<div class="rd-live-advance">' + (finalWin ? (m.round + 1 < m.opponents.length ? 'THROUGH TO THE NEXT ROUND' : 'CHAMPIONS') : 'OUT OF THE EVENT') + '</div></div>';
    const board = '<section class="rd-live-match">' +
      '<div class="rd-live-round"><span>' + round + ' · BEST OF ' + (L.bo || 5) + '</span>' + (done ? '' : '<span class="live">● LIVE</span>') + '</div>' +
      '<div class="rd-live-board">' +
        '<div class="rd-live-team home">' + crest(C.org, 56) + '<div><b>' + esc(C.org) + '</b><small>' + roster + '</small></div></div>' +
        '<div class="rd-live-score"><span class="rd-live-game" data-live-game>' + gameLabel + '</span><div class="rd-live-nums"><b data-live-a>' + score[0] + '</b><span class="' + (done ? 'eq' : '') + '" data-live-clock>' + clock + '</span><b data-live-b>' + score[1] + '</b></div>' + (done ? '' : '<span class="rd-live-series" data-live-series>SERIES ' + L.a + '–' + L.b + '</span>') + '</div>' +
        '<div class="rd-live-team right">' + crest(opp.name, 56) + '<div><b>' + esc(opp.name) + '</b><small>' + oppRoster + '</small></div></div>' +
      '</div>' +
      '<div class="rd-live-pills" data-live-pills>' + pills + '</div>' +
      (done ? result : feed) +
    '</section>';
    const box = done ? liveBoxSection(C, L, opp, res) : '';
    return '<div class="rd-page live" style="' + liveColors(C, opp) + '">' +
      '<div class="rd-live-head"><span class="rd-live-slab">PLAYOFFS</span><div><h1 class="rd-h1">' + esc(ev.name) + '</h1></div><span class="rd-tag">' + type + '</span></div>' +
      controls +
      '<div class="rd-live-grid"><div class="rd-live-main">' + board + box + liveBracketHtml(C, m, res, done) + '</div>' +
      '<aside class="rd-live-side">' + livePlayersHtml(C, m, L, done) + liveFieldHtml(C, m) + '</aside></div>' +
    '</div>';
  }

  /* ------------------------------ review ------------------------------ */

  function reviewHtml() {
    const C = RD.C;
    const bankrupt = C.ended === 'bankrupt';
    const review = !bankrupt && RD.seasonReview ? RD.seasonReview() : null;
    const sacked = C.ended === 'sacked';
    return '<div class="rd-page review">' +
      '<div class="rd-resultbanner ' + (sacked || bankrupt ? 'loss' : 'win') + '"><span>Season ' + C.season + ' Review</span><b>' + (bankrupt ? 'Bankrupt' : sacked ? 'Sacked' : confidenceWord(C.board.confidence)) + '</b><small>' + esc(C.org) + '</small></div>' +
      (bankrupt ? '<section class="rd-card"><div class="rd-card-h">The bank called</div><p class="rd-note">The account closed below zero with no way back. The board has removed you from the club. Your career record remains in the history.</p></section>' : '') +
      (review ? '<section class="rd-card"><div class="rd-card-h">The board’s verdict</div>' +
        review.effects.map(e => '<div class="rd-kv"><span>' + esc(e.split(':')[0]) + '</span><b>' + esc(e.split(':')[1] || '') + '</b></div>').join('') +
        '<div class="rd-kv"><span>Classification bonus</span><b>' + money(review.prize) + '</b></div>' +
        (review.squadPrize ? '<div class="rd-kv"><span>Squad bonus</span><b>' + money(review.squadPrize) + '</b></div>' : '') +
        '<div class="rd-kv"><span>Next season budget</span><b>' + (review.budgetDelta >= 0 ? '+' : '') + Math.round((review.budgetDelta || 0) * 100) + '%</b></div>' +
        '<div class="rd-kv"><span>Confidence</span><b>' + review.conf + '/100</b></div></section>' : '') +
      '<section class="rd-card"><div class="rd-card-h">The season</div><div class="rd-statgrid">' +
        '<div><b>' + C.seasonStats.series + '</b><span>series</span></div><div><b>' + C.seasonStats.wins + '</b><span>wins</span></div><div><b>' + C.seasonStats.games + '</b><span>games</span></div><div><b>' + C.seasonStats.goals + '</b><span>goals</span></div><div><b>' + C.points + '</b><span>points</span></div><div><b>' + Math.round(C.board.confidence) + '</b><span>confidence</span></div>' +
      '</div></section>' +
      awardsHtml() +
      '<div class="rd-actions">' +
        '<button class="rd-btn ghost" data-action="career" data-act="go" data-view="legacy">Trophy cabinet</button>' +
        (C.ended
          ? '<button class="rd-btn primary big" data-action="career" data-act="new-career">Start a new career</button>'
          : '<button class="rd-btn primary big" data-action="career" data-act="advance-season">Start season ' + (C.season + 1) + '</button>') +
      '</div>' +
    '</div>';
  }

  function awardsHtml() {
    const C = RD.C;
    const rec = (archiveOf().seasons || []).find(s => s.season === C.season && s.club === C.org);
    if (!rec || (!rec.topScorer && !rec.topMvp)) return '';
    return '<section class="rd-card"><div class="rd-card-h">Season ' + rec.season + ' awards</div>' +
      (rec.topScorer ? '<div class="rd-kv"><span>Top scorer</span><b>' + who(rec.topScorer.name) + ' · ' + rec.topScorer.goals + ' goals</b></div>' : '') +
      (rec.topMvp ? '<div class="rd-kv"><span>Most MVPs</span><b>' + who(rec.topMvp.name) + ' · ' + rec.topMvp.mvp + '</b></div>' : '') +
      '<p class="rd-note">Computed from the box scores this season. Archived with the season record.</p></section>';
  }

  /* ------------------------------ legacy ------------------------------ */

  function placementLabel(p) {
    if (p == null) return '—';
    if (p === 1) return 'Champion';
    if (p === 2) return 'Runner-up';
    return ord(p);
  }

  function typeLabel(t) {
    return t === 'worlds' ? 'Worlds' : t === 'major' ? 'Major' : t === 'regional' ? 'Regional' : t === 'inv' ? 'Invitational' : 'Cup';
  }

  function legacyHtml() {
    const C = RD.C;
    const tot = careerTotals();
    const rows = seasonRows();
    const events = tot.events.slice().sort((a, b) => (b.season - a.season) || ((b.day || 0) - (a.day || 0)));
    const bySeason = {};
    events.forEach(r => { (bySeason[r.season] = bySeason[r.season] || []).push(r); });
    const cupSeasons = Object.keys(bySeason).map(Number).sort((a, b) => b - a).filter(s => bySeason[s].some(r => r.placement === 1));
    const kpis = [
      ['Trophies', String(tot.trophies), 'Events won'],
      ['Finals', String(tot.finals), 'Runner-up finishes'],
      ['Best finish', tot.best ? placementLabel(tot.best) : '—', 'Across all events'],
      ['Prize money', money(tot.prize), 'Recorded events'],
      ['Career win rate', tot.winRate == null ? '—' : tot.winRate + '%', tot.series ? tot.wins + ' of ' + tot.series + ' series' : 'No series yet']
    ];
    const cabinet = cupSeasons.length
      ? cupSeasons.map(s => '<div class="rd-trophyseason"><div class="rd-trophyhead"><b>Season ' + s + '</b><span>' + bySeason[s].filter(r => r.placement === 1).length + ' ' + (bySeason[s].filter(r => r.placement === 1).length === 1 ? 'trophy' : 'trophies') + '</span></div>' +
          '<div class="rd-trophygrid">' + bySeason[s].filter(r => r.placement === 1).map(r => '<div class="rd-trophy">' +
            '<span class="rd-trophycrest">' + crest(r.club || C.org, 34) + '</span>' +
            '<div><b>' + esc(r.name) + '</b><small>' + typeLabel(r.type) + ' · ' + money(r.prize || 0) + '</small></div>' +
            '<span class="rd-trophymark" aria-label="Trophy">★</span>' +
          '</div>').join('') + '</div></div>').join('')
      : '<p class="rd-empty">No trophies yet. Win a cup, a regional, a Major or Worlds and it lands here. Every season is kept, even after you leave the club.</p>';
    const table = rows.map(s => {
      const rate = s.series ? Math.round((s.wins || 0) / s.series * 100) : null;
      return '<tr class="' + (s.current ? 'current' : '') + '">' +
        '<td>S' + s.season + (s.current ? ' <em class="rd-nowtag">now</em>' : '') + '</td>' +
        '<td>' + esc(s.club || '—') + '</td>' +
        '<td>' + (s.best ? placementLabel(s.best) : '—') + '</td>' +
        '<td>' + (s.trophies || 0) + '</td>' +
        '<td>' + (s.series ? (s.wins || 0) + '–' + (s.series - (s.wins || 0)) : '—') + '</td>' +
        '<td>' + (rate == null ? '—' : rate + '%') + '</td>' +
        '<td>' + money(s.prize || 0) + '</td>' +
        '<td>' + (s.confidence == null ? '—' : Math.round(s.confidence)) + '</td>' +
        '<td>' + (s.boardGoal ? esc(s.boardGoal) + (s.goalMet === true ? ' <em class="ok">met</em>' : s.goalMet === false ? ' <em class="bad">missed</em>' : '') : '—') + '</td>' +
      '</tr>';
    }).join('');
    const resultRows = events.slice(0, 40).map(r => '<div class="rd-resultrow"><span>S' + r.season + ' · ' + typeLabel(r.type) + '</span><b>' + esc(r.name) + '</b><em class="' + (r.placement === 1 ? 'ok' : r.placement === 2 ? 'mid' : '') + '">' + placementLabel(r.placement) + '</em><small>' + money(r.prize || 0) + '</small></div>').join('');
    return '<div class="rd-page">' +
      '<button class="rd-back" data-action="career" data-act="go" data-view="hq">‹ HQ</button>' +
      '<div class="rd-pagehead"><div><h1 class="rd-h1">Legacy</h1><p class="rd-sub">' + esc(C.org) + ' · every season on record</p></div><div class="rd-rating"><b>' + tot.trophies + '</b><span>Trophies</span></div></div>' +
      '<div class="rd-legacykpis">' + kpis.map(([label, value, sub]) => '<div class="rd-kpi"><span>' + label + '</span><b>' + value + '</b><small>' + esc(sub) + '</small></div>').join('') + '</div>' +
      '<section class="rd-card"><div class="rd-card-h">Trophy cabinet <span>' + tot.trophies + ' of ' + tot.events.length + ' events</span></div><div class="rd-cabinet">' + cabinet + '</div></section>' +
      '<section class="rd-card"><div class="rd-card-h">Season by season <span>' + rows.length + ' season' + (rows.length === 1 ? '' : 's') + '</span></div>' +
        (rows.length ? '<div class="rd-scroll"><table class="rd-seasontable"><thead><tr><th>Season</th><th>Club</th><th>Best</th><th>Cups</th><th>Series</th><th>Win %</th><th>Prize</th><th>Conf.</th><th>Board goal</th></tr></thead><tbody>' + table + '</tbody></table></div>' : '<p class="rd-empty">No season finished yet.</p>') +
      '</section>' +
      '<section class="rd-card"><div class="rd-card-h">Every recorded result <span>' + tot.events.length + ' total</span></div>' +
        (resultRows ? resultRows : '<p class="rd-empty">No event finished yet. Play the next event on the calendar to start this list.</p>') +
      '</section>' +
    '</div>';
  }

  /* ------------------------------ boot ------------------------------ */

  RD.paint = paint;
  window.Career = { render: paint, action: el => RD.action(el) };
})();
