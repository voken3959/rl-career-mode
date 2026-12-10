/* Hub landing page: fills the header counts and the "continue" line from the saved game.
   Read-only. It never loads the game scripts, so the hub cannot touch a save. */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function setText(id, value) { var el = $(id); if (el) el.textContent = value; }
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }

  var RANKS = [
    [3700, 'World Champion'], [3300, 'RLCS Pro'], [3000, 'RLCS Challenger'], [2760, 'Pro League'],
    [2520, 'Supersonic Legend'], [2400, 'Grand Champion III'], [2280, 'Grand Champion II'], [2160, 'Grand Champion I'],
    [2040, 'Champion III'], [1920, 'Champion II'], [1800, 'Champion I'],
    [1680, 'Diamond III'], [1560, 'Diamond II'], [1440, 'Diamond I'],
    [1320, 'Platinum III'], [1200, 'Platinum II'], [1080, 'Platinum I'],
    [960, 'Gold III'], [840, 'Gold II'], [720, 'Gold I'],
    [600, 'Silver III'], [480, 'Silver II'], [360, 'Silver I'],
    [240, 'Bronze III'], [120, 'Bronze II'], [0, 'Bronze I']
  ];
  function rankOf(mmr) {
    for (var i = 0; i < RANKS.length; i++) if (mmr >= RANKS[i][0]) return RANKS[i][1];
    return 'Unranked';
  }

  // Counts come from the same files the game uses.
  var meta = window.PRO_PLAYERS_META || {};
  var players = window.PRO_PLAYERS ? Object.keys(window.PRO_PLAYERS).length : 0;
  var clubs = (window.TEAMS || []).filter(function (t) { return t.real; }).length;
  var badges = Object.keys(window.TEAM_LOGOS || {}).length;
  setText('hubPros', num(players));
  setText('hubClubs', num(clubs));
  setText('hubMmr', num(meta.withMmr || 0));
  setText('hubBadges', num(badges));

  // Continue line: club career first, then the player career.
  var line = $('hubContinue');
  if (!line) return;
  var club = null, player = null;
  try {
    var slot = Number(localStorage.getItem('rtp-career-slot') || 0);
    if (slot) club = JSON.parse(localStorage.getItem('rtp-career-v1-' + slot) || 'null');
    player = JSON.parse(localStorage.getItem('rl-career-save-v1') || 'null');
  } catch (e) { /* storage blocked or corrupt: treat as no save */ }

  if (club && club.version === 1 && club.org) {
    line.innerHTML = 'Continue: <b>' + esc(club.org) + '</b> · Season ' + esc(club.season || 1) +
      (club.manager ? ' · manager ' + esc(club.manager) : '');
  } else if (player) {
    var mmr = Number(player.mmr) || 0;
    line.innerHTML = 'Continue: <b>' + esc(player.name || 'Rookie') + '</b> · ' + esc(rankOf(mmr)) +
      ' · ' + num(mmr) + ' MMR' +
      (player.team && player.team !== 'Free Agent' ? ' · ' + esc(player.team) : '');
  } else {
    line.textContent = 'No career yet. Found a club or take over an organisation.';
  }
})();
