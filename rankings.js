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
    if (state.region !== 'all' && t.region !== state.region) return false;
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
        '<td><span class="tpx-teamcell">' + crest(t.team, 18) + '<a class="tpx-teamlink" href="/team/?name=' + encodeURIComponent(t.team) + '">' + esc(t.team) + '</a></span></td>' +
        '<td>' + region + '</td>' +
        '<td class="num rank-elo">' + num(Math.round(t.rating)) + '</td>' +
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
    noteEl.innerHTML = 'Ratings use every completed series in our BLAST-sourced match database from <b>' + esc(DATA.window.label) + '</b>. A missing region shows <span class="unknown">Unknown</span>. This is our own form guide: it is not an official RLCS ranking and not BLAST\'s Power Rankings. <a href="/tournaments">Browse the source matches</a>.';
  }

  renderChips();
  render();

  searchEl.addEventListener('input', function () {
    state.q = searchEl.value.trim();
    render();
  });

  chipsEl.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-region]');
    if (!btn) return;
    state.region = btn.getAttribute('data-region');
    renderChips();
    render();
  });

  resetEl.addEventListener('click', function () {
    state.q = '';
    state.region = 'all';
    searchEl.value = '';
    renderChips();
    render();
    searchEl.focus();
  });
})();
