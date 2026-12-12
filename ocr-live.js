/* Live OCR strip for the tournaments page. Reads the worker feed, finds the
   live event and match, and links the teams. It does not invent a reading. */
(function () {
  'use strict';

  var section = document.getElementById('tpxOcr');
  if (!section) return;

  var DEFAULT_FEED = 'http://localhost:8787/ocr-live.json';
  var POLL_MS = 1000;
  var STALE_MS = 5000;
  var OLD_MS = 15000;
  var loading = false;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function norm(value) {
    return String(value == null ? '' : value).toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function initials(name) {
    return String(name || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ')
      .split(/\s+/).filter(Boolean)
      .map(function (word) { return word.charAt(0); }).join('');
  }

  function canonical(name) {
    var map = window.TEAM_BY_NAME;
    var team = map && map.get ? map.get(name) : null;
    return team && team.name ? team.name : name;
  }

  function teamHref(name) {
    return '/team/?name=' + encodeURIComponent(canonical(name));
  }

  function teamLink(name) {
    return '<a class="tpx-ocr-team" href="' + esc(teamHref(name)) + '">' + esc(name || 'TBD') + '</a>';
  }

  /* Resolve a broadcast tag or title name to a team in this event:
     SR -> Shopify Rebellion, VIT -> Vitality, M8 -> Gentle Mates,
     FUR -> Furia, or "Team Vitality" -> Vitality. */
  function resolveTeam(raw, ev) {
    var text = norm(raw);
    if (!text || !ev || !ev.teamList) return null;
    var list = ev.teamList;
    var hit = list.find(function (t) { return norm(t.name) === text || norm(t.short) === text; });
    if (hit) return hit.name;
    hit = list.find(function (t) {
      var n = norm(t.name), s = norm(t.short);
      return n.indexOf(text) === 0 || text.indexOf(n) === 0 || s.indexOf(text) === 0 || text.indexOf(s) === 0;
    });
    if (hit) return hit.name;
    hit = list.find(function (t) { return initials(t.name).toLowerCase() === text; });
    if (hit) return hit.name;
    hit = list.find(function (t) {
      var words = String(t.name || '').split(/\s+/);
      var last = norm(words[words.length - 1]);
      return last === text || text.slice(-last.length) === last;
    });
    return hit ? hit.name : null;
  }

  function findMatch(ev, a, b) {
    if (!ev || !ev.matches) return null;
    var na = norm(a), nb = norm(b);
    for (var i = 0; i < ev.matches.length; i++) {
      var m = ev.matches[i];
      if (!m || !m.a || !m.b) continue;
      var ma = norm(m.a), mb = norm(m.b);
      if ((ma === na && mb === nb) || (ma === nb && mb === na)) return m;
    }
    return null;
  }

  function liveEvents() {
    var data = window.RL_TOURNAMENTS;
    if (!data || !data.events) return [];
    return data.events.filter(function (ev) { return ev && ev.status === 'live'; });
  }

  function findLive(rawA, rawB) {
    var events = liveEvents();
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var a = resolveTeam(rawA, ev);
      var b = resolveTeam(rawB, ev);
      if (!a || !b) continue;
      var m = findMatch(ev, a, b);
      return { ev: ev, a: a, b: b, m: m, swap: !!(m && norm(m.a) !== norm(a)) };
    }
    return null;
  }

  function scoreText(value) {
    var n = Number(value);
    return isFinite(n) && n >= 0 && n <= 99 ? String(n) : '–';
  }

  function ageText(age) {
    return Math.max(0, Math.round(age / 1000)) + 's ago';
  }

  function feedUrl() {
    var query = '';
    try { query = new URLSearchParams(window.location.search).get('feed') || ''; } catch (e) { query = ''; }
    if (query) return query;
    try {
      var stored = window.localStorage.getItem('ocrFeedUrl');
      if (stored === '/assets/ocr-live.json') stored = null;
      if (stored) return stored;
    } catch (e) { /* private mode */ }
    return DEFAULT_FEED;
  }

  function hide() {
    section.hidden = true;
    section.innerHTML = '';
  }

  function render(feed) {
    if (!feed || typeof feed !== 'object') { hide(); return; }
    var generated = Date.parse(feed.generated);
    var age = isFinite(generated) ? Math.max(0, Date.now() - generated) : NaN;
    if (!isFinite(age) || age > OLD_MS) { hide(); return; }
    var clock = String(feed.clock == null ? '' : feed.clock).trim();
    if (!/^\+?\d{1,2}:\d{2}$/.test(clock)) { hide(); return; }
    var found = findLive(feed.teamA, feed.teamB);
    if (!found) { hide(); return; }

    var game = '';
    var series = '';
    if (found.m) {
      var sa = found.m.sa, sb = found.m.sb;
      var aSeries = found.swap ? sb : sa;
      var bSeries = found.swap ? sa : sb;
      var played = (Number(sa) || 0) + (Number(sb) || 0);
      game = 'Game ' + (played + 1);
      series = 'Series ' + (aSeries == null ? '–' : aSeries) + '–' + (bSeries == null ? '–' : bSeries);
    }

    var stale = age > STALE_MS;
    var meta = [
      game,
      series,
      found.ev && found.ev.name ? esc(found.ev.name) : '',
      'OCR beta',
      '<a href="/ocr">Feed</a>'
    ].filter(Boolean).join(' · ');

    section.innerHTML =
      '<div class="tpx-ocr-head"><span class="tpx-ocr-tag">OCR beta</span>' +
        '<span class="tpx-ocr-state ' + (stale ? 'stale' : 'live') + '">' +
          (stale ? 'Stale' : 'Live') + ' · ' + ageText(age) +
        '</span></div>' +
      '<div class="tpx-ocr-main">' +
        teamLink(found.a) +
        '<div class="tpx-ocr-mid"><b class="tpx-ocr-score">' + scoreText(feed.scoreA) + ' – ' + scoreText(feed.scoreB) + '</b>' +
          '<span class="tpx-ocr-clock">' + esc(clock) + '</span>' +
          '<small class="tpx-ocr-note">In-game</small></div>' +
        teamLink(found.b) +
      '</div>' +
      '<div class="tpx-ocr-meta">' + meta + '</div>';
    section.hidden = false;
  }

  function load() {
    if (loading) return;
    loading = true;
    fetch(feedUrl(), { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : 'error'));
        return res.json();
      })
      .then(function (feed) { render(feed); })
      .catch(function () { hide(); })
      .then(function () { loading = false; });
  }

  load();
  window.setInterval(load, POLL_MS);
})();
