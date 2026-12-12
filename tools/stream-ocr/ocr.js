/* Read the RLCS broadcast scoreboard from one video frame.
   The crop positions are fractions of a 16:9 video frame. They match the
   BLAST RLCS overlay at the top centre: left score, clock, right score. */
'use strict';

const path = require('path');
const Jimp = require('jimp');
const { createWorker } = require('tesseract.js');

const LAYOUT = {
  left: { x0: 0.416, x1: 0.461 },
  clock: { x0: 0.463, x1: 0.548 },
  right: { x0: 0.536, x1: 0.590 },
  leftTag: { x0: 0.400, x1: 0.432, y0: 0.112, y1: 0.136 },
  rightTag: { x0: 0.575, x1: 0.612, y0: 0.112, y1: 0.136 },
  y0: 0.047,
  y1: 0.112
};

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
  const scale = part === 'clock' ? 8 : (part === 'leftTag' || part === 'rightTag' ? 16 : 10);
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

async function createOcrEngine() {
  const worker = await createWorker('eng', 1, { cachePath: path.join(__dirname, '.cache') });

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

  async function read(input) {
    const img = await Jimp.read(input);
    const left = await readPart('left', img);
    const clock = await readPart('clock', img);
    const right = await readPart('right', img);
    const leftTag = await readPart('leftTag', img);
    const rightTag = await readPart('rightTag', img);
    const scoreA = parseScore(left.text);
    const scoreB = parseScore(right.text);
    const clockText = parseClock(clock.text);
    const teamA = parseTag(leftTag.text);
    const teamB = parseTag(rightTag.text);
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
      confidence: {
        scoreA: left.confidence,
        scoreB: right.confidence,
        clock: clock.confidence,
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

module.exports = { createOcrEngine: createOcrEngine, LAYOUT: LAYOUT, parseClock: parseClock, parseTag: parseTag };
