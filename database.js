/* Pro database page: filter, sort, profiles and comparison.
   Data comes from the same files the game uses (pro-players.js, teams.js), so the page never invents a number. */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var PLAYERS = Object.values(window.PRO_PLAYERS || {});
  var TEAM_BY_NAME = window.TEAM_BY_NAME || new Map();

  /* ------------------------------ helpers ------------------------------ */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { return Number(v).toLocaleString('en-US'); }
  function one(v) { return v == null ? null : Math.round(v * 10) / 10; }
  function two(v) { return v == null ? null : Math.round(v * 100) / 100; }
  function avg(list) { return list.length ? list.reduce(function (a, b) { return a + b; }, 0) / list.length : 0; }
  function has(v) { return typeof v === 'number' && isFinite(v); }
  function teamHref(name) { return '/team?name=' + encodeURIComponent(name || ''); }
  function playerHref(name) { return '/database?player=' + encodeURIComponent(name || ''); }
  var PLAYER_SORTS = ['ovr', 'pot', 'twos', 'ones', 'threes', 'winPct', 'rating', 'seasons', 'age', 'name', 'team'];
  var TEAM_SORTS = ['name', 'region', 'count', 'avgOvr', 'avgMmr', 'coach'];
  function defaultSortFor(mode) { return mode === 'teams' ? 'avgOvr' : 'ovr'; }
  function flag(code) {
    var c = String(code || '').toLowerCase();
    if (!/^[a-z]{2}$/.test(c)) return '';
    var cc = c.toUpperCase();
    if (typeof window.rtpFlagHtml === 'function') return window.rtpFlagHtml(c, 'flag');
    return '<span class="rtp-flag flag" role="img" aria-label="' + cc + '" title="' + cc + '">' + cc + '</span>';
  }
  var regionNames = null;
  try { regionNames = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { regionNames = null; }
  function countryName(code) {
    if (!code) return '';
    try { return (regionNames && regionNames.of(String(code).toUpperCase())) || String(code).toUpperCase(); }
    catch (e) { return String(code).toUpperCase(); }
  }
  function crest(name, size) {
    var t = TEAM_BY_NAME.get(name) || { name: name, short: String(name).slice(0, 2), color: 'hsl(210 35% 42%)', real: true };
    return window.crestSvg ? window.crestSvg(t, size || 20) : '';
  }
  function seasonLabel(s) { return String(s || '').replace(/^RLCS\s*/, ''); }
  // Old splits use a letter or a season number ("RLCS X", "RLCS Season 9"), not a year.
  function seasonSort(s) {
    var t = String(s || '');
    if (/^RLCS\s*X$/i.test(t)) return 2020.5;
    var sm = /^RLCS\s*Season\s*(\d+)/i.exec(t);
    if (sm) return ({ 1: 2016.2, 2: 2016.8, 3: 2017.2, 4: 2017.7, 5: 2018.2, 6: 2018.8, 7: 2019.3, 8: 2019.8, 9: 2020.1 })[Number(sm[1])] || 2016;
    var m = /(\d{4})(?:-(\d{2}))?/.exec(t);
    return m ? Number(m[1]) + (m[2] ? 0.5 : 0) : 0;
  }
  function pct(list, value) {
    if (!has(value) || !list.length) return null;
    var below = list.filter(function (x) { return x < value; }).length;
    return Math.round((below / list.length) * 100);
  }

  /* --------------------- RLCS archive (loaded on demand) --------------------- */
  // The tournament file is 2.3 MB. Only fetch it when a view really needs it.
  var archivePromise = null;
  var ARCHIVE = null;
  var CANON = new Map();
  TEAM_BY_NAME.forEach(function (t, key) { if (t && t.name) CANON.set(String(key).toLowerCase(), t.name); });
  function canonName(name) {
    var raw = String(name == null ? '' : name).trim();
    if (!raw) return '';
    return CANON.get(raw.toLowerCase()) || raw;
  }
  function seasonKey(s) { return String(s == null ? '' : s).replace(/^RLCS\s*/i, '').trim(); }

  function loadArchive() {
    if (ARCHIVE) return Promise.resolve(ARCHIVE);
    if (archivePromise) return archivePromise;
    archivePromise = new Promise(function (resolve, reject) {
      function done() {
        try { resolve(buildArchive()); } catch (e) { reject(e); }
      }
      if (window.RL_TOURNAMENTS) { done(); return; }
      var s = document.createElement('script');
      s.src = '/assets/tournaments.js?v=24';
      s.async = true;
      s.onload = done;
      s.onerror = function () { archivePromise = null; reject(new Error('archive load failed')); };
      document.head.appendChild(s);
    });
    return archivePromise;
  }

  function buildArchive() {
    if (ARCHIVE) return ARCHIVE;
    var events = (window.RL_TOURNAMENTS && window.RL_TOURNAMENTS.events) || [];
    var teams = new Map();
    var honours = new Map();
    function row(name) {
      if (!teams.has(name)) teams.set(name, { name: name, titles: 0, runnerUps: 0, w: 0, l: 0, events: 0, seasons: {}, recent: [] });
      return teams.get(name);
    }
    function honour(name, ev, runnerUp) {
      var key = name + '\u0000' + seasonKey(ev.season);
      if (!honours.has(key)) honours.set(key, []);
      honours.get(key).push({ name: ev.name || 'Event', id: ev.id || '', season: ev.season || '', date: ev.start || ev.end || '', runnerUp: !!runnerUp });
    }
    events.forEach(function (ev) {
      if (!ev) return;
      var seen = {};
      function addTeam(name) {
        var c = canonName(name);
        if (!c || seen[c]) return;
        seen[c] = 1;
        var t = row(c);
        t.events++;
        if (ev.season) t.seasons[seasonKey(ev.season)] = 1;
      }
      (ev.teamList || []).forEach(function (t) { addTeam(t && t.name); });
      if (ev.champion) addTeam(ev.champion);
      if (ev.runnerUp) addTeam(ev.runnerUp);
      (ev.matches || []).forEach(function (m) {
        if (!m || !m.a || !m.b) return;
        addTeam(m.a); addTeam(m.b);
        if (m.winner !== 'a' && m.winner !== 'b') return;
        var wa = canonName(m.a), wb = canonName(m.b);
        if (!wa || !wb) return;
        row(wa).w++; row(wb).l++;
        var day = m.date || String(m.at || '').slice(0, 10);
        row(wa).recent.push({ date: day, w: true, opp: wb, event: ev.name || '' });
        row(wb).recent.push({ date: day, w: false, opp: wa, event: ev.name || '' });
      });
      if (ev.champion) { var c1 = canonName(ev.champion); if (c1) { row(c1).titles++; honour(c1, ev, false); } }
      if (ev.runnerUp) { var c2 = canonName(ev.runnerUp); if (c2) { row(c2).runnerUps++; honour(c2, ev, true); } }
    });
    teams.forEach(function (t) {
      t.recent.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      t.recent = t.recent.slice(0, 5);
    });
    ARCHIVE = { events: events.length, teams: teams, honours: honours };
    return ARCHIVE;
  }

  function trophiesFor(p) {
    if (!ARCHIVE || !p.history || !p.history.length) return [];
    var out = [], seen = {};
    p.history.forEach(function (h) {
      if (!h || !h.team) return;
      var key = canonName(h.team) + '\u0000' + seasonKey(h.season);
      (ARCHIVE.honours.get(key) || []).forEach(function (ev) {
        var id = (ev.id || ev.name) + (ev.runnerUp ? '|ru' : '|t');
        if (seen[id]) return;
        seen[id] = 1;
        out.push({ name: ev.name, id: ev.id, season: ev.season, date: ev.date, runnerUp: ev.runnerUp, team: h.team });
      });
    });
    out.sort(function (a, b) {
      if (a.runnerUp !== b.runnerUp) return a.runnerUp ? 1 : -1;
      return String(b.date).localeCompare(String(a.date));
    });
    return out;
  }

  function rankedBy(items, getter, dir) {
    var list = items.map(function (x) { return { item: x, v: getter(x) }; }).filter(function (r) { return has(r.v); });
    list.sort(function (a, b) { return dir * (a.v - b.v) || 0; });
    var out = [], last = null, rank = 0;
    list.forEach(function (r, i) {
      if (last === null || r.v !== last) { rank = i + 1; last = r.v; }
      out.push({ item: r.item, v: r.v, rank: rank });
    });
    return out;
  }

  /* ------------------------------ indexes ------------------------------ */
  var OVR_SORTED = PLAYERS.map(function (p) { return p.ovr; }).filter(has).sort(function (a, b) { return a - b; });
  var MMR_RANK = new Map(
    PLAYERS.filter(function (p) { return p.mmr && has(p.mmr.twos); })
      .sort(function (a, b) { return b.mmr.twos - a.mmr.twos; })
      .map(function (p, i) { return [p.name, i + 1]; })
  );
  var ATTRS = ['Offense', 'Defense', 'Mechanics', 'Consistency', 'Experience', 'Clutch'];
  var ATTR_SORTED = {};
  ATTRS.forEach(function (a) {
    ATTR_SORTED[a] = PLAYERS.map(function (p) { return p.attrs && p.attrs[a]; }).filter(has).sort(function (x, y) { return x - y; });
  });
  var REGIONS = [];
  var ROLES = [];
  (function () {
    var rc = {}, oc = {};
    PLAYERS.forEach(function (p) {
      rc[p.region] = (rc[p.region] || 0) + 1;
      oc[p.role] = (oc[p.role] || 0) + 1;
    });
    REGIONS = Object.keys(rc).sort(function (a, b) { return rc[b] - rc[a]; }).map(function (k) { return { id: k, n: rc[k] }; });
    ROLES = Object.keys(oc).sort(function (a, b) { return oc[b] - oc[a]; }).map(function (k) { return { id: k, n: oc[k] }; });
  })();
  var MMRS = PLAYERS.filter(function (p) { return p.mmr && has(p.mmr.twos); }).length;
  var TWO_SORTED = PLAYERS.map(function (p) { return p.mmr && p.mmr.twos; }).filter(has).sort(function (a, b) { return a - b; });

  /* ------------------------------ state ------------------------------ */
  var state = { mode: 'players', q: '', region: 'all', role: 'all', sort: 'ovr', dir: -1, onlyMmr: false, open: null, tab: 'overview', compare: [], teamCompare: [] };
  var lastFocus = null;
  var BASE_META = null;
  var MMR_DETAIL = {};
  // The player file carries the numbers; the MMR file carries the account (handle, platform, check confidence).
  fetch('/assets/pro-mmr.json?v=' + encodeURIComponent((window.PRO_PLAYERS_META && window.PRO_PLAYERS_META.version) || '2'))
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (j) { MMR_DETAIL = j || {}; if (state.open) renderDrawer(PLAYERS.find(function (p) { return p.name === state.open; })); })
    .catch(function () {});

  /* ------------------------------ data ------------------------------ */
  function playerValue(p, key) {
    switch (key) {
      case 'twos': return p.mmr && has(p.mmr.twos) ? p.mmr.twos : null;
      case 'ones': return p.mmr && has(p.mmr.ones) ? p.mmr.ones : null;
      case 'threes': return p.mmr && has(p.mmr.threes) ? p.mmr.threes : null;
      case 'winPct': return p.stats && has(p.stats.winPct) ? p.stats.winPct : null;
      case 'rating': return p.stats && has(p.stats.rating) ? p.stats.rating : null;
      case 'seasons': return p.history ? p.history.length : null;
      case 'age': return has(p.age) ? p.age : null;
      case 'pot': return has(p.pot) ? p.pot : null;
      case 'name': return p.name.toLowerCase();
      case 'team': return String(p.team || '').toLowerCase();
      default: return p.ovr;
    }
  }

  function playerMatches(p) {
    if (state.region !== 'all' && p.region !== state.region) return false;
    if (state.role !== 'all' && p.role !== state.role) return false;
    if (state.onlyMmr && !(p.mmr && has(p.mmr.twos))) return false;
    var q = state.q.trim().toLowerCase();
    if (!q) return true;
    var hay = [p.name, p.team, p.region, p.role, countryName(p.country), (p.tags || []).join(' ')].join(' ').toLowerCase();
    return hay.indexOf(q) !== -1;
  }

  function sortRows(rows, key, dir) {
    return rows.slice().sort(function (a, b) {
      var va = playerValue(a, key);
      var vb = playerValue(b, key);
      if (va == null && vb == null) return a.name.localeCompare(b.name);
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === 'string') return dir * va.localeCompare(vb);
      return dir * (va - vb) || a.name.localeCompare(b.name);
    });
  }

  function filteredPlayers() {
    return sortRows(PLAYERS.filter(playerMatches), state.sort, state.dir);
  }

  function teamRows() {
    var q = state.q.trim().toLowerCase();
    var groups = new Map();
    PLAYERS.forEach(function (p) {
      if (state.role !== 'all' && p.role !== state.role) return;
      if (state.onlyMmr && !(p.mmr && has(p.mmr.twos))) return;
      if (!groups.has(p.team)) groups.set(p.team, []);
      groups.get(p.team).push(p);
    });
    var rows = [];
    groups.forEach(function (players, name) {
      var meta = TEAM_BY_NAME.get(name) || {};
      var region = meta.region || players[0].region;
      if (state.region !== 'all' && region !== state.region) return;
      var mmrList = players.map(function (p) { return p.mmr && p.mmr.twos; }).filter(has);
      rows.push({
        name: name,
        region: region,
        coach: meta.coach || '',
        players: players,
        count: players.length,
        avgOvr: avg(players.map(function (p) { return p.ovr; })),
        avgMmr: mmrList.length ? avg(mmrList) : null
      });
    });
    if (q) {
      rows = rows.filter(function (t) {
        return (t.name + ' ' + t.region + ' ' + t.coach + ' ' + t.players.map(function (p) { return p.name; }).join(' ')).toLowerCase().indexOf(q) !== -1;
      });
    }
    var key = TEAM_SORTS.indexOf(state.sort) !== -1 ? state.sort : 'avgOvr';
    var dir = state.dir === 1 ? 1 : -1;
    function val(t) {
      if (key === 'name' || key === 'region' || key === 'coach') return String(t[key] || '').toLowerCase();
      if (key === 'count') return t.count;
      if (key === 'avgMmr') return has(t.avgMmr) ? t.avgMmr : null;
      return t.avgOvr;
    }
    rows.sort(function (a, b) {
      var va = val(a), vb = val(b);
      if (va == null && vb == null) return a.name.localeCompare(b.name);
      if (va == null) return 1;
      if (vb == null) return -1;
      var d = typeof va === 'string' ? va.localeCompare(vb) : va - vb;
      return dir * d || a.name.localeCompare(b.name);
    });
    return rows;
  }

  /* ------------------------------ shell ------------------------------ */
  function chips() {
    var regions = [{ id: 'all', label: 'All regions', n: PLAYERS.length }].concat(REGIONS.map(function (r) { return { id: r.id, label: r.id, n: r.n }; }));
    $('#dbxRegions').innerHTML = regions.map(function (r) {
      var on = state.region === r.id;
      return '<button type="button" class="dbx-chip' + (on ? ' on' : '') + '" data-region="' + esc(r.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(r.label) + ' <small>' + r.n + '</small></button>';
    }).join('');
    var roles = [{ id: 'all', label: 'All roles', n: PLAYERS.length }].concat(ROLES.map(function (r) { return { id: r.id, label: r.id, n: r.n }; }));
    $('#dbxRoles').innerHTML = roles.map(function (r) {
      var on = state.role === r.id;
      return '<button type="button" class="dbx-chip' + (on ? ' on' : '') + '" data-role="' + esc(r.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(r.label) + ' <small>' + r.n + '</small></button>';
    }).join('');
  }

  function playerHead() {
    var cols = [
      { key: 'name', label: 'Player' },
      { key: 'team', label: 'Team', cls: 'c-team' },
      { key: 'region', label: 'Region', cls: 'c-region', sort: false },
      { key: 'age', label: 'Age', cls: 'num c-age' },
      { key: 'ovr', label: 'OVR', cls: 'num' },
      { key: 'twos', label: '2v2', cls: 'num' },
      { key: 'ones', label: '1v1', cls: 'num c-11' },
      { key: 'threes', label: '3v3', cls: 'num c-13' },
      { key: 'seasons', label: 'Seasons', cls: 'num c-seasons' },
      { key: 'winPct', label: 'Win %', cls: 'num c-win' }
    ];
    return '<tr><th class="dbx-check" scope="col" aria-label="Compare"></th><th class="num" scope="col">#</th>' + cols.map(function (c) {
      var on = state.sort === c.key;
      var attrs = ' scope="col"' + (on ? ' aria-sort="' + (state.dir === -1 ? 'descending' : 'ascending') + '"' : '');
      return '<th class="' + (c.cls || '') + (on ? ' on' : '') + '"' + attrs + '>' +
        (c.sort === false || c.key === 'region' ? esc(c.label) :
          '<button type="button" data-sort="' + c.key + '">' + esc(c.label) + (on ? ' <span class="arrow">' + (state.dir === -1 ? '▼' : '▲') + '</span>' : '') + '</button>') +
        '</th>';
    }).join('') + '</tr>';
  }

  function playerRow(p, i) {
    var mmr = p.mmr || {};
    var picked = state.compare.indexOf(p.name) !== -1;
    return '<tr data-player="' + esc(p.name) + '"' + (picked ? ' class="sel"' : '') + '>' +
      '<td class="dbx-check"><input type="checkbox" data-pick="' + esc(p.name) + '"' + (picked ? ' checked' : '') + ' aria-label="Compare ' + esc(p.name) + '"></td>' +
      '<td class="num rank">' + (i + 1) + '</td>' +
      '<td class="pname"><a class="cellplayer dbx-open" href="' + esc(playerHref(p.name)) + '" data-open-player="' + esc(p.name) + '" aria-haspopup="dialog" aria-expanded="false">' + flag(p.country) + '<span class="nm">' + esc(p.name) + '</span></a></td>' +
      '<td class="c-team"><a class="cellteam dbx-teamlink" href="' + esc(teamHref(p.team)) + '" title="Open ' + esc(p.team) + ' team page">' + crest(p.team, 20) + '<span>' + esc(p.team) + '</span></a></td>' +
      '<td class="c-region"><span class="tag">' + esc(p.region) + '</span></td>' +
      '<td class="num c-age">' + (has(p.age) ? p.age : '<span class="unknown">?</span>') + '</td>' +
      '<td class="num ovr">' + p.ovr + '</td>' +
      '<td class="num">' + (has(mmr.twos) ? num(mmr.twos) : '<span class="unknown">Unknown</span>') + '</td>' +
      '<td class="num c-11">' + (has(mmr.ones) ? num(mmr.ones) : '<span class="unknown">–</span>') + '</td>' +
      '<td class="num c-13">' + (has(mmr.threes) ? num(mmr.threes) : '<span class="unknown">–</span>') + '</td>' +
      '<td class="num c-seasons">' + (p.history ? p.history.length : '–') + '</td>' +
      '<td class="num c-win">' + (p.stats && has(p.stats.winPct) ? one(p.stats.winPct) + '%' : '<span class="unknown">–</span>') + '</td>' +
      '</tr>';
  }

  function teamHead() {
    var cols = [
      { key: 'name', label: 'Team' },
      { key: 'region', label: 'Region', cls: 'c-region' },
      { key: 'count', label: 'Players', cls: 'num' },
      { key: 'avgOvr', label: 'Squad OVR', cls: 'num' },
      { key: 'avgMmr', label: 'Avg 2v2', cls: 'num' },
      { key: 'coach', label: 'Coach', cls: 'c-team' }
    ];
    return '<tr><th class="dbx-check" scope="col" aria-label="Compare"></th><th class="num" scope="col">#</th>' + cols.map(function (c) {
      var on = state.sort === c.key;
      var attrs = ' scope="col"' + (on ? ' aria-sort="' + (state.dir === -1 ? 'descending' : 'ascending') + '"' : '');
      return '<th class="' + (c.cls || '') + (on ? ' on' : '') + '"' + attrs + '>' +
        '<button type="button" data-sort="' + c.key + '">' + esc(c.label) + (on ? ' <span class="arrow">' + (state.dir === -1 ? '▼' : '▲') + '</span>' : '') + '</button></th>';
    }).join('') + '</tr>';
  }

  function teamRow(t, i) {
    var picked = state.teamCompare.indexOf(t.name) !== -1;
    return '<tr class="teamrow' + (picked ? ' sel' : '') + '" data-team="' + esc(t.name) + '">' +
      '<td class="dbx-check"><input type="checkbox" data-pickteam="' + esc(t.name) + '"' + (picked ? ' checked' : '') + ' aria-label="Compare ' + esc(t.name) + '"></td>' +
      '<td class="num rank">' + (i + 1) + '</td>' +
      '<td class="pname"><a class="cellteam dbx-teamopen" href="' + esc(teamHref(t.name)) + '" title="Open ' + esc(t.name) + ' team page">' + crest(t.name, 22) + '<span>' + esc(t.name) + '</span></a></td>' +
      '<td class="c-region"><span class="tag">' + esc(t.region) + '</span></td>' +
      '<td class="num"><button type="button" class="dbx-linkb" data-team-squad="' + esc(t.name) + '" title="Show this team in the Players view" aria-label="Show ' + esc(t.name) + ' players">' + t.count + ' →</button></td>' +
      '<td class="num ovr">' + Math.round(t.avgOvr) + '</td>' +
      '<td class="num">' + (has(t.avgMmr) ? num(Math.round(t.avgMmr)) : '<span class="unknown">Unknown</span>') + '</td>' +
      '<td class="c-team">' + (t.coach ? esc(t.coach) : '<span class="unknown">–</span>') + '</td>' +
      '</tr>';
  }

  function fillSortSelect() {
    var sel = $('#dbxSort');
    if (!sel) return;
    var opts = state.mode === 'teams'
      ? [['avgOvr', 'Sort: Squad OVR'], ['avgMmr', 'Sort: Avg 2v2'], ['count', 'Sort: players'], ['name', 'Sort: team name'], ['region', 'Sort: region'], ['coach', 'Sort: coach']]
      : [['ovr', 'Sort: OVR'], ['twos', 'Sort: 2v2 MMR'], ['ones', 'Sort: 1v1 MMR'], ['threes', 'Sort: 3v3 MMR'], ['winPct', 'Sort: career win %'], ['rating', 'Sort: match rating'], ['seasons', 'Sort: seasons played'], ['age', 'Sort: age'], ['name', 'Sort: name']];
    if (sel.getAttribute('data-mode') !== state.mode) {
      sel.innerHTML = opts.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('');
      sel.setAttribute('data-mode', state.mode);
    }
    var vals = opts.map(function (o) { return o[0]; });
    sel.value = vals.indexOf(state.sort) !== -1 ? state.sort : (state.mode === 'teams' ? 'avgOvr' : 'ovr');
  }

  function markExpanded(name) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-open-player]'), function (a) {
      a.setAttribute('aria-expanded', a.getAttribute('data-open-player') === name ? 'true' : 'false');
    });
  }

  function syncUrl() {
    try {
      var u = new URL(location.href);
      var p = u.searchParams;
      function set(k, v, def) { if (v != null && v !== '' && v !== def) p.set(k, v); else p.delete(k); }
      set('mode', state.mode, 'players');
      set('q', state.q.trim(), '');
      set('region', state.region, 'all');
      set('role', state.role, 'all');
      set('sort', state.sort, defaultSortFor(state.mode));
      if (state.onlyMmr) p.set('onlyMmr', '1'); else p.delete('onlyMmr');
      if (state.open) p.set('player', state.open); else p.delete('player');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (e) { /* file:// or an old browser */ }
  }

  function readUrl() {
    var params;
    try { params = new URLSearchParams(location.search); } catch (e) { return ''; }
    var mode = params.get('mode');
    if (mode !== 'players' && mode !== 'teams' && mode !== 'records') mode = 'players';
    state.mode = mode;
    state.sort = defaultSortFor(mode);
    state.dir = -1;
    var sort = params.get('sort');
    if (sort && ((mode === 'teams' && TEAM_SORTS.indexOf(sort) !== -1) || (mode !== 'teams' && PLAYER_SORTS.indexOf(sort) !== -1))) {
      state.sort = sort;
      state.dir = (sort === 'name' || sort === 'age' || sort === 'region' || sort === 'coach') ? 1 : -1;
    }
    var q = params.get('q');
    if (q) { state.q = q; $('#dbxSearch').value = q; }
    var region = params.get('region');
    if (region && REGIONS.some(function (r) { return r.id === region; })) state.region = region;
    var role = params.get('role');
    if (role && ROLES.some(function (r) { return r.id === role; })) state.role = role;
    if (params.get('onlyMmr') === '1') { state.onlyMmr = true; $('#dbxOnlyMmr').checked = true; }
    fillSortSelect();
    return params.get('player') || '';
  }

  function render() {
    chips();
    var teams = state.mode === 'teams';
    var records = state.mode === 'records';
    var rows = teams ? teamRows() : filteredPlayers();
    fillSortSelect();
    $('#dbxHead').innerHTML = teams ? teamHead() : playerHead();
    $('#dbxBody').innerHTML = rows.map(function (r, i) { return teams ? teamRow(r, i) : playerRow(r, i); }).join('');
    var table = $('#dbxTable');
    if (table) table.setAttribute('aria-label', teams ? 'Teams' : 'Players');
    var empty = $('#dbxEmpty');
    if (empty) empty.textContent = teams ? 'No teams match those filters.' : 'No players match those filters.';
    $('#dbxEmpty').hidden = rows.length > 0 || records;
    $('#dbxCard').hidden = records;
    $('#dbxRecords').hidden = !records;
    $('#dbxRegions').hidden = records;
    $('#dbxRoles').hidden = records;
    $('#dbxOnlyMmr').parentNode.hidden = records;
    $('#dbxSort').hidden = records;
    $('#dbxCompare').hidden = records;
    $('#dbxCsv').hidden = records;
    $('#dbxCount').textContent = records
      ? ''
      : teams
        ? rows.length + ' of ' + new Set(PLAYERS.map(function (p) { return p.team; })).size + ' teams'
        : rows.length + ' of ' + PLAYERS.length + ' players';
    document.querySelectorAll('.dbx-modes button').forEach(function (b) {
      var on = b.dataset.mode === state.mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('#dbxOnlyMmr').checked = state.onlyMmr;
    var picked = teams ? state.teamCompare.length : state.compare.length;
    $('#dbxCompare').disabled = picked !== 2;
    $('#dbxCompare').textContent = 'Compare (' + picked + ')';
    markExpanded(state.open);
    syncUrl();
    if (records) renderRecords();
  }

  /* ------------------------------ records ------------------------------ */
  function recBox(title, sub, rows) {
    return '<article class="dbx-recbox"><header><h3>' + esc(title) + '</h3>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</header>' +
      '<ol class="dbx-reclist">' + rows.map(function (r) {
        return '<li><span class="rk">' + r.rank + '</span>' + r.body + '</li>';
      }).join('') + '</ol></article>';
  }
  function playerLine(entry, fmt) {
    var p = entry.item;
    return '<button type="button" class="dbx-recname" data-record-player="' + esc(p.name) + '">' +
      flag(p.country) + '<span>' + esc(p.name) + '</span><small>' + esc(p.team) + '</small></button>' +
      '<span class="val">' + fmt(entry.v) + '</span>';
  }
  function teamLine(entry, fmt) {
    var t = entry.item;
    return '<a class="dbx-recname" href="/team?name=' + encodeURIComponent(t.name) + '">' +
      crest(t.name, 18) + '<span>' + esc(t.name) + '</span></a>' +
      '<span class="val">' + fmt(entry, t) + '</span>';
  }
  function renderRecords() {
    var host = $('#dbxRecords');
    if (!ARCHIVE) {
      host.innerHTML = '<div class="dbx-rechead"><div><div class="rd-kicker">All-time</div><h2>Records</h2></div>' +
        '<p class="dbx-recn">Building the team records from the RLCS archive…</p></div>' +
        '<div class="dbx-empty">Loading 297 events. This runs once per visit.</div>';
      loadArchive().then(function () { if (state.mode === 'records') renderRecords(); })
        .catch(function () {
          if (state.mode !== 'records') return;
          host.innerHTML = '<div class="dbx-rechead"><div><div class="rd-kicker">All-time</div><h2>Records</h2></div></div>' +
            '<div class="dbx-empty">The RLCS archive could not load. Player records still work. Try again.</div>' +
            playerRecordsHtml();
        });
      return;
    }
    host.innerHTML = '<div class="dbx-rechead"><div><div class="rd-kicker">All-time</div><h2>Records</h2></div>' +
      '<p class="dbx-recn">Player records use the loaded pro file. Team records are counted from ' + ARCHIVE.events + ' RLCS events. Ties share a rank.</p></div>' +
      playerRecordsHtml() + '<h2 class="dbx-recsec">Teams</h2>' + teamRecordsHtml() +
      '<p class="dbx-note">Series win rate needs at least 20 decided series. Events count a team once per event it entered. Missing values are left out, never shown as zero.</p>';
  }
  function playerRecordsHtml() {
    var young = rankedBy(PLAYERS, function (p) { return has(p.age) ? p.age : null; }, 1);
    var old = rankedBy(PLAYERS, function (p) { return has(p.age) ? p.age : null; }, -1);
    var seasons = rankedBy(PLAYERS, function (p) { return p.history && p.history.length ? p.history.length : null; }, -1);
    var clubs = rankedBy(PLAYERS, function (p) {
      if (!p.history || !p.history.length) return null;
      return new Set(p.history.map(function (h) { return h.team; })).size;
    }, -1);
    return '<h2 class="dbx-recsec">Players</h2><div class="dbx-recgrid">' +
      recBox('Highest OVR', 'Career rating', rankedBy(PLAYERS, function (p) { return p.ovr; }, -1).slice(0, 8).map(function (e) { return { rank: e.rank, body: playerLine(e, function (v) { return Math.round(v); }) }; })) +
      recBox('Highest 2v2 MMR', 'Live ranked', rankedBy(PLAYERS, function (p) { return p.mmr && has(p.mmr.twos) ? p.mmr.twos : null; }, -1).slice(0, 8).map(function (e) { return { rank: e.rank, body: playerLine(e, num) }; })) +
      recBox('Most seasons', 'Career history', seasons.slice(0, 8).map(function (e) { return { rank: e.rank, body: playerLine(e, function (v) { return v; }) }; })) +
      recBox('Most clubs', 'Career history', clubs.slice(0, 8).map(function (e) { return { rank: e.rank, body: playerLine(e, function (v) { return v; }) }; })) +
      recBox('Biggest career', 'Games played', rankedBy(PLAYERS, function (p) { return p.stats && has(p.stats.games) ? p.stats.games : null; }, -1).slice(0, 8).map(function (e) { return { rank: e.rank, body: playerLine(e, num) }; })) +
      recBox('Youngest', 'Age today', young.slice(0, 8).map(function (e) { return { rank: e.rank, body: playerLine(e, function (v) { return v; }) }; })) +
      recBox('Oldest', 'Age today', old.slice(0, 8).map(function (e) { return { rank: e.rank, body: playerLine(e, function (v) { return v; }) }; })) +
      '</div>';
  }
  function teamRecordsHtml() {
    var rows = [];
    ARCHIVE.teams.forEach(function (t) { rows.push(t); });
    var titles = rankedBy(rows, function (t) { return t.titles > 0 ? t.titles : null; }, -1).slice(0, 8);
    var entered = rankedBy(rows, function (t) { return t.events > 0 ? t.events : null; }, -1).slice(0, 8);
    var decided = rows.filter(function (t) { return t.w + t.l >= 20; });
    var rate = rankedBy(decided, function (t) { return (t.w / (t.w + t.l)) * 100; }, -1).slice(0, 8);
    function titleFmt(e, t) { return t.titles + (t.runnerUps ? ' <small>+' + t.runnerUps + ' RU</small>' : ''); }
    return '<div class="dbx-recgrid">' +
      recBox('Most titles', 'Champions of an event', titles.map(function (e) { return { rank: e.rank, body: teamLine(e, titleFmt) }; })) +
      recBox('Best series win rate', 'At least 20 decided series', rate.map(function (e) {
        var t = e.item;
        return { rank: e.rank, body: teamLine(e, function () { return one(e.v) + '% <small>' + t.w + '–' + t.l + '</small>'; }) };
      })) +
      recBox('Most events played', 'Archive, 2021 → today', entered.map(function (e) { return { rank: e.rank, body: teamLine(e, function (x, t) { return t.events + ' <small>' + Object.keys(t.seasons).length + ' seasons</small>'; }) }; })) +
      '</div>';
  }

  /* ------------------------------ drawer ------------------------------ */
  function kv(label, value, unknown) {
    return '<div class="dbx-kv"><span>' + esc(label) + '</span><b' + (unknown ? ' class="unknown"' : '') + '>' + value + '</b></div>';
  }

  function tabOverview(p) {
    var seasons = p.history || [];
    var debut = seasons.length ? seasons[seasons.length - 1].season : '';
    var teams = [];
    seasons.forEach(function (h) { if (teams.indexOf(h.team) === -1) teams.push(h.team); });
    var birth = p.birth ? ' · born ' + esc(String(p.birth).slice(0, 10)) : '';
    return kv('Nationality', (flag(p.country) + ' ' + esc(countryName(p.country) || 'Unknown')).trim(), !p.country) +
      kv('Age', has(p.age) ? p.age + ' years<span style="color:var(--u-mute);font-weight:400">' + birth + '</span>' : 'Unknown', !has(p.age)) +
      kv('Region', esc(p.region)) +
      kv('Team', crest(p.team, 18) + ' <a class="dbx-tlink" href="' + esc(teamHref(p.team)) + '">' + esc(p.team) + '</a>') +
      kv('Role', esc(p.role)) +
      kv('Debut', debut ? esc(seasonLabel(debut)) : 'Unknown', !debut) +
      kv('Seasons played', seasons.length) +
      kv('Teams played for', teams.length) +
      kv('Career base OVR', has(p.ovrBase) ? p.ovrBase : 'Unknown', !has(p.ovrBase)) +
      kv('Potential', has(p.pot) ? p.pot : 'Unknown', !has(p.pot)) +
      kv('Rating basis', p.ratingBasis === 'mmr+career' ? 'Career results + live MMR' : 'Career results only') +
      ((p.tags || []).length ? '<div class="dbx-tagrow">' + p.tags.map(function (t) { return '<span class="dbx-tag">' + esc(t) + '</span>'; }).join('') + '</div>' : '');
  }

  function tabAttributes(p) {
    return '<div class="dbx-attr">' + ATTRS.map(function (a) {
      var v = p.attrs ? p.attrs[a] : null;
      var pct = pct(ATTR_SORTED[a], v);
      return '<div class="row"><span>' + esc(a) + '</span><div class="bar"><i style="width:' + Math.max(0, Math.min(100, has(v) ? v : 0)) + '%"></i></div><div><b>' + (has(v) ? Math.round(v) : '–') + '</b>' + (pct != null ? '<small>top ' + (100 - pct) + '%</small>' : '') + '</div></div>';
    }).join('') + '</div>' +
      '<p class="dbx-note">Attributes are graded against the pro field. A player without public match stats keeps a flat profile, so treat those bars as a guide.</p>';
  }

  function tabCareer(p) {
    var seasons = (p.history || []).slice().sort(function (a, b) { return seasonSort(b.season) - seasonSort(a.season); });
    if (!seasons.length) return '<div class="dbx-emptybox">No career history is recorded for this player.</div>';
    return '<ul class="dbx-timeline">' + seasons.map(function (h, i) {
      var older = seasons[i + 1];
      var delta = older ? h.overall - older.overall : null;
      var cls = delta == null ? '' : delta > 0 ? 'up' : delta < 0 ? 'down' : '';
      return '<li><div class="ts">' + esc(h.season) + '</div>' +
        '<div class="tt">' + crest(h.team, 18) + '<a href="' + esc(teamHref(h.team)) + '">' + esc(h.team) + '</a></div>' +
        '<div class="to">Overall <b>' + h.overall + '</b>' +
        (delta == null ? '' : ' <span class="' + cls + '">' + (delta > 0 ? '+' : '') + delta + '</span>') +
        (h.estimated ? ' <span class="est">estimated season</span>' : '') + '</div></li>';
    }).join('') + '</ul>';
  }

  function tabRanked(p) {
    var m = p.mmr ? Object.assign({}, p.mmr, MMR_DETAIL[p.name] || {}) : null;
    if (!m) {
      return '<div class="dbx-emptybox">No public ranked account is linked to this player, so the MMR is unknown. The OVR comes from career results and role.<br><br>' +
        kv('Rank', 'Unknown', true) + kv('2v2 MMR', 'Unknown', true) + kv('1v1 / 3v3', 'Unknown / Unknown', true) + kv('Rated from', 'Career results') + '</div>';
    }
    return kv('Rank', esc(m.rank || 'Unknown')) +
      kv('2v2 MMR', has(m.twos) ? num(m.twos) : 'Unknown', !has(m.twos)) +
      kv('1v1 MMR', has(m.ones) ? num(m.ones) : 'Unknown', !has(m.ones)) +
      kv('3v3 MMR', has(m.threes) ? num(m.threes) : 'Unknown', !has(m.threes)) +
      kv('Among pros', '#' + (MMR_RANK.get(p.name) || '–') + ' of ' + MMRS + ' by 2v2') +
      kv('Platform', m.platform ? esc(String(m.platform).charAt(0).toUpperCase() + String(m.platform).slice(1)) : 'Unknown') +
      kv('Account', esc(m.handle || 'Unknown')) +
      (m.accountConfidence && m.accountConfidence !== 'high' ? kv('Account check', esc(m.accountConfidence)) : '') +
      (m.updated ? kv('Checked', esc(m.updated)) : '') +
      '<p class="dbx-note">Read from the Rocket League servers. The site refreshes this data every day, so the date above is the last successful check.</p>';
  }

  function tabStats(p) {
    var s = p.stats;
    if (!s) return '<div class="dbx-emptybox">No public match stats for this player. Ratings here come from career history and live MMR.</div>';
    var pc = s.percentiles || {};
    function row(label, value, suffix, pkey) {
      var badge = pkey && pc[pkey] != null ? '<span class="pct' + (pc[pkey] >= 80 ? ' hi' : '') + '">P' + pc[pkey] + '</span>' : '';
      return kv(label, (value == null ? '–' : value) + (suffix || '') + badge);
    }
    return '<div class="dbx-stats">' +
      row('Games', s.games, '', 'games') +
      row('Series', s.matches) +
      row('Win %', s.winPct, '%') +
      row('Match rating', s.rating, '', 'rating') +
      row('Goals / game', s.goalsPerGame, '', 'goals') +
      row('Assists / game', s.assistsPerGame, '', 'assists') +
      row('Saves / game', s.savesPerGame, '', 'saves') +
      row('Shots / game', s.shotsPerGame, '', 'shots') +
      row('Shooting %', s.shootingPct, '%', 'shooting') +
      row('Demos / game', s.demosPerGame, '', 'demos') +
      row('Score / game', s.scorePerGame) +
      row('Expected goals / game', s.xgPerGame) +
      '</div><p class="dbx-note">BLAST.tv career totals, all RLCS seasons on record. P numbers are percentiles inside this pro field.</p>';
  }

  function tabTrophies(p) {
    if (p.history && p.history.length && !ARCHIVE) {
      loadArchive().then(function () {
        if (state.open !== p.name || state.tab !== 'trophies') return;
        if (!trophiesFor(p).length) { state.tab = 'overview'; renderDrawer(p); return; }
        renderDrawer(p);
      }).catch(function () {
        if (state.open === p.name && state.tab === 'trophies') renderDrawer(p);
      });
      return '<div class="dbx-emptybox">Checking the RLCS archive for titles and finals…</div>';
    }
    var list = trophiesFor(p);
    if (!list.length) {
      return '<div class="dbx-emptybox">No RLCS title or runner-up finish is on record for this player in the archive.</div>';
    }
    return '<ul class="dbx-trophies">' + list.map(function (t) {
      return '<li class="' + (t.runnerUp ? 'ru' : 'win') + '">' +
        '<span class="mark">' + (t.runnerUp ? '2' : '1') + '</span>' +
        '<div><a class="ev" href="/tournament?id=' + encodeURIComponent(t.id || '') + '">' + esc(t.name) + '</a>' +
        '<a class="tm" href="/team?name=' + encodeURIComponent(t.team) + '">' + crest(t.team, 15) + esc(t.team) + '</a></div>' +
        '<span class="badge">' + (t.runnerUp ? 'Runner-up' : 'Champion') + '</span>' +
        '<span class="yr">' + esc(seasonLabel(t.season) || '—') + '</span></li>';
    }).join('') + '</ul>' +
      '<p class="dbx-note">Titles are counted only when the event champion and the player\'s season and club both match the archive. Runner-up finishes follow the same rule.</p>';
  }

  function captureBaseMeta() {
    var c = document.head.querySelector('link[rel="canonical"]');
    function m(attr, key) { var el = document.head.querySelector('meta[' + attr + '="' + key + '"]'); return el ? el.getAttribute('content') : ''; }
    BASE_META = {
      title: document.title,
      desc: m('name', 'description'),
      ogTitle: m('property', 'og:title'),
      ogDesc: m('property', 'og:description'),
      ogUrl: m('property', 'og:url'),
      twTitle: m('name', 'twitter:title'),
      twDesc: m('name', 'twitter:description'),
      canonical: c ? c.getAttribute('href') : ''
    };
  }
  function setMeta(attr, key, value) {
    var el = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    if (el) el.setAttribute('content', value);
  }
  function updatePlayerMeta(p) {
    if (!BASE_META) captureBaseMeta();
    var canonical = document.head.querySelector('link[rel="canonical"]');
    if (!p) {
      document.title = BASE_META.title;
      if (BASE_META.desc) setMeta('name', 'description', BASE_META.desc);
      if (BASE_META.ogDesc) setMeta('property', 'og:description', BASE_META.ogDesc);
      if (BASE_META.twDesc) setMeta('name', 'twitter:description', BASE_META.twDesc);
      setMeta('property', 'og:title', BASE_META.ogTitle || BASE_META.title);
      setMeta('name', 'twitter:title', BASE_META.twTitle || BASE_META.title);
      if (BASE_META.ogUrl) setMeta('property', 'og:url', BASE_META.ogUrl);
      if (canonical && BASE_META.canonical) canonical.setAttribute('href', BASE_META.canonical);
      return;
    }
    var title = p.name + ' — ' + p.team + ' — Road To Pro';
    var stats = p.stats || {};
    var bits = [p.role, p.region, 'OVR ' + p.ovr];
    var twos = p.mmr && has(p.mmr.twos) ? p.mmr.twos : null;
    if (twos != null) bits.push('2v2 MMR ' + num(twos));
    if (has(stats.winPct)) bits.push('win rate ' + one(stats.winPct) + '%');
    var desc = p.name + ' (' + p.team + '): ' + bits.join(', ') + '. Career history, live ranked MMR and match stats on Road To Pro.';
    var url = location.origin + playerHref(p.name);
    document.title = title;
    setMeta('name', 'description', desc);
    setMeta('property', 'og:description', desc);
    setMeta('name', 'twitter:description', desc);
    setMeta('property', 'og:title', title);
    setMeta('name', 'twitter:title', title);
    setMeta('property', 'og:url', url);
    if (canonical) canonical.setAttribute('href', url);
  }

  function openPlayer(name) {
    var p = PLAYERS.find(function (x) { return x.name === name; });
    if (!p) return;
    if ($('#dbxDrawer').hidden) lastFocus = document.activeElement;
    state.open = name;
    state.tab = state.tab || 'overview';
    syncUrl();
    renderDrawer(p);
    updatePlayerMeta(p);
    $('#dbxDrawer').hidden = false;
    $('#dbxScrim').hidden = false;
    document.body.style.overflow = 'hidden';
    $('#dbxDrawer').scrollTop = 0;
    markExpanded(name);
    var heading = $('#dbxDrawerTitle');
    if (heading && heading.focus) { try { heading.focus({ preventScroll: true }); } catch (e) { heading.focus(); } }
  }

  function renderDrawer(p) {
    var tabs = [['overview', 'Overview'], ['attributes', 'Attributes'], ['career', 'Career'], ['ranked', 'Ranked'], ['stats', 'Stats']];
    if (p.history && p.history.length && (!ARCHIVE || trophiesFor(p).length)) tabs.push(['trophies', 'Trophies']);
    var body = state.tab === 'attributes' ? tabAttributes(p)
      : state.tab === 'career' ? tabCareer(p)
      : state.tab === 'ranked' ? tabRanked(p)
      : state.tab === 'stats' ? tabStats(p)
      : state.tab === 'trophies' ? tabTrophies(p)
      : tabOverview(p);
    var m = p.mmr;
    var inCompare = state.compare.indexOf(p.name) !== -1;
    var followBtns = window.RTPFollow
      ? window.RTPFollow.buttonHtml('player', p.name, { team: p.team, country: p.country }) + window.RTPFollow.linkHtml()
      : '';
    $('#dbxDrawer').innerHTML =
      '<div class="dbx-dhead">' +
        '<span class="crest">' + crest(p.team, 44) + '</span>' +
        '<div><h2 id="dbxDrawerTitle" tabindex="-1">' + esc(p.name) + '</h2><p>' + flag(p.country) + ' ' + esc(countryName(p.country) || 'Unknown country') + ' · <a class="dbx-tlink" href="' + esc(teamHref(p.team)) + '">' + esc(p.team) + '</a> · ' + esc(p.role) + '</p></div>' +
        '<button type="button" class="dbx-x" data-close aria-label="Close profile">×</button>' +
      '</div>' +
      '<div class="dbx-dstats">' +
        '<div><b>' + p.ovr + '</b><span>OVR</span></div>' +
        '<div><b>' + (m && has(m.twos) ? num(m.twos) : '–') + '</b><span>2v2 MMR</span></div>' +
        '<div><b>' + (MMR_RANK.get(p.name) ? '#' + MMR_RANK.get(p.name) : '–') + '</b><span>By 2v2</span></div>' +
        '<div><b>' + (p.history ? p.history.length : 0) + '</b><span>Seasons</span></div>' +
      '</div>' +
      '<nav class="dbx-tabs" role="tablist" aria-label="Profile sections">' + tabs.map(function (t) {
        return '<button type="button" role="tab" data-dtab="' + t[0] + '" aria-selected="' + (state.tab === t[0] ? 'true' : 'false') + '" class="' + (state.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
      }).join('') + '</nav>' +
      '<div class="dbx-body" role="tabpanel">' + body + '</div>' +
      '<div class="dbx-dfoot">' + followBtns +
        '<button type="button" class="rd-btn ' + (inCompare ? 'ghost' : 'primary') + '" data-addcompare="' + esc(p.name) + '">' + (inCompare ? 'Remove from compare' : 'Add to compare') + '</button>' +
        '<button type="button" class="rd-btn ghost" data-copylink="' + esc(p.name) + '">Copy link</button>' +
      '</div>';
  }

  function closeDrawer() {
    var name = state.open;
    state.open = null;
    state.tab = 'overview';
    syncUrl();
    $('#dbxDrawer').hidden = true;
    $('#dbxScrim').hidden = true;
    document.body.style.overflow = '';
    updatePlayerMeta(null);
    markExpanded(null);
    var opener = null;
    if (name) {
      var links = document.querySelectorAll('[data-open-player]');
      for (var i = 0; i < links.length; i++) if (links[i].getAttribute('data-open-player') === name) { opener = links[i]; break; }
    }
    var target = (lastFocus && lastFocus !== document.body && document.contains(lastFocus) && document.querySelector('#dbxDrawer').contains(lastFocus) === false) ? lastFocus : opener;
    lastFocus = null;
    if (target && target.focus) { try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); } }
  }

  function copyLink(btn, name) {
    var url = location.origin + location.pathname + '?player=' + encodeURIComponent(name);
    try {
      var cu = new URL(location.href);
      cu.searchParams.set('player', name);
      url = cu.origin + cu.pathname + cu.search;
    } catch (e) { /* keep the simple link */ }
    function ok() {
      if (!btn) return;
      btn.textContent = 'Link copied';
      setTimeout(function () { btn.textContent = 'Copy link'; }, 1600);
    }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = url; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); ok();
      } catch (e) { window.prompt('Copy this link', url); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, fallback);
    else fallback();
  }

  /* ------------------------------ compare ------------------------------ */
  function openCompare() {
    var a = PLAYERS.find(function (p) { return p.name === state.compare[0]; });
    var b = PLAYERS.find(function (p) { return p.name === state.compare[1]; });
    if (!a || !b) return;
    function metric(label, fn, higher, fmt) {
      var va = fn(a), vb = fn(b);
      var showA = has(va) ? (fmt ? fmt(va) : va) : '–';
      var showB = has(vb) ? (fmt ? fmt(vb) : vb) : '–';
      var wins = has(va) && has(vb) && va !== vb && higher;
      var low = has(va) && has(vb) && va !== vb && !higher;
      return '<tr><th>' + esc(label) + '</th>' +
        '<td class="left' + (wins && va > vb || low && va < vb ? ' win' : '') + '">' + showA + '</td>' +
        '<td class="' + (wins && vb > va || low && vb < va ? 'win' : '') + '">' + showB + '</td></tr>';
    }
    var rows =
      metric('OVR', function (p) { return p.ovr; }, true, num) +
      metric('2v2 MMR', function (p) { return p.mmr && p.mmr.twos; }, true, num) +
      metric('1v1 MMR', function (p) { return p.mmr && p.mmr.ones; }, true, num) +
      metric('3v3 MMR', function (p) { return p.mmr && p.mmr.threes; }, true, num) +
      metric('Age', function (p) { return p.age; }, false) +
      metric('Seasons', function (p) { return p.history && p.history.length; }, true) +
      metric('Career win %', function (p) { return one(p.stats && p.stats.winPct); }, true) +
      metric('Match rating', function (p) { return two(p.stats && p.stats.rating); }, true) +
      metric('Goals / game', function (p) { return two(p.stats && p.stats.goalsPerGame); }, true) +
      metric('Assists / game', function (p) { return two(p.stats && p.stats.assistsPerGame); }, true) +
      metric('Saves / game', function (p) { return two(p.stats && p.stats.savesPerGame); }, true) +
      metric('Shooting %', function (p) { return one(p.stats && p.stats.shootingPct); }, true) +
      metric('Demos / game', function (p) { return two(p.stats && p.stats.demosPerGame); }, true);
    function head(p) {
      return '<div>' + flag(p.country) + ' <b>' + esc(p.name) + '</b><small><a class="dbx-tlink" href="' + esc(teamHref(p.team)) + '">' + esc(p.team) + '</a> · ' + esc(p.role) + '</small></div>';
    }
    $('#dbxCmp').innerHTML =
      '<div class="dbx-mhead"><div><h2>Player comparison</h2><p>Numbers from the same database. Highlighted cells are the better value.</p></div><button type="button" class="dbx-x" data-closecmp aria-label="Close">×</button></div>' +
      '<div class="dbx-cmpnames">' + head(a) + head(b) + '</div>' +
      '<table class="dbx-cmptable"><tbody>' + rows + '</tbody></table>' +
      '<div class="dbx-mfoot"><button type="button" class="rd-btn ghost" data-closecmp>Close</button></div>';
    $('#dbxCmpWrap').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeCompare() {
    $('#dbxCmpWrap').hidden = true;
    if ($('#dbxDrawer').hidden) document.body.style.overflow = '';
  }

  function teamInfo(name) {
    var players = PLAYERS.filter(function (p) { return p.team === name; });
    var meta = TEAM_BY_NAME.get(name) || {};
    var mmr = players.map(function (p) { return p.mmr && p.mmr.twos; }).filter(has);
    var arc = ARCHIVE && ARCHIVE.teams.get(canonName(name));
    return {
      name: name,
      region: meta.region || (players[0] && players[0].region) || '',
      coach: meta.coach || '',
      players: players,
      ovr: players.length ? Math.round(avg(players.map(function (p) { return p.ovr; }))) : null,
      mmr: mmr.length ? Math.round(avg(mmr)) : null,
      arc: arc || null
    };
  }

  function openTeamCompare() {
    if (state.teamCompare.length !== 2) return;
    if (!ARCHIVE) {
      $('#dbxCmp').innerHTML = '<div class="dbx-mhead"><div><h2>Team comparison</h2><p>Loading the RLCS archive…</p></div><button type="button" class="dbx-x" data-closecmp aria-label="Close">×</button></div>' +
        '<div class="dbx-emptybox" style="padding:20px">Reading 297 events for titles and series records.</div>';
      $('#dbxCmpWrap').hidden = false;
      document.body.style.overflow = 'hidden';
      loadArchive().then(function () { openTeamCompare(); }).catch(function () { closeCompare(); });
      return;
    }
    var a = teamInfo(state.teamCompare[0]);
    var b = teamInfo(state.teamCompare[1]);
    function d(v, suffix) { return has(v) ? v + (suffix || '') : '–'; }
    function arcRow(label, get, suffix) {
      var va = a.arc ? get(a.arc) : null;
      var vb = b.arc ? get(b.arc) : null;
      return '<tr><th>' + esc(label) + '</th><td class="left">' + d(va, suffix) + '</td><td>' + d(vb, suffix) + '</td></tr>';
    }
    function rate(t) { return t && t.arc && t.arc.w + t.arc.l ? one((t.arc.w / (t.arc.w + t.arc.l)) * 100) : null; }
    function last5(t) {
      if (!t.arc || !t.arc.recent.length) return '–';
      return t.arc.recent.map(function (m) {
        return '<span class="dbx-res ' + (m.w ? 'w' : 'l') + '" title="' + esc(m.opp + ' · ' + m.event) + '">' + (m.w ? 'W' : 'L') + '</span>';
      }).join('');
    }
    function roster(t) {
      if (!t.players.length) return '–';
      return t.players.map(function (p) { return esc(p.name); }).join(', ');
    }
    var rows =
      '<tr><th>Region</th><td class="left">' + esc(a.region || '–') + '</td><td>' + esc(b.region || '–') + '</td></tr>' +
      '<tr><th>Coach</th><td class="left">' + esc(a.coach || '–') + '</td><td>' + esc(b.coach || '–') + '</td></tr>' +
      '<tr><th>Roster</th><td class="left dbx-rost">' + roster(a) + '</td><td class="dbx-rost">' + roster(b) + '</td></tr>' +
      '<tr><th>Squad OVR</th><td class="left">' + d(a.ovr) + '</td><td>' + d(b.ovr) + '</td></tr>' +
      '<tr><th>Avg 2v2</th><td class="left">' + (a.mmr == null ? '–' : num(a.mmr)) + '</td><td>' + (b.mmr == null ? '–' : num(b.mmr)) + '</td></tr>' +
      arcRow('Titles', function (t) { return t.titles; }) +
      arcRow('Runner-up', function (t) { return t.runnerUps; }) +
      '<tr><th>Series record</th><td class="left">' + (a.arc && a.arc.w + a.arc.l ? a.arc.w + '–' + a.arc.l : '–') + '</td><td>' + (b.arc && b.arc.w + b.arc.l ? b.arc.w + '–' + b.arc.l : '–') + '</td></tr>' +
      '<tr><th>Series win %</th><td class="left">' + d(rate(a), '%') + '</td><td>' + d(rate(b), '%') + '</td></tr>' +
      '<tr><th>Last 5</th><td class="left">' + last5(a) + '</td><td>' + last5(b) + '</td></tr>';
    function head(t) {
      return '<div class="dbx-cmphead">' + crest(t.name, 26) + '<div><b>' + esc(t.name) + '</b><small>' + esc(t.region || 'Region unknown') + '</small></div></div>';
    }
    $('#dbxCmp').innerHTML =
      '<div class="dbx-mhead"><div><h2>Team comparison</h2><p>Titles and series come from the RLCS archive. Dash means no value on record.</p></div><button type="button" class="dbx-x" data-closecmp aria-label="Close">×</button></div>' +
      '<div class="dbx-cmpnames">' + head(a) + head(b) + '</div>' +
      '<table class="dbx-cmptable"><tbody>' + rows + '</tbody></table>' +
      '<div class="dbx-mfoot"><button type="button" class="rd-btn ghost" data-closecmp>Close</button></div>';
    $('#dbxCmpWrap').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function toggleTeamCompare(name) {
    var i = state.teamCompare.indexOf(name);
    if (i !== -1) state.teamCompare.splice(i, 1);
    else {
      state.teamCompare.push(name);
      if (state.teamCompare.length > 2) state.teamCompare.shift();
    }
    render();
  }

  /* ------------------------------ actions ------------------------------ */
  function toggleCompare(name) {
    var i = state.compare.indexOf(name);
    if (i !== -1) state.compare.splice(i, 1);
    else {
      state.compare.push(name);
      if (state.compare.length > 2) state.compare.shift();
    }
    render();
    if (state.open) renderDrawer(PLAYERS.find(function (p) { return p.name === state.open; }));
  }

  function csv() {
    var rows = filteredPlayers();
    var head = ['name', 'team', 'region', 'country', 'age', 'role', 'ovr', 'potential', 'mmr_2v2', 'mmr_1v1', 'mmr_3v3', 'rank', 'seasons', 'career_win_pct', 'match_rating', 'goals_per_game', 'assists_per_game', 'saves_per_game', 'shooting_pct'];
    var lines = [head.join(',')];
    rows.forEach(function (p) {
      var m = p.mmr || {};
      var s = p.stats || {};
      var cells = [p.name, p.team, p.region, p.country, p.age, p.role, p.ovr, p.pot, m.twos, m.ones, m.threes, m.rank, p.history ? p.history.length : '', s.winPct, s.rating, s.goalsPerGame, s.assistsPerGame, s.savesPerGame, s.shootingPct];
      lines.push(cells.map(function (v) {
        var t = v == null ? '' : String(v);
        return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
      }).join(','));
    });
    var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'road-to-pro-database.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ------------------------------ events ------------------------------ */
  $('#dbxSearch').addEventListener('input', function (e) { state.q = e.target.value; render(); });
  $('#dbxSort').addEventListener('change', function (e) {
    state.sort = e.target.value;
    state.dir = ['name', 'age', 'region', 'coach'].indexOf(state.sort) !== -1 ? 1 : -1;
    render();
  });
  $('#dbxOnlyMmr').addEventListener('change', function (e) { state.onlyMmr = e.target.checked; render(); });
  $('#dbxReset').addEventListener('click', function () {
    state.q = ''; state.region = 'all'; state.role = 'all'; state.sort = 'ovr'; state.dir = -1; state.onlyMmr = false; state.mode = 'players'; state.teamCompare = [];
    $('#dbxSearch').value = ''; $('#dbxSort').value = 'ovr';
    render();
  });
  $('#dbxCsv').addEventListener('click', csv);
  $('#dbxCompare').addEventListener('click', function () {
    if (state.mode === 'teams') openTeamCompare();
    else openCompare();
  });
  $('#dbxCsv').setAttribute('title', 'Download the current filter as a CSV file');

  document.querySelectorAll('.dbx-modes button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.mode = b.dataset.mode;
      if (state.mode === 'teams' && TEAM_SORTS.indexOf(state.sort) === -1) { state.sort = 'avgOvr'; state.dir = -1; }
      if (state.mode === 'players' && PLAYER_SORTS.indexOf(state.sort) === -1) { state.sort = 'ovr'; state.dir = -1; }
      render();
    });
  });

  $('#dbxRegions').addEventListener('click', function (e) {
    var b = e.target.closest('[data-region]');
    if (!b) return;
    state.region = b.dataset.region;
    render();
  });
  $('#dbxRoles').addEventListener('click', function (e) {
    var b = e.target.closest('[data-role]');
    if (!b) return;
    state.role = b.dataset.role;
    render();
  });

  $('#dbxHead').addEventListener('click', function (e) {
    var b = e.target.closest('[data-sort]');
    if (!b) return;
    var key = b.dataset.sort;
    if (state.sort === key) state.dir = -state.dir;
    else { state.sort = key; state.dir = ['name', 'age', 'region', 'coach'].indexOf(key) !== -1 ? 1 : -1; }
    render();
  });

  $('#dbxBody').addEventListener('click', function (e) {
    var pickTeam = e.target.closest('[data-pickteam]');
    if (pickTeam) { toggleTeamCompare(pickTeam.dataset.pickteam); return; }
    var pick = e.target.closest('[data-pick]');
    if (pick) { toggleCompare(pick.dataset.pick); return; }
    var opener = e.target.closest('[data-open-player]');
    if (opener) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1 || e.button === 2) return;
      e.preventDefault();
      openPlayer(opener.getAttribute('data-open-player'));
      return;
    }
    if (e.target.closest('a')) return;
    var squad = e.target.closest('[data-team-squad]');
    if (squad) {
      state.q = squad.getAttribute('data-team-squad');
      state.mode = 'players'; state.sort = 'ovr'; state.dir = -1;
      $('#dbxSearch').value = state.q;
      render();
      return;
    }
    var team = e.target.closest('[data-team]');
    if (team) { state.q = team.dataset.team; state.mode = 'players'; state.sort = 'ovr'; state.dir = -1; $('#dbxSearch').value = state.q; render(); return; }
    var row = e.target.closest('[data-player]');
    if (row) openPlayer(row.dataset.player);
  });

  $('#dbxScrim').addEventListener('click', closeDrawer);
  $('#dbxDrawer').addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) return closeDrawer();
    var t = e.target.closest('[data-dtab]');
    if (t) {
      state.tab = t.dataset.dtab;
      renderDrawer(PLAYERS.find(function (p) { return p.name === state.open; }));
      var tabBtn = $('#dbxDrawer [data-dtab="' + state.tab + '"]');
      if (tabBtn) tabBtn.focus();
      return;
    }
    var add = e.target.closest('[data-addcompare]');
    if (add) {
      toggleCompare(add.dataset.addcompare);
      if (state.compare.length === 2) closeDrawer();
      return;
    }
    var cp = e.target.closest('[data-copylink]');
    if (cp) copyLink(cp, cp.dataset.copylink);
  });

  $('#dbxRecords').addEventListener('click', function (e) {
    var b = e.target.closest('[data-record-player]');
    if (b) openPlayer(b.dataset.recordPlayer);
  });
  $('#dbxCmpWrap').addEventListener('click', function (e) {
    if (e.target.closest('[data-closecmp]') || e.target.id === 'dbxCmpWrap') closeCompare();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!$('#dbxCmpWrap').hidden) closeCompare();
      else if (!$('#dbxDrawer').hidden) closeDrawer();
      return;
    }
    if (e.key === 'Tab' && !$('#dbxDrawer').hidden) {
      var panel = $('#dbxDrawer');
      var focusables = panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled])');
      if (!focusables.length) return;
      var first = focusables[0], last = focusables[focusables.length - 1];
      var active = document.activeElement;
      if (e.shiftKey && (active === first || active === panel || active === $('#dbxDrawerTitle'))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault(); first.focus();
      }
    }
  });

  /* ------------------------------ boot ------------------------------ */
  $('#dbxKpiPros').textContent = num(PLAYERS.length);
  $('#dbxKpiTeams').textContent = num(new Set(PLAYERS.map(function (p) { return p.team; })).size);
  $('#dbxKpiMmr').textContent = num(MMRS);
  $('#dbxKpiRegions').textContent = num(REGIONS.length);
  var deepPlayer = readUrl();
  render();
  if (deepPlayer) {
    var deepTarget = PLAYERS.find(function (x) { return x.name === deepPlayer; });
    if (deepTarget) openPlayer(deepTarget.name);
    else {
      var note = $('#dbxDeepNote');
      if (note) {
        note.hidden = false;
        note.textContent = 'No pro is named “' + deepPlayer + '” in this database. The full table is shown instead.';
      }
    }
  }
})();
