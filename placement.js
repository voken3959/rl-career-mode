/* Finish bands for a tournament event, built from its published bracket results.
 *
 * A team that loses is out. The teams that go out in the same round form one
 * band: how many teams were still in the event at the start of that round, how
 * many went out, and how many were left. Example: "Top 16-8, 8 out, 8 left".
 *
 * The module never guesses. A team with no decided match gets no band.
 */
(function () {
  'use strict';

  function clean(v) { return String(v == null ? '' : v).trim(); }

  function roundName(m) {
    var name = clean(m.name);
    if (!name) return clean(m.stage) || 'Match';
    /* "UB Quarter Final 1" and "UB Quarter Final 2" are the same round */
    return name.replace(/[\s#-]*\d+\s*$/, '').trim() || name;
  }

  /* "Match #1", "Game 3": the number only tells the match apart, so the source
     gives no round name. Those stages need the round split from the bracket. */
  function genericName(m) {
    return /^(match|game|series)\s*#?\s*\d+$/i.test(clean(m.name));
  }

  function tableStage(stage) {
    return /swiss|group|league|round.?robin/i.test(clean(stage));
  }

  /* A knockout bracket halves each round: 16 -> 8 -> 4 -> 2 -> 1 matches.
     Sizes for n matches, largest round first. */
  function roundSizes(n) {
    var sizes = [], rest = n;
    var size = 1;
    while (size * 2 < n) size *= 2;
    if (size > n) size = n;
    while (rest > 0) {
      var take = Math.min(size, rest);
      sizes.push(take);
      rest -= take;
      size = Math.max(Math.floor(size / 2), 1);
    }
    return sizes;
  }

  /* Give every decided match a round key. The key groups the teams that went
     out in the same round. */
  function roundKeys(ev) {
    var byStage = {};
    timedMatches(ev).forEach(function (row) {
      var m = row.m;
      if (!isDecided(m)) return;
      var stage = clean(m.stage) || '';
      (byStage[stage] = byStage[stage] || []).push(row);
    });

    var keys = new Map();
    Object.keys(byStage).forEach(function (stage) {
      var rows = byStage[stage];
      /* when only the final keeps a name, the other matches still form rounds */
      var namedCount = rows.filter(function (r) { return !genericName(r.m) && !isThirdPlace(r.m); }).length;
      var split = namedCount <= 1 && !tableStage(stage) && rows.length > 1;
      if (!split) {
        rows.forEach(function (r) { keys.set(r.m, stage + '|' + roundName(r.m)); });
        return;
      }
      var sizes = roundSizes(rows.length);
      var i = 0;
      sizes.forEach(function (size, idx) {
        for (var k = 0; k < size && i < rows.length; k++, i++) {
          keys.set(rows[i].m, stage + '|round-' + idx);
        }
      });
    });
    return keys;
  }

  function groupRoundName(rows) {
    var named = null;
    rows.forEach(function (r) {
      if (!named && !genericName(r.m) && !isThirdPlace(r.m)) named = roundName(r.m);
    });
    return named || '';
  }

  function isThirdPlace(m) {
    return /third|3rd\s*place/i.test(clean(m.name));
  }

  function isDecided(m) {
    if (!m || m.ph || m.pa || m.pb) return false;
    if (!clean(m.a) || !clean(m.b)) return false;
    if (m.winner === 'a' || m.winner === 'b') return true;
    return typeof m.sa === 'number' && typeof m.sb === 'number' && m.sa !== m.sb;
  }

  function winnerOf(m) {
    if (m.winner === 'a' || m.winner === 'b') return m.winner;
    if (m.sa > m.sb) return 'a';
    if (m.sb > m.sa) return 'b';
    return '';
  }

  function timeOf(m) {
    var t = m && m.at ? new Date(m.at).getTime() : NaN;
    return isFinite(t) ? t : NaN;
  }

  function ordinal(n) {
    var tail = ['th', 'st', 'nd', 'rd'];
    var v = n % 100;
    return n + (tail[(v - 20) % 10] || tail[v] || tail[0]);
  }

  function bandLabel(from, left, out) {
    if (from <= 1) return 'Champion';
    if (from === 2 && left <= 1) return 'Runner-up';
    /* one team went out alone: its place is exact, not a range */
    if (out === 1) return ordinal(from);
    return 'Top ' + from + '-' + Math.max(left, 1);
  }

  /* All decided matches, with a sortable time. Matches without a start time
     keep their place in the file, just after the timed matches before them. */
  function timedMatches(ev) {
    var matches = (ev && ev.matches) || [];
    var base = NaN;
    matches.forEach(function (m) {
      var t = timeOf(m);
      if (isFinite(t) && (!isFinite(base) || t < base)) base = t;
    });
    if (!isFinite(base)) base = 0;
    return matches.map(function (m, i) {
      var t = timeOf(m);
      return { m: m, i: i, t: isFinite(t) ? t : base + i };
    });
  }

  function ofEvent(ev) {
    var out = { teams: {}, groups: [], bracketTeams: 0, champion: clean(ev && ev.champion), runnerUp: clean(ev && ev.runnerUp) };
    if (!ev || !ev.matches || !ev.matches.length) return out;

    var last = {};
    var names = {};
    var keys = roundKeys(ev);
    timedMatches(ev).forEach(function (row) {
      var m = row.m;
      if (!isDecided(m)) return;
      names[clean(m.a)] = true;
      names[clean(m.b)] = true;
      if (isThirdPlace(m)) return;
      var w = winnerOf(m);
      [[m.a, w === 'a'], [m.b, w === 'b']].forEach(function (pair) {
        var name = clean(pair[0]);
        if (!name) return;
        var prev = last[name];
        /* the last match a team plays decides whether it is still in */
        if (!prev || row.t >= prev.t) last[name] = { won: pair[1], t: row.t, m: m, key: keys.get(m) };
      });
    });

    var alive = Object.keys(names).length;
    out.bracketTeams = alive;

    /* one group per round where teams went out */
    var groups = {}, list = [];
    Object.keys(last).forEach(function (name) {
      var r = last[name];
      if (r.won) {
        /* A team can also go out on table points, with a win in its last match.
           Once the event has a champion, such a team left in that last round. */
        if (!out.champion || name === out.champion) return;
      }
      var key = r.key || ((clean(r.m.stage) || '') + '|' + roundName(r.m));
      var g = groups[key];
      if (!g) {
        g = groups[key] = { key: key, rows: [], stage: clean(r.m.stage), teams: [], t: r.t };
        list.push(g);
      }
      g.rows.push({ m: r.m, t: r.t });
      if (r.t < g.t) g.t = r.t;
      g.teams.push(name);
    });

    list.forEach(function (g) {
      g.rows.sort(function (a, b) { return a.t - b.t; });
      g.round = groupRoundName(g.rows);
      delete g.rows;
    });

    list.sort(function (a, b) { return a.t - b.t || a.round.localeCompare(b.round); });

    var from = alive;
    list.forEach(function (g) {
      var left = Math.max(from - g.teams.length, 1);
      g.from = from;
      g.to = left;
      g.out = g.teams.length;
      g.left = left;
      g.label = bandLabel(from, left, g.teams.length);
      g.teams.sort();
      g.teams.forEach(function (name) {
        out.teams[name] = { label: g.label, from: from, to: left, out: g.teams.length, left: left, round: g.round, stage: g.stage };
      });
      from = left;
    });

    out.groups = list;

    /* the winner went out in no round: it gets its own first row */
    if (out.champion) {
      var inBand = list.some(function (g) { return g.teams.indexOf(out.champion) >= 0; });
      out.teams[out.champion] = { label: 'Champion', from: 1, to: 1, out: 0, left: 1, round: 'Final', stage: '' };
      if (!inBand) {
        out.groups.unshift({ key: 'champion', stage: '', round: 'Final', teams: [out.champion], t: -Infinity, from: 1, to: 1, out: 0, left: 1, label: 'Champion' });
      }
    }
    return out;
  }

  /* The best place a band can hold: "Top 16-8" -> 9. Champion -> 1. */
  function bestPlace(band) {
    if (!band) return null;
    if (band.label === 'Champion') return 1;
    if (band.label === 'Runner-up') return 2;
    return band.to + 1;
  }

  /* Short text for a band, e.g. "8 out · 8 left". */
  function detail(band) {
    if (!band || !band.out) return '';
    return band.out + ' out · ' + band.left + ' left';
  }

  window.RL_PLACEMENT = { ofEvent: ofEvent, bestPlace: bestPlace, detail: detail, ordinal: ordinal };
})();
