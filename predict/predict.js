/* Road To Pro — 2027 Season Predictor.
   Players fill out the whole tournament bracket before the event starts. The
   whole bracket locks at the event start time. Picks are stored in Supabase
   and are insert-only. The page never calls an update or delete endpoint.
   The database also blocks changes with RLS, revoked grants and a trigger. */
(function () {
  'use strict';

  var CFG = window.RTP_PREDICT_CONFIG || {};
  var SUPABASE_URL = String(CFG.supabaseUrl || '').replace(/\/+$/, '');
  var SUPABASE_KEY = String(CFG.supabaseAnonKey || '');
  var GOOGLE_PROVIDER = String(CFG.googleProvider || 'google');
  var SESSION_KEY = 'rtp-predict-session-v1';
  var PKCE_KEY = 'rtp-predict-pkce-v1';
  var DRAFTS_KEY = 'rtp-predict-drafts-v1';
  var SEASON = '2027';
  var POINTS = 1;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var state = {
    events: [],
    eventsById: {},
    fixtures: [],
    fixtureMap: {},
    fixturesByEvent: {},
    picks: {},
    drafts: {},
    pendingLockEvent: '',
    busyEvent: '',
    session: null,
    user: null,
    leaderboard: [],
    lbError: '',
    loadingEvents: true,
    eventsError: '',
    fixturesError: '',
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
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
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
  function fmtDateTime(value) {
    var d = new Date(value);
    if (isNaN(d.getTime())) return '';
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() +
      ' · ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ' UTC';
  }

  /* ---------- Supabase REST + auth ---------- */
  async function apiFetch(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ apikey: SUPABASE_KEY }, opts.headers || {});
    if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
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

  /* ---------- local drafts ---------- */
  function safeKey(k) { return k !== '__proto__' && k !== 'constructor' && k !== 'prototype'; }

  function readDrafts() {
    var out = {};
    try {
      var raw = JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}');
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        Object.keys(raw).forEach(function (k) {
          if (!safeKey(k)) return;
          var v = raw[k];
          if (typeof v === 'string' && v.trim() && v.length <= 120 && k.length <= 180) out[k] = v.trim();
        });
      }
    } catch (e) { /* storage blocked or bad JSON */ }
    return out;
  }
  function writeDrafts() {
    try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(state.drafts)); } catch (e) { /* storage blocked */ }
  }
  function cleanDrafts() {
    var changed = false;
    Object.keys(state.drafts).forEach(function (fid) {
      var f = state.fixtureMap[fid];
      if (!f || state.picks[fid] || (state.drafts[fid] !== f.teamA && state.drafts[fid] !== f.teamB)) {
        delete state.drafts[fid];
        changed = true;
      }
    });
    if (changed) writeDrafts();
  }

  async function loadPicks(session) {
    if (!session || !session.user) { state.picks = {}; return; }
    var uid = encodeURIComponent(session.user.id);
    var rows = await rest('/rest/v1/predict_picks?select=fixture_id,pick,created_at&user_id=eq.' + uid + '&order=created_at.asc', { method: 'GET' });
    var map = {};
    (Array.isArray(rows) ? rows : []).forEach(function (r) {
      if (r && r.fixture_id && r.pick) map[String(r.fixture_id)] = String(r.pick);
    });
    state.picks = map;
    cleanDrafts();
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
    state.drafts = {};
    state.pendingLockEvent = '';
    state.busyEvent = '';
    state.authMsg = '';
    state.msg = '';
    clearStoredSession();
    writeDrafts();
    if (old && configured()) {
      try { await apiFetch('/auth/v1/logout', { method: 'POST', token: old.access_token }); } catch (e) { /* session is already gone locally */ }
    }
    renderAll();
    loadLeaderboard();
  }

  /* ---------- events + fixtures ---------- */
  function isEventOpen(ev) { return !!ev && !ev.completed && ev.startAt > Date.now(); }
  function findEvent(id) {
    for (var i = 0; i < state.events.length; i++) if (state.events[i].id === id) return state.events[i];
    return null;
  }
  function fixturesForEvent(id) { return state.fixturesByEvent[id] || []; }
  function findFixture(id) { return state.fixtureMap[id] || null; }
  function isFixtureSettled(f) { return !!(f && f.winner); }

  function setFixtures(rows) {
    var byEvent = {}, flat = [], map = {};
    (Array.isArray(rows) ? rows : []).forEach(function (r) {
      if (!r || !r.fixture_id || !r.event_id) return;
      var eventId = String(r.event_id);
      if (!state.eventsById[eventId]) return;
      var starts = Date.parse(r.starts_at || '') || 0;
      var f = {
        id: String(r.fixture_id),
        eventId: eventId,
        stage: String(r.stage || ''),
        name: String(r.name || 'Fixture'),
        matchType: String(r.match_type || ''),
        startsAtRaw: String(r.starts_at || ''),
        startsAt: starts,
        teamA: String(r.team_a || ''),
        teamB: String(r.team_b || ''),
        winner: r.winner ? String(r.winner) : '',
        sortOrder: Number(r.sort_order) || 0
      };
      if (!f.teamA || !f.teamB) return;
      flat.push(f);
      map[f.id] = f;
      if (!byEvent[eventId]) byEvent[eventId] = [];
      byEvent[eventId].push(f);
    });
    Object.keys(byEvent).forEach(function (eventId) {
      byEvent[eventId].sort(function (a, b) {
        return a.sortOrder - b.sortOrder || a.startsAt - b.startsAt || a.name.localeCompare(b.name);
      });
    });
    state.fixtures = flat;
    state.fixtureMap = map;
    state.fixturesByEvent = byEvent;
    cleanDrafts();
  }

  async function loadEvents() {
    state.loadingEvents = true;
    state.eventsError = '';
    state.fixturesError = '';
    renderEvents();
    try {
      var res = await fetch('/assets/tournaments.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var data = await res.json();
      var raw = (data && data.events) || [];
      var y27 = raw.filter(function (e) { return e && String(e.season) === SEASON; });
      state.events = y27.map(function (e) {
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
          startAt: startAt,
          completed: completed
        };
      });
      state.events.sort(function (a, b) {
        return (a.startAt || 0) - (b.startAt || 0) || a.name.localeCompare(b.name);
      });
      state.eventsById = {};
      state.events.forEach(function (e) { state.eventsById[e.id] = e; });

      if (configured()) {
        try {
          var rows = await rest('/rest/v1/predict_fixtures?select=fixture_id,event_id,stage,name,match_type,starts_at,team_a,team_b,winner,sort_order&order=starts_at.asc,sort_order.asc', { method: 'GET' });
          setFixtures(rows);
        } catch (err) {
          setFixtures([]);
          state.fixturesError = 'Could not load fixtures: ' + (err.message || 'request failed') + '. If this is a new setup, run supabase/schema.sql in Supabase and sync the fixtures.';
        }
      } else {
        setFixtures([]);
      }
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
    var google = $('prGoogle'), out = $('prSignOut');
    if (!ok) {
      setText('prAuthTitle', 'Sign-in is not set up yet');
      setText('prAuthText', 'Add your Supabase project URL and anon key to assets/predict-config.js to turn on Google sign-in.');
      if (google) google.hidden = true;
      if (out) out.hidden = true;
    } else if (signed) {
      setText('prAuthTitle', 'Signed in as ' + displayName(state.user));
      setText('prAuthText', 'Your locked brackets are saved to your account. Sign in on another device to see them.');
      if (google) google.hidden = true;
      if (out) out.hidden = false;
    } else {
      setText('prAuthTitle', 'Sign in to play');
      setText('prAuthText', 'Sign in with Google to fill out whole tournament brackets and join the leaderboard.');
      if (google) google.hidden = false;
      if (out) out.hidden = true;
    }
    if (google) google.disabled = !!state.authBusy;
    setText('prAuthMsg', state.authMsg || '');
  }

  function openFixtureCount() {
    var count = 0;
    state.fixtures.forEach(function (f) {
      var ev = state.eventsById[f.eventId];
      if (ev && isEventOpen(ev) && !f.winner) count++;
    });
    return count;
  }
  function settledFixtureCount() {
    var count = 0;
    state.fixtures.forEach(function (f) { if (f.winner) count++; });
    return count;
  }

  function ownScore() {
    var picks = 0, correct = 0, settled = 0;
    state.fixtures.forEach(function (f) {
      var pick = state.picks[f.id];
      if (!pick) return;
      picks++;
      if (f.winner) {
        settled++;
        if (pick === f.winner) correct++;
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
    var openFixtures = openFixtureCount();
    var line;
    if (state.loadingEvents) line = 'Loading 2027 events…';
    else if (state.eventsError) line = 'Could not load the 2027 events.';
    else if (!configured()) line = 'Sign-in is not set up yet.';
    else if (!state.session) line = 'Sign in to lock brackets. ' + openFixtures + ' fixture' + (openFixtures === 1 ? '' : 's') + ' open now.';
    else if (!s.picks) line = 'No locked brackets yet. Fill out every fixture in an open tournament, then lock the bracket.';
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
      wrap.innerHTML = '<p class="pr-empty">No locked brackets yet. Sign in, fill out a whole tournament bracket and lock it to join the leaderboard.</p>';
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

  function teamClass(f, team, pick, draft) {
    var cls = 'pr-team';
    if (f.winner === team) cls += ' is-winner';
    if (pick === team) cls += pick && f.winner && pick !== f.winner ? ' is-miss' : ' is-picked';
    else if (draft === team) cls += ' is-selected';
    return cls;
  }

  function fixtureRowHTML(f, ev) {
    var eventOpen = isEventOpen(ev);
    var signed = !!(state.session && state.user);
    var pick = state.picks[f.id] || '';
    var draft = !pick && eventOpen && signed ? (state.drafts[f.id] || '') : '';
    var canPick = eventOpen && signed && !pick;
    var teamsHTML;

    if (canPick) {
      var teamButton = function (team) {
        var selected = draft === team;
        return '<button type="button" class="rd-btn ghost pr-team-btn' + (selected ? ' is-selected' : '') + '" ' +
          'data-select-fixture="' + esc(f.id) + '" data-select-team="' + esc(team) + '" aria-pressed="' + (selected ? 'true' : 'false') + '">' +
          esc(team) + '</button>';
      };
      teamsHTML = teamButton(f.teamA) + '<span class="pr-vs">vs</span>' + teamButton(f.teamB);
    } else {
      teamsHTML = '<span class="' + teamClass(f, f.teamA, pick, draft) + '">' + esc(f.teamA) + '</span>' +
        '<span class="pr-vs">vs</span>' +
        '<span class="' + teamClass(f, f.teamB, pick, draft) + '">' + esc(f.teamB) + '</span>';
    }

    var result = '';
    if (pick) {
      if (f.winner) {
        var ok = pick === f.winner;
        result = '<p class="pk-feedback ' + (ok ? 'pk-fb-ok' : 'pk-fb-miss') + '">Your pick: ' + esc(pick) + ' · ' +
          (ok ? 'Correct +' + POINTS : 'Missed · 0 points' + (f.winner ? ' · Winner: ' + esc(f.winner) : '')) + '</p>';
      } else {
        result = '<p class="pr-fixture-result"><span class="pr-lock-badge">Locked</span> ' + esc(pick) + '</p>';
      }
    } else if (f.winner) {
      result = '<p class="pr-fixture-result">Winner: <b>' + esc(f.winner) + '</b> · No pick entered.</p>';
    } else if (!eventOpen) {
      result = '<p class="pr-fixture-result">Picks closed — the tournament has started.</p>';
    } else if (!signed) {
      result = '<p class="pr-fixture-result">Sign in to pick this fixture.</p>';
    } else if (draft) {
      result = '<p class="pr-fixture-result">Selected: <b>' + esc(draft) + '</b> · Not locked yet.</p>';
    } else {
      result = '<p class="pr-fixture-result">Pick a winner.</p>';
    }

    var meta = [];
    if (f.matchType) meta.push(f.matchType);
    var when = fmtDateTime(f.startsAtRaw);
    if (when) meta.push(when);

    return '<div class="pr-fixture' + (f.winner ? ' is-done' : '') + '" data-fixture="' + esc(f.id) + '">' +
      '<div class="pr-fixture-top"><span class="pr-fixture-name">' + esc(f.name || 'Fixture') + '</span>' +
      (meta.length ? '<span class="pr-fixture-meta">' + esc(meta.join(' · ')) + '</span>' : '') + '</div>' +
      '<div class="pr-fixture-teams">' + teamsHTML + '</div>' +
      result +
      '</div>';
  }

  function fixturesHTML(ev) {
    var list = fixturesForEvent(ev.id);
    if (!list.length) {
      return '<p class="pk-note pr-no-fixtures">Fixtures are not published yet. The full bracket opens for picks when the schedule is added.</p>';
    }
    var html = '<div class="pr-fixtures">';
    var curStage = null;
    list.forEach(function (f) {
      if (f.stage !== curStage) {
        curStage = f.stage;
        html += '<div class="pr-stage">' + esc(curStage || 'Fixtures') + '</div>';
      }
      html += fixtureRowHTML(f, ev);
    });
    html += '</div>';
    return html;
  }

  function eventActionsHTML(ev, fixtures) {
    if (ev.completed) return '';
    var open = isEventOpen(ev);
    var signed = !!(state.session && state.user);
    if (!fixtures.length) {
      if (!open) return '<p class="pk-note">Picks closed — this tournament has started.</p>';
      return '<p class="pk-note">Fixtures are not published yet. Check back when the bracket is out.</p>';
    }
    var pickedCount = fixtures.filter(function (f) { return !!state.picks[f.id]; }).length;
    if (pickedCount > 0) {
      return '<div class="pr-locked"><span class="pr-lock-badge">Bracket locked</span><b>' +
        pickedCount + ' of ' + fixtures.length + ' fixtures picked</b>' +
        '<p>Your bracket is final. It cannot be changed.</p></div>';
    }
    if (!open) return '<p class="pk-note">Picks closed — this tournament has started.</p>';
    if (!signed) {
      return '<p class="pr-signin-note">Sign in to fill out the whole bracket and lock it before the tournament starts.</p>';
    }
    var selectedCount = fixtures.filter(function (f) { return !!state.drafts[f.id]; }).length;
    var armed = state.pendingLockEvent === ev.id;
    var busy = state.busyEvent === ev.id;
    var ready = selectedCount === fixtures.length;
    var btnText = busy ? 'Locking…' : armed ? 'Click again to lock all ' + fixtures.length + ' picks' : 'Lock bracket';
    return '<div class="pr-bracket-actions">' +
      '<button type="button" class="rd-btn primary pr-lock-btn' + (armed ? ' is-armed' : '') + '" data-lock-event="' + esc(ev.id) + '"' + (busy ? ' disabled' : '') + '>' + esc(btnText) + '</button>' +
      '<p class="pk-feedback" data-event-feedback="' + esc(ev.id) + '">' + selectedCount + ' of ' + fixtures.length + ' fixtures picked.' +
      (ready ? ' Ready to lock.' : ' Pick a winner for every fixture.') + '</p>' +
      '</div>';
  }

  function eventCardHTML(ev) {
    var fs = fixturesForEvent(ev.id);
    var open = isEventOpen(ev);
    var status = ev.completed ? 'Completed' : open ? 'Open' : 'Locked';
    var stateClass = ev.completed || !open ? 'pk-state-done' : 'pk-state-up';
    var meta = esc(ev.region) + (ev.start ? ' · ' + esc(fmtDate(ev.start)) : '');
    var body = '';
    if (ev.completed && ev.champion) {
      body += '<p class="pk-champion"><span>Champion</span><b>' + esc(ev.champion) + '</b></p>';
    }
    body += fixturesHTML(ev);
    body += eventActionsHTML(ev, fs);
    return '<article class="pk-card pr-card ' + (ev.completed ? 'is-done' : 'is-upcoming') + '" data-event="' + esc(ev.id) + '">' +
      '<div class="pk-cardtop">' +
      '<span class="pk-badge">' + esc(ev.typeLabel) + '</span>' +
      '<span class="pk-meta">' + meta + '</span>' +
      '<span class="pk-state ' + stateClass + '">' + status + '</span>' +
      '</div>' +
      '<h3 class="pk-name"><a href="/tournament?id=' + encodeURIComponent(ev.id) + '">' + esc(ev.name) + '</a></h3>' +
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
    var open = state.events.filter(isEventOpen);
    var closed = state.events.filter(function (e) { return !e.completed && !isEventOpen(e); });
    var done = state.events.filter(function (e) { return e.completed; });
    var html = '';
    if (state.fixturesError) {
      html += '<div class="pk-error pr-fixtures-error"><p>' + esc(state.fixturesError) + '</p></div>';
    }
    if (open.length) html += sectionHTML('Open for picks', open, 'Fill out every fixture before the tournament starts. The whole bracket locks at tournament start.');
    if (closed.length) html += sectionHTML('Picks closed', closed, 'These tournaments have started. Picks are closed.');
    if (done.length) html += sectionHTML('Completed', done, 'Official fixture results from the 2027 season.');
    if (!html) html = '<p class="pk-status">No 2027 events found yet.</p>';
    list.innerHTML = html;
    var openFixtures = openFixtureCount();
    var settledFixtures = settledFixtureCount();
    setText('prCount', state.events.length + ' tournaments · ' + openFixtures + ' fixtures open · ' + settledFixtures + ' fixtures settled');
  }

  function renderAll() {
    renderAuth();
    updateSummary();
    renderEvents();
    renderLeaderboard();
  }

  /* ---------- actions ---------- */
  async function lockBracket(eventId) {
    if (!state.session || !state.user) { setMsg('Sign in first.'); return; }
    var ev = findEvent(eventId);
    if (!ev || !isEventOpen(ev)) { setMsg('Picks are closed for this tournament.'); return; }
    var fs = fixturesForEvent(eventId);
    if (!fs.length) return;
    var rows = [];
    var missing = 0;
    fs.forEach(function (f) {
      var team = state.drafts[f.id] || '';
      if (!team) { missing++; return; }
      rows.push({ user_id: state.user.id, fixture_id: f.id, pick: team });
    });
    if (missing || rows.length !== fs.length) {
      setMsg('Pick a winner for every fixture first. ' + missing + ' fixture' + (missing === 1 ? ' is' : 's are') + ' still open.');
      state.pendingLockEvent = '';
      renderEvents();
      return;
    }
    state.busyEvent = eventId;
    state.pendingLockEvent = '';
    setMsg('');
    renderEvents();
    try {
      await rest('/rest/v1/predict_picks', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(rows)
      });
      rows.forEach(function (r) {
        state.picks[r.fixture_id] = r.pick;
        delete state.drafts[r.fixture_id];
      });
      writeDrafts();
      state.busyEvent = '';
      setMsg('Bracket locked: ' + rows.length + ' picks for ' + ev.name + '. They cannot be changed.');
      renderAll();
      loadLeaderboard();
    } catch (err) {
      state.busyEvent = '';
      if (err.status === 409) {
        setMsg('Some picks for this tournament are already locked.');
        try { await loadPicks(state.session); } catch (e) { /* keep current state */ }
      } else if (err.status === 401 || err.status === 403) {
        setMsg('This bracket was rejected. The tournament may have started, or the picks are not valid.');
      } else {
        setMsg('Could not lock the bracket: ' + (err.message || 'request failed'));
      }
      renderAll();
    }
  }

  function wire() {
    var google = $('prGoogle'), out = $('prSignOut'), refresh = $('prRefresh');
    if (google) google.addEventListener('click', function () { startSignIn(GOOGLE_PROVIDER); });
    if (out) out.addEventListener('click', signOut);
    if (refresh) refresh.addEventListener('click', function () { setMsg(''); loadLeaderboard(); });

    var list = $('prEvents');
    if (list) {
      list.addEventListener('click', function (e) {
        var selectBtn = e.target && e.target.closest ? e.target.closest('button[data-select-fixture]') : null;
        if (selectBtn) {
          if (!state.session || !state.user) { setMsg('Sign in first.'); return; }
          var fid = selectBtn.getAttribute('data-select-fixture');
          var team = selectBtn.getAttribute('data-select-team');
          var f = findFixture(fid);
          var ev = f ? findEvent(f.eventId) : null;
          if (!f || !ev || !isEventOpen(ev) || state.picks[fid]) return;
          if (team !== f.teamA && team !== f.teamB) return;
          state.drafts[fid] = team;
          if (state.pendingLockEvent) state.pendingLockEvent = '';
          writeDrafts();
          setMsg('');
          renderEvents();
          return;
        }

        var lockBtn = e.target && e.target.closest ? e.target.closest('button[data-lock-event]') : null;
        if (!lockBtn) return;
        var eventId = lockBtn.getAttribute('data-lock-event');
        var event = findEvent(eventId);
        if (!event || !isEventOpen(event)) return;
        var fixtures = fixturesForEvent(eventId);
        if (!fixtures.length) return;
        var missing = fixtures.filter(function (fx) { return !state.drafts[fx.id]; });
        if (missing.length) {
          state.pendingLockEvent = '';
          setMsg('Pick a winner for all ' + fixtures.length + ' fixtures first. ' + missing.length + ' fixture' + (missing.length === 1 ? ' is' : 's are') + ' still open.');
          renderEvents();
          return;
        }
        if (state.pendingLockEvent !== eventId) {
          state.pendingLockEvent = eventId;
          setMsg('Click again to lock all ' + fixtures.length + ' picks for ' + event.name + '. You cannot change them later.');
          renderEvents();
          return;
        }
        lockBracket(eventId);
      });
    }
  }

  async function init() {
    state.drafts = readDrafts();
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
        open: state.events.filter(isEventOpen).length,
        completed: state.events.filter(function (e) { return e.completed; }).length,
        fixtures: state.fixtures.length,
        openFixtures: openFixtureCount(),
        settledFixtures: settledFixtureCount(),
        picks: Object.keys(state.picks).length,
        drafts: Object.keys(state.drafts).length,
        signedIn: !!(state.session && state.user),
        leaderboard: state.leaderboard.length,
        configured: configured(),
        loadingEvents: state.loadingEvents,
        eventsError: state.eventsError,
        fixturesError: state.fixturesError
      };
    },
    refreshLeaderboard: loadLeaderboard
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
