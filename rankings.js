/* Power rankings page: our own Elo table from the tournament match database. */
(function () {
  'use strict';

  var DATA = window.TEAM_ELO;
  var body = document.getElementById('rankBody');
  var empty = document.getElementById('rankEmpty');
  var countEl = document.getElementById('rankCount');
  var updatedEl = document.getElementById('rankUpdated');
  var windowEl = document.getElementById('rankWindow');
  var searchEl = document.getElementById('rankSearch');
  var chipsEl = document.getElementById('rankRegions');
  var resetEl = document.getElementById('rankReset');
  var noteEl = document.getElementById('rankNote');

  var state = { q: '', region: 'all' };
  var REGION_ORDER = ['EU', 'NA', 'MENA', 'SAM', 'APAC', 'OCE', 'SSA'];
  var MOVE_DAYS = (DATA && DATA.moveDays) || 30;

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function num(n) {
    return Number(n).toLocaleString('en-GB');
  }

  function dayLabel(iso) {
    var d = new Date(iso);
    if (!isFinite(d.getTime())) return '';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  function crest(name, size) {
    var t = window.TEAM_BY_NAME && window.TEAM_BY_NAME.get(name);
    if (!t) t = { name: name, short: String(name || '?').slice(0, 2), color: 'hsl(210 35% 42%)', real: true };
    try {
      return window.crestSvg ? window.crestSvg(t, size || 20) : '';
    } catch (e) {
      return '';
    }
  }

  function fail(message) {
    if (body) body.innerHTML = '';
    if (empty) {
      empty.hidden = false;
      empty.textContent = message;
    }
    if (countEl) countEl.textContent = 'No ratings loaded';
    if (updatedEl) updatedEl.textContent = '';
    if (windowEl) windowEl.textContent = 'Last 12 months';
  }

  if (!DATA || !Array.isArray(DATA.teams)) {
    fail('The rating file did not load. Rebuild it with node tools/build-team-elo.mjs.');
    return;
  }
  if (!DATA.teams.length) {
    fail('Not enough completed series in this window to rank teams. A team needs at least ' + (DATA.minMatches || 5) + ' series.');
    if (countEl) countEl.textContent = 'No ranked teams';
    return;
  }

  var teams = DATA.teams.slice().sort(function (a, b) {
    return (a.rank || 0) - (b.rank || 0);
  });

  function teamMatches(t) {
    if (state.region !== 'all' && (t.region || 'Unknown') !== state.region) return false;
    if (!state.q) return true;
    var q = state.q.toLowerCase();
    return String(t.team || '').toLowerCase().indexOf(q) !== -1 ||
      String(t.lastEvent || '').toLowerCase().indexOf(q) !== -1;
  }

  function regionList() {
    var seen = {};
    teams.forEach(function (t) {
      var r = t.region || 'Unknown';
      seen[r] = (seen[r] || 0) + 1;
    });
    return Object.keys(seen).sort(function (a, b) {
      if (a === 'Unknown') return 1;
      if (b === 'Unknown') return -1;
      var ia = REGION_ORDER.indexOf(a);
      var ib = REGION_ORDER.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    }).map(function (r) { return { region: r, n: seen[r] }; });
  }

  /* ---------- URL state: ?q=...&region=... ---------- */
  function readUrl() {
    try {
      var p = new URLSearchParams(location.search);
      var q = p.get('q') || '';
      var region = p.get('region') || 'all';
      state.q = q.trim().slice(0, 80);
      state.region = region || 'all';
    } catch (e) {
      state.q = '';
      state.region = 'all';
    }
  }

  function dropUnknownRegion() {
    if (state.region === 'all') return;
    var ok = regionList().some(function (r) { return r.region === state.region; });
    if (!ok) state.region = 'all';
  }

  function syncUrl() {
    try {
      var p = new URLSearchParams();
      if (state.q) p.set('q', state.q);
      if (state.region !== 'all') p.set('region', state.region);
      var qs = p.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    } catch (e) { /* file:// or old browser */ }
  }

  /* ---------- movement over the last 30 days ---------- */
  function moveHtml(t) {
    var d = t.delta;
    if (d == null || typeof d !== 'number' || !isFinite(d)) {
      var newLabel = 'Not ranked ' + MOVE_DAYS + ' days ago';
      return '<span class="rank-move new" title="' + esc(newLabel) + '">NEW<span class="rank-sr">: ' + esc(newLabel) + '</span></span>';
    }
    if (d > 0) {
      return '<span class="rank-move up" title="Up ' + d + ' since ' + MOVE_DAYS + ' days ago">' +
        '<span aria-hidden="true">▲</span> ' + d +
        '<span class="rank-sr"> places up in the last ' + MOVE_DAYS + ' days</span></span>';
    }
    if (d < 0) {
      var n = Math.abs(d);
      return '<span class="rank-move down" title="Down ' + n + ' since ' + MOVE_DAYS + ' days ago">' +
        '<span aria-hidden="true">▼</span> ' + n +
        '<span class="rank-sr"> places down in the last ' + MOVE_DAYS + ' days</span></span>';
    }
    return '<span class="rank-move flat" title="No change in the last ' + MOVE_DAYS + ' days">' +
      '<span aria-hidden="true">–</span><span class="rank-sr">No change in rank in the last ' + MOVE_DAYS + ' days</span></span>';
  }

  /* ---------- 8-week rating sparkline ---------- */
  function sparkHtml(t) {
    var h = Array.isArray(t.history) ? t.history.filter(function (v) {
      return typeof v === 'number' && isFinite(v);
    }) : [];
    if (h.length < 2) return '';
    var w = 64, ht = 16, pad = 2;
    var min = Math.min.apply(null, h);
    var max = Math.max.apply(null, h);
    var span = max - min || 1;
    var pts = h.map(function (v, i) {
      var x = pad + (i * (w - pad * 2)) / (h.length - 1);
      var y = ht - pad - ((v - min) / span) * (ht - pad * 2);
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    var first = h[0], last = h[h.length - 1];
    var diff = last - first;
    var dir = diff > 0.05 ? 'up' : diff < -0.05 ? 'down' : 'flat';
    var weeks = h.length - 1;
    var label = 'Elo ' + dir + ' over the last ' + weeks + ' weeks: ' + Math.round(first) + ' to ' + Math.round(last);
    return '<span class="rank-sparkwrap" title="' + esc(label) + '">' +
      '<svg class="rank-spark ' + dir + '" width="' + w + '" height="' + ht + '" viewBox="0 0 ' + w + ' ' + ht + '" aria-hidden="true" focusable="false">' +
      '<polyline points="' + pts + '"></polyline></svg>' +
      '<span class="rank-sr">' + esc(label) + '</span></span>';
  }

  function renderChips() {
    var regions = regionList();
    var html = '<button type="button" class="tpx-chip' + (state.region === 'all' ? ' on' : '') + '" data-region="all" aria-pressed="' + (state.region === 'all') + '">All <small>' + teams.length + '</small></button>';
    html += regions.map(function (r) {
      var on = state.region === r.region;
      return '<button type="button" class="tpx-chip' + (on ? ' on' : '') + '" data-region="' + esc(r.region) + '" aria-pressed="' + on + '">' +
        (r.region === 'Unknown' ? '<span class="unknown">Unknown</span>' : esc(r.region)) +
        ' <small>' + r.n + '</small></button>';
    }).join('');
    chipsEl.innerHTML = html;
  }

  function render() {
    var rows = teams.filter(teamMatches);
    body.innerHTML = rows.map(function (t) {
      var top = (t.rank <= 3) ? ' top' : '';
      var region = !t.region || t.region === 'Unknown'
        ? '<span class="unknown">Unknown</span>'
        : '<span class="rank-region">' + esc(t.region) + '</span>';
      var when = t.lastDate ? dayLabel(t.lastDate) : '';
      return '<tr>' +
        '<td class="num rank-pos' + top + '">' + esc(t.rank) + '</td>' +
        '<td class="num rank-movecell">' + moveHtml(t) + '</td>' +
        '<td><span class="tpx-teamcell">' + crest(t.team, 18) + '<a class="tpx-teamlink" href="/team?name=' + encodeURIComponent(t.team) + '">' + esc(t.team) + '</a></span></td>' +
        '<td>' + region + '</td>' +
        '<td class="num rank-elo">' + num(Math.round(t.rating)) + sparkHtml(t) + '</td>' +
        '<td class="num rank-record">' + num(t.wins) + '–' + num(t.losses) + '</td>' +
        '<td class="num">' + num(t.matches) + '</td>' +
        '<td><span class="rank-ev" title="' + esc(t.lastEvent) + '">' + esc(t.lastEvent || 'Unknown') + '</span>' + (when ? '<span class="rank-evsub">' + esc(when) + '</span>' : '') + '</td>' +
        '</tr>';
    }).join('');
    empty.hidden = rows.length !== 0;
    empty.textContent = 'No team matches those filters.';
    countEl.textContent = 'Showing ' + rows.length + ' of ' + teams.length + ' teams';
  }

  /* Header numbers */
  var kpiTeams = document.getElementById('rankKpiTeams');
  var kpiMatches = document.getElementById('rankKpiMatches');
  var kpiWindow = document.getElementById('rankKpiWindow');
  if (kpiTeams) kpiTeams.textContent = num(teams.length);
  if (kpiMatches) kpiMatches.textContent = num(DATA.matches || 0);
  if (kpiWindow) kpiWindow.textContent = '12 mo';

  if (windowEl && DATA.window && DATA.window.label) windowEl.textContent = DATA.window.label;
  if (updatedEl) {
    var updated = dayLabel(DATA.generated);
    updatedEl.textContent = 'Updated ' + (updated || 'recently');
  }
  if (noteEl && DATA.window) {
    var histPoints = 0;
    teams.forEach(function (t) { if (Array.isArray(t.history) && t.history.length > histPoints) histPoints = t.history.length; });
    var trendText = histPoints > 1 ? ' The line under Elo shows the rating at each of the last ' + histPoints + ' weekly checkpoints.' : '';
    noteEl.innerHTML = 'Ratings use every completed series in our BLAST-sourced match database from <b>' + esc(DATA.window.label) + '</b>. ' +
      'Regions come from the regional events each team played in during that window, not from a current roster. ' +
      'Move is the rank change over the last ' + MOVE_DAYS + ' days (NEW means the team was not ranked then).' + trendText + ' ' +
      'A 4–0 series counts for more than a 4–3 series. This is our own form guide: it is not an official RLCS ranking and not BLAST\'s Power Rankings. ' +
      '<a href="/tournaments">Browse the source matches</a>.';
  }

  readUrl();
  dropUnknownRegion();
  if (searchEl) searchEl.value = state.q;
  renderChips();
  render();

  if (searchEl) searchEl.addEventListener('input', function () {
    state.q = searchEl.value.trim();
    syncUrl();
    render();
  });

  chipsEl.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-region]');
    if (!btn) return;
    state.region = btn.getAttribute('data-region');
    syncUrl();
    renderChips();
    render();
    var keep = chipsEl.querySelector('[data-region="' + state.region.replace(/"/g, '\\"') + '"]');
    if (keep) keep.focus();
  });

  resetEl.addEventListener('click', function () {
    state.q = '';
    state.region = 'all';
    searchEl.value = '';
    syncUrl();
    renderChips();
    render();
    searchEl.focus();
  });

  window.addEventListener('popstate', function () {
    readUrl();
    dropUnknownRegion();
    if (searchEl) searchEl.value = state.q;
    renderChips();
    render();
  });
})();
