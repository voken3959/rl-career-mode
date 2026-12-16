/* Road To Pro — local country badges.
 * Flags are drawn as CSS badges (see /assets/flags.css). No images, no
 * third-party requests. Unknown or invalid codes return an empty string.
 * Public API: window.rtpFlagHtml(code, extraClass) -> HTML string.
 */
(function () {
  'use strict';

  function flagHtml(code, extraClass) {
    var c = String(code == null ? '' : code).toLowerCase();
    if (!/^[a-z]{2}$/.test(c)) return '';
    var cc = c.toUpperCase();
    var extra = extraClass ? String(extraClass).replace(/[^a-zA-Z0-9 _-]/g, '').trim() : '';
    return '<span class="rtp-flag' + (extra ? ' ' + extra : '') + '" role="img" aria-label="' + cc + '" title="' + cc + '">' + cc + '</span>';
  }

  window.rtpFlagHtml = flagHtml;
})();
