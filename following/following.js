/* Following page: reads the browser-local list from follow.js.
   Also builds calendar (.ics) reminders in the browser from public event data.
   No third-party requests. Key: rtp-follows-v1. */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var PLAYERS = window.PRO_PLAYERS || {};
  var TEAM_BY_NAME = window.TEAM_BY_NAME || new Map();
  var DATA_URL = '/assets/tournaments.json';
  var SITE = 'https://rl-career-mode.vercel.app';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var SUGGESTED = ['Team Falcons', 'Karmine Corp', 'Gentle Mates', 'Team Vitality', 'NRG', 'G2 Esports', 'FURIA', 'Team BDS'];

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function attr(v) { return esc(v); }
  function initials(name) {
    var words = String(name || '?').replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean);
    return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
  }
  function crest(name, size) {
    var team = TEAM_BY_NAME.get(name) || { name: name || 'Unknown team', short: initials(name), color: 'hsl(210 35% 42%)', real: true };
    try {
      return window.crestSvg ? window.crestSvg(team, size || 34) : '';
    } catch (e) {
      return '<span class="fol-initials">' + esc(team.short || initials(name)) + '</span>';
    }
  }
  /* Local flag badge: a styled two-letter code. No image requests leave the page. */
  function flag(code) {
    var c = String(code || '').toLowerCase();
    if (!/^[a-z]{2}$/.test(c)) return '';
    var up = c.toUpperCase();
    return '<span class="fol-flag" title="' + up + '" aria-label="Country code ' + up + '">' + up + '</span>';
  }
  function playerInfo(f) {
    var p = PLAYERS[f.name] || {};
    return {
      team: f.team || p.team || '',
      country: f.country || p.country || ''
    };
  }

  function teamItem(f) {
    var team = TEAM_BY_NAME.get(f.name) || {};
    var meta = team.region ? esc(team.region) : 'Team';
    return '<li class="fol-item">' +
      '<a class="fol-link" href="/team?name=' + encodeURIComponent(f.name) + '">' +
        '<span class="fol-crest">' + crest(f.name, 34) + '</span>' +
        '<span><b class="fol-name">' + esc(f.name) + '</b><span class="fol-meta">' + meta + '</span></span>' +
      '</a>' +
      '<button type="button" class="fol-remove" data-fol-remove="team" data-fol-name="' + attr(f.name) + '" aria-label="Stop following ' + attr(f.name) + '">Remove</button>' +
    '</li>';
  }
  function playerItem(f) {
    var info = playerInfo(f);
    return '<li class="fol-item">' +
      '<a class="fol-link" href="/database?player=' + encodeURIComponent(f.name) + '">' +
        '<span class="fol-crest">' + crest(info.team, 34) + '</span>' +
        '<span><b class="fol-name">' + esc(f.name) + '</b>' +
          '<span class="fol-meta">' + flag(info.country) + esc(info.team || 'Player') + '</span>' +
        '</span>' +
      '</a>' +
      '<button type="button" class="fol-remove" data-fol-remove="player" data-fol-name="' + attr(f.name) + '" aria-label="Stop following ' + attr(f.name) + '">Remove</button>' +
    '</li>';
  }
  function group(title, items) {
    if (!items.length) return '';
    return '<section class="fol-group"><h2>' + esc(title) + '</h2><ul class="fol-list">' + items.join('') + '</ul></section>';
  }

  /* ---------- suggested teams (follow straight from this page) ---------- */
  function suggestedTeams(v) {
    var followed = {};
    (v.teams || []).forEach(function (t) { followed[t.name] = 1; });
    var out = [];
    var seen = {};
    function add(name) {
      if (!name || followed[name] || seen[name]) return;
      var team = TEAM_BY_NAME.get(name);
      if (!team) return;
      var real = team.name || name;
      if (followed[real] || seen[real]) return;
      seen[real] = 1;
      out.push(real);
    }
    SUGGESTED.forEach(add);
    if (out.length < 6 && TEAM_BY_NAME && typeof TEAM_BY_NAME.forEach === 'function') {
      TEAM_BY_NAME.forEach(function (team) {
        if (out.length < 6 && team && team.name && team.real !== false) add(team.name);
      });
    }
    return out.slice(0, 6);
  }
  function suggestedSection(v) {
    var names = suggestedTeams(v);
    if (!names.length || !window.RTPFollow || typeof window.RTPFollow.buttonHtml !== 'function') return '';
    var items = names.map(function (name) {
      return '<li class="fol-item fol-suggest">' +
        '<span class="fol-suggest-id"><span class="fol-crest">' + crest(name, 34) + '</span>' +
        '<b class="fol-name">' + esc(name) + '</b></span>' +
        window.RTPFollow.buttonHtml('team', name) +
      '</li>';
    });
    return '<section class="fol-group fol-suggestions"><h2>Suggested teams</h2>' +
      '<p class="fol-cal-lede">Press Follow and they appear in your list.</p>' +
      '<ul class="fol-list">' + items.join('') + '</ul></section>';
  }

  function announce(text) {
    var el = $('#folLive');
    if (!el) return;
    el.textContent = '';
    window.setTimeout(function () { el.textContent = text; }, 30);
  }

  function render() {
    var v = window.RTPFollow ? window.RTPFollow.get() : { teams: [], players: [] };
    var teams = v.teams.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0) || a.name.localeCompare(b.name); });
    var players = v.players.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0) || a.name.localeCompare(b.name); });
    var counts = [];
    if (teams.length) counts.push(teams.length + (teams.length === 1 ? ' team' : ' teams'));
    if (players.length) counts.push(players.length + (players.length === 1 ? ' player' : ' players'));
    $('#folCount').textContent = counts.length ? counts.join(' · ') : 'No follows yet';

    var html = '';
    if (!teams.length && !players.length) {
      html += '<p class="fol-empty">Your list is empty. Open <a href="/tournaments">Tournaments</a> and then a team page, or open a player in the <a href="/database">Pro database</a>, and press <b>Follow</b>.</p>';
    } else {
      html += group('Teams', teams.map(teamItem)) + group('Players', players.map(playerItem));
    }
    html += suggestedSection(v);
    $('#folContent').innerHTML = html;
    renderCalendar();
  }

  /* ---------- calendar (.ics) generator: RFC 5545 text, built in the browser ---------- */
  var CAL = (function () {
    function pad2(n) { return (n < 10 ? '0' : '') + n; }
    function pad4(n) { return String(n).padStart(4, '0'); }

    function escapeText(v) {
      return String(v == null ? '' : v)
        .replace(/\\/g, '\\\\')
        .replace(/\r\n|\r|\n/g, '\\n')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,');
    }

    function utf8Len(ch) {
      var c = ch.codePointAt(0);
      if (c < 0x80) return 1;
      if (c < 0x800) return 2;
      if (c < 0x10000) return 3;
      return 4;
    }

    /* Fold one content line at 75 octets; continuation lines start with one space. */
    function foldLine(line) {
      var s = String(line == null ? '' : line);
      var out = [];
      var cur = '';
      var bytes = 0;
      var limit = 75;
      for (var i = 0; i < s.length; i++) {
        var cp = s.codePointAt(i);
        var ch = String.fromCodePoint(cp);
        if (cp > 0xFFFF) i++;
        var b = utf8Len(ch);
        if (bytes + b > limit) {
          out.push(cur);
          cur = ' ' + ch;
          bytes = 1 + b;
          limit = 75;
        } else {
          cur += ch;
          bytes += b;
        }
      }
      out.push(cur);
      return out.join('\r\n');
    }

    function dateOnly(ymd) {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
      return m ? m[1] + m[2] + m[3] : '';
    }

    function addDays(ymd, days) {
      var m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(ymd || ''));
      if (!m) return '';
      var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
      d.setUTCDate(d.getUTCDate() + Number(days || 0));
      return pad4(d.getUTCFullYear()) + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate());
    }

    function stamp(date) {
      var d = date instanceof Date ? date : (date ? new Date(date) : new Date());
      if (isNaN(d.getTime())) d = new Date();
      return pad4(d.getUTCFullYear()) + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) +
        'T' + pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + pad2(d.getUTCSeconds()) + 'Z';
    }

    function slug(v) {
      return String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'item';
    }

    function eventUrl(ev) {
      return SITE + '/tournament?id=' + encodeURIComponent(ev && ev.id ? ev.id : '');
    }

    function eventBlock(ev, stampNow) {
      if (!ev) return null;
      var start = dateOnly(ev.start);
      if (!start) return null;
      var end = dateOnly(ev.end) || start;
      var lines = [
        'BEGIN:VEVENT',
        'UID:rtp-event-' + slug(ev.id || ev.name) + '@rl-career-mode.vercel.app',
        'DTSTAMP:' + stampNow,
        'DTSTART;VALUE=DATE:' + start,
        'DTEND;VALUE=DATE:' + addDays(end, 1),
        'SUMMARY:' + escapeText(ev.name || 'Rocket League event')
      ];
      var desc = [];
      if (ev.region) desc.push('Region: ' + ev.region);
      if (ev.prize) desc.push('Prize pool: ' + ev.prize);
      if (ev.typeLabel) desc.push('Event type: ' + ev.typeLabel);
      desc.push('Event page: ' + eventUrl(ev));
      lines.push('DESCRIPTION:' + escapeText(desc.join('\n')));
      if (ev.location) lines.push('LOCATION:' + escapeText(ev.location));
      lines.push('URL:' + eventUrl(ev));
      lines.push('END:VEVENT');
      return lines;
    }

    function matchBlock(ev, m, index, stampNow) {
      if (!ev || !m || !m.at) return null;
      var d = new Date(m.at);
      if (isNaN(d.getTime())) return null;
      var end = new Date(d.getTime() + 90 * 60 * 1000);
      var a = m.a || 'TBD';
      var b = m.b || 'TBD';
      var lines = [
        'BEGIN:VEVENT',
        'UID:rtp-match-' + slug(ev.id || ev.name) + '-' + slug(index) + '@rl-career-mode.vercel.app',
        'DTSTAMP:' + stampNow,
        'DTSTART:' + stamp(d),
        'DTEND:' + stamp(end),
        'SUMMARY:' + escapeText(a + ' vs ' + b + ' — ' + (ev.name || 'Rocket League match'))
      ];
      var desc = [];
      if (m.stage) desc.push('Stage: ' + m.stage);
      if (m.name) desc.push('Round: ' + m.name);
      if (ev.region) desc.push('Region: ' + ev.region);
      desc.push('Event page: ' + eventUrl(ev));
      lines.push('DESCRIPTION:' + escapeText(desc.join('\n')));
      lines.push('URL:' + eventUrl(ev));
      lines.push('END:VEVENT');
      return lines;
    }

    function calendarText(calName, blocks, stampNow) {
      var lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Road To Pro//Following//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:' + escapeText(calName || 'Road To Pro'),
        'X-WR-CALDESC:' + escapeText('Rocket League esports events from Road To Pro')
      ];
      (blocks || []).forEach(function (block) {
        if (block && block.length) lines = lines.concat(block);
      });
      lines.push('END:VCALENDAR');
      var folded = lines.map(foldLine);
      return folded.join('\r\n') + '\r\n';
    }

    function nowStamp(opts) {
      return stamp(opts && opts.now ? opts.now : new Date());
    }

    /* Build an .ics file from event objects. */
    function eventsIcs(events, opts) {
      var s = nowStamp(opts);
      var blocks = (events || []).map(function (ev) { return eventBlock(ev, s); }).filter(Boolean);
      return calendarText((opts && opts.calName) || 'Road To Pro — Upcoming events', blocks, s);
    }

    /* Build an .ics file from events plus specific matches: items = [{ event, match, index }]. */
    function mixedIcs(events, matchItems, opts) {
      var s = nowStamp(opts);
      var blocks = (events || []).map(function (ev) { return eventBlock(ev, s); }).filter(Boolean);
      (matchItems || []).forEach(function (item) {
        if (!item) return;
        var block = matchBlock(item.event, item.match, item.index, s);
        if (block) blocks.push(block);
      });
      return calendarText((opts && opts.calName) || 'Road To Pro — My teams', blocks, s);
    }

    function matchItemsIcs(items, opts) {
      var s = nowStamp(opts);
      var blocks = (items || []).map(function (item) {
        return item ? matchBlock(item.event, item.match, item.index, s) : null;
      }).filter(Boolean);
      return calendarText((opts && opts.calName) || 'Road To Pro — Matches', blocks, s);
    }

    return {
      escapeText: escapeText,
      foldLine: foldLine,
      addDays: addDays,
      eventsIcs: eventsIcs,
      mixedIcs: mixedIcs,
      matchItemsIcs: matchItemsIcs
    };
  })();

  window.RTPFollowCal = CAL;

  /* ---------- upcoming events + calendar reminders ---------- */
  var cal = { loaded: false, loading: false, error: '', events: [] };

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1) + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate();
  }
  function normName(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
  function eventTeamNames(ev) {
    var out = {};
    function take(v) {
      var n = typeof v === 'string' ? v : (v && (v.name || v.team));
      if (n) out[normName(n)] = String(n);
    }
    (Array.isArray(ev.teamList) ? ev.teamList : []).forEach(take);
    (Array.isArray(ev.matches) ? ev.matches : []).forEach(function (m) { if (m) { take(m.a); take(m.b); } });
    (Array.isArray(ev.standings) ? ev.standings : []).forEach(take);
    return out;
  }
  function fmtDay(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
    if (!m) return '';
    return Number(m[3]) + ' ' + (MONTHS[Number(m[2]) - 1] || '') + ' ' + m[1];
  }
  function dateRange(ev) {
    if (!ev || !ev.start) return 'Date to be announced';
    if (!ev.end || ev.end === ev.start) return fmtDay(ev.start);
    return fmtDay(ev.start) + ' – ' + fmtDay(ev.end);
  }
  function isUpcoming(ev) {
    if (!ev || !ev.start) return false;
    if (ev.status === 'upcoming' || ev.status === 'live') return true;
    return String(ev.end || ev.start) >= todayStr();
  }

  function followedSet() {
    var v = window.RTPFollow ? window.RTPFollow.get() : { teams: [] };
    var set = {};
    (v.teams || []).forEach(function (t) { var n = normName(t.name); if (n) set[n] = t.name; });
    return set;
  }

  function followedUpcoming() {
    var followed = followedSet();
    var keys = Object.keys(followed);
    if (!keys.length) return { hasTeams: false, events: [], matches: [] };
    var events = [];
    var matches = [];
    var nowMs = Date.now();
    cal.events.forEach(function (ev) {
      var names = eventTeamNames(ev);
      var hit = keys.some(function (k) { return !!names[k]; });
      if (hit) events.push(ev);
      (Array.isArray(ev.matches) ? ev.matches : []).forEach(function (m, i) {
        if (!m || !m.at) return;
        var t = new Date(m.at).getTime();
        if (isNaN(t) || t < nowMs) return;
        if (followed[normName(m.a)] || followed[normName(m.b)]) {
          matches.push({ event: ev, match: m, index: i });
        }
      });
    });
    return { hasTeams: true, events: events, matches: matches };
  }

  function loadCalendar() {
    if (cal.loading || cal.loaded) return;
    cal.loading = true;
    cal.error = '';
    renderCalendar();
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? window.setTimeout(function () { try { ctrl.abort(); } catch (e) { /* ignore */ } }, 12000) : null;
    var opts = { cache: 'no-store' };
    if (ctrl) opts.signal = ctrl.signal;
    fetch(DATA_URL, opts)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (d) {
        var all = Array.isArray(d && d.events) ? d.events : [];
        cal.events = all.filter(isUpcoming).sort(function (a, b) {
          return String(a.start).localeCompare(String(b.start)) || String(a.name || '').localeCompare(String(b.name || ''));
        });
        cal.loaded = true;
      })
      .catch(function () {
        cal.error = 'Could not load the event dates. Check your connection and try again.';
      })
      .then(function () {
        if (timer) window.clearTimeout(timer);
        cal.loading = false;
        renderCalendar();
      });
  }

  function renderCalendar() {
    var host = $('#folCalBody');
    if (!host) return;
    if (!cal.loaded && !cal.loading && !cal.error) {
      host.innerHTML =
        '<p class="fol-cal-lede">Get reminders for upcoming events and for the teams you follow. Calendar files (.ics) work with Google Calendar, Apple Calendar and Outlook. They are built in this browser from public event dates.</p>' +
        '<button type="button" class="fol-btn" id="folCalLoad">Show upcoming events and calendar options</button>';
      return;
    }
    if (cal.loading) {
      host.innerHTML = '<p class="fol-cal-lede" role="status">Loading event dates…</p>';
      return;
    }
    if (cal.error) {
      host.innerHTML = '<p class="fol-cal-msg">' + esc(cal.error) + '</p>' +
        '<button type="button" class="fol-btn" id="folCalLoad">Try again</button>';
      return;
    }

    var events = cal.events;
    var followed = followedUpcoming();
    var html = '<p class="fol-cal-lede">Reminders are .ics calendar files built in this browser from public event dates. They work with Google Calendar, Apple Calendar and Outlook.</p>';

    html += '<div class="fol-cal-actions">';
    if (events.length) {
      html += '<button type="button" class="fol-btn" data-fol-ics="all">Add all upcoming events (' + events.length + ') to calendar</button>';
    } else {
      html += '<p class="fol-cal-msg">No upcoming events are listed yet.</p>';
    }
    if (followed.hasTeams) {
      if (followed.events.length || followed.matches.length) {
        var total = followed.events.length + followed.matches.length;
        html += '<button type="button" class="fol-btn" data-fol-ics="teams">Add my teams\' events (' + total + ') to calendar</button>';
      } else {
        html += '<p class="fol-cal-msg">No upcoming events list your followed teams yet. Teams for the next events are published later — use “Add all upcoming events” to keep the dates.</p>';
      }
    } else {
      html += '<p class="fol-cal-msg">Follow a team and its upcoming events will be added here too.</p>';
    }
    html += '</div>';

    if (events.length) {
      html += '<ul class="fol-cal-list">' + events.map(function (ev) {
        return '<li class="fol-cal-item">' +
          '<div class="fol-cal-info">' +
            '<a class="fol-cal-name" href="/tournament?id=' + encodeURIComponent(ev.id || '') + '">' + esc(ev.name || 'Event') + '</a>' +
            '<span class="fol-cal-meta">' + esc(dateRange(ev)) + (ev.region ? ' · ' + esc(ev.region) : '') + '</span>' +
          '</div>' +
          '<button type="button" class="fol-btn ghost" data-fol-ics="event" data-fol-event="' + attr(ev.id || '') + '" aria-label="Add ' + attr(ev.name || 'event') + ' to calendar">Add to calendar</button>' +
        '</li>';
      }).join('') + '</ul>';
    }
    host.innerHTML = html;
  }

  function downloadIcs(filename, text) {
    try {
      var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      window.setTimeout(function () {
        try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 4000);
      return true;
    } catch (e) {
      return false;
    }
  }

  function findByEventId(id) {
    for (var i = 0; i < cal.events.length; i++) {
      if (String(cal.events[i].id) === String(id)) return cal.events[i];
    }
    return null;
  }

  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest) return;

    var loadBtn = e.target.closest('#folCalLoad');
    if (loadBtn) {
      e.preventDefault();
      if (cal.error) { cal.error = ''; renderCalendar(); }
      if (!cal.loaded) loadCalendar();
      return;
    }

    var removeBtn = e.target.closest('[data-fol-remove]');
    if (removeBtn) {
      if (!window.RTPFollow) return;
      e.preventDefault();
      window.RTPFollow.toggle(removeBtn.getAttribute('data-fol-remove'), removeBtn.getAttribute('data-fol-name'));
      return;
    }

    var icsBtn = e.target.closest('[data-fol-ics]');
    if (!icsBtn || !cal.loaded) return;
    e.preventDefault();
    var mode = icsBtn.getAttribute('data-fol-ics');
    var ok = false;
    if (mode === 'all') {
      var allText = CAL.eventsIcs(cal.events, { calName: 'Road To Pro — Upcoming events' });
      ok = downloadIcs('road-to-pro-upcoming.ics', allText);
      announce(ok ? 'Calendar file downloaded: ' + cal.events.length + ' events.' : 'Could not create the calendar file.');
    } else if (mode === 'teams') {
      var followed = followedUpcoming();
      if (followed.events.length || followed.matches.length) {
        var teamText = CAL.mixedIcs(followed.events, followed.matches, { calName: 'Road To Pro — My teams' });
        ok = downloadIcs('road-to-pro-my-teams.ics', teamText);
        announce(ok ? 'Calendar file downloaded for your teams.' : 'Could not create the calendar file.');
      } else {
        announce('No upcoming events list your followed teams yet.');
      }
    } else if (mode === 'event') {
      var ev = findByEventId(icsBtn.getAttribute('data-fol-event'));
      if (ev) {
        var oneText = CAL.eventsIcs([ev], { calName: ev.name || 'Road To Pro event' });
        ok = downloadIcs('road-to-pro-' + String(ev.id || 'event').replace(/[^a-z0-9-]+/gi, '-').toLowerCase() + '.ics', oneText);
        announce(ok ? 'Calendar file downloaded: ' + (ev.name || 'event') + '.' : 'Could not create the calendar file.');
      }
    }
  });

  document.addEventListener('rtp-follow-change', function (e) {
    var d = e && e.detail ? e.detail : {};
    if (d && d.name) announce((d.following ? 'Following ' : 'Stopped following ') + d.name + '.');
    render();
  });

  render();
  renderCalendar();
})();
