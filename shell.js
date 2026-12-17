/* Road To Pro — shared shell.
 * Adds the mobile "More" menu, the motion layer and the site footer. No dependencies.
 */
(function () {
  'use strict';

  /* ---------- motion layer: styles and script for every page ---------- */
  (function () {
    if (document.querySelector('link[data-motion]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = '/motion.css?v=6';
    l.setAttribute('data-motion', '');
    document.head.appendChild(l);
    var s = document.createElement('script');
    s.src = '/motion.js?v=4';
    s.setAttribute('data-motion', '');
    document.head.appendChild(s);
  })();

  /* ---------- preload the other pages so links open at once ---------- */
  (function preloadPages() {
    var PAGES = [
      '/', '/tournaments', '/rankings', '/stats', '/season', '/database',
      '/simulator', '/following', '/predict', '/pickems', '/score-reader',
      '/match3d', '/ocr', '/team', '/tournament', '/terms'
    ];
    function run() {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) return;
      var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return;
      var here = location.pathname.replace(/\/index\.html$/i, '/').replace(/\.html$/i, '').replace(/\/+$/, '') || '/';
      PAGES.forEach(function (path) {
        var key = path.replace(/\/+$/, '') || '/';
        if (key === here) return;
        if (document.querySelector('link[data-m-preload][href="' + path + '"]')) return;
        var link = document.createElement('link');
        link.rel = 'prefetch';
        link.href = path;
        link.as = 'document';
        link.setAttribute('data-m-preload', '');
        document.head.appendChild(link);
      });
    }
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 1800 });
    else setTimeout(run, 900);
  })();

  /* ---------- language layer: the picker script mounts itself when present ---------- */
  (function () {
    if (document.querySelector('script[data-i18n-layer]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = '/i18n.css?v=1';
    l.setAttribute('data-i18n-layer', '');
    document.head.appendChild(l);
    var s = document.createElement('script');
    s.src = '/i18n.js?v=1';
    s.defer = true;
    s.setAttribute('data-i18n-layer', '');
    document.head.appendChild(s);
  })();

  var BASE = 'https://rl-career-mode.vercel.app';
  var nav = document.getElementById('tabs');
  var page = document.body.getAttribute('data-page') || '';

  /* ---------- active tab ---------- */
  function pageOf(item) {
    if (item.hasAttribute('data-tab')) return item.getAttribute('data-tab');
    var href = item.getAttribute('href') || '';
    return href.replace(/\/+$/, '').replace(/^\//, '') || 'hub';
  }
  var aliases = { dashboard: 'player', match3d: 'matches', 'score-reader': 'tournaments', team: 'tournaments', tournament: 'tournaments', ocr: 'tournaments' };
  var current = aliases[page] || page;

  if (nav) {
    var items = Array.prototype.slice.call(nav.querySelectorAll('.tab'));
    var found = false;
    items.forEach(function (item) {
      var key = aliases[pageOf(item)] || pageOf(item);
      var isCurrent = !found && current && key === current;
      if (isCurrent) found = true;
      item.classList.toggle('active', isCurrent);
      if (item.tagName === 'A') {
        if (isCurrent) item.setAttribute('aria-current', 'page');
        else item.removeAttribute('aria-current');
      }
    });
  }

  /* ---------- mobile more menu ---------- */
  if (nav) {
    var more = document.createElement('button');
    more.type = 'button';
    more.className = 'tab tab-more m-morph';
    more.innerHTML = 'More<span class="m-ico" aria-hidden="true"><i></i><i></i></span>';
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-controls', 'shellMore');

    var fifth = nav.children[4];
    if (fifth && fifth.nextSibling) nav.insertBefore(more, fifth.nextSibling);
    else nav.appendChild(more);

    var sheet = document.createElement('div');
    sheet.className = 'shell-sheet';
    sheet.id = 'shellMore';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'All pages');
    sheet.innerHTML =
      '<div class="shell-sheet-backdrop" data-shell-close></div>' +
      '<div class="shell-sheet-panel" role="document">' +
      '<div class="shell-sheet-head"><h2>All pages</h2>' +
      '<button type="button" class="shell-sheet-close" data-shell-close aria-label="Close menu">×</button></div>' +
      '<div class="shell-sheet-grid" id="shellMoreGrid"></div>' +
      '<p class="shell-sheet-note">Press Esc to close.</p>' +
      '</div>';
    document.body.appendChild(sheet);

    var grid = sheet.querySelector('#shellMoreGrid');
    Array.prototype.slice.call(nav.querySelectorAll('.tab')).forEach(function (item) {
      if (item === more) return;
      var key = aliases[pageOf(item)] || pageOf(item);
      var label = (item.textContent || '').trim();
      var node;
      if (item.tagName === 'A') {
        node = document.createElement('a');
        node.href = item.getAttribute('href');
      } else {
        node = document.createElement('button');
        node.type = 'button';
        node.addEventListener('click', function () {
          item.click();
          closeSheet();
        });
      }
      node.textContent = label;
      if (current && key === current) node.setAttribute('aria-current', 'page');
      grid.appendChild(node);
    });

    function addSheetLink(href, label, key) {
      if (grid.querySelector('a[href="' + href + '"]')) return;
      var a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      if (key && page === key) a.setAttribute('aria-current', 'page');
      grid.appendChild(a);
    }
    addSheetLink('/score-reader', 'Score reader', 'score-reader');
    addSheetLink('/pickems', "Pick'ems", 'pickems');
    addSheetLink('/match3d.html', '3D match viewer', page === 'matches' ? 'matches' : 'match3d');
    addSheetLink('/ocr', 'OCR beta', 'ocr');

    var lastFocus = null;

    function openSheet() {
      lastFocus = document.activeElement;
      sheet.classList.add('open');
      more.setAttribute('aria-expanded', 'true');
      document.documentElement.style.overflow = 'hidden';
      var first = sheet.querySelector('.shell-sheet-close');
      if (first) first.focus();
    }

    function closeSheet() {
      if (!sheet.classList.contains('open')) return;
      sheet.classList.remove('open');
      more.setAttribute('aria-expanded', 'false');
      document.documentElement.style.overflow = '';
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    more.addEventListener('click', function (e) {
      /* game.js routes every #tabs .tab click; keep the More button out of it */
      e.preventDefault();
      e.stopPropagation();
      if (sheet.classList.contains('open')) closeSheet();
      else openSheet();
    });

    sheet.addEventListener('click', function (e) {
      if (e.target.closest('[data-shell-close]')) closeSheet();
    });

    document.addEventListener('keydown', function (e) {
      if (!sheet.classList.contains('open')) return;
      if (e.key === 'Escape') {
        closeSheet();
        return;
      }
      if (e.key !== 'Tab') return;
      var focusable = sheet.querySelectorAll('a[href], button:not([disabled])');
      if (!focusable.length) return;
      var firstEl = focusable[0];
      var lastEl = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 760) closeSheet();
    });
    window.shellCloseMenu = closeSheet;
  }

  /* ---------- site footer ---------- */
  function dataDate() {
    try {
      if (window.RL_TOURNAMENTS && window.RL_TOURNAMENTS.generated) {
        return String(window.RL_TOURNAMENTS.generated).slice(0, 10);
      }
      if (window.PRO_PLAYERS_META) {
        var meta = window.PRO_PLAYERS_META;
        if (meta.updated) return String(meta.updated).slice(0, 10);
        if (meta.generated) return String(meta.generated).slice(0, 10);
      }
    } catch (err) {
      /* ignore */
    }
    return '';
  }

  if (nav && !document.querySelector('.site-foot')) {
    var foot = document.createElement('footer');
    foot.className = 'site-foot';
    foot.setAttribute('role', 'contentinfo');
    var stamp = dataDate();
    foot.innerHTML =
      '<div class="site-foot-inner">' +
      '<div>' +
      '<p class="site-foot-brand">Road To Pro</p>' +
      '<p>A fan-made Rocket League tournament site. Every RLCS event, its teams, results, rankings and stats.</p>' +
      '<p class="site-foot-note">Not affiliated with Psyonix or Epic Games. Team names and marks belong to their owners.</p>' +
      '</div>' +
      '<div><h3>Explore</h3>' +
      '<a href="/tournaments">Tournaments</a>' +
      '<a href="/rankings">Power rankings</a>' +
      '<a href="/stats">Stats centre</a>' +
      '<a href="/season">Season points</a>' +
      '<a href="/database">Pro database</a>' +
      '<a href="/following">Following</a>' +
      '<a href="/simulator">Simulator</a>' +
      '<a href="/pickems">Pick\'ems</a>' +
      '<a href="/score-reader">Score reader</a>' +
      '<a href="/match3d.html">3D match viewer</a>' +
      '<a href="/terms">Terms of Service</a>' +
      '</div>' +
      '<div><h3>Data</h3>' +
      '<a href="https://liquipedia.net/rocketleague" target="_blank" rel="noopener">Liquipedia</a>' +
      '<a href="https://www.blast.tv" target="_blank" rel="noopener">BLAST.tv</a>' +
      '<a href="https://en.wikipedia.org/wiki/Rocket_League" target="_blank" rel="noopener">Wikipedia</a>' +
      (stamp ? '<p class="site-foot-note" style="margin-top:8px">Data updated ' + stamp + '</p>' : '') +
      '</div>' +
      '</div>';
    document.body.appendChild(foot);
  }
})();
