/* start.gg live scores and upcoming open events.
   Reads window.RL_STARTGG (assets/startgg.js) and fills the empty blocks on the
   home page (#hubStartgg) and the tournaments page (#tpxSggList). Read-only. */
(function () {
  'use strict';

  var data = window.RL_STARTGG || {};
  var liveRaw = Array.isArray(data.live) ? data.live : [];
  var upcomingRaw = Array.isArray(data.upcoming) ? data.upcoming : [];
  var hosts = [];
  var homeList = document.getElementById('hubStartgg');
  if (homeList) hosts.push({ list: homeList, group: document.getElementById('hubStartggGroup'), meta: document.getElementById('hubStartggMeta') });
  var tourList = document.getElementById('tpxSggList');
  if (tourList) hosts.push({ list: tourList, group: document.getElementById('tpxStartgg'), meta: document.getElementById('tpxSggCount') });
  if (!hosts.length) return;

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function t(key) {
    try {
      if (window.RTPI18N && typeof window.RTPI18N.t === 'function') return window.RTPI18N.t(key);
    } catch (e) { /* ignore */ }
    return key;
  }
  function lang() {
    try {
      if (window.RTPI18N && typeof window.RTPI18N.lang === 'function') return window.RTPI18N.lang();
    } catch (e) { /* ignore */ }
    return 'en';
  }
  function httpUrl(url) {
    return /^https:\/\/www\.start\.gg\/[A-Za-z0-9_\-./%]+$/.test(String(url || '')) ? url : '';
  }
  function timeOf(d) {
    try {
      return new Intl.DateTimeFormat(lang(), { hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    } catch (e) {
      return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    }
  }
  function dateOf(d) {
    try {
      return new Intl.DateTimeFormat(lang(), { day: 'numeric', month: 'short' }).format(d);
    } catch (e) {
      return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
    }
  }

  /* A live set is shown only when it started in the last 6 hours. Old data
     can then never show "Live" forever. */
  function liveRows(now) {
    return liveRaw.filter(function (m) {
      if (!m || !m.a || !m.b || !httpUrl(m.url)) return false;
      var t0 = Date.parse(m.startedAt || '');
      if (!isFinite(t0)) return false;
      return now - t0 <= 6 * 3600000 && t0 - now <= 10 * 60000;
    }).slice(0, 8);
  }

  function upcomingRows(now) {
    return upcomingRaw.filter(function (ev) {
      if (!ev || !ev.name || !httpUrl(ev.url)) return false;
      var end = Date.parse(ev.endAt || ev.startAt || '');
      return isFinite(end) && end >= now - 30 * 60000;
    }).slice(0, 6);
  }

  function liveHtml(m) {
    var hasScore = m.sa != null && m.sb != null;
    var score = hasScore ? esc(m.sa) + ' – ' + esc(m.sb) : 'vs';
    var meta = [m.round, m.event].filter(Boolean).join(' · ');
    return '<a class="sgg-row is-live" href="' + esc(m.url) + '" target="_blank" rel="noopener" title="' + esc(t('Open on start.gg')) + '">' +
      '<span class="sgg-tag">' + esc(t('Live')) + '</span>' +
      '<span class="sgg-main"><b><span class="sgg-team">' + esc(m.a) + '</span>' +
      '<span class="sgg-score">' + score + '</span>' +
      '<span class="sgg-team">' + esc(m.b) + '</span></b>' +
      (meta ? '<small>' + esc(meta) + '</small>' : '') +
      '</span><span class="sgg-go" aria-hidden="true">↗</span></a>';
  }

  function upcomingHtml(ev, now) {
    var start = new Date(ev.startAt);
    if (isNaN(start.getTime())) return '';
    var today = new Date(now);
    today.setHours(0, 0, 0, 0);
    var day = new Date(start);
    day.setHours(0, 0, 0, 0);
    var diff = Math.round((day.getTime() - today.getTime()) / 86400000);
    var when = diff === 0 ? t('Today') : diff === 1 ? t('Tomorrow') : dateOf(start);
    var meta = [];
    if (ev.teams != null) meta.push('<span>' + esc(ev.teams + ' ' + t('teams')) + '</span>');
    if (ev.where) meta.push('<span>' + esc(ev.where) + '</span>');
    else if (ev.online) meta.push('<span>' + esc(t('Online')) + '</span>');
    return '<a class="sgg-row" href="' + esc(ev.url) + '" target="_blank" rel="noopener" title="' + esc(t('Open on start.gg')) + '">' +
      '<span class="sgg-when"><b>' + esc(when) + '</b><i>' + esc(timeOf(start)) + '</i></span>' +
      '<span class="sgg-main"><b>' + esc(ev.name) + '</b>' +
      (meta.length ? '<small>' + meta.join(' · ') + '</small>' : '') +
      '</span><span class="sgg-go" aria-hidden="true">↗</span></a>';
  }

  function render() {
    var now = Date.now();
    var live = liveRows(now);
    var upcoming = upcomingRows(now);
    var html = live.map(liveHtml).join('') + upcoming.map(function (ev) { return upcomingHtml(ev, now); }).join('');
    var count = live.length + ' live · ' + upcoming.length + ' upcoming';
    hosts.forEach(function (host) {
      if (host.group) host.group.hidden = !html;
      if (host.list) host.list.innerHTML = html;
      if (host.meta) host.meta.textContent = html ? count : '';
    });
  }

  render();
  /* The language layer loads after this script on most pages. Re-render when
     the language changes so "Today", "Tomorrow" and the date format follow it. */
  document.addEventListener('rtp-lang-change', render);
})();
