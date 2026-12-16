/* Tournaments page: every RLCS event we can source, with standings and results.
   Data comes from BLAST.tv (2021 onward) and Wikipedia (2016-2021 season finals).
   The page never invents a value: a missing field shows Unknown or a dash. */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var TEAM_BY_NAME = window.TEAM_BY_NAME || new Map();
  var BLAST = window.RL_TOURNAMENTS || { events: [] };
  var HIST = window.RLCS_HISTORY || { events: [] };

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var TODAY = new Date();
  var TODAY_T = new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate()).getTime();
  var EVENT_PAGE = document.body.classList.contains('tpx-eventpage');
  var PENDING_MATCH = '';

  /* ------------------------------ helpers ------------------------------ */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { return Number(v).toLocaleString('en-US'); }
  function has(v) { return typeof v === 'number' && isFinite(v); }
  function flag(code) {
    var c = String(code || '').toLowerCase();
    if (!/^[a-z]{2}$/.test(c)) return '';
    var cc = c.toUpperCase();
    if (typeof window.rtpFlagHtml === 'function') return window.rtpFlagHtml(c, 'tpx-flag');
    return '<span class="rtp-flag tpx-flag" role="img" aria-label="' + cc + '" title="' + cc + '">' + cc + '</span>';
  }
  function crest(name, size) {
    var t = TEAM_BY_NAME.get(name) || { name: name, short: String(name || '?').slice(0, 2), color: 'hsl(210 35% 42%)', real: true };
    try { return window.crestSvg ? window.crestSvg(t, size || 18) : ''; } catch (e) { return ''; }
  }
  function dateOnly(v) {
    var m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v || ''));
    return m ? m[1] : '';
  }
  function dayTime(v) {
    var s = dateOnly(v);
    if (!s) return NaN;
    var p = s.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getTime();
  }
  function fmtDay(v, withYear) {
    var t = dayTime(v);
    if (isNaN(t)) return 'Unknown';
    var d = new Date(t);
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + (withYear === false ? '' : ' ' + d.getFullYear());
  }
  function fmtWhen(at, date) {
    var d = at ? new Date(at) : null;
    if (d && !isNaN(d.getTime())) {
      try {
        return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
      } catch (e) {}
    }
    return fmtDay(date);
  }
  function fmtRange(start, end) {
    var a = dayTime(start), b = dayTime(end);
    if (isNaN(a) && isNaN(b)) return 'Unknown';
    if (isNaN(b) || end === start) return fmtDay(start);
    var da = new Date(a), db = new Date(b);
    if (da.getFullYear() !== db.getFullYear()) return fmtDay(start) + ' – ' + fmtDay(end);
    if (da.getMonth() !== db.getMonth()) return da.getDate() + ' ' + MONTHS[da.getMonth()] + ' – ' + fmtDay(end);
    return da.getDate() + '–' + fmtDay(end);
  }
  function parsePrize(v) {
    if (!v) return null;
    var m = String(v).replace(/,/g, '').match(/([\d.]+)/);
    if (!m) return null;
    var n = Number(m[1]);
    return isFinite(n) && n > 0 ? n : null;
  }
  function fmtMoney(n) {
    if (!has(n)) return 'Unknown';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(n % 1e3 === 0 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return '$' + num(n);
  }
  function seasonRank(s) {
    var t = String(s || '');
    if (/^RLCS\s*X$/i.test(t)) return 2020.5;
    var sm = /Season\s*(\d+)/i.exec(t);
    if (sm) return ({ 1: 2016.2, 2: 2016.8, 3: 2017.2, 4: 2017.7, 5: 2018.2, 6: 2018.8, 7: 2019.3, 8: 2019.8, 9: 2020.1 })[Number(sm[1])] || 2016;
    var ym = /(\d{4})/.exec(t);
    return ym ? Number(ym[1]) : 0;
  }
  function inferRegion(name) {
    var m = /\b(EU|NA|SAM|MENA|OCE|APAC|SSA)\b/.exec(String(name || ''));
    return m ? m[1] : '';
  }
  var TYPE_LABELS = {
    worlds: 'Worlds', major: 'Majors', international: 'International',
    regional: 'Regional', open: 'Opens & qualifiers', club: 'Club Championship', other: 'Other'
  };
  var TYPES = ['worlds', 'major', 'international', 'regional', 'open', 'club', 'other'];
  var OLD_TYPES = { Worlds: 'worlds', Major: 'major', International: 'international', Regional: 'regional', Open: 'open', Club: 'club', Other: 'other' };
  // Fallback rules for events without a type field (for example early seasons).
  function fallbackType(name) {
    var n = String(name || '');
    if (/^RLCS Season \d+ Finals?$/i.test(n)) return 'worlds';
    if (/world championship|\bworlds\b/i.test(n)) return 'worlds';
    if (/\bmajor\b/i.test(n)) return 'major';
    if (/esports world cup|kix-?off/i.test(n)) return 'international';
    if (/club (championship|league|open)/i.test(n)) return 'club';
    if (/\bopen\b|\bcup\b|qualifier|\blcq\b|last chance|tiebreak/i.test(n)) return 'open';
    if (/regional|invitational/i.test(n)) return 'regional';
    return 'other';
  }
  function typeKey(v) {
    var t = String(v || '').toLowerCase();
    if (TYPE_LABELS[t]) return t;
    return OLD_TYPES[v] || '';
  }
  function typeOf(e) {
    if (e && typeof e === 'object') {
      var k = typeKey(e.type);
      if (k) return k;
      return fallbackType(e.name);
    }
    return fallbackType(e);
  }
  function statusOf(e) {
    var s = dayTime(e.start), en = dayTime(e.end || e.start);
    if (isNaN(s)) return 'completed';
    if (TODAY_T < s) return 'upcoming';
    if (!isNaN(en) && TODAY_T > en) return 'completed';
    return 'live';
  }
  function hasResults(e) {
    if (e.placements && e.placements.length) return true;
    return e.matches.some(function (m) { return has(m.sa) && has(m.sb); });
  }
  function matchWinner(m) {
    if (!has(m.sa) || !has(m.sb)) return '';
    if (m.sa === m.sb) return '';
    return m.sa > m.sb ? 'a' : 'b';
  }
  function boNeed(type) {
    var n = parseInt(String(type || '').replace(/\D/g, ''), 10);
    return n > 1 ? Math.ceil(n / 2) : 3;
  }

  // BLAST publishes no in-game clock. So the page estimates one game at about
  // six minutes (goals add pauses), and the next game at about 2 minutes after
  // a score change. Without a seen score change, it falls back to 1 minute 30
  // seconds between games. The estimate resets every time the page sees a new
  // score.
  var GAME_LEN_MS = 6 * 60000;
  var GAME_BREAK_MS = 2 * 60000;
  var GAME_BREAK_FALLBACK_MS = 90000;
  var SCORE_EST = {}; // match sid -> { key, at, seen }

  function scoreKey(m) {
    // A missing score and 0-0 are the same start of a series.
    var a = has(m.sa) ? m.sa : 0, b = has(m.sb) ? m.sb : 0;
    return a < b ? b + ':' + a : a + ':' + b;
  }

  function recordScore(m) {
    if (!m || !m.sid) return;
    var key = scoreKey(m);
    var now = Date.now();
    var rec = SCORE_EST[m.sid];
    // The first score of a match is a baseline, not a change.
    if (!rec) { SCORE_EST[m.sid] = { key: key, at: 0, seen: now }; return; }
    if (rec.key !== key) {
      // The score changed after the last look. A hidden tab stops checking, so
      // that look can be minutes old. Start the break there, not on return.
      SCORE_EST[m.sid] = { key: key, at: rec.seen, seen: now };
      return;
    }
    rec.seen = now;
  }

  // What the page can say about the game on screen, without inventing a clock.
  function gameEstimate(m) {
    var need = boNeed(m.type);
    var played = (has(m.sa) ? m.sa : 0) + (has(m.sb) ? m.sb : 0);
    var game = Math.min(played + 1, need * 2 - 1);
    var rec = SCORE_EST[m.sid];
    var start;
    if (rec && rec.at) {
      // A game just ended: the next one starts after a short break.
      start = rec.at + GAME_BREAK_MS;
    } else {
      var at = m.at ? new Date(m.at).getTime() : NaN;
      if (!isFinite(at)) return { game: game, phase: 'unknown', left: 0 };
      // No score change seen: count from the published series start.
      start = at + played * (GAME_LEN_MS + GAME_BREAK_FALLBACK_MS);
    }
    var end = start + GAME_LEN_MS;
    var now = Date.now();
    if (now < start) return { game: game, phase: 'soon', left: start - now };
    if (now < end) return { game: game, phase: 'run', left: end - now };
    return { game: game, phase: 'late', left: 0 };
  }

  function gameClockText(m) {
    var e = gameEstimate(m);
    if (e.phase === 'unknown') return 'Game ' + e.game + ' · clock unknown';
    if (e.phase === 'soon') return 'Game ' + e.game + ' starts in about ' + countdownText(e.left);
    if (e.phase === 'run') return 'Game ' + e.game + ' ends in about ' + countdownText(e.left);
    return 'Game ' + e.game + ' ending soon…';
  }

  // BLAST has no "in progress" flag, so use the series score and the start time.
  function matchState(m, ev) {
    var scored = has(m.sa) && has(m.sb);
    var need = boNeed(m.type);
    if (scored && (m.sa >= need || m.sb >= need)) return 'final';
    if (ev && ev.status === 'live') {
      if (scored) return 'live';
      var t = m.at ? new Date(m.at).getTime() : NaN;
      if (!isNaN(t)) {
        var mins = (Date.now() - t) / 60000;
        // From one minute after the start time a match counts as live, even at 0-0.
        if (mins >= 1 && mins <= 180) return 'live';
      }
    }
    return scored ? 'final' : 'scheduled';
  }

  // A match only needs score checks from 30 minutes before the start until 4 hours after.
  var SOON_MS = 30 * 60000;
  function matchNearNow(m) {
    if (!m || m.ph || !m.a || !m.b) return false;
    var t = m.at ? new Date(m.at).getTime() : NaN;
    if (!isFinite(t)) {
      // No start time: treat a match dated today as active.
      var d = dayTime(m.date);
      return !isNaN(d) && d === TODAY_T;
    }
    var now = Date.now();
    return t <= now + SOON_MS && t >= now - 4 * 3600000;
  }

  /* ------------------------------ data ------------------------------ */
  function sidFor(stage, name) {
    var raw = String(stage || '') + '|' + String(name || '');
    var base = raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 56) || 'match';
    var h = 2166136261;
    for (var i = 0; i < raw.length; i++) { h ^= raw.charCodeAt(i); h = Math.imul(h, 16777619); }
    return base + '-' + (h >>> 0).toString(36);
  }

  function normMatch(m) {
    return {
      stage: m.stage || '',
      name: m.name || '',
      sid: m.sid || sidFor(m.stage, m.name),
      type: m.type || '',
      date: dateOnly(m.date),
      at: m.at || '',
      a: m.a || '',
      b: m.b || '',
      sa: has(m.sa) ? m.sa : null,
      sb: has(m.sb) ? m.sb : null,
      winner: m.winner || matchWinner(m),
      mid: m.mid || '',
      tidA: m.tidA || '',
      tidB: m.tidB || '',
      pa: !!m.pa,
      pb: !!m.pb
    };
  }

  function normEvent(e, src) {
    var ev = {
      id: e.id || '',
      name: e.name || 'Unknown event',
      season: e.season || ((/(\d{4})/.exec(String(e.name || '')) || [])[1] || 'Unknown'),
      start: dateOnly(e.start),
      end: dateOnly(e.end || e.start),
      region: e.region || inferRegion(e.name) || 'Global',
      location: e.location || '',
      prize: e.prize || null,
      teams: has(e.teams) ? e.teams : (e.teamList && e.teamList.length ? e.teamList.length : null),
      champion: e.champion || null,
      runnerUp: e.runnerUp || null,
      placements: Array.isArray(e.placements) ? e.placements : [],
      stages: Array.isArray(e.stages) ? e.stages : [],
      teamList: Array.isArray(e.teamList) ? e.teamList : [],
      standings: Array.isArray(e.standings) ? e.standings : [],
      matches: (Array.isArray(e.matches) ? e.matches : []).map(normMatch),
      source: e.source || '',
      src: src
    };
    // Type from the data file (worlds, major, ...). Early seasons fall back to the name.
    ev.type = typeOf(e);
    ev.typeLabel = (e && e.typeLabel) ? String(e.typeLabel) : (TYPE_LABELS[ev.type] || 'Other');
    // Always derive the status from the dates, so a stale data file cannot show "Live now" forever.
    ev.status = statusOf(ev);
    return ev;
  }

  var EVENTS = [];
  (BLAST.events || []).forEach(function (e) { EVENTS.push(normEvent(e, 'blast')); });
  (HIST.events || []).forEach(function (e) { EVENTS.push(normEvent(e, 'wiki')); });
  EVENTS = EVENTS.filter(function (e) { return e.name && e.name !== 'Unknown event'; });
  EVENTS.sort(function (a, b) {
    var ta = dayTime(a.start), tb = dayTime(b.start);
    if (isNaN(ta) && isNaN(tb)) return a.name.localeCompare(b.name);
    if (isNaN(ta)) return 1;
    if (isNaN(tb)) return -1;
    return tb - ta || a.name.localeCompare(b.name);
  });

  var SEASONS = [];
  (function () {
    var seen = {};
    EVENTS.forEach(function (e) {
      var k = String(e.season);
      if (!seen[k]) { seen[k] = 0; SEASONS.push(k); }
      seen[k]++;
    });
    SEASONS.sort(function (a, b) { return seasonRank(b) - seasonRank(a); });
  })();
  var REGIONS = [];
  (function () {
    var seen = {};
    EVENTS.forEach(function (e) { seen[e.region] = (seen[e.region] || 0) + 1; });
    REGIONS = Object.keys(seen).sort(function (a, b) {
      if (a === 'Global') return -1;
      if (b === 'Global') return 1;
      return seen[b] - seen[a] || a.localeCompare(b);
    }).map(function (k) { return { id: k, n: seen[k] }; });
  })();

  /* ------------------------------ state ------------------------------ */
  var state = {
    q: '', season: 'all', region: 'all', type: 'all',
    sort: 'date', dir: -1, view: 'events',
    open: null, tab: 'overview', stage: 0, trigger: null, updated: 0
  };

  /* ---------------- shared state: URL, spoilers ---------------- */
  var SPOILER_KEY = 'rtp-tpx-spoiler';
  var REVEAL_KEY = 'rtp-tpx-revealed-v1';
  var URL_TIMER = null;
  var HISTORY_GUARD = false;
  var REVEALED = {};
  /* Spoilers start hidden. A stored '0' means the reader chose to show them. */
  state.spoiler = true;
  state.champReveal = false;
  try {
    if (window.localStorage.getItem(SPOILER_KEY) === '0') state.spoiler = false;
    var storedReveal = JSON.parse(window.localStorage.getItem(REVEAL_KEY) || '{}');
    if (storedReveal && typeof storedReveal === 'object') REVEALED = storedReveal;
  } catch (e) { state.spoiler = true; }

  function hideScores() { return !!state.spoiler; }
  function saveRevealed() {
    try {
      var ids = Object.keys(REVEALED);
      if (ids.length > 300) ids.slice(0, ids.length - 300).forEach(function (k) { delete REVEALED[k]; });
      window.localStorage.setItem(REVEAL_KEY, JSON.stringify(REVEALED));
    } catch (e) {}
  }
  /* True when this event's winner and scores must stay hidden. */
  function spoilersOn(ev) {
    return hideScores() && !(ev && REVEALED[ev.id]);
  }
  function revealEvent(id) {
    if (!id) return;
    REVEALED[id] = 1;
    saveRevealed();
    var ev = EVENTS.find(function (x) { return x.id === id; });
    render();
    if (state.open) renderDrawer(ev || EVENTS.find(function (x) { return x.id === state.open; }));
    if (MATCH_VIEW) {
      syncMatchHeader(MATCH_VIEW.ev, MATCH_VIEW.m);
      loadMatchStats(MATCH_VIEW.ev, MATCH_VIEW.m);
    }
  }

  // Renamed orgs count as one club in the champions ranking.
  function canonTeam(name) {
    var t = name ? TEAM_BY_NAME.get(name) : null;
    return t ? t.name : String(name || '');
  }

  function readUrlState() {
    var p;
    try { p = new URLSearchParams(window.location.search); } catch (e) { return; }
    state.q = ''; state.season = 'all'; state.region = 'all'; state.type = 'all';
    state.sort = 'date'; state.dir = -1; state.view = 'events';
    if (p.has('q')) state.q = String(p.get('q') || '').slice(0, 80);
    var s = p.get('season');
    if (s && SEASONS.indexOf(s) !== -1) state.season = s;
    var r = p.get('region');
    if (r && (r === 'all' || REGIONS.some(function (x) { return x.id === r; }))) state.region = r;
    var t = p.get('type');
    var tk = t && t !== 'all' ? typeKey(t) : '';
    if (tk) state.type = tk;
    var k = p.get('sort');
    if (k && ['date', 'name', 'teams', 'prize'].indexOf(k) !== -1) state.sort = k;
    if (p.get('dir') === '1') state.dir = 1;
    else if (p.get('dir') === '-1') state.dir = -1;
    if (p.get('view') === 'champions') state.view = 'champions';
  }

  function writeUrl(now) {
    if (EVENT_PAGE || state.open || !window.history || !history.replaceState) return;
    if (URL_TIMER) { clearTimeout(URL_TIMER); URL_TIMER = null; }
    if (!now) { URL_TIMER = setTimeout(function () { URL_TIMER = null; writeUrl(true); }, 320); return; }
    var p = new URLSearchParams();
    if (state.q.trim()) p.set('q', state.q.trim());
    if (state.season !== 'all') p.set('season', state.season);
    if (state.region !== 'all') p.set('region', state.region);
    if (state.type !== 'all') p.set('type', state.type);
    if (state.sort !== 'date' || state.dir !== -1) { p.set('sort', state.sort); p.set('dir', String(state.dir)); }
    if (state.view === 'champions') p.set('view', 'champions');
    var qs = p.toString();
    try { history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '')); } catch (e) {}
  }

  function clearFilters() {
    state.q = ''; state.season = 'all'; state.region = 'all'; state.type = 'all';
    state.sort = 'date'; state.dir = -1;
    var s = $('#tpxSearch');
    if (s) s.value = '';
    renderSeasons();
    render();
    writeUrl(true);
  }

  function paintSpoiler() {
    var b = $('#tpxSpoiler');
    if (b) {
      b.classList.toggle('on', hideScores());
      b.setAttribute('aria-pressed', hideScores() ? 'true' : 'false');
      b.textContent = hideScores() ? 'Spoilers hidden' : 'Hide spoilers';
      b.title = hideScores() ? 'Winners and scores are hidden. Click to show them.' : 'Hide winners and every series and game score.';
    }
    var pill = $('#tpxSpoilPill');
    if (pill) { pill.hidden = !hideScores(); pill.textContent = 'Spoilers hidden'; }
    document.body.classList.toggle('tpx-hide-scores', hideScores());
  }

  function setSpoiler(v) {
    state.spoiler = !!v;
    /* Turning spoilers back on covers every result again. */
    if (state.spoiler) { REVEALED = {}; saveRevealed(); state.champReveal = false; }
    try { window.localStorage.setItem(SPOILER_KEY, state.spoiler ? '1' : '0'); } catch (e) {}
    paintSpoiler();
    render();
    if (state.open) {
      var ev = EVENTS.find(function (x) { return x.id === state.open; });
      if (ev) renderDrawer(ev);
    }
    if (MATCH_VIEW) {
      var mv = MATCH_VIEW;
      syncMatchHeader(mv.ev, mv.m);
      loadMatchStats(mv.ev, mv.m);
    }
  }

  /* ------------------------------ KPIs ------------------------------ */
  function renderKpis() {
    var matches = 0, prize = 0, anyPrize = false;
    EVENTS.forEach(function (e) {
      matches += e.matches.filter(function (m) { return has(m.sa) && has(m.sb); }).length;
      var p = parsePrize(e.prize);
      if (p) { prize += p; anyPrize = true; }
    });
    $('#tpxKpiEvents').textContent = num(EVENTS.length);
    $('#tpxKpiSeasons').textContent = num(SEASONS.length);
    $('#tpxKpiMatches').textContent = num(matches);
    $('#tpxKpiPrize').textContent = anyPrize ? fmtMoney(prize) : 'Unknown';
  }

  /* ------------------------------ upcoming ------------------------------ */
  function renderUpcoming() {
    var up = EVENTS.filter(function (e) { return e.status === 'upcoming' || e.status === 'live'; })
      .sort(function (a, b) { return (dayTime(a.start) || 0) - (dayTime(b.start) || 0); });
    var wrap = $('#tpxUpcoming');
    wrap.hidden = false;
    if (!up.length) {
      $('#tpxUpCount').textContent = '0 events';
      $('#tpxUpRail').innerHTML = '<p class="tpx-upempty">No future events are published yet. The daily data check adds new BLAST events when they are announced.</p>';
      return;
    }
    $('#tpxUpCount').textContent = up.length + (up.length === 1 ? ' event' : ' events');
    $('#tpxUpRail').innerHTML = up.slice(0, 14).map(function (e) {
      var t = dayTime(e.start);
      var days = isNaN(t) ? NaN : Math.ceil((t - TODAY_T) / 86400000);
      var liveNow = e.status === 'live' && hasLiveMatch(e);
      var when = liveNow ? 'Live now' : isNaN(days) ? 'Date unknown' : days <= 0 ? 'Today' : 'In ' + days + (days === 1 ? ' day' : ' days');
      return '<button type="button" class="tpx-upcard' + (liveNow ? ' live' : '') + '" data-open="' + esc(e.id) + '">' +
        '<div class="tpx-upwhen">' + (liveNow ? '<span class="tpx-live">Live</span>' : esc(when)) + '</div>' +
        '<div class="tpx-upname">' + esc(e.name) + '</div>' +
        '<div class="tpx-upmeta">' + esc(fmtRange(e.start, e.end)) + '</div>' +
        '<div class="tpx-upfoot"><span class="tag">' + esc(e.region) + '</span>' +
        '<span>' + (has(e.teams) ? e.teams + ' teams' : 'Teams unknown') + '</span>' +
        '<span>' + (e.prize ? esc(e.prize) : 'Prize unknown') + '</span></div>' +
        '</button>';
    }).join('');
  }

  /* ------------------------------ filters ------------------------------ */
  function renderChips() {
    var regions = [{ id: 'all', label: 'All regions', n: EVENTS.length }].concat(REGIONS.map(function (r) {
      return { id: r.id, label: r.id, n: r.n };
    }));
    $('#tpxRegions').innerHTML = regions.map(function (r) {
      return '<button type="button" class="tpx-chip' + (state.region === r.id ? ' on' : '') + '" data-region="' + esc(r.id) + '" aria-pressed="' + (state.region === r.id ? 'true' : 'false') + '">' + esc(r.label) + ' <small>' + r.n + '</small></button>';
    }).join('');
    var counts = {};
    EVENTS.forEach(function (e) { var t = typeOf(e); counts[t] = (counts[t] || 0) + 1; });
    var types = [{ id: 'all', label: 'All types', n: EVENTS.length }].concat(TYPES.filter(function (t) { return counts[t]; }).map(function (t) {
      return { id: t, label: TYPE_LABELS[t] || t, n: counts[t] };
    }));
    $('#tpxTypes').innerHTML = types.map(function (t) {
      return '<button type="button" class="tpx-chip' + (state.type === t.id ? ' on' : '') + '" data-type="' + esc(t.id) + '" aria-pressed="' + (state.type === t.id ? 'true' : 'false') + '">' + esc(t.label) + ' <small>' + t.n + '</small></button>';
    }).join('');
  }

  function renderSeasons() {
    var sel = $('#tpxSeason');
    sel.innerHTML = '<option value="all">All seasons</option>' + SEASONS.map(function (s) {
      return '<option value="' + esc(s) + '">' + esc(s) + '</option>';
    }).join('');
    sel.value = SEASONS.indexOf(state.season) !== -1 ? state.season : 'all';
  }

  function matchesFilters(e) {
    if (state.season !== 'all' && String(e.season) !== state.season) return false;
    if (state.region !== 'all' && e.region !== state.region) return false;
    if (state.type !== 'all' && typeOf(e) !== state.type) return false;
    var q = state.q.trim().toLowerCase();
    if (!q) return true;
    var hay = [e.name, e.season, e.region, e.location];
    // Do not let the search box reveal a hidden winner.
    if (!hideScores()) hay.push(e.champion, e.runnerUp);
    hay = hay.concat(e.teamList.map(function (t) { return t.name; }));
    return hay.join(' ').toLowerCase().indexOf(q) !== -1;
  }

  function sortEvents(list) {
    return list.slice().sort(function (a, b) {
      var va, vb;
      switch (state.sort) {
        case 'name': va = a.name.toLowerCase(); vb = b.name.toLowerCase(); break;
        case 'teams': va = has(a.teams) ? a.teams : null; vb = has(b.teams) ? b.teams : null; break;
        case 'prize': va = parsePrize(a.prize); vb = parsePrize(b.prize); break;
        default:
          va = dayTime(a.start); vb = dayTime(b.start);
          if (isNaN(va)) va = null;
          if (isNaN(vb)) vb = null;
      }
      if (va == null && vb == null) return a.name.localeCompare(b.name);
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'string') return state.dir * va.localeCompare(vb) || a.name.localeCompare(b.name);
      return state.dir * (va - vb) || a.name.localeCompare(b.name);
    });
  }

  function filtered() { return sortEvents(EVENTS.filter(matchesFilters)); }

  /* ------------------------------ table ------------------------------ */
  function headCell(key, label, cls) {
    var on = state.sort === key;
    var sort = on ? (state.dir === -1 ? 'descending' : 'ascending') : 'none';
    return '<th scope="col" aria-sort="' + sort + '" class="' + (cls || '') + (on ? ' on' : '') + '">' +
      '<button type="button" data-sortkey="' + key + '">' + esc(label) + (on ? ' <span class="arrow" aria-hidden="true">' + (state.dir === -1 ? '▼' : '▲') + '</span>' : '') + '</button></th>';
  }

  function championCell(e) {
    if (!e.champion) return '<span class="unknown">—</span>';
    if (spoilersOn(e)) return '<span class="tpx-secret">Hidden</span>';
    return '<a class="tpx-teamcell tpx-champlink" href="' + esc(teamPageHref(e.champion)) + '">' + crest(e.champion, 16) + '<span>' + esc(e.champion) + '</span></a>';
  }

  function renderTable() {
    var rows = filtered();
    $('#tpxHead').innerHTML = '<tr><th scope="col" class="tpx-rank">#</th>' +
      headCell('name', 'Event', 'tpx-namecol') +
      '<th scope="col" class="tpx-seasoncol">Season</th>' +
      headCell('date', 'Dates', 'tpx-datecol') +
      '<th scope="col" class="tpx-regioncol">Region</th>' +
      headCell('teams', 'Teams', 'num tpx-teamscol') +
      headCell('prize', 'Prize', 'num tpx-prizecol') +
      '<th scope="col" class="tpx-champcol">Champion</th></tr>';
    $('#tpxBody').innerHTML = rows.map(function (e, i) {
      var liveNow = e.status === 'live' && hasLiveMatch(e);
      var hidden = spoilersOn(e);
      var sub = e.status === 'upcoming' ? 'Upcoming' : e.status === 'live' ? (liveNow ? 'Live now' : 'Match day') :
        (e.stages.length ? e.stages.length + (e.stages.length === 1 ? ' stage' : ' stages') : (hasResults(e) ? 'Final result' : 'No match data'));
      return '<tr data-open="' + esc(e.id) + '">' +
        '<td class="tpx-rank">' + (i + 1) + '</td>' +
        '<td class="tpx-namecol"><a class="tpx-evname" href="/tournament?id=' + encodeURIComponent(e.id) + '">' + esc(e.name) + (liveNow ? ' <span class="tpx-live">Live</span>' : '') + '</a><span class="tpx-evsub">' + esc(sub) + '</span>' +
        '<span class="tpx-evmore">' + esc(fmtRange(e.start, e.end)) + (e.champion && !hidden ? ' · ' + esc(e.champion) : '') + '</span></td>' +
        '<td class="tpx-seasoncol">' + esc(e.season) + '</td>' +
        '<td class="tpx-datecol">' + esc(fmtRange(e.start, e.end)) + '</td>' +
        '<td class="tpx-regioncol"><span class="tag">' + esc(e.region) + '</span></td>' +
        '<td class="num tpx-teamscol">' + (has(e.teams) ? e.teams : '<span class="unknown">—</span>') + '</td>' +
        '<td class="num tpx-prizecol">' + (e.prize ? esc(e.prize) : '<span class="unknown">—</span>') + '</td>' +
        '<td class="tpx-champcol">' + championCell(e) + '</td>' +
        '</tr>';
    }).join('');
    $('#tpxEmpty').hidden = rows.length > 0;
    $('#tpxCount').textContent = rows.length + ' of ' + EVENTS.length + ' events';
  }

  function renderView() {
    var champs = state.view === 'champions';
    var card = $('#tpxCard'), host = $('#tpxChamps');
    if (card) card.hidden = champs;
    if (host) host.hidden = !champs;
    $$('#tpxViews [data-view]').forEach(function (b) {
      var on = b.dataset.view === state.view;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

    function renderChampions() {
    var host = $('#tpxChamps');
    if (!host) return;
    if (hideScores() && !state.champReveal) {
      $('#tpxCount').textContent = 'Champions hidden';
      host.innerHTML = '<div class="tpx-champcover"><h2>Champions are hidden</h2>' +
        '<p>Spoilers are hidden, so the winners list stays covered. Reveal it only if you want to see every champion.</p>' +
        '<button type="button" class="rd-btn primary" data-reveal-all>Reveal champions</button></div>';
      return;
    }
    var list = EVENTS.filter(function (e) { return !!e.champion && matchesFilters(e); });

    var total = EVENTS.filter(function (e) { return !!e.champion; }).length;
    $('#tpxCount').textContent = list.length + ' of ' + total + ' decided events';
    if (!list.length) {
      host.innerHTML = '<div class="tpx-empty">' + (total ? 'No decided event matches those filters.' : 'No champions are published yet.') + '</div>';
      return;
    }
    var titles = {}, keys = [];
    list.forEach(function (e) {
      var key = canonTeam(e.champion) || e.champion;
      if (!titles[key]) { titles[key] = { name: key, n: 0 }; keys.push(key); }
      titles[key].n++;
    });
    keys.sort(function (a, b) { return titles[b].n - titles[a].n || a.localeCompare(b); });
    var bySeason = {};
    list.forEach(function (e) { (bySeason[e.season] = bySeason[e.season] || []).push(e); });
    var seasons = Object.keys(bySeason).sort(function (a, b) { return seasonRank(b) - seasonRank(a); });
    var top = keys.slice(0, 15);
    var max = titles[keys[0]].n;
    var rankHtml = top.map(function (k, i) {
      var t = titles[k];
      return '<li class="tpx-title-row">' +
        '<span class="tpx-title-rank">' + (i + 1) + '</span>' +
        '<span class="tpx-title-team"><a href="' + esc(teamPageHref(t.name)) + '">' + crest(t.name, 18) + '<span>' + esc(t.name) + '</span></a></span>' +
        '<span class="tpx-title-bar" aria-hidden="true"><i style="width:' + Math.max(4, Math.round(t.n / max * 100)) + '%"></i></span>' +
        '<b class="tpx-title-n">' + t.n + '</b></li>';
    }).join('');
    var seasonHtml = seasons.map(function (s) {
      var rows = bySeason[s].slice().sort(function (a, b) { return (dayTime(b.start) || 0) - (dayTime(a.start) || 0); });
      return '<section class="tpx-cseason"><h3 class="tpx-h3">' + esc(s) + ' <small>' + rows.length + (rows.length === 1 ? ' event' : ' events') + '</small></h3>' +
        '<div class="tpx-ctablewrap"><table class="tpx-stable tpx-ctable"><caption class="tpx-sr">' + esc(s) + ' events, champions and runners-up</caption><thead><tr><th scope="col">Event</th><th scope="col">Date</th><th scope="col">Champion</th><th scope="col">Runner-up</th><th scope="col">Region</th><th scope="col" class="num">Prize</th></tr></thead><tbody>' +
        rows.map(function (e) {
          return '<tr><td><a class="tpx-clink" href="/tournament?id=' + encodeURIComponent(e.id) + '">' + esc(e.name) + '</a></td>' +
            '<td>' + esc(fmtRange(e.start, e.end)) + '</td>' +
            '<td><span class="tpx-teamcell">' + crest(e.champion, 16) + '<a class="tpx-clink" href="' + esc(teamPageHref(e.champion)) + '">' + esc(e.champion) + '</a></span></td>' +
            '<td>' + (e.runnerUp ? '<span class="tpx-teamcell">' + crest(e.runnerUp, 16) + '<a class="tpx-clink" href="' + esc(teamPageHref(e.runnerUp)) + '">' + esc(e.runnerUp) + '</a></span>' : '<span class="unknown">—</span>') + '</td>' +
            '<td><span class="tag">' + esc(e.region) + '</span></td>' +
            '<td class="num">' + (e.prize ? esc(e.prize) : '<span class="unknown">—</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';
    }).join('');
    host.innerHTML = '<div class="tpx-champgrid">' +
      '<section class="tpx-champcard"><h2>Most titles</h2>' +
        '<p class="tpx-champnote">' + list.length + ' decided events · ' + keys.length + ' organisations. Renamed orgs are counted under their current name.</p>' +
        '<ol class="tpx-titles">' + rankHtml + '</ol>' +
        (keys.length > top.length ? '<p class="tpx-champnote">Showing the top ' + top.length + ' of ' + keys.length + '.</p>' : '') +
      '</section>' +
      '<div class="tpx-champseasons">' + seasonHtml + '</div></div>' + historyNoteHtml();
  }

  function render() {
    renderChips();
    renderView();
    if (state.view === 'champions') renderChampions();
    else renderTable();
  }

  /* ------------------------------ drawer ------------------------------ */
  function hasBracketSource(ev) {
    return ev.status !== 'completed' && ev.src === 'blast' && (ev.matches.length > 0 || ev.stages.length > 0 || ev.teamList.length > 0);
  }

  function openEvent(id) {
    var ev = EVENTS.find(function (e) { return e.id === id; });
    if (!ev) return;
    if (hasBracketSource(ev)) loadBrackets(ev);
    state.open = id;
    state.tab = 'overview';
    state.stage = 0;
    paintEventHead(ev);
    renderDrawer(ev);
    $('#tpxScrim').hidden = false;
    $('#tpxDrawer').hidden = false;
    document.body.classList.add('tpx-lock');
    var close = $('#tpxClose');
    if (close) close.focus({ preventScroll: true });
    openPendingMatch(ev);
  }
  function closeDrawer() {
    stopNextClock();
    if (EVENT_PAGE) { window.location.href = '/tournaments'; return; }
    state.open = null;
    $('#tpxScrim').hidden = true;
    $('#tpxDrawer').hidden = true;
    document.body.classList.remove('tpx-lock');
    if (state.trigger && document.contains(state.trigger)) state.trigger.focus();
    state.trigger = null;
  }
  function openEventById(id) { openEvent(id); }
  function goEvent(id) {
    if (!id) return;
    window.location.href = '/tournament?id=' + encodeURIComponent(id);
  }

  /* ------------------------------ next match banner ------------------------------ */
  var NEXT_TIMER = null;
  var NEXT_RETRY = null;
  var NEXT_LIVE_M = null;
  var REFRESH_TIMER = null;

  function teamPageHref(name) {
    var t = TEAM_BY_NAME.get(name);
    return '/team?name=' + encodeURIComponent(t ? t.name : name);
  }

  function teamLink(name, extra) {
    var text = name || 'TBD';
    if (!name) return esc(text);
    return '<a class="tpx-teamlink' + (extra ? ' ' + extra : '') + '" href="' + esc(teamPageHref(name)) + '">' + esc(text) + '</a>';
  }

  function matchTime(m) {
    if (m.at) {
      var t = new Date(m.at).getTime();
      if (isFinite(t)) return t;
    }
    var d = dayTime(m.date);
    if (!isNaN(d)) return d + 86399000; // a date without a time runs to the end of that day
    return NaN;
  }

  function bannerMatch(ev) {
    if (!ev || ev.status === 'completed') return null;
    var pool = ev.matches.filter(function (m) {
      return m && !m.ph && m.a && m.b && !m.pa && !m.pb;
    });
    var live = pool.filter(function (m) { return matchState(m, ev) === 'live'; }).sort(function (a, b) {
      var ta = matchTime(a), tb = matchTime(b);
      if (isNaN(ta) && isNaN(tb)) return 0;
      if (isNaN(ta)) return 1;
      if (isNaN(tb)) return -1;
      return ta - tb;
    });
    if (live.length) return { m: live[0], live: true };
    var now = Date.now();
    var scheduled = pool.filter(function (m) { return matchState(m, ev) === 'scheduled'; })
      .map(function (m, i) { return { m: m, t: matchTime(m), i: i }; })
      .sort(function (a, b) {
        if (isNaN(a.t) && isNaN(b.t)) return a.i - b.i;
        if (isNaN(a.t)) return 1;
        if (isNaN(b.t)) return -1;
        return a.t - b.t || a.i - b.i;
      });
    // Only a match that has not started yet, or started in the last 10 minutes, is "next".
    var next = scheduled.filter(function (x) { return isNaN(x.t) || x.t >= now - 10 * 60000; })[0];
    return next ? { m: next.m, live: false } : null;
  }

  function nextBanner(ev) {
    NEXT_LIVE_M = null;
    var pick = bannerMatch(ev);
    if (!pick) return '';
    var m = pick.m, live = pick.live;
    if (live) NEXT_LIVE_M = m;
    var idx = ev.matches.indexOf(m);
    var a = '<a class="tpx-next-team" data-team="' + esc(m.a) + '" href="' + esc(teamPageHref(m.a)) + '">' + crest(m.a, 18) + '<span>' + esc(m.a) + '</span></a>';
    var b = '<a class="tpx-next-team" data-team="' + esc(m.b) + '" href="' + esc(teamPageHref(m.b)) + '">' + crest(m.b, 18) + '<span>' + esc(m.b) + '</span></a>';
    var hide = spoilersOn(ev);
    var scored = !hide && live && (has(m.sa) || has(m.sb));
    var score = scored ? '<span class="tpx-next-score">' + (m.sa == null ? '–' : m.sa) + ' – ' + (m.sb == null ? '–' : m.sb) + '</span>' : '';
    var atMs = m.at ? new Date(m.at).getTime() : NaN;
    var stamp = !live && isFinite(atMs) ? atMs : NaN;
    var clock = live
      ? (hide ? '' : '<span class="tpx-next-clock" id="tpxNextClock" data-live="1">' + esc(gameClockText(m)) + '</span>')
      : (isFinite(stamp)
        ? '<span class="tpx-next-clock" id="tpxNextClock" data-at="' + stamp + '">Starts in ' + countdownText(stamp - Date.now()) + '</span>'
        : '<span class="tpx-next-clock" id="tpxNextClock">Start time unknown</span>');
    var when = live ? '' : fmtWhen(m.at, m.date);
    var sub = (when ? '<span>' + esc(when) + '</span>' : '') + clock;
    return '<div class="tpx-next' + (live ? ' live' : '') + '" id="tpxNext" role="region" aria-label="Next match" data-team-a="' + esc(m.a) + '" data-team-b="' + esc(m.b) + '">' +
      '<div class="tpx-next-rail"><span class="tpx-next-tag">' + (live ? 'LIVE NOW' : 'NEXT MATCH') + '</span>' +
        '<span class="tpx-next-round">' + esc(m.name || 'Match') + (m.type ? ' · ' + esc(m.type) : '') + '</span></div>' +
      '<div class="tpx-next-main"><div class="tpx-next-pair">' + a + '<span class="tpx-next-vs">vs</span>' + b + score + '</div>' +
        (sub ? '<div class="tpx-next-when">' + sub + '</div>' : '') + '</div>' +
      '<button type="button" class="tpx-next-open" data-next-open="' + idx + '">Match details</button>' +
      (live ? '<a class="tpx-next-watch" href="https://blast.tv/rl" target="_blank" rel="noopener">Watch on BLAST.tv ↗</a>' : '') +
      '</div>';
  }

  function stopNextClock() {
    if (NEXT_TIMER) { clearInterval(NEXT_TIMER); NEXT_TIMER = null; }
    if (NEXT_RETRY) { clearTimeout(NEXT_RETRY); NEXT_RETRY = null; }
  }

  function startNextClock() {
    stopNextClock();
    var el = $('#tpxNextClock');
    if (!el) return;
    if (NEXT_LIVE_M) {
      var liveTick = function () {
        if (!document.body.contains(el) || !NEXT_LIVE_M) { stopNextClock(); return; }
        var ev = state.open ? EVENTS.find(function (x) { return x.id === state.open; }) : null;
        if (!ev || matchState(NEXT_LIVE_M, ev) !== 'live') { rerenderNextBanner(); return; }
        el.textContent = gameClockText(NEXT_LIVE_M);
      };
      liveTick();
      NEXT_TIMER = setInterval(liveTick, 1000);
      return;
    }
    var at = Number(el.dataset.at);
    if (!isFinite(at) || !at) return;
    function tick() {
      if (!document.body.contains(el)) { stopNextClock(); return; }
      var left = at - Date.now();
      if (left <= 0) {
        el.textContent = 'Starting now';
        stopNextClock();
        // Work out the banner again, so it switches to live without a page reload.
        NEXT_RETRY = setTimeout(function () {
          NEXT_RETRY = null;
          if (document.body.contains(el)) rerenderNextBanner();
        }, 15000);
        return;
      }
      el.textContent = 'Starts in ' + countdownText(left);
    }
    tick();
    NEXT_TIMER = setInterval(tick, 1000);
  }

  function rerenderNextBanner() {
    stopNextClock();
    var ev = EVENTS.find(function (x) { return x.id === state.open; });
    if (!ev) return;
    var old = $('#tpxNext');
    if (!old) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = nextBanner(ev);
    var fresh = tmp.firstElementChild;
    if (!fresh) { old.remove(); return; }
    old.replaceWith(fresh);
    startNextClock();
  }

  /* Name a source by its real host: BLAST events, Liquipedia (hand-added 2027
     events), Wikipedia (early finals), rocketleague.com and Esports Earnings
     (Season 9 and RLCS X titles). */
  function sourceLabel(url) {
    var host = '';
    try { host = new URL(String(url), location.href).hostname.replace(/^www\./, ''); } catch (e) { host = ''; }
    if (!host) return 'Source';
    if (/(^|\.)wikipedia\.org$/i.test(host)) return 'Wikipedia';
    if (/(^|\.)liquipedia\.net$/i.test(host)) return 'Liquipedia';
    if (/(^|\.)rocketleague\.com$/i.test(host)) return 'Rocket League';
    if (/(^|\.)esportsearnings\.com$/i.test(host)) return 'Esports Earnings';
    if (/(^|\.)blast\.tv$/i.test(host)) return 'BLAST.tv';
    return host;
  }

  function sourceLink(ev) {
    if (!ev.source) return '';
    var href = String(ev.source);
    if (!/^https?:\/\//i.test(href)) return '';
    return '<a class="tpx-src" href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(sourceLabel(href)) + ' ↗</a>';
  }

  /* History coverage: what the early-seasons file covers, what it does not,
     and where it comes from. No champions or results are shown here. */
  function historyNoteHtml() {
    var note = HIST.coverageNote ? String(HIST.coverageNote) : '';
    var gaps = Array.isArray(HIST.gaps) ? HIST.gaps : [];
    var sources = Array.isArray(HIST.sources) ? HIST.sources : [];
    if (!note && !gaps.length && !sources.length) return '';
    var html = '<div class="tpx-note tpx-histnote" role="note" aria-label="History coverage"><b>History coverage.</b> ';
    if (HIST.coverage) html += esc(String(HIST.coverage)) + '. ';
    if (note) html += esc(note) + ' ';
    gaps.forEach(function (g) {
      if (!g) return;
      html += '<br><b>' + esc(g.season || 'Gap') + '</b>' + (g.dates ? ' (' + esc(g.dates) + ')' : '') + ': ' + esc(g.reason || '') + ' ';
    });
    if (sources.length) {
      html += '<br>Sources: ' + sources.map(function (s) {
        var url = s && s.url ? String(s.url) : '';
        var label = s && s.label ? String(s.label) : sourceLabel(url);
        if (!/^https?:\/\//i.test(url)) return esc(label);
        return '<a class="tpx-src" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + ' ↗</a>';
      }).join(' · ');
    }
    return html + '</div>';
  }

  function stagesWithRows(ev) {
    return ev.standings.filter(function (s) { return s && s.rows && s.rows.length; });
  }

  function renderOverview(ev) {
    var hidden = spoilersOn(ev);
    var hasOutcome = !!(ev.champion || ev.runnerUp);
    var rows = [
      ['Season', ev.season || 'Unknown'],
      ['Dates', fmtRange(ev.start, ev.end)],
      ['Region', ev.region || 'Unknown'],
      ['Location', ev.location || 'Unknown'],
      ['Teams', has(ev.teams) ? String(ev.teams) : 'Unknown'],
      ['Prize pool', ev.prize || 'Unknown'],
      ['Champion', hidden && hasOutcome ? 'Hidden' : (ev.champion || 'Unknown')],
      ['Runner-up', hidden && hasOutcome ? 'Hidden' : (ev.runnerUp || 'Unknown')]
    ];
    var html = '';
    if (hidden && hasOutcome) {
      html += '<div class="tpx-revealbox"><div><b>Results are hidden</b>' +
        '<p>Spoilers are on. The winner and scores for this event stay covered until you ask to see them.</p></div>' +
        '<button type="button" class="rd-btn primary" data-reveal-event="' + esc(ev.id) + '">Reveal winner</button></div>';
    }
    html += '<div class="tpx-kv">' + rows.map(function (r) {
      var isTeam = r[0] === 'Champion' || r[0] === 'Runner-up';
      var masked = r[1] === 'Hidden';
      var value = isTeam && !masked && r[1] !== 'Unknown' ? teamLink(r[1]) : esc(r[1]);
      return '<div><span>' + esc(r[0]) + '</span><b' + (r[1] === 'Unknown' ? ' class="unknown"' : masked ? ' class="tpx-secretval"' : '') + '>' + value + '</b></div>';
    }).join('') + '</div>';
    if (ev.stages.length) {
      html += '<h3 class="tpx-h3">Stages</h3><ul class="tpx-stagelist">' + ev.stages.map(function (s) {
        return '<li><b>' + esc(s.name || 'Stage') + '</b><span>' + esc(s.format || '') + '</span>' +
          (s.start ? '<small>' + esc(fmtRange(s.start, s.end || s.start)) + '</small>' : '') + '</li>';
      }).join('') + '</ul>';
    }
    if (!ev.matches.length && !ev.placements.length) {
      html += '<p class="tpx-note">' + (ev.status === 'upcoming'
        ? 'This event has not started. Matches, teams and results appear here when the source publishes them.'
        : 'No match data published for this event. Only the header facts are shown.') + '</p>';
    }
    html += '<div class="tpx-srcline">Source: ' + (sourceLink(ev) || 'Unknown') + '</div>';
    return html;
  }

  function renderStandings(ev) {
    var stages = stagesWithRows(ev);
    if (!stages.length) {
      return '<p class="tpx-emptybox">No group standings published for this event. Open the Bracket or Matches tab for its results.</p>';
    }
    if (state.stage >= stages.length) state.stage = 0;
    var sel = stages.length > 1 ? '<label class="tpx-stagesel">Stage <select id="tpxStageSel">' +
      stages.map(function (s, i) {
        return '<option value="' + i + '"' + (i === state.stage ? ' selected' : '') + '>' + esc(s.stage || 'Stage ' + (i + 1)) + '</option>';
      }).join('') + '</select></label>' : '';
    var st = stages[state.stage];
    var hide = spoilersOn(ev);
    var rows = st.rows.slice().sort(function (a, b) {
      /* While results are hidden, keep the table in alphabetical order so the order gives nothing away. */
      if (hide) return String(a.team).localeCompare(String(b.team));
      var da = (a.gw || 0) - (a.gl || 0), db = (b.gw || 0) - (b.gl || 0);
      return (b.w || 0) - (a.w || 0) || db - da || (b.gw || 0) - (a.gw || 0) || String(a.team).localeCompare(String(b.team));
    });
    return sel + '<table class="tpx-stable"><caption class="tpx-sr">' + esc(st.stage || 'Stage') + ' standings</caption><thead><tr><th scope="col">Team</th><th scope="col" class="num">W</th><th scope="col" class="num">L</th><th scope="col" class="num">Diff</th><th scope="col" class="num">Games</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var known = !hide && (has(r.gw) || has(r.gl));
        var gw = has(r.gw) ? r.gw : 0, gl = has(r.gl) ? r.gl : 0;
        var d = gw - gl;
        return '<tr><td><span class="tpx-teamcell">' + crest(r.team, 16) + '<span>' + teamLink(r.team) + '</span></span></td>' +
          '<td class="num">' + (!hide && has(r.w) ? r.w : '—') + '</td>' +
          '<td class="num">' + (!hide && has(r.l) ? r.l : '—') + '</td>' +
          '<td class="num">' + (known ? (d > 0 ? '+' + d : d) : '—') + '</td>' +
          '<td class="num tpx-games">' + (known ? gw + '–' + gl : '—') + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<p class="tpx-note">' + (hide ? 'Results are hidden. Reveal winner to see series records, or turn off “Spoilers hidden”.' : 'Series record, built from match scores. Ties are split by game difference.') + '</p>';
  }

  function roundInfo(name) {
    var n = String(name || '');
    var side = 'main';
    if (/grand final|decider/i.test(n)) side = 'final';
    else if (/\bLB\b|lower bracket/i.test(n)) side = 'lower';
    else if (/\bUB\b|upper bracket/i.test(n)) side = 'upper';
    var label;
    if (side === 'final') label = 'Grand Final';
    else {
      var rm = /round\s*(\d+)/i.exec(n);
      if (rm) label = 'Round ' + rm[1];
      else if (/quarter/i.test(n)) label = 'Quarter-finals';
      else if (/semi/i.test(n)) label = 'Semi-finals';
      else if (/prelim/i.test(n)) label = 'Preliminary final';
      else if (/qualifying/i.test(n)) label = 'Qualifying final';
      else if (/elimination/i.test(n)) label = 'Elimination final';
      else if (/3rd|third/i.test(n)) label = 'Third place';
      else if (/\bfinal\b/i.test(n)) label = 'Final';
      else label = 'Other matches';
    }
    return { side: side, label: label };
  }

  function bracketRounds(matches, hasSides, format) {
    var rounds = [], map = {};
    // Some 8-team single-elimination playoffs only label their matches "Match #1".
    // The order is always 4 quarter-finals, 2 semi-finals, then the final.
    var inferred = null;
    if (matches.length === 7 && /^single-elim-8/i.test(format || '') &&
        !matches.some(function (m) { return roundInfo(m.name).label !== 'Other matches'; })) {
      inferred = ['Quarter-finals', 'Quarter-finals', 'Quarter-finals', 'Quarter-finals', 'Semi-finals', 'Semi-finals', 'Final'];
    }
    matches.forEach(function (m, i) {
      var info = inferred ? { side: 'main', label: inferred[i] } : roundInfo(m.name);
      var side = info.side;
      if (hasSides && side === 'main' && /quarter|semi|final/i.test(m.name)) side = 'upper';
      var key = side + '|' + info.label;
      if (!map[key]) { map[key] = { side: side, label: info.label, min: i, matches: [] }; rounds.push(map[key]); }
      map[key].matches.push(m);
    });
    return rounds.sort(function (a, b) { return a.min - b.min; });
  }

  // One entry per team that is out: the match where it lost and that side of
  // the match. An upper-bracket loss only drops a team down, so it is skipped.
  function knockedOutTeams(matches, ev) {
    var last = {};
    matches.forEach(function (m, i) {
      if (m.ph || m.pa || m.pb || !m.a || !m.b) return;
      if (matchState(m, ev) !== 'final') return;
      var w = m.winner || matchWinner(m);
      if (!w) return;
      var side = roundInfo(m.name).side;
      var ts = m.at ? new Date(m.at).getTime() : NaN;
      var order = isFinite(ts) ? ts : i;
      [[m.a, w === 'a'], [m.b, w === 'b']].forEach(function (pair) {
        var prev = last[pair[0]];
        if (!prev || order >= prev.order) last[pair[0]] = { won: pair[1], side: side, order: order, m: m };
      });
    });
    var out = [];
    Object.keys(last).forEach(function (name) {
      var r = last[name];
      if (r.won || r.side === 'upper') return;
      out.push({ m: r.m, side: r.m.a === name ? 'a' : 'b' });
    });
    return out;
  }

  function isOutHere(out, m, side) {
    if (!out || !out.length) return false;
    for (var i = 0; i < out.length; i++) {
      if (out[i].m === m && out[i].side === side) return true;
    }
    return false;
  }

  function bracketMatch(m, ev, out) {
    var st = matchState(m, ev);
    var hide = spoilersOn(ev);
    var done = st === 'final';
    var live = st === 'live';
    var w = done && !hide ? (m.winner || matchWinner(m)) : '';
    var showScore = !hide && (done || (live && ((m.sa || 0) + (m.sb || 0) > 0)));
    var ph = !!m.ph;
    var tbdA = ph || m.pa || !m.a, tbdB = ph || m.pb || !m.b;
    var openable = !ph && !!m.a && !!m.b && !m.pa && !m.pb;
    var idx = openable ? ev.matches.indexOf(m) : -1;
    return '<div class="tpx-bmatch' + (ph ? ' tpx-bproj' : openable ? ' tpx-click' : '') + '"' + (openable ? ' data-m="' + idx + '" role="button" tabindex="0" aria-label="Open match details"' : '') + '>' +
      '<div class="tpx-bname">' + esc(m.name || 'Match') + (m.type ? ' <small>' + esc(m.type) + '</small>' : '') + (live ? ' <span class="tpx-mlive">LIVE</span>' : '') + '</div>' +
      '<div class="tpx-bteam' + (showScore && w === 'a' ? ' win' : '') + (tbdA ? ' tpx-tbd' : '') + (!tbdA && isOutHere(out, m, 'a') ? ' out' : '') + '"><span>' + (tbdA ? '' : crest(m.a, 14)) + esc(m.a || 'TBD') + '</span>' + (showScore ? '<b>' + m.sa + '</b>' : '') + '</div>' +
      '<div class="tpx-bteam' + (showScore && w === 'b' ? ' win' : '') + (tbdB ? ' tpx-tbd' : '') + (!tbdB && isOutHere(out, m, 'b') ? ' out' : '') + '"><span>' + (tbdB ? '' : crest(m.b, 14)) + esc(m.b || 'TBD') + '</span>' + (showScore ? '<b>' + m.sb + '</b>' : '') + '</div>' +
      (!done ? '<div class="tpx-bwhen">' + (ph ? 'To be decided' : (live ? 'Live now · ' : '') + esc(fmtWhen(m.at, m.date))) + '</div>' : '') +
      '</div>';
  }

  function placeholderSource(round, i) {
    var label = round.label;
    if (/round/i.test(label)) return 'Winner from ' + label + ' match ' + (i + 1);
    if (round.matches.length === 1) return 'Winner from ' + label;
    var one = label.replace(/s$/, '').replace(/-final$/i, '-Final');
    return 'Winner from ' + one + ' ' + (i + 1);
  }

  function placeholderRound(side, label, prev) {
    var count = Math.ceil(prev.matches.length / 2);
    var matches = [];
    for (var i = 0; i < count; i++) {
      matches.push({
        name: label,
        a: placeholderSource(prev, i * 2),
        b: placeholderSource(prev, i * 2 + 1),
        ph: true
      });
    }
    return { side: side, label: label, min: 1e6, matches: matches, ph: true };
  }

  function nextRoundLabel(side, prev, size) {
    if (size === 1) return side === 'lower' ? 'Lower Final' : side === 'upper' ? 'Upper Final' : 'Final';
    var num = /(\d+)/.exec(prev.label);
    if (num && /round/i.test(prev.label)) return 'Round ' + (Number(num[1]) + 1);
    if (size === 2) return 'Semi-finals';
    if (size === 4) return 'Quarter-finals';
    return 'Round ' + (num ? Number(num[1]) + 1 : 2);
  }

  // The feed only publishes rounds that have been drawn. Add the later rounds from the
  // results so far, with placeholder names instead of invented teams or dates.
  function completeBracket(rounds, ev, format) {
    if (ev.status === 'completed' || /no-final|round.?robin|swiss/i.test(format || '')) return rounds;
    if (rounds.every(function (r) { return r.label === 'Other matches'; })) return rounds;
    var hasSides = rounds.some(function (r) { return r.side === 'upper'; }) && rounds.some(function (r) { return r.side === 'lower'; });
    var groups = hasSides
      ? [rounds.filter(function (r) { return r.side === 'upper'; }), rounds.filter(function (r) { return r.side === 'lower'; })]
      : [rounds.slice()];
    var lastOf = [];
    groups.forEach(function (group, gi) {
      if (!group.length) { lastOf.push(null); return; }
      var side = hasSides ? (gi === 0 ? 'upper' : 'lower') : 'main';
      var last = group[group.length - 1];
      var guard = 0;
      while (last.matches.length > 1 && guard++ < 8) {
        var label = nextRoundLabel(side, last, Math.ceil(last.matches.length / 2));
        last = placeholderRound(side, label, last);
        rounds.push(last);
        group.push(last);
      }
      lastOf.push(last);
    });
    if (hasSides && lastOf[0] && lastOf[1] && lastOf[0].matches.length === 1 && lastOf[1].matches.length === 1 &&
        !rounds.some(function (r) { return r.side === 'final'; })) {
      rounds.push({
        side: 'final', label: 'Grand Final', min: 1e6, ph: true,
        matches: [{ name: 'Grand Final', a: placeholderSource(lastOf[0], 0), b: placeholderSource(lastOf[1], 0), ph: true }]
      });
    }
    return rounds;
  }

  function bracketColumns(rounds, ev, out) {
    return '<div class="tpx-bcols">' + rounds.map(function (r) {
      return '<div class="tpx-bcol"><div class="tpx-blabel">' + esc(r.label) + (r.ph ? ' <span class="tpx-bflag">Projected</span>' : '') + '</div>' + r.matches.map(function (m) { return bracketMatch(m, ev, out); }).join('') + '</div>';
    }).join('') + '</div>';
  }

  function sideSection(title, rounds, ev, out) {
    return '<section class="tpx-bside">' + (title ? '<h4>' + esc(title) + '</h4>' : '') + bracketColumns(rounds, ev, out) + '</section>';
  }

  function placementsTable(ev) {
    if (!ev.placements.length) return '';
    return '<table class="tpx-stable"><thead><tr><th>Place</th><th>Team</th></tr></thead><tbody>' +
      ev.placements.map(function (p) {
        return '<tr><td class="tpx-place">' + esc(p.place) + '</td><td><span class="tpx-teamcell">' + crest(p.team, 16) + '<span>' + teamLink(p.team) + '</span></span></td></tr>';
      }).join('') + '</tbody></table>';
  }

  // How far each team got, from the rounds in the bracket.
  function finishesTable(ev) {
    var P = window.RL_PLACEMENT;
    if (!P || !P.ofEvent) return '';
    var res = P.ofEvent(ev);
    if (!res.groups.length) return '';
    var rows = res.groups.map(function (g) {
      var teams = g.teams.map(function (name) {
        return '<span class="tpx-finish-team">' + crest(name, 16) + teamLink(name) + '</span>';
      }).join('');
      var round = [g.stage, g.round].filter(Boolean).join(' · ');
      return '<tr>' +
        '<td class="tpx-place">' + esc(g.label) + '</td>' +
        '<td><div class="tpx-finish-teams">' + teams + '</div></td>' +
        '<td class="tpx-finish-round">' + (round ? esc(round) : '—') + '</td>' +
        '</tr>';
    }).join('');
    return '<section class="tpx-bstage tpx-finishes"><h3 class="tpx-h3">Finishes</h3>' +
      '<p class="tpx-note">Each band comes from the round a team went out in. A team that is still in the bracket has no band.</p>' +
      '<div class="table-wrap"><table class="tpx-stable tpx-ftable"><thead><tr><th>Finish</th><th>Teams</th><th>Round</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '</section>';
  }

  function renderBracket(ev) {
    if (!ev.matches.length) {
      var p = placementsTable(ev);
      return p ? '<p class="tpx-note">Only the published placements are known for this event.</p>' + p
        : '<p class="tpx-emptybox">No bracket data published for this event.</p>';
    }
    var tableStages = {};
    ev.standings.forEach(function (s) { tableStages[s.stage] = true; });
    var formats = {};
    ev.stages.forEach(function (s) { formats[s.name] = s.format || ''; });
    var stages = {};
    ev.matches.forEach(function (m) {
      var name = m.stage || 'Results';
      if (tableStages[name] || /swiss|round.?robin/i.test(formats[name] || '') || /tiebreak/i.test(name)) return;
      (stages[name] = stages[name] || []).push(m);
    });
    var order = (ev.stages || []).map(function (s) { return s.name; }).filter(function (n) { return stages[n]; });
    Object.keys(stages).forEach(function (n) { if (order.indexOf(n) === -1) order.push(n); });
    if (!order.length) {
      return '<p class="tpx-emptybox">This event uses group tables, not a knockout bracket. Open the Standings tab.</p>';
    }
    var hideBracket = spoilersOn(ev);
    return order.map(function (stageName) {
      var rounds = completeBracket(bracketRounds(stages[stageName], stageHasSides(stages[stageName]), formats[stageName]), ev, formats[stageName]);
      var projected = rounds.some(function (r) { return r.ph; });
      var hasSides = rounds.some(function (r) { return r.side === 'upper'; }) && rounds.some(function (r) { return r.side === 'lower'; });
      /* Crossed-out teams give the winner away, so hide them while spoilers are on. */
      var out = hideBracket ? [] : knockedOutTeams(stages[stageName], ev);
      var anyOut = out.length > 0;
      var html = '';
      if (hasSides) {
        var upper = rounds.filter(function (r) { return r.side === 'upper'; });
        var lower = rounds.filter(function (r) { return r.side === 'lower'; });
        var main = rounds.filter(function (r) { return r.side === 'main'; });
        var finals = rounds.filter(function (r) { return r.side === 'final'; });
        html = '<div class="tpx-bgrid">' +
          (upper.length ? '<section class="tpx-brow tpx-bupper"><h4>Upper bracket</h4>' + bracketColumns(upper, ev, out) + '</section>' : '') +
          (lower.length ? '<section class="tpx-brow tpx-blower"><h4>Lower bracket</h4>' + bracketColumns(lower, ev, out) + '</section>' : '') +
          (finals.length ? '<section class="tpx-brow tpx-bfinal"><h4>Grand Final</h4>' + bracketColumns(finals, ev, out) + '</section>' : '') +
          '</div>' +
          (main.length ? sideSection('Other matches', main, ev, null) : '');
      } else {
        html += sideSection('', rounds, ev, out);
      }
      var unnamed = rounds.every(function (r) { return r.label === 'Other matches'; });
      return '<div class="tpx-bstage"><h3 class="tpx-h3">' + esc(stageName) +
        (formats[stageName] ? ' <small>' + esc(formats[stageName]) + '</small>' : '') + '</h3>' +
        (unnamed ? '<p class="tpx-note">The source does not publish round names for this stage, so the matches are shown in order.</p>' : '') +
        (rounds.length > 2 ? '<p class="tpx-bhint">Scroll sideways to see the later rounds.</p>' : '') +
        (anyOut ? '<p class="tpx-bhint">Crossed-out teams are knocked out of this event.</p>' : '') +
        '<div class="tpx-bscroll">' + html + '</div>' +
        (projected ? '<p class="tpx-note">The later rounds are projected from the published results. The source has not scheduled them yet, so they show where each team will come from.</p>' : '') +
        '</div>';
    }).join('') + (spoilersOn(ev) ? '' : finishesTable(ev));
  }

  function stageHasSides(matches) {
    return matches.some(function (m) { return /\bUB\b|\bLB\b|upper bracket|lower bracket/i.test(m.name || ''); });
  }

  function timeText(at) {
    var d = at ? new Date(at) : null;
    if (!d || isNaN(d.getTime())) return '';
    try { return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }

  function matchDateKey(m) {
    // Use the local date of the start time, so a late match stays on the right day.
    var d = m.at ? new Date(m.at) : null;
    if (d && !isNaN(d.getTime())) {
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    if (m.date && /^\d{4}-\d{2}-\d{2}/.test(m.date)) return m.date.slice(0, 10);
    return '';
  }

  // True only when a match of this event is being played now.
  function hasLiveMatch(ev) {
    return ev.matches.some(function (m) { return matchState(m, ev) === 'live'; });
  }

  function matchCard(m, ev) {
    var st = matchState(m, ev);
    var hide = spoilersOn(ev);
    var done = st === 'final';
    var live = st === 'live';
    var w = done && !hide ? (m.winner || matchWinner(m)) : '';
    var showScore = !hide && (done || (live && ((m.sa || 0) + (m.sb || 0) > 0)));
    var tbdA = m.pa || !m.a, tbdB = m.pb || !m.b;
    var canOpen = !!m.a && !!m.b && !m.pa && !m.pb;
    var idx = canOpen ? ev.matches.indexOf(m) : -1;
    function team(name, tbd, side, score) {
      return '<div class="tpx-mteam2' + (showScore && w === side ? ' win' : '') + (tbd ? ' tpx-tbd' : '') + '">' +
        (tbd ? '' : crest(name, 16)) + '<span class="name">' + esc(name || 'TBD') + '</span>' +
        (showScore ? '<b>' + (score == null ? '–' : score) + '</b>' : '') + '</div>';
    }
    return '<div class="tpx-mcard' + (canOpen ? ' tpx-click' : '') + '"' +
      (canOpen ? ' data-m="' + idx + '" role="button" tabindex="0" aria-label="Open match details"' : '') + '>' +
      '<div class="tpx-mcard-top"><span>' + (m.stage ? '<span class="tpx-mstage">' + esc(m.stage) + '</span>' : '') + '</span>' +
        '<span class="tpx-mtime">' + esc(timeText(m.at)) + '</span></div>' +
      '<div class="tpx-mround">' + esc(m.name || 'Match') + (m.type ? ' <small>' + esc(m.type) + '</small>' : '') +
        (live ? ' <span class="tpx-mlive">LIVE</span>' : '') + (done ? ' <span class="tpx-m2status">Final</span>' : '') +
        (live ? ' <a class="tpx-watch" href="https://blast.tv/rl" target="_blank" rel="noopener">Watch on BLAST.tv ↗</a>' : '') + '</div>' +
      '<div class="tpx-mteams2">' + team(m.a, tbdA, 'a', m.sa) + team(m.b, tbdB, 'b', m.sb) + '</div>' +
      '</div>';
  }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function matchDayBlock(title, rows, ev) {
    return '<section class="tpx-mday"><h3 class="tpx-mdayhead">' + esc(title) +
      '<small>' + rows.length + (rows.length === 1 ? ' match' : ' matches') + '</small></h3>' +
      '<div class="tpx-mlist">' + rows.map(function (m) { return matchCard(m, ev); }).join('') + '</div></section>';
  }

  function renderMatches(ev) {
    if (!ev.matches.length) return '<p class="tpx-emptybox">No match data published for this event.</p>';
    var list = ev.matches.slice().sort(function (a, b) {
      var ta = matchTime(a), tb = matchTime(b);
      if (isNaN(ta) && isNaN(tb)) return String(b.name || '').localeCompare(String(a.name || ''));
      if (isNaN(ta)) return 1;
      if (isNaN(tb)) return -1;
      return tb - ta || String(a.name || '').localeCompare(String(b.name || ''));
    });
    // Live matches first, then today's matches, then every other day, newest first.
    var liveRows = [], rest = [];
    list.forEach(function (m) { (matchState(m, ev) === 'live' ? liveRows : rest).push(m); });
    var days = [], byDay = {};
    rest.forEach(function (m) {
      var key = matchDateKey(m);
      if (!byDay[key]) { byDay[key] = []; days.push(key); }
      byDay[key].push(m);
    });
    var today = todayKey();
    if (days.indexOf(today) > 0) { days.splice(days.indexOf(today), 1); days.unshift(today); }
    return '<div class="tpx-mdays">' +
      (liveRows.length ? matchDayBlock('Live now', liveRows, ev) : '') +
      days.map(function (key) { return matchDayBlock(key ? fmtDay(key) : 'Date unknown', byDay[key], ev); }).join('') +
      '</div>' +
      '<p class="tpx-note">Live matches come first, then today, then the newest days. Times are your local time. Open a match for its game stats.</p>';
  }

  /* ------------------------------ match detail ------------------------------ */
  var RAW_CACHE = {};
  var STAT_CACHE = {};
  var MATCH_VIEW = null;
  var MATCH_TIMER = null;
  var MAP_NAMES = {
    'stadium_p': 'DFH Stadium',
    'stadium_day_p': 'DFH Stadium (Day)',
    'stadium_foggy_p': 'DFH Stadium (Stormy)',
    'stadium_winter_p': 'DFH Stadium (Snowy)',
    'trainstation_p': 'Urban Central',
    'trainstation_night_p': 'Urban Central (Night)',
    'trainstation_dawn_p': 'Urban Central (Dawn)',
    'haunted_trainstation_p': 'Urban Central (Haunted)',
    'underwater_p': 'Aquadome',
    'eurostadium_p': 'Mannfield',
    'eurostadium_night_p': 'Mannfield (Night)',
    'eurostadium_dusk_p': 'Mannfield (Dusk)',
    'eurostadium_rainy_p': 'Mannfield (Stormy)',
    'eurostadium_snownight_p': 'Mannfield (Snowy)',
    'chn_stadium_p': 'Forbidden Temple',
    'chn_stadium_day_p': 'Forbidden Temple (Day)',
    'cs_p': 'Champions Field',
    'cs_day_p': 'Champions Field (Day)',
    'cs_hw_p': 'Rivals Arena',
    'uf_night_p': 'Futura Garden (Night)',
    'uf_day_p': 'Futura Garden (Daytime)',
    'park_p': 'Beckwith Park',
    'park_night_p': 'Beckwith Park (Midnight)',
    'park_rainy_p': 'Beckwith Park (Stormy)',
    'wasteland_p': 'Wasteland',
    'wasteland_night_p': 'Wasteland (Night)',
    'wasteland_s_p': 'Wasteland (Standard)',
    'wasteland_night_s_p': 'Wasteland (Standard, Night)',
    'neotokyo_p': 'Neo Tokyo',
    'neotokyo_standard_p': 'Neo Tokyo (Standard)',
    'utopiastadium_p': 'Utopia Coliseum',
    'utopiastadium_dusk_p': 'Utopia Coliseum (Dusk)',
    'utopiastadium_snow_p': 'Utopia Coliseum (Snowy)',
    'farm_p': 'Farmstead',
    'farm_night_p': 'Farmstead (Night)',
    'farm_upsidedown_p': 'Farmstead (The Upside Down)',
    'estadio_p': 'Estadio Vida',
    'ff_dusk_p': 'Estadio Vida (Dusk)',
    'shattershot_p': 'Core 707',
    'beach_p': 'Salty Shores',
    'beach_night_p': 'Salty Shores (Night)',
    'arc_p': 'Starbase ARC',
    'arc_standard_p': 'Starbase ARC (Standard)'
  };

  function mapName(id) {
    var raw = String(id || '');
    if (MAP_NAMES[raw.toLowerCase()]) return MAP_NAMES[raw.toLowerCase()];
    var clean = raw.replace(/_P$/, '').replace(/_/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .trim();
    if (!clean) return 'Unknown map';
    clean = clean.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
    return clean.replace(/\s+(night|dusk|day|winter|sunset|snowy)$/i, function (_, s) { return ' (' + s.toLowerCase() + ')'; });
  }

  function secsText(v) {
    if (!has(v) || v < 0) return '';
    var s = Math.round(v);
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }

  function pctText(v) {
    if (!has(v)) return '—';
    var n = Math.round(v * 1000) / 10;
    return (n % 1 ? n.toFixed(1) : String(n)) + '%';
  }

  function avgRating(players) {
    var vals = players.map(function (p) { return p.rating; }).filter(has);
    if (!vals.length) return null;
    return vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
  }

  function statSum(players, key) {
    return players.reduce(function (a, p) { return a + (has(p[key]) ? p[key] : 0); }, 0);
  }

  function statRow(p, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '>' +
      '<td class="tpx-mplayer">' + esc(p.playerName || 'Unknown player') + '</td>' +
      '<td class="num">' + (has(p.score) ? p.score : '—') + '</td>' +
      '<td class="num">' + (has(p.goals) ? p.goals : '—') + '</td>' +
      '<td class="num">' + (has(p.assists) ? p.assists : '—') + '</td>' +
      '<td class="num">' + (has(p.saves) ? p.saves : '—') + '</td>' +
      '<td class="num">' + (has(p.shots) ? p.shots : '—') + '</td>' +
      '<td class="num">' + pctText(p.shotPercentage) + '</td>' +
      '<td class="num">' + (has(p.demosInflicted) ? p.demosInflicted : '—') + '</td>' +
      '<td class="num">' + (has(p.demosTaken) ? p.demosTaken : '—') + '</td>' +
      '<td class="num">' + (has(p.otGoals) ? p.otGoals : '—') + '</td>' +
      '<td class="num">' + (has(p.rating) ? p.rating.toFixed(2) : '—') + '</td>' +
      '<td class="num">' + (has(p.xg) ? p.xg.toFixed(2) : '—') + '</td></tr>';
  }

  function statTotalRow(players) {
    var shots = statSum(players, 'shots'), goals = statSum(players, 'goals');
    return '<tr class="tpx-mtrow"><td class="tpx-mplayer">Total</td>' +
      '<td class="num">' + statSum(players, 'score') + '</td>' +
      '<td class="num">' + goals + '</td>' +
      '<td class="num">' + statSum(players, 'assists') + '</td>' +
      '<td class="num">' + statSum(players, 'saves') + '</td>' +
      '<td class="num">' + shots + '</td>' +
      '<td class="num">' + (shots ? pctText(goals / shots) : '—') + '</td>' +
      '<td class="num">' + statSum(players, 'demosInflicted') + '</td>' +
      '<td class="num">' + statSum(players, 'demosTaken') + '</td>' +
      '<td class="num">' + statSum(players, 'otGoals') + '</td>' +
      '<td class="num">' + (avgRating(players) == null ? '—' : avgRating(players).toFixed(2)) + '</td>' +
      '<td class="num">' + statSum(players, 'xg').toFixed(2) + '</td></tr>';
  }

  function statTable(players, ids, a, b) {
    if (!players.length) return '<p class="tpx-note">No player stats for this game.</p>';
    var groups = [[], [], []], order = [a, b, 'Other'];
    players.forEach(function (p) {
      var n = ids[p.teamId] || 'Other';
      var i = n === a ? 0 : n === b ? 1 : 2;
      groups[i].push(p);
    });
    if (!groups[0].length && !groups[1].length && groups[2].length) { groups[0] = groups[2]; groups[2] = []; }
    var html = '<div class="tpx-mtablewrap"><table class="tpx-mstat"><thead><tr>' +
      '<th>Player</th><th class="num" title="BLAST score">Pts</th><th class="num">G</th><th class="num">A</th>' +
      '<th class="num">Sv</th><th class="num">Sh</th><th class="num">Sh%</th><th class="num" title="Demos inflicted">Dem</th>' +
      '<th class="num" title="Demos taken">Taken</th><th class="num" title="Overtime goals">OT</th>' +
      '<th class="num">Rating</th><th class="num">xG</th></tr></thead><tbody>';
    groups.forEach(function (list, i) {
      if (!list.length) return;
      var name = order[i];
      html += '<tr class="tpx-mteamrow"><td colspan="12"><span class="tpx-teamcell">' +
        (name === 'Other' ? '' : crest(name, 16)) + esc(name) + '</span></td></tr>';
      list.forEach(function (p) { html += statRow(p); });
      html += statTotalRow(list);
    });
    return html + '</tbody></table></div>';
  }

  function gameGoals(players, ids, name) {
    return players.reduce(function (n, p) {
      return n + ((ids[p.teamId] === name && has(p.goals)) ? p.goals : 0);
    }, 0);
  }

  function gameCard(g, i, ids, a, b, hide) {
    var players = g.players || [];
    var ga = gameGoals(players, ids, a), gb = gameGoals(players, ids, b);
    var winner = ga === gb ? '' : (ga > gb ? a : b);
    var dur = '';
    if (g.startedAt && g.endedAt) dur = secsText((new Date(g.endedAt) - new Date(g.startedAt)) / 1000);
    var ot = has(g.otDuration) && g.otDuration > 0 ? 'OT ' + secsText(g.otDuration) : '';
    var replay = g.ballchasingId ? ' <a class="tpx-mlink" href="https://ballchasing.com/replay/' + esc(g.ballchasingId) + '" target="_blank" rel="noopener">Replay ↗</a>' : '';
    return '<div class="tpx-mgame"><div class="tpx-mghead">' +
      '<div class="tpx-mgtitle"><b>Game ' + (i + 1) + '</b><span title="' + esc(g.name || '') + '">' + esc(mapName(g.name)) + '</span></div>' +
      '<div class="tpx-mgright"><small>' + [dur, ot].filter(Boolean).join(' · ') + replay + '</small></div>' +
      '</div>' +
      '<div class="tpx-mgline"><span>' + esc(a) + '</span><b>' + (hide ? '–' : ga + ' – ' + gb) + '</b><span>' + esc(b) + '</span></div>' +
      (!hide && winner ? '<div class="tpx-mgwin">' + esc(winner) + ' won this game</div>' : '') +
      statTable(players, ids, a, b) + '</div>';
  }

  function crestNow(name, size) {
    return crest(name, size).replace('loading="lazy"', 'loading="eager"');
  }

  function countdownText(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    if (d) return d + 'd ' + h + 'h ' + m + 'm';
    if (h) return h + 'h ' + m + 'm ' + s + 's';
    if (m) return m + 'm ' + s + 's';
    return s + 's';
  }

  function stopMatchClock() {
    if (MATCH_TIMER) { clearInterval(MATCH_TIMER); MATCH_TIMER = null; }
  }

  // BLAST has no in-game clock. Count down to the start, then show a rough
  // estimate of the game on screen: six minutes, restarted after a score change.
  function startMatchClock(ev, m) {
    stopMatchClock();
    var el = $('#tpxMClock');
    if (!el) return;
    if (matchState(m, ev) === 'final') { el.textContent = 'Finished'; return; }
    var start = m.at ? new Date(m.at).getTime() : NaN;
    if (!isFinite(start) && matchState(m, ev) === 'scheduled') { el.textContent = ''; return; }
    el.title = 'Rough estimate: one game takes about 6 minutes, because goals add pauses. After a score change, the next game starts about 2 minutes later. Without a seen score change, the page assumes 1 minute 30 seconds. BLAST does not publish the in-game clock.';
    function tick() {
      if (!MATCH_VIEW || MATCH_VIEW.m !== m || !document.body.contains(el)) { stopMatchClock(); return; }
      var st = matchState(m, ev);
      if (st === 'final') { el.textContent = 'Finished'; el.classList.remove('run'); stopMatchClock(); return; }
      var left = isFinite(start) ? start - Date.now() : 0;
      if (left > 0) { el.textContent = 'Starts in ' + countdownText(left); el.classList.remove('run'); return; }
      if (st === 'live') {
        // The series score counts finished games, so the next one is in play.
        el.textContent = gameClockText(m);
        el.classList.add('run');
      } else {
        el.textContent = 'Starting soon';
        el.classList.remove('run');
      }
    }
    tick();
    MATCH_TIMER = setInterval(tick, 1000);
  }

  function matchShell(ev, m) {
    var st = matchState(m, ev);
    var hide = spoilersOn(ev);
    var label = st === 'final' ? 'Final' : st === 'live' ? 'Live' : 'Scheduled';
    var score = hide ? 'vs' : ((has(m.sa) || has(m.sb)) ? ((m.sa == null ? '–' : m.sa) + ' – ' + (m.sb == null ? '–' : m.sb)) : 'vs');
    var w = m.winner || matchWinner(m);
    var winner = !hide && st === 'final' && w ? '<span class="tpx-mwinner">' + esc(w === 'a' ? m.a : m.b) + ' won</span>' : '';
    return '<div class="tpx-mvhead">' +
      '<div class="tpx-mvtop"><button type="button" class="tpx-mvback" id="tpxMBack">← Back</button>' +
        '<div class="tpx-mvkicker">' + esc(ev.name) + (m.stage ? ' · ' + esc(m.stage) : '') + '</div>' +
        '<button type="button" class="tpx-x" id="tpxMClose" aria-label="Close match">×</button></div>' +
      '<div class="tpx-mvscore">' +
        '<div class="tpx-mvteam">' + crestNow(m.a, 44) + '<b>' + teamLink(m.a) + '</b></div>' +
        '<div class="tpx-mvmid"><div class="tpx-mvnum">' + score + '</div><div class="tpx-mvstate">' + label + '</div></div>' +
        '<div class="tpx-mvteam">' + crestNow(m.b, 44) + '<b>' + teamLink(m.b) + '</b></div></div>' +
      '<div class="tpx-mvmeta"><span>' + esc(m.name || 'Match') + (m.type ? ' · ' + esc(m.type) : '') + '</span>' +
        '<span>' + esc(st === 'scheduled' ? fmtWhen(m.at, m.date) : (m.date ? fmtDay(m.date) : 'Date unknown')) + '</span>' +
        '<span class="tpx-mclock" id="tpxMClock"></span>' + winner +
        '<button type="button" class="tpx-mcopy" id="tpxMShare">Copy link</button>' + sourceLink(ev) + '</div></div>' +
      '<div class="tpx-mvbody"><div id="tpxMStats" class="tpx-mloading">Loading match stats…</div></div>';
  }

  function findRawMatch(raw, m) {
    return raw.find(function (r) { return r.stageName === m.stage && r.matchName === m.name; }) ||
      raw.find(function (r) { return r.matchName === m.name; });
  }

  function syncMatchScore(ev, m, r) {
    if (!matchNearNow(m)) return;
    var ts = r.teams || [];
    if (ts.length < 2 || !ts[0].team || !ts[1].team) return;
    var a = ts[0].team.name, b = ts[1].team.name;
    var sa = ts[0].score, sb = ts[1].score;
    if (m.a && m.a === b && m.a !== a) { var tn = a; a = b; b = tn; var sn = sa; sa = sb; sb = sn; }
    m.a = a; m.b = b;
    m.sa = typeof sa === 'number' ? sa : null;
    m.sb = typeof sb === 'number' ? sb : null;
    m.at = r.scheduledAt || m.at;
    m.date = (r.scheduledAt || '').slice(0, 10) || m.date;
    m.type = r.matchType || m.type;
    m.winner = matchWinner(m);
    recordScore(m);
    var num = document.querySelector('.tpx-mvnum');
    if (num) num.textContent = spoilersOn(ev) ? 'vs' : ((has(m.sa) || has(m.sb)) ? ((m.sa == null ? '–' : m.sa) + ' – ' + (m.sb == null ? '–' : m.sb)) : 'vs');
    var state = document.querySelector('.tpx-mvstate');
    if (state) state.textContent = matchState(m, ev) === 'final' ? 'Final' : matchState(m, ev) === 'live' ? 'Live' : 'Scheduled';
    if (matchState(m, ev) === 'final') {
      stopMatchClock();
      var clock = document.querySelector('#tpxMClock');
      if (clock) { clock.textContent = 'Finished'; clock.classList.remove('run'); }
    }
  }

  /* BLAST and the odds feed may be slow or down. Never wait forever. */
  function fetchWithTimeout(url, opts, ms) {
    opts = opts || {};
    if (typeof AbortController === 'undefined') return fetch(url, opts);
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, ms || 8000);
    opts.signal = ctl.signal;
    return fetch(url, opts).then(function (r) { clearTimeout(timer); return r; }, function (err) { clearTimeout(timer); throw err; });
  }
  function fetchFailText(err) {
    return err && err.name === 'AbortError'
      ? 'Live match stats timed out. BLAST did not answer in time.'
      : 'Live match stats are unavailable right now.';
  }

  function fetchRawEvent(ev) {
    if (!RAW_CACHE[ev.id]) {
      RAW_CACHE[ev.id] = fetchWithTimeout('https://api.blast.tv/v2/tournaments/' + encodeURIComponent(ev.id) + '/matches', { cache: 'no-store' }, 8000)
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .catch(function (err) { delete RAW_CACHE[ev.id]; throw err; });
    }
    return RAW_CACHE[ev.id];
  }

  function fetchStats(mid) {
    if (!STAT_CACHE[mid]) {
      STAT_CACHE[mid] = fetchWithTimeout('https://api.blast.tv/v1/statistics/rl/matches/' + encodeURIComponent(mid), { cache: 'no-store' }, 8000)
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .catch(function (err) { delete STAT_CACHE[mid]; throw err; });
    }
    return STAT_CACHE[mid];
  }

  function showMatchMessage(text, note) {
    var host = $('#tpxMStats');
    if (!host) return;
    host.className = '';
    host.innerHTML = '<p class="tpx-emptybox">' + esc(text) + '</p>' + (note ? '<p class="tpx-note">' + esc(note) + '</p>' : '');
  }

  function renderMatchStats(ev, m, raw, data) {
    var host = $('#tpxMStats');
    if (!host) return;
    var ids = {};
    (raw.teams || []).forEach(function (t) { if (t.team && t.team.id) ids[t.team.id] = t.team.name; });
    var maps = Array.isArray(data.maps) ? data.maps : [];
    var summary = Array.isArray(data.summary) ? data.summary : [];
    if (!maps.length && !summary.length) {
      var st = matchState(m, ev);
      if (st === 'scheduled') showMatchMessage('This match has not started. BLAST has no stats yet.', 'The date and time above come from the match feed.');
      else if (st === 'live') showMatchMessage('BLAST has not published stats for this match yet.', 'The game number above comes from the series score. The clock is a rough estimate. BLAST does not publish the in-game clock.');
      else showMatchMessage('BLAST has no per-game stats for this match.', 'The result above comes from the match feed.');
      return;
    }
    var html = '';
    if (maps.length) {
      var total = 0, ot = 0;
      maps.forEach(function (g) {
        if (g.startedAt && g.endedAt) total += (new Date(g.endedAt) - new Date(g.startedAt)) / 1000;
        if (has(g.otDuration)) ot += g.otDuration;
      });
      var times = [];
      if (total > 0) times.push('Total map time ' + secsText(total));
      if (ot > 0) times.push('overtime ' + secsText(ot));
      html += '<h3 class="tpx-h3">Games</h3>' + (times.length ? '<p class="tpx-mgsummary">' + times.join(' · ') + '</p>' : '') +
        '<div class="tpx-mgames">' + maps.map(function (g, i) { return gameCard(g, i, ids, m.a, m.b, spoilersOn(ev)); }).join('') + '</div>';
    }
    if (summary.length) {
      html += '<h3 class="tpx-h3">Series totals</h3>' + statTable(summary, ids, m.a, m.b);
    }
    html += '<p class="tpx-note">Stats from BLAST.tv. Pts, rating and xG are BLAST values. Demos are inflicted and taken. OT is overtime goals. Game scores are the sum of player goals in those stats.</p>';
    host.className = '';
    host.innerHTML = html;
  }

  /* ------------------------------ match preview ------------------------------ */
  // No public feed publishes a win chance for RLCS matches. The page builds one
  // from the public player ratings in pro-players.js and the results at this event.
  var PREVIEW_DATA = null, PREVIEW_LOAD = null;

  function normTeamName(v) {
    return String(v || '').toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\b(esports|gaming|clan|team|the)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function loadPreviewData() {
    if (PREVIEW_DATA) return Promise.resolve(PREVIEW_DATA);
    if (PREVIEW_LOAD) return PREVIEW_LOAD;
    PREVIEW_LOAD = new Promise(function (resolve) {
      function build() {
        var all = window.PRO_PLAYERS || {};
        var map = {};
        Object.keys(all).forEach(function (name) {
          var p = all[name];
          if (!p || !p.team) return;
          var key = normTeamName(p.team);
          (map[key] = map[key] || []).push(p);
        });
        PREVIEW_DATA = map;
        resolve(map);
      }
      if (window.PRO_PLAYERS) { build(); return; }
      var s = document.createElement('script');
      s.src = '/assets/pro-players.js?v=7';
      s.onload = build;
      s.onerror = function () { PREVIEW_DATA = {}; resolve(PREVIEW_DATA); };
      document.head.appendChild(s);
    });
    return PREVIEW_LOAD;
  }

  function proTeam(map, name) {
    var key = normTeamName(name);
    if (!key) return null;
    var rows = map[key];
    if (!rows) {
      var hits = Object.keys(map).filter(function (k) {
        return k && (k.indexOf(key) === 0 || key.indexOf(k) === 0);
      });
      if (hits.length === 1) rows = map[hits[0]];
    }
    if (!rows || !rows.length) return null;
    var rated = rows.filter(function (p) { return has(p.ovr); });
    var career = rows.filter(function (p) { return p.stats && has(p.stats.winPct); }).map(function (p) { return p.stats.winPct; });
    function avg(list) { return list.reduce(function (s, v) { return s + v; }, 0) / list.length; }
    return {
      players: rows.length,
      ovr: rated.length ? avg(rated.map(function (p) { return p.ovr; })) : null,
      careerWin: career.length ? avg(career) : null
    };
  }

  function teamEventStats(ev, name) {
    var w = 0, l = 0, gw = 0, gl = 0;
    ev.matches.forEach(function (m) {
      if (m.ph || m.pa || m.pb) return;
      if (m.a !== name && m.b !== name) return;
      if (matchState(m, ev) !== 'final') return;
      var isA = m.a === name;
      var mine = isA ? m.sa : m.sb, theirs = isA ? m.sb : m.sa;
      if (mine == null || theirs == null) return;
      gw += mine; gl += theirs;
      if (mine > theirs) w++; else l++;
    });
    return { w: w, l: l, gw: gw, gl: gl, played: w + l };
  }

  function headToHead(ev, a, b) {
    return ev.matches.filter(function (m) {
      if (m.ph || m.pa || m.pb) return false;
      if (!((m.a === a && m.b === b) || (m.a === b && m.b === a))) return false;
      return matchState(m, ev) === 'final' && m.sa != null && m.sb != null;
    });
  }

  // Rating = average player overall, nudged by the record at this event.
  function winChance(sa, sb, pa, pb) {
    if (!pa || !pb || pa.ovr == null || pb.ovr == null) return null;
    var fa = sa.played ? Math.max(-3, Math.min(3, (sa.w - sa.l) * 0.8)) : 0;
    var fb = sb.played ? Math.max(-3, Math.min(3, (sb.w - sb.l) * 0.8)) : 0;
    var p = 1 / (1 + Math.exp(-((pa.ovr + fa) - (pb.ovr + fb)) / 6));
    return Math.round(Math.max(8, Math.min(92, p * 100)));
  }

  function recordText(s, hide) {
    return s.played && !hide ? s.w + '–' + s.l : '—';
  }
  function gamesText(s, hide) {
    return s.played && !hide ? s.gw + '–' + s.gl : '—';
  }
  function rateText(s, hide) {
    return s.played && !hide ? Math.round((s.w / s.played) * 100) + '%' : '—';
  }
  function one(v, plus) {
    if (v == null) return '—';
    return (plus && v > 0 ? '+' : '') + v.toFixed(1);
  }

  function previewTable(m, sa, sb, pa, pb, hide) {
    var rows = [
      ['Record here', recordText(sa, hide), recordText(sb, hide)],
      ['Games won here', gamesText(sa, hide), gamesText(sb, hide)],
      ['Win rate here', rateText(sa, hide), rateText(sb, hide)],
      ['Avg player rating', pa ? one(pa.ovr) : '—', pb ? one(pb.ovr) : '—'],
      ['Career win rate', pa && pa.careerWin != null ? pa.careerWin.toFixed(1) + '%' : '—', pb && pb.careerWin != null ? pb.careerWin.toFixed(1) + '%' : '—']
    ];
    return '<h3 class="tpx-h3">This event</h3><div class="tpx-pvtablewrap"><table class="tpx-pvtable">' +
      '<thead><tr><th></th><th>' + esc(m.a) + '</th><th>' + esc(m.b) + '</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function h2hBlock(rows, hide) {
    return '<h3 class="tpx-h3">Head to head at this event</h3><ul class="tpx-pvh2h">' + rows.map(function (r) {
      return '<li><span>' + esc(r.name || 'Match') + (r.date ? ' · ' + esc(fmtDay(r.date)) : '') + '</span>' +
        '<b>' + (hide ? esc(r.a) + ' vs ' + esc(r.b) : esc(r.a) + ' ' + r.sa + ' – ' + r.sb + ' ' + esc(r.b)) + '</b></li>';
    }).join('') + '</ul>';
  }

  /* Public win chance from the Polymarket prediction market. No key, open CORS. */
  var ODDS_LIST = null, ODDS_AT = 0, ODDS_LOAD = null;

  function sameTeamName(x, y) {
    if (!x || !y) return false;
    return x === y || x.indexOf(y + ' ') === 0 || y.indexOf(x + ' ') === 0 || x.indexOf(y) !== -1 || y.indexOf(x) !== -1;
  }

  function oddsFromList(list, a, b) {
    var na = normTeamName(a), nb = normTeamName(b);
    if (!na || !nb) return null;
    for (var i = 0; i < list.length; i++) {
      var ev = list[i] || {};
      var tm = /^Rocket League:\s*(.+?)\s+vs\.?\s+(.+?)\s*(?:\(BO\d+\))?\s*-/i.exec(ev.title || '');
      if (!tm) continue;
      var t1 = normTeamName(tm[1]), t2 = normTeamName(tm[2]);
      var flip = false;
      if (sameTeamName(t1, nb) && sameTeamName(t2, na)) flip = true;
      else if (!(sameTeamName(t1, na) && sameTeamName(t2, nb))) continue;
      var mk = (ev.markets || []).filter(function (x) { return /match winner/i.test(x.groupItemTitle || ''); })[0];
      if (!mk) continue;
      var outs, prices;
      try { outs = JSON.parse(mk.outcomes || '[]'); prices = JSON.parse(mk.outcomePrices || '[]'); } catch (e) { continue; }
      if (!outs.length || outs.length !== prices.length) continue;
      var ia = flip ? 1 : 0, ib = flip ? 0 : 1;
      var pa = Number(prices[ia]), pb = Number(prices[ib]);
      if (!isFinite(pa) || !isFinite(pb) || pa <= 0 || pb <= 0 || pa >= 1 || pb >= 1) continue;
      return {
        a: Math.round(pa * 100),
        b: Math.round(pb * 100),
        volume: Number(mk.volumeNum || ev.volume || 0) || 0,
        url: ev.slug ? 'https://polymarket.com/event/' + encodeURIComponent(ev.slug) : 'https://polymarket.com/predictions/rocket-league'
      };
    }
    return null;
  }

  function marketOdds(a, b) {
    if (ODDS_LIST && Date.now() - ODDS_AT < 60000) return Promise.resolve(oddsFromList(ODDS_LIST, a, b));
    if (ODDS_LOAD) return ODDS_LOAD.then(function (list) { return oddsFromList(list, a, b); });
    ODDS_LOAD = fetchWithTimeout('https://gamma-api.polymarket.com/events?tag_slug=rocket-league&active=true&closed=false&limit=100', { cache: 'no-store' }, 5000)
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (list) {
        ODDS_LIST = Array.isArray(list) ? list : [];
        ODDS_AT = Date.now();
        ODDS_LOAD = null;
        return ODDS_LIST;
      })
      .catch(function () { ODDS_LOAD = null; return []; });
    return ODDS_LOAD.then(function (list) { return oddsFromList(list, a, b); });
  }

  function chanceBlock(m, a, b, fromMarket, volume, url, estimate) {
    var note = fromMarket
      ? 'Live public price on Polymarket' + (volume ? ' ($' + num(Math.round(volume)) + ' traded)' : '') + '. ' +
        '<a class="tpx-pvlink" href="' + esc(url) + '" target="_blank" rel="noopener">See the market ↗</a>'
      : 'Estimated from public player ratings and results at this event. It is not an official figure.';
    return '<div class="tpx-pv">' +
      '<div class="tpx-pvrow">' +
        '<div class="tpx-pvteam">' + crest(m.a, 26) + '<b>' + esc(m.a) + '</b><span class="tpx-pvchance">' + a + '%</span></div>' +
        '<div class="tpx-pvteam right"><span class="tpx-pvchance">' + b + '%</span><b>' + esc(m.b) + '</b>' + crest(m.b, 26) + '</div>' +
      '</div>' +
      '<div class="tpx-pvbar"><span style="width:' + a + '%"></span></div>' +
      '<p class="tpx-pvnote">Chance to win: ' + note + '</p>' +
      (fromMarket && estimate != null ? '<p class="tpx-pvnote">This page\u2019s own estimate from player ratings: ' + estimate + '% – ' + (100 - estimate) + '%.</p>' : '') +
      '</div>';
  }

  function renderMatchPreview(ev, m) {
    var host = $('#tpxMStats');
    if (!host) return;
    host.className = '';
    host.innerHTML = '<h3 class="tpx-h3">Match preview</h3><p class="tpx-note">Loading preview…</p>';
    Promise.all([loadPreviewData(), marketOdds(m.a, m.b)]).then(function (res) {
      if (!MATCH_VIEW || MATCH_VIEW.m !== m) return;
      var host2 = $('#tpxMStats');
      if (!host2) return;
      var map = res[0], odds = res[1];
      var sa = teamEventStats(ev, m.a), sb = teamEventStats(ev, m.b);
      var pa = proTeam(map, m.a), pb = proTeam(map, m.b);
      var estimate = winChance(sa, sb, pa, pb);
      var h2h = headToHead(ev, m.a, m.b);
      var html = '<h3 class="tpx-h3">Match preview</h3>';
      if (odds) html += chanceBlock(m, odds.a, odds.b, true, odds.volume, odds.url, estimate);
      else if (estimate != null) html += chanceBlock(m, estimate, 100 - estimate, false, 0, '', null);
      else html += '<p class="tpx-note">No public market price and no public player ratings for these teams, so the page does not guess a win chance.</p>';
      var hide = spoilersOn(ev);
      html += previewTable(m, sa, sb, pa, pb, hide);
      if (h2h.length) html += h2hBlock(h2h, hide);
      html += '<p class="tpx-note">BLAST has no game stats until the match starts.</p>';
      host2.innerHTML = html;
    }).catch(function () {
      if (!MATCH_VIEW || MATCH_VIEW.m !== m) return;
      var host3 = $('#tpxMStats');
      if (host3) host3.innerHTML = '<h3 class="tpx-h3">Match preview</h3><p class="tpx-emptybox">Match preview is unavailable right now. The event data on this page still works.</p>';
    });
  }

  function loadMatchStats(ev, m, silent) {
    if (!silent && matchState(m, ev) === 'scheduled' && m.a && m.b) { renderMatchPreview(ev, m); return; }
    function paint(raw, data) {
      if (!MATCH_VIEW || MATCH_VIEW.m !== m) return;
      var maps = Array.isArray(data.maps) ? data.maps : [];
      var summary = Array.isArray(data.summary) ? data.summary : [];
      if (silent && !maps.length && !summary.length) return;
      var body = $('#tpxMatch .tpx-mvbody');
      var y = body ? body.scrollTop : 0;
      renderMatchStats(ev, m, raw, data || {});
      if (body) body.scrollTop = y;
    }
    if (ev.src === 'wiki') {
      if (!silent) showMatchMessage('BLAST has no stats for this match.', 'Only the published result and date are known.');
      return;
    }
    if (m.mid) {
      fetchStats(m.mid).then(function (data) {
        paint({ teams: [
          { team: { id: m.tidA || '', name: m.a }, score: m.sa },
          { team: { id: m.tidB || '', name: m.b }, score: m.sb }
        ] }, data || {});
      }).catch(function (err) {
        if (silent || !MATCH_VIEW || MATCH_VIEW.m !== m) return;
        showMatchMessage(matchState(m, ev) === 'scheduled' ? 'This match has not started. BLAST has no stats yet.' : fetchFailText(err), 'The event data on this page still comes from the bundled tournament database. Check your connection, then open the match again.');
      });
      return;
    }
    fetchRawEvent(ev).then(function (raw) {
      if (!Array.isArray(raw)) throw new Error('Bad event data');
      var r = findRawMatch(raw, m);
      if (!r || !r.matchId) {
        if (!silent) showMatchMessage('BLAST has no match record for this game.', 'The result above comes from the published match list.');
        return;
      }
      syncMatchScore(ev, m, r);
      return fetchStats(r.matchId).then(function (data) {
        paint(r, data || {});
      });
    }).catch(function (err) {
      if (silent || !MATCH_VIEW || MATCH_VIEW.m !== m) return;
      showMatchMessage(matchState(m, ev) === 'scheduled' ? 'This match has not started. BLAST has no stats yet.' : fetchFailText(err), 'The event data on this page still comes from the bundled tournament database. Check your connection, then open the match again.');
    });
  }

  function syncMatchHeader(ev, m) {
    if (!MATCH_VIEW || MATCH_VIEW.m !== m) return;
    var st = matchState(m, ev);
    var w = m.winner || matchWinner(m);
    var hide = spoilersOn(ev);
    var num = $('#tpxMatch .tpx-mvnum');
    if (num) num.textContent = hide ? 'vs' : ((has(m.sa) || has(m.sb)) ? ((m.sa == null ? '–' : m.sa) + ' – ' + (m.sb == null ? '–' : m.sb)) : 'vs');
    var state = $('#tpxMatch .tpx-mvstate');
    if (state) state.textContent = st === 'final' ? 'Final' : st === 'live' ? 'Live' : 'Scheduled';
    if (st === 'final') {
      stopMatchClock();
      var clock = $('#tpxMClock');
      if (clock) { clock.textContent = 'Finished'; clock.classList.remove('run'); }
    }
    var meta = $('#tpxMatch .tpx-mvmeta');
    if (meta) {
      var win = meta.querySelector('.tpx-mwinner');
      if (!hide && st === 'final' && w) {
        if (!win) {
          win = document.createElement('span');
          win.className = 'tpx-mwinner';
          meta.insertBefore(win, $('#tpxMShare') || null);
        }
        win.textContent = (w === 'a' ? m.a : m.b) + ' won';
      } else if (win) win.remove();
    }
  }

  // Keep the open match in step with the live feed. Scores and stats update without a reload.
  function refreshOpenMatch(ev) {
    if (!MATCH_VIEW || MATCH_VIEW.ev !== ev) return;
    var m = MATCH_VIEW.m;
    var st = matchState(m, ev);
    var was = MATCH_VIEW.lastState;
    MATCH_VIEW.lastState = st;
    syncMatchHeader(ev, m);
    // A change of state must replace the preview; the same state only refreshes quietly.
    if (st !== was) loadMatchStats(ev, m);
    else if (st === 'live') loadMatchStats(ev, m, true);
  }

  function matchUrl(ev, m) {
    return location.origin + '/tournament?id=' + encodeURIComponent(ev.id) + (m && m.sid ? '&match=' + encodeURIComponent(m.sid) : '');
  }

  function setMatchUrl(ev, m, push) {
    if (!EVENT_PAGE || !history.replaceState || HISTORY_GUARD) return;
    var url = '/tournament?id=' + encodeURIComponent(ev.id) + (m && m.sid ? '&match=' + encodeURIComponent(m.sid) : '');
    try {
      if (push && history.pushState) history.pushState(null, '', url);
      else history.replaceState(null, '', url);
    } catch (e) {}
  }

  function copyMatchLink(ev, m, btn) {
    var url = matchUrl(ev, m);
    function done() {
      if (!btn) return;
      btn.textContent = 'Copied';
      setTimeout(function () { if (btn) btn.textContent = 'Copy link'; }, 1600);
    }
    function fallback() { window.prompt('Copy this match link', url); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(fallback);
    } else fallback();
  }

  function openPendingMatch(ev) {
    if (!PENDING_MATCH || !ev) return;
    var m = ev.matches.find(function (x) { return x.sid === PENDING_MATCH; });
    if (!m || !m.a || !m.b || m.pa || m.pb) return;
    PENDING_MATCH = '';
    openMatch(ev, m, null);
  }

  function openMatch(ev, m, trigger) {
    if (!m || m.ph) return;
    MATCH_VIEW = { ev: ev, m: m, trigger: trigger || null, lastState: matchState(m, ev) };
    setMatchUrl(ev, m, true);
    if (EVENT_PAGE) document.title = (m.a && m.b ? m.a + ' vs ' + m.b + ' — ' : '') + ev.name + ' — Road To Pro';
    var host = $('#tpxMatch');
    host.innerHTML = matchShell(ev, m);
    host.hidden = false;
    var c = $('#tpxMClose');
    if (c) c.focus({ preventScroll: true });
    startMatchClock(ev, m);
    loadMatchStats(ev, m);
    scheduleRefresh();
  }

  function closeMatch() {
    stopMatchClock();
    scheduleRefresh();
    var was = MATCH_VIEW;
    MATCH_VIEW = null;
    var host = $('#tpxMatch');
    host.hidden = true;
    host.innerHTML = '';
    if (EVENT_PAGE && was && was.ev) {
      setMatchUrl(was.ev, null);
      paintEventHead(was.ev);
    }
    if (was && was.trigger && document.contains(was.trigger)) was.trigger.focus({ preventScroll: true });
  }

  function roundLabelFor(name) {
    var info = roundInfo(name);
    // Some feeds only name the match ("Lower Bracket M2"); show that name as it is.
    if (info.label === 'Other matches') return String(name || 'Match').trim();
    var prefix = info.side === 'upper' ? 'Upper · ' : info.side === 'lower' ? 'Lower · ' : '';
    return prefix + info.label;
  }

  // The bracket match that knocked a team out, if any.
  function teamOutMatch(ev, name) {
    var stages = {};
    ev.matches.forEach(function (m) { (stages[m.stage || 'Results'] = stages[m.stage || 'Results'] || []).push(m); });
    var keys = Object.keys(stages);
    for (var i = 0; i < keys.length; i++) {
      var out = knockedOutTeams(stages[keys[i]], ev);
      for (var j = 0; j < out.length; j++) {
        var m = out[j].m;
        if ((out[j].side === 'a' ? m.a : m.b) === name) return m;
      }
    }
    return null;
  }

  // Where a team is now, or where it finished.
  function teamStatus(ev, name) {
    if (spoilersOn(ev)) {
      if (ev.status === 'completed' || ev.champion) return { text: 'Result hidden', tone: 'idle' };
      return { text: ev.status === 'live' ? 'Event live' : 'In the event', tone: 'idle' };
    }
    if (ev.champion && ev.champion === name) return { text: 'Champion', tone: 'champ' };
    if (ev.runnerUp && ev.runnerUp === name) return { text: 'Runner-up', tone: 'champ' };
    var place = ev.placements.filter(function (p) { return p.team === name; })[0];
    if (place && place.place) return { text: String(place.place), tone: 'place' };
    var played = ev.matches.some(function (m) {
      return !m.ph && !m.pa && !m.pb && (m.a === name || m.b === name);
    });
    var eliminated = teamOutMatch(ev, name);
    if (eliminated) return { text: 'Knocked out · ' + roundLabelFor(eliminated.name), tone: 'out' };
    if (!played) return { text: 'Not played yet', tone: 'idle' };
    var next = ev.matches.filter(function (m) {
      return !m.ph && !m.pa && !m.pb && (m.a === name || m.b === name) && matchState(m, ev) !== 'final';
    }).sort(function (a, b) { return matchTime(a) - matchTime(b); })[0];
    if (next) return { text: 'Next: ' + roundLabelFor(next.name), tone: 'on' };
    return { text: 'Still in', tone: 'on' };
  }

  function renderTeams(ev) {
    if (ev.teamList.length) {
      var canFollow = !!(window.RTPFollow && window.RTPFollow.buttonHtml);
      return '<div class="tpx-teams">' + ev.teamList.map(function (t) {
        var st = teamStatus(ev, t.name);
        var follow = canFollow ? window.RTPFollow.buttonHtml('team', t.name) : '';
        return '<div class="tpx-teamcard">' + crest(t.name, 26) + '<div><b>' + teamLink(t.name) + '</b>' +
          (t.country ? '<small>' + flag(t.country) + ' ' + esc(t.country) + '</small>' : '') +
          '<span class="tpx-tstatus ' + esc(st.tone) + '">' + esc(st.text) + '</span>' +
          (follow ? '<div class="tpx-teamactions">' + follow + '</div>' : '') + '</div></div>';
      }).join('') + '</div>';
    }
    var p = placementsTable(ev);
    if (p) return '<p class="tpx-note">The source lists placements, not the full team field.</p>' + p;
    return '<p class="tpx-emptybox">No team list published for this event.</p>';
  }

  function nextEventAfter(ev) {
    var end = dayTime(ev.end || ev.start);
    var best = null;
    EVENTS.forEach(function (x) {
      if (x.id === ev.id) return;
      var t = dayTime(x.start);
      if (isNaN(t) || (!isNaN(end) && t <= end)) return;
      if (!best || t < best.t) best = { t: t, ev: x };
    });
    return best ? best.ev : null;
  }

  function blastEventUrl(ev) {
    if (ev.source && /^https:\/\/rocketleague\.blast\.tv\/tournaments\//.test(ev.source)) return ev.source;
    return 'https://rocketleague.blast.tv/tournaments/' + encodeURIComponent(ev.id);
  }

  function renderInfo(ev) {
    var extra = (window.EVENT_EXTRAS && window.EVENT_EXTRAS.events && window.EVENT_EXTRAS.events[ev.id]) || null;
    var upcoming = ev.status === 'live' || ev.status === 'upcoming';
    var lan = ev.location && !/online|tbd|unknown/i.test(ev.location);
    var html = '';

    if (upcoming || (lan && ev.status !== 'completed')) {
      var links = '';
      if (upcoming) {
        links = '<a class="tpx-infolink" href="https://www.twitch.tv/rocketleague" target="_blank" rel="noopener">Twitch · rocketleague ↗</a>' +
          '<a class="tpx-infolink" href="https://www.twitch.tv/rlesports" target="_blank" rel="noopener">Twitch · rlesports ↗</a>';
      }
      if (lan && ev.status !== 'completed') {
        links += '<a class="tpx-infolink" href="' + esc(blastEventUrl(ev)) + '" target="_blank" rel="noopener">Tickets and venue on BLAST.tv ↗</a>';
      }
      if (links) {
        html += '<h3 class="tpx-h3">Watch and attend</h3><div class="tpx-infolinks">' + links + '</div>' +
          (lan && ev.status !== 'completed' ? '<p class="tpx-note">BLAST hosts the event page. Check it for tickets and venue details.</p>' : '');
      }
    }

    if (extra && extra.split && extra.split.length) {
      var withPoints = extra.split.some(function (r) { return r.points; });
      html += '<h3 class="tpx-h3">Prize split</h3>' +
        '<table class="tpx-stable tpx-split"><thead><tr><th>Place</th><th class="num">Prize</th>' +
        (withPoints ? '<th class="num">Points</th>' : '') + '</tr></thead><tbody>' +
        extra.split.map(function (r) {
          return '<tr><td class="tpx-place">' + esc(r.place) + '</td>' +
            '<td class="num">' + esc(r.prize || '–') + '</td>' +
            (withPoints ? '<td class="num">' + esc(r.points || '–') + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table>' +
        '<p class="tpx-note">Prize split' + (withPoints ? ' and points' : '') +
        ' from the BLAST event page.' + (withPoints ? ' A dash means the source does not publish that value.' : '') + '</p>';
    } else {
      html += '<p class="tpx-note">The prize split is not in our data for this event.</p>';
    }

    var qa = [];
    var hideFaq = spoilersOn(ev);
    qa.push(['Who won ' + ev.name + '?',
      ev.champion && hideFaq ? 'The winner is hidden by the spoiler setting. Use Reveal winner on the Overview tab.' :
      ev.champion ? ev.champion + ' won ' + ev.name + '.' : (ev.status === 'completed' ? 'The winner is not in our source.' : 'No winner yet.')]);
    if (ev.location) qa.push(['Where is the event?', ev.location + '.']);
    qa.push(['When is the event?', fmtRange(ev.start, ev.end) + '.']);
    if (ev.prize) qa.push(['What is the prize pool?', ev.prize + '.']);
    if (has(ev.teams)) qa.push(['How many teams play?', ev.teams + ' teams.']);
    if (ev.stages.length) {
      qa.push(['What is the format?', ev.stages.map(function (s) {
        return (s.name || 'Stage') + (s.format ? ' (' + s.format + ')' : '');
      }).join(', ') + '.']);
    }
    qa.push(['How can I watch?', upcoming
      ? 'Live matches are on Twitch: rocketleague and rlesports.'
      : 'The event has finished. The results are on this page and on BLAST.tv.']);
    var next = nextEventAfter(ev);
    if (next) qa.push(['What is the next event?', next.name + ' starts ' + fmtDay(next.start) + '.']);

    html += '<h3 class="tpx-h3">Event FAQ</h3><div class="tpx-faq">' + qa.map(function (q) {
      return '<details><summary>' + esc(q[0]) + '</summary><p>' + esc(q[1]) + '</p></details>';
    }).join('') + '</div>';

    html += '<h3 class="tpx-h3">Simulate</h3><div class="tpx-infolinks">' +
      '<a class="tpx-infolink" href="/simulator?id=' + encodeURIComponent(ev.id) + '">Simulate this event ↗</a></div>' +
      '<p class="tpx-note">A what-if simulation from our ratings. It does not change real results.</p>';

    html += '<div class="tpx-srcline">Event data: ' + (sourceLink(ev) || 'Unknown') +
      (extra ? ' · Prize split from the BLAST event page.' : '') + '</div>';
    return html;
  }

  var PROD_ORIGIN = 'https://rl-career-mode.vercel.app';

  // Short, spoiler-free description used for the meta tags and structured data.
  function eventDescription(ev) {
    var parts = [ev.name + ' — ' + fmtRange(ev.start, ev.end) + '.'];
    if (ev.region) parts.push('Region: ' + ev.region + '.');
    if (ev.location) parts.push('Location: ' + ev.location + '.');
    if (ev.prize) parts.push('Prize pool: ' + ev.prize + '.');
    parts.push('Teams, standings, bracket and match results on Road To Pro.');
    return parts.join(' ');
  }

  function setMetaContent(sel, value) {
    var el = document.head.querySelector(sel);
    if (!el) return;
    if (el.tagName === 'LINK') el.setAttribute('href', value);
    else el.setAttribute('content', value);
  }

  // schema.org SportsEvent built only from real event fields. No winner is named here.
  function eventJsonLd(ev) {
    var pageUrl = PROD_ORIGIN + '/tournament?id=' + encodeURIComponent(ev.id);
    var ld = {
      '@context': 'https://schema.org',
      '@type': 'SportsEvent',
      name: ev.name,
      description: eventDescription(ev),
      url: pageUrl,
      image: PROD_ORIGIN + '/assets/og.png',
      sport: 'Rocket League'
    };
    if (ev.start) ld.startDate = ev.start;
    if (ev.end || ev.start) ld.endDate = ev.end || ev.start;
    ld.eventStatus = 'https://schema.org/EventScheduled';
    if (ev.location) {
      if (/\bonline\b/i.test(ev.location)) {
        ld.eventAttendanceMode = 'https://schema.org/OnlineEventAttendanceMode';
      } else {
        ld.eventAttendanceMode = 'https://schema.org/OfflineEventAttendanceMode';
        ld.location = { '@type': 'Place', name: ev.location };
      }
    }
    if (/RLCS|Rocket League Championship/i.test(ev.name)) {
      ld.organizer = { '@type': 'Organization', name: 'Rocket League Championship Series' };
    }
    var teams = (ev.teamList || []).map(function (t) { return t && t.name; }).filter(Boolean);
    if (teams.length) ld.competitor = teams.map(function (n) { return { '@type': 'SportsTeam', name: n }; });
    return ld;
  }

  // Event page head: title, description, canonical and SportsEvent JSON-LD.
  function paintEventHead(ev) {
    if (!EVENT_PAGE || !ev) return;
    var desc = eventDescription(ev);
    document.title = ev.name + ' — Road To Pro';
    setMetaContent('meta[name="description"]', desc);
    setMetaContent('meta[property="og:title"]', ev.name + ' — Road To Pro');
    setMetaContent('meta[property="og:description"]', desc);
    setMetaContent('meta[name="twitter:title"]', ev.name + ' — Road To Pro');
    setMetaContent('meta[name="twitter:description"]', desc);
    var canonical = PROD_ORIGIN + '/tournament?id=' + encodeURIComponent(ev.id);
    setMetaContent('link[rel="canonical"]', canonical);
    setMetaContent('meta[property="og:url"]', canonical);
    var script = document.getElementById('tpxEventLd');
    if (!script) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.id = 'tpxEventLd';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(eventJsonLd(ev)).replace(/</g, '\\u003c');
  }

  function renderDrawer(ev) {
    if (!ev) return;
    stopNextClock();
    var stageCount = stagesWithRows(ev).length;
    var tabs = [['overview', 'Overview']];
    if (stageCount) tabs.push(['standings', 'Standings']);
    tabs.push(['bracket', 'Bracket']);
    if (ev.matches.length) tabs.push(['matches', 'Matches']);
    tabs.push(['teams', 'Teams']);
    tabs.push(['info', 'Event info']);
    var body = state.tab === 'standings' ? renderStandings(ev)
      : state.tab === 'bracket' ? renderBracket(ev)
      : state.tab === 'matches' ? renderMatches(ev)
      : state.tab === 'teams' ? renderTeams(ev)
      : state.tab === 'info' ? renderInfo(ev)
      : renderOverview(ev);
    $('#tpxDrawer').classList.toggle('tpx-wide', state.tab === 'bracket');
    /* On the event page the event name is the page heading. */
    var tTag = EVENT_PAGE ? 'h1' : 'h2';
    $('#tpxDrawer').innerHTML =
      '<div class="tpx-dhead">' +
        '<div class="tpx-dtitle"><div class="tpx-dkicker">' + esc(ev.season) + ' · ' + esc(ev.region) + '</div>' +
        '<' + tTag + ' id="tpxDTitle">' + esc(ev.name) + '</' + tTag + '><p>' + esc(fmtRange(ev.start, ev.end)) + (ev.location ? ' · ' + esc(ev.location) : '') + '</p></div>' +
        (EVENT_PAGE ? '<a class="tpx-eventback" href="/tournaments">← All tournaments</a>' : '<button type="button" class="tpx-x" id="tpxClose" aria-label="Close">×</button>') +
      '</div>' +
      '<div class="tpx-dmeta">' +
        '<span class="tag">' + esc(ev.status === 'live' ? (hasLiveMatch(ev) ? 'Live' : 'Match day') : ev.status === 'upcoming' ? 'Upcoming' : 'Completed') + '</span>' +
        (ev.prize ? '<span>' + esc(ev.prize) + '</span>' : '<span class="unknown">Prize unknown</span>') +
        '<span>' + (has(ev.teams) ? ev.teams + ' teams' : 'Team count unknown') + '</span>' +
        '<span>' + ev.matches.length + ' matches</span>' +
        sourceLink(ev) +
        (EVENT_PAGE ? '<button type="button" class="tpx-spoiler" id="tpxSpoiler" aria-pressed="true" title="Winners and scores are hidden. Click to show them.">Spoilers hidden</button>'
          : '<a class="tpx-src tpx-permalink" href="/tournament?id=' + encodeURIComponent(ev.id) + '" target="_blank" rel="noopener">Event page ↗</a>') +
      '</div>' +
      nextBanner(ev) +
      '<div class="tpx-tabs" role="tablist" aria-label="Event sections">' + tabs.map(function (t) {
        var on = state.tab === t[0];
        return '<button type="button" role="tab" id="tpxTab-' + t[0] + '" aria-controls="tpxTabPanel" data-tab="' + t[0] + '" class="' + (on ? 'on' : '') + '" aria-selected="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '">' + t[1] + (t[0] === 'standings' && stageCount ? ' <small>' + stageCount + '</small>' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="tpx-dbody" id="tpxTabPanel" role="tabpanel" tabindex="-1" aria-labelledby="tpxTab-' + esc(state.tab) + '">' + body + '</div>';
    startNextClock();
    if (EVENT_PAGE) paintSpoiler();
  }

  /* ------------------------------ CSV ------------------------------ */
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function exportCsv() {
    var rows = filtered();
    var lines = [['Event', 'Season', 'Start', 'End', 'Region', 'Teams', 'Prize', 'Champion', 'Runner-up', 'Source']];
    rows.forEach(function (e) {
      var hide = spoilersOn(e);
      lines.push([e.name, e.season, e.start, e.end, e.region, has(e.teams) ? e.teams : '', e.prize || '', hide ? '' : (e.champion || ''), hide ? '' : (e.runnerUp || ''), e.source]);
    });
    var csv = lines.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'rlcs-tournaments.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ------------------------------ live refresh ------------------------------ */
  function paintUpdated() {
    var el = $('#tpxUpdated');
    if (!el) return;
    if (state.updated) {
      el.textContent = 'Scores updated ' + new Date(state.updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } else {
      el.textContent = 'Live scores update every few seconds';
    }
  }

  function recomputeStandings(ev) {
    if (!ev.standings.length) return;
    ev.standings = ev.standings.map(function (s) {
      var rows = {};
      ev.matches.forEach(function (m) {
        if (m.stage !== s.stage || !m.a || !m.b || m.sa == null || m.sb == null) return;
        var need = boNeed(m.type);
        if (m.sa < need && m.sb < need) return;
        var A = rows[m.a] || (rows[m.a] = { team: m.a, w: 0, l: 0, gw: 0, gl: 0 });
        var B = rows[m.b] || (rows[m.b] = { team: m.b, w: 0, l: 0, gw: 0, gl: 0 });
        A.gw += m.sa; A.gl += m.sb; B.gw += m.sb; B.gl += m.sa;
        if (m.sa > m.sb) { A.w++; B.l++; } else { B.w++; A.l++; }
      });
      return {
        stage: s.stage,
        rows: Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (x, y) {
          return y.w - x.w || ((y.gw - y.gl) - (x.gw - x.gl)) || y.gw - x.gw || x.team.localeCompare(y.team);
        })
      };
    }).filter(function (s) { return s.rows.length; });
  }

  function recomputeFinal(ev) {
    var gf = null;
    ev.matches.forEach(function (m) {
      if (!/grand final/i.test(m.name)) return;
      if (!gf || String(m.at) > String(gf.at)) gf = m;
    });
    if (!gf || gf.sa == null || gf.sb == null) return;
    var need = boNeed(gf.type);
    if (gf.sa < need && gf.sb < need) return;
    ev.champion = gf.sa > gf.sb ? gf.a : gf.b;
    ev.runnerUp = gf.sa > gf.sb ? gf.b : gf.a;
  }

  function applyLive(ev, raw) {
    var by = {};
    ev.matches.forEach(function (m) { by[m.stage + '|' + m.name] = m; });
    raw.forEach(function (r) {
      var ts = r.teams || [];
      if (ts.length < 2 || !ts[0].team || !ts[1].team) return;
      // Do not take a score for a match that starts more than 30 minutes from now.
      var startMs = r.scheduledAt ? new Date(r.scheduledAt).getTime() : NaN;
      if (isFinite(startMs) && startMs > Date.now() + SOON_MS) return;
      var key = r.stageName + '|' + r.matchName;
      var m = by[key];
      if (!m) {
        m = { stage: r.stageName, name: r.matchName, sid: sidFor(r.stageName, r.matchName), type: r.matchType, date: '', at: '', a: '', b: '', sa: null, sb: null, winner: '' };
        ev.matches.push(m);
        by[key] = m;
      }
      var a = ts[0].team.name, b = ts[1].team.name;
      var sa = ts[0].score, sb = ts[1].score;
      var ta = ts[0].team.id, tb = ts[1].team.id;
      if (m.a && m.a === b && m.a !== a) { var tn = a; a = b; b = tn; var sn = sa; sa = sb; sb = sn; var ti = ta; ta = tb; tb = ti; }
      m.a = a; m.b = b;
      m.tidA = ta || '';
      m.tidB = tb || '';
      m.mid = r.matchId || m.mid || '';
      m.type = r.matchType || m.type;
      m.at = r.scheduledAt || m.at;
      m.date = (r.scheduledAt || '').slice(0, 10) || m.date;
      if (sa === 0 && sb === 0) { m.sa = null; m.sb = null; }
      else { m.sa = typeof sa === 'number' ? sa : null; m.sb = typeof sb === 'number' ? sb : null; }
      var need = boNeed(m.type);
      m.winner = (m.sa != null && m.sb != null && (m.sa >= need || m.sb >= need)) ? (m.sa > m.sb ? 'a' : 'b') : '';
      recordScore(m);
    });
    // Keep the source order (stage, then match). Sorting by start time would mix the rounds.
    recomputeStandings(ev);
    recomputeFinal(ev);
  }

  /* ------------------------------ full bracket feed ------------------------------ */
  var BRACKET_CACHE = {};
  var BRACKET_AT = {};

  function fetchBrackets(ev) {
    if (!BRACKET_CACHE[ev.id]) {
      BRACKET_CACHE[ev.id] = fetchWithTimeout('https://api.blast.tv/v2/games/rl/tournaments/' + encodeURIComponent(ev.id) + '/brackets', { cache: 'no-store' }, 8000)
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .catch(function (err) { delete BRACKET_CACHE[ev.id]; throw err; });
    }
    return BRACKET_CACHE[ev.id];
  }

  function mergeBracket(ev, groups) {
    var all = [];
    groups.forEach(function (g) { (g.matches || []).forEach(function (b) { all.push({ g: g, b: b }); }); });
    var feeds = {};
    all.forEach(function (row) {
      ['winnerGoesTo', 'loserGoesTo'].forEach(function (kind) {
        var target = row.b[kind];
        if (!target || !target.seriesUUID) return;
        var t = feeds[target.seriesUUID] || (feeds[target.seriesUUID] = {});
        t[target.bracketPosition] = { kind: kind === 'winnerGoesTo' ? 'Winner' : 'Loser', name: row.b.name };
      });
    });
    var byKey = {};
    ev.matches.forEach(function (m) { byKey[m.stage + '|' + m.name] = m; });
    all.forEach(function (row) {
      var b = row.b, stage = row.g.label || row.g.tournamentName || 'Playoffs';
      var feed = feeds[b.uuid] || {};
      var fa = !b.teamA && feed.POSITION_A ? feed.POSITION_A : null;
      var fb = !b.teamB && feed.POSITION_B ? feed.POSITION_B : null;
      var done = !!b.isCompleted;
      var played = done || b.isLive || b.teamAScore > 0 || b.teamBScore > 0;
      var mapped = {
        stage: stage,
        name: b.name || 'Match',
        sid: sidFor(stage, b.name || 'Match'),
        type: b.type || '',
        date: (b.timeOfSeries || '').slice(0, 10),
        at: b.timeOfSeries || '',
        a: b.teamA ? b.teamA.name : (fa ? fa.kind + ' from ' + fa.name : ''),
        b: b.teamB ? b.teamB.name : (fb ? fb.kind + ' from ' + fb.name : ''),
        sa: played ? b.teamAScore : null,
        sb: played ? b.teamBScore : null,
        winner: done ? (b.teamAScore > b.teamBScore ? 'a' : b.teamBScore > b.teamAScore ? 'b' : '') : '',
        mid: b.uuid || '',
        tidA: b.teamA ? b.teamA.uuid : '',
        tidB: b.teamB ? b.teamB.uuid : '',
        pa: !!fa,
        pb: !!fb
      };
      var key = stage + '|' + mapped.name;
      var old = byKey[key];
      if (old) {
        Object.keys(mapped).forEach(function (k) { old[k] = mapped[k]; });
      } else {
        ev.matches.push(mapped);
        byKey[key] = mapped;
      }
    });
  }

  function loadBrackets(ev) {
    BRACKET_AT[ev.id] = Date.now();
    fetchBrackets(ev).then(function (groups) {
      if (!Array.isArray(groups)) return;
      mergeBracket(ev, groups);
      var keep = snapshotScroll();
      var focus = focusKey();
      render();
      if (state.open === ev.id) {
        renderDrawer(ev);
        openPendingMatch(ev);
      }
      restoreScroll(keep);
      restoreFocus(focus);
    }).catch(function () {});
  }

  // Pull a fresh bracket for the open event, at most once every five minutes.
  function refreshBrackets(ev) {
    if (!ev || ev.status !== 'live') return;
    if (Date.now() - (BRACKET_AT[ev.id] || 0) < 300000) return;
    BRACKET_AT[ev.id] = Date.now();
    delete BRACKET_CACHE[ev.id];
    loadBrackets(ev);
  }

  // Remember the keyboard focus inside the drawer, so a redraw does not move it.
  function focusKey() {
    var el = document.activeElement;
    var host = $('#tpxDrawer');
    if (!host || !el || !host.contains(el)) return null;
    var key = { id: el.id || '', attrs: [], stage: state.stage, tab: state.tab };
    ['data-m', 'data-tab', 'data-next-open', 'data-open'].forEach(function (a) {
      if (el.hasAttribute(a)) key.attrs.push([a, el.getAttribute(a)]);
    });
    return key;
  }

  function restoreFocus(key) {
    if (!key) return;
    var host = $('#tpxDrawer');
    if (!host) return;
    var found = key.id ? document.getElementById(key.id) : null;
    if (!found && key.attrs.length) {
      var sel = key.attrs.map(function (p) {
        return '[' + p[0] + '="' + String(p[1]).replace(/"/g, '\\"') + '"]';
      }).join('');
      try { found = host.querySelector(sel); } catch (e) { found = null; }
    }
    if (!found && key.tab) found = host.querySelector('[data-tab="' + key.tab + '"]');
    if (found && typeof found.focus === 'function') {
      try { found.focus({ preventScroll: true }); } catch (e) { found.focus(); }
    }
    var stageSel = document.getElementById('tpxStageSel');
    if (stageSel) stageSel.value = String(key.stage || 0);
  }

  function snapshotScroll() {
    var body = $('#tpxDrawer .tpx-dbody');
    return {
      y: window.scrollY,
      drawer: body ? body.scrollTop : 0,
      brackets: $$('.tpx-bscroll').map(function (el) { return el.scrollLeft; })
    };
  }

  function restoreScroll(s) {
    window.scrollTo(0, s.y);
    var body = $('#tpxDrawer .tpx-dbody');
    if (body) body.scrollTop = s.drawer;
    $$('.tpx-bscroll').forEach(function (el, i) {
      if (s.brackets[i] != null) el.scrollLeft = s.brackets[i];
    });
  }

  // A short fingerprint of the live data. The page only redraws when it changes.
  function liveSignature() {
    var out = [];
    EVENTS.forEach(function (ev) {
      if (ev.src !== 'blast' || ev.status === 'completed') return;
      out.push(ev.id + ':' + ev.status);
      ev.matches.forEach(function (m) {
        out.push([m.sid, m.sa, m.sb, m.winner, m.at, matchState(m, ev)].join('/'));
      });
    });
    return out.join('|');
  }

  // Poll BLAST quickly while a match is open, and slower on the list pages.
  function refreshLive() {
    if (REFRESH_TIMER) { clearTimeout(REFRESH_TIMER); REFRESH_TIMER = null; }
    Promise.resolve(pollLive()).then(scheduleRefresh, scheduleRefresh);
  }

  function scheduleRefresh() {
    if (REFRESH_TIMER) clearTimeout(REFRESH_TIMER);
    var wait = document.visibilityState === 'hidden' ? 30000 : (MATCH_VIEW ? 5000 : 15000);
    REFRESH_TIMER = setTimeout(refreshLive, wait);
  }

  function pollLive() {
    // The date can cross while the page is open, so work out live status again on every poll.
    EVENTS.forEach(function (e) { if (e.src === 'blast') e.status = statusOf(e); });
    if (document.visibilityState === 'hidden') return;
    // Only events with a match that is starting soon or in progress are checked.
    var live = EVENTS.filter(function (e) {
      return e.status === 'live' && e.src === 'blast' && e.matches.some(matchNearNow);
    });
    if (!live.length) {
      paintUpdated();
      // No scores to fetch, but the banner must still follow the clock.
      if (state.open) rerenderNextBanner();
      return;
    }
    var before = liveSignature();
    var ok = false;
    Promise.all(live.map(function (ev) {
      return fetchWithTimeout('https://api.blast.tv/v2/tournaments/' + encodeURIComponent(ev.id) + '/matches', { cache: 'no-store' }, 8000)
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (raw) {
          applyLive(ev, raw);
          ok = true;
          if (MATCH_VIEW && MATCH_VIEW.ev === ev) {
            var r = findRawMatch(raw, MATCH_VIEW.m);
            if (r) syncMatchScore(ev, MATCH_VIEW.m, r);
            refreshOpenMatch(ev);
          }
        })
        .catch(function () {});
    })).then(function () {
      if (!ok) { paintUpdated(); return; }
      state.updated = Date.now();
      paintUpdated();
      var openEv = state.open ? EVENTS.find(function (x) { return x.id === state.open; }) : null;
      if (openEv) refreshBrackets(openEv);
      if (liveSignature() === before) return;
      var keep = snapshotScroll();
      var focus = focusKey();
      render();
      renderUpcoming();
      if (openEv) renderDrawer(openEv);
      restoreScroll(keep);
      restoreFocus(focus);
    });
  }

  /* ------------------------------ events ------------------------------ */
  function bind() {
    $('#tpxSearch').addEventListener('input', function (e) { state.q = e.target.value; render(); writeUrl(); });
    $('#tpxSeason').addEventListener('change', function (e) { state.season = e.target.value; render(); writeUrl(true); });
    $('#tpxReset').addEventListener('click', clearFilters);
    $('#tpxCsv').addEventListener('click', exportCsv);
    var views = $('#tpxViews');
    if (views) views.addEventListener('click', function (e) {
      var b = e.target.closest('[data-view]');
      if (!b || b.dataset.view === state.view) return;
      state.view = b.dataset.view;
      state.champReveal = false;
      render();
      writeUrl(true);
    });
    var champsHost = $('#tpxChamps');
    if (champsHost) champsHost.addEventListener('click', function (e) {
      if (!e.target.closest('[data-reveal-all]')) return;
      state.champReveal = true;
      renderChampions();
    });
    var spoiler = $('#tpxSpoiler');
    if (spoiler) spoiler.addEventListener('click', function () { setSpoiler(!state.spoiler); });

    $('#tpxRegions').addEventListener('click', function (e) {
      var b = e.target.closest('[data-region]');
      if (!b) return;
      state.region = b.dataset.region;
      render();
      writeUrl(true);
    });
    $('#tpxTypes').addEventListener('click', function (e) {
      var b = e.target.closest('[data-type]');
      if (!b) return;
      state.type = b.dataset.type;
      render();
      writeUrl(true);
    });

    $('#tpxTable').addEventListener('click', function (e) {
      var sortBtn = e.target.closest('[data-sortkey]');
      if (sortBtn) {
        var k = sortBtn.dataset.sortkey;
        if (state.sort === k) state.dir = -state.dir;
        else { state.sort = k; state.dir = k === 'name' ? 1 : -1; }
        renderTable();
        writeUrl(true);
        return;
      }
      // A champion or event link keeps its own behaviour.
      if (e.target.closest('a[href]')) return;
      var row = e.target.closest('[data-open]');
      if (row) goEvent(row.dataset.open);
    });
    $('#tpxTable').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('a[href]')) return;
      var row = e.target.closest('tr[data-open]');
      if (!row) return;
      e.preventDefault();
      goEvent(row.dataset.open);
    });

    $('#tpxUpRail').addEventListener('click', function (e) {
      var b = e.target.closest('[data-open]');
      if (b) goEvent(b.dataset.open);
    });

    $('#tpxDrawer').addEventListener('click', function (e) {
      // A link inside a card keeps its own behaviour and must not open the match behind it.
      if (e.target.closest('a[href]')) return;
      var revealBtn = e.target.closest('[data-reveal-event]');
      if (revealBtn) { revealEvent(revealBtn.getAttribute('data-reveal-event')); return; }
      if (e.target.closest('#tpxSpoiler')) { setSpoiler(!state.spoiler); return; }
      var tab = e.target.closest('[data-tab]');
      if (tab) {
        if (tab.getAttribute('aria-disabled') === 'true') return;
        state.tab = tab.dataset.tab;
        state.stage = 0;
        renderDrawer(EVENTS.find(function (x) { return x.id === state.open; }));
        return;
      }
      if (e.target.id === 'tpxClose' || e.target.closest('#tpxClose')) { closeDrawer(); return; }
      var nb = e.target.closest('[data-next-open]');
      if (nb) {
        var nev = EVENTS.find(function (x) { return x.id === state.open; });
        var nm = nev && nev.matches[Number(nb.dataset.nextOpen)];
        if (nm) openMatch(nev, nm, nb);
        return;
      }
      var mr = e.target.closest('[data-m]');
      if (mr) {
        var ev = EVENTS.find(function (x) { return x.id === state.open; });
        var m = ev && ev.matches[Number(mr.dataset.m)];
        if (m) openMatch(ev, m, mr);
      }
    });
    $('#tpxDrawer').addEventListener('keydown', function (e) {
      if (e.target.closest && e.target.closest('[role="tab"]') &&
          (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End')) {
        var tabList = $$('#tpxDrawer [role="tab"]');
        var at = tabList.indexOf(e.target.closest('[role="tab"]'));
        if (at !== -1) {
          e.preventDefault();
          var next = e.key === 'Home' ? 0 : e.key === 'End' ? tabList.length - 1
            : (at + (e.key === 'ArrowRight' ? 1 : -1) + tabList.length) % tabList.length;
          var tabName = tabList[next].getAttribute('data-tab');
          state.tab = tabName;
          state.stage = 0;
          renderDrawer(EVENTS.find(function (x) { return x.id === state.open; }));
          var fresh = document.getElementById('tpxTab-' + tabName);
          if (fresh) fresh.focus();
        }
        return;
      }
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var el = e.target.closest('[data-m]');
      if (!el) return;
      e.preventDefault();
      var ev = EVENTS.find(function (x) { return x.id === state.open; });
      var m = ev && ev.matches[Number(el.dataset.m)];
      if (m) openMatch(ev, m, el);
    });
    $('#tpxMatch').addEventListener('click', function (e) {
      var share = e.target.closest('#tpxMShare');
      if (share) {
        if (MATCH_VIEW) copyMatchLink(MATCH_VIEW.ev, MATCH_VIEW.m, share);
        return;
      }
      if (e.target.closest('#tpxMClose') || e.target.closest('#tpxMBack')) closeMatch();
    });
    $('#tpxDrawer').addEventListener('change', function (e) {
      if (e.target.id === 'tpxStageSel') {
        state.stage = Number(e.target.value) || 0;
        renderDrawer(EVENTS.find(function (x) { return x.id === state.open; }));
      }
    });
    $('#tpxScrim').addEventListener('click', closeDrawer);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('#tpxMatch').hidden) { closeMatch(); return; }
        if (state.open) { closeDrawer(); return; }
      }
      if (e.key !== 'Tab') return;
      var scope = !$('#tpxMatch').hidden ? '#tpxMatch' : (state.open ? '#tpxDrawer' : '');
      if (!scope) return;
      var f = $$(scope + ' button, ' + scope + ' a, ' + scope + ' select, ' + scope + ' [tabindex]')
        .filter(function (el) { return !el.disabled && el.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  /* ------------------------------ start ------------------------------ */
  readUrlState();
  if ($('#tpxSearch')) $('#tpxSearch').value = state.q;
  renderKpis();
  renderSeasons();
  renderUpcoming();
  render();
  bind();
  paintSpoiler();
  paintUpdated();
  window.addEventListener('popstate', function () {
    HISTORY_GUARD = true;
    try {
      if (!EVENT_PAGE) {
        readUrlState();
        if ($('#tpxSearch')) $('#tpxSearch').value = state.q;
        renderSeasons();
        render();
        return;
      }
      var p;
      try { p = new URLSearchParams(location.search); } catch (e) { return; }
      var id = p.get('id') || '';
      var sid = p.get('match') || '';
      var ev = EVENTS.find(function (x) { return x.id === id; });
      if (!ev) return;
      if (!sid) { if (MATCH_VIEW) closeMatch(); return; }
      var m = ev.matches.find(function (x) { return x.sid === sid; });
      if (m) openMatch(ev, m, null);
    } finally { HISTORY_GUARD = false; }
  });
  (function () {
    var id = '', match = '';
    try {
      var qp = new URLSearchParams(location.search);
      id = qp.get('id') || qp.get('event') || '';
      match = qp.get('match') || '';
    } catch (e) {}
    PENDING_MATCH = match;
    if (id && EVENTS.some(function (e) { return e.id === id; })) openEventById(id);
    else if (EVENT_PAGE) window.location.replace('/tournaments');
  })();
  refreshLive();
  EVENTS.filter(hasBracketSource).forEach(loadBrackets);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') refreshLive();
  });

  if (!EVENTS.length) {
    $('#tpxEmpty').hidden = false;
    $('#tpxEmpty').textContent = 'Tournament data is not available yet.';
  }
})();
