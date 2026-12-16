/* Stream OCR beta: read a JSON feed written by the OCR worker and show it.
   The page never watches the stream itself. */
(function () {
  'use strict';

  var DEFAULT_FEED = 'http://localhost:8787/ocr-live.json';
  var POLL_MS = 1000;
  var FETCH_TIMEOUT_MS = 4000;
  var MAX_FAILS = 4;
  /* The worker reads a frame every few seconds on a small machine, so a feed
     that is 20 seconds old is still current news. */
  var STALE_MS = 25000;
  var OLD_MS = 60000;

  var $ = function (id) { return document.getElementById(id); };
  var form = $('ocrFeedForm');
  var input = $('ocrFeedUrl');
  var statusEl = $('ocrStatus');
  var updatedEl = $('ocrUpdated');
  var card = $('ocrCard');
  var sourceEl = $('ocrSource');
  var scoreAEl = $('ocrScoreA');
  var scoreBEl = $('ocrScoreB');
  var teamAEl = $('ocrTeamA');
  var teamBEl = $('ocrTeamB');
  var labelAEl = $('ocrLabelA');
  var labelBEl = $('ocrLabelB');
  var clockEl = $('ocrClock');
  var clockNoteEl = $('ocrClockNote');
  var rawEl = $('ocrRaw');
  var confidenceEl = $('ocrConfidence');
  var emptyEl = $('ocrEmpty');
  var emptyTitleEl = $('ocrEmptyTitle');
  var emptyTextEl = $('ocrEmptyText');
  var stopBtn = $('ocrStop');
  var useBtn = $('ocrUse');

  var query = new URLSearchParams(window.location.search);
  var storedFeed = null;
  try { storedFeed = window.localStorage.getItem('ocrFeedUrl'); } catch (e) { storedFeed = null; }
  if (storedFeed === '/assets/ocr-live.json') storedFeed = null;
  var state = {
    feedUrl: query.get('feed') || storedFeed || DEFAULT_FEED,
    data: null,
    timer: null,
    loading: false,
    running: false,
    fails: 0
  };

  if (input) input.value = state.feedUrl;

  function clean(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* The feed holds a broadcast tag (SR, VIT, M8). Name the team from the
     tournament data. When no team matches, show the tag as it came. */
  function teamOf(raw) {
    var text = clean(raw);
    if (!text) return null;
    var hit = window.RL_OCR_TAGS && window.RL_OCR_TAGS.resolve ? window.RL_OCR_TAGS.resolve(text) : null;
    if (!hit || !hit.name) return { name: text, href: '', tag: text };
    return { name: hit.name, href: '/team?name=' + encodeURIComponent(hit.name), tag: text };
  }

  function paintTeam(nameEl, labelEl, team, sideLabel) {
    if (labelEl) labelEl.textContent = team && team.href ? sideLabel + ' · ' + team.tag.toUpperCase() : sideLabel;
    if (!nameEl) return;
    nameEl.hidden = !team;
    if (!team) { nameEl.innerHTML = ''; return; }
    nameEl.innerHTML = team.href
      ? '<a href="' + esc(team.href) + '" title="' + esc(team.tag) + '">' + esc(team.name) + '</a>'
      : esc(team.name);
  }

  function setStatus(text, tone) {
    statusEl.textContent = text;
    statusEl.setAttribute('data-state', tone || 'idle');
  }

  function timeText(t) {
    try {
      return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (e) {
      return 'Unknown time';
    }
  }

  function ageText(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return s + 's';
    var m = Math.floor(s / 60);
    var rest = s % 60;
    return m + 'm' + (rest ? ' ' + rest + 's' : '');
  }

  function parseTime(value) {
    if (!value) return null;
    var t = Date.parse(String(value));
    return isFinite(t) ? t : null;
  }

  function scoreText(value) {
    if (value == null || value === '') return '–';
    var n = typeof value === 'number' ? value : parseInt(String(value).replace(/[^\d-]/g, ''), 10);
    if (!isFinite(n) || n < 0 || n > 99) return '–';
    return String(n);
  }

  function clockText(value) {
    var text = clean(value);
    return /^\+?\d{1,2}:\d{2}$/.test(text) ? text : '';
  }

  function confText(value) {
    var n = Number(value);
    return isFinite(n) && n >= 0 ? Math.round(n) + '%' : '';
  }

  function showEmpty(title, text, tone, status) {
    card.hidden = true;
    emptyEl.hidden = false;
    emptyTitleEl.textContent = title;
    emptyTextEl.textContent = text;
    setStatus(status || 'No feed', tone || 'idle');
    updatedEl.textContent = 'Not read yet';
    sourceEl.textContent = 'No feed loaded';
    scoreAEl.textContent = '–';
    scoreBEl.textContent = '–';
    paintTeam(teamAEl, labelAEl, null, 'Left team');
    paintTeam(teamBEl, labelBEl, null, 'Right team');
    clockEl.textContent = '–:––';
    clockNoteEl.textContent = 'OCR sample';
    rawEl.textContent = 'No OCR text';
    confidenceEl.textContent = 'No confidence data';
  }

  function render(feed) {
    var clock = clockText(feed.clock);
    var phase = clean(feed.phase).toLowerCase();
    if (!clock && !phase && !clean(feed.teamA) && !clean(feed.teamB)) {
      state.data = null;
      showEmpty(
        'No clock in the feed',
        'The feed is reachable, but it has no clock reading. The OCR may have missed the scoreboard. The last good reading was not kept.',
        'error',
        'No clock'
      );
      return;
    }

    var generated = parseTime(feed.generated);
    var age = generated == null ? null : Math.max(0, Date.now() - generated);
    /* checked is the last time the worker looked, even when it found nothing. */
    var checked = parseTime(feed.checked);
    var lookAge = checked == null ? age : Math.max(0, Date.now() - checked);
    var scoreA = scoreText(feed.scoreA);
    var scoreB = scoreText(feed.scoreB);
    var match = clean(feed.match) || clean(feed.event) || clean(feed.source) || 'Twitch stream';
    var status = clean(feed.status).toLowerCase();

    card.hidden = false;
    emptyEl.hidden = true;
    sourceEl.textContent = match;
    scoreAEl.textContent = scoreA;
    scoreBEl.textContent = scoreB;
    clockEl.textContent = clock || '—';

    paintTeam(teamAEl, labelAEl, teamOf(feed.teamA), 'Left team');
    paintTeam(teamBEl, labelBEl, teamOf(feed.teamB), 'Right team');

    var raw = feed.raw;
    var rawParts = [];
    if (raw && typeof raw === 'object') {
      if (raw.left != null && raw.left !== '') rawParts.push('Left ' + clean(raw.left));
      if (raw.clock != null && raw.clock !== '') rawParts.push('Clock ' + clean(raw.clock));
      if (raw.right != null && raw.right !== '') rawParts.push('Right ' + clean(raw.right));
    } else if (raw) {
      rawParts.push(clean(raw));
    }
    rawEl.textContent = rawParts.length ? 'OCR text: ' + rawParts.join(' · ') : 'No raw OCR text';

    var conf = feed.confidence;
    var confParts = [];
    if (conf && typeof conf === 'object') {
      var leftConf = confText(conf.scoreA);
      var clockConf = confText(conf.clock);
      var rightConf = confText(conf.scoreB);
      if (leftConf) confParts.push('Left ' + leftConf);
      if (clockConf) confParts.push('Clock ' + clockConf);
      if (rightConf) confParts.push('Right ' + rightConf);
    }
    confidenceEl.textContent = confParts.length ? 'Confidence: ' + confParts.join(' · ') : 'No confidence data';

    if (generated != null) {
      updatedEl.textContent = 'Read at ' + timeText(generated) + ' · ' + ageText(age) + ' ago';
    } else {
      updatedEl.textContent = 'Read time unknown · the feed has no usable time stamp';
    }

    var isNoFrame = /no.?frame|offline|error/.test(status);
    var isOld = age != null && age > OLD_MS;
    var isStale = lookAge != null && lookAge > OLD_MS;
    card.classList.toggle('old', isOld);

    if (isNoFrame) {
      setStatus('No frame', 'stale');
      clockNoteEl.textContent = 'Worker reports no readable frame';
    } else if (isStale) {
      setStatus('Old feed', 'old');
      clockNoteEl.textContent = 'Worker last checked ' + ageText(lookAge) + ' ago';
    } else if (isOld) {
      /* The worker is working, but the scoreboard is not on the screen. */
      setStatus('No scoreboard', 'idle');
      clockNoteEl.textContent = 'Scoreboard last read ' + ageText(age) + ' ago · checked ' + ageText(lookAge) + ' ago';
    } else if (lookAge != null) {
      setStatus('Live', 'live');
      clockNoteEl.textContent = 'Sample read ' + ageText(age) + ' ago';
    } else {
      setStatus('Feed loaded', 'idle');
      clockNoteEl.textContent = 'OCR sample';
    }
  }

  function keepLast(message, tone) {
    setStatus(message || 'Feed error', tone || 'error');
    card.classList.add('old');
    if (updatedEl.textContent && updatedEl.textContent.indexOf(' · last good') === -1) {
      updatedEl.textContent += ' · last good reading kept';
    }
  }

  function fail(message, statusText, tone) {
    if (state.data) {
      keepLast(statusText || 'Feed error', tone);
      return;
    }
    showEmpty('OCR feed problem', message, tone || 'error', statusText || 'Feed error');
  }

  function resolveFeed(value) {
    var raw = clean(value);
    if (!raw) return DEFAULT_FEED;
    try {
      var url = new URL(raw, window.location.href);
      if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'data:') return url.href;
    } catch (e) { /* invalid URL */ }
    return null;
  }

  function clearTimer() {
    if (state.timer) { clearTimeout(state.timer); state.timer = null; }
  }

  function isVisible() {
    return document.visibilityState !== 'hidden';
  }

  function backoffFor(fails) {
    return Math.min(POLL_MS * Math.pow(2, fails - 1), 8000);
  }

  function schedule(delay) {
    clearTimer();
    if (!state.running || !isVisible()) return;
    state.timer = setTimeout(load, delay == null ? POLL_MS : delay);
  }

  function setRunningUi() {
    if (stopBtn) stopBtn.hidden = !state.running;
    if (useBtn) useBtn.textContent = state.running ? 'Restart feed' : 'Start feed';
  }

  function stopPolling(message, tone) {
    state.running = false;
    state.fails = 0;
    clearTimer();
    setRunningUi();
    if (message) setStatus(message, tone || 'idle');
  }

  function startPolling() {
    state.running = true;
    state.fails = 0;
    setRunningUi();
    clearTimer();
    if (!isVisible()) { setStatus('Paused · tab hidden', 'idle'); return; }
    load();
  }

  function load() {
    if (!state.running) return;
    if (!isVisible()) { clearTimer(); return; }
    if (state.loading) return;
    state.loading = true;
    var url = resolveFeed(state.feedUrl);
    if (!url) {
      state.loading = false;
      fail('That feed URL is not valid. Use an http(s) URL or a path on this site.', 'Bad feed URL', 'error');
      stopPolling();
      return;
    }

    var failed = false;
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var abortTimer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, FETCH_TIMEOUT_MS) : null;

    fetch(url, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (response) {
        if (response.status === 404) {
          return { notFound: true };
        }
        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }
        return response.json().then(function (data) {
          return { data: data };
        });
      })
      .then(function (result) {
        if (!state.running) return;
        if (result && result.notFound) {
          failed = true;
          if (state.data) {
            keepLast('Feed offline', 'error');
          } else {
            showEmpty(
              'No OCR feed yet',
              'There is no JSON feed at this URL. Start the worker, or point the feed URL at a hosted file, then press Start feed again. This page does not watch the stream itself.',
              'idle',
              'No feed'
            );
          }
          return;
        }
        if (result && result.data && typeof result.data === 'object') {
          state.data = result.data;
          render(result.data);
          return;
        }
        throw new Error('The feed is not a JSON object.');
      })
      .catch(function (error) {
        if (!state.running) return;
        failed = true;
        var message = String(error && error.message || error || 'The feed did not load.');
        if (/Failed to fetch|NetworkError|CORS|abort/i.test(message)) {
          message = 'The feed did not load. Check that it is online and allows cross-origin reads (CORS).';
        }
        if (state.data) {
          keepLast('Feed error', 'error');
        } else {
          showEmpty('OCR feed problem', message, 'error', 'Feed error');
        }
      })
      .then(function () {
        state.loading = false;
        if (abortTimer) clearTimeout(abortTimer);
        if (!state.running) return;
        if (failed) {
          state.fails += 1;
          if (state.fails >= MAX_FAILS) {
            state.running = false;
            clearTimer();
            setRunningUi();
            if (state.data) {
              keepLast('Stopped · feed not reachable', 'error');
            } else {
              showEmpty(
                'OCR feed is not reachable',
                'The page stopped trying after ' + MAX_FAILS + ' attempts. Check that the worker is running and the feed URL is right, then press Start feed.',
                'error',
                'Stopped'
              );
            }
            return;
          }
          setStatus(state.data ? 'Feed error · retrying' : 'Waiting for feed · retrying', state.data ? 'error' : 'idle');
          schedule(backoffFor(state.fails));
          return;
        }
        state.fails = 0;
        schedule(POLL_MS);
      });
  }

  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var raw = clean(input.value);
      var resolved = resolveFeed(raw);
      if (!resolved) {
        setStatus('Bad feed URL', 'error');
        updatedEl.textContent = 'Use an http(s) URL, a path on this site, or leave it blank for the default.';
        return;
      }
      try { window.localStorage.setItem('ocrFeedUrl', raw || DEFAULT_FEED); } catch (e) { /* private mode */ }
      try {
        var next = new URL(window.location.href);
        if (!raw || raw === DEFAULT_FEED) next.searchParams.delete('feed');
        else next.searchParams.set('feed', raw);
        window.history.replaceState(null, '', next.pathname + next.search + next.hash);
      } catch (e) { /* old browser: keep the URL as is */ }
      state.feedUrl = raw || DEFAULT_FEED;
      state.data = null;
      stopPolling();
      showEmpty(
        'Waiting for the first reading',
        'The page is reading the feed URL above. If nothing arrives, check that the worker is running.',
        'idle',
        'Connecting…'
      );
      startPolling();
    });
  }

  if (stopBtn) {
    stopBtn.addEventListener('click', function () {
      stopPolling('Stopped', 'idle');
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (!state.running) return;
    if (!isVisible()) { clearTimer(); return; }
    if (!state.loading) load();
  });

  showEmpty(
    'No OCR feed yet',
    'Press Start feed to read the feed URL above. The page does not watch the stream itself; nothing is uploaded.',
    'idle',
    'Waiting to start'
  );
  setRunningUi();
})();
