/* Season points page: BLAST RLCS 2026 leaderboards, stage and region tabs. */
(function () {
  'use strict';

  var D = window.RLCS_LEADERBOARD || null;
  var state = { stage: 'major-1', region: 'eu' };
  var $ = function (sel) { return document.querySelector(sel); };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function teamObj(name) {
    var map = window.TEAM_BY_NAME;
    if (map && typeof map.get === 'function') return map.get(name) || { name: name, real: true };
    if (map && map[name]) return map[name];
    return { name: name, real: true };
  }

  function crest(name, size) {
    try {
      return window.crestSvg ? window.crestSvg(teamObj(name), size) : '';
    } catch (err) {
      return '';
    }
  }

  function teamHref(name) {
    var map = window.TEAM_BY_NAME;
    var known = false;
    if (map && typeof map.get === 'function') known = map.has(name);
    else if (map) known = Boolean(map[name]);
    return known ? '/team/?name=' + encodeURIComponent(name) : '';
  }

  function monthName(iso) {
    var d = new Date(iso + 'T00:00:00Z');
    if (isNaN(d.getTime())) return iso || 'Unknown';
    return d.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  function labelFor(list, id) {
    var item = (list || []).filter(function (x) { return x.id === id; })[0];
    return item ? item.label : id;
  }

  function valid(list, id) {
    return (list || []).some(function (x) { return x.id === id; });
  }

  function readUrl() {
    if (!D) return;
    var q = new URLSearchParams(location.search);
    var stage = q.get('stage');
    var region = q.get('region');
    if (valid(D.stages, stage)) state.stage = stage;
    if (valid(D.regions, region)) state.region = region;
  }

  function syncUrl() {
    try {
      var q = new URLSearchParams(location.search);
      q.set('stage', state.stage);
      q.set('region', state.region);
      history.replaceState(null, '', location.pathname + '?' + q.toString());
    } catch (err) { /* history can be blocked */ }
  }

  function tabs() {
    var stages = $('#sptStages');
    var regions = $('#sptRegions');
    if (!stages || !regions || !D) return;
    stages.innerHTML = D.stages.map(function (s) {
      return '<button type="button" data-stage="' + esc(s.id) + '" aria-pressed="false">' + esc(s.label) + '</button>';
    }).join('');
    regions.innerHTML = D.regions.map(function (r) {
      return '<button type="button" data-region="' + esc(r.id) + '" aria-pressed="false">' + esc(r.label) + '</button>';
    }).join('');
    stages.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-stage]');
      if (!btn) return;
      state.stage = btn.getAttribute('data-stage');
      render();
    });
    regions.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-region]');
      if (!btn) return;
      state.region = btn.getAttribute('data-region');
      render();
    });
  }

  function activeTabs() {
    document.querySelectorAll('#sptStages [data-stage]').forEach(function (btn) {
      var on = btn.getAttribute('data-stage') === state.stage;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll('#sptRegions [data-region]').forEach(function (btn) {
      var on = btn.getAttribute('data-region') === state.region;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function rowHtml(t, qualified) {
    var rank = Number(t.rank) || 0;
    var rkClass = rank === 1 ? ' r1' : rank === 2 ? ' r2' : rank === 3 ? ' r3' : '';
    var players = Array.isArray(t.players) ? t.players : [];
    var inline = players.length ? players.join(' · ') : 'Players unknown';
    var href = teamHref(t.team);
    var nameHtml = href
      ? '<a href="' + href + '">' + esc(t.team) + '</a>'
      : '<span class="spt-teamname">' + esc(t.team) + '</span>';
    return '<tr class="' + (qualified ? 'q' : '') + '">' +
      '<td class="spt-rank"><span class="spt-rk' + rkClass + '">' + rank + '</span></td>' +
      '<td><span class="spt-team"><span class="spt-crest">' + crest(t.team, 24) + '</span>' +
        nameHtml + '</span>' +
        '<small class="spt-inlineplayers">' + esc(inline) + '</small></td>' +
      '<td class="spt-players"><span class="spt-pchips">' +
        (players.length
          ? players.map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('')
          : '<span>Unknown</span>') +
      '</span></td>' +
      '<td class="spt-pts"><b>' + (Number.isFinite(Number(t.points)) ? Number(t.points) : '–') + '</b><small>pts</small></td>' +
    '</tr>';
  }

  function cutHtml(cut) {
    var n = Number(cut);
    return '<tr class="spt-cut"><td colspan="4"><div class="spt-cutline">' +
      '<i></i><span>Qualifying cut</span><small>Top ' + n + ' qualify</small><i></i>' +
    '</div></td></tr>';
  }

  function render() {
    if (!D) {
      var emptyEl = $('#sptEmpty');
      if (emptyEl) {
        emptyEl.hidden = false;
        emptyEl.textContent = 'The leaderboard data did not load. Open BLAST.tv for the official table.';
      }
      return;
    }
    var stageLabel = labelFor(D.stages, state.stage);
    var regionLabel = labelFor(D.regions, state.region);
    var table = D.tables[state.stage] && D.tables[state.stage][state.region];
    var cut = D.cuts[state.stage] ? D.cuts[state.stage][state.region] : null;
    var body = $('#sptBody');
    var empty = $('#sptEmpty');
    var summary = $('#sptSummary');
    var source = $('#sptSource');
    var caption = $('#sptCaption');

    activeTabs();
    if (source) source.href = (D.source || 'https://rocketleague.blast.tv/leaderboard/2026') + '/' + state.stage + '/' + state.region;
    if (caption) caption.textContent = 'RLCS ' + D.year + ' ' + stageLabel + ' ' + regionLabel + ' leaderboard';
    document.title = stageLabel + ' ' + regionLabel + ' — Season points — Road To Pro';

    $('#sptKpiStage').textContent = stageLabel;
    $('#sptKpiRegion').textContent = regionLabel;

    if (!table || !table.length) {
      body.innerHTML = '';
      empty.hidden = false;
      empty.textContent = 'BLAST has not published this table. Try another stage or region.';
      summary.textContent = '';
      $('#sptKpiLeader').textContent = 'Unknown';
      return;
    }

    var html = table.map(function (t, index) {
      var out = '';
      if (cut && index === cut) out += cutHtml(cut);
      return out + rowHtml(t, cut && index < cut);
    }).join('');
    if (cut && cut === table.length) html += cutHtml(cut);
    body.innerHTML = html;
    empty.hidden = true;

    var leader = table[0];
    $('#sptKpiLeader').textContent = leader ? leader.team : '–';
    $('#sptKpiLeader').title = leader ? leader.team : '';
    summary.innerHTML = table.length + ' teams' +
      (leader ? '<span class="dot"> · </span><b>' + esc(leader.team) + '</b> leads with ' + Number(leader.points) + ' points' : '') +
      (cut ? '<span class="dot"> · </span>Top ' + cut + ' qualify' : '');

    $('#sptNote').innerHTML = 'Source: the public BLAST.tv leaderboard. Generated ' + monthName(D.generated) +
      '. 2026 is the latest season BLAST has published a table for. There is no 2027 leaderboard yet (checked 11 Dec 2026). ' +
      'The qualifying cut is the line BLAST shows on its own page. <a href="/tournaments">Browse every RLCS event →</a>';
    syncUrl();
  }

  function init() {
    readUrl();
    tabs();
    render();
  }

  init();
})();
