/* Season points page: official RLCS leaderboard. Reads window.RLCS_LEADERBOARD
   and builds the stage and region tabs from the data, so a new season or a
   different stage layout needs no code change. */
(function () {
  'use strict';

  var $ = function (sel) { return document.querySelector(sel); };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var D = normalize(window.RLCS_LEADERBOARD || null);
  var state = { stage: '', region: '' };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function safeUrl(value) {
    var s = String(value || '').trim();
    return /^https?:\/\//i.test(s) ? s : '';
  }

  function pretty(id) {
    var s = String(id == null ? '' : id).replace(/[-_]+/g, ' ').trim();
    if (!s) return '';
    return s.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return null;

    var tables = raw.tables && typeof raw.tables === 'object' && !Array.isArray(raw.tables) ? raw.tables : {};

    var stages = [];
    if (Array.isArray(raw.stages)) {
      raw.stages.forEach(function (s) {
        if (!s) return;
        if (typeof s === 'string') stages.push({ id: s, label: pretty(s) });
        else if (s.id != null) stages.push({ id: String(s.id), label: String(s.label || pretty(s.id)) });
      });
    }
    if (!stages.length) {
      Object.keys(tables).forEach(function (id) { stages.push({ id: id, label: pretty(id) }); });
    }
    if (!stages.length && Array.isArray(raw.rows)) {
      tables = { overall: raw.rows };
      stages = [{ id: 'overall', label: 'Overall' }];
    }

    var regions = [];
    if (Array.isArray(raw.regions)) {
      raw.regions.forEach(function (r) {
        if (!r) return;
        if (typeof r === 'string') regions.push({ id: r, label: r.toUpperCase() });
        else if (r.id != null) regions.push({ id: String(r.id), label: String(r.label || r.id) });
      });
    }
    if (!regions.length) {
      var src = null;
      for (var i = 0; i < stages.length && !src; i++) {
        var t = tables[stages[i].id];
        if (t && !Array.isArray(t) && typeof t === 'object') src = t;
      }
      if (src) Object.keys(src).forEach(function (id) { regions.push({ id: id, label: id.toUpperCase() }); });
    }
    if (!regions.length) regions = [{ id: 'all', label: 'Overall' }];

    return {
      year: raw.year != null && raw.year !== '' ? String(raw.year) : '',
      seasonName: String(raw.seasonName || '').trim(),
      generated: raw.generated || raw.updated || '',
      source: safeUrl(raw.source),
      sourceLabel: String(raw.sourceLabel || '').trim(),
      stages: stages,
      regions: regions,
      tables: tables,
      cuts: raw.cuts && typeof raw.cuts === 'object' ? raw.cuts : null
    };
  }

  /* A stage table is normally { regionId: rows }. An array means one table
     for every region (overall). */
  function tableFor(stageId, regionId) {
    if (!D) return null;
    var st = D.tables[stageId];
    if (!st) return null;
    if (Array.isArray(st)) return st;
    if (typeof st === 'object' && Array.isArray(st[regionId])) return st[regionId];
    return null;
  }

  function rowRank(row, index) {
    var r = Number(row && row.rank);
    return isFinite(r) && r >= 1 ? Math.floor(r) : index + 1;
  }

  /* BLAST draws its qualifying-cut line below every team that is level on
     points at the bubble. Counting the rows above the line therefore
     overstates the slots: in the 2026 Worlds OCE table two teams were tied
     at #1 on 78 points, both sat above the line, and the old page read that
     as "Top 2 qualify" for a single OCE slot. The number of slots is the rank
     of the last team above the line. When several teams share that rank, they
     are tied for the final slot (a bubble tie), so only the teams with a
     better rank are shown as qualified. */
  function cutFor(stageId, regionId, table) {
    if (!D || !D.cuts || !table || !table.length) return null;
    var v = D.cuts[stageId];
    if (!v || typeof v !== 'object') return null;
    var r = v[regionId];
    var raw = null;
    var declared = null;
    if (typeof r === 'number') {
      raw = r;
    } else if (r && typeof r === 'object') {
      if (r.cut != null) raw = Number(r.cut);
      else if (r.line != null) raw = Number(r.line);
      else if (r.rows != null) raw = Number(r.rows);
      var s = r.slots != null ? r.slots : (r.qualify != null ? r.qualify : r.count);
      if (s != null && isFinite(Number(s))) declared = Math.floor(Number(s));
    }
    if (raw == null || !isFinite(raw)) return null;
    var line = Math.floor(raw);
    /* A cut needs at least one team above it and one team below it. */
    if (line < 1 || line >= table.length) return null;

    var lastRank = rowRank(table[line - 1], line - 1);
    var sorted = true;
    for (var i = 0; i < line; i++) {
      if (rowRank(table[i], i) > lastRank) { sorted = false; break; }
    }

    var slots = line;
    var bubbleStart = line;
    var tied = 0;
    if (sorted && lastRank >= 1 && lastRank <= line) {
      var sameRank = 0;
      var better = 0;
      for (var j = 0; j < line; j++) {
        var rk = rowRank(table[j], j);
        if (rk === lastRank) sameRank++;
        else if (rk < lastRank) better++;
      }
      if (better === lastRank - 1) {
        slots = lastRank;
        if (sameRank > 1) {
          bubbleStart = better;
          tied = sameRank;
        }
      }
    }

    /* A dataset may state the slot count itself: number, or {cut, slots}. */
    if (declared != null && declared >= 1 && declared <= line) {
      slots = declared;
      if (declared < line) {
        bubbleStart = Math.min(bubbleStart, declared);
        tied = Math.max(tied, line - bubbleStart);
      } else if (tied > 1) {
        bubbleStart = line;
        tied = 0;
      }
    }

    return { line: line, slots: slots, bubbleStart: bubbleStart, tied: tied };
  }

  /* Total slots for a stage, only when every region table has a valid cut.
     The total is the sum of the regional slot counts, so the two always agree. */
  function stageSlots(stageId) {
    if (!D) return null;
    var st = D.tables[stageId];
    if (!st || Array.isArray(st) || typeof st !== 'object') return null;
    var usable = D.regions.filter(function (r) { return Array.isArray(st[r.id]) && st[r.id].length; });
    if (usable.length < 2) return null;
    var total = 0;
    for (var i = 0; i < usable.length; i++) {
      var c = cutFor(stageId, usable[i].id, st[usable[i].id]);
      if (!c) return null;
      total += c.slots;
    }
    return { total: total, regions: usable.length };
  }

  function sourceName() {
    if (!D) return 'the public leaderboard';
    if (D.sourceLabel) {
      var k = D.sourceLabel.indexOf(':');
      return (k > 0 ? D.sourceLabel.slice(0, k) : D.sourceLabel).trim();
    }
    var m = /^https?:\/\/([^/?#]+)/i.exec(D.source || '');
    return m ? m[1].replace(/^www\./i, '') : 'the public leaderboard';
  }

  function sourceCredit() {
    var name = sourceName();
    if (!D || !D.source) return esc(name);
    return '<a href="' + esc(D.source) + '" target="_blank" rel="noopener">' + esc(name) + '</a>';
  }

  function valid(list, id) {
    return (list || []).some(function (x) { return x.id === id; });
  }

  function labelFor(list, id) {
    var item = (list || []).filter(function (x) { return x.id === id; })[0];
    return item ? item.label : id;
  }

  function monthName(iso) {
    var s = String(iso || '').slice(0, 10);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return '';
    return Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + ' ' + m[1];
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
    return known ? '/team?name=' + encodeURIComponent(name) : '';
  }

  function setText(sel, text) {
    var el = $(sel);
    if (el) el.textContent = text;
  }

  function initState() {
    state.stage = '';
    state.region = '';
    if (!D) return;
    var q;
    try { q = new URLSearchParams(location.search); } catch (err) { q = new URLSearchParams(''); }
    var stage = q.get('stage');
    var region = q.get('region');
    if (valid(D.stages, stage)) state.stage = stage;
    else if (D.stages.length) state.stage = D.stages[0].id;
    if (valid(D.regions, region)) state.region = region;
    else if (valid(D.regions, 'eu')) state.region = 'eu';
    else if (D.regions.length) state.region = D.regions[0].id;
  }

  function syncUrl() {
    if (!D) return;
    try {
      var q = new URLSearchParams(location.search);
      if (state.stage) q.set('stage', state.stage);
      if (state.region) q.set('region', state.region);
      history.replaceState(null, '', location.pathname + '?' + q.toString());
    } catch (err) { /* history can be blocked */ }
  }

  function tabs() {
    var stages = $('#sptStages');
    var regions = $('#sptRegions');
    var stageRow = $('#sptStageRow');
    var regionRow = $('#sptRegionRow');
    if (!D) {
      if (stageRow) stageRow.hidden = true;
      if (regionRow) regionRow.hidden = true;
      return;
    }
    if (stages) {
      stages.innerHTML = D.stages.map(function (s) {
        return '<button type="button" data-stage="' + esc(s.id) + '" aria-pressed="false">' + esc(s.label) + '</button>';
      }).join('');
      stages.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-stage]');
        if (!btn) return;
        state.stage = btn.getAttribute('data-stage');
        render();
      });
    }
    if (regions) {
      regions.innerHTML = D.regions.map(function (r) {
        return '<button type="button" data-region="' + esc(r.id) + '" aria-pressed="false">' + esc(r.label) + '</button>';
      }).join('');
      regions.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-region]');
        if (!btn) return;
        state.region = btn.getAttribute('data-region');
        render();
      });
    }
    if (stageRow) stageRow.hidden = D.stages.length <= 1;
    if (regionRow) regionRow.hidden = D.regions.length <= 1;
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

  function rowHtml(t, qualified, bubble, tie, index) {
    t = t || {};
    var rank = Number(t.rank) || index + 1;
    var rkClass = rank === 1 ? ' r1' : rank === 2 ? ' r2' : rank === 3 ? ' r3' : '';
    var name = t.team || t.name || t.org || 'Unknown team';
    var players = Array.isArray(t.players)
      ? t.players
      : (typeof t.players === 'string' && t.players.trim() ? t.players.split(/\s*,\s*/) : []);
    players = players.filter(Boolean);
    var inline = players.length ? players.join(' · ') : 'Players unknown';
    var href = teamHref(name);
    var nameHtml = href
      ? '<a href="' + esc(href) + '">' + esc(name) + '</a>'
      : '<span class="spt-teamname">' + esc(name) + '</span>';
    if (tie) {
      nameHtml += '<span class="spt-tie" title="Level on points at the qualifying cut">Tie</span>';
    }
    var ptsRaw = t.points != null ? t.points : t.pts;
    var pts = ptsRaw == null || ptsRaw === '' ? NaN : Number(ptsRaw);
    var cls = (qualified ? 'q ' : '') + (bubble ? 'bbl' : '');
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '>' +
      '<td class="spt-rank"><span class="spt-rk' + rkClass + '">' + rank + '</span></td>' +
      '<td><span class="spt-team"><span class="spt-crest">' + crest(name, 24) + '</span>' +
        nameHtml + '</span>' +
        '<small class="spt-inlineplayers">' + esc(inline) + '</small></td>' +
      '<td class="spt-players"><span class="spt-pchips">' +
        (players.length
          ? players.map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('')
          : '<span>Unknown</span>') +
      '</span></td>' +
      '<td class="spt-pts"><b>' + (isFinite(pts) ? pts : '–') + '</b><small>pts</small></td>' +
    '</tr>';
  }

  function cutHtml(cut) {
    var n = cut.slots;
    var small = 'Top ' + n + ' qualify' +
      (cut.tied > 1 ? ' · ' + cut.tied + '-way tie at #' + n : '');
    return '<tr class="spt-cut"><td colspan="4"><div class="spt-cutline">' +
      '<i></i><span>Qualifying cut</span><small>' + esc(small) + '</small><i></i>' +
    '</div></td></tr>';
  }

  function sourceHref() {
    if (!D || !D.source) return '';
    var base = D.source.replace(/\/+$/, '');
    var st = D.tables[state.stage];
    var single = Array.isArray(st) || state.region === 'all';
    if (!single && /\/leaderboard(\/[^/?#]+)?$/i.test(base)) {
      return base + '/' + encodeURIComponent(state.stage) + '/' + encodeURIComponent(state.region);
    }
    return base;
  }

  function render() {
    var source = $('#sptSource');
    if (!D || !D.stages.length) {
      var emptyEl = $('#sptEmpty');
      if (emptyEl) {
        emptyEl.hidden = false;
        emptyEl.textContent = D
          ? 'No leaderboard table is published yet. Check back when the season starts.'
          : 'The leaderboard data did not load. Browse the tournaments for every RLCS result.';
      }
      var noteEl = $('#sptNote');
      if (noteEl) noteEl.innerHTML = 'Source: the public RLCS leaderboard. <a href="/tournaments">Browse every RLCS event →</a>';
      if (source) source.hidden = true;
      setText('#sptKpiStage', '–');
      setText('#sptKpiRegion', '–');
      setText('#sptKpiLeader', '–');
      var emptyBody = $('#sptBody');
      if (emptyBody) emptyBody.innerHTML = '';
      var emptySummary = $('#sptSummary');
      if (emptySummary) emptySummary.textContent = '';
      return;
    }

    var year = D.year;
    var src = sourceName();
    var stageLabel = labelFor(D.stages, state.stage);
    var regionLabel = labelFor(D.regions, state.region);
    var placeLabel = stageLabel === regionLabel ? stageLabel : stageLabel + ' ' + regionLabel;
    var table = tableFor(state.stage, state.region);
    var cut = cutFor(state.stage, state.region, table);
    var slots = cut ? stageSlots(state.stage) : null;
    var body = $('#sptBody');
    var empty = $('#sptEmpty');
    var summary = $('#sptSummary');
    var caption = $('#sptCaption');

    activeTabs();

    if (source) {
      var href = sourceHref();
      source.hidden = !href;
      if (href) source.href = href;
      source.textContent = 'Open source ↗';
      source.title = D.sourceLabel || D.source || '';
    }
    if (caption) caption.textContent = (D.seasonName || ('RLCS' + (year ? ' ' + year : ''))) + ' ' + placeLabel + ' leaderboard';
    document.title = placeLabel + ' — Season points — Road To Pro';
    var meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute('content', 'Official RLCS' + (year ? ' ' + year : '') + ' standings: ' +
        placeLabel + (cut ? ', with the qualifying cut' : '') + '. Source: ' + src + '.');
    }

    setText('#sptKicker', 'RLCS' + (year ? ' ' + year : '') + ' · Official points');
    setText('#sptLede', 'The official ' + (D.seasonName || ('RLCS' + (year ? ' ' + year : '') + ' season leaderboard')) +
      ' from ' + src + '. Pick a stage and a region.' +
      (cut ? ' The line marks the qualifying cut.' : '') +
      ' Points come from ' + src + ' and are never estimated.');
    setText('#sptKpiStage', stageLabel);
    setText('#sptKpiRegion', regionLabel);

    if (!table || !table.length) {
      body.innerHTML = '';
      empty.hidden = false;
      empty.textContent = 'No table is published for this stage and region yet. Try another one.';
      summary.textContent = placeLabel + ' — no table published yet.';
      setText('#sptKpiLeader', '–');
    } else {
      var html = table.map(function (t, index) {
        var out = '';
        if (cut && index === cut.line) out += cutHtml(cut);
        var bubble = Boolean(cut && cut.tied > 0 && index >= cut.bubbleStart && index < cut.line);
        var tie = Boolean(bubble && cut.tied > 1);
        var qualified = Boolean(cut && index < cut.slots && !bubble);
        return out + rowHtml(t, qualified, bubble, tie, index);
      }).join('');
      body.innerHTML = html;
      empty.hidden = true;

      var leader = table[0] || {};
      var leaderName = leader.team || leader.name || '';
      var kpiLeader = $('#sptKpiLeader');
      if (kpiLeader) {
        kpiLeader.textContent = leaderName || '–';
        kpiLeader.title = leaderName || '';
      }
      var ptsRaw = leader.points != null ? leader.points : leader.pts;
      var leaderPts = Number(ptsRaw);
      summary.innerHTML = esc(placeLabel) + ' · ' + table.length + ' teams' +
        (leaderName ? '<span class="dot"> · </span><b>' + esc(leaderName) + '</b> leads' +
          (isFinite(ptsRaw) && ptsRaw !== '' && ptsRaw != null ? ' with ' + esc(leaderPts) + ' points' : '') : '') +
        (cut ? '<span class="dot"> · </span>Top ' + cut.slots + ' qualify' +
          (cut.tied > 1 ? ' (' + cut.tied + '-way tie at #' + cut.slots + ')' : '') : '') +
        (cut && slots ? '<span class="dot"> · </span>' + slots.total + ' slots across ' + slots.regions + ' regions' : '');
    }

    var published = monthName(D.generated);
    var note = $('#sptNote');
    if (note) {
      note.innerHTML = 'Source: ' + sourceCredit() + '.' +
        (published ? ' Latest data published ' + esc(published) + '.' : '') +
        (cut ? ' The qualifying cut is the line drawn on the source leaderboard. Teams tied at the last rank above it share the final slot, so they are marked as a tie and do not add a slot.' : '') +
        ' Every row is a team the source lists on this leaderboard. Points are never estimated. ' +
        '<a href="/tournaments">Browse every RLCS event →</a>';
    }
    syncUrl();
  }

  function init() {
    initState();
    tabs();
    render();
  }

  init();
})();
