/* Live OCR strip for the tournaments page. Reads the worker feed, finds the
   live event and match, and links the teams. It does not invent a reading.
   The series wins come from the broadcast pips; BLAST is the check for the
   final result.
   OFF by default: no request and no timer until someone opts in with ?ocr=1,
   a data-ocr-live attribute on the script tag, or window.RTPOcrLive.start(). */
(function () {
  'use strict';

  var section = document.getElementById('tpxOcr');
  if (!section) return;

  var DEFAULT_FEED = 'http://localhost:8787/ocr-live.json';
  var POLL_MS = 1000;
  var STALE_MS = 5000;
  var OLD_MS = 15000;
  var FETCH_TIMEOUT_MS = 4000;
  var MAX_FAILS = 4;
  var MAX_BACKOFF_MS = 8000;
  var STORE_KEY = 'rtp-ocr-live';
  var loading = false;
  var timer = null;
  var running = false;
  var fails = 0;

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
    return '/team?name=' + encodeURIComponent(canonical(name));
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

  function matchTime(m) {
    var t = Date.parse((m && (m.at || m.date)) || '');
    return isFinite(t) ? t : 0;
  }

  /* The live match is the open one, or the newest one. An old finished match
     between the same teams must not stand in for the live match. */
  function findMatch(ev, a, b) {
    if (!ev || !ev.matches) return null;
    var na = norm(a), nb = norm(b);
    var hits = ev.matches.filter(function (m) {
      if (!m || !m.a || !m.b) return false;
      var ma = norm(m.a), mb = norm(m.b);
      return (ma === na && mb === nb) || (ma === nb && mb === na);
    });
    if (!hits.length) return null;
    var open = hits.filter(function (m) { return !m.winner; });
    var pool = open.length ? open : hits;
    pool.sort(function (x, y) { return matchTime(y) - matchTime(x); });
    return pool[0];
  }

  /* A match is the current one when it has no winner yet, or when it started
     in the last 8 hours. */
  function isCurrent(m) {
    if (!m) return false;
    if (!m.winner) return true;
    var t = matchTime(m);
    return t > 0 && Date.now() - t < 8 * 3600 * 1000;
  }

  /* The newest match in the event tells the format of the current stage. */
  function eventNeeded(ev) {
    if (!ev || !ev.matches || !ev.matches.length) return null;
    var newest = ev.matches.reduce(function (best, m) {
      return !best || matchTime(m) > matchTime(best) ? m : best;
    }, null);
    var bo = newest && /(\d)/.exec(String(newest.type || ''));
    return bo ? Math.ceil(Number(bo[1]) / 2) : null;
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

  function numOrNull(value) {
    /* Number(null) is 0, so check for a missing value first. */
    if (value == null || value === '') return null;
    var n = Number(value);
    return isFinite(n) && n >= 0 ? n : null;
  }

  function clockText(value) {
    var text = String(value == null ? '' : value).trim();
    return /^\+?\d{1,2}:\d{2}$/.test(text) ? text : null;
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

  /* BLAST official match record from the site data. A best-of type in the
     match tells us how many wins the series needs. */
  function blastOf(found) {
    if (!found || !found.m) return null;
    var m = found.m;
    var bo = /(\d)/.exec(String(m.type || ''));
    var bestOf = bo ? Number(bo[1]) : null;
    var needed = bestOf ? Math.ceil(bestOf / 2) : null;
    var sa = numOrNull(m.sa), sb = numOrNull(m.sb);
    var a = null, b = null;
    if (sa != null && sb != null) { a = found.swap ? sb : sa; b = found.swap ? sa : sb; }
    return {
      bestOf: bestOf,
      needed: needed,
      a: a,
      b: b,
      final: !!(needed != null && a != null && (a >= needed || b >= needed))
    };
  }

  function pipsMarkup(pips, seriesA, seriesB, needed, final) {
    var count = needed * 2 + 1;
    var list = Array.isArray(pips) ? pips : null;
    var valid = list && list.length === count && list.every(function (pip) {
      return pip === 'a' || pip === 'b' || pip === 'empty' || pip === 'current';
    });

    if (!valid) {
      list = [];
      var i;
      for (i = 0; i < needed; i++) list.push(i < (seriesA || 0) ? 'a' : 'empty');
      list.push(final ? 'empty' : 'current');
      for (i = 0; i < needed; i++) list.push(i >= needed - (seriesB || 0) ? 'b' : 'empty');
    }

    var label = 'Series pips, ' + scoreText(seriesA) + ' to ' + scoreText(seriesB) + ', first to ' + needed;
    /* The state class is prefixed: a bare "empty" class picks up the global
       .empty padding rule and turns a pip into a large box. */
    return '<div class="tpx-ocr-pips" role="img" aria-label="' + esc(label) + '">' +
      list.map(function (pip) {
        return '<span class="tpx-ocr-pip tpx-ocr-pip-' + pip + '"></span>';
      }).join('') +
      '</div>';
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

    var found = findLive(feed.teamA, feed.teamB);
    if (!found) { hide(); return; }

    var blast = blastOf(found);
    /* Only a current match may set the format and the official score. */
    var blastOk = !!(blast && isCurrent(found.m));
    var needed = (blastOk && blast.needed) || eventNeeded(found.ev) || numOrNull(feed.needed) || 3;
    var bestOf = (blastOk && blast.bestOf) || (needed * 2 - 1);

    var feedA = numOrNull(feed.seriesA);
    var feedB = numOrNull(feed.seriesB);
    var blastHasScore = !!(blastOk && blast.a != null && blast.b != null);
    var ocrFinal = feedA != null && feedB != null && (feedA >= needed || feedB >= needed);
    /* BLAST is the check: when it has a score, the final only shows once BLAST
       agrees the series is over. A lagging BLAST holds a short "pending" state. */
    var final = (blastOk && blast.final) || (ocrFinal && !blastHasScore);
    var pending = ocrFinal && !final && blastHasScore;

    var showA = final && blastHasScore ? blast.a : feedA;
    var showB = final && blastHasScore ? blast.b : feedB;
    if (showA == null && blastOk) showA = blast.a;
    if (showB == null && blastOk) showB = blast.b;

    var clock = clockText(feed.clock);
    /* The worker may call a series final too early (a wrong best-of). The
       event data has the last word, so fall back to the game view. */
    var feedPhase = String(feed.phase || '').toLowerCase();
    if (feedPhase === 'final' && !final) feedPhase = clock ? 'playing' : 'starting';
    var phase = final ? 'final' : (pending ? 'pending' : feedPhase);
    if (!final && !pending && (phase !== 'playing' || !clock)) phase = 'starting';

    var total = final && blastHasScore
      ? blast.a + blast.b
      : (feedA || 0) + (feedB || 0);
    var gameNo = Math.max(1, Math.min(bestOf, final ? total : total + 1));

    var mid;
    if (phase === 'final') {
      mid =
        '<b class="tpx-ocr-score tpx-ocr-final">' + scoreText(showA) + ' – ' + scoreText(showB) + '</b>' +
        '<span class="tpx-ocr-clock">Final</span>' +
        '<small class="tpx-ocr-note">Series score</small>';
    } else if (phase === 'playing') {
      mid =
        '<b class="tpx-ocr-score">' + scoreText(feed.scoreA) + ' – ' + scoreText(feed.scoreB) + '</b>' +
        '<span class="tpx-ocr-clock">' + esc(clock) + '</span>' +
        '<small class="tpx-ocr-note">Game ' + gameNo + ' · In-game</small>';
    } else if (phase === 'pending') {
      mid =
        '<b class="tpx-ocr-start">Series score awaiting BLAST</b>' +
        '<small class="tpx-ocr-note">OCR reads a series win</small>';
    } else {
      mid =
        '<b class="tpx-ocr-start">Game ' + gameNo + ' starting soon</b>' +
        '<small class="tpx-ocr-note">Waiting for kick-off</small>';
    }

    var meta = [];
    if (phase === 'playing' || phase === 'starting') meta.push('Game ' + gameNo);
    /* The game score only belongs to the last game when the worker is still on
       that game. After a reset it reads the new game, so do not show it. */
    var feedGame = numOrNull(feed.game);
    var lastGame = phase === 'final' && feedGame != null && feedGame === total && clock === '0:00' &&
      feed.scoreA != null && feed.scoreB != null;
    if (lastGame) {
      meta.push('Last game ' + scoreText(feed.scoreA) + '–' + scoreText(feed.scoreB));
    }
    if (found.ev && found.ev.name) meta.push(esc(found.ev.name));

    var blastNote = '';
    if (blastHasScore) {
      if (final) {
        blastNote = (blast.a === feedA && blast.b === feedB)
          ? 'BLAST confirmed ' + blast.a + '–' + blast.b
          : 'BLAST official ' + blast.a + '–' + blast.b;
      } else {
        blastNote = pending
          ? 'BLAST still ' + blast.a + '–' + blast.b
          : 'BLAST ' + blast.a + '–' + blast.b;
      }
    } else if (final) {
      blastNote = 'BLAST result not loaded yet';
    }
    if (blastNote) meta.push('<span class="tpx-ocr-blast">' + esc(blastNote) + '</span>');

    var stale = age > STALE_MS;
    var stateLabel = phase === 'final' ? 'Final' : (stale ? 'Stale' : 'Live');

    /* No series reading means no series line and no pips. A dash row would
       look like a score, so leave it out. */
    var seriesHtml = (showA == null && showB == null) ? '' :
      '<div class="tpx-ocr-series">' +
        '<span class="tpx-ocr-series-label">Series</span>' +
        '<b class="tpx-ocr-series-score">' + scoreText(showA) + ' – ' + scoreText(showB) + '</b>' +
        '<span class="tpx-ocr-series-note">First to ' + needed + (phase === 'final' ? ' · Final' : '') + '</span>' +
      '</div>' +
      pipsMarkup(feed.pips, showA, showB, needed, phase === 'final');

    section.innerHTML =
      '<div class="tpx-ocr-head"><span class="tpx-ocr-tag">OCR beta</span>' +
        '<span class="tpx-ocr-state ' + (stale ? 'stale' : 'live') + '">' +
          stateLabel + ' · ' + ageText(age) +
        '</span></div>' +
      seriesHtml +
      '<div class="tpx-ocr-main">' +
        teamLink(found.a) +
        '<div class="tpx-ocr-mid">' + mid + '</div>' +
        teamLink(found.b) +
      '</div>' +
      '<div class="tpx-ocr-meta">' + meta.join(' · ') + ' · <a href="/ocr">Feed</a></div>';
    section.hidden = false;
  }

  function storeGet() {
    try { return window.localStorage.getItem(STORE_KEY) || ''; } catch (e) { return ''; }
  }

  function storeSet(value) {
    try {
      if (value) window.localStorage.setItem(STORE_KEY, value);
      else window.localStorage.removeItem(STORE_KEY);
    } catch (e) { /* private mode */ }
  }

  function queryParam(name) {
    try { return new URLSearchParams(window.location.search).get(name); } catch (e) { return null; }
  }

  function isVisible() {
    return document.visibilityState !== 'hidden';
  }

  function clearTimer() {
    if (timer) { window.clearTimeout(timer); timer = null; }
  }

  function isMixedContent() {
    return window.location.protocol === 'https:' && /^http:\/\//i.test(feedUrl());
  }

  /* A quiet line in the same box, used when polling is off or the feed is
     missing. Not a score, and not dressed like one. */
  function showHint(text, withStop) {
    section.hidden = false;
    section.innerHTML =
      '<div class="tpx-ocr-head"><span class="tpx-ocr-tag">OCR beta</span>' +
        '<span class="tpx-ocr-state stale">Off</span></div>' +
      '<p style="margin:8px 0 0;color:var(--u-mute,#8b94a4);font-size:12px;line-height:1.5">' + esc(text) + '</p>' +
      (withStop
        ? '<p style="margin:8px 0 0"><button type="button" data-ocr-live-stop style="padding:5px 10px;border:1px solid var(--u-line2,rgba(255,255,255,.16));border-radius:8px;background:transparent;color:var(--u-dim,#8b94a4);font:inherit;font-size:12px;cursor:pointer">Turn off live OCR</button></p>'
        : '');
    var btn = section.querySelector('[data-ocr-live-stop]');
    if (btn) btn.addEventListener('click', function () { stop(true); });
  }

  function stop(removeOptIn) {
    running = false;
    loading = false;
    fails = 0;
    clearTimer();
    if (removeOptIn) {
      storeSet(null);
      try {
        var url = new URL(window.location.href);
        if (url.searchParams.has('ocr')) {
          url.searchParams.delete('ocr');
          window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        }
      } catch (e) { /* very old browser */ }
    }
    hide();
  }

  function schedule(delay) {
    clearTimer();
    if (!running || !isVisible()) return;
    timer = window.setTimeout(load, delay);
  }

  function load() {
    if (!running || !isVisible()) { clearTimer(); return; }
    if (loading) return;
    loading = true;

    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var abortTimer = ctrl ? window.setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, FETCH_TIMEOUT_MS) : null;

    fetch(feedUrl(), {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (res) {
        if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : 'error'));
        return res.json();
      })
      .then(function (feed) {
        if (!running) return;
        fails = 0;
        render(feed);
        schedule(POLL_MS);
      })
      .catch(function () {
        if (!running) return;
        hide();
        fails += 1;
        if (fails >= MAX_FAILS) {
          running = false;
          clearTimer();
          showHint('OCR live is on, but the feed is not running. Start the OCR worker on this computer, or turn live OCR off.', true);
        } else {
          schedule(Math.min(POLL_MS * Math.pow(2, fails), MAX_BACKOFF_MS));
        }
      })
      .then(function () {
        loading = false;
        if (abortTimer) window.clearTimeout(abortTimer);
      });
  }

  function start() {
    storeSet('1');
    running = true;
    fails = 0;
    clearTimer();
    if (isMixedContent()) {
      running = false;
      showHint('Live OCR needs the local site. Open the tournaments page on http://localhost to read the local OCR feed, or use the OCR page.', true);
      return;
    }
    if (!isVisible()) return;
    load();
  }

  document.addEventListener('visibilitychange', function () {
    if (!running) return;
    if (!isVisible()) { clearTimer(); return; }
    if (!loading) load();
  });
  window.addEventListener('pagehide', clearTimer);

  /* Public control for other pages or a manual button. */
  window.RTPOcrLive = {
    start: start,
    stop: function () { stop(true); },
    isEnabled: function () { return running; }
  };

  (function bootstrap() {
    var script = document.currentScript;
    var rawAttr = script && script.getAttribute ? script.getAttribute('data-ocr-live') : null;
    var attrOn = rawAttr !== null && /^(1|true|on|yes|)$/i.test(String(rawAttr).trim());
    var q = queryParam('ocr');
    var ql = q == null ? '' : String(q).trim().toLowerCase();
    if (ql === '0' || ql === 'off' || ql === 'false' || ql === 'no') {
      storeSet(null);
      return;
    }
    var fromUrl = q !== null && (ql === '1' || ql === 'on' || ql === 'true' || ql === 'yes' || ql === '');
    if (fromUrl) storeSet('1');
    var optIn = attrOn || fromUrl || storeGet() === '1';
    if (!optIn) return;
    start();
  })();
})();
