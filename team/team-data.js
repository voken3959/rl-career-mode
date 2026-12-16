/* Team page data: one place that joins the tournament archive to a team.
   It reads the globals that the page already loads and never invents a value. */
(function () {
  'use strict';

  function data() {
    return {
      tournaments: (window.RL_TOURNAMENTS && window.RL_TOURNAMENTS.events) || [],
      history: (window.RLCS_HISTORY && window.RLCS_HISTORY.events) || [],
      teams: window.TEAMS || [],
      byName: window.TEAM_BY_NAME || new Map()
    };
  }

  function clean(v) { return String(v == null ? '' : v).trim(); }
  function lower(v) { return clean(v).toLowerCase(); }
  function has(v) { return typeof v === 'number' && isFinite(v); }
  function dateOnly(v) {
    var m = /^(\d{4}-\d{2}-\d{2})/.exec(clean(v));
    return m ? m[1] : '';
  }
  function dateNumber(s) {
    var p = dateOnly(s).split('-');
    return p.length === 3 ? Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])) : NaN;
  }
  function localDateNumber(d) {
    if (!(d instanceof Date) || isNaN(d.getTime())) return NaN;
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function localKey(d) {
    if (!(d instanceof Date) || isNaN(d.getTime())) return '';
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function startTime(m) {
    if (!m) return NaN;
    if (m.at) {
      var t = new Date(m.at).getTime();
      if (!isNaN(t)) return t;
    }
    return dateNumber(m.date);
  }
  function startDateNumber(m) {
    if (!m) return NaN;
    if (m.at) {
      var d = new Date(m.at);
      if (!isNaN(d.getTime())) return localDateNumber(d);
    }
    return dateNumber(m.date);
  }
  function isPlaceholder(name) {
    var n = clean(name);
    return !n || /^(winner|loser)\s+from\b/i.test(n) || /^tbd$/i.test(n);
  }
  function decided(m) {
    if (!m || !has(m.sa) || !has(m.sb)) return false;
    return m.sa !== m.sb;
  }
  function winnerOf(m) {
    if (!decided(m)) return '';
    if (m.winner === 'a' || m.winner === 'b') return m.winner;
    return m.sa > m.sb ? 'a' : 'b';
  }

  // Same labels the tournaments table uses, so the two pages agree.
  function typeOf(name) {
    var n = String(name || '');
    if (/world championship|\bworlds\b/i.test(n)) return 'Worlds';
    if (/\bmajor\b/i.test(n)) return 'Major';
    if (/\bopen\b/i.test(n)) return 'Open';
    if (/regional|\blcq\b|last chance|qualif|tiebreak/i.test(n)) return 'Regional';
    return 'Other';
  }

  // A placement such as "3rd" or "5th-8th" becomes a sortable rank. Unknown -> null.
  function rankOfPlace(v) {
    var m = /(\d+)/.exec(clean(v));
    if (!m) return null;
    var n = Number(m[1]);
    return isFinite(n) && n > 0 ? n : null;
  }

  var NAME_INDEX = null, NAME_SOURCE = null;

  function nameIndex(map) {
    if (!map) return null;
    if (NAME_INDEX && NAME_SOURCE === map) return NAME_INDEX;
    var index = new Map();
    try {
      if (typeof map.forEach === 'function') {
        map.forEach(function (value, key) {
          var k = lower(key);
          if (k && !index.has(k)) index.set(k, value);
        });
      }
    } catch (e) {}
    NAME_INDEX = index;
    NAME_SOURCE = map;
    return index;
  }

  function mapLookup(map, name) {
    var n = clean(name);
    if (!n || !map) return null;
    try {
      if (typeof map.get === 'function') {
        if (map.has(n)) return map.get(n);
        var index = nameIndex(map);
        if (index && index.has(lower(n))) return index.get(lower(n));
      }
    } catch (e) {}
    return null;
  }

  function teamByNameOrSlug(value) {
    var d = data();
    var raw = clean(value);
    if (!raw) return null;
    var direct = mapLookup(d.byName, raw);
    if (direct) return direct;
    for (var i = 0; i < d.teams.length; i++) {
      if (lower(d.teams[i].slug) === lower(raw) || lower(d.teams[i].name) === lower(raw)) return d.teams[i];
    }
    return null;
  }

  function canonicalName(value, team) {
    var raw = clean(value);
    if (team && clean(team.name)) return clean(team.name);
    var direct = mapLookup(data().byName, raw);
    if (direct && clean(direct.name)) return clean(direct.name);
    return raw;
  }

  function slugOf(name) {
    return lower(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function aliasesFor(canonical, team, raw) {
    var d = data();
    var out = [], seen = {};
    function add(v) {
      var n = clean(v);
      if (!n) return;
      var k = lower(n);
      if (seen[k]) return;
      seen[k] = true;
      out.push(n);
    }
    add(raw);
    add(canonical);
    if (team) add(team.name);
    try {
      if (d.byName && typeof d.byName.forEach === 'function') {
        d.byName.forEach(function (value, key) {
          if (team && value === team) add(key);
        });
      }
    } catch (e) {}
    return out;
  }

  function eventList() {
    var d = data();
    return d.tournaments.concat(d.history);
  }

  // Latest run of the same result at the newest end of decided series.
  // Missing start times sort as oldest. Equal times keep their data order.
  function streakOf(list) {
    var out = { type: '', n: 0 };
    var decided = (list || []).filter(function (m) { return m && (m.result === 'W' || m.result === 'L'); });
    if (!decided.length) return out;
    var sorted = decided.map(function (m, i) { return { m: m, i: i }; }).sort(function (a, b) {
      var ta = startTime(a.m), tb = startTime(b.m);
      if (isNaN(ta) && isNaN(tb)) return a.i - b.i;
      if (isNaN(ta)) return -1;
      if (isNaN(tb)) return 1;
      if (ta !== tb) return ta - tb;
      return a.i - b.i;
    });
    out.type = sorted[sorted.length - 1].m.result;
    for (var j = sorted.length - 1; j >= 0; j--) {
      if (sorted[j].m.result !== out.type) break;
      out.n++;
    }
    return out;
  }

  function resolve(value) {
    var raw = clean(value);
    if (!raw) return null;
    var team = teamByNameOrSlug(raw);
    var canonical = canonicalName(raw, team);
    if (!canonical) return null;
    var aliases = aliasesFor(canonical, team, raw);
    var aliasSet = {};
    aliases.forEach(function (a) { aliasSet[lower(a)] = true; });
    function hasAlias(name) { return !!aliasSet[lower(name)]; }

    var events = [];
    var allMatches = [];
    var seriesW = 0, seriesL = 0, mapsW = 0, mapsL = 0;
    var titles = [], runnerUps = [], seasonMap = {}, versusMap = {};

    function eventStatus(ev) {
      var start = dateNumber(ev.start);
      var end = dateNumber(ev.end || ev.start);
      var today = localDateNumber(new Date());
      if (isNaN(start)) return 'completed';
      if (today < start) return 'upcoming';
      if (!isNaN(end) && today > end) return 'completed';
      return 'live';
    }

    eventList().forEach(function (ev) {
      if (!ev) return;
      var teamNames = (ev.teamList || []).map(function (t) { return t && t.name; });
      var placements = ev.placements || [];
      var standings = ev.standings || [];
      var inTeams = teamNames.some(hasAlias);
      var inPlacements = placements.some(function (p) { return p && hasAlias(p.team); });
      var inStandings = standings.some(function (s) {
        return s && (s.rows || []).some(function (r) { return r && hasAlias(r.team); });
      });
      var isChampion = hasAlias(ev.champion);
      var isRunnerUp = hasAlias(ev.runnerUp);
      var evMatches = [];

      (ev.matches || []).forEach(function (m) {
        if (!m || !clean(m.a) || !clean(m.b)) return;
        if (isPlaceholder(m.a) || isPlaceholder(m.b)) return;
        var aHit = hasAlias(m.a), bHit = hasAlias(m.b);
        if (!aHit && !bHit) return;
        var side = aHit ? 'a' : 'b';
        var opponentRaw = side === 'a' ? m.b : m.a;
        var opponent = canonicalName(opponentRaw, mapLookup(data().byName, opponentRaw)) || clean(opponentRaw);
        var forScore = has(m.sa) ? (side === 'a' ? m.sa : m.sb) : null;
        var against = has(m.sb) ? (side === 'a' ? m.sb : m.sa) : null;
        var win = winnerOf(m);
        var result = win ? (win === side ? 'W' : 'L') : (has(m.sa) && has(m.sb) && m.sa === m.sb ? 'D' : '');
        var st = 'scheduled';
        var atTime = m.at ? new Date(m.at).getTime() : NaN;
        if (result) st = 'final';
        else if (eventStatus(ev) === 'live' && !isNaN(atTime)) {
          var age = Date.now() - atTime;
          if (age >= 0 && age <= 3 * 60 * 60 * 1000) st = 'live';
        }
        var item = {
          eventId: ev.id || '',
          eventName: ev.name || '',
          season: ev.season || '',
          date: dateOnly(m.date || m.at),
          at: m.at || '',
          stage: m.stage || '',
          name: m.name || '',
          type: m.type || '',
          a: m.a || '',
          b: m.b || '',
          sa: has(m.sa) ? m.sa : null,
          sb: has(m.sb) ? m.sb : null,
          winner: m.winner === 'a' || m.winner === 'b' ? m.winner : '',
          side: side,
          opponent: opponent,
          forScore: forScore,
          againstScore: against,
          result: result,
          state: st,
          eventType: typeOf(ev.name),
          mid: m.mid || ''
        };
        evMatches.push(item);
        allMatches.push(item);
      });

      if (!inTeams && !inPlacements && !inStandings && !isChampion && !isRunnerUp && !evMatches.length) return;

      var place = '';
      for (var i = 0; i < placements.length; i++) {
        if (placements[i] && hasAlias(placements[i].team)) { place = clean(placements[i].place); break; }
      }
      var esW = 0, esL = 0, emW = 0, emL = 0;
      var evDecided = [];
      evMatches.forEach(function (m) {
        if (m.result === 'W' || m.result === 'L') evDecided.push(m);
        if (m.result !== 'W' && m.result !== 'L') return;
        if (m.result === 'W') esW++; else esL++;
        emW += has(m.forScore) ? m.forScore : 0;
        emL += has(m.againstScore) ? m.againstScore : 0;
        // Head to head uses the same decided matches as every other number on the page.
        var oppKey = lower(m.opponent);
        if (!oppKey) return;
        var vs = versusMap[oppKey] || (versusMap[oppKey] = {
          opponent: m.opponent, w: 0, l: 0, gw: 0, gl: 0, last: null
        });
        if (m.result === 'W') vs.w++; else vs.l++;
        if (has(m.forScore)) vs.gw += m.forScore;
        if (has(m.againstScore)) vs.gl += m.againstScore;
        var t = startTime(m);
        var lt = vs.last ? startTime(vs.last) : NaN;
        if (!vs.last || (isFinite(t) && (!isFinite(lt) || t > lt))) vs.last = m;
      });
      seriesW += esW; seriesL += esL; mapsW += emW; mapsL += emL;

      // A band comes from the published bracket: how far this team got.
      var band = null;
      try {
        if (window.RL_PLACEMENT && window.RL_PLACEMENT.ofEvent) {
          var pl = window.RL_PLACEMENT.ofEvent(ev);
          var bandNames = pl && pl.teams ? Object.keys(pl.teams) : [];
          for (var bi = 0; bi < bandNames.length; bi++) {
            if (hasAlias(bandNames[bi])) { band = pl.teams[bandNames[bi]]; break; }
          }
        }
      } catch (e) { /* no band: the page still works */ }

      // A finish comes from a published champion/runner-up or placement first,
      // then from the round the team went out in.
      var finishLabel = '', finishRank = null;
      if (isChampion) { finishLabel = 'Champion'; finishRank = 1; }
      else if (isRunnerUp) { finishLabel = 'Runner-up'; finishRank = 2; }
      else if (place) { finishLabel = place; finishRank = rankOfPlace(place); }
      else if (band && band.label) {
        finishLabel = band.label;
        finishRank = window.RL_PLACEMENT.bestPlace(band);
      }

      var honour = {
        eventId: ev.id || '',
        eventName: ev.name || '',
        season: ev.season || '',
        date: dateOnly(ev.start || ev.end),
        region: ev.region || '',
        type: typeOf(ev.name)
      };
      if (isChampion) { honour.kind = 'title'; titles.push(honour); }
      if (isRunnerUp) { honour.kind = 'runnerUp'; runnerUps.push(honour); }

      var seasonKey = ev.season || '';
      if (seasonKey) {
        var sm = seasonMap[seasonKey] || (seasonMap[seasonKey] = {
          season: seasonKey, events: 0, seriesW: 0, seriesL: 0,
          mapsW: 0, mapsL: 0, best: '', bestRank: null, latest: 0, matches: []
        });
        sm.events++;
        sm.seriesW += esW; sm.seriesL += esL;
        sm.mapsW += emW; sm.mapsL += emL;
        Array.prototype.push.apply(sm.matches, evDecided);
        if (finishRank != null && (sm.bestRank == null || finishRank < sm.bestRank)) {
          sm.best = finishLabel; sm.bestRank = finishRank;
        }
        var startedAt = dateNumber(ev.start);
        if (isFinite(startedAt) && startedAt > sm.latest) sm.latest = startedAt;
      }

      events.push({
        id: ev.id || '',
        name: ev.name || '',
        season: ev.season || '',
        start: dateOnly(ev.start),
        end: dateOnly(ev.end || ev.start),
        region: ev.region || '',
        type: typeOf(ev.name),
        place: place,
        result: finishLabel,
        finish: band ? { label: band.label, out: band.out, left: band.left, round: band.round || '' } : null,
        champion: isChampion,
        runnerUp: isRunnerUp,
        seriesW: esW,
        seriesL: esL,
        mapsW: emW,
        mapsL: emL,
        gamesW: emW,
        gamesL: emL,
        winRate: (esW + esL) ? Math.round(esW * 100 / (esW + esL)) : null,
        streak: streakOf(evDecided)
      });
    });

    events.sort(function (a, b) {
      var ta = dateNumber(a.start), tb = dateNumber(b.start);
      if (isNaN(ta) && isNaN(tb)) return a.name.localeCompare(b.name);
      if (isNaN(ta)) return 1;
      if (isNaN(tb)) return -1;
      return tb - ta || a.name.localeCompare(b.name);
    });

    var decidedMatches = allMatches.filter(function (m) { return m.result === 'W' || m.result === 'L'; });
    decidedMatches.sort(function (a, b) {
      var ta = startTime(a), tb = startTime(b);
      if (isNaN(ta) && isNaN(tb)) return 0;
      if (isNaN(ta)) return 1;
      if (isNaN(tb)) return -1;
      return tb - ta;
    });
    var recent = decidedMatches.slice(0, 100);
    var last5 = decidedMatches.slice(0, 5).map(function (m) { return m.result; });
    var streak = streakOf(allMatches);

    var today = localDateNumber(new Date());
    var unfinished = allMatches.filter(function (m) { return m.result !== 'W' && m.result !== 'L'; });
    var live = null;
    unfinished.forEach(function (m) {
      if (m.state !== 'live' || !m.at) return;
      if (!live || startTime(m) < startTime(live)) live = m;
    });
    var next = null;
    unfinished.forEach(function (m) {
      var dnum = startDateNumber(m);
      if (isNaN(dnum) || dnum < today) return;
      if (!next || startTime(m) < startTime(next)) next = m;
    });

    var series = seriesW + seriesL;
    var resolvedTeam = team || null;

    function byNewestDate(a, b) {
      var ta = dateNumber(a.date || a.start), tb = dateNumber(b.date || b.start);
      if (isNaN(ta) && isNaN(tb)) return 0;
      if (isNaN(ta)) return 1;
      if (isNaN(tb)) return -1;
      return tb - ta;
    }
    titles.sort(byNewestDate);
    runnerUps.sort(byNewestDate);
    var honoursList = titles.concat(runnerUps).sort(byNewestDate);

    var bySeason = Object.keys(seasonMap).map(function (k) {
      var s = seasonMap[k];
      var total = s.seriesW + s.seriesL;
      return {
        season: s.season,
        events: s.events,
        seriesW: s.seriesW,
        seriesL: s.seriesL,
        mapsW: s.mapsW,
        mapsL: s.mapsL,
        gamesW: s.mapsW,
        gamesL: s.mapsL,
        winRate: total ? Math.round(s.seriesW * 100 / total) : null,
        streak: streakOf(s.matches),
        best: s.best,
        bestRank: s.bestRank,
        latest: s.latest
      };
    }).sort(function (a, b) {
      if (a.latest !== b.latest) return b.latest - a.latest;
      return String(b.season).localeCompare(String(a.season));
    });

    var versus = Object.keys(versusMap).map(function (k) { return versusMap[k]; });
    versus.sort(function (a, b) {
      var ga = a.w + a.l, gb = b.w + b.l;
      if (ga !== gb) return gb - ga;
      return a.opponent.localeCompare(b.opponent);
    });

    return {
      name: canonical,
      slug: (resolvedTeam && resolvedTeam.slug) ? resolvedTeam.slug : slugOf(canonical),
      region: (resolvedTeam && resolvedTeam.region) ? resolvedTeam.region : '',
      aliases: aliases,
      team: resolvedTeam,
      roster: {
        players: (resolvedTeam && Array.isArray(resolvedTeam.players)) ? resolvedTeam.players.slice() : [],
        coach: (resolvedTeam && resolvedTeam.coach) || '',
        sub: (resolvedTeam && resolvedTeam.sub) || ''
      },
      summary: {
        events: events.length,
        seriesW: seriesW,
        seriesL: seriesL,
        mapsW: mapsW,
        mapsL: mapsL,
        gamesW: mapsW,
        gamesL: mapsL,
        winRate: series ? Math.round(seriesW * 100 / series) : null,
        last5: last5,
        streak: streak
      },
      honours: {
        titles: titles.length,
        runnerUps: runnerUps.length,
        finals: titles.length + runnerUps.length,
        list: honoursList,
        titleList: titles,
        runnerUpList: runnerUps
      },
      bySeason: bySeason,
      versus: versus,
      live: live,
      next: next,
      recent: recent,
      events: events
    };
  }

  var REGISTRY_CACHE = null, REGISTRY_SOURCE = null;

  function registry() {
    var d = data();
    if (REGISTRY_CACHE && REGISTRY_SOURCE === d.tournaments && REGISTRY_CACHE.history === d.history) return REGISTRY_CACHE.list;
    var map = {};
    var order = [];
    function add(name, region, real, aliases) {
      var team = mapLookup(d.byName, name);
      var canonical = canonicalName(name, team);
      if (!canonical) return;
      var key = lower(canonical);
      if (!map[key]) {
        map[key] = {
          name: canonical,
          slug: (team && team.slug) ? team.slug : slugOf(canonical),
          region: (team && team.region) ? team.region : (region || ''),
          real: !!real,
          org: !!(team && team.real),
          aliases: []
        };
        order.push(key);
      }
      var entry = map[key];
      if (real) entry.real = true;
      if (team && team.real) entry.org = true;
      if (!entry.region && region) entry.region = region;
      [name, canonical].concat(aliases || []).forEach(function (a) {
        var n = clean(a);
        if (n && entry.aliases.indexOf(lower(n)) < 0) entry.aliases.push(lower(n));
      });
    }
    d.teams.forEach(function (t) {
      if (!t || !t.name) return;
      add(t.name, t.region || '', true, [t.slug || '']);
    });
    try {
      if (d.byName && typeof d.byName.forEach === 'function') {
        d.byName.forEach(function (value, key) {
          if (value && value.name) add(value.name, value.region || '', !!value.real, [key]);
        });
      }
    } catch (e) {}
    eventList().forEach(function (ev) {
      if (!ev) return;
      (ev.teamList || []).forEach(function (t) { if (t && t.name) add(t.name, ev.region || '', false); });
      (ev.placements || []).forEach(function (p) { if (p && p.team) add(p.team, ev.region || '', false); });
      (ev.standings || []).forEach(function (s) {
        (s && s.rows ? s.rows : []).forEach(function (r) { if (r && r.team) add(r.team, ev.region || '', false); });
      });
      if (ev.champion) add(ev.champion, ev.region || '', false);
      if (ev.runnerUp) add(ev.runnerUp, ev.region || '', false);
    });
    var list = order.map(function (k) { return map[k]; });
    REGISTRY_CACHE = { list: list, history: d.history };
    REGISTRY_SOURCE = d.tournaments;
    return list;
  }

  function currentTeams() {
    var today = localDateNumber(new Date());
    var events = eventList().filter(function (ev) {
      if (!ev) return false;
      var start = dateNumber(ev.start);
      var end = dateNumber(ev.end || ev.start);
      if (isNaN(start)) return false;
      if (start > today) return true;
      return !isNaN(end) && end >= today;
    }).sort(function (a, b) {
      var sa = dateNumber(a.start), sb = dateNumber(b.start);
      if (isNaN(sa)) return 1;
      if (isNaN(sb)) return -1;
      return sa - sb;
    });
    var out = [];
    var seen = {};
    events.forEach(function (ev) {
      (ev.teamList || []).forEach(function (t) {
        var n = clean(t && t.name);
        if (!n) return;
        var canonical = canonicalName(n, mapLookup(data().byName, n));
        var key = lower(canonical);
        if (!key || seen[key]) return;
        seen[key] = true;
        out.push(canonical);
      });
    });
    return out;
  }

  function search(query, limit) {
    var q = lower(query);
    var max = has(limit) && limit > 0 ? limit : 10;
    var all = registry();
    var current = currentTeams();
    var currentSet = {};
    current.forEach(function (n) { currentSet[lower(n)] = true; });
    var matches = all.filter(function (t) {
      if (!q) return true;
      if (lower(t.name).indexOf(q) >= 0 || lower(t.slug).indexOf(q) >= 0) return true;
      return t.aliases.some(function (a) { return a.indexOf(q) >= 0; });
    });
    matches.sort(function (a, b) {
      if (!q) {
        var ca = currentSet[lower(a.name)] ? 0 : 1;
        var cb = currentSet[lower(b.name)] ? 0 : 1;
        if (ca !== cb) return ca - cb;
      }
      if (a.org !== b.org) return a.org ? -1 : 1;
      if (a.real !== b.real) return a.real ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    return matches.slice(0, max).map(function (t) {
      return { name: t.name, slug: t.slug, region: t.region || '' };
    });
  }

  function href(name) {
    var r = resolve(name);
    return '/team?name=' + encodeURIComponent(r ? r.name : clean(name));
  }

  window.TeamData = {
    resolve: resolve,
    search: search,
    href: href,
    typeOf: typeOf
  };
})();
