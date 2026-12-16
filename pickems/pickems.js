/* Road To Pro — Pick'ems page.
   Local-only champion picks for RLCS events. The only network request is the
   static tournament data file. Picks live in localStorage (rtp-pickems-v1) and
   results stay hidden until the user reveals them (rtp-pickems-reveal-v1). */
(function () {
  'use strict';

  var DATA_URL = '/assets/tournaments.json';
  var PICKS_KEY = 'rtp-pickems-v1';
  var REVEAL_KEY = 'rtp-pickems-reveal-v1';
  var PAGE = 48;
  var POINTS = 3;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var state = {
    events: [],
    picks: {},
    reveal: false,
    filters: { q: '', season: 'all', region: 'all', type: 'all', status: 'all' },
    shown: PAGE,
    loading: true,
    error: '',
    generated: '',
    clearArmed: false
  };
  var clearTimer = null;

  function $(id) { return document.getElementById(id); }
  function setText(id, value) { var el = $(id); if (el) el.textContent = value; }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function slug(v) { return String(v == null ? '' : v).replace(/[^a-zA-Z0-9_-]/g, '-'); }
  function cap(v) { v = String(v || ''); return v ? v.charAt(0).toUpperCase() + v.slice(1) : v; }
  function setMsg(text) { setText('pkMsg', text); }

  /* ---------- local storage ---------- */
  function safeKey(k) { return k !== '__proto__' && k !== 'constructor' && k !== 'prototype'; }

  function readPicks() {
    var out = {};
    try {
      var raw = JSON.parse(localStorage.getItem(PICKS_KEY) || '{}');
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        Object.keys(raw).forEach(function (k) {
          if (!safeKey(k)) return;
          var v = raw[k];
          if (typeof v !== 'string') return;
          v = v.trim();
          if (v && v.length <= 120 && k.length <= 160) out[k] = v;
        });
      }
    } catch (e) { /* storage blocked or bad JSON */ }
    return out;
  }

  function writePicks() {
    try { localStorage.setItem(PICKS_KEY, JSON.stringify(state.picks)); } catch (e) { /* storage blocked */ }
  }

  function readReveal() {
    try { return localStorage.getItem(REVEAL_KEY) === '1'; } catch (e) { return false; }
  }

  function saveReveal() {
    try { localStorage.setItem(REVEAL_KEY, state.reveal ? '1' : '0'); } catch (e) { /* storage blocked */ }
  }

  /* ---------- dates ---------- */
  function parseDate(value) {
    var p = String(value || '').slice(0, 10).split('-');
    if (p.length !== 3) return null;
    var y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
    if (!y || !m || m < 1 || m > 12 || !d) return null;
    return { y: y, m: m, d: d };
  }

  function fmtDate(value) {
    var p = parseDate(value);
    return p ? p.d + ' ' + MONTHS[p.m - 1] + ' ' + p.y : '';
  }

  function fmtRange(start, end) {
    var a = parseDate(start), b = parseDate(end) || a;
    if (!a) return '';
    if (a.y === b.y && a.m === b.m && a.d === b.d) return fmtDate(start) || fmtDate(end);
    if (a.y === b.y && a.m === b.m) return a.d + '\u2013' + b.d + ' ' + MONTHS[a.m - 1] + ' ' + a.y;
    return fmtDate(start) + ' \u2013 ' + fmtDate(end);
  }

  /* ---------- events ---------- */
  function teamsOf(ev) {
    var names = [], seen = {};
    (ev.teamList || []).forEach(function (t) {
      var n = t && t.name ? String(t.name).trim() : '';
      if (n && !seen[n]) { seen[n] = 1; names.push(n); }
    });
    if (!names.length) {
      (ev.matches || []).forEach(function (m) {
        if (!m) return;
        [m.a, m.b].forEach(function (raw) {
          var n = String(raw == null ? '' : raw).trim();
          if (n && !seen[n]) { seen[n] = 1; names.push(n); }
        });
      });
    }
    names.sort(function (x, y) { return x.localeCompare(y); });
    return names;
  }

  function cleanEvent(raw) {
    if (!raw || raw.id == null) return null;
    var ev = {
      id: String(raw.id),
      name: String(raw.name || 'Untitled event').replace(/\s+/g, ' ').trim(),
      season: String(raw.season == null ? 'Unknown' : raw.season).trim() || 'Unknown',
      start: String(raw.start || '').slice(0, 10),
      end: String(raw.end || raw.start || '').slice(0, 10),
      region: String(raw.region || 'Global').trim(),
      type: String(raw.type || 'other').trim(),
      typeLabel: String(raw.typeLabel || cap(raw.type || 'event')).trim(),
      status: String(raw.status || '').trim().toLowerCase(),
      champion: raw.champion ? String(raw.champion).trim() : '',
      runnerUp: raw.runnerUp ? String(raw.runnerUp).trim() : '',
      teamList: Array.isArray(raw.teamList) ? raw.teamList : [],
      matches: Array.isArray(raw.matches) ? raw.matches : []
    };
    ev._teams = teamsOf(ev);
    ev._search = [ev.name, ev.season, ev.region, ev.typeLabel, ev.type].concat(ev._teams).join(' ').toLowerCase();
    return ev;
  }

  function isCompleted(ev) { return ev.status === 'completed' || (!!ev.champion && ev.status !== 'upcoming'); }

  function seasonNum(ev) { var n = parseInt(ev.season, 10); return isNaN(n) ? 0 : n; }

  function compareEvents(a, b) {
    var d = seasonNum(b) - seasonNum(a);
    if (d) return d;
    if (a.season !== b.season) return a.season < b.season ? 1 : -1;
    if (a.start !== b.start) return a.start < b.start ? 1 : -1;
    return a.name.localeCompare(b.name);
  }

  function findEvent(id) {
    for (var i = 0; i < state.events.length; i++) if (state.events[i].id === id) return state.events[i];
    return null;
  }

  /* ---------- filters ---------- */
  function filteredEvents() {
    var f = state.filters, q = f.q.trim().toLowerCase();
    return state.events.filter(function (ev) {
      if (f.season !== 'all' && ev.season !== f.season) return false;
      if (f.region !== 'all' && ev.region !== f.region) return false;
      if (f.type !== 'all' && ev.type !== f.type) return false;
      var done = isCompleted(ev);
      if (f.status === 'completed' && !done) return false;
      if (f.status === 'upcoming' && done) return false;
      if (q) {
        var hay = ev._search;
        /* champion names stay out of search until results are revealed */
        if (state.reveal && ev.champion) hay += ' ' + ev.champion.toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).sort(compareEvents);
  }

  function fillSelect(id, firstLabel, items) {
    var sel = $(id);
    if (!sel) return;
    var html = '<option value="all">' + esc(firstLabel) + '</option>';
    items.forEach(function (it) { html += '<option value="' + esc(it.value) + '">' + esc(it.label) + '</option>'; });
    sel.innerHTML = html;
  }

  function buildFilterOptions() {
    var seasons = [], regions = [], typeMap = {};
    state.events.forEach(function (ev) {
      if (seasons.indexOf(ev.season) === -1) seasons.push(ev.season);
      if (regions.indexOf(ev.region) === -1) regions.push(ev.region);
      if (!typeMap[ev.type] || ev.typeLabel.length > typeMap[ev.type].length) typeMap[ev.type] = ev.typeLabel || cap(ev.type);
    });
    seasons.sort(function (a, b) {
      return (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0) || (a < b ? 1 : a > b ? -1 : 0);
    });
    regions.sort(function (a, b) { return a.localeCompare(b); });
    var types = Object.keys(typeMap).sort(function (a, b) { return typeMap[a].localeCompare(typeMap[b]); });
    fillSelect('pkSeason', 'All seasons', seasons.map(function (s) { return { value: s, label: s }; }));
    fillSelect('pkRegion', 'All regions', regions.map(function (r) { return { value: r, label: r }; }));
    fillSelect('pkType', 'All types', types.map(function (t) { return { value: t, label: typeMap[t] }; }));
  }

  function setSelect(id, value) {
    var sel = $(id);
    if (!sel) return;
    sel.value = value;
    if (sel.value !== value) sel.value = 'all';
  }

  function syncControls() {
    var f = state.filters;
    if ($('pkSearch').value !== f.q) $('pkSearch').value = f.q;
    setSelect('pkSeason', f.season);
    setSelect('pkRegion', f.region);
    setSelect('pkType', f.type);
    setSelect('pkFStatus', f.status);
    state.shown = PAGE;
  }

  function applyFiltersFromURL() {
    var p;
    try { p = new URLSearchParams(location.search); } catch (e) { p = null; }
    var f = { q: '', season: 'all', region: 'all', type: 'all', status: 'all' };
    if (p) {
      f.q = String(p.get('q') || '').slice(0, 80);
      f.season = p.get('season') || 'all';
      f.region = p.get('region') || 'all';
      f.type = p.get('type') || 'all';
      f.status = p.get('status') || 'all';
    }
    var seen = { seasons: {}, regions: {}, types: {} };
    state.events.forEach(function (ev) { seen.seasons[ev.season] = 1; seen.regions[ev.region] = 1; seen.types[ev.type] = 1; });
    if (f.season !== 'all' && !seen.seasons[f.season]) f.season = 'all';
    if (f.region !== 'all' && !seen.regions[f.region]) f.region = 'all';
    if (f.type !== 'all' && !seen.types[f.type]) f.type = 'all';
    if (['all', 'completed', 'upcoming'].indexOf(f.status) === -1) f.status = 'all';
    state.filters = f;
    syncControls();
  }

  function syncURL() {
    try {
      var f = state.filters;
      var p = new URLSearchParams();
      if (f.q.trim()) p.set('q', f.q.trim());
      if (f.season !== 'all') p.set('season', f.season);
      if (f.region !== 'all') p.set('region', f.region);
      if (f.type !== 'all') p.set('type', f.type);
      if (f.status !== 'all') p.set('status', f.status);
      var qs = p.toString();
      var url = location.pathname + (qs ? '?' + qs : '') + location.hash;
      if (history.replaceState) history.replaceState(null, '', url);
    } catch (e) { /* file: or old browser */ }
  }

  function resetFilters() {
    state.filters = { q: '', season: 'all', region: 'all', type: 'all', status: 'all' };
    state.shown = PAGE;
    syncControls();
    syncURL();
    setMsg('');
    if (state.loading || state.error) return;
    renderList();
    updateCount();
  }

  /* ---------- scoring ---------- */
  function scoreAll() {
    var correct = 0, settled = 0, picked = 0;
    state.events.forEach(function (ev) {
      var pick = state.picks[ev.id];
      if (pick) picked++;
      if (!isCompleted(ev) || !ev.champion || !pick) return;
      settled++;
      if (pick === ev.champion) correct++;
    });
    return { correct: correct, settled: settled, picked: picked, points: correct * POINTS };
  }

  /* ---------- card markup ---------- */
  function statusLabel(ev, done) {
    if (done) return 'Completed';
    if (ev.status === 'upcoming') return 'Upcoming';
    return cap(ev.status || 'Scheduled');
  }

  function feedbackHTML(ev) {
    var pick = state.picks[ev.id] || '';
    var done = isCompleted(ev);
    if (!done) {
      var start = fmtDate(ev.start);
      var msg = start ? 'Starts ' + start + '. ' : '';
      msg += pick ? 'Pick saved: ' + pick + '.' : 'No pick yet.';
      return '<span class="pk-fb-neutral">' + esc(msg) + '</span>';
    }
    if (!state.reveal) {
      return '<span class="pk-fb-neutral">' +
        (pick ? 'Pick saved (' + esc(pick) + ') \u00b7 result hidden' : 'No pick yet \u00b7 result hidden') +
        '</span>';
    }
    if (!ev.champion) {
      return '<span class="pk-fb-neutral">' +
        (pick ? 'Pick saved (' + esc(pick) + ') \u00b7 ' : '') +
        'No result recorded, so this event is not scored.</span>';
    }
    if (pick && pick === ev.champion) return '<span class="pk-fb-ok">Correct pick \u00b7 +' + POINTS + ' points</span>';
    if (pick) return '<span class="pk-fb-miss">Missed \u00b7 0 points</span>';
    return '<span class="pk-fb-miss">No pick made \u00b7 0 points</span>';
  }

  function championHTML(ev) {
    if (!isCompleted(ev) || !state.reveal) return '';
    if (!ev.champion) return '<p class="pk-champion pk-nomatch">No champion recorded in the source.</p>';
    return '<p class="pk-champion"><span>Champion</span><b>' + esc(ev.champion) + '</b></p>';
  }

  function cardHTML(ev) {
    var done = isCompleted(ev);
    var revealed = done && state.reveal;
    var pick = state.picks[ev.id] || '';
    var aid = 'pk-t-' + slug(ev.id);
    var selId = 'pk-s-' + slug(ev.id);
    var range = fmtRange(ev.start, ev.end);
    var meta = esc(ev.region) + (range ? ' \u00b7 ' + esc(range) : '');
    var pickRow = '';
    if (!ev._teams.length) {
      pickRow = '<p class="pk-note">' + (done
        ? 'No team list in the source for this event, so there is nothing to pick.'
        : 'Teams not published yet. Check back when the bracket is out.') + '</p>';
    } else {
      var teams = ev._teams.slice();
      if (pick && teams.indexOf(pick) === -1) teams.push(pick);
      var opts = '<option value="">Choose a team\u2026</option>';
      teams.forEach(function (name) {
        opts += '<option value="' + esc(name) + '"' + (name === pick ? ' selected' : '') + '>' +
          esc(name) + (ev._teams.indexOf(name) === -1 ? ' (saved pick)' : '') + '</option>';
      });
      pickRow = '<div class="pk-pickrow">' +
        '<label class="pk-picklabel" for="' + selId + '">Your champion pick</label>' +
        '<select class="select pk-select" id="' + selId + '" data-pick="' + esc(ev.id) + '"' +
        (revealed ? ' disabled aria-disabled="true"' : '') + '>' + opts + '</select>' +
        '<p class="pk-feedback" data-feedback>' + feedbackHTML(ev) + '</p>' +
        '</div>';
    }
    return '<article class="pk-card ' + (done ? 'is-done' : 'is-upcoming') + '" data-id="' + esc(ev.id) + '" aria-labelledby="' + aid + '">' +
      '<div class="pk-cardtop">' +
      '<span class="pk-badge">' + esc(ev.typeLabel || 'Event') + '</span>' +
      '<span class="pk-meta">' + meta + '</span>' +
      '<span class="pk-state ' + (done ? 'pk-state-done' : 'pk-state-up') + '">' + esc(statusLabel(ev, done)) + '</span>' +
      '</div>' +
      '<h3 class="pk-name" id="' + aid + '"><a href="/tournament?id=' + encodeURIComponent(ev.id) + '">' + esc(ev.name) + '</a></h3>' +
      championHTML(ev) +
      pickRow +
      '</article>';
  }

  function buildListHTML(visible, all) {
    var counts = {};
    all.forEach(function (ev) { counts[ev.season] = (counts[ev.season] || 0) + 1; });
    var html = '', cur = null;
    visible.forEach(function (ev) {
      if (ev.season !== cur) {
        if (cur !== null) html += '</div></section>';
        cur = ev.season;
        var n = counts[cur] || 0;
        var sid = 'pk-season-' + slug(cur);
        html += '<section class="pk-season" aria-labelledby="' + sid + '">' +
          '<div class="pk-seasonhead"><h2 id="' + sid + '">Season ' + esc(cur) + '</h2>' +
          '<span class="pk-seasoncount">' + n + ' event' + (n === 1 ? '' : 's') + '</span></div>' +
          '<div class="pk-grid">';
      }
      html += cardHTML(ev);
    });
    if (cur !== null) html += '</div></section>';
    return html;
  }

  /* ---------- rendering ---------- */
  function renderList() {
    if (state.loading || state.error) return;
    var list = filteredEvents();
    var visible = list.slice(0, state.shown);
    var empty = list.length === 0;
    $('pkEmpty').hidden = !empty;
    $('pkList').hidden = empty;
    $('pkList').innerHTML = visible.length ? buildListHTML(visible, list) : '';
    var rest = list.length - visible.length;
    $('pkMoreWrap').hidden = rest <= 0;
    if (rest > 0) $('pkMore').textContent = 'Show more events (' + rest + ' left)';
  }

  function updateCount() {
    if (state.loading) { setText('pkCount', 'Loading events\u2026'); return; }
    if (state.error) { setText('pkCount', 'Events did not load.'); return; }
    var list = filteredEvents();
    var visibleCount = Math.min(state.shown, list.length);
    var picked = 0;
    list.forEach(function (ev) { if (state.picks[ev.id]) picked++; });
    var text = list.length
      ? (visibleCount < list.length ? 'Showing ' + visibleCount + ' of ' + list.length + ' events' : list.length + ' event' + (list.length === 1 ? '' : 's')) +
        ' \u00b7 ' + picked + ' picked'
      : 'No events match those filters';
    setText('pkCount', text);
  }

  function updateSummary() {
    var off = state.loading || !!state.error;
    var s = scoreAll();
    var show = state.reveal && !off;
    setText('pkKpiScore', show ? String(s.points) : '\u2013');
    setText('pkKpiCorrect', show && s.settled ? s.correct + '/' + s.settled : '\u2013');
    setText('pkKpiPicks', off ? '\u2013' : String(s.picked));

    var line;
    if (state.loading) line = 'Loading events\u2026';
    else if (state.error) line = "Pick'ems could not load the tournament data.";
    else if (!state.reveal) {
      line = s.picked
        ? s.picked + ' pick' + (s.picked === 1 ? '' : 's') + ' saved on this device. Reveal results to see your score.'
        : 'No picks yet. Pick the champion of any event below, then reveal results to score your picks.';
    } else {
      line = 'Score: ' + s.points + ' point' + (s.points === 1 ? '' : 's') +
        ' \u00b7 ' + s.correct + ' correct of ' + s.settled + ' scored pick' + (s.settled === 1 ? '' : 's') +
        ' \u00b7 ' + s.picked + ' pick' + (s.picked === 1 ? '' : 's') + ' saved.';
    }
    setText('pkScoreline', line);
  }

  function updateButtons() {
    var off = state.loading || !!state.error;
    var n = scoreAll().picked;
    var reveal = $('pkReveal');
    reveal.disabled = off;
    reveal.textContent = state.reveal ? 'Hide results' : 'Reveal results';
    reveal.setAttribute('aria-pressed', state.reveal ? 'true' : 'false');
    $('pkCopy').disabled = off || n === 0;
    $('pkClear').disabled = off || n === 0;
    if (!state.clearArmed) $('pkClear').textContent = 'Clear picks';
    var note = $('pkRevealNote');
    if (note) {
      note.textContent = state.reveal
        ? 'Results are shown. Completed events are locked while results are visible. Hide results to change a past pick.'
        : 'Results are hidden by default. Champions and scores stay hidden until you reveal them.';
    }
  }

  function renderAll() {
    var loading = state.loading, err = !!state.error;
    $('pkStatus').hidden = !loading;
    $('pkError').hidden = !err;
    if (err) setText('pkErrorMsg', state.error);
    updateSummary();
    updateButtons();
    if (loading) {
      setText('pkCount', 'Loading events\u2026');
      $('pkList').hidden = true;
      $('pkMoreWrap').hidden = true;
      $('pkEmpty').hidden = true;
      return;
    }
    if (err) {
      setText('pkCount', 'Events did not load.');
      $('pkList').hidden = true;
      $('pkMoreWrap').hidden = true;
      $('pkEmpty').hidden = true;
      return;
    }
    renderList();
    updateCount();
  }

  /* ---------- actions ---------- */
  function disarmClear() {
    state.clearArmed = false;
    if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
    var b = $('pkClear');
    if (b) b.textContent = 'Clear picks';
  }

  function toggleReveal() {
    if (state.loading || state.error) return;
    state.reveal = !state.reveal;
    saveReveal();
    disarmClear();
    renderList();
    updateSummary();
    updateButtons();
    updateCount();
    setMsg(state.reveal
      ? 'Results are shown. Completed events are locked while results are visible.'
      : 'Results are hidden again. Completed events can be picked while results are hidden.');
  }

  function onPickChange(select) {
    var id = select.getAttribute('data-pick');
    var ev = findEvent(id);
    if (!ev) return;
    var val = String(select.value || '').trim();
    if (val) state.picks[id] = val; else delete state.picks[id];
    writePicks();
    if (typeof select.closest === 'function') {
      var card = select.closest('.pk-card');
      if (card) {
        var fb = card.querySelector('[data-feedback]');
        if (fb) fb.innerHTML = feedbackHTML(ev);
      }
    }
    disarmClear();
    setMsg('');
    updateSummary();
    updateButtons();
    updateCount();
  }

  function onClear() {
    var n = scoreAll().picked;
    if (!n) { disarmClear(); updateButtons(); return; }
    var btn = $('pkClear');
    if (!state.clearArmed) {
      state.clearArmed = true;
      btn.textContent = 'Click again to clear ' + n + ' pick' + (n === 1 ? '' : 's');
      setMsg('Press the button again to remove every pick on this device.');
      if (clearTimer) clearTimeout(clearTimer);
      clearTimer = setTimeout(function () {
        state.clearArmed = false;
        clearTimer = null;
        var b = $('pkClear');
        if (b) b.textContent = 'Clear picks';
        setMsg('');
      }, 5000);
      return;
    }
    disarmClear();
    state.picks = {};
    writePicks();
    renderList();
    updateSummary();
    updateButtons();
    updateCount();
    setMsg('All picks cleared on this device.');
  }

  function buildSummary() {
    var s = scoreAll();
    var lines = ["Road To Pro Pick'ems"];
    if (state.reveal) {
      lines.push('Score: ' + s.points + ' point' + (s.points === 1 ? '' : 's') +
        ' (' + s.correct + ' correct of ' + s.settled + ' scored)');
    }
    var picked = state.events.filter(function (ev) { return !!state.picks[ev.id]; }).sort(compareEvents);
    lines.push('Picks: ' + picked.length);
    picked.forEach(function (ev) { lines.push('- ' + ev.season + ' \u00b7 ' + ev.name + ': ' + state.picks[ev.id]); });
    return lines.join('\n');
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      var ok = typeof document.execCommand === 'function' && document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  function copyPicks() {
    var picked = scoreAll().picked;
    if (!picked) { setMsg('No picks to copy yet. Choose a champion first.'); return; }
    var text = buildSummary();
    function done(ok) {
      setMsg(ok
        ? 'Copied ' + picked + ' pick' + (picked === 1 ? '' : 's') + ' to the clipboard.'
        : 'Could not copy automatically. Your picks stay saved on this device.');
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(legacyCopy(text)); });
        return;
      }
    } catch (e) { /* fall through to the old copy path */ }
    done(legacyCopy(text));
  }

  /* ---------- data ---------- */
  function loadData() {
    state.loading = true;
    state.error = '';
    renderAll();
    var settled = false, timer = null;

    function finishError(message) {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      state.loading = false;
      state.error = message || 'The request failed. Check your connection and try again.';
      renderAll();
    }

    function finishOk(payload) {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      state.events = payload.events;
      state.generated = payload.generated;
      /* drop picks for events that are no longer in the data */
      var known = {};
      state.events.forEach(function (ev) { known[ev.id] = 1; });
      var before = Object.keys(state.picks).length;
      Object.keys(state.picks).forEach(function (id) { if (!known[id]) delete state.picks[id]; });
      if (Object.keys(state.picks).length !== before) writePicks();
      state.loading = false;
      state.error = '';
      state.shown = PAGE;
      disarmClear();
      buildFilterOptions();
      applyFiltersFromURL();
      $('pkUpdated').textContent = state.generated ? 'Data updated ' + fmtDate(state.generated) : '';
      renderAll();
    }

    timer = setTimeout(function () {
      finishError('The request timed out. Check your connection and try again.');
    }, 15000);

    var request;
    try { request = fetch(DATA_URL, { cache: 'no-cache' }); }
    catch (e) { finishError(e && e.message); return; }

    Promise.resolve(request).then(function (res) {
      if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : 'error'));
      return res.json();
    }).then(function (data) {
      var raw = Array.isArray(data && data.events) ? data.events : [];
      var events = [];
      raw.forEach(function (item) { var ev = cleanEvent(item); if (ev) events.push(ev); });
      events.sort(compareEvents);
      finishOk({ events: events, generated: data && data.generated ? String(data.generated) : '' });
    }).catch(function (err) { finishError(err && err.message); });
  }

  /* ---------- wiring ---------- */
  function wire() {
    $('pkReveal').addEventListener('click', toggleReveal);
    $('pkCopy').addEventListener('click', copyPicks);
    $('pkClear').addEventListener('click', onClear);
    $('pkMore').addEventListener('click', function () {
      state.shown += PAGE;
      renderList();
      updateCount();
    });
    $('pkReset').addEventListener('click', resetFilters);
    $('pkEmptyReset').addEventListener('click', resetFilters);
    $('pkRetry').addEventListener('click', loadData);
    $('pkSearch').addEventListener('input', function () {
      state.filters.q = this.value;
      state.shown = PAGE;
      syncURL();
      if (!state.loading && !state.error) { renderList(); updateCount(); }
    });
    var map = { pkSeason: 'season', pkRegion: 'region', pkType: 'type', pkFStatus: 'status' };
    Object.keys(map).forEach(function (id) {
      $(id).addEventListener('change', function () {
        state.filters[map[id]] = this.value;
        state.shown = PAGE;
        syncURL();
        if (!state.loading && !state.error) { renderList(); updateCount(); }
      });
    });
    $('pkList').addEventListener('change', function (e) {
      var t = e.target;
      if (t && t.matches && t.matches('select[data-pick]')) onPickChange(t);
    });
    window.addEventListener('popstate', function () {
      if (state.loading || state.error) return;
      applyFiltersFromURL();
      renderList();
      updateCount();
    });
    window.addEventListener('storage', function (e) {
      if (e.key === PICKS_KEY) {
        state.picks = readPicks();
        if (!state.loading && !state.error) { renderList(); updateSummary(); updateButtons(); updateCount(); }
      } else if (e.key === REVEAL_KEY) {
        state.reveal = readReveal();
        if (!state.loading && !state.error) { renderList(); updateSummary(); updateButtons(); updateCount(); }
      }
    });
  }

  function init() {
    state.picks = readPicks();
    state.reveal = readReveal();
    wire();
    loadData();
  }

  window.RTPPickems = {
    buildSummary: buildSummary,
    getState: function () {
      return {
        events: state.events.length,
        picks: Object.keys(state.picks).length,
        reveal: state.reveal,
        filters: state.filters,
        loading: state.loading,
        error: state.error
      };
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
