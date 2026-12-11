/* Following page: reads the browser-local list from follow.js. No network. */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var PLAYERS = window.PRO_PLAYERS || {};
  var TEAM_BY_NAME = window.TEAM_BY_NAME || new Map();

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
  function flag(code) {
    var c = String(code || '').toLowerCase();
    return /^[a-z]{2}$/.test(c)
      ? '<img src="https://flagcdn.com/w20/' + c + '.png" alt="' + c.toUpperCase() + '" title="' + c.toUpperCase() + '" loading="lazy">'
      : '';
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
      '<a class="fol-link" href="/team/?name=' + encodeURIComponent(f.name) + '">' +
        '<span class="fol-crest">' + crest(f.name, 34) + '</span>' +
        '<span><b class="fol-name">' + esc(f.name) + '</b><span class="fol-meta">' + meta + '</span></span>' +
      '</a>' +
      '<button type="button" class="fol-remove" data-fol-remove="team" data-fol-name="' + attr(f.name) + '" aria-label="Stop following ' + attr(f.name) + '">Remove</button>' +
    '</li>';
  }
  function playerItem(f) {
    var info = playerInfo(f);
    var meta = [info.team, info.country ? info.country.toUpperCase() : ''].filter(Boolean).join(' · ');
    return '<li class="fol-item">' +
      '<a class="fol-link" href="/database/?player=' + encodeURIComponent(f.name) + '">' +
        '<span class="fol-crest">' + crest(info.team, 34) + '</span>' +
        '<span><b class="fol-name">' + esc(f.name) + '</b>' +
          '<span class="fol-meta">' + flag(info.country) + (meta ? esc(meta) : 'Player') + '</span>' +
        '</span>' +
      '</a>' +
      '<button type="button" class="fol-remove" data-fol-remove="player" data-fol-name="' + attr(f.name) + '" aria-label="Stop following ' + attr(f.name) + '">Remove</button>' +
    '</li>';
  }
  function group(title, items) {
    if (!items.length) return '';
    return '<section class="fol-group"><h2>' + esc(title) + '</h2><ul class="fol-list">' + items.join('') + '</ul></section>';
  }
  function render() {
    var v = window.RTPFollow ? window.RTPFollow.get() : { teams: [], players: [] };
    var teams = v.teams.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0) || a.name.localeCompare(b.name); });
    var players = v.players.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0) || a.name.localeCompare(b.name); });
    var counts = [];
    if (teams.length) counts.push(teams.length + (teams.length === 1 ? ' team' : ' teams'));
    if (players.length) counts.push(players.length + (players.length === 1 ? ' player' : ' players'));
    $('#folCount').textContent = counts.length ? counts.join(' · ') : 'No follows yet';

    if (!teams.length && !players.length) {
      $('#folContent').innerHTML = '<p class="fol-empty">Your list is empty. Open <a href="/tournaments">Tournaments</a> and then a team page, or open a player in the <a href="/database">Pro database</a>, and press <b>Follow</b>.</p>';
      return;
    }
    $('#folContent').innerHTML =
      group('Teams', teams.map(teamItem)) +
      group('Players', players.map(playerItem));
  }

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-fol-remove]') : null;
    if (!btn || !window.RTPFollow) return;
    e.preventDefault();
    window.RTPFollow.toggle(btn.getAttribute('data-fol-remove'), btn.getAttribute('data-fol-name'));
    render();
  });

  render();
  document.addEventListener('rtp-follow-change', render);
})();
