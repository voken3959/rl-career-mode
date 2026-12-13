/* Read the RLCS broadcast scoreboard from one video frame.
   The crop positions are fractions of a 16:9 video frame. They match the
   BLAST RLCS overlay at the top centre: left score, clock, right score. */
'use strict';

const path = require('path');
const Jimp = require('jimp');
const { createWorker } = require('tesseract.js');

const LAYOUT = {
  /* The centre of each box only. The zero is drawn as the team logo, which is
     wide, so a narrow box turns that logo into an empty read, and an empty box
     with a clock on screen means 0. */
  /* The digit sits at the right side of its box, so the box must reach the
     right edge. A narrow box cut the right part of 1 and 2, and the read came
     back empty, which the page shows as 0. */
  left: { x0: 0.431, x1: 0.463 },
  leftL: { x0: 0.428, x1: 0.460 },
  leftR: { x0: 0.434, x1: 0.466 },
  clock: { x0: 0.469, x1: 0.534 },
  right: { x0: 0.547, x1: 0.567 },
  rightL: { x0: 0.541, x1: 0.561 },
  rightR: { x0: 0.553, x1: 0.573 },
  leftTag: { x0: 0.392, x1: 0.416, y0: 0.113, y1: 0.133 },
  rightTag: { x0: 0.585, x1: 0.609, y0: 0.113, y1: 0.133 },
  y0: 0.047,
  y1: 0.112
};

/* The series win pips sit under the score boxes: one slot per win for each
   team, with a centre marker between them. They are read by colour, not by
   OCR. Fractions of the video frame. */
const PIPS = { x0: 0.420, x1: 0.582, y0: 0.113, y1: 0.133 };

/* Work at this width. Bigger frames only cost time. */
const WORK_WIDTH = 960;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/* Stretch one channel to the full 0..255 range. The broadcast digits have a
   strong glow, so a plain grayscale image is not enough for Tesseract. */
function normalize(img) {
  const data = img.bitmap.data;
  let min = 255;
  let max = 0;
  img.scan(0, 0, img.bitmap.width, img.bitmap.height, function (x, y, idx) {
    const v = data[idx];
    if (v < min) min = v;
    if (v > max) max = v;
  });
  const range = Math.max(1, max - min);
  img.scan(0, 0, img.bitmap.width, img.bitmap.height, function (x, y, idx) {
    const v = Math.round(((data[idx] - min) * 255) / range);
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
  });
  return img;
}

function hardThreshold(img, limit) {
  const data = img.bitmap.data;
  img.scan(0, 0, img.bitmap.width, img.bitmap.height, function (x, y, idx) {
    const v = data[idx] < limit ? 0 : 255;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
  });
  return img;
}

function cropFrame(img, part) {
  const w = img.bitmap.width;
  const h = img.bitmap.height;
  const box = LAYOUT[part];
  const x = clamp(Math.round(box.x0 * w), 0, Math.max(0, w - 3));
  const y = clamp(Math.round((box.y0 == null ? LAYOUT.y0 : box.y0) * h), 0, Math.max(0, h - 3));
  const cw = clamp(Math.round((box.x1 - box.x0) * w), 3, w - x);
  const ch = clamp(Math.round(((box.y1 == null ? LAYOUT.y1 : box.y1) - (box.y0 == null ? LAYOUT.y0 : box.y0)) * h), 3, h - y);
  /* Scale every crop to about the same height, whatever the frame size is, so
     a small capture reads as well as a big one. */
  const target = (part === 'leftTag' || part === 'rightTag') ? 110 : 90;
  const scale = Math.max(2, Math.round(target / ch));
  return img.clone().crop(x, y, cw, ch).resize(cw * scale, ch * scale, Jimp.RESIZE_BICUBIC).grayscale();
}

function prepare(img, part) {
  const out = normalize(cropFrame(img, part));
  if (part === 'clock') {
    /* The clock is black on white. A hard threshold removes the glow. */
    return hardThreshold(out, 150);
  }
  /* Scores are white on a coloured box. Invert, then keep the near-black digit. */
  out.invert();
  return hardThreshold(out, part === 'leftTag' || part === 'rightTag' ? 120 : 90);
}

function parseScore(text) {
  const digits = String(text == null ? '' : text).replace(/\D/g, '');
  if (!digits) return null;
  /* One digit fits the box in this beta. Extra digits are usually glow or the
     clock edge, so keep the first one. A score of 10 is not supported yet. */
  return Number(digits.charAt(0));
}

function parseClock(text) {
  const clean = String(text == null ? '' : text).replace(/\s+/g, '');
  const match = clean.match(/(\d{1,2})[:.,](\d{2})/);
  if (match) return match[1] + ':' + match[2];
  const digits = clean.replace(/\D/g, '');
  if (digits.length === 3) return digits.charAt(0) + ':' + digits.slice(1);
  if (digits.length === 4) return digits.slice(0, 2) + ':' + digits.slice(2);
  return null;
}

function parseTag(text) {
  const clean = String(text == null ? '' : text).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 2 || clean.length > 4) return null;
  return clean;
}

function classifyPip(fill, edge) {
  const r = fill[0], g = fill[1], b = fill[2];
  const brightness = (r + g + b) / 3;
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  /* Team A wins are teal or blue; team B wins are orange. */
  if (g > r + 40 && (b > r + 20 || g > b + 10)) return 'a';
  if (r > g + 45 && r > 110) return 'b';
  /* The centre slot is an unfilled pip with a white outline: much brighter
     than the empty pips, but still gray. */
  if (chroma < 24 && (brightness > 90 || edge > 100)) return 'current';
  if (brightness > 45 && brightness < 150) return 'empty';
  return 'unknown';
}

/* Read the broadcast series pips. One pip per win, plus a centre marker.
   Returns 5, 7 or 9 slots as a list of a/b/current/empty. No reading when the
   row is not found or has an unexpected shape. */
function readPips(img) {
  const w = img.bitmap.width;
  const h = img.bitmap.height;
  const x0 = clamp(Math.round(PIPS.x0 * w), 0, Math.max(0, w - 4));
  const y0 = clamp(Math.round(PIPS.y0 * h), 0, Math.max(0, h - 4));
  const cw = clamp(Math.round((PIPS.x1 - PIPS.x0) * w), 4, w - x0);
  const ch = clamp(Math.round((PIPS.y1 - PIPS.y0) * h), 3, h - y0);
  const crop = img.clone().crop(x0, y0, cw, ch);
  const data = crop.bitmap.data;
  const width = crop.bitmap.width;
  const height = crop.bitmap.height;
  const rgb = function (x, y) {
    const i = (y * width + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };

  /* One strength value per column: the brightest pixel in that column. */
  const strength = new Array(width).fill(0);
  for (let x = 0; x < width; x++) {
    let best = 0;
    for (let y = 0; y < height; y++) {
      const p = rgb(x, y);
      const v = Math.max(p[0], p[1], p[2]);
      if (v > best) best = v;
    }
    strength[x] = best;
  }

  const sorted = strength.slice().sort(function (a, b) { return a - b; });
  const low = sorted[Math.floor(sorted.length * 0.2)] || 0;
  const limit = Math.max(60, low + 20);

  const runs = [];
  let start = -1;
  for (let x = 0; x <= width; x++) {
    const on = x < width && strength[x] > limit;
    if (on && start === -1) start = x;
    if (!on && start !== -1) {
      if (x - start >= Math.max(3, Math.round(width * 0.035))) runs.push([start, x - 1]);
      start = -1;
    }
  }

  const widths = runs.map(function (r) { return r[1] - r[0] + 1; }).sort(function (a, b) { return a - b; });
  const median = widths.length ? widths[Math.floor(widths.length / 2)] : 0;
  const segments = runs.filter(function (r) {
    const rw = r[1] - r[0] + 1;
    return rw >= median * 0.6 && rw <= median * 1.6;
  });

  if (segments.length !== 5 && segments.length !== 7 && segments.length !== 9) {
    return {
      status: 'no-read', pips: null, pipsCount: segments.length,
      seriesA: null, seriesB: null, currentPip: null
    };
  }

  const pips = segments.map(function (run) {
    const runW = run[1] - run[0] + 1;
    const inset = Math.max(1, Math.round(runW * 0.22));
    const xs = run[0] + inset;
    const xe = run[1] - inset;

    let top = height;
    let bottom = -1;
    for (let y = 0; y < height; y++) {
      let on = false;
      for (let x = xs; x <= xe; x++) {
        const p = rgb(x, y);
        if (Math.max(p[0], p[1], p[2]) > limit) { on = true; break; }
      }
      if (on) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
    if (bottom < top) return 'unknown';

    const rows = bottom - top + 1;
    const fillTop = top + Math.max(1, Math.round(rows * 0.25));
    const fillBottom = bottom - Math.max(1, Math.round(rows * 0.25));
    let R = 0, G = 0, B = 0, n = 0;
    for (let y = fillTop; y <= fillBottom; y++) {
      for (let x = xs; x <= xe; x++) {
        const p = rgb(x, y);
        R += p[0]; G += p[1]; B += p[2]; n++;
      }
    }
    if (!n) return 'unknown';
    const fill = [R / n, G / n, B / n];

    const edgeRows = Math.max(1, Math.round(rows * 0.2));
    let eR = 0, eG = 0, eB = 0, en = 0;
    for (let y = top; y < Math.min(bottom + 1, top + edgeRows); y++) {
      for (let x = xs; x <= xe; x++) {
        const p = rgb(x, y);
        eR += p[0]; eG += p[1]; eB += p[2]; en++;
      }
    }
    for (let y = Math.max(top, bottom - edgeRows + 1); y <= bottom; y++) {
      for (let x = xs; x <= xe; x++) {
        const p = rgb(x, y);
        eR += p[0]; eG += p[1]; eB += p[2]; en++;
      }
    }
    const edge = en ? (eR + eG + eB) / 3 / en : 0;
    return classifyPip(fill, edge);
  });

  if (pips.indexOf('unknown') !== -1) {
    return {
      status: 'no-read', pips: null, pipsCount: pips.length,
      seriesA: null, seriesB: null, currentPip: null
    };
  }

  const seriesA = pips.filter(function (pip) { return pip === 'a'; }).length;
  const seriesB = pips.filter(function (pip) { return pip === 'b'; }).length;
  const current = pips.indexOf('current');
  return {
    status: 'ok',
    pips: pips,
    pipsCount: pips.length,
    seriesA: seriesA,
    seriesB: seriesB,
    currentPip: current === -1 ? null : current + 1
  };
}

async function createOcrEngine() {
  const worker = await createWorker('eng', 1, {
    cachePath: path.join(__dirname, '.cache'),
    /* Tesseract prints page statistics to the log. Keep the log for readings. */
    logger: function () {}
  });

  async function readPart(part, img) {
    const prepared = prepare(img, part);
    const png = await prepared.getBufferAsync(Jimp.MIME_PNG);
    await worker.setParameters({
      tessedit_pageseg_mode: part === 'clock' ? '7' : '8',
      tessedit_char_whitelist: part === 'clock' ? '0123456789:' : (part === 'leftTag' || part === 'rightTag' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' : '0123456789')
    });
    const { data } = await worker.recognize(png);
    return {
      text: String(data.text || '').replace(/\s+/g, ' ').trim(),
      confidence: Math.round(data.confidence || 0)
    };
  }

  /* The tags change once per match, so reading them on every cycle only costs
     time. A caller that passes tags:false reuses the last good tags. */
  let lastTags = { teamA: null, teamB: null };

  /* A score of 0 is drawn as the team logo, which can look like a digit. A real
     digit also reads the same in a box shifted a little to one side, so the
     digit has to appear twice. */
  let lastScore = { A: null, B: null };

  async function readScoreBox(part, img, side) {
    const centre = await readPart(part, img);
    const digit = parseScore(centre.text);
    if (digit == null) {
      lastScore[side] = null;
      return { digit: null, text: centre.text, confidence: centre.confidence };
    }
    /* The same digit as last time needs no check, and a score rarely changes. */
    if (digit === lastScore[side]) {
      return { digit: digit, text: centre.text, confidence: centre.confidence };
    }
    const leftShift = parseScore((await readPart(part + 'L', img)).text);
    const rightShift = parseScore((await readPart(part + 'R', img)).text);
    if (leftShift === digit || rightShift === digit) {
      lastScore[side] = digit;
      return { digit: digit, text: centre.text, confidence: centre.confidence };
    }
    lastScore[side] = null;
    return { digit: null, text: centre.text, confidence: centre.confidence, unconfirmed: true };
  }

  async function read(input, options) {
    const opts = options || {};
    const full = await Jimp.read(input);
    /* Tesseract cost grows with the pixels. The crops are scaled up again, so a
       small frame costs less and reads the same. The tags are small letters, so
       they keep the full frame. */
    const img = full.clone();
    if (img.bitmap.width > WORK_WIDTH) img.resize(WORK_WIDTH, Jimp.AUTO);
    const pips = readPips(img);
    const clock = await readPart('clock', img);
    const left = await readScoreBox('left', img, 'A');
    const right = await readScoreBox('right', img, 'B');

    let leftTag = { text: '', confidence: 0 };
    let rightTag = { text: '', confidence: 0 };
    if (opts.tags !== false) {
      /* The tags are small letters. A caller can send a bigger capture for them,
         because a full size capture every cycle costs too much time. */
      const tagImage = opts.tagFrame ? await Jimp.read(opts.tagFrame) : full;
      leftTag = await readPart('leftTag', tagImage);
      rightTag = await readPart('rightTag', tagImage);
      /* A weak read is often noise from a clip or a desk shot, so drop it. */
      const MIN_TAG_CONFIDENCE = 40;
      const tagA = leftTag.confidence >= MIN_TAG_CONFIDENCE ? parseTag(leftTag.text) : null;
      const tagB = rightTag.confidence >= MIN_TAG_CONFIDENCE ? parseTag(rightTag.text) : null;
      if (tagA) lastTags.teamA = tagA;
      if (tagB) lastTags.teamB = tagB;
    }

    /* A weak read is often noise from a clip or a desk shot, so drop it. */
    const MIN_CONFIDENCE = 40;
    let clockText = clock.confidence >= MIN_CONFIDENCE ? parseClock(clock.text) : null;
    let clockConfidence = clock.confidence;
    if (!clockText) {
      /* The clock is the smallest read on the board. Try the full size picture
         once before the whole cycle is thrown away. */
      const retry = await readPart('clock', full);
      const retryText = retry.confidence >= MIN_CONFIDENCE ? parseClock(retry.text) : null;
      if (retryText) {
        clockText = retryText;
        clockConfidence = retry.confidence;
      }
    }
    /* The BLAST overlay draws the team logo in place of a 0, so an empty
       score box means 0 when the clock is on screen. */
    const rawScoreA = left.digit;
    const rawScoreB = right.digit;
    const scoreA = rawScoreA == null && clockText ? 0 : rawScoreA;
    const scoreB = rawScoreB == null && clockText ? 0 : rawScoreB;
    const teamA = lastTags.teamA;
    const teamB = lastTags.teamB;
    const status = clockText
      ? (scoreA != null && scoreB != null ? 'ok' : 'partial')
      : (scoreA != null || scoreB != null ? 'partial' : 'no-read');
    return {
      status: status,
      scoreA: scoreA,
      scoreB: scoreB,
      clock: clockText,
      teamA: teamA,
      teamB: teamB,
      seriesA: pips.seriesA,
      seriesB: pips.seriesB,
      pips: pips.pips,
      pipsCount: pips.pipsCount,
      pipsStatus: pips.status,
      currentPip: pips.currentPip,
      confidence: {
        scoreA: left.confidence,
        scoreB: right.confidence,
        clock: clockConfidence,
        tagA: leftTag.confidence,
        tagB: rightTag.confidence
      },
      raw: {
        left: left.text,
        clock: clock.text,
        right: right.text,
        leftTag: leftTag.text,
        rightTag: rightTag.text
      }
    };
  }

  async function close() {
    await worker.terminate();
  }

  return { read: read, close: close };
}

module.exports = {
  createOcrEngine: createOcrEngine,
  readPips: readPips,
  LAYOUT: LAYOUT,
  PIPS: PIPS,
  parseClock: parseClock,
  parseTag: parseTag
};
