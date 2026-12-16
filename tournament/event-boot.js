/* Starts the event page only when its event is in the data.
   The event list is over 2 MB, so a phone can miss it. When it is missing,
   fetch the JSON again. Never send the reader back to the tournament list:
   show a message with a link instead. */
(function () {
  'use strict';

  var id = '';
  try {
    var q = new URLSearchParams(location.search);
    id = q.get('id') || q.get('event') || '';
  } catch (err) { id = ''; }

  function show(text) {
    var main = document.getElementById('main');
    if (!main) return;
    main.innerHTML = '<div class="tpx-head"><div>' +
      '<div class="rd-kicker">RLCS · 2016 → today</div>' +
      '<h1 class="page-title">Event</h1>' +
      '<p class="tpx-lede">' + text + ' <a href="/tournaments">See every tournament</a>.</p>' +
      '</div></div>';
  }

  /* BLAST events live in RL_TOURNAMENTS; the Season 1-8 finals come from
     RLCS_HISTORY (rlcs-history.js). An id can be in either list. */
  function found() {
    var lists = [
      window.RL_TOURNAMENTS && window.RL_TOURNAMENTS.events,
      window.RLCS_HISTORY && window.RLCS_HISTORY.events
    ];
    for (var l = 0; l < lists.length; l++) {
      var data = lists[l];
      if (!data || !Array.isArray(data)) continue;
      for (var i = 0; i < data.length; i++) {
        if (data[i] && data[i].id === id) return true;
      }
    }
    return false;
  }

  function start() {
    var s = document.createElement('script');
    s.src = '/tournaments.js?v=57';
    s.onerror = function () {
      show('The event page did not load. Check your connection, then try again.');
    };
    document.body.appendChild(s);
  }

  function run() {
    if (!id) { show('This link does not name an event.'); return; }
    if (found()) { start(); return; }
    show('This event is not in the data yet. Check your connection, then try again.');
  }

  if (!id || found()) { run(); return; }

  fetch('/assets/tournaments.json', { cache: 'reload' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (data) { if (data && Array.isArray(data.events)) window.RL_TOURNAMENTS = data; })
    .catch(function () {})
    .then(run);
})();
