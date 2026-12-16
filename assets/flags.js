/* Road To Pro — local country flags.
 * Flag images live in /assets/flags/<cc>.png. No third-party requests at run time.
 * Unknown or invalid codes return an empty string.
 * Public API: window.rtpFlagHtml(code, extraClass) -> HTML string.
 */
(function () {
  'use strict';

  function flagHtml(code, extraClass) {
    var c = String(code == null ? '' : code).toLowerCase();
    if (!/^[a-z]{2}$/.test(c)) return '';
    var cc = c.toUpperCase();
    var extra = extraClass ? String(extraClass).replace(/[^a-zA-Z0-9 _-]/g, '').trim() : '';
    return '<img class="rtp-flag' + (extra ? ' ' + extra : '') + '" src="/assets/flags/' + c + '.png" alt="' + cc + '" title="' + cc + '" width="20" height="13" loading="lazy" decoding="async">';
  }

  window.rtpFlagHtml = flagHtml;
})();
