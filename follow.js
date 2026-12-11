/* Followed teams and players, saved in this browser only.
   No account, no network, no sync. Key: rtp-follows-v1. */
(function () {
  'use strict';

  var KEY = 'rtp-follows-v1';

  function empty() { return { teams: [], players: [] }; }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function cleanName(v) {
    return String(v == null ? '' : v).trim().slice(0, 120);
  }

  function cleanCountry(v) {
    var c = String(v || '').toLowerCase();
    return /^[a-z]{2}$/.test(c) ? c : '';
  }

  function normTeam(x) {
    return { name: cleanName(x && x.name), at: Number(x && x.at) || 0 };
  }

  function normPlayer(x) {
    return {
      name: cleanName(x && x.name),
      team: cleanName(x && x.team),
      country: cleanCountry(x && x.country),
      at: Number(x && x.at) || 0
    };
  }

  function read() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!raw || typeof raw !== 'object') return empty();
      return {
        teams: (Array.isArray(raw.teams) ? raw.teams : []).map(normTeam).filter(function (x) { return x.name; }).slice(0, 500),
        players: (Array.isArray(raw.players) ? raw.players : []).map(normPlayer).filter(function (x) { return x.name; }).slice(0, 500)
      };
    } catch (e) {
      return empty();
    }
  }

  function write(value) {
    try { localStorage.setItem(KEY, JSON.stringify(value)); } catch (e) { /* storage blocked */ }
  }

  function get() { return read(); }
  function list() { return read(); }

  function has(type, name) {
    var v = read();
    var rows = type === 'team' ? v.teams : v.players;
    return rows.some(function (x) { return x.name === cleanName(name); });
  }

  function toggle(type, name, meta) {
    var clean = cleanName(name);
    if (!clean) return false;
    var v = read();
    var rows = type === 'team' ? v.teams : v.players;
    var i = rows.findIndex(function (x) { return x.name === clean; });
    var nowFollowing = i < 0;
    if (nowFollowing) {
      var m = meta || {};
      rows.push(type === 'team'
        ? normTeam({ name: clean, at: Date.now() })
        : normPlayer({ name: clean, team: m.team, country: m.country, at: Date.now() }));
    } else {
      rows.splice(i, 1);
    }
    write(v);
    paint();
    try {
      document.dispatchEvent(new CustomEvent('rtp-follow-change', {
        detail: { type: type, name: clean, following: nowFollowing }
      }));
    } catch (e) { /* old browser */ }
    return nowFollowing;
  }

  function buttonHtml(type, name, meta) {
    var on = has(type, name);
    var m = meta || {};
    return '<button type="button" class="rd-btn ghost rtp-followbtn' + (on ? ' on' : '') + '"' +
      ' data-rtp-follow="' + esc(type) + '"' +
      ' data-rtp-name="' + esc(name) + '"' +
      ' data-rtp-team="' + esc(m.team || '') + '"' +
      ' data-rtp-country="' + esc(m.country || '') + '"' +
      ' aria-pressed="' + (on ? 'true' : 'false') + '">' + (on ? 'Following' : 'Follow') + '</button>';
  }

  function linkHtml() {
    return '<a class="rtp-followlink" href="/following">Following</a>';
  }

  function paint() {
    var v = read();
    Array.prototype.forEach.call(document.querySelectorAll('[data-rtp-follow]'), function (btn) {
      var type = btn.getAttribute('data-rtp-follow');
      var name = btn.getAttribute('data-rtp-name');
      var rows = type === 'team' ? v.teams : v.players;
      var on = rows.some(function (x) { return x.name === name; });
      btn.textContent = on ? 'Following' : 'Follow';
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* One click handler for every Follow button on the page. */
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-rtp-follow]') : null;
    if (!btn) return;
    e.preventDefault();
    toggle(
      btn.getAttribute('data-rtp-follow'),
      btn.getAttribute('data-rtp-name'),
      { team: btn.getAttribute('data-rtp-team'), country: btn.getAttribute('data-rtp-country') }
    );
  });

  /* Team page: place the button next to "Share team" after the hero renders. */
  function injectTeamButton() {
    if (document.body.getAttribute('data-page') !== 'team') return;
    var actions = document.querySelector('#tmContent .tm-hero-actions');
    if (!actions) return;
    if (actions.querySelector('[data-rtp-follow]')) return;
    var nameEl = document.querySelector('#tmContent .tm-name');
    var name = nameEl ? nameEl.textContent.trim() : '';
    if (!name) return;
    actions.insertAdjacentHTML('beforeend', buttonHtml('team', name) + linkHtml());
    paint();
  }

  function boot() {
    paint();
    if (document.body.getAttribute('data-page') === 'team') {
      injectTeamButton();
      var host = document.getElementById('tmContent');
      if (host && window.MutationObserver) {
        new MutationObserver(injectTeamButton).observe(host, { childList: true, subtree: true });
      }
    }
  }

  window.RTPFollow = {
    key: KEY,
    get: get,
    list: list,
    has: has,
    toggle: toggle,
    buttonHtml: buttonHtml,
    linkHtml: linkHtml,
    paint: paint
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
