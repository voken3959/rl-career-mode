/* Turn a broadcast team tag into a real team name for the OCR page.
   The tag comes from the stream (SR, VIT, M8). The name comes from the
   tournament data, so the page never makes up a team. */
(function () {
  'use strict';

  /* Placeholder labels a feed can hold in place of a team. */
  var PLACEHOLDER = /^(team|team\d+|team[ab]|tbd|tba|unknown|null|none|n\/?a)$/;

  function norm(value) {
    return String(value == null ? '' : value).toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function initials(name) {
    return String(name || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ')
      .split(/\s+/).filter(Boolean)
      .map(function (word) { return word.charAt(0); }).join('');
  }

  /* Some feeds hold a bare number instead of a team. Never offer that. */
  function usable(t) {
    var n = norm(t && t.name);
    return n.length > 1 && !/^\d+$/.test(n);
  }

  function events() {
    var data = window.RL_TOURNAMENTS;
    return data && data.events ? data.events : [];
  }

  /* Newest events first, live events first of all: a tag means the team
     that plays under it now. */
  function ordered() {
    var list = events().filter(Boolean);
    list.sort(function (a, b) {
      var liveA = a.status === 'live' ? 1 : 0;
      var liveB = b.status === 'live' ? 1 : 0;
      if (liveA !== liveB) return liveB - liveA;
      return String(b.start || '').localeCompare(String(a.start || ''));
    });
    return list.map(function (ev) {
      return { ev: ev, teams: (ev.teamList || []).filter(usable) };
    });
  }

  /* One test per pass. A team tag or name must match exactly first, then by
     initials, then by the start of the name or the short tag. */
  var PASSES = [
    function (t, text) { return norm(t.name) === text || norm(t.short) === text; },
    function (t, text) { return initials(t.name).toLowerCase() === text; },
    function (t, text) { return norm(t.name).indexOf(text) === 0 || (norm(t.short) && norm(t.short).indexOf(text) === 0); },
    function (t, text) {
      var words = String(t.name || '').split(/\s+/);
      return norm(words[words.length - 1]) === text;
    },
    /* "Team Vitality" holds the team name plus one more word. */
    function (t, text) {
      var n = norm(t.name);
      return text.length >= 4 && n.length >= 3 && (text.indexOf(n) === 0 || text.slice(-n.length) === n);
    }
  ];

  function resolve(raw) {
    var text = norm(raw);
    if (text.length < 2 || PLACEHOLDER.test(text)) return null;
    var list = ordered();
    for (var p = 0; p < PASSES.length; p++) {
      /* the last-word pass needs a real word, not a two-letter tag */
      if (p === 3 && text.length < 3) continue;
      for (var i = 0; i < list.length; i++) {
        var hit = list[i].teams.filter(function (t) { return PASSES[p](t, text); })[0];
        if (hit) return { name: hit.name, event: list[i].ev.name || '' };
      }
    }
    return null;
  }

  window.RL_OCR_TAGS = { resolve: resolve };
})();
