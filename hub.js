/* Home page for the tournament site: header counts, the next events and the
   latest champions, all read from window.RL_TOURNAMENTS. Read-only. */
(function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function $(id) { return document.getElementById(id); }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function day(value) {
    var parts = String(value || '').slice(0, 10).split('-');
    if (parts.length !== 3) return '';
    var month = MONTHS[Number(parts[1]) - 1] || '';
    var year = Number(parts[0]);
    var text = Number(parts[2]) + ' ' + month;
    /* older events keep their year, so 2025 and 2026 cannot be confused */
    if (year && year !== new Date().getFullYear()) text += ' ' + year;
    return text;
  }
  function eventHref(ev) {
    return '/tournament/?id=' + encodeURIComponent(ev.id);
  }

  var data = window.RL_TOURNAMENTS || {};
  var events = Array.isArray(data.events) ? data.events : [];

  /* ---------- header counts ---------- */
  var matches = 0;
  var teams = {};
  var champs = 0;
  var seasons = {};
  events.forEach(function (ev) {
    if (!ev) return;
    if (ev.season) seasons[ev.season] = 1;
    if (Array.isArray(ev.matches)) matches += ev.matches.length;
    if (Array.isArray(ev.teamList)) ev.teamList.forEach(function (t) { if (t && t.name) teams[t.name] = 1; });
    if (ev.champion) champs += 1;
  });

  function setText(id, value) { var el = $(id); if (el) el.textContent = value; }
  setText('hubEvents', num(events.length));
  setText('hubMatches', num(matches));
  setText('hubTeams', num(Object.keys(teams).length));
  setText('hubChamps', num(champs));

  var line = $('hubContinue');
  if (line && data.generated) {
    line.textContent = 'Data updated ' + String(data.generated).slice(0, 10) +
      '. A blank value means the source does not publish it.';
  }

  /* ---------- rows ---------- */
  function row(ev, tag) {
    var where = ev.location || ev.region || '';
    var meta = [ev.region, ev.teams ? ev.teams + ' teams' : '', ev.prize].filter(Boolean).join(' · ');
    return '<a class="hub-row" href="' + esc(eventHref(ev)) + '">' +
      '<span class="hub-row-when"><b>' + esc(day(ev.start)) + '</b><i>' + esc(where) + '</i></span>' +
      '<span class="hub-row-main"><b>' + esc(ev.name || 'Event') + '</b>' +
      '<small>' + esc(meta || 'Details on the event page') + '</small></span>' +
      (tag ? '<span class="hub-row-tag ' + esc(tag.kind) + '">' + esc(tag.text) + '</span>' : '') +
      '</a>';
  }

  /* ---------- live and next ---------- */
  var shown = {};
  var nextBox = $('hubNext');
  if (nextBox) {
    var now = Date.now();
    var upcoming = events.filter(function (ev) {
      if (!ev || !ev.end) return false;
      return ev.status === 'live' || new Date(ev.end + 'T23:59:59Z').getTime() >= now;
    }).sort(function (a, b) {
      if (a.status === 'live' && b.status !== 'live') return -1;
      if (b.status === 'live' && a.status !== 'live') return 1;
      return String(a.start || '').localeCompare(String(b.start || ''));
    }).slice(0, 6);

    /* a quiet week still shows something: fill the list with the newest events */
    if (upcoming.length < 6) {
      var seen = {};
      upcoming.forEach(function (ev) { seen[ev.id] = 1; });
      events.filter(function (ev) { return ev && ev.id && !seen[ev.id] && ev.end; })
        .sort(function (a, b) { return String(b.end || b.start || '').localeCompare(String(a.end || a.start || '')); })
        .forEach(function (ev) { if (upcoming.length < 6) upcoming.push(ev); });
    }

    if (!upcoming.length) {
      nextBox.innerHTML = '<p class="hub-empty">No live or upcoming event in the data yet. <a href="/tournaments">See every event</a>.</p>';
    } else {
      upcoming.forEach(function (ev) { shown[ev.id] = 1; });
      nextBox.innerHTML = upcoming.map(function (ev) {
        if (ev.status === 'live') return row(ev, { kind: 'live', text: 'Live' });
        if (ev.champion) return row(ev, { kind: 'champ', text: ev.champion });
        return row(ev, null);
      }).join('');
    }
  }

  /* ---------- latest champions ---------- */
  var champBox = $('hubChampions');
  if (champBox) {
    var finals = events.filter(function (ev) { return ev && ev.champion && !shown[ev.id]; })
      .sort(function (a, b) { return String(b.end || b.start || '').localeCompare(String(a.end || a.start || '')); })
      .slice(0, 6);

    if (!finals.length) {
      champBox.innerHTML = '<p class="hub-empty">No finished event with a known champion in the data yet.</p>';
    } else {
      champBox.innerHTML = finals.map(function (ev) {
        return row(ev, { kind: 'champ', text: ev.champion });
      }).join('');
    }
  }
})();
