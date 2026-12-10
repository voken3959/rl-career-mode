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
  function flag(code) {
    var c = String(code || '').toLowerCase();
    return /^[a-z]{2}$/.test(c)
      ? '<img class="flag" src="https://flagcdn.com/w20/' + c + '.png" alt="' + c.toUpperCase() + '" title="' + c.toUpperCase() + '" loading="lazy">'
      : '';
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
  var state = { mode: 'players', q: '', region: 'all', role: 'all', sort: 'ovr', dir: -1, onlyMmr: false, open: null, tab: 'overview', compare: [] };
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
    var groups = new Map();
    PLAYERS.forEach(function (p) {
      if (!groups.has(p.team)) groups.set(p.team, []);
      groups.get(p.team).push(p);
    });
    var rows = [];
    groups.forEach(function (players, name) {
      var meta = TEAM_BY_NAME.get(name) || {};
      var mmrList = players.map(function (p) { return p.mmr && p.mmr.twos; }).filter(has);
      rows.push({
        name: name,
        region: meta.region || players[0].region,
        coach: meta.coach || '',
        players: players,
        count: players.length,
        avgOvr: avg(players.map(function (p) { return p.ovr; })),
        avgMmr: mmrList.length ? avg(mmrList) : null
      });
    });
    var q = state.q.trim().toLowerCase();
    return rows.filter(function (t) {
      if (state.region !== 'all' && t.region !== state.region) return false;
      if (!q) return true;
      return (t.name + ' ' + t.region + ' ' + t.coach + ' ' + t.players.map(function (p) { return p.name; }).join(' ')).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) {
      var d = b.avgOvr - a.avgOvr;
      if (state.dir === 1) d = -d;
      return d || a.name.localeCompare(b.name);
    });
  }

  /* ------------------------------ shell ------------------------------ */
  function chips() {
    var regions = [{ id: 'all', label: 'All regions', n: PLAYERS.length }].concat(REGIONS.map(function (r) { return { id: r.id, label: r.id, n: r.n }; }));
    $('#dbxRegions').innerHTML = regions.map(function (r) {
      return '<button type="button" class="dbx-chip' + (state.region === r.id ? ' on' : '') + '" data-region="' + esc(r.id) + '">' + esc(r.label) + ' <small>' + r.n + '</small></button>';
    }).join('');
    var roles = [{ id: 'all', label: 'All roles', n: PLAYERS.length }].concat(ROLES.map(function (r) { return { id: r.id, label: r.id, n: r.n }; }));
    $('#dbxRoles').innerHTML = roles.map(function (r) {
      return '<button type="button" class="dbx-chip' + (state.role === r.id ? ' on' : '') + '" data-role="' + esc(r.id) + '">' + esc(r.label) + ' <small>' + r.n + '</small></button>';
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
    return '<tr><th class="dbx-check" aria-label="Compare"></th><th class="num">#</th>' + cols.map(function (c) {
      var on = state.sort === c.key;
      return '<th class="' + (c.cls || '') + (on ? ' on' : '') + '">' +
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
      '<td class="pname"><span class="cellplayer">' + flag(p.country) + '<span class="nm">' + esc(p.name) + '</span></span></td>' +
      '<td class="c-team"><span class="cellteam">' + crest(p.team, 20) + '<span>' + esc(p.team) + '</span></span></td>' +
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
    return '<tr><th class="dbx-check"></th><th class="num">#</th>' + cols.map(function (c) {
      var on = state.sort === c.key;
      return '<th class="' + (c.cls || '') + (on ? ' on' : '') + '">' + esc(c.label) + '</th>';
    }).join('') + '</tr>';
  }

  function teamRow(t, i) {
    return '<tr class="teamrow" data-team="' + esc(t.name) + '">' +
      '<td class="dbx-check"></td>' +
      '<td class="num rank">' + (i + 1) + '</td>' +
      '<td class="pname"><span class="cellteam">' + crest(t.name, 22) + '<span>' + esc(t.name) + '</span></span></td>' +
      '<td class="c-region"><span class="tag">' + esc(t.region) + '</span></td>' +
      '<td class="num">' + t.count + '</td>' +
      '<td class="num ovr">' + Math.round(t.avgOvr) + '</td>' +
      '<td class="num">' + (has(t.avgMmr) ? num(Math.round(t.avgMmr)) : '<span class="unknown">Unknown</span>') + '</td>' +
      '<td class="c-team">' + (t.coach ? esc(t.coach) : '<span class="unknown">–</span>') + '</td>' +
      '</tr>';
  }

  function render() {
    chips();
    var teams = state.mode === 'teams';
    var rows = teams ? teamRows() : filteredPlayers();
    $('#dbxHead').innerHTML = teams ? teamHead() : playerHead();
    $('#dbxBody').innerHTML = rows.map(function (r, i) { return teams ? teamRow(r, i) : playerRow(r, i); }).join('');
    $('#dbxEmpty').hidden = rows.length > 0;
    $('#dbxCount').textContent = teams
      ? rows.length + ' of ' + new Set(PLAYERS.map(function (p) { return p.team; })).size + ' teams'
      : rows.length + ' of ' + PLAYERS.length + ' players';
    document.querySelectorAll('.dbx-modes button').forEach(function (b) {
      var on = b.dataset.mode === (teams ? 'teams' : 'players');
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('#dbxOnlyMmr').checked = state.onlyMmr;
    $('#dbxCompare').disabled = state.compare.length !== 2;
    $('#dbxCompare').textContent = 'Compare (' + state.compare.length + ')';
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
      kv('Team', crest(p.team, 18) + ' ' + esc(p.team)) +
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
        '<div class="tt">' + crest(h.team, 18) + '<span>' + esc(h.team) + '</span></div>' +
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

  function openPlayer(name) {
    var p = PLAYERS.find(function (x) { return x.name === name; });
    if (!p) return;
    state.open = name;
    state.tab = state.tab || 'overview';
    renderDrawer(p);
    $('#dbxDrawer').hidden = false;
    $('#dbxScrim').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function renderDrawer(p) {
    var tabs = [['overview', 'Overview'], ['attributes', 'Attributes'], ['career', 'Career'], ['ranked', 'Ranked'], ['stats', 'Stats']];
    var body = state.tab === 'attributes' ? tabAttributes(p)
      : state.tab === 'career' ? tabCareer(p)
      : state.tab === 'ranked' ? tabRanked(p)
      : state.tab === 'stats' ? tabStats(p)
      : tabOverview(p);
    var m = p.mmr;
    var inCompare = state.compare.indexOf(p.name) !== -1;
    $('#dbxDrawer').innerHTML =
      '<div class="dbx-dhead">' +
        '<span class="crest">' + crest(p.team, 44) + '</span>' +
        '<div><h2>' + esc(p.name) + '</h2><p>' + flag(p.country) + ' ' + esc(countryName(p.country) || 'Unknown country') + ' · ' + esc(p.team) + ' · ' + esc(p.role) + '</p></div>' +
        '<button type="button" class="dbx-x" data-close aria-label="Close">×</button>' +
      '</div>' +
      '<div class="dbx-dstats">' +
        '<div><b>' + p.ovr + '</b><span>OVR</span></div>' +
        '<div><b>' + (m && has(m.twos) ? num(m.twos) : '–') + '</b><span>2v2 MMR</span></div>' +
        '<div><b>' + (MMR_RANK.get(p.name) ? '#' + MMR_RANK.get(p.name) : '–') + '</b><span>By 2v2</span></div>' +
        '<div><b>' + (p.history ? p.history.length : 0) + '</b><span>Seasons</span></div>' +
      '</div>' +
      '<nav class="dbx-tabs">' + tabs.map(function (t) {
        return '<button type="button" data-dtab="' + t[0] + '" class="' + (state.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
      }).join('') + '</nav>' +
      '<div class="dbx-body">' + body + '</div>' +
      '<div class="dbx-dfoot">' +
        '<button type="button" class="rd-btn ' + (inCompare ? 'ghost' : 'primary') + '" data-addcompare="' + esc(p.name) + '">' + (inCompare ? 'Remove from compare' : 'Add to compare') + '</button>' +
      '</div>';
  }

  function closeDrawer() {
    state.open = null;
    $('#dbxDrawer').hidden = true;
    $('#dbxScrim').hidden = true;
    document.body.style.overflow = '';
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
      return '<div>' + flag(p.country) + ' <b>' + esc(p.name) + '</b><small>' + esc(p.team) + ' · ' + esc(p.role) + '</small></div>';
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
    state.dir = ['name', 'age'].indexOf(state.sort) !== -1 ? 1 : -1;
    render();
  });
  $('#dbxOnlyMmr').addEventListener('change', function (e) { state.onlyMmr = e.target.checked; render(); });
  $('#dbxReset').addEventListener('click', function () {
    state.q = ''; state.region = 'all'; state.role = 'all'; state.sort = 'ovr'; state.dir = -1; state.onlyMmr = false; state.mode = 'players';
    $('#dbxSearch').value = ''; $('#dbxSort').value = 'ovr';
    render();
  });
  $('#dbxCsv').addEventListener('click', csv);
  $('#dbxCompare').addEventListener('click', openCompare);
  $('#dbxCsv').setAttribute('title', 'Download the current filter as a CSV file');

  document.querySelectorAll('.dbx-modes button').forEach(function (b) {
    b.addEventListener('click', function () { state.mode = b.dataset.mode; render(); });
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
    else { state.sort = key; state.dir = ['name', 'age'].indexOf(key) !== -1 ? 1 : -1; }
    $('#dbxSort').value = ['ovr', 'twos', 'ones', 'threes', 'winPct', 'seasons', 'age', 'name'].indexOf(key) !== -1 ? key : 'ovr';
    render();
  });

  $('#dbxBody').addEventListener('click', function (e) {
    var pick = e.target.closest('[data-pick]');
    if (pick) { toggleCompare(pick.dataset.pick); return; }
    var team = e.target.closest('[data-team]');
    if (team) { state.q = team.dataset.team; state.mode = 'players'; $('#dbxSearch').value = state.q; render(); return; }
    var row = e.target.closest('[data-player]');
    if (row) openPlayer(row.dataset.player);
  });

  $('#dbxScrim').addEventListener('click', closeDrawer);
  $('#dbxDrawer').addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) return closeDrawer();
    var t = e.target.closest('[data-dtab]');
    if (t) { state.tab = t.dataset.dtab; renderDrawer(PLAYERS.find(function (p) { return p.name === state.open; })); return; }
    var add = e.target.closest('[data-addcompare]');
    if (add) {
      toggleCompare(add.dataset.addcompare);
      if (state.compare.length === 2) closeDrawer();
    }
  });
  $('#dbxCmpWrap').addEventListener('click', function (e) {
    if (e.target.closest('[data-closecmp]') || e.target.id === 'dbxCmpWrap') closeCompare();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!$('#dbxCmpWrap').hidden) closeCompare();
    else if (!$('#dbxDrawer').hidden) closeDrawer();
  });

  /* ------------------------------ boot ------------------------------ */
  $('#dbxKpiPros').textContent = num(PLAYERS.length);
  $('#dbxKpiTeams').textContent = num(new Set(PLAYERS.map(function (p) { return p.team; })).size);
  $('#dbxKpiMmr').textContent = num(MMRS);
  $('#dbxKpiRegions').textContent = num(REGIONS.length);
  render();
})();
