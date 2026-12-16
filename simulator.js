/* Bracket simulator. Runs the rest of a bracket 1,000 times.
   Data: assets/tournaments.js (events and results), assets/pro-players.js
   (ratings), and the public BLAST bracket API. When the API cannot be
   reached, the bracket is rebuilt from the bundled event data. It never
   writes real results. */
(function () {
  'use strict';

  var RUNS = 1000;
  var API = 'https://api.blast.tv/v2/games/rl/tournaments/';
  var TOP = 12;
  var FETCH_TIMEOUT = 8000;
  /* Ratings are 0-100 overalls. A 24-point gap gives about a 90% map chance;
     the clamp stops extreme gaps from making a series certain. */
  var OVR_SCALE = 24;
  var MAP_MIN = 0.05;
  var MAP_MAX = 0.95;
  var state = {
    events: [],
    allEvents: [],
    event: null,
    stages: [],
    stageIndex: 0,
    mode: 'now',
    model: null,
    rows: [],
    sample: null,
    sampleMode: '',
    showAll: false,
    loading: false,
    error: '',
    source: '',
    token: 0,
    cache: {},
    allTeams: []
  };

  function $(sel) { return document.querySelector(sel); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { return Number(v) || 0; }
  function fmtPct(v) { return (Math.round(v * 10) / 10).toFixed(1) + '%'; }
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .replace(/(esports|esport|gaming|club)$/g, '');
  }
  function shortOf(name) {
    var words = String(name || '?').trim().split(/\s+/);
    if (words.length > 1) return words.map(function (w) { return w.charAt(0); }).join('').slice(0, 3).toUpperCase();
    return String(name || '?').slice(0, 3).toUpperCase();
  }
  function teamHref(name) { return '/team?name=' + encodeURIComponent(name); }
  function teamObj(name) {
    var t = window.TEAM_BY_NAME && window.TEAM_BY_NAME.get(name);
    return t || { name: name, short: shortOf(name), real: true };
  }
  function crest(name, size) {
    try {
      return window.crestSvg ? window.crestSvg(teamObj(name), size || 24) : '';
    } catch (e) { return ''; }
  }

  /* ---------- ratings ---------- */
  var RATINGS = {};
  var RATING_CACHE = {};
  (function buildRatings() {
    var players = window.PRO_PLAYERS || {};
    var byTeam = {};
    Object.keys(players).forEach(function (key) {
      var p = players[key];
      if (!p || !p.team || p.ovr == null) return;
      var k = norm(p.team);
      if (!k) return;
      (byTeam[k] = byTeam[k] || []).push(Number(p.ovr));
    });
    Object.keys(byTeam).forEach(function (k) {
      var list = byTeam[k].filter(function (v) { return isFinite(v); }).sort(function (a, b) { return b - a; });
      if (!list.length) return;
      var top = list.slice(0, 3);
      RATINGS[k] = top.reduce(function (s, v) { return s + v; }, 0) / top.length;
    });
  })();

  function ratingFor(name) {
    var key = norm(name);
    if (!key) return null;
    if (Object.prototype.hasOwnProperty.call(RATING_CACHE, key)) return RATING_CACHE[key];
    var found = null;
    if (Object.prototype.hasOwnProperty.call(RATINGS, key)) found = RATINGS[key];
    if (found == null) {
      var keys = Object.keys(RATINGS);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (k.length >= 4 && key.indexOf(k) !== -1) { found = RATINGS[k]; break; }
        if (key.length >= 4 && k.indexOf(key) !== -1) { found = RATINGS[k]; break; }
      }
    }
    RATING_CACHE[key] = found;
    return found;
  }

  /* Chance that team A wins one map. OVR gap -> logistic curve. */
  function gameProb(a, b) {
    var ra = ratingFor(a), rb = ratingFor(b);
    if (ra == null || rb == null) return 0.5;
    var p = 1 / (1 + Math.pow(10, (rb - ra) / OVR_SCALE));
    return Math.max(MAP_MIN, Math.min(MAP_MAX, p));
  }

  /* ---------- bundled bracket fallback ---------- */
  /* The bundled event database stores each match as one row (a, b, sa, sb,
     winner) and has no bracket links. Rebuild the links from the results: the
     team in slot A or B of a match normally arrives from its nearest earlier
     match in the same stage (as the winner, or the loser on a lower-bracket
     drop). Group and Swiss tables are left alone: they are not knockouts. */
  function isTableStage(label) {
    return /^group\b|^swiss/i.test(String(label || '').trim());
  }

  function stageRank(label) {
    if (isTableStage(label)) return 0;
    if (/playoff|grand final|single elim|double elim|^bracket$/i.test(String(label || '').trim())) return 2;
    return 1;
  }

  function hasBundledMatches(ev) {
    return !!(ev && Array.isArray(ev.matches) && ev.matches.some(function (m) {
      return m && m.stage && m.a && m.b;
    }));
  }

  function bundledStages(ev) {
    var rows = hasBundledMatches(ev) ? ev.matches.filter(function (m) {
      return m && m.stage && m.a && m.b;
    }) : [];
    if (!rows.length) return [];

    var byStage = {};
    var stageOrder = [];
    rows.forEach(function (m, i) {
      if (!byStage[m.stage]) { byStage[m.stage] = []; stageOrder.push(m.stage); }
      byStage[m.stage].push({ m: m, i: i });
    });

    var stages = [];
    stageOrder.forEach(function (stageName, si) {
      var list = byStage[stageName].slice().sort(function (x, y) {
        var ax = String(x.m.at || x.m.date || '');
        var ay = String(y.m.at || y.m.date || '');
        return ax.localeCompare(ay) || x.i - y.i;
      });
      var table = isTableStage(stageName);
      var nodes = list.map(function (row, i) {
        var m = row.m;
        var won = (m.winner === 'a' || m.winner === 'b') ? m.winner : '';
        var done = !!won && m.sa != null && m.sb != null;
        return {
          uuid: 'b' + si + ':' + i,
          name: m.name || ('Match ' + (i + 1)),
          type: m.type || 'BO5',
          teamA: { name: m.a },
          teamB: { name: m.b },
          teamAScore: m.sa,
          teamBScore: m.sb,
          winner: won,
          isCompleted: done,
          isLive: !done
        };
      });

      if (!table) {
        var usedW = {}, usedL = {};
        nodes.forEach(function (node, i) {
          ['A', 'B'].forEach(function (slot) {
            var team = slot === 'A' ? node.teamA.name : node.teamB.name;
            for (var j = i - 1; j >= 0; j--) {
              var prev = nodes[j];
              if (!prev.isCompleted) continue;
              var inA = prev.teamA.name === team;
              var inB = prev.teamB.name === team;
              if (!inA && !inB) continue;
              var prevWon = (prev.winner === 'a' && inA) || (prev.winner === 'b' && inB);
              var edge = { seriesUUID: node.uuid, bracketPosition: slot === 'A' ? 'POSITION_A' : 'POSITION_B' };
              if (prevWon && !usedW[j]) {
                usedW[j] = 1;
                prev.winnerGoesTo = prev.winnerGoesTo || edge;
                return;
              }
              if (!prevWon && !usedL[j]) {
                usedL[j] = 1;
                prev.loserGoesTo = prev.loserGoesTo || edge;
                return;
              }
            }
          });
        });
      }

      /* Group and Swiss tables have no single winner to advance, so they are
         left out of the simulator's stage list. Only knockout stages are
         offered; every bundled event has at least one. */
      if (!table && nodes.length) {
        stages.push({ label: stageName, matches: nodes, _rank: stageRank(stageName) });
      }
    });

    /* Knockout stages sorted so the main playoff bracket comes last (the
       default selection). Array.sort is stable, so original order is kept
       inside each rank. */
    stages.sort(function (a, b) { return a._rank - b._rank; });
    stages.forEach(function (s) { delete s._rank; });
    return stages;
  }

  /* ---------- bracket graph ---------- */
  function buildModel(stage) {
    var matches = (stage.matches || []).slice().sort(function (a, b) {
      return num(a.index) - num(b.index);
    });
    var byId = {};
    var incoming = {};
    matches.forEach(function (m) {
      byId[m.uuid] = m;
      incoming[m.uuid] = [];
    });
    matches.forEach(function (m) {
      [['W', m.winnerGoesTo], ['L', m.loserGoesTo]].forEach(function (pair) {
        var edge = pair[1];
        if (!edge || !byId[edge.seriesUUID]) return;
        var slot = edge.bracketPosition === 'POSITION_A' ? 'A' : 'B';
        incoming[edge.seriesUUID].push({ from: m.uuid, kind: pair[0], slot: slot });
      });
    });

    var indeg = {};
    matches.forEach(function (m) { indeg[m.uuid] = incoming[m.uuid].length; });
    var queue = matches.filter(function (m) { return !indeg[m.uuid]; });
    var order = [];
    var left = matches.length;
    while (queue.length && left > 0) {
      var m = queue.shift();
      order.push(m);
      left--;
      matches.forEach(function (target) {
        var hit = incoming[target.uuid].some(function (e) { return e.from === m.uuid; });
        if (!hit) return;
        indeg[target.uuid]--;
        if (!indeg[target.uuid]) queue.push(target);
      });
    }
    // A malformed edge can leave a cycle; keep the rest in source order so the
    // page still shows something instead of an empty bracket.
    if (order.length < matches.length) {
      matches.forEach(function (m) {
        if (order.indexOf(m) === -1) order.push(m);
      });
    }

    // The true final is the last match with no winner edge. A third-place match
    // also has no winner edge, so prefer a final fed by two winners.
    var final = null;
    var bestFinal = -1;
    order.forEach(function (m) {
      if (m.winnerGoesTo) return;
      var winnersIn = (incoming[m.uuid] || []).filter(function (e) { return e.kind === 'W'; }).length;
      var score = winnersIn * 1000 + order.indexOf(m);
      if (score > bestFinal) { bestFinal = score; final = m; }
    });
    if (!final) final = order[order.length - 1] || null;

    var teams = [];
    var seen = {};
    matches.forEach(function (m) {
      [m.teamA, m.teamB].forEach(function (t) {
        if (!t || !t.name) return;
        var key = norm(t.name);
        if (!key || seen[key]) return;
        seen[key] = 1;
        teams.push(t.name);
      });
    });

    return {
      stage: stage,
      label: stage.label || stage.tournamentName || 'Bracket',
      matches: matches,
      byId: byId,
      incoming: incoming,
      order: order,
      final: final,
      teams: teams
    };
  }

  function playSeries(pA, bestOf, startA, startB) {
    var need = Math.ceil(bestOf / 2);
    var a = Math.max(0, Math.min(need - 1, startA || 0));
    var b = Math.max(0, Math.min(need - 1, startB || 0));
    var guard = 0;
    while (a < need && b < need && guard++ < 40) {
      if (Math.random() < pA) a++; else b++;
    }
    return { a: a, b: b, winner: a > b ? 'A' : 'B' };
  }

  function simulateOnce(model, mode) {
    var winners = {};
    var teams = {};
    var scores = {};
    var simulated = {};

    model.order.forEach(function (m) {
      var inc = model.incoming[m.uuid] || [];
      var a = m.teamA ? m.teamA.name : null;
      var b = m.teamB ? m.teamB.name : null;

      if (mode === 'start') {
        inc.forEach(function (e) {
          if (e.slot === 'A') a = null; else b = null;
        });
      }
      inc.forEach(function (e) {
        var w = winners[e.from];
        var src = teams[e.from];
        if (!w || !src) return;
        // A winner edge takes the winner; a loser edge takes the other team.
        var name = e.kind === 'L'
          ? (w === 'A' ? src.B : src.A)
          : (w === 'A' ? src.A : src.B);
        if (!name) return;
        if (e.slot === 'A') a = name; else b = name;
      });

      teams[m.uuid] = { A: a, B: b };

      if (mode === 'now' && m.isCompleted) {
        var realWin = (m.winner === 'a' || m.winner === 'b')
          ? m.winner.toUpperCase()
          : (num(m.teamAScore) > num(m.teamBScore) ? 'A' : 'B');
        winners[m.uuid] = realWin;
        scores[m.uuid] = { a: num(m.teamAScore), b: num(m.teamBScore) };
        return;
      }
      if (!a || !b) {
        winners[m.uuid] = null;
        scores[m.uuid] = { a: 0, b: 0 };
        return;
      }

      var bo = parseInt(String(m.type || 'BO5').replace(/\D/g, ''), 10);
      if (!bo || bo < 3) bo = 5;
      var startA = 0, startB = 0;
      if (mode === 'now' && m.isLive) {
        startA = num(m.teamAScore);
        startB = num(m.teamBScore);
        var need = Math.ceil(bo / 2);
        if (startA >= need || startB >= need) {
          // The live feed sometimes fills the score before the completed flag.
          winners[m.uuid] = startA > startB ? 'A' : 'B';
          scores[m.uuid] = { a: startA, b: startB };
          return;
        }
      }
      var result = playSeries(gameProb(a, b), bo, startA, startB);
      scores[m.uuid] = { a: result.a, b: result.b };
      winners[m.uuid] = result.winner;
      simulated[m.uuid] = true;
    });

    var champ = null;
    var final = model.final;
    if (final) {
      var w = winners[final.uuid];
      var t = teams[final.uuid];
      if (w && t) champ = w === 'A' ? t.A : t.B;
    }
    return {
      champion: champ,
      winners: winners,
      teams: teams,
      scores: scores,
      simulated: simulated
    };
  }

  function simulateMany(model, mode) {
    var counts = {};
    var sample = null;
    for (var i = 0; i < RUNS; i++) {
      var r = simulateOnce(model, mode);
      if (i === 0) sample = r;
      if (r.champion) counts[r.champion] = (counts[r.champion] || 0) + 1;
    }
    var rows = model.teams.map(function (name) {
      var n = counts[name] || 0;
      return { name: name, count: n, pct: n / RUNS * 100, rating: ratingFor(name) };
    }).sort(function (a, b) {
      return b.count - a.count || a.name.localeCompare(b.name);
    });
    return { rows: rows, sample: sample };
  }

  /* ---------- render ---------- */
  function teamLine(name, win) {
    return '<span class="' + (win ? 'win' : 'lose') + '">' + esc(name) + '</span>';
  }

  function renderOdds() {
    var host = $('#simOdds');
    var rows = state.rows;
    if (!host) return;
    if (!rows.length) {
      host.innerHTML = '<li class="sim-note" style="padding:14px 16px">No teams found in this bracket.</li>';
      return;
    }
    var show = state.showAll ? rows : rows.slice(0, TOP);
    host.innerHTML = show.map(function (r, i) {
      var noRatings = r.rating == null ? ' <span class="sim-badge">No ratings</span>' : '';
      return '<li class="sim-orow">' +
        '<span class="sim-rank">' + (i + 1) + '</span>' +
        '<span class="sim-crest">' + crest(r.name, 24) + '</span>' +
        '<span class="sim-name"><a href="' + esc(teamHref(r.name)) + '">' + esc(r.name) + '</a>' + noRatings + '</span>' +
        '<span class="sim-bar"><i style="width:' + Math.max(0, Math.min(100, r.pct)).toFixed(1) + '%"></i></span>' +
        '<b class="sim-pct">' + fmtPct(r.pct) + '</b>' +
        '</li>';
    }).join('');
    var all = $('#simShowAll');
    if (all) {
      all.hidden = rows.length <= TOP;
      all.textContent = state.showAll ? 'Show top ' + TOP : 'Show all ' + rows.length + ' teams';
    }
  }

  function renderSample() {
    var finalHost = $('#simFinal');
    var host = $('#simSample');
    var meta = $('#simSampleMeta');
    var model = state.model;
    var sample = state.sample;
    if (!finalHost || !host || !model || !sample) return;
    var final = model.final;
    var finalTeams = final ? sample.teams[final.uuid] : null;
    var finalWin = final ? sample.winners[final.uuid] : null;
    var finalScore = final ? (sample.scores[final.uuid] || { a: 0, b: 0 }) : null;
    var champion = sample.champion;

    if (!final || !finalTeams || !finalTeams.A || !finalTeams.B) {
      finalHost.innerHTML = '<p class="sim-note">The final teams are not known yet, so no sample final can be shown.</p>';
    } else {
      var real = state.sampleMode === 'now' && final.isCompleted;
      finalHost.innerHTML = '<div class="sim-final-row">' +
        '<span class="sim-final-label">' + esc(final.name || 'Final') + '</span>' +
        '<span class="sim-final-teams">' +
          '<span class="sim-final-crest">' + crest(finalTeams.A, 22) + '</span>' +
          teamLine(finalTeams.A, finalWin === 'A') +
          '<span class="sim-final-score">' + finalScore.a + '–' + finalScore.b + '</span>' +
          teamLine(finalTeams.B, finalWin === 'B') +
          '<span class="sim-final-crest">' + crest(finalTeams.B, 22) + '</span>' +
        '</span>' +
        '<span class="sim-real' + (real ? '' : ' sim-simmed') + '">' + (real ? 'real result' : 'simulated') + '</span>' +
        '</div>';
    }
    if (meta) meta.textContent = champion ? 'Champion: ' + champion : 'No champion in this run.';

    var rows = [];
    model.order.forEach(function (m) {
      if (final && m.uuid === final.uuid) return;
      var t = sample.teams[m.uuid];
      if (!t || !t.A || !t.B) return;
      var w = sample.winners[m.uuid];
      var sc = sample.scores[m.uuid] || { a: 0, b: 0 };
      var isReal = state.sampleMode === 'now' && m.isCompleted;
      rows.push('<li class="sim-srow">' +
        '<span class="sim-round">' + esc(m.name || 'Match') + '</span>' +
        '<span class="sim-teams">' + teamLine(t.A, w === 'A') + '<span class="sc">' + sc.a + '–' + sc.b + '</span>' + teamLine(t.B, w === 'B') + '</span>' +
        '<span class="sim-real' + (isReal ? '' : ' sim-simmed') + '">' + (isReal ? 'real' : 'sim') + '</span>' +
        '</li>');
    });
    host.innerHTML = rows.length ? rows.join('') : '<li class="sim-note" style="padding:12px 16px">No earlier matches to show.</li>';
  }

  function renderStatus() {
    var el = $('#simStatus');
    if (!el) return;
    if (state.loading) { el.textContent = 'Loading the bracket…'; return; }
    if (state.error) { el.textContent = 'Bracket unavailable.'; return; }
    var model = state.model;
    if (!model) { el.textContent = 'Pick an event to start.'; return; }
    var left = model.matches.filter(function (m) { return !m.isCompleted; }).length;
    var bits = [
      '<b>' + model.matches.length + '</b> matches',
      '<b>' + left + '</b> left',
      esc(model.label)
    ];
    if (state.mode === 'start') bits.push('every match replayed');
    else if (!left) bits.push('<span class="sim-warn">all matches are complete — try “The start” to replay the bracket</span>');
    if (state.mode === 'now' && left) bits.push('completed results stay · live series continue from the current score');
    el.innerHTML = bits.join(' · ');
  }

  function renderRuns() {
    var el = $('#simRuns');
    if (!el) return;
    var mode = state.sampleMode === 'start' ? 'from the start' : 'from now';
    el.textContent = RUNS.toLocaleString('en-US') + ' runs · ' + mode;
  }

  function renderKpis() {
    var el = $('#simKpiMatches');
    if (el) el.textContent = state.model ? String(state.model.matches.length) : '–';
  }

  function renderAll() {
    if (!state.model || !state.rows.length) {
      $('#simResults').hidden = true;
      return;
    }
    $('#simResults').hidden = false;
    renderOdds();
    renderSample();
    renderRuns();
    renderKpis();
    renderStatus();
  }

  /* ---------- running ---------- */
  function run() {
    if (!state.model) return;
    var out = simulateMany(state.model, state.mode);
    state.rows = out.rows;
    state.sample = out.sample;
    state.sampleMode = state.mode;
    state.showAll = false;
    renderAll();
  }

  function setMode(mode, rerun) {
    state.mode = mode === 'start' ? 'start' : 'now';
    document.querySelectorAll('#simModes button').forEach(function (b) {
      var on = b.getAttribute('data-mode') === state.mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    renderStatus();
    if (rerun && state.model) run();
  }

  /* ---------- loading ---------- */
  function setSourceNote(message) {
    var el = $('#simSourceNote');
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
  }

  function showError(message) {
    state.error = message || 'The bracket data did not load.';
    state.model = null;
    state.rows = [];
    state.sample = null;
    state.loading = false;
    state.source = '';
    setSourceNote('');
    $('#simResults').hidden = true;
    $('#simError').hidden = false;
    var title = $('#simErrorTitle');
    if (title) title.textContent = 'Could not load this bracket';
    var retry = $('#simRetry');
    if (retry) retry.hidden = false;
    $('#simErrorText').textContent = state.error;
    $('#simStatus').textContent = 'Bracket unavailable.';
    var runBtn = $('#simRun');
    if (runBtn) { runBtn.disabled = false; runBtn.textContent = 'Run 1,000 simulations'; }
    var stageWrap = $('#simStageWrap');
    if (stageWrap) stageWrap.hidden = true;
    var kpi = $('#simKpiMatches');
    if (kpi) kpi.textContent = '–';
    setupFallback();
    $('#simFallback').hidden = false;
  }

  /* An event can exist before its bracket is published (e.g. the 2027 Club
     League Opens). Say that clearly instead of showing a fetch error. */
  function showUnpublished() {
    state.error = '';
    state.model = null;
    state.rows = [];
    state.sample = null;
    state.loading = false;
    state.source = '';
    state.stages = [];
    setSourceNote('');
    $('#simResults').hidden = true;
    $('#simError').hidden = false;
    var title = $('#simErrorTitle');
    if (title) title.textContent = 'No bracket published yet';
    var retry = $('#simRetry');
    if (retry) retry.hidden = true;
    $('#simErrorText').textContent = 'This event has no published bracket or matches yet. The organizer has not released the seeds or format. You can still simulate one series between any two teams below.';
    $('#simStatus').textContent = 'No bracket published yet.';
    var runBtn = $('#simRun');
    if (runBtn) { runBtn.disabled = true; runBtn.textContent = 'Run 1,000 simulations'; }
    var stageWrap = $('#simStageWrap');
    if (stageWrap) stageWrap.hidden = true;
    var kpi = $('#simKpiMatches');
    if (kpi) kpi.textContent = '–';
    setupFallback();
    $('#simFallback').hidden = false;
  }

  function loadFromBundled(ev, reason) {
    var stages = bundledStages(ev);
    if (!stages.length) return false;
    state.source = 'bundled';
    state.loading = false;
    state.error = '';
    state.cache[ev.id] = { source: 'bundled', stages: stages };
    var runBtn = $('#simRun');
    if (runBtn) { runBtn.disabled = false; runBtn.textContent = 'Run 1,000 simulations'; }
    setSourceNote('The live BLAST bracket API is not available' + (reason ? ' (' + reason + ')' : '') +
      '. This bracket is rebuilt from the bundled Road To Pro event data. Real results stay in place; unplayed matches are simulated.');
    useStages(stages);
    return true;
  }

  function clearError() {
    state.error = '';
    setSourceNote('');
    $('#simError').hidden = true;
    $('#simFallback').hidden = true;
  }

  function useStages(stages) {
    state.stages = stages;
    state.stageIndex = stages.length - 1;
    var wrap = $('#simStageWrap');
    var sel = $('#simStage');
    if (!wrap || !sel) return;
    if (stages.length > 1) {
      wrap.hidden = false;
      sel.innerHTML = stages.map(function (s, i) {
        return '<option value="' + i + '">' + esc(s.label || s.tournamentName || ('Stage ' + (i + 1))) + '</option>';
      }).join('');
      sel.value = String(state.stageIndex);
    } else {
      wrap.hidden = true;
      sel.innerHTML = '';
    }
    useStage(state.stageIndex);
  }

  function useStage(index) {
    state.stageIndex = index;
    var stage = state.stages[index];
    if (!stage) { showError('No bracket stage found for this event.'); return; }
    state.model = buildModel(stage);
    state.showAll = false;
    state.error = '';
    $('#simError').hidden = true;
    $('#simFallback').hidden = true;
    var runBtn = $('#simRun');
    if (runBtn) { runBtn.disabled = false; runBtn.textContent = 'Run 1,000 simulations'; }
    if (!state.model.order.length || !state.model.final) {
      showError('This event has no playable bracket.');
      return;
    }
    run();
  }

  function loadStages(force) {
    var ev = state.event;
    if (!ev) return;
    var token = ++state.token;
    state.loading = true;
    state.error = '';
    state.source = '';
    state.stages = [];
    state.stageIndex = 0;
    state.model = null;
    state.rows = [];
    state.sample = null;
    setSourceNote('');
    var stageWrap = $('#simStageWrap');
    if (stageWrap) stageWrap.hidden = true;
    var stageSel = $('#simStage');
    if (stageSel) stageSel.innerHTML = '';
    $('#simError').hidden = true;
    $('#simFallback').hidden = true;
    $('#simResults').hidden = true;
    var src = $('#simSource');
    if (src) {
      var link = (typeof ev.source === 'string' && /^https?:\/\//i.test(ev.source))
        ? ev.source
        : 'https://rocketleague.blast.tv/tournaments/' + encodeURIComponent(ev.id);
      src.href = link;
      src.textContent = /liquipedia/i.test(link) ? 'Liquipedia ↗' : 'BLAST.tv ↗';
    }

    /* No matches in the bundled data means the bracket is not published yet.
       Do not call the API for nothing; say so and offer the series tool. */
    if (!hasBundledMatches(ev)) {
      state.loading = false;
      showUnpublished();
      return;
    }

    renderStatus();
    var runBtn = $('#simRun');
    if (runBtn) { runBtn.disabled = true; runBtn.textContent = 'Loading…'; }

    if (!force && state.cache[ev.id]) {
      state.loading = false;
      if (runBtn) { runBtn.disabled = false; runBtn.textContent = 'Run 1,000 simulations'; }
      var hit = state.cache[ev.id];
      state.source = hit.source;
      if (hit.source === 'bundled') {
        setSourceNote('The live BLAST bracket API is not available. This bracket is rebuilt from the bundled Road To Pro event data. Real results stay in place; unplayed matches are simulated.');
      }
      useStages(hit.stages);
      return;
    }

    var fetcher = window.fetch || fetch;
    var ctrl = window.AbortController ? new window.AbortController() : null;
    var timer = ctrl ? window.setTimeout(function () { ctrl.abort(); }, FETCH_TIMEOUT) : null;
    var opts = { cache: 'no-store' };
    if (ctrl) opts.signal = ctrl.signal;
    fetcher(API + encodeURIComponent(ev.id) + '/brackets', opts)
      .then(function (res) {
        if (timer) clearTimeout(timer);
        if (!res.ok) throw new Error('BLAST returned HTTP ' + res.status + '.');
        return res.json();
      })
      .then(function (data) {
        if (timer) clearTimeout(timer);
        if (token !== state.token) return;
        var stages = (Array.isArray(data) ? data : []).filter(function (s) {
          return s && s.matches && s.matches.length && s.matches.some(function (m) { return !m.winnerGoesTo; });
        });
        if (!stages.length) throw new Error('BLAST has no bracket for this event yet.');
        stages.sort(function (a, b) { return num(a.index) - num(b.index); });
        state.cache[ev.id] = { source: 'live', stages: stages };
        state.source = 'live';
        state.loading = false;
        if (runBtn) { runBtn.disabled = false; runBtn.textContent = 'Run 1,000 simulations'; }
        useStages(stages);
      })
      .catch(function (err) {
        if (timer) clearTimeout(timer);
        if (token !== state.token) return;
        var message = err && err.name === 'AbortError'
          ? 'BLAST took too long to answer.'
          : (err && err.message ? err.message : 'The BLAST bracket data did not load.');
        if (loadFromBundled(ev, message)) return;
        showError(message + ' No bundled bracket is available for this event.');
      });
  }

  /* ---------- events ---------- */
  function fillEvents() {
    var source = (window.RL_TOURNAMENTS && window.RL_TOURNAMENTS.events) || [];
    state.allEvents = source.filter(function (e) {
      return e && e.id;
    }).sort(function (a, b) {
      return String(b.start || '').localeCompare(String(a.start || '')) || String(a.name).localeCompare(String(b.name));
    });
    state.events = state.allEvents.filter(hasBundledMatches);
    var groups = {};
    state.allEvents.forEach(function (e) {
      var season = e.season || 'Other';
      (groups[season] = groups[season] || []).push(e);
    });
    var sel = $('#simEvent');
    if (!sel) return;
    var html = '';
    Object.keys(groups).sort(function (a, b) {
      return (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0);
    }).forEach(function (season) {
      html += '<optgroup label="' + esc(season) + '">';
      groups[season].forEach(function (e) {
        var ready = hasBundledMatches(e);
        html += '<option value="' + esc(e.id) + '"' + (ready ? '' : ' disabled') + '>' +
          esc(e.name) + (ready ? '' : ' — bracket not published yet') + '</option>';
      });
      html += '</optgroup>';
    });
    sel.innerHTML = html;

    var params = new URLSearchParams(window.location.search || '');
    var want = params.get('id');
    var wanted = want ? state.allEvents.filter(function (e) { return e.id === want; })[0] : null;
    var event = wanted ||
      state.events.filter(function (e) { return e.status === 'live'; })[0] ||
      state.events.filter(function (e) { return e.status === 'upcoming'; })[0] ||
      state.events[0];
    if (!event) { showError('No events were found in the tournament database.'); return; }
    sel.value = event.id;
    selectEvent(event, false);
  }

  function selectEvent(event, updateUrl) {
    state.event = event;
    state.model = null;
    state.rows = [];
    state.sample = null;
    state.showAll = false;
    state.source = '';
    state.mode = event.status === 'completed' ? 'start' : 'now';
    setMode(state.mode, false);
    if (updateUrl && window.history && history.replaceState) {
      history.replaceState(null, '', '/simulator?id=' + encodeURIComponent(event.id));
    }
    loadStages(false);
  }

  /* ---------- fallback series ---------- */
  function setupFallback() {
    var a = $('#simA'), b = $('#simB');
    if (!a || !b || a.options.length) return;
    var names = [];
    if (window.TEAM_BY_NAME) {
      window.TEAM_BY_NAME.forEach(function (t) { if (t && t.name) names.push(t.name); });
    }
    if (!names.length && state.event) {
      (state.event.teamList || []).forEach(function (t) { if (t && t.name) names.push(t.name); });
    }
    names = names.filter(function (n, i) { return names.indexOf(n) === i; }).sort(function (x, y) { return x.localeCompare(y); });
    if (names.length < 2 && state.event) {
      state.event.matches.forEach(function (m) {
        if (m.a) names.push(m.a);
        if (m.b) names.push(m.b);
      });
      names = names.filter(function (n, i) { return names.indexOf(n) === i; }).sort(function (x, y) { return x.localeCompare(y); });
    }
    var html = names.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('');
    a.innerHTML = html;
    b.innerHTML = html;
    if (names.length > 1) b.value = names[1];
    state.allTeams = names;
  }

  function runFallback() {
    var a = $('#simA'), b = $('#simB'), bestOf = $('#simBestOf'), out = $('#simFallbackOut');
    if (!a || !b || !out) return;
    var teamA = a.value, teamB = b.value;
    if (!teamA || !teamB || teamA === teamB) {
      out.textContent = 'Pick two different teams.';
      return;
    }
    var bo = parseInt(bestOf ? bestOf.value : '5', 10) || 5;
    var p = gameProb(teamA, teamB);
    var winsA = 0, winsB = 0;
    var scoreCounts = {};
    for (var i = 0; i < RUNS; i++) {
      var r = playSeries(p, bo, 0, 0);
      if (r.winner === 'A') winsA++; else winsB++;
      var key = r.a + '–' + r.b;
      scoreCounts[key] = (scoreCounts[key] || 0) + 1;
    }
    var scoreKeys = Object.keys(scoreCounts).sort(function (x, y) { return scoreCounts[y] - scoreCounts[x]; });
    var pa = winsA / RUNS * 100, pb = winsB / RUNS * 100;
    var ra = ratingFor(teamA), rb = ratingFor(teamB);
    var noA = ra == null, noB = rb == null;
    var ratings = (!noA && !noB)
      ? 'Top-3 OVR ratings: <b>' + (Math.round(ra * 10) / 10) + '</b> vs <b>' + (Math.round(rb * 10) / 10) + '</b>.'
      : '<span class="sim-badge">No ratings</span> for ' + esc([noA ? teamA : '', noB ? teamB : ''].filter(Boolean).join(' and ')) + ' — a 50/50 map chance is used.';
    out.innerHTML =
      '<div class="sim-fb-line"><b>' + esc(teamA) + '</b> wins ' + fmtPct(pa) + ' of ' + RUNS.toLocaleString('en-US') + ' Bo' + bo + ' series · <b>' + esc(teamB) + '</b> wins ' + fmtPct(pb) + '.</div>' +
      '<div class="sim-fb-maps">Chance to win one map: ' + esc(teamA) + ' ' + fmtPct(p * 100) + ' · ' + esc(teamB) + ' ' + fmtPct((1 - p) * 100) + '. ' + ratings + '</div>' +
      '<div class="sim-fb-scores"><span class="sim-fb-label">Most common series scores</span>' +
      scoreKeys.slice(0, 3).map(function (k) {
        return '<span class="sim-scoreline"><b>' + esc(k) + '</b> ' + fmtPct(scoreCounts[k] / RUNS * 100) + '</span>';
      }).join('') +
      '</div>' +
      '<div class="sim-fb-model">Model: map chance = 1 / (1 + 10^((OVR_B − OVR_A) / 24)), clamped to 5–95%. A series is played map by map until one team reaches ' + Math.ceil(bo / 2) + ' maps.</div>';
  }

  /* ---------- wiring ---------- */
  function wire() {
    var sel = $('#simEvent');
    if (sel) {
      sel.addEventListener('change', function () {
        var event = state.allEvents.filter(function (e) { return e.id === sel.value; })[0];
        if (event) selectEvent(event, true);
      });
    }
    var stageSel = $('#simStage');
    if (stageSel) {
      stageSel.addEventListener('change', function () {
        useStage(parseInt(stageSel.value, 10) || 0);
      });
    }
    document.querySelectorAll('#simModes button').forEach(function (b) {
      b.addEventListener('click', function () {
        setMode(b.getAttribute('data-mode'), true);
      });
    });
    var runBtn = $('#simRun');
    if (runBtn) runBtn.addEventListener('click', run);
    var retry = $('#simRetry');
    if (retry) retry.addEventListener('click', function () { if (state.event) loadStages(true); });
    var all = $('#simShowAll');
    if (all) {
      all.addEventListener('click', function () {
        state.showAll = !state.showAll;
        renderOdds();
      });
    }
    var fb = $('#simFallbackRun');
    if (fb) fb.addEventListener('click', runFallback);
  }

  // Expose the pure helpers so a test can check the graph without the page.
  window.RTP_SIM = {
    RUNS: RUNS,
    MAP: { min: MAP_MIN, max: MAP_MAX, scale: OVR_SCALE },
    buildModel: buildModel,
    bundledStages: bundledStages,
    simulateOnce: simulateOnce,
    simulateMany: simulateMany,
    gameProb: gameProb,
    ratingFor: ratingFor
  };

  wire();
  fillEvents();
})();
