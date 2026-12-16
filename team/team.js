/* Team page: one team, its roster, honours, seasons, head-to-head and results.
   All numbers come from window.TeamData. Nothing is estimated. */
(function () {
  'use strict';

  var DATA = window.TeamData || null;
  var $ = function (s) { return document.querySelector(s); };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var TYPE_ORDER = ['Open', 'Regional', 'Major', 'Worlds', 'Other'];
  var PAGE_URL = 'https://rl-career-mode.vercel.app';

  var state = {
    raw: '',
    resSeason: 'all',
    resType: 'all',
    resAll: false,
    evSeason: 'all',
    evType: 'all',
    evAll: false,
    h2hAll: false
  };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function has(v) { return typeof v === 'number' && isFinite(v); }
  function norm(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
  function initials(name) {
    var words = String(name || '?').replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean);
    return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
  }
  function teamObject(name) {
    if (window.TEAM_BY_NAME && window.TEAM_BY_NAME.get(name)) return window.TEAM_BY_NAME.get(name);
    return { name: name || 'Unknown team', short: initials(name), color: 'hsl(210 35% 42%)', real: true };
  }
  function crest(name, size) {
    try {
      return window.crestSvg ? window.crestSvg(teamObject(name), size || 20) : '';
    } catch (e) { return ''; }
  }
  function teamHref(name) {
    if (DATA && typeof DATA.href === 'function') {
      try {
        var href = DATA.href(name);
        if (href) return href;
      } catch (e) {}
    }
    return '/team?name=' + encodeURIComponent(name || '');
  }
  function eventHref(id) {
    return '/tournament?id=' + encodeURIComponent(id || '');
  }
  function playerHref(name) {
    return '/database?player=' + encodeURIComponent(name || '');
  }
  function followBtn(type, name, meta) {
    if (window.RTPFollow && typeof window.RTPFollow.buttonHtml === 'function') {
      try { return window.RTPFollow.buttonHtml(type, name, meta || {}); } catch (e) { /* use the fallback below */ }
    }
    var m = meta || {};
    return '<button type="button" class="rd-btn ghost rtp-followbtn" data-rtp-follow="' + esc(type) + '"' +
      ' data-rtp-name="' + esc(name) + '" data-rtp-team="' + esc(m.team || '') + '"' +
      ' data-rtp-country="' + esc(m.country || '') + '" aria-pressed="false">Follow</button>';
  }
  function dateOnly(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  }
  function fmtDate(v) {
    var d = dateOnly(v);
    if (!d) return '—';
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }
  function fmtTime(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
    } catch (e) {
      return fmtDate(v);
    }
  }
  function fmtWhen(m) {
    var t = fmtTime(m.at);
    return t || fmtDate(m.date);
  }
  function fmtScore(m) {
    var f = has(m.forScore) ? m.forScore : null;
    var a = has(m.againstScore) ? m.againstScore : null;
    if (f == null || a == null) {
      if (has(m.sa) && has(m.sb)) {
        if (m.side === 'b') { f = m.sb; a = m.sa; }
        else { f = m.sa; a = m.sb; }
      }
    }
    if (f == null || a == null) return '—';
    return f + '–' + a;
  }
  function resultOf(m) {
    if (m.result === 'W' || m.result === 'L' || m.result === 'D') return m.result;
    var f = has(m.forScore) ? m.forScore : null;
    var a = has(m.againstScore) ? m.againstScore : null;
    if (f == null || a == null) return '';
    if (f === a) return 'D';
    return f > a ? 'W' : 'L';
  }
  function resultClass(r) { return r === 'W' ? 'tm-win' : r === 'L' ? 'tm-loss' : r === 'D' ? 'tm-draw' : ''; }
  function num(v) { return has(v) ? String(v) : '—'; }
  function record(w, l) {
    if (!has(w) && !has(l)) return '—';
    return num(w) + '–' + num(l);
  }
  function gamesRecord(o) {
    var w = has(o.gamesW) ? o.gamesW : o.mapsW;
    var l = has(o.gamesL) ? o.gamesL : o.mapsL;
    return record(w, l);
  }
  function winPct(o) {
    if (has(o.winRate)) return o.winRate + '%';
    var total = (has(o.seriesW) ? o.seriesW : 0) + (has(o.seriesL) ? o.seriesL : 0);
    if (total > 0 && has(o.seriesW)) return Math.round(o.seriesW * 100 / total) + '%';
    return '—';
  }
  function streakHtml(st) {
    if (!st || (st.type !== 'W' && st.type !== 'L') || !has(st.n) || st.n <= 0) return '—';
    var text = st.n + ' series ' + (st.type === 'W' ? 'won' : 'lost') + ' in a row';
    return '<i class="tm-tag ' + (st.type === 'W' ? 'tm-win' : 'tm-loss') + '" title="' + esc(text) + '" aria-label="' + esc(text) + '">' + st.type + st.n + '</i>';
  }
  function typeOf(name) {
    if (DATA && typeof DATA.typeOf === 'function') return DATA.typeOf(name);
    var n = String(name || '');
    if (/world championship|\bworlds\b/i.test(n)) return 'Worlds';
    if (/\bmajor\b/i.test(n)) return 'Major';
    if (/\bopen\b/i.test(n)) return 'Open';
    if (/regional|\blcq\b|last chance|qualif|tiebreak/i.test(n)) return 'Regional';
    return 'Other';
  }
  function uniq(list) {
    var out = [], seen = {};
    list.forEach(function (v) {
      var k = norm(v);
      if (!k || seen[k]) return;
      seen[k] = true;
      out.push(String(v));
    });
    return out;
  }
  function typeList(types) {
    var present = {};
    types.forEach(function (t) { present[t] = true; });
    return TYPE_ORDER.filter(function (t) { return present[t]; });
  }

  /* Chips for a filter. scope is 'res' or 'ev', key is 'season' or 'type'. */
  function chips(scope, key, values, current) {
    var all = '<button type="button" class="tm-chip' + (current === 'all' ? ' on' : '') + '"' +
      ' data-scope="' + scope + '" data-key="' + key + '" data-value="all" aria-pressed="' + (current === 'all') + '">All</button>';
    return '<div class="tm-chips" role="group" aria-label="' + (key === 'season' ? 'Season' : 'Event type') + ' filter">' +
      all + values.map(function (v) {
        return '<button type="button" class="tm-chip' + (current === v ? ' on' : '') + '"' +
          ' data-scope="' + scope + '" data-key="' + key + '" data-value="' + esc(v) + '" aria-pressed="' + (current === v) + '">' + esc(v) + '</button>';
      }).join('') + '</div>';
  }

  function hero(d, raw) {
    var team = d.team || teamObject(d.name);
    var region = d.region || team.region || '';
    var aliases = (d.aliases || []).filter(function (a) { return norm(a) !== norm(d.name); }).slice(0, 4);
    var aliasUsed = raw && norm(raw) !== norm(d.name);
    var roster = d.roster || {};
    var players = Array.isArray(roster.players) ? roster.players.filter(Boolean) : [];
    var coach = roster.coach || '';
    var sub = roster.sub || '';
    var asOf = window.ROSTERS_AS_OF || '';
    var rosterHtml;
    if (!players.length && !coach && !sub) {
      rosterHtml = '<p class="tm-meta">Roster not published.</p>';
    } else {
      rosterHtml = '<div class="tm-roster" aria-label="Roster">' +
        players.map(function (p) {
          return '<a class="tm-player" href="' + esc(playerHref(p)) + '" title="Open ' + esc(p) + ' in the pro database">' + esc(p) + '</a>' +
            followBtn('player', p, { team: d.name });
        }).join('') +
        (coach ? '<span>Coach: ' + esc(coach) + '</span>' : '') +
        (sub ? '<span>Sub: ' + esc(sub) + '</span>' : '') +
        '</div>' + (asOf ? '<p class="tm-meta">Roster as of ' + esc(asOf) + '.</p>' : '');
    }
    var meta = [];
    if (aliasUsed) {
      meta.push('Also listed as ' + esc([raw].concat(aliases.filter(function (a) { return norm(a) !== norm(raw); })).join(', ')));
    } else if (aliases.length) {
      meta.push('Also listed as ' + esc(aliases.join(', ')));
    }
    return '<section class="tm-hero">' +
      '<div class="tm-crest">' + crest(team.name, 72) + '</div>' +
      '<div>' +
        '<h2 class="tm-name">' + esc(d.name) + '</h2>' +
        (meta.length ? '<div class="tm-meta">' + meta.join(' · ') + '</div>' : '') +
        '<div class="tm-tags">' + (region ? '<span class="tm-tag">' + esc(region) + '</span>' : '') + '</div>' +
        '<div class="tm-hero-actions">' +
          '<button type="button" class="tm-share" data-share>Share team</button>' +
          followBtn('team', d.name) +
          '<span class="tm-share-status" id="tmShareStatus" role="status" aria-live="polite"></span>' +
        '</div>' +
      '</div>' +
      '<div class="tm-roster-block"><div class="tm-meta">Roster</div>' + rosterHtml + '</div>' +
      '</section>';
  }

  function kpis(d) {
    var s = d.summary || {};
    var form = Array.isArray(s.last5) ? s.last5.filter(function (r) { return r === 'W' || r === 'L' || r === 'D'; }) : [];
    var formHtml = form.length ? form.map(function (r) {
      return '<i class="tm-tag ' + resultClass(r) + '">' + r + '</i>';
    }).join('') : '—';
    return '<section class="tm-kpis" aria-label="Team record">' +
      '<div class="tm-kpi"><b>' + num(s.events != null ? s.events : (d.events || []).length) + '</b><span>Events</span></div>' +
      '<div class="tm-kpi"><b>' + record(s.seriesW, s.seriesL) + '</b><span>Series W–L</span></div>' +
      '<div class="tm-kpi"><b>' + gamesRecord(s) + '</b><span>Games W–L</span></div>' +
      '<div class="tm-kpi"><b>' + winPct(s) + '</b><span>Win %</span></div>' +
      '<div class="tm-kpi"><b>' + streakHtml(s.streak) + '</b><span>Streak</span></div>' +
      '<div class="tm-kpi"><b>' + formHtml + '</b><span>Last 5</span></div>' +
      '</section>';
  }

  function nextCard(d) {
    var live = d.live || null;
    var m = live || d.next || null;
    if (!m) return '';
    var aName = m.a || '';
    var bName = m.b || '';
    var round = m.name || m.stage || '';
    var score = '';
    if (live && has(m.sa) && has(m.sb)) score = m.sa + ' – ' + m.sb;
    var eventLink = m.eventId
      ? '<a href="' + esc(eventHref(m.eventId)) + '">' + esc(m.eventName || 'Event') + '</a>'
      : esc(m.eventName || 'Event');
    var when = live ? '' : fmtWhen(m);
    return '<section class="tm-next' + (live ? ' live' : '') + '" aria-label="' + (live ? 'Live match' : 'Next match') + '">' +
      '<div class="tm-next-label">' + (live ? 'Live now' : 'Next match') + '</div>' +
      '<div class="tm-next-teams">' +
        '<a href="' + esc(teamHref(aName)) + '">' + crest(aName, 22) + '<strong>' + esc(aName || 'TBD') + '</strong></a>' +
        (score ? '<b class="tm-score">' + esc(score) + '</b>' : '<span class="tm-score">vs</span>') +
        '<a href="' + esc(teamHref(bName)) + '">' + crest(bName, 22) + '<strong>' + esc(bName || 'TBD') + '</strong></a>' +
      '</div>' +
      '<div class="tm-next-meta">' + eventLink +
        (round ? ' · ' + esc(round) : '') +
        (when ? ' · ' + esc(when) : '') +
      '</div>' +
      '</section>';
  }

  function honoursCard(d) {
    var h = d.honours || {};
    var list = Array.isArray(h.list) ? h.list : [];
    var shown = list.slice(0, 6);
    var body = shown.length ? '<ul class="tm-honour-list">' + shown.map(function (o) {
      var label = o.eventName;
      var row = o.eventId ? '<a href="' + esc(eventHref(o.eventId)) + '">' + esc(label) + '</a>' : esc(label);
      var kind = o.kind === 'title' ? 'Champion' : 'Runner-up';
      return '<li>' +
        '<span class="tm-honour-kind ' + (o.kind === 'title' ? 'tm-win' : 'tm-second') + '">' + kind + '</span>' +
        row +
        '<span class="tm-meta">' + esc(o.season || '—') + (o.date ? ' · ' + esc(fmtDate(o.date)) : '') + '</span>' +
        '</li>';
    }).join('') + '</ul>' : '<p class="tm-empty">No titles or runner-up finishes in the archive.</p>';
    return '<section class="tm-card tm-honours" aria-label="Honours">' +
      '<h2>Honours</h2>' +
      '<div class="tm-honour-counts">' +
        '<div class="tm-kpi"><b>' + num(h.titles || 0) + '</b><span>Titles</span></div>' +
        '<div class="tm-kpi"><b>' + num(h.runnerUps || 0) + '</b><span>Runner-up</span></div>' +
        '<div class="tm-kpi"><b>' + num(h.finals || 0) + '</b><span>Finals</span></div>' +
      '</div>' +
      body +
      (list.length > 6 ? '<p class="tm-meta">Showing the 6 most recent of ' + list.length + ' finals.</p>' : '') +
      '</section>';
  }

  function seasonCard(d) {
    var seasons = Array.isArray(d.bySeason) ? d.bySeason : [];
    if (!seasons.length) {
      return '<section class="tm-card"><h2>By season</h2><p class="tm-empty">No seasons in the database for this team.</p></section>';
    }
    var body = seasons.map(function (s) {
      return '<tr class="tm-row">' +
        '<td>' + esc(s.season || '—') + '</td>' +
        '<td>' + num(s.events) + '</td>' +
        '<td>' + record(s.seriesW, s.seriesL) + '</td>' +
        '<td>' + gamesRecord(s) + '</td>' +
        '<td>' + winPct(s) + '</td>' +
        '<td>' + streakHtml(s.streak) + '</td>' +
        '<td>' + esc(s.best || '—') + '</td>' +
        '</tr>';
    }).join('');
    return '<section class="tm-card"><h2>By season</h2>' +
      '<table class="tm-seasons" aria-label="Record by season">' +
      '<thead><tr><th>Season</th><th>Events</th><th>Series W–L</th><th>Games W–L</th><th>Win %</th><th>Streak</th><th>Best finish</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table>' +
      '<p class="tm-meta">Series and win % count decided series only. Games W–L counts games in decided series. Streak is the latest run of series wins or losses in that season. Best finish uses a published champion, runner-up or placement, then the round the team went out in.</p>' +
      '</section>';
  }

  function versusCard(d) {
    var all = Array.isArray(d.versus) ? d.versus : [];
    if (!all.length) {
      return '<section class="tm-card"><h2>Head to head</h2><p class="tm-empty">No decided series against a known opponent yet.</p></section>';
    }
    var cap = state.h2hAll ? all.length : 8;
    var rows = all.map(function (v, idx) {
      var last = v.last || null;
      var lastHtml = '—';
      if (last) {
        var evName = last.eventName || 'Event';
        var ev = last.eventId ? '<a href="' + esc(eventHref(last.eventId)) + '">' + esc(evName) + '</a>' : esc(evName);
        lastHtml = ev + '<small>' + esc(fmtDate(last.date)) + ' · ' + esc(fmtScore(last)) + '</small>';
      }
      return '<tr class="tm-row" data-opp="' + esc(norm(v.opponent)) + '" data-idx="' + idx + '"' + (idx >= cap ? ' hidden' : '') + '>' +
        '<td><a href="' + esc(teamHref(v.opponent)) + '">' + esc(v.opponent) + '</a></td>' +
        '<td class="tm-score">' + v.w + '–' + v.l + '</td>' +
        '<td>' + ((v.gw - v.gl) > 0 ? '+' : '') + (v.gw - v.gl) + '</td>' +
        '<td class="tm-last">' + lastHtml + '</td>' +
        '</tr>';
    }).join('');
    return '<section class="tm-card tm-versus"><h2>Head to head</h2>' +
      '<label class="tm-filter-search"><span class="tm-sr">Search an opponent</span>' +
        '<input id="tmVersusSearch" type="search" placeholder="Search an opponent" autocomplete="off" />' +
      '</label>' +
      '<table class="tm-h2h" aria-label="Head to head">' +
      '<thead><tr><th>Opponent</th><th>Series</th><th>Game diff</th><th>Last meeting</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>' +
      '<p class="tm-meta" id="tmVersusCount">' + Math.min(cap, all.length) + ' of ' + all.length + ' opponents</p>' +
      (all.length > 8 ? '<button type="button" class="tm-more" data-showall="h2h">' + (state.h2hAll ? 'Show less' : 'Show all ' + all.length + ' opponents') + '</button>' : '') +
      '</section>';
  }

  function resultsCard(d) {
    var all = Array.isArray(d.recent) ? d.recent.slice() : (Array.isArray(d.matches) ? d.matches.filter(function (m) { return m.state === 'final'; }) : []);
    if (!all.length) {
      return '<section class="tm-card"><h2>Recent results</h2><p class="tm-empty">No finished matches for this team in the database.</p></section>';
    }
    var seasons = uniq(all.map(function (m) { return m.season; }));
    var types = typeList(uniq(all.map(function (m) { return m.eventType || typeOf(m.eventName); })));
    var filtered = all.filter(function (m) {
      if (state.resSeason !== 'all' && String(m.season) !== state.resSeason) return false;
      if (state.resType !== 'all' && (m.eventType || typeOf(m.eventName)) !== state.resType) return false;
      return true;
    });
    var rows = state.resAll ? filtered : filtered.slice(0, 25);
    var body = rows.map(function (m) {
      var result = resultOf(m);
      var cls = resultClass(result);
      var opponent = m.opponent || '';
      var event = m.eventId
        ? '<a href="' + esc(eventHref(m.eventId)) + '">' + esc(m.eventName || 'Event') + '</a>'
        : esc(m.eventName || '—');
      var dateCell = m.eventId
        ? '<a href="' + esc(eventHref(m.eventId)) + '">' + esc(fmtDate(m.date)) + '</a>'
        : esc(fmtDate(m.date));
      return '<tr class="tm-row ' + cls + '">' +
        '<td>' + dateCell + '</td>' +
        '<td>' + event + '</td>' +
        '<td>' + esc(m.name || m.stage || '—') + '</td>' +
        '<td>' + (opponent ? '<a href="' + esc(teamHref(opponent)) + '">' + esc(opponent) + '</a>' : '—') + '</td>' +
        '<td class="tm-score">' + esc(fmtScore(m)) + '</td>' +
        '<td><span class="tm-tag ' + cls + '">' + (result || '—') + '</span></td>' +
        '</tr>';
    }).join('');
    return '<section class="tm-card">' +
      '<div class="tm-card-head"><h2>Recent results</h2>' +
        '<span class="tm-count" id="tmResultsCount">' + rows.length + ' of ' + filtered.length + ' results</span></div>' +
      '<div class="tm-filters">' +
        chips('res', 'season', seasons, state.resSeason) +
        chips('res', 'type', types, state.resType) +
      '</div>' +
      (rows.length ? '<table class="tm-results" aria-label="Recent results">' +
        '<thead><tr><th>Date</th><th>Event</th><th>Round</th><th>Opponent</th><th>Score</th><th>Result</th></tr></thead>' +
        '<tbody>' + body + '</tbody></table>'
        : '<p class="tm-empty">No results match these filters.</p>') +
      (!state.resAll && filtered.length > 25 ? '<button type="button" class="tm-more" data-showall="results">Show all ' + filtered.length + '</button>' : '') +
      '</section>';
  }

  function eventsCard(d) {
    var all = (Array.isArray(d.events) ? d.events.slice() : []).sort(function (a, b) {
      return String(b.start || '').localeCompare(String(a.start || ''));
    });
    if (!all.length) {
      return '<section class="tm-card"><h2>Events</h2><p class="tm-empty">No events for this team in the database.</p></section>';
    }
    var seasons = uniq(all.map(function (e) { return e.season; }));
    var types = typeList(uniq(all.map(function (e) { return e.type || typeOf(e.name); })));
    var filtered = all.filter(function (e) {
      if (state.evSeason !== 'all' && String(e.season) !== state.evSeason) return false;
      if (state.evType !== 'all' && (e.type || typeOf(e.name)) !== state.evType) return false;
      return true;
    });
    var rows = state.evAll ? filtered : filtered.slice(0, 25);
    var body = rows.map(function (e) {
      var event = e.id
        ? '<a href="' + esc(eventHref(e.id)) + '">' + esc(e.name || 'Event') + '</a>'
        : esc(e.name || '—');
      var result = e.result || '';
      /* champion green, runner-up gold, every other finish grey */
      var cls = result === 'Champion' ? 'tm-win' : result === 'Runner-up' ? 'tm-second' : 'tm-place';
      var finish = result
        ? '<span class="tm-tag ' + cls + '">' + esc(result) + '</span>'
        : '—';
      return '<tr class="tm-row">' +
        '<td>' + esc(e.season || '—') + '</td>' +
        '<td>' + event + '</td>' +
        '<td>' + finish + '</td>' +
        '<td>' + record(e.seriesW, e.seriesL) + '</td>' +
        '<td>' + gamesRecord(e) + '</td>' +
        '<td>' + winPct(e) + '</td>' +
        '<td>' + streakHtml(e.streak) + '</td>' +
        '</tr>';
    }).join('');
    return '<section class="tm-card">' +
      '<div class="tm-card-head"><h2>Events</h2>' +
        '<span class="tm-count">' + rows.length + ' of ' + filtered.length + ' events</span></div>' +
      '<div class="tm-filters">' +
        chips('ev', 'season', seasons, state.evSeason) +
        chips('ev', 'type', types, state.evType) +
      '</div>' +
      (rows.length ? '<table class="tm-events" aria-label="Events">' +
        '<thead><tr><th>Season</th><th>Event</th><th>Result</th><th>Series W–L</th><th>Games W–L</th><th>Win %</th><th>Streak</th></tr></thead>' +
        '<tbody>' + body + '</tbody></table>'
        : '<p class="tm-empty">No events match these filters.</p>') +
      (!state.evAll && filtered.length > 25 ? '<button type="button" class="tm-more" data-showall="events">Show all ' + filtered.length + '</button>' : '') +
      '</section>';
  }

  function setMeta(attr, key, value) {
    var el = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', value);
  }

  function updateMeta(d) {
    var name = d && d.name ? d.name : '';
    if (!name) return resetMeta();
    var url = PAGE_URL + '/team?name=' + encodeURIComponent(name);
    var s = (d.summary || {});
    var bits = [];
    if (has(s.events)) bits.push(s.events + ' events');
    if (has(s.seriesW) && has(s.seriesL)) bits.push(s.seriesW + '–' + s.seriesL + ' series');
    if (has(s.gamesW) && has(s.gamesL)) bits.push(s.gamesW + '–' + s.gamesL + ' games');
    if (has(d.honours && d.honours.titles) && d.honours.titles) bits.push(d.honours.titles + (d.honours.titles === 1 ? ' title' : ' titles'));
    var desc = name + ' — roster, honours, season and event records, head-to-head and recent RLCS results on Road To Pro.' +
      (bits.length ? ' ' + bits.join(', ') + '.' : '');
    document.title = name + ' — Road To Pro';
    setMeta('property', 'og:title', name + ' — Road To Pro');
    setMeta('property', 'og:description', desc);
    setMeta('property', 'og:url', url);
    setMeta('name', 'twitter:title', name + ' — Road To Pro');
    setMeta('name', 'twitter:description', desc);
    setMeta('name', 'description', desc);
    var canonical = document.head.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', url);
    var h1 = $('.tm-head .page-title');
    if (h1) h1.textContent = name;
  }

  function resetMeta() {
    document.title = 'Teams — Road To Pro';
    var h1 = $('.tm-head .page-title');
    if (h1) h1.textContent = 'Team';
  }

  function renderTeam(raw) {
    var d = null;
    if (DATA && typeof DATA.resolve === 'function') {
      try { d = DATA.resolve(raw); } catch (e) {}
    }
    if (!d || (!d.team && !(Array.isArray(d.events) && d.events.length))) return renderUnknown(raw);
    state.raw = raw;
    updateMeta(d);
    var html = hero(d, raw) + kpis(d) + nextCard(d) + honoursCard(d) +
      '<div class="tm-split">' + seasonCard(d) + versusCard(d) + '</div>' +
      resultsCard(d) + eventsCard(d);
    $('#tmContent').innerHTML = html;
    if (window.RTPFollow && typeof window.RTPFollow.paint === 'function') window.RTPFollow.paint();
  }

  function renderUnknown(raw) {
    var name = String(raw || '').trim();
    if (!name) return renderPicker();
    state.raw = raw;
    document.title = name + ' — Road To Pro';
    var h1 = $('.tm-head .page-title');
    if (h1) h1.textContent = name;
    $('#tmContent').innerHTML = '<section class="tm-hero">' +
      '<div class="tm-crest">' + crest(name, 72) + '</div>' +
      '<div><h2 class="tm-name">' + esc(name) + '</h2>' +
      '<div class="tm-meta">Team details not found</div></div>' +
      '</section>' +
      '<p class="tm-empty">No matches in the database for this team. Check the spelling or search for another team.</p>';
  }

  function popularTeams() {
    var out = [], seen = {};
    function add(name, region) {
      if (!name) return;
      var team = window.TEAM_BY_NAME && window.TEAM_BY_NAME.get(name);
      var canonical = team ? team.name : name;
      if (seen[norm(canonical)]) return;
      seen[norm(canonical)] = true;
      out.push({ name: canonical, region: (team && team.region) || region || '' });
    }
    var events = (window.RL_TOURNAMENTS && window.RL_TOURNAMENTS.events) || [];
    events.slice().sort(function (a, b) { return String(b.start || '').localeCompare(String(a.start || '')); }).forEach(function (e) {
      if (out.length >= 16) return;
      if (e.status === 'live' || e.status === 'upcoming' || (e.start && Number(String(e.start).slice(0, 4)) >= new Date().getFullYear())) {
        (e.teamList || []).forEach(function (t) { if (out.length < 16) add(t && t.name, t && t.country); });
      }
    });
    if (out.length < 8) {
      (window.TEAMS || []).filter(function (t) { return t.real; }).forEach(function (t) { if (out.length < 16) add(t.name); });
    }
    return out.slice(0, 16);
  }

  function renderPicker() {
    resetMeta();
    var teams = popularTeams();
    var list = teams.length ? teams.map(function (t) {
      return '<a class="tm-tag" href="' + esc(teamHref(t.name)) + '">' + crest(t.name, 18) + '<span>' + esc(t.name) + '</span>' +
        (t.region ? '<small>' + esc(t.region) + '</small>' : '') + '</a>';
    }).join('') : '<p class="tm-empty">No teams are available.</p>';
    $('#tmContent').innerHTML = '<section class="tm-card"><h2 class="tm-name">Choose a team</h2>' +
      '<p class="tm-meta">Search for any team on the page, or pick one of the current teams.</p>' +
      '<div class="tm-tags">' + list + '</div></section>';
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(area);
        ok ? resolve() : reject(new Error('copy failed'));
      } catch (e) { reject(e); }
    });
  }

  function shareTeam() {
    var name = state.raw || '';
    var url = name ? PAGE_URL + '/team?name=' + encodeURIComponent(name) : window.location.href;
    var status = $('#tmShareStatus');
    function say(text) {
      if (!status) return;
      status.textContent = text;
      window.setTimeout(function () { if (status.textContent === text) status.textContent = ''; }, 4000);
    }
    if (navigator.share) {
      navigator.share({ title: (name || 'Team') + ' — Road To Pro', url: url }).catch(function () {});
      return;
    }
    copyText(url).then(function () { say('Link copied.'); }).catch(function () { say('Copy failed. Use the address bar.'); });
  }

  function setFilter(scope, key, value) {
    if (scope === 'res' && key === 'season') state.resSeason = value;
    if (scope === 'res' && key === 'type') state.resType = value;
    if (scope === 'ev' && key === 'season') state.evSeason = value;
    if (scope === 'ev' && key === 'type') state.evType = value;
  }

  function refocus(scope, key, value) {
    var sel = '[data-scope="' + scope + '"][data-key="' + key + '"][data-value="' + String(value).replace(/"/g, '\\"') + '"]';
    var el = null;
    try { el = document.querySelector(sel); } catch (e) {}
    if (el) el.focus();
  }

  function bindContent() {
    var root = $('#tmContent');
    if (!root) return;
    root.addEventListener('click', function (e) {
      var share = e.target.closest('[data-share]');
      if (share) { shareTeam(); return; }
      var chip = e.target.closest('[data-scope]');
      if (chip) {
        var scope = chip.getAttribute('data-scope');
        var key = chip.getAttribute('data-key');
        var value = chip.getAttribute('data-value');
        setFilter(scope, key, value);
        renderTeam(state.raw);
        refocus(scope, key, value);
        return;
      }
      var all = e.target.closest('[data-showall]');
      if (all) {
        var which = all.getAttribute('data-showall');
        if (which === 'results') state.resAll = !state.resAll;
        if (which === 'events') state.evAll = !state.evAll;
        if (which === 'h2h') state.h2hAll = !state.h2hAll;
        renderTeam(state.raw);
        var again = document.querySelector('[data-showall="' + which + '"]');
        if (again) again.focus();
      }
    });
    root.addEventListener('input', function (e) {
      if (!e.target || e.target.id !== 'tmVersusSearch') return;
      var q = norm(e.target.value);
      var rows = root.querySelectorAll('.tm-h2h tbody tr');
      var shown = 0;
      Array.prototype.forEach.call(rows, function (tr) {
        var idx = Number(tr.getAttribute('data-idx'));
        var hit = q ? (tr.getAttribute('data-opp') || '').indexOf(q) >= 0 : (state.h2hAll || idx < 8);
        tr.hidden = !hit;
        if (hit) shown++;
      });
      var count = document.getElementById('tmVersusCount');
      if (count) {
        count.textContent = q
          ? shown + ' matching opponent' + (shown === 1 ? '' : 's')
          : shown + ' of ' + rows.length + ' opponents';
      }
    });
  }

  function initSearch() {
    var form = $('#tmSearchForm');
    var input = $('#tmSearchInput');
    var box = $('#tmSuggest');
    if (!form || !input || !box) return;
    if (!DATA || typeof DATA.search !== 'function') {
      input.disabled = true;
      input.placeholder = 'Team search unavailable';
      return;
    }
    var active = -1;
    function close() {
      box.hidden = true;
      box.innerHTML = '';
      input.setAttribute('aria-expanded', 'false');
      active = -1;
    }
    function show() {
      var q = input.value.trim();
      if (!q) { close(); return; }
      var list = [];
      try { list = DATA.search(q, 8) || []; } catch (e) { list = []; }
      if (!list.length) {
        box.innerHTML = '<span class="tm-meta">No matching teams.</span>';
      } else {
        box.innerHTML = list.map(function (t) {
          return '<a href="' + esc(teamHref(t.name)) + '" role="option" aria-selected="false">' +
            crest(t.name, 18) + '<span>' + esc(t.name) + '</span>' +
            (t.region ? '<small>' + esc(t.region) + '</small>' : '') + '</a>';
        }).join('');
      }
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      active = -1;
    }
    input.addEventListener('input', show);
    input.addEventListener('focus', show);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { close(); return; }
      if (e.key === 'ArrowDown') {
        var first = box.querySelector('a');
        if (first) { e.preventDefault(); first.focus(); }
      }
    });
    box.addEventListener('keydown', function (e) {
      var links = Array.prototype.slice.call(box.querySelectorAll('a'));
      var at = links.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && at >= 0) {
        e.preventDefault();
        if (links[at + 1]) links[at + 1].focus();
      } else if (e.key === 'ArrowUp' && at >= 0) {
        e.preventDefault();
        if (links[at - 1]) links[at - 1].focus();
        else input.focus();
      } else if (e.key === 'Escape') {
        close();
        input.focus();
      }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (!q) { input.focus(); return; }
      var first = null;
      try { first = (DATA.search(q, 1) || [])[0]; } catch (err) {}
      window.location.href = first ? teamHref(first.name) : teamHref(q);
    });
    document.addEventListener('click', function (e) {
      if (!form.contains(e.target)) close();
    });
    box.addEventListener('click', function () { close(); });
  }

  function boot() {
    initSearch();
    bindContent();
    var raw = '';
    try { raw = new URLSearchParams(window.location.search).get('name') || ''; } catch (e) {}
    raw = raw.trim();
    if (!DATA) {
      document.title = 'Team — Road To Pro';
      $('#tmContent').innerHTML = '<div class="tm-empty"><h2 class="tm-name">Team data did not load</h2>' +
        '<p>The team database script is missing. Reload the page, or return to <a href="/tournaments">tournaments</a>.</p></div>';
      return;
    }
    if (!raw) renderPicker();
    else renderTeam(raw);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
