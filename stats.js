/* Stats centre: player and team career numbers from assets/pro-players.js.
   No numbers are filled in. A missing stat shows "Unknown". */
(function () {
  'use strict';

  var $ = function (sel) { return document.querySelector(sel); };
  var RAW = window.PRO_PLAYERS || {};
  var META = window.PRO_PLAYERS_META || {};
  var TEAM_BY_NAME = window.TEAM_BY_NAME || new Map();
  var PLAYERS = Object.keys(RAW).map(function (k) { return RAW[k]; }).filter(Boolean);

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var state = {
    tab: 'players',
    q: '',
    region: 'all',
    role: 'all',
    min: 0,
    pSort: 'rating', pDir: -1,
    tSort: 'rating', tDir: -1
  };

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
  function crest(name, size) {
    var t = TEAM_BY_NAME.get(name) || { name: name, real: true };
    try { return window.crestSvg ? window.crestSvg(t, size || 20) : ''; } catch (e) { return ''; }
  }
  function teamCell(name) {
    if (!name) return '<span class="unknown">Unknown</span>';
    var inner = crest(name, 20) + '<span>' + esc(name) + '</span>';
    if (!TEAM_BY_NAME.has(name)) return '<span class="stx-team">' + inner + '</span>';
    return '<a class="stx-team" href="/team/?name=' + enc(TEAM_BY_NAME.get(name).name || name) + '">' + inner + '</a>';
  }
  function playerCell(p) {
    var cc = String(p.country || '').toLowerCase();
    var flag = /^[a-z]{2}$/.test(cc) ? '<img class="stx-flag" src="https://flagcdn.com/w20/' + cc + '.png" alt="' + cc.toUpperCase() + '" title="' + cc.toUpperCase() + '" loading="lazy" width="20" height="15">' : '';
    return '<span class="stx-player">' + flag + '<a href="/database/?player=' + enc(p.name) + '">' + esc(p.name) + '</a></span>';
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
        '<button type="button" data-sort="' + c.key + '">' + c.label + (on ? ' <span class="arrow">' + (dir === -1 ? '▼' : '▲') + '</span>' : '') + '</button></th>';
    });
    return html + '</tr>';
  }

  function countRows() {
    var cols = getCols();
    var sort = getSort();
    var list = state.tab === 'teams' ? teamRows() : filteredPlayers();
    list = sortList(list, sort, getDir(), cols);
    var rank = 0;
    var col = cols.filter(function (c) { return c.key === sort; })[0] || cols[cols.length - 1];
    return list.map(function (row) {
      var value = col.get(row);
      var place = has(value) ? String(++rank) : '–';
      return { row: row, place: place };
    });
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

    var empty = $('#stxEmpty');
    empty.hidden = rows.length > 0;
    empty.textContent = state.tab === 'teams' ? 'No team matches those filters.' : 'No player matches those filters.';
    $('#stxCount').textContent = state.tab === 'teams'
      ? rows.length + (rows.length === 1 ? ' team' : ' teams')
      : rows.length + ' of ' + PLAYERS.length + ' players';
  }

  function init() {
    var regions = regionsFor(PLAYERS);
    fillSelect($('#stxRegion'), regions, 'All regions');
    var roles = {};
    PLAYERS.forEach(function (p) { if (p.role) roles[p.role] = (roles[p.role] || 0) + 1; });
    var roleList = Object.keys(roles).sort(function (a, b) { return roles[b] - roles[a] || a.localeCompare(b); });
    fillSelect($('#stxRole'), roleList, 'All roles');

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
      state.tab = btn.getAttribute('data-tab') === 'teams' ? 'teams' : 'players';
      Array.prototype.forEach.call(this.querySelectorAll('[data-tab]'), function (b) {
        var on = b === btn;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      $('#stxRoleWrap').hidden = state.tab === 'teams';
      $('#stxMinWrap').hidden = state.tab === 'teams';
      render();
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

    if (!PLAYERS.length) {
      $('#stxBody').innerHTML = '';
      var empty = $('#stxEmpty');
      empty.hidden = false;
      empty.textContent = 'The player database did not load.';
      $('#stxCount').textContent = 'No players';
      return;
    }
    render();
  }

  init();
})();
