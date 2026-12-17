/* Road To Pro — motion layer. Loaded on every page by shell.js.
   1  Press: a button shrinks, then springs back.
   2  Tab highlight: the highlight slides from the old tab to the new one.
   3  Numbers: a changed number counts up to its new value.
   4  Cards: the event panel grows from the row that was tapped.
   5  Magnetic: a button leans a little toward the mouse.
   7  Icon morph: the More chevron turns into an X.
   8  Expanding button: the star button shows its label on hover or focus.
   9  Slide: forward comes from the right, back returns from the left.
   10 Sorting: rows glide to their new place. Following rows can be dragged.
   11 Interruptible: a new input continues from the current value or place.
   12 Undo: a removed team leaves and comes back to the same place.
   All motion is off under prefers-reduced-motion; the undo toast still shows. */
(function () {
  'use strict';
  if (window.__rtpMotion) return;
  window.__rtpMotion = true;

  var doc = document;
  var root = doc.documentElement;
  var SPRING = 'cubic-bezier(.34,1.56,.64,1)';
  var EASE = 'cubic-bezier(.22,.8,.24,1)';
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var fine = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function css(el, prop, val) { if (el && el.style) el.style.setProperty(prop, val); }
  function animate(el, frames, opts) {
    if (!el || !el.animate || reduce) return null;
    try { return el.animate(frames, opts); } catch (err) { return null; }
  }

  /* ---------- 1 + 5: press spring and magnetic lean ---------- */

  var PRESS = 'button, .rd-btn, .tab, .icon-btn, .hub-row, .hub-tile, .fol-remove, .tpx-reset, .tpx-spoiler, .m-drag';

  function markPressables() {
    $$(PRESS).forEach(function (el) { el.classList.add('m-pressable'); });
  }

  function setupPress() {
    doc.addEventListener('pointerdown', function (e) {
      var t = e.target && e.target.closest ? e.target.closest(PRESS) : null;
      if (!t || t.disabled) return;
      t.classList.add('m-pressable', 'm-down');
    }, true);
    function release() {
      $$('.m-down').forEach(function (el) { el.classList.remove('m-down'); });
    }
    doc.addEventListener('pointerup', release, true);
    doc.addEventListener('pointercancel', release, true);
    window.addEventListener('blur', release);
    window.addEventListener('pagehide', release);
  }

  function setupMagnetic() {
    if (!fine) return;
    var MAG = '.rd-btn, .icon-btn, .tpx-views button, .tpx-chips button, .shell-sheet-close, .tpx-reset, .tpx-spoiler, .m-drag, .m-toast-btn';
    var cur = null, rect = null, queued = false, px = 0, py = 0;
    function rest(el) {
      if (!el) return;
      css(el, '--m-mx', '0px'); css(el, '--m-my', '0px');
      el.style.willChange = '';
    }
    function move() {
      queued = false;
      if (!cur || !rect) return;
      var mx = ((px - (rect.left + rect.width / 2)) / (rect.width / 2)) * 4.5;
      var my = ((py - (rect.top + rect.height / 2)) / (rect.height / 2)) * 3.5;
      if (!isFinite(mx) || !isFinite(my)) return;
      css(cur, '--m-mx', mx.toFixed(2) + 'px');
      css(cur, '--m-my', my.toFixed(2) + 'px');
    }
    doc.addEventListener('pointermove', function (e) {
      var t = e.target && e.target.closest ? e.target.closest(MAG) : null;
      if (t !== cur) {
        rest(cur);
        cur = t; rect = null;
        if (cur) {
          cur.classList.add('m-pressable');
          rect = cur.getBoundingClientRect();
          if (rect.width < 2 || rect.height < 2) { cur = null; rect = null; return; }
          cur.style.willChange = 'transform';
        }
      }
      if (!cur) return;
      px = e.clientX; py = e.clientY;
      if (!queued) { queued = true; requestAnimationFrame(move); }
    }, { passive: true });
    root.addEventListener('pointerleave', function () { rest(cur); cur = null; rect = null; });
  }

  /* ---------- 3: numbers count up to a new value ---------- */

  function setupCountUp() {
    if (reduce) return;
    var els = $$('#headerStats .hstat-value, [data-countup]');
    if (!els.length) return;
    var states = new WeakMap();

    function parse(text) {
      var m = /^(\D*?)([\d,]+(?:\.\d+)?)(\D*)$/.exec(String(text).trim());
      if (!m) return null;
      var num = Number(m[2].replace(/,/g, ''));
      if (!isFinite(num)) return null;
      return { pre: m[1], num: num, post: m[3], comma: m[2].indexOf(',') >= 0 };
    }
    function fmt(v, info) {
      var n = Math.round(v);
      return info.pre + (info.comma ? n.toLocaleString('en-US') : String(n)) + info.post;
    }
    function run(el, info) {
      var st = states.get(el);
      if (!st) { st = { cur: 0, raf: 0, info: info }; states.set(el, st); }
      var from = st.cur, to = info.num;
      st.info = info;
      /* 11: a new target mid-tween starts from the value on screen now. */
      if (st.raf) cancelAnimationFrame(st.raf);
      var t0 = performance.now(), dur = 620;
      function step(now) {
        var p = Math.min(1, (now - t0) / dur);
        var e = 1 - Math.pow(1 - p, 3);
        st.cur = p < 1 ? from + (to - from) * e : to;
        var text = fmt(st.cur, info);
        if (el.textContent !== text) el.textContent = text;
        el.__mRaw = text;
        if (p < 1) st.raf = requestAnimationFrame(step);
      }
      st.raf = requestAnimationFrame(step);
    }
    function watch(el) {
      el.__mRaw = el.textContent;
      var info = parse(el.textContent);
      if (info && info.num > 0) {
        el.textContent = fmt(0, info);
        el.__mRaw = el.textContent;
        run(el, info);
      }
      new MutationObserver(function () {
        var raw = el.textContent;
        if (raw === el.__mRaw) return;
        var next = parse(raw);
        if (!next) { el.__mRaw = raw; return; }
        var st = states.get(el);
        if (st && st.info && st.info.num === next.num) { el.__mRaw = raw; return; }
        run(el, next);
      }).observe(el, { childList: true, characterData: true, subtree: true });
    }
    els.forEach(watch);
  }

  /* ---------- 2: the tab highlight slides ---------- */

  function makeIndicator(rootEl, activeSel, storeKey, forcedFromX) {
    if (reduce) return null;
    var ind = doc.createElement('span');
    ind.className = 'm-ind';
    ind.setAttribute('aria-hidden', 'true');
    /* Append last: the tab :nth-child rules on mobile must not shift. */
    rootEl.appendChild(ind);
    rootEl.classList.add('m-has-ind');

    function measure() {
      var el = rootEl.querySelector(activeSel);
      if (!el) return null;
      var rr = rootEl.getBoundingClientRect();
      var er = el.getBoundingClientRect();
      if (!er.width) return null;
      return {
        x: Math.round(er.left - rr.left - rootEl.clientLeft + rootEl.scrollLeft),
        y: Math.round(er.top - rr.top - rootEl.clientTop + rootEl.scrollTop),
        w: Math.round(er.width),
        h: Math.round(er.height)
      };
    }
    function place(fromX) {
      var m = measure();
      if (!m) { ind.style.opacity = '0'; return; }
      ind.style.opacity = '1';
      ind.style.height = m.h + 'px';
      if (typeof fromX === 'number' && isFinite(fromX) && Math.abs(fromX - m.x) > 2) {
        ind.style.transition = 'none';
        ind.style.width = m.w + 'px';
        ind.style.transform = 'translate(' + Math.round(fromX) + 'px,' + m.y + 'px)';
        void ind.offsetWidth;
        ind.style.transition = '';
        requestAnimationFrame(function () {
          ind.style.transform = 'translate(' + m.x + 'px,' + m.y + 'px)';
        });
      } else {
        ind.style.width = m.w + 'px';
        ind.style.transform = 'translate(' + m.x + 'px,' + m.y + 'px)';
      }
    }

    var first = null;
    if (storeKey) {
      try { first = sessionStorage.getItem(storeKey); sessionStorage.removeItem(storeKey); } catch (err) { first = null; }
    } else if (typeof forcedFromX === 'number' && isFinite(forcedFromX)) {
      first = String(forcedFromX);
    }
    place(first != null && first !== '' ? Number(first) : undefined);

    new MutationObserver(function () { place(); }).observe(rootEl, {
      subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'aria-current', 'aria-selected']
    });
    var rid = 0;
    window.addEventListener('resize', function () {
      cancelAnimationFrame(rid);
      rid = requestAnimationFrame(function () { place(); });
    });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { place(); }).catch(function () {});
    window.addEventListener('pageshow', function () { place(); });
    return ind;
  }

  function setupTabs() {
    if (reduce) return;
    var tabs = doc.getElementById('tabs');
    if (tabs) {
      var ind = makeIndicator(tabs, '.tab.active', 'm:tabx');
      if (ind) {
        tabs.addEventListener('click', function (e) {
          var a = e.target && e.target.closest ? e.target.closest('.tab') : null;
          if (!a || !a.getAttribute('href')) return;
          var m = /translate\((-?[\d.]+)px/.exec(ind.style.transform || '');
          if (!m) return;
          try { sessionStorage.setItem('m:tabx', m[1]); } catch (err) {}
        }, true);
      }
    }
    var views = doc.getElementById('tpxViews');
    if (views) makeIndicator(views, 'button.on, button[aria-pressed="true"]', null);
  }

  /* The event panel is rebuilt on every tab press: keep the old highlight
     position, then let the new highlight slide from there. */
  function setupDrawerTabs() {
    if (reduce) return;
    var drawer = doc.getElementById('tpxDrawer');
    if (!drawer) return;
    var prevX = null;
    doc.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('#tpxDrawer .tpx-tabs button') : null;
      if (!b) return;
      var ind = drawer.querySelector('.tpx-tabs .m-ind');
      if (!ind) return;
      var m = /translate\((-?[\d.]+)px/.exec(ind.style.transform || '');
      if (m) prevX = Number(m[1]);
    }, true);
    function wire() {
      var bar = drawer.querySelector('.tpx-tabs');
      if (!bar || bar.querySelector('.m-ind')) return;
      var x = prevX;
      prevX = null;
      makeIndicator(bar, 'button.on, [aria-selected="true"]', null, x);
    }
    new MutationObserver(wire).observe(drawer, { childList: true, subtree: true });
    wire();
  }

  /* ---------- 4 + 9: the panel grows from the row; closing returns from the left ---------- */

  function setupDrawer() {
    if (reduce) return;
    var last = null;
    doc.addEventListener('pointerdown', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('#tpxBody tr, .hub-row') : null;
      if (!row) return;
      var r = row.getBoundingClientRect();
      last = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      try { sessionStorage.setItem('m:rowy', String(Math.round(last.y))); } catch (err) {}
    }, true);
    ['tpxDrawer', 'tpxMatch'].forEach(function (id) {
      var el = doc.getElementById(id);
      if (!el) return;
      var wasHidden = el.hidden;
      new MutationObserver(function () {
        if (el.hidden === wasHidden) return;
        wasHidden = el.hidden;
        if (!el.hidden) {
          var r = el.getBoundingClientRect();
          var oy = last ? last.y - r.top : NaN;
          if (!isFinite(oy)) {
            /* a new page: use the row height saved before the tap, if any */
            try {
              var saved = Number(sessionStorage.getItem('m:rowy'));
              sessionStorage.removeItem('m:rowy');
              if (isFinite(saved) && saved > 0) oy = Math.max(40, Math.min(r.height - 40, saved - r.top));
            } catch (err) {}
          }
          oy = isFinite(oy) ? Math.max(0, Math.min(r.height, oy)) : r.height * 0.45;
          var ox = last ? Math.max(0, Math.min(r.width, last.x - r.left)) : r.width;
          animate(el, [
            { transform: 'translateX(34px) scale(.95)', opacity: 0, transformOrigin: ox + 'px ' + oy + 'px' },
            { transform: 'none', opacity: 1, transformOrigin: ox + 'px ' + oy + 'px' }
          ], { duration: 380, easing: SPRING });
        } else if (id === 'tpxDrawer') {
          animate(doc.getElementById('main'), [
            { transform: 'translateX(-18px)', opacity: .55 },
            { transform: 'none', opacity: 1 }
          ], { duration: 300, easing: EASE });
        } else {
          animate(doc.querySelector('#tpxDrawer .tpx-dbody'), [
            { transform: 'translateX(-18px)', opacity: .55 },
            { transform: 'none', opacity: 1 }
          ], { duration: 280, easing: EASE });
        }
      }).observe(el, { attributes: true, attributeFilter: ['hidden'] });
    });
  }

  /* ---------- 10: sorted rows glide to their new place ---------- */

  function setupSortFlip() {
    var body = doc.getElementById('tpxBody');
    if (!body || reduce) return;
    var pending = null, timer = 0;

    function keyOf(tr) {
      return tr.getAttribute('data-open') || tr.getAttribute('data-id') || tr.getAttribute('data-key') || '';
    }
    function snap() {
      var m = {};
      $$('tr', body).forEach(function (tr) { var k = keyOf(tr); if (k) m[k] = tr.getBoundingClientRect(); });
      return m;
    }
    function take() {
      pending = snap();
      clearTimeout(timer);
      timer = setTimeout(function () { pending = null; }, 1400);
    }
    function flip(m) {
      if (!m) return;
      $$('tr', body).forEach(function (tr) {
        var k = keyOf(tr);
        var old = k ? m[k] : null;
        if (!old) return;
        var now = tr.getBoundingClientRect();
        var dx = old.left - now.left, dy = old.top - now.top;
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
        /* 11: the start is read from the place on screen now. */
        animate(tr, [
          { transform: 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)' },
          { transform: 'none' }
        ], { duration: 440, easing: EASE });
      });
    }
    new MutationObserver(function () {
      if (!pending) return;
      var m = pending; pending = null; clearTimeout(timer);
      flip(m);
    }).observe(body, { childList: true });

    function maybe(e) {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('#tpxHead, #tpxRegions, #tpxTypes, #tpxViews, #tpxReset, #tpxSpoiler, #tpxSeason, #tpxSearch')) take();
    }
    doc.addEventListener('click', maybe, true);
    doc.addEventListener('input', maybe, true);
    doc.addEventListener('change', maybe, true);
  }

  /* ---------- 10 + 12: Following page: drag reorder and undo ---------- */

  function setupFollowing() {
    var host = doc.getElementById('folContent');
    if (!host || !window.RTPFollow) return;
    var KEY = window.RTPFollow.key || 'rtp-follows-v1';

    function readStore() {
      try { return JSON.parse(localStorage.getItem(KEY) || 'null') || { teams: [], players: [] }; }
      catch (err) { return { teams: [], players: [] }; }
    }
    function writeStore(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (err) {} }
    function nameOf(li) { var n = li.querySelector('.fol-name'); return n ? n.textContent.trim() : ''; }
    function ordered(list) {
      return (Array.isArray(list) ? list.slice() : [])
        .sort(function (a, b) { return (b.at || 0) - (a.at || 0); })
        .map(function (x) { return x.name; });
    }

    /* keep this order for the next render: the page sorts by at, newest first */
    function persist() {
      var v = readStore();
      var base = Date.now();
      $$('#folContent .fol-list').forEach(function (ul) {
        var g = ul.closest('.fol-group');
        var head = g && g.querySelector('h2') ? g.querySelector('h2').textContent.trim().toLowerCase() : '';
        var bucket = head.indexOf('team') === 0 ? v.teams : v.players;
        if (!Array.isArray(bucket)) return;
        $$('.fol-item', ul).forEach(function (li, i) {
          var name = nameOf(li);
          bucket.forEach(function (x) { if (x && x.name === name) x.at = base - i; });
        });
      });
      writeStore(v);
    }

    function snap(exclude) {
      var m = new Map();
      $$('#folContent .fol-item').forEach(function (li) {
        if (li !== exclude) m.set(li, li.getBoundingClientRect());
      });
      return m;
    }
    function glide(prev, only) {
      $$('#folContent .fol-item').forEach(function (li) {
        if (li === only) return;
        var p = prev.get(li);
        if (!p) return;
        var r = li.getBoundingClientRect();
        var dy = p.top - r.top;
        if (Math.abs(dy) < 1) return;
        animate(li, [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 280, easing: EASE });
      });
    }

    var drag = null;

    function addHandles() {
      $$('#folContent .fol-item').forEach(function (li) {
        if (li.querySelector('.m-drag')) return;
        var h = doc.createElement('button');
        h.type = 'button';
        h.className = 'm-drag';
        h.setAttribute('aria-label', 'Move ' + nameOf(li) + '. Drag it, or press the Up and Down arrow keys.');
        h.innerHTML = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><circle cx="4" cy="3" r="1.1"></circle><circle cx="8" cy="3" r="1.1"></circle><circle cx="4" cy="6" r="1.1"></circle><circle cx="8" cy="6" r="1.1"></circle><circle cx="4" cy="9" r="1.1"></circle><circle cx="8" cy="9" r="1.1"></circle></svg>';
        li.insertBefore(h, li.firstChild);
        h.addEventListener('pointerdown', startDrag);
        h.addEventListener('keydown', keyMove);
      });
    }

    function startDrag(e) {
      if (e.button != null && e.button !== 0) return;
      var handle = e.currentTarget;
      var li = handle.closest('.fol-item');
      if (!li || drag) return;
      var ul = li.parentNode;
      e.preventDefault();
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      var r = li.getBoundingClientRect();
      var ph = doc.createElement('li');
      ph.className = 'm-placeholder';
      ph.setAttribute('aria-hidden', 'true');
      ph.style.height = r.height + 'px';
      ul.insertBefore(ph, li);
      li.classList.add('m-dragging');
      li.style.left = r.left + 'px';
      li.style.top = r.top + 'px';
      li.style.width = r.width + 'px';
      li.style.height = r.height + 'px';
      li.style.transform = 'translateY(0px)';

      drag = {
        li: li, ul: ul, ph: ph, handle: handle, id: e.pointerId,
        startY: e.clientY, startCenter: r.top + r.height / 2, baseTop: r.top, lastY: 0
      };
      drag.move = function (ev) { onDrag(ev); };
      drag.up = function (ev) { endDrag(ev); };
      handle.addEventListener('pointermove', drag.move);
      handle.addEventListener('pointerup', drag.up);
      handle.addEventListener('pointercancel', drag.up);
    }

    function onDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag;
      d.lastY = e.clientY - d.startY;
      d.li.style.transform = 'translateY(' + d.lastY + 'px)';
      var center = d.startCenter + d.lastY;
      var sibs = $$('.fol-item', d.ul).filter(function (x) { return x !== d.li; });
      var before = null;
      for (var i = 0; i < sibs.length; i++) {
        var b = sibs[i].getBoundingClientRect();
        if (center < b.top + b.height / 2) { before = sibs[i]; break; }
      }
      if ((before && d.ph.nextElementSibling === before) || (!before && d.ul.lastElementChild === d.ph)) return;
      /* the other rows move out of the way while the pointer is still down */
      var prev = snap(d.li);
      if (before) d.ul.insertBefore(d.ph, before);
      else d.ul.appendChild(d.ph);
      glide(prev, d.li);
    }

    function endDrag(e) {
      if (!drag) return;
      if (e && e.pointerId != null && e.pointerId !== drag.id) return;
      var d = drag;
      drag = null;
      d.handle.removeEventListener('pointermove', d.move);
      d.handle.removeEventListener('pointerup', d.up);
      d.handle.removeEventListener('pointercancel', d.up);
      try { d.handle.releasePointerCapture(d.id); } catch (err) {}
      var pr = d.ph.getBoundingClientRect();
      var a = animate(d.li, [
        { transform: 'translateY(' + d.lastY + 'px)' },
        { transform: 'translateY(' + (pr.top - d.baseTop) + 'px)' }
      ], { duration: 200, easing: EASE, fill: 'forwards' });
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        d.ul.insertBefore(d.li, d.ph);
        d.li.classList.remove('m-dragging');
        d.li.style.cssText = '';
        if (d.ph.parentNode) d.ph.parentNode.removeChild(d.ph);
        if (a) { try { a.cancel(); } catch (err) {} }
        persist();
        try { d.handle.focus({ preventScroll: true }); } catch (err) {}
      }
      if (a && a.finished) a.finished.then(finish, finish);
      else finish();
    }

    function keyMove(e) {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      var handle = e.currentTarget;
      var li = handle.closest('.fol-item');
      if (!li) return;
      var ul = li.parentNode;
      e.preventDefault();
      var prev = snap(null);
      if (e.key === 'ArrowUp' && li.previousElementSibling) ul.insertBefore(li, li.previousElementSibling);
      else if (e.key === 'ArrowDown' && li.nextElementSibling) ul.insertBefore(li.nextElementSibling, li);
      else return;
      glide(prev, null);
      persist();
      try { handle.focus({ preventScroll: true }); } catch (err) {}
    }

    var box = null;
    function toast(text, onUndo) {
      box = doc.getElementById('mToasts');
      if (!box) {
        box = doc.createElement('div');
        box.id = 'mToasts';
        box.setAttribute('role', 'status');
        box.setAttribute('aria-live', 'polite');
        doc.body.appendChild(box);
      }
      var t = doc.createElement('div');
      t.className = 'm-toast';
      var label = doc.createElement('span');
      label.textContent = text;
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'm-toast-btn m-pressable';
      b.textContent = 'Undo';
      t.appendChild(label);
      t.appendChild(b);
      box.appendChild(t);
      var closed = false, timer = 0;
      function close() {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        var a = animate(t, [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(12px)' }
        ], { duration: 180, easing: EASE });
        if (a) a.onfinish = function () { if (t.parentNode) t.parentNode.removeChild(t); };
        else if (t.parentNode) t.parentNode.removeChild(t);
      }
      b.addEventListener('click', function () {
        close();
        if (onUndo) onUndo();
      });
      timer = setTimeout(close, 6500);
      animate(t, [
        { opacity: 0, transform: 'translateY(16px) scale(.96)' },
        { opacity: 1, transform: 'none' }
      ], { duration: 320, easing: SPRING });
    }

    function restore(saved) {
      window.RTPFollow.toggle(saved.type, saved.name, saved.meta);
      var v = readStore();
      var bucket = saved.type === 'team' ? v.teams : v.players;
      if (Array.isArray(bucket)) {
        bucket.forEach(function (x) { if (x && x.name === saved.name) x.at = saved.at; });
        writeStore(v);
      }
      try {
        doc.dispatchEvent(new CustomEvent('rtp-follow-change', {
          detail: { type: saved.type, name: saved.name, following: true }
        }));
      } catch (err) {}
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          var li = $$('#folContent .fol-item').filter(function (x) { return nameOf(x) === saved.name; })[0];
          if (!li) return;
          var h = li.getBoundingClientRect().height;
          animate(li, [
            { height: '0px', opacity: 0, transform: 'translateX(26px)', overflow: 'hidden' },
            { height: h + 'px', opacity: 1, transform: 'none', overflow: 'hidden' }
          ], { duration: 460, easing: SPRING });
          try { li.scrollIntoView({ block: 'nearest' }); } catch (err) {}
        });
      });
    }

    doc.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-fol-remove]') : null;
      if (!btn || drag) return;
      e.preventDefault();
      e.stopPropagation();
      var type = btn.getAttribute('data-fol-remove');
      var name = btn.getAttribute('data-fol-name');
      var li = btn.closest('.fol-item');
      if (!li) return;
      var v = readStore();
      var bucket = type === 'team' ? v.teams : v.players;
      var row = (Array.isArray(bucket) ? bucket : []).filter(function (x) { return x && x.name === name; })[0] || {};
      var saved = {
        type: type, name: name,
        meta: { team: row.team || '', country: row.country || '' },
        at: row.at || Date.now()
      };
      var h = li.getBoundingClientRect().height;
      var gone = false, timer = 0;
      var anim = animate(li, [
        { height: h + 'px', opacity: 1, transform: 'none', overflow: 'hidden' },
        { height: '0px', opacity: 0, transform: 'translateX(26px)', overflow: 'hidden' }
      ], { duration: 240, easing: EASE, fill: 'forwards' });
      function finish() {
        if (gone) return;
        gone = true;
        window.RTPFollow.toggle(type, name);
      }
      timer = setTimeout(finish, 250);
      toast('Removed ' + name, function () {
        /* 11: Undo during the exit stops it at once and the row stays. */
        if (!gone) {
          clearTimeout(timer);
          if (anim) { try { anim.cancel(); } catch (err) {} }
          return;
        }
        restore(saved);
      });
    }, true);

    new MutationObserver(addHandles).observe(host, { childList: true, subtree: true });
    addHandles();
  }

  /* ---------- 8: the star button shows its label on demand ---------- */

  function setupExpandButtons() {
    $$('.icon-btn[href="/following"], .icon-btn[aria-label="Following"]').forEach(function (el) {
      if (el.querySelector('.m-label')) return;
      var s = doc.createElement('span');
      s.className = 'm-label';
      s.textContent = 'Following';
      el.appendChild(s);
      el.classList.add('m-expand');
    });
  }

  /* ---------- 9: forward and back between pages, where the browser can ---------- */

  (function viewTransitions() {
    if (reduce) return;
    var supported = 'onpagereveal' in window && window.CSS && CSS.supports && CSS.supports('view-transition-name: root');
    if (!supported) {
      root.classList.add('m-fallback');
      doc.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a || a.target || a.hasAttribute('download') || a.hasAttribute('data-no-flow')) return;
        var raw = a.getAttribute('href') || '';
        if (/^(mailto:|tel:|javascript:|#)/i.test(raw)) return;
        var url;
        try { url = new URL(a.href, location.href); } catch (err) { return; }
        if (url.origin !== location.origin) return;
        if (url.pathname === location.pathname && url.search === location.search) return;
        e.preventDefault();
        root.classList.add('m-leaving');
        setTimeout(function () { location.href = url.href; }, 160);
      });
      window.addEventListener('pageshow', function () { root.classList.remove('m-leaving'); });
      return;
    }
    window.addEventListener('pagereveal', function (ev) {
      if (!ev.viewTransition) return;
      var idx = 0, prev = NaN;
      try { idx = window.navigation && navigation.currentEntry ? navigation.currentEntry.index : 0; } catch (err) {}
      try { prev = Number(sessionStorage.getItem('m:vtidx')); } catch (err) {}
      root.setAttribute('data-mvt', isFinite(prev) && idx < prev ? 'back' : 'forward');
      try { sessionStorage.setItem('m:vtidx', String(idx)); } catch (err) {}
    });
  })();

  function boot() {
    setupCountUp();
    setupTabs();
    setupDrawer();
    setupDrawerTabs();
    setupSortFlip();
    setupFollowing();
    setupExpandButtons();
    if (!reduce) {
      markPressables();
      setupPress();
      setupMagnetic();
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
