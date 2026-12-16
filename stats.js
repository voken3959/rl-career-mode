/* Stats centre: player and team career numbers from assets/pro-players.js,
   plus a series and scorelines explorer built from assets/tournaments.json.
   No numbers are filled in. A missing stat shows "Unknown". */
(function () {
  'use strict';

  var $ = function (sel) { return document.querySelector(sel); };
  var RAW = window.PRO_PLAYERS || {};
  var META = window.PRO_PLAYERS_META || {};
  var TEAM_BY_NAME = window.TEAM_BY_NAME || new Map();
  var PLAYERS = Object.keys(RAW).map(function (k) { return RAW[k]; }).filter(Boolean);

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MIN_CHOICES = [0, 50, 100, 250, 500];
  var state = {
    tab: 'players',
    q: '',
    region: 'all',
    role: 'all',
    min: 0,
    pSort: 'rating', pDir: -1,
    tSort: 'rating', tDir: -1,
    season: 'all',
    sRegion: 'all',
    team: '',
    board: 'winpct'
  };

  /* ---------- series data (loaded the first time the series tab opens) ---------- */
  var seriesRows = null;
  var seriesSkipped = 0;
  var seriesGenerated = '';
  var seriesPromise = null;
  var seriesLoading = false;
  var seriesTeams = [];

  function has(v) { return typeof v === 'number' && isFinite(v); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function enc(v) { return encodeURIComponent(String(v == null ? '' : v)); }
  function stat(p) { return (p && p.stats) || {}; }
  function n(v, digits) { return has(v) ? v.toFixed(digits) : '<span class="unknown">Unknown</span>'; }
  function pct(v, digits) { return has(v) ? v.toFixed(digits) + '%' : '<span class="unknown">Unknown</span>'; }
  function games(v) { return has(v) ? String(Math.round(v)) : '<span class="unknown">Unknown</span>'; }
  function fmtDate(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
    if (!m) return 'Unknown';
    return Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1];
  }
  function num(v) { return Number(v).toLocaleString('en-US'); }
  function teamKnown(name) {
    return !!(TEAM_BY_NAME && typeof TEAM_BY_NAME.has === 'function' && TEAM_BY_NAME.has(name));
  }
  function crest(name, size) {
    var t = (TEAM_BY_NAME && typeof TEAM_BY_NAME.get === 'function' ? TEAM_BY_NAME.get(name) : null) || { name: name, real: true };
    try { return window.crestSvg ? window.crestSvg(t, size || 20) : ''; } catch (e) { return ''; }
  }
  function teamCell(name) {
    if (!name) return '<span class="unknown">Unknown</span>';
    var inner = crest(name, 20) + '<span>' + esc(name) + '</span>';
    if (!teamKnown(name)) return '<span class="stx-team">' + inner + '</span>';
    return '<a class="stx-team" href="/team?name=' + enc(TEAM_BY_NAME.get(name).name || name) + '">' + inner + '</a>';
  }
  function playerCell(p) {
    var cc = String(p.country || '').toLowerCase();
    var flag = '';
    if (/^[a-z]{2}$/.test(cc)) {
      flag = typeof window.rtpFlagHtml === 'function'
        ? window.rtpFlagHtml(cc, 'stx-flag')
        : '<span class="rtp-flag stx-flag" role="img" aria-label="' + cc.toUpperCase() + '" title="' + cc.toUpperCase() + '">' + cc.toUpperCase() + '</span>';
    }
    return '<span class="stx-player">' + flag + '<a href="/database?player=' + enc(p.name) + '">' + esc(p.name) + '</a></span>';
  }

  var P_COLS = [
    { key: 'games', label: 'Games', get: function (p) { return stat(p).games; }, fmt: games },
    { key: 'rating', label: 'Rating', get: function (p) { return stat(p).rating; }, fmt: function (v) { return n(v, 2); } },
    { key: 'goals', label: 'Goals / game', get: function (p) { return stat(p).goalsPerGame; }, fmt: function (v) { return n(v, 2); } },
    { key: 'assists', label: 'Assists / game', get: function (p) { return stat(p).assistsPerGame; }, fmt: function (v) { return n(v, 2); } },
    { key: 'saves', label: 'Saves / game', get: function (p) { return stat(p).savesPerGame; }, fmt: function (v) { return n(v, 2); } },
    { key: 'shooting', label: 'Shooting', get: function (p) { return stat(p).shootingPct; }, fmt: function (v) { return pct(v, 1); } },
    { key: 'demos', label: 'Demos / game', get: function (p) { return stat(p).demosPerGame; }, fmt: function (v) { return n(v, 2); } },
    { key: 'xg', label: 'xG / game', get: function (p) { return stat(p).xgPerGame; }, fmt: function (v) { return n(v, 2); } },
    { key: 'gpar', label: 'GPAR %', get: function (p) { return stat(p).gpar; }, fmt: function (v) { return pct(v, 1); } },
    { key: 'win', label: 'Win %', get: function (p) { return stat(p).winPct; }, fmt: function (v) { return pct(v, 1); } }
  ];

  var T_COLS = [
    { key: 'players', label: 'Players', get: function (t) { return t.players; }, fmt: games },
    { key: 'games', label: 'Games', get: function (t) { return t.games; }, fmt: games },
    { key: 'rating', label: 'Rating', get: function (t) { return t.rating; }, fmt: function (v) { return n(v, 2); } },
    { key: 'goals', label: 'Goals / game', get: function (t) { return t.goals; }, fmt: function (v) { return n(v, 2); } },
    { key: 'assists', label: 'Assists / game', get: function (t) { return t.assists; }, fmt: function (v) { return n(v, 2); } },
    { key: 'saves', label: 'Saves / game', get: function (t) { return t.saves; }, fmt: function (v) { return n(v, 2); } },
    { key: 'shooting', label: 'Shooting', get: function (t) { return t.shooting; }, fmt: function (v) { return pct(v, 1); } },
    { key: 'demos', label: 'Demos / game', get: function (t) { return t.demos; }, fmt: function (v) { return n(v, 2); } }
  ];

  function getCols() { return state.tab === 'teams' ? T_COLS : P_COLS; }
  function getSort() { return state.tab === 'teams' ? state.tSort : state.pSort; }
  function getDir() { return state.tab === 'teams' ? state.tDir : state.pDir; }
  function setSort(key, dir) {
    if (state.tab === 'teams') { state.tSort = key; state.tDir = dir; }
    else { state.pSort = key; state.pDir = dir; }
  }

  function filteredPlayers() {
    var q = state.q.trim().toLowerCase();
    return PLAYERS.filter(function (p) {
      if (state.region !== 'all' && p.region !== state.region) return false;
      if (state.role !== 'all' && p.role !== state.role) return false;
      var g = stat(p).games;
      if (state.min > 0 && !(has(g) && g >= state.min)) return false;
      if (q) {
        var hay = [p.name, p.team, p.country, p.region, p.role].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function sortList(list, key, dir, cols) {
    var col = cols.filter(function (c) { return c.key === key; })[0] || cols[cols.length - 1];
    return list.slice().sort(function (a, b) {
      var av = col.get(a), bv = col.get(b);
      var am = !has(av), bm = !has(bv);
      if (am && bm) return String(a.name || a.team).localeCompare(String(b.name || b.team));
      if (am) return 1;
      if (bm) return -1;
      return (av - bv) * dir || String(a.name || a.team).localeCompare(String(b.name || b.team));
    });
  }

  function regionsFor(items) {
    var count = {};
    items.forEach(function (x) { if (x.region) count[x.region] = (count[x.region] || 0) + 1; });
    return Object.keys(count).sort(function (a, b) { return count[b] - count[a] || a.localeCompare(b); });
  }

  function fillSelect(el, values, first) {
    if (!el) return;
    var html = '<option value="all">' + first + '</option>';
    values.forEach(function (v) { html += '<option value="' + esc(v) + '">' + esc(v) + '</option>'; });
    el.innerHTML = html;
  }

  function teamStrength(rows) {
    var by = new Map();
    rows.forEach(function (p) {
      var st = stat(p);
      if (!has(st.games) || st.games <= 0 || !p.team) return;
      var rec = by.get(p.team);
      if (!rec) {
        rec = { team: p.team, players: 0, games: 0, regions: {}, acc: {}, weight: {}, goals: 0, shots: 0 };
        by.set(p.team, rec);
      }
      rec.players++;
      rec.games += st.games;
      if (p.region) rec.regions[p.region] = (rec.regions[p.region] || 0) + 1;
      [['rating', 'rating'], ['goals', 'goalsPerGame'], ['assists', 'assistsPerGame'], ['saves', 'savesPerGame'], ['demos', 'demosPerGame']].forEach(function (pair) {
        var v = st[pair[1]];
        if (!has(v)) return;
        rec.acc[pair[0]] = (rec.acc[pair[0]] || 0) + v * st.games;
        rec.weight[pair[0]] = (rec.weight[pair[0]] || 0) + st.games;
      });
      if (has(st.goals) && has(st.shots)) { rec.goals += st.goals; rec.shots += st.shots; }
    });
    var list = [];
    by.forEach(function (r) {
      var region = Object.keys(r.regions).sort(function (a, b) { return r.regions[b] - r.regions[a] || a.localeCompare(b); })[0] || '';
      list.push({
        team: r.team,
        region: region,
        players: r.players,
        games: r.games,
        rating: r.weight.rating ? r.acc.rating / r.weight.rating : null,
        goals: r.weight.goals ? r.acc.goals / r.weight.goals : null,
        assists: r.weight.assists ? r.acc.assists / r.weight.assists : null,
        saves: r.weight.saves ? r.acc.saves / r.weight.saves : null,
        shooting: r.shots > 0 ? (r.goals / r.shots) * 100 : null,
        demos: r.weight.demos ? r.acc.demos / r.weight.demos : null
      });
    });
    return list;
  }

  function headHtml() {
    var cols = getCols();
    var sort = getSort(), dir = getDir();
    var html = '<tr><th class="stx-rank" scope="col">#</th><th scope="col">' + (state.tab === 'teams' ? 'Team' : 'Player') + '</th>';
    if (state.tab === 'players') html += '<th scope="col">Team</th><th scope="col" class="stx-region">Region</th><th scope="col" class="stx-role">Role</th>';
    else html += '<th scope="col">Region</th>';
    cols.forEach(function (c) {
      var on = sort === c.key;
      html += '<th scope="col" class="num' + (on ? ' on' : '') + '"' + (on ? ' aria-sort="' + (dir === -1 ? 'descending' : 'ascending') + '"' : '') + '>' +
        '<button type="button" data-sort="' + c.key + '" aria-label="Sort by ' + esc(c.label) + '">' + c.label + (on ? ' <span class="arrow" aria-hidden="true">' + (dir === -1 ? '▼' : '▲') + '</span>' : '') + '</button></th>';
    });
    return html + '</tr>';
  }

  function teamRows() {
    var q = state.q.trim().toLowerCase();
    var rows = teamStrength(PLAYERS);
    return rows.filter(function (t) {
      if (state.region !== 'all' && t.region !== state.region) return false;
      if (q && (t.team + ' ' + t.region).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }

  function render() {
    var cols = getCols();
    var sort = getSort(), dir = getDir();
    var rows = state.tab === 'teams' ? teamRows() : filteredPlayers();
    rows = sortList(rows, sort, dir, cols);
    var col = cols.filter(function (c) { return c.key === sort; })[0] || cols[cols.length - 1];

    $('#stxHead').innerHTML = headHtml();
    var rank = 0;
    $('#stxBody').innerHTML = rows.map(function (row) {
      var value = col.get(row);
      var place = has(value) ? String(++rank) : '–';
      var html = '<tr><td class="num stx-rank">' + place + '</td>';
      if (state.tab === 'teams') {
        html += '<td class="stx-name">' + teamCell(row.team) + '</td>';
        html += '<td><span class="stx-tag">' + esc(row.region || '–') + '</span></td>';
      } else {
        html += '<td class="stx-name">' + playerCell(row) + '</td>';
        html += '<td>' + teamCell(row.team) + '</td>';
        html += '<td class="stx-region"><span class="stx-tag">' + esc(row.region || '–') + '</span></td>';
        html += '<td class="stx-role">' + esc(row.role || '–') + '</td>';
      }
      cols.forEach(function (c) {
        var v = c.get(row);
        html += '<td class="num' + (c.key === sort ? ' on' : '') + '">' + c.fmt(v) + '</td>';
      });
      return html + '</tr>';
    }).join('');

    var cap = $('#stxCaption');
    if (cap) cap.textContent = state.tab === 'teams'
      ? 'Team career stats, built from player totals'
      : 'RLCS pro player career stats';

    var empty = $('#stxEmpty');
    empty.hidden = rows.length > 0;
    empty.textContent = state.tab === 'teams' ? 'No team matches those filters.' : 'No player matches those filters.';
    $('#stxCount').textContent = state.tab === 'teams'
      ? rows.length + (rows.length === 1 ? ' team' : ' teams')
      : rows.length + ' of ' + PLAYERS.length + ' players';
    syncUrl();
  }

  /* ---------- series and scorelines explorer ---------- */

  function seasonSort(a, b) {
    var an = parseFloat(a) || 0, bn = parseFloat(b) || 0;
    if (bn !== an) return bn - an;
    return String(b).localeCompare(String(a));
  }

  function buildSeries(data) {
    var rows = [];
    var skipped = 0;
    var events = data && Array.isArray(data.events) ? data.events : [];
    events.forEach(function (ev) {
      if (!ev) return;
      var list = Array.isArray(ev.matches) ? ev.matches : [];
      list.forEach(function (m) {
        if (!m) return;
        var saRaw = m.sa, sbRaw = m.sb;
        var sa = saRaw === null || saRaw === undefined || saRaw === '' ? NaN : Number(saRaw);
        var sb = sbRaw === null || sbRaw === undefined || sbRaw === '' ? NaN : Number(sbRaw);
        if (!isFinite(sa) || !isFinite(sb) || !m.a || !m.b || sa === sb) { skipped++; return; }
        var aWon = sa > sb;
        rows.push({
          season: ev.season ? String(ev.season) : '',
          region: ev.region ? String(ev.region) : 'Global',
          eventId: ev.id || '',
          eventName: ev.name || 'Event',
          eventType: ev.type || '',
          date: String(m.date || ev.end || ev.start || ''),
          at: String(m.at || m.date || ev.end || ev.start || ''),
          stage: String(m.stage || ''),
          round: String(m.name || ''),
          teamA: String(m.a),
          teamB: String(m.b),
          sa: sa,
          sb: sb,
          winner: aWon ? String(m.a) : String(m.b),
          loser: aWon ? String(m.b) : String(m.a),
          ws: Math.max(sa, sb),
          ls: Math.min(sa, sb)
        });
      });
    });
    rows.forEach(function (s) { s.score = s.ws + '–' + s.ls; });
    /* newest first, so team form and recent series read newest to oldest */
    rows.sort(function (x, y) {
      if (x.at !== y.at) return x.at < y.at ? 1 : -1;
      if (x.eventId !== y.eventId) return x.eventId < y.eventId ? 1 : -1;
      return 0;
    });
    return {
      rows: rows,
      skipped: skipped,
      generated: data && data.generated ? String(data.generated) : ''
    };
  }

  function loadSeries() {
    if (seriesRows) return Promise.resolve();
    if (seriesPromise) return seriesPromise;
    seriesPromise = fetch('/assets/tournaments.json')
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var built = buildSeries(data);
        seriesRows = built.rows;
        seriesSkipped = built.skipped;
        seriesGenerated = built.generated;
        seriesPromise = null;
      })
      .catch(function (err) {
        seriesPromise = null;
        throw err;
      });
    return seriesPromise;
  }

  function showSeriesState(mode) {
    var status = $('#sxStatus'), err = $('#sxError'), content = $('#sxContent');
    if (status) status.hidden = mode !== 'loading';
    if (err) err.hidden = mode !== 'error';
    if (content) content.hidden = mode !== 'ready';
  }

  function ensureSeries() {
    if (seriesRows) { renderSeries(); return; }
    if (seriesLoading) return;
    seriesLoading = true;
    showSeriesState('loading');
    loadSeries().then(function () {
      seriesLoading = false;
      initSeriesControls();
      renderSeries();
    }).catch(function (err) {
      seriesLoading = false;
      showSeriesState('error');
      var msg = $('#sxErrorMsg');
      if (msg) {
        msg.textContent = (err && err.message ? 'Details: ' + err.message + '. ' : '') +
          'Check your connection and try again. The data file is /assets/tournaments.json.';
      }
    });
  }

  function initSeriesControls() {
    var seasons = {}, regions = {};
    seriesRows.forEach(function (s) {
      if (s.season) seasons[s.season] = 1;
      if (s.region) regions[s.region] = 1;
    });
    var seasonList = Object.keys(seasons).sort(seasonSort);
    var regionList = Object.keys(regions).sort(function (a, b) {
      if (a === 'Global') return -1;
      if (b === 'Global') return 1;
      return a.localeCompare(b);
    });
    fillSelect($('#sxSeason'), seasonList, 'All seasons');
    fillSelect($('#sxRegion'), regionList, 'All regions');
    if (state.season !== 'all' && seasonList.indexOf(state.season) === -1) state.season = 'all';
    if (state.sRegion !== 'all' && regionList.indexOf(state.sRegion) === -1) state.sRegion = 'all';
    $('#sxSeason').value = state.season;
    $('#sxRegion').value = state.sRegion;
    var board = $('#sxBoard');
    if (board && ['winpct', 'wins', 'sweeps'].indexOf(state.board) === -1) state.board = 'winpct';
    if (board) board.value = state.board;
    refreshSeriesTeams();
  }

  function rowsFor(season, region) {
    if (!seriesRows) return [];
    return seriesRows.filter(function (s) {
      if (season !== 'all' && s.season !== season) return false;
      if (region !== 'all' && s.region !== region) return false;
      return true;
    });
  }

  function seriesFiltered() {
    var rows = rowsFor(state.season, state.sRegion);
    if (!state.team) return rows;
    return rows.filter(function (s) { return s.teamA === state.team || s.teamB === state.team; });
  }

  function refreshSeriesTeams() {
    var base = rowsFor(state.season, state.sRegion);
    var set = {};
    base.forEach(function (s) {
      set[s.teamA] = (set[s.teamA] || 0) + 1;
      set[s.teamB] = (set[s.teamB] || 0) + 1;
    });
    seriesTeams = Object.keys(set).sort(function (a, b) {
      return set[b] - set[a] || a.localeCompare(b);
    });
    var el = $('#sxTeam');
    if (!el) return;
    el.innerHTML = '<option value="">All teams</option>' + seriesTeams.map(function (t) {
      return '<option value="' + esc(t) + '">' + esc(t) + '</option>';
    }).join('');
    if (state.team && !set[state.team]) state.team = '';
    el.value = state.team;
  }

  function kpiHtml(label, value, sub) {
    return '<div class="sx-kpi"><span>' + esc(label) + '</span><b>' + esc(value) + '</b>' +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
  }

  function renderSeriesKpis(rows) {
    var box = $('#sxKpis');
    if (!box) return;
    if (!rows.length) {
      box.innerHTML = kpiHtml('Series', '0', 'No completed series match these filters') +
        kpiHtml('Teams', '0', '') + kpiHtml('Most common score', '–', '') + kpiHtml('Clean sweeps', '–', '');
      return;
    }
    var teams = {}, counts = {}, sweeps = 0;
    rows.forEach(function (s) {
      teams[s.teamA] = 1;
      teams[s.teamB] = 1;
      if (s.ls === 0) sweeps++;
      counts[s.score] = (counts[s.score] || 0) + 1;
    });
    var common = Object.keys(counts).sort(function (a, b) {
      return counts[b] - counts[a] || a.localeCompare(b);
    })[0];
    var teamCount = Object.keys(teams).length;
    var sweepPct = Math.round((sweeps / rows.length) * 100);
    var commonPct = common ? ((counts[common] / rows.length) * 100).toFixed(1) : '';
    box.innerHTML =
      kpiHtml('Series', num(rows.length), rows.length === seriesRows.length ? 'in the database' : 'match these filters') +
      kpiHtml('Teams', num(teamCount), teamCount === 1 ? 'team' : 'teams') +
      kpiHtml('Most common score', common || '–', common ? commonPct + '% of series' : '') +
      kpiHtml('Clean sweeps', sweepPct + '%', num(sweeps) + ' series with a shutout');
  }

  function renderDistribution(rows) {
    var body = $('#sxDist');
    if (!body) return;
    var counts = {};
    rows.forEach(function (s) { counts[s.score] = (counts[s.score] || 0) + 1; });
    var keys = Object.keys(counts).sort(function (a, b) {
      var pa = /^(\d+)\D+(\d+)$/.exec(a) || [0, 0, 0];
      var pb = /^(\d+)\D+(\d+)$/.exec(b) || [0, 0, 0];
      return Number(pa[1]) - Number(pb[1]) || Number(pa[2]) - Number(pb[2]);
    });
    var cap = $('#sxDistCaption');
    if (cap) cap.textContent = 'Series score distribution (winner games to loser games)' + (rows.length ? ', ' + num(rows.length) + ' series' : '');
    if (!keys.length) {
      body.innerHTML = '<tr><td colspan="3" class="sx-none">No completed series match these filters.</td></tr>';
      return;
    }
    var max = 0;
    keys.forEach(function (k) { if (counts[k] > max) max = counts[k]; });
    body.innerHTML = keys.map(function (k) {
      var c = counts[k];
      var share = (c / rows.length) * 100;
      var width = max ? Math.max(2, Math.round((c / max) * 100)) : 0;
      return '<tr>' +
        '<td><span class="sx-score">' + esc(k) + '</span></td>' +
        '<td class="num">' + num(c) + '</td>' +
        '<td class="sx-sharecell"><span class="sx-bar" aria-hidden="true"><i style="width:' + width + '%"></i></span>' +
        '<span class="sx-pct">' + share.toFixed(1) + '%</span></td>' +
      '</tr>';
    }).join('');
  }

  function teamRecords(rows) {
    var by = {};
    function rec(name) {
      if (!by[name]) by[name] = { team: name, w: 0, l: 0, sweeps: 0, form: [] };
      return by[name];
    }
    rows.forEach(function (s) {
      rec(s.winner).w++;
      rec(s.loser).l++;
      if (s.ls === 0) rec(s.winner).sweeps++;
    });
    /* rows are newest first, so the first five entries are the last five series */
    rows.forEach(function (s) {
      var win = rec(s.winner), lose = rec(s.loser);
      if (win.form.length < 5) win.form.push('W');
      if (lose.form.length < 5) lose.form.push('L');
    });
    return Object.keys(by).map(function (k) {
      var r = by[k];
      r.total = r.w + r.l;
      r.winPct = r.total ? (r.w / r.total) * 100 : 0;
      return r;
    });
  }

  function renderTeamBoard(rows) {
    var body = $('#sxTeams');
    if (!body) return;
    var recs = teamRecords(rows);
    var min = 10;
    var eligible = recs.filter(function (r) { return r.total >= min; });
    if (!eligible.length) { min = 5; eligible = recs.filter(function (r) { return r.total >= min; }); }
    if (!eligible.length) { min = 1; eligible = recs.filter(function (r) { return r.total >= min; }); }

    var sorted = eligible.slice().sort(function (a, b) {
      if (state.board === 'wins') return b.w - a.w || b.winPct - a.winPct || a.team.localeCompare(b.team);
      if (state.board === 'sweeps') return b.sweeps - a.sweeps || b.w - a.w || a.team.localeCompare(b.team);
      return b.winPct - a.winPct || b.w - a.w || a.team.localeCompare(b.team);
    });
    var top = sorted.slice(0, 10);
    var cap = $('#sxTeamsCaption');
    if (cap) cap.textContent = 'Team series records, top ' + top.length + (rows.length ? ', ' + num(rows.length) + ' series' : '');
    var note = $('#sxBoardNote');
    if (!top.length) {
      body.innerHTML = '<tr><td colspan="6" class="sx-none">No completed series match these filters.</td></tr>';
      if (note) note.textContent = '';
      return;
    }
    body.innerHTML = top.map(function (r, i) {
      var form = r.form.map(function (f) {
        return '<span class="sx-form ' + (f === 'W' ? 'w' : 'l') + '">' + f + '</span>';
      }).join('');
      return '<tr>' +
        '<td class="num sx-rank2">' + (i + 1) + '</td>' +
        '<td class="stx-name">' + teamCell(r.team) + '</td>' +
        '<td class="num sx-wl">' + r.w + '–' + r.l + '</td>' +
        '<td class="num">' + r.winPct.toFixed(1) + '%</td>' +
        '<td class="num">' + r.sweeps + '</td>' +
        '<td class="sx-formcell">' + form + '</td>' +
      '</tr>';
    }).join('');
    if (note) {
      note.textContent = 'Minimum ' + min + ' series in this filter. Last 5 shows the latest five series, newest first.';
    }
  }

  function renderTeamRecent(rows) {
    var card = $('#sxTeamCard');
    var body = $('#sxTeamBody');
    if (!card || !body) return;
    if (!state.team) {
      card.hidden = true;
      body.innerHTML = '';
      return;
    }
    card.hidden = false;
    var title = $('#sxTeamTitle');
    if (title) title.textContent = state.team + ' — last 10 series';
    var mine = rows.filter(function (s) { return s.teamA === state.team || s.teamB === state.team; }).slice(0, 10);
    var cap = $('#sxTeamCaption');
    if (cap) cap.textContent = 'Last ' + mine.length + ' series for ' + state.team + ', newest first';
    if (!mine.length) {
      body.innerHTML = '<tr><td colspan="5" class="sx-none">No completed series for this team in the current filter.</td></tr>';
      return;
    }
    body.innerHTML = mine.map(function (s) {
      var isA = s.teamA === state.team;
      var my = isA ? s.sa : s.sb;
      var oppScore = isA ? s.sb : s.sa;
      var opp = isA ? s.teamB : s.teamA;
      var won = s.winner === state.team;
      var detail = [s.stage, s.round].filter(Boolean).join(' · ');
      return '<tr>' +
        '<td class="sx-date">' + esc(fmtDate(s.date)) + '</td>' +
        '<td class="sx-event"><a href="/tournament?id=' + enc(s.eventId) + '">' + esc(s.eventName) + '</a></td>' +
        '<td class="sx-round">' + esc(detail || '–') + '</td>' +
        '<td class="sx-opp">' + teamCell(opp) + '</td>' +
        '<td class="num sx-result"><span class="sx-form ' + (won ? 'w' : 'l') + '">' + (won ? 'W' : 'L') + '</span>' +
          '<b class="sx-score">' + esc(my + '–' + oppScore) + '</b></td>' +
      '</tr>';
    }).join('');
  }

  function renderSeries() {
    if (!seriesRows) return;
    showSeriesState('ready');
    var seasonEl = $('#sxSeason'), regionEl = $('#sxRegion'), teamEl = $('#sxTeam'), boardEl = $('#sxBoard');
    if (seasonEl) seasonEl.value = state.season;
    if (regionEl) regionEl.value = state.sRegion;
    if (teamEl) teamEl.value = state.team;
    if (boardEl) boardEl.value = state.board;

    var rows = seriesFiltered();
    var scope = $('#sxScope');
    if (scope) {
      scope.textContent = num(rows.length) + ' of ' + num(seriesRows.length) + ' series' +
        (state.team ? ' · ' + state.team : '');
    }
    renderSeriesKpis(rows);
    renderDistribution(rows);
    renderTeamBoard(rows);
    renderTeamRecent(rows);

    var note = $('#sxNote');
    if (note) {
      note.innerHTML = 'Built from our tournament database: ' + num(seriesRows.length) + ' completed series' +
        (seriesSkipped ? ' (' + num(seriesSkipped) + ' skipped because no series score was recorded)' : '') +
        '; data generated ' + esc(fmtDate(seriesGenerated)) + '. ' +
        'Score = winner games–loser games, counted from every completed event in ' +
        '<a href="/tournaments">Tournaments</a>. Team names link to their team page and events open on Road To Pro.';
    }
    syncUrl();
  }

  /* ---------- view state, tabs and URL ---------- */

  function setHidden(sel, hidden) {
    var el = $(sel);
    if (el) el.hidden = !!hidden;
  }

  function applyView() {
    var isSeries = state.tab === 'series';
    var isTeams = state.tab === 'teams';
    Array.prototype.forEach.call(document.querySelectorAll('#stxTabs [data-tab]'), function (b) {
      var on = b.getAttribute('data-tab') === state.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    setHidden('#stxSearchWrap', isSeries);
    setHidden('#stxRegionWrap', isSeries);
    setHidden('#stxRoleWrap', isSeries || isTeams);
    setHidden('#stxMinWrap', isSeries || isTeams);
    setHidden('#stxReset', isSeries);
    setHidden('#stxCareer', isSeries);
    setHidden('#stxSeries', !isSeries);
  }

  function syncUrl() {
    try {
      var p = new URLSearchParams();
      if (state.tab !== 'players') p.set('tab', state.tab);
      if (state.q) p.set('q', state.q);
      if (state.region !== 'all') p.set('region', state.region);
      if (state.role !== 'all') p.set('role', state.role);
      if (state.min > 0) p.set('min', String(state.min));
      if (state.pSort !== 'rating' || state.pDir !== -1) {
        p.set('psort', state.pSort);
        p.set('pdir', state.pDir === 1 ? 'asc' : 'desc');
      }
      if (state.tSort !== 'rating' || state.tDir !== -1) {
        p.set('tsort', state.tSort);
        p.set('tdir', state.tDir === 1 ? 'asc' : 'desc');
      }
      if (state.season !== 'all') p.set('season', state.season);
      if (state.sRegion !== 'all') p.set('sregion', state.sRegion);
      if (state.team) p.set('team', state.team);
      if (state.board !== 'winpct') p.set('board', state.board);
      var qs = p.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
    } catch (err) { /* history can be blocked */ }
  }

  function readUrl() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (err) { return; }
    var tab = q.get('tab');
    if (tab === 'players' || tab === 'teams' || tab === 'series') state.tab = tab;
    var search = q.get('q');
    if (search) state.q = search.slice(0, 80);
    var region = q.get('region');
    if (region) state.region = region;
    var role = q.get('role');
    if (role) state.role = role;
    var min = Number(q.get('min'));
    if (MIN_CHOICES.indexOf(min) > 0) state.min = min;
    function colValid(cols, key) { return cols.some(function (c) { return c.key === key; }); }
    var ps = q.get('psort'), pd = q.get('pdir');
    if (ps && colValid(P_COLS, ps)) { state.pSort = ps; state.pDir = pd === 'asc' ? 1 : -1; }
    var ts = q.get('tsort'), td = q.get('tdir');
    if (ts && colValid(T_COLS, ts)) { state.tSort = ts; state.tDir = td === 'asc' ? 1 : -1; }
    var season = q.get('season');
    if (season) state.season = season.slice(0, 20);
    var sregion = q.get('sregion');
    if (sregion) state.sRegion = sregion.slice(0, 30);
    var team = q.get('team');
    if (team) state.team = team.slice(0, 120);
    var board = q.get('board');
    if (board === 'winpct' || board === 'wins' || board === 'sweeps') state.board = board;
  }

  function selectTab(tab) {
    if (tab !== 'players' && tab !== 'teams' && tab !== 'series') tab = 'players';
    state.tab = tab;
    applyView();
    if (state.tab === 'series') ensureSeries();
    else if (PLAYERS.length) render();
    syncUrl();
  }

  function init() {
    var regions = regionsFor(PLAYERS);
    fillSelect($('#stxRegion'), regions, 'All regions');
    var roles = {};
    PLAYERS.forEach(function (p) { if (p.role) roles[p.role] = (roles[p.role] || 0) + 1; });
    var roleList = Object.keys(roles).sort(function (a, b) { return roles[b] - roles[a] || a.localeCompare(b); });
    fillSelect($('#stxRole'), roleList, 'All roles');

    readUrl();
    if (state.region !== 'all' && regions.indexOf(state.region) === -1) state.region = 'all';
    if (state.role !== 'all' && roleList.indexOf(state.role) === -1) state.role = 'all';

    $('#stxSearch').value = state.q;
    $('#stxRegion').value = state.region;
    $('#stxRole').value = state.role;
    $('#stxMin').value = String(state.min);

    $('#stxKpiPros').textContent = PLAYERS.length;
    $('#stxKpiTeams').textContent = new Set(PLAYERS.map(function (p) { return p.team; }).filter(Boolean)).size;
    $('#stxKpiRated').textContent = PLAYERS.filter(function (p) { return has(stat(p).games); }).length;
    $('#stxKpiRegions').textContent = regions.length;
    var when = fmtDate(META.updated);
    $('#stxUpdated').textContent = when;
    $('#stxUpdated2').textContent = when;

    $('#stxTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-tab]');
      if (!btn) return;
      selectTab(btn.getAttribute('data-tab'));
    });

    $('#stxTabs').addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
      var tabs = Array.prototype.slice.call(this.querySelectorAll('[data-tab]'));
      var idx = tabs.indexOf(document.activeElement);
      if (idx === -1) return;
      e.preventDefault();
      var next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 :
        (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].focus();
      selectTab(tabs[next].getAttribute('data-tab'));
    });

    $('#stxSearch').addEventListener('input', function () { state.q = this.value || ''; render(); });
    $('#stxRegion').addEventListener('change', function () { state.region = this.value; render(); });
    $('#stxRole').addEventListener('change', function () { state.role = this.value; render(); });
    $('#stxMin').addEventListener('change', function () { state.min = Number(this.value) || 0; render(); });

    $('#stxHead').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-sort]');
      if (!btn) return;
      var key = btn.getAttribute('data-sort');
      var cur = getSort();
      if (cur === key) setSort(key, -getDir());
      else setSort(key, -1);
      render();
    });

    $('#stxReset').addEventListener('click', function () {
      state.q = ''; state.region = 'all'; state.role = 'all'; state.min = 0;
      state.pSort = 'rating'; state.pDir = -1; state.tSort = 'rating'; state.tDir = -1;
      $('#stxSearch').value = '';
      $('#stxRegion').value = 'all';
      $('#stxRole').value = 'all';
      $('#stxMin').value = '0';
      render();
    });

    /* series controls */
    $('#sxSeason').addEventListener('change', function () {
      state.season = this.value;
      refreshSeriesTeams();
      renderSeries();
    });
    $('#sxRegion').addEventListener('change', function () {
      state.sRegion = this.value;
      refreshSeriesTeams();
      renderSeries();
    });
    $('#sxTeam').addEventListener('change', function () {
      state.team = this.value;
      renderSeries();
    });
    $('#sxBoard').addEventListener('change', function () {
      state.board = this.value;
      renderSeries();
    });
    $('#sxReset').addEventListener('click', function () {
      state.season = 'all'; state.sRegion = 'all'; state.team = ''; state.board = 'winpct';
      $('#sxSeason').value = 'all';
      $('#sxRegion').value = 'all';
      $('#sxBoard').value = 'winpct';
      refreshSeriesTeams();
      renderSeries();
    });
    $('#sxRetry').addEventListener('click', function () { ensureSeries(); });

    applyView();
    if (state.tab === 'series') {
      ensureSeries();
    } else if (!PLAYERS.length) {
      $('#stxBody').innerHTML = '';
      var empty = $('#stxEmpty');
      empty.hidden = false;
      empty.textContent = 'The player database did not load.';
      $('#stxCount').textContent = 'No players';
      syncUrl();
    } else {
      render();
    }
  }

  init();
})();
