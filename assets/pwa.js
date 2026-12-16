/* Road To Pro — install prompt and update toast.
 * Registers /sw.js, offers "Reload" when a new worker is waiting,
 * and shows a small install chip on phones before installation.
 * Styles are injected here so no page CSS has to change.
 */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;

  var STORE_KEY = 'rtp.install.hidden';
  var standalone = false;
  try {
    standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  } catch (err) { standalone = false; }

  function store(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (err) { /* private mode */ }
  }
  function stored(key) {
    try { return localStorage.getItem(key); } catch (err) { return null; }
  }

  var css =
    '.rtp-pwa{position:fixed;z-index:9999;font-family:inherit;' +
    'font-size:13px;line-height:1.35;color:#e8ebf0;' +
    'background:#161a22;border:1px solid rgba(255,255,255,.14);border-radius:12px;' +
    'box-shadow:0 18px 40px rgba(0,0,0,.55);padding:12px 14px;' +
    'display:flex;align-items:center;gap:12px;max-width:calc(100vw - 24px)}' +
    '.rtp-pwa[hidden]{display:none!important}' +
    '.rtp-pwa-toast{bottom:16px;left:50%;transform:translateX(-50%)}' +
    '.rtp-pwa-install{bottom:16px;left:16px;padding:0}' +
    '.rtp-pwa-txt{display:flex;flex-direction:column;gap:2px;min-width:0}' +
    '.rtp-pwa-txt strong{font-weight:700;color:#fff}' +
    '.rtp-pwa-txt span{color:#8b94a4;font-size:12px}' +
    '.rtp-pwa-btn{border:0;border-radius:8px;background:#ffd23f;color:#0d1016;' +
    'font:inherit;font-weight:700;padding:8px 12px;cursor:pointer;white-space:nowrap}' +
    '.rtp-pwa-btn:hover{background:#ffdc68}' +
    '.rtp-pwa-btn.ghost{background:transparent;color:#c8ceda;border:1px solid rgba(255,255,255,.16);' +
    'padding:7px 10px;font-weight:600}' +
    '.rtp-pwa-close{border:0;background:transparent;color:#8b94a4;font-size:18px;line-height:1;' +
    'cursor:pointer;padding:2px 4px;align-self:flex-start}' +
    '.rtp-pwa-close:hover{color:#fff}' +
    '@media (max-width:520px){.rtp-pwa-toast{left:12px;right:12px;transform:none;justify-content:space-between}}' +
    '@media (prefers-reduced-motion:no-preference){.rtp-pwa{animation:rtpPwaIn .18s ease-out}' +
    '@keyframes rtpPwaIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}}';

  var style = document.createElement('style');
  style.id = 'rtp-pwa-style';
  style.textContent = css;

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }

  function boot() {
    document.head.appendChild(style);
    registerWorker();
    installChip();
  }

  /* ---------- updates ---------- */
  var updateToast = null;
  var reloading = false;

  /* The worker now waits for our go-ahead on updates (first install still
     activates at once). When it takes over after the Reload click, the
     controllerchange event fires and we reload once. */
  if (navigator.serviceWorker) {
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!reloading) return;
      reloading = false;
      location.reload();
    });
  }

  function showUpdate(worker) {
    if (updateToast && !updateToast.hidden) return;
    if (!updateToast) {
      updateToast = document.createElement('div');
      updateToast.className = 'rtp-pwa rtp-pwa-toast';
      updateToast.setAttribute('role', 'status');
      updateToast.setAttribute('aria-live', 'polite');
      updateToast.innerHTML =
        '<div class="rtp-pwa-txt"><strong>New version ready</strong><span>Reload to get the latest build.</span></div>' +
        '<button type="button" class="rtp-pwa-btn">Reload</button>' +
        '<button type="button" class="rtp-pwa-close" aria-label="Dismiss update">×</button>';
      document.body.appendChild(updateToast);
      updateToast.querySelector('.rtp-pwa-btn').addEventListener('click', function () {
        if (!worker) { location.reload(); return; }
        reloading = true;
        worker.postMessage({ type: 'SKIP_WAITING' });
        /* Fallback reload if the new worker cannot take over in time. */
        setTimeout(function () {
          if (!reloading) return;
          reloading = false;
          location.reload();
        }, 1500);
      });
      updateToast.querySelector('.rtp-pwa-close').addEventListener('click', function () {
        updateToast.hidden = true;
      });
    }
    updateToast.hidden = false;
  }

  function registerWorker() {
    if (!navigator.serviceWorker) return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(function (reg) {
        if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);

        reg.addEventListener('updatefound', function () {
          var worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', function () {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate(worker);
          });
        });

        setInterval(function () { reg.update().catch(function () {}); }, 60 * 60 * 1000);
      }).catch(function () { /* offline or blocked */ });
    });
  }

  /* ---------- install chip ---------- */
  var deferredPrompt = null;
  var chip = null;
  var narrow = window.matchMedia('(max-width: 900px)');

  function hideChip() {
    if (chip) chip.hidden = true;
    chip = null;
  }

  function showChip() {
    if (!deferredPrompt || chip || standalone || stored(STORE_KEY) === '1' || !narrow.matches) return;
    if (document.querySelector('.rtp-pwa-install')) return;

    chip = document.createElement('div');
    chip.className = 'rtp-pwa rtp-pwa-install';
    chip.innerHTML =
      '<button type="button" class="rtp-pwa-btn" style="padding:10px 14px">Install app</button>' +
      '<button type="button" class="rtp-pwa-close" aria-label="Not now">×</button>';
    document.body.appendChild(chip);

    chip.querySelector('.rtp-pwa-btn').addEventListener('click', function () {
      if (!deferredPrompt) { hideChip(); return; }
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        hideChip();
      }).catch(function () { deferredPrompt = null; hideChip(); });
    });
    chip.querySelector('.rtp-pwa-close').addEventListener('click', function () {
      store(STORE_KEY, '1');
      hideChip();
    });

    if (typeof narrow.addEventListener === 'function') {
      narrow.addEventListener('change', function (event) { if (!event.matches) hideChip(); });
    }
  }

  function installChip() {
    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferredPrompt = event;
      showChip();
    });
    window.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      store(STORE_KEY, '1');
      hideChip();
    });
  }

  ready(boot);
})();
