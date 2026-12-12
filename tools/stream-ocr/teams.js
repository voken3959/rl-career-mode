'use strict';

/* Read the two team names from the stream title, for example
   "Shopify Rebellion vs Team Vitality | Lower Round 3". The overlay order is
   treated as the title order: the first name is the left team. */
function splitTitle(title) {
  const text = String(title || '').replace(/\s+/g, ' ').trim();
  const parts = text.split(/\s+(?:vs\.?|v\.?|versus)\s+/i);
  const clean = function (value) {
    return String(value || '').replace(/\s*\|.*$/, '').replace(/^.*:\s*/, '').trim() || null;
  };
  if (parts.length < 2) return { teamA: null, teamB: null };
  return { teamA: clean(parts[0]), teamB: clean(parts[1]) };
}

/* A short tag is trusted only when it matches the title team: initials
   ("SR" for Shopify Rebellion), the first three letters ("FUR" for FURIA),
   the last three letters ("VIT" for Team Vitality), or a prefix ("M8"). */
function tagMatchesName(tag, name) {
  if (!tag || !name) return false;
  const words = String(name).toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const initials = words.map(function (word) { return word.charAt(0); }).join('');
  const first = words[0].slice(0, 3);
  const last = words[words.length - 1].slice(0, 3);
  const compact = words.join('');
  return tag === initials || tag === first || tag === last || compact.indexOf(tag) === 0;
}

module.exports = { splitTitle: splitTitle, tagMatchesName: tagMatchesName };
