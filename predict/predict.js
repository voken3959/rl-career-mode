/* Road To Pro — 2027 Season Predictor.
   Picks are stored in Supabase and are insert-only. The page never calls an
   update or delete endpoint. The database also blocks changes with RLS,
   revoked grants and a trigger. */
(function () {
  'use strict';

  var CFG = window.RTP_PREDICT_CONFIG || {};
  var SUPABASE_URL = String(CFG.supabaseUrl || '').replace(/\/+$/, '');
  var SUPABASE_KEY = String(CFG.supabaseAnonKey || '');
  var GOOGLE_PROVIDER = String(CFG.googleProvider || 'google');
  var EPIC_PROVIDER = String(CFG.epicProvider || 'custom:epic');
  var SESSION_KEY = 'rtp-predict-session-v1';
  var PKCE_KEY = 'rtp-predict-pkce-v1';
  var SEASON = '2027';
  var POINTS = 3;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var state = {
    events: [],
    picks: {},
    selected: {},
    pendingLock: '',
    busyEvent: '',
    session: null,
    user: null,
    leaderboard: [],
    lbError: '',
    loadingEvents: true,
    eventsError: '',
    authBusy: false,
    authMsg: '',
    msg: ''
  };

  function $(id) { return document.getElementById(id); }
  function setText(id, value) { var el = $(id); if (el) el.textContent = value; }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function slug(v) { return String(v == null ? '' : v).replace(/[^a-zA-Z0-9_-]/g, '-'); }
  function configured() { return !!(SUPABASE_URL && SUPABASE_KEY); }
  function setMsg(text) { state.msg = text || ''; setText('prMsg', state.msg); }
  function setAuthMsg(text) { state.authMsg = text || ''; setText('prAuthMsg', state.authMsg); }
  function makeErr(message, status) {
    var err = new Error(message || 'Request failed.');
    err.status = status || 0;
    return err;
  }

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

  /* ---------- Supabase REST + auth ---------- */
  async function apiFetch(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ apikey: SUPABASE_KEY }, opts.headers || {});
    if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
    else if (!headers.Authorization) headers.Authorization = 'Bearer ' + SUPABASE_KEY;
    if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    var res;
    try {
      res = await fetch(SUPABASE_URL + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body
      });
    } catch (e) {
      throw makeErr('Network error. Check your connection and try again.', 0);
    }
    var text = await res.text();
    var data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (e) { data = text; }
    }
    if (!res.ok) {
      var msg = (data && (data.error_description || data.msg || data.message || data.error)) || ('HTTP ' + res.status);
      if (typeof msg === 'object') msg = JSON.stringify(msg);
      throw makeErr(String(msg), res.status);
    }
    return data;
  }

  function readStoredSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      return s && s.access_token ? s : null;
    } catch (e) { return null; }
  }
  function saveSession(data) {
    var session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || '',
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600),
      user: data.user || null
    };
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (e) { /* storage blocked */ }
    return session;
  }
  function clearStoredSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* storage blocked */ }
  }

  async function refreshSession(session) {
    if (!session || !session.refresh_token) { clearStoredSession(); return null; }
    try {
      var data = await apiFetch('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      if (!data || !data.access_token) { clearStoredSession(); return null; }
      data.user = data.user || session.user || null;
      return saveSession(data);
    } catch (e) {
      clearStoredSession();
      return null;
    }
  }

  async function restoreSession() {
    var session = readStoredSession();
    if (!session) return null;
    if (session.expires_at && session.expires_at * 1000 < Date.now() + 30000) {
      session = await refreshSession(session);
      if (!session) return null;
    }
    if (!session.user) {
      try {
        session.user = await apiFetch('/auth/v1/user', { token: session.access_token });
        saveSession(session);
      } catch (e) {
        clearStoredSession();
        return null;
      }
    }
    return session;
  }

  async function rest(path, opts) {
    opts = opts || {};
    if (state.session) {
      try {
        return await apiFetch(path, Object.assign({}, opts, { token: state.session.access_token }));
      } catch (err) {
        if (err.status === 401) {
          var refreshed = await refreshSession(state.session);
          if (refreshed) {
            state.session = refreshed;
            state.user = refreshed.user || state.user;
            return await apiFetch(path, Object.assign({}, opts, { token: refreshed.access_token }));
          }
          state.session = null;
          state.user = null;
          renderAll();
        }
        throw err;
      }
    }
    return apiFetch(path, opts);
  }

  function base64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function randomString(len) {
    var bytes = new Uint8Array(len);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (var i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
    return base64url(bytes);
  }
  async function sha256(text) {
    if (!window.crypto || !window.crypto.subtle) throw makeErr('This browser cannot start secure sign-in.', 0);
    var buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return base64url(new Uint8Array(buf));
  }

  function cleanUrl() {
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* old browser */ }
  }

  async function startSignIn(provider) {
    if (!configured()) { setAuthMsg('Sign-in is not set up yet.'); return; }
    if (state.authBusy) return;
    state.authBusy = true;
    setAuthMsg('');
    renderAuth();
    try {
      var verifier = randomString(64);
      var challenge = await sha256(verifier);
      sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier: verifier, provider: provider }));
      var q = new URLSearchParams();
      q.set('provider', provider);
      q.set('redirect_to', location.origin + location.pathname);
      q.set('code_challenge', challenge);
      q.set('code_challenge_method', 's256');
      location.assign(SUPABASE_URL + '/auth/v1/authorize?' + q.toString());
    } catch (err) {
      state.authBusy = false;
      setAuthMsg('Could not start sign-in: ' + (err.message || 'unknown error'));
      renderAuth();
    }
  }

  async function handleAuthCallback() {
    var params = new URLSearchParams(location.search);
    var err = params.get('error_description') || params.get('error');
    if (err) {
      cleanUrl();
      throw makeErr(String(err), 0);
    }
    var code = params.get('code');
    if (!code) return null;
    var raw = null;
    try { raw = sessionStorage.getItem(PKCE_KEY); } catch (e) { /* storage blocked */ }
    if (!raw) {
      cleanUrl();
      throw makeErr('Sign-in session expired. Try again.', 0);
    }
    var pkce;
    try { pkce = JSON.parse(raw); } catch (e) { pkce = null; }
    try { sessionStorage.removeItem(PKCE_KEY); } catch (e) { /* storage blocked */ }
    if (!pkce || !pkce.verifier) {
      cleanUrl();
      throw makeErr('Sign-in session expired. Try again.', 0);
    }
    var data = await apiFetch('/auth/v1/token?grant_type=pkce', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ auth_code: code, code_verifier: pkce.verifier })
    });
    cleanUrl();
    if (!data || !data.access_token) throw makeErr('Sign-in failed. Try again.', 0);
    return saveSession(data);
  }

  function displayName(user) {
    var m = (user && user.user_metadata) || {};
    var raw = m.full_name || m.name || m.display_name || m.displayName || m.preferred_username || m.nickname || m.user_name || m.username || '';
    if (!raw && user && user.email) raw = String(user.email).split('@')[0];
    raw = String(raw || 'Player').replace(/\s+/g, ' ').trim().slice(0, 40);
    return raw || 'Player';
  }

  async function upsertProfile(session) {
    if (!session || !session.user) return;
    try {
      await rest('/rest/v1/predict_profiles?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ id: session.user.id, display_name: displayName(session.user) })
      });
    } catch (e) { /* profile is optional; leaderboard falls back to Player */ }
  }

  async function loadPicks(session) {
    if (!session || !session.user) { state.picks = {}; return; }
    var uid = encodeURIComponent(session.user.id);
    var rows = await rest('/rest/v1/predictions?select=event_id,pick,created_at&user_id=eq.' + uid + '&order=created_at.asc', { method: 'GET' });
    var map = {};
    (Array.isArray(rows) ? rows : []).forEach(function (r) {
      if (r && r.event_id && r.pick) map[String(r.event_id)] = String(r.pick);
    });
    state.picks = map;
  }

  async function loadLeaderboard() {
    if (!configured()) {
      state.leaderboard = [];
      state.lbError = 'The leaderboard is not set up yet.';
      renderLeaderboard();
      updateSummary();
      return;
    }
    try {
      var rows = await rest('/rest/v1/rpc/predict_leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      state.leaderboard = Array.isArray(rows) ? rows : [];
      state.lbError = '';
    } catch (err) {
      state.lbError = err.message || 'Could not load the leaderboard.';
    }
    renderLeaderboard();
    updateSummary();
  }

  async function signOut() {
    var old = state.session;
    state.session = null;
    state.user = null;
    state.picks = {};
    state.selected = {};
    state.pendingLock = '';
    state.busyEvent = '';
    state.authMsg = '';
    state.msg = '';
    clearStoredSession();
    if (old && configured()) {
      try { await apiFetch('/auth/v1/logout', { method: 'POST', token: old.access_token }); } catch (e) { /* session is already gone locally */ }
    }
    renderAll();
    loadLeaderboard();
  }

  /* ---------- events ---------- */
  function isOpen(ev) { return !ev.completed && ev.startAt > Date.now(); }
  function findEvent(id) {
    for (var i = 0; i < state.events.length; i++) if (state.events[i].id === id) return state.events[i];
    return null;
  }

  async function loadEvents() {
    state.loadingEvents = true;
    state.eventsError = '';
    renderEvents();
    try {
      var results = await Promise.all([
        fetch('/assets/tournaments.json', { cache: 'no-cache' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        }),
        fetch('/assets/pro-players.json', { cache: 'no-cache' }).then(function (r) {
          return r.ok ? r.json() : { players: {} };
        }).catch(function () { return { players: {} }; })
      ]);
      var data = results[0], pro = results[1];
      var poolSet = {};
      Object.keys((pro && pro.players) || {}).forEach(function (k) {
        var p = pro.players[k];
        if (p && p.team) poolSet[String(p.team).trim()] = 1;
      });
      var raw = (data && data.events) || [];
      var y27 = raw.filter(function (e) { return e && String(e.season) === SEASON; });
      y27.forEach(function (e) {
        (e.teamList || []).forEach(function (t) {
          var n = t && t.name ? String(t.name).trim() : '';
          if (n) poolSet[n] = 1;
        });
      });
      var pool = Object.keys(poolSet).filter(Boolean).sort(function (a, b) { return a.localeCompare(b); });
      state.events = y27.map(function (e) {
        var teams = [], seen = {};
        (e.teamList || []).forEach(function (t) {
          var n = t && t.name ? String(t.name).trim() : '';
          if (n && !seen[n]) { seen[n] = 1; teams.push(n); }
        });
        var hasList = teams.length > 0;
        if (!hasList) teams = pool.slice();
        teams.sort(function (a, b) { return a.localeCompare(b); });
        var start = String(e.start || '').slice(0, 10);
        var startAt = start ? Date.parse(start + 'T00:00:00Z') : 0;
        var completed = e.status === 'completed' || !!e.champion;
        return {
          id: String(e.id),
          name: String(e.name || 'Untitled event'),
          season: String(e.season),
          start: start,
          end: String(e.end || e.start || '').slice(0, 10),
          region: String(e.region || 'Global'),
          typeLabel: String(e.typeLabel || e.type || 'Event'),
          status: String(e.status || ''),
          champion: e.champion ? String(e.champion) : '',
          runnerUp: e.runnerUp ? String(e.runnerUp) : '',
          teams: teams,
          hasList: hasList,
          startAt: startAt,
          completed: completed
        };
      });
      state.events.sort(function (a, b) {
        return (a.startAt || 0) - (b.startAt || 0) || a.name.localeCompare(b.name);
      });
      state.loadingEvents = false;
    } catch (err) {
      state.loadingEvents = false;
      state.eventsError = err.message || 'Could not load the 2027 events.';
    }
    renderAll();
  }

  /* ---------- rendering ---------- */
  function renderAuth() {
    var ok = configured();
    var signed = !!(state.session && state.user);
    var google = $('prGoogle'), epic = $('prEpic'), out = $('prSignOut');
    if (!ok) {
      setText('prAuthTitle', 'Sign-in is not set up yet');
      setText('prAuthText', 'Add your Supabase project URL and anon key to assets/predict-config.js to turn on Google and Epic Games sign-in.');
      if (google) google.hidden = true;
      if (epic) epic.hidden = true;
      if (out) out.hidden = true;
    } else if (signed) {
      setText('prAuthTitle', 'Signed in as ' + displayName(state.user));
      setText('prAuthText', 'Your locked picks are saved to your account. Sign in on another device to see them.');
      if (google) google.hidden = true;
      if (epic) epic.hidden = true;
      if (out) out.hidden = false;
    } else {
      setText('prAuthTitle', 'Sign in to play');
      setText('prAuthText', 'Sign in with Google or Epic Games to lock your 2027 picks and join the leaderboard.');
      if (google) google.hidden = false;
      if (epic) epic.hidden = false;
      if (out) out.hidden = true;
    }
    if (google) google.disabled = !!state.authBusy;
    if (epic) epic.disabled = !!state.authBusy;
    setText('prAuthMsg', state.authMsg || '');
  }

  function ownScore() {
    var picks = 0, correct = 0, settled = 0;
    state.events.forEach(function (ev) {
      var pick = state.picks[ev.id];
      if (!pick) return;
      picks++;
      if (ev.completed && ev.champion) {
        settled++;
        if (pick === ev.champion) correct++;
      }
    });
    return { picks: picks, correct: correct, settled: settled, points: correct * POINTS };
  }

  function updateSummary() {
    var s = ownScore();
    var row = null;
    if (state.user) {
      for (var i = 0; i < state.leaderboard.length; i++) {
        if (state.leaderboard[i].user_id === state.user.id) { row = state.leaderboard[i]; break; }
      }
    }
    setText('prKpiPicks', state.loadingEvents ? '–' : String(s.picks));
    setText('prKpiPoints', state.loadingEvents ? '–' : String(s.points));
    setText('prKpiRank', row ? '#' + row.rank : '–');
    var line;
    if (state.loadingEvents) line = 'Loading 2027 events…';
    else if (state.eventsError) line = 'Could not load the 2027 events.';
    else if (!state.session) line = 'Sign in to lock picks. ' + state.events.filter(isOpen).length + ' events are open now.';
    else if (!s.picks) line = 'No locked picks yet. Choose a champion for any open event below.';
    else line = s.picks + ' locked pick' + (s.picks === 1 ? '' : 's') + ' · ' + s.correct + ' correct of ' + s.settled + ' settled · ' + s.points + ' point' + (s.points === 1 ? '' : 's') + '.';
    setText('prScoreline', line);

    var allDone = state.events.length > 0 && state.events.every(function (e) { return e.completed; });
    var banner = $('prWinner');
    if (banner) {
      if (allDone && state.leaderboard.length) {
        banner.hidden = false;
        banner.innerHTML = '<b>2027 season complete.</b> Winner: <b>' + esc(state.leaderboard[0].display_name || 'Player') + '</b> with ' + esc(state.leaderboard[0].points) + ' points.';
      } else {
        banner.hidden = true;
        banner.innerHTML = '';
      }
    }
  }

  function renderLeaderboard() {
    var wrap = $('prLb');
    if (!wrap) return;
    if (!configured()) {
      wrap.innerHTML = '<p class="pr-empty">The leaderboard is not set up yet.</p>';
      return;
    }
    if (state.lbError) {
      wrap.innerHTML = '<p class="pr-empty">Could not load the leaderboard: ' + esc(state.lbError) + '</p>';
      return;
    }
    if (!state.leaderboard.length) {
      wrap.innerHTML = '<p class="pr-empty">No locked picks yet. Sign in and lock a pick to join the leaderboard.</p>';
      return;
    }
    var rows = state.leaderboard.map(function (r) {
      var me = state.user && r.user_id === state.user.id;
      return '<tr' + (me ? ' class="is-me"' : '') + '>' +
        '<td class="pr-rank">#' + esc(r.rank) + '</td>' +
        '<td class="pr-player">' + esc(r.display_name || 'Player') + (me ? ' <span class="pr-you">You</span>' : '') + '</td>' +
        '<td class="pr-points">' + esc(r.points) + '</td>' +
        '<td>' + esc(r.correct) + ' / ' + esc(r.settled) + '</td>' +
        '<td>' + esc(r.picks) + '</td>' +
        '</tr>';
    }).join('');
    wrap.innerHTML = '<div class="pr-lb-wrap"><table class="pr-lb"><thead><tr><th>Rank</th><th>Player</th><th>Points</th><th>Correct</th><th>Picks</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function eventCardHTML(ev) {
    var open = isOpen(ev);
    var pick = state.picks[ev.id] || '';
    var signed = !!(state.session && state.user);
    var status = ev.completed ? 'Completed' : open ? 'Open' : 'Locked';
    var stateClass = ev.completed || !open ? 'pk-state-done' : 'pk-state-up';
    var meta = esc(ev.region) + (ev.start ? ' · ' + esc(fmtDate(ev.start)) : '');
    var body = '';
    if (ev.completed) {
      body += '<p class="pk-champion"><span>Champion</span><b>' + esc(ev.champion || 'Not recorded') + '</b></p>';
      if (pick) {
        var ok = ev.champion && pick === ev.champion;
        body += '<p class="pk-feedback ' + (ok ? 'pk-fb-ok' : 'pk-fb-miss') + '">Your locked pick: ' + esc(pick) + ' · ' + (ok ? 'Correct +' + POINTS : 'Missed · 0 points') + '</p>';
      } else {
        body += '<p class="pk-note">No pick was entered before this event closed.</p>';
      }
    } else if (pick) {
      body += '<div class="pr-locked"><span class="pr-lock-badge">Locked</span><b>' + esc(pick) + '</b><p>This pick is final. It cannot be changed.</p></div>';
    } else if (!open) {
      body += '<p class="pk-note">Picks closed — this event has started.</p>';
    } else if (!signed) {
      body += '<p class="pr-signin-note">Sign in to lock your pick for this event.</p>';
    } else {
      var selId = 'pr-s-' + slug(ev.id);
      var selected = state.selected[ev.id] || '';
      var opts = '<option value="">Choose a team…</option>';
      ev.teams.forEach(function (name) {
        opts += '<option value="' + esc(name) + '"' + (name === selected ? ' selected' : '') + '>' + esc(name) + '</option>';
      });
      var busy = state.busyEvent === ev.id;
      var armed = state.pendingLock === ev.id;
      body += '<div class="pk-pickrow">' +
        '<label class="pk-picklabel" for="' + selId + '">Your champion pick</label>' +
        '<select class="select pk-select" id="' + selId + '" data-pick-event="' + esc(ev.id) + '">' + opts + '</select>' +
        '<button type="button" class="rd-btn primary pr-lock-btn' + (armed ? ' is-armed' : '') + '" data-lock-event="' + esc(ev.id) + '"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Locking…' : armed ? 'Click again to lock' : 'Lock pick') + '</button>' +
        '<p class="pk-feedback" data-feedback="' + esc(ev.id) + '">' + (selected ? 'Not locked yet. Click Lock pick to make it final.' : 'Choose a team, then lock the pick.') + '</p>' +
        '</div>';
    }
    var teamNote = ev.hasList
      ? ev.teams.length + ' teams listed'
      : 'Team list not published yet — choose from the 2027 pro team pool (' + ev.teams.length + ' teams).';
    return '<article class="pk-card pr-card ' + (ev.completed ? 'is-done' : 'is-upcoming') + '" data-event="' + esc(ev.id) + '">' +
      '<div class="pk-cardtop">' +
      '<span class="pk-badge">' + esc(ev.typeLabel) + '</span>' +
      '<span class="pk-meta">' + meta + '</span>' +
      '<span class="pk-state ' + stateClass + '">' + status + '</span>' +
      '</div>' +
      '<h3 class="pk-name"><a href="/tournament?id=' + encodeURIComponent(ev.id) + '">' + esc(ev.name) + '</a></h3>' +
      '<p class="pr-teamnote">' + esc(teamNote) + '</p>' +
      body +
      '</article>';
  }

  function sectionHTML(title, events, note) {
    return '<section class="pr-event-section">' +
      '<div class="pr-event-head"><h2>' + esc(title) + '</h2><span>' + events.length + ' event' + (events.length === 1 ? '' : 's') + '</span></div>' +
      '<p class="pk-note">' + esc(note) + '</p>' +
      '<div class="pk-grid">' + events.map(eventCardHTML).join('') + '</div>' +
      '</section>';
  }

  function renderEvents() {
    var list = $('prEvents');
    if (!list) return;
    if (state.loadingEvents) {
      list.innerHTML = '<p class="pk-status">Loading 2027 events…</p>';
      setText('prCount', 'Loading 2027 events…');
      return;
    }
    if (state.eventsError) {
      list.innerHTML = '<div class="pk-error"><p>The 2027 events did not load. ' + esc(state.eventsError) + '</p><button type="button" class="rd-btn ghost" id="prRetry">Try again</button></div>';
      setText('prCount', 'Events did not load.');
      var retry = $('prRetry');
      if (retry) retry.addEventListener('click', loadEvents);
      return;
    }
    var open = state.events.filter(isOpen);
    var closed = state.events.filter(function (e) { return !e.completed && !isOpen(e); });
    var done = state.events.filter(function (e) { return e.completed; });
    var html = '';
    if (open.length) html += sectionHTML('Open for picks', open, 'Lock a pick before the event starts. Once locked, it cannot be changed.');
    if (closed.length) html += sectionHTML('Closed', closed, 'These events have started. Picks are closed.');
    if (done.length) html += sectionHTML('Completed', done, 'Official results from the 2027 season.');
    if (!html) html = '<p class="pk-status">No 2027 events found yet.</p>';
    list.innerHTML = html;
    setText('prCount', state.events.length + ' events · ' + open.length + ' open · ' + done.length + ' completed');
  }

  function renderAll() {
    renderAuth();
    updateSummary();
    renderEvents();
    renderLeaderboard();
  }

  /* ---------- actions ---------- */
  function findSelect(id) {
    var list = $('prEvents');
    if (!list) return null;
    var nodes = list.querySelectorAll('select[data-pick-event]');
    for (var i = 0; i < nodes.length; i++) if (nodes[i].getAttribute('data-pick-event') === id) return nodes[i];
    return null;
  }
  function findLockButton(id) {
    var list = $('prEvents');
    if (!list) return null;
    var nodes = list.querySelectorAll('button[data-lock-event]');
    for (var i = 0; i < nodes.length; i++) if (nodes[i].getAttribute('data-lock-event') === id) return nodes[i];
    return null;
  }
  function findFeedback(id) {
    var list = $('prEvents');
    if (!list) return null;
    var nodes = list.querySelectorAll('[data-feedback]');
    for (var i = 0; i < nodes.length; i++) if (nodes[i].getAttribute('data-feedback') === id) return nodes[i];
    return null;
  }
  function resetLockButtons() {
    var list = $('prEvents');
    if (!list) return;
    var nodes = list.querySelectorAll('button[data-lock-event]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = 'Lock pick';
      nodes[i].classList.remove('is-armed');
    }
  }

  async function lockPick(id, pick) {
    if (!state.session || !state.user) { setMsg('Sign in first.'); return; }
    state.busyEvent = id;
    state.pendingLock = '';
    setMsg('');
    renderEvents();
    try {
      await rest('/rest/v1/predictions', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ user_id: state.user.id, event_id: id, pick: pick })
      });
      state.picks[id] = pick;
      delete state.selected[id];
      state.busyEvent = '';
      setMsg('Pick locked: ' + pick + '. It cannot be changed.');
      renderAll();
      loadLeaderboard();
    } catch (err) {
      state.busyEvent = '';
      if (err.status === 409) {
        setMsg('You already locked a pick for this event.');
        try { await loadPicks(state.session); } catch (e) { /* keep current state */ }
      } else if (err.status === 401 || err.status === 403) {
        setMsg('This pick was rejected. The event may be closed, or you may have already locked a pick.');
      } else {
        setMsg('Could not lock pick: ' + (err.message || 'request failed'));
      }
      renderAll();
    }
  }

  function wire() {
    var google = $('prGoogle'), epic = $('prEpic'), out = $('prSignOut'), refresh = $('prRefresh');
    if (google) google.addEventListener('click', function () { startSignIn(GOOGLE_PROVIDER); });
    if (epic) epic.addEventListener('click', function () { startSignIn(EPIC_PROVIDER); });
    if (out) out.addEventListener('click', signOut);
    if (refresh) refresh.addEventListener('click', function () { setMsg(''); loadLeaderboard(); });

    var list = $('prEvents');
    if (list) {
      list.addEventListener('change', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute || !t.getAttribute('data-pick-event')) return;
        var id = t.getAttribute('data-pick-event');
        state.selected[id] = t.value;
        if (state.pendingLock === id) {
          state.pendingLock = '';
          resetLockButtons();
        }
        var fb = findFeedback(id);
        if (fb) fb.textContent = t.value ? 'Not locked yet. Click Lock pick to make it final.' : 'Choose a team, then lock the pick.';
      });
      list.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button[data-lock-event]') : null;
        if (!btn) return;
        var id = btn.getAttribute('data-lock-event');
        var ev = findEvent(id);
        if (!ev || !isOpen(ev)) return;
        var sel = findSelect(id);
        var pick = sel ? String(sel.value || '').trim() : '';
        if (!pick) {
          setMsg('Choose a team first.');
          if (sel) sel.focus();
          return;
        }
        if (state.pendingLock !== id) {
          resetLockButtons();
          state.pendingLock = id;
          btn.textContent = 'Click again to lock';
          btn.classList.add('is-armed');
          setMsg('Click again to lock this pick. You cannot change it later.');
          return;
        }
        lockPick(id, pick);
      });
    }
  }

  async function init() {
    wire();
    renderAuth();
    renderLeaderboard();
    await loadEvents();
    if (configured()) {
      try {
        var session = await handleAuthCallback();
        if (!session) session = await restoreSession();
        if (session) {
          state.session = session;
          state.user = session.user || await apiFetch('/auth/v1/user', { token: session.access_token });
          await upsertProfile(session);
          await loadPicks(session);
        }
      } catch (err) {
        setAuthMsg(err.message || 'Sign-in failed.');
      }
    }
    renderAll();
    if (configured()) loadLeaderboard();
  }

  window.RTPPredict = {
    getState: function () {
      return {
        events: state.events.length,
        open: state.events.filter(isOpen).length,
        completed: state.events.filter(function (e) { return e.completed; }).length,
        picks: Object.keys(state.picks).length,
        signedIn: !!(state.session && state.user),
        leaderboard: state.leaderboard.length,
        configured: configured(),
        loadingEvents: state.loadingEvents,
        eventsError: state.eventsError
      };
    },
    refreshLeaderboard: loadLeaderboard
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
