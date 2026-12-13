#!/usr/bin/env node
/* Beta worker: OCR the RLCS broadcast scoreboard from an image or the Twitch
   player. It writes a small JSON feed. It does not download video files and it
   does not touch the site. */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { createOcrEngine } = require('./ocr');
const { createSeriesState } = require('./series');
const { splitTitle, tagMatchesName } = require('./teams');

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const value = process.argv[i + 1];
  return value && value.charAt(0) !== '-' ? value : true;
}

function has(name) {
  return process.argv.includes('--' + name);
}

function writeAtomic(file, text) {
  const dir = path.dirname(path.resolve(file));
  fs.mkdirSync(dir, { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

function emit(feed, out) {
  const text = JSON.stringify(feed, null, 2);
  process.stdout.write(text + '\n');
  if (out && typeof out === 'string') writeAtomic(out, text + '\n');
}

function makeFeed(source, match, read, series) {
  const snap = series ? series.snapshot() : {};
  return {
    generated: new Date().toISOString(),
    checked: new Date().toISOString(),
    source: source,
    match: match || null,
    teamA: read.teamA || snap.teamA || null,
    teamB: read.teamB || snap.teamB || null,
    status: read.status,
    phase: snap.phase || 'starting',
    game: snap.game == null ? null : snap.game,
    bestOf: snap.bestOf == null ? null : snap.bestOf,
    needed: snap.needed == null ? null : snap.needed,
    seriesA: snap.seriesA == null ? null : snap.seriesA,
    seriesB: snap.seriesB == null ? null : snap.seriesB,
    scoreA: snap.scoreA == null ? null : snap.scoreA,
    scoreB: snap.scoreB == null ? null : snap.scoreB,
    clock: snap.clock == null ? null : snap.clock,
    pips: snap.pips || null,
    pipsCount: snap.pipsCount || 0,
    pipsStatus: snap.pipsStatus || 'no-read',
    currentPip: read.currentPip == null ? null : read.currentPip,
    note: snap.note || null,
    confidence: read.confidence,
    raw: read.raw
  };
}

async function imageMode(image, out, bestOf) {
  const engine = await createOcrEngine();
  try {
    const read = await engine.read(image);
    const series = createSeriesState({ bestOf: bestOf });
    series.apply(read);
    emit(makeFeed(image, null, read, series), out);
  } finally {
    await engine.close();
  }
}

function startServer(port, getText) {
  const server = http.createServer(function (req, res) {
    if (req.method === 'GET' && (req.url === '/' || req.url.indexOf('/ocr-live.json') === 0)) {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store'
      });
      res.end(getText());
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });
  server.listen(port, '0.0.0.0', function () {
    console.log('Serving the OCR feed at http://0.0.0.0:' + port + '/ocr-live.json');
  });
  return server;
}

async function streamTitle(page) {
  return await page.evaluate(function () {
    const selectors = [
      '[data-a-target="stream-title"]',
      'h2[data-a-target="stream-title"]',
      'h2'
    ];
    for (let i = 0; i < selectors.length; i++) {
      const el = document.querySelector(selectors[i]);
      if (el && el.textContent && el.textContent.trim().length > 3) {
        return el.textContent.trim().replace(/\s+/g, ' ');
      }
    }
    return document.title || null;
  }).catch(function () { return null; });
}

async function liveMode(options) {
  const { url, out, interval, once, serve, bestOf, frames } = options;
  const engine = await createOcrEngine();
  const series = createSeriesState({ bestOf: bestOf });
  let latest = makeFeed(url, null, {
    status: 'starting', scoreA: null, scoreB: null, clock: null,
    confidence: {}, raw: {}
  }, series);
  let latestText = JSON.stringify(latest, null, 2);
  let server = null;
  let session = null;
  let match = null;
  let titleTeams = {};

  /* The browser sometimes dies on a small machine. Everything about the page
     lives here, so a dead page can be thrown away and made again. */
  async function openSession() {
    const { chromium } = require('playwright');
    const browser = await chromium.launch({
      headless: true,
      args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-gpu', '--renderer-process-limit=2']
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    });
    try {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('video', { timeout: 60000 });
      await page.waitForFunction(function () {
        const v = document.querySelector('video');
        return !!(v && v.videoWidth > 0 && v.readyState >= 2);
      }, null, { timeout: 60000 });
      await page.evaluate(function () {
        const v = document.querySelector('video');
        if (v) {
          v.muted = true;
          const p = v.play();
          if (p && p.catch) p.catch(function () {});
        }
        /* Chat and page animations cost CPU on a small machine and make the
           screenshot wait. Take them out of the picture. */
        document.querySelectorAll('iframe').forEach(function (f) { f.style.display = 'none'; });
        const style = document.createElement('style');
        style.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
        document.head.appendChild(style);
      });
      const client = await context.newCDPSession(page);
      session = { browser: browser, page: page, client: client };
      match = await streamTitle(page);
      titleTeams = splitTitle(match);
      return session;
    } catch (err) {
      await browser.close().catch(function () {});
      throw err;
    }
  }

  async function closeSession() {
    const old = session;
    session = null;
    if (old) await old.browser.close().catch(function () {});
  }

  if (serve) {
    const port = serve === true ? 8787 : Number(serve) || 8787;
    server = startServer(port, function () { return latestText; });
  }

  /* Capture with the browser protocol. The element screenshot API waits for
     the page to stop moving, which cost more than a minute per cycle. */
  async function grabFrame(scale) {
    if (!session) throw new Error('browser is closed');
    const page = session.page;
    const box = await page.evaluate(function () {
      const v = document.querySelector('video');
      if (!v) return null;
      const r = v.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    if (!box || !box.width || !box.height) throw new Error('no video box');
    const shot = await session.client.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: { x: box.x, y: box.y, width: box.width, height: box.height, scale: scale || 0.6 }
    });
    return Buffer.from(shot.data, 'base64');
  }

  try {
    if (!frames) await openSession();
    let failures = 0;
    let rebuilds = 0;
    let cycle = 0;

    while (true) {
      let read = null;
      let error = null;
      const cycleStart = Date.now();
      /* Read the tags every sixth cycle, and only then. A tag cycle costs more,
         so asking for it on every cycle made the feed crawl. */
      /* With a picture file there is no second capture, so the tags cost only
         one more read. */
      const wantTags = frames ? true : cycle % 6 === 0;
      try {
        let frame = null;
        let tagFrame = null;
        if (frames) {
          /* Another program writes one fresh picture every few seconds. Read the
             picture and never let an old picture pass for a new one. */
          const stat = await fs.promises.stat(frames);
          const ageMs = Date.now() - stat.mtimeMs;
          if (ageMs > 20000) throw new Error('picture is ' + Math.round(ageMs / 1000) + ' s old');
          frame = await fs.promises.readFile(frames);
        } else {
          frame = await grabFrame(0.6);
          /* The tags need more pixels than the price we pay every cycle. On a tag
             cycle the page grows for one capture, then goes back. */
          if (wantTags) {
            await session.page.setViewportSize({ width: 1920, height: 1080 });
            await session.page.waitForTimeout(400);
            tagFrame = await grabFrame(1);
            await session.page.setViewportSize({ width: 1280, height: 720 });
          }
        }
        read = await engine.read(frame, { tags: wantTags, tagFrame: tagFrame });
      } catch (err) {
        error = err;
      }
      cycle++;

      /* A closed or crashed page never comes back on its own. Make a new one. */
      const pageGone = !frames && error && /closed|crash|disconnect|protocol|target/i.test(String(error.message || error));
      if (pageGone) {
        await closeSession();
        await new Promise(function (resolve) { setTimeout(resolve, 3000); });
        try {
          await openSession();
          rebuilds++;
          console.warn(new Date().toISOString(), 'the browser was closed and is running again');
        } catch (err) {
          console.warn(new Date().toISOString(), 'could not start the browser again', String(err.message || err));
          rebuilds++;
          if (rebuilds > 6) throw new Error('the browser will not stay up');
        }
      }

      if (read) {
        read.teamA = read.teamA && tagMatchesName(read.teamA, titleTeams.teamA) ? read.teamA : (titleTeams.teamA || read.teamA || (latest && latest.teamA) || null);
        read.teamB = read.teamB && tagMatchesName(read.teamB, titleTeams.teamB) ? read.teamB : (titleTeams.teamB || read.teamB || (latest && latest.teamB) || null);
        series.apply(read);
      }

      if (read && read.status !== 'no-read') {
        latest = makeFeed(url, match, read, series);
        latestText = JSON.stringify(latest, null, 2);
        if (out && typeof out === 'string') writeAtomic(out, latestText + '\n');
        console.log(new Date().toISOString(), read.status, (read.scoreA == null ? '?' : read.scoreA) + '-' + (read.scoreB == null ? '?' : read.scoreB), read.clock || 'no clock', read.teamA || '?', 'v', read.teamB || '?', '| series', (latest.seriesA == null ? '?' : latest.seriesA) + '-' + (latest.seriesB == null ? '?' : latest.seriesB), latest.phase, 'game', latest.game, '| cycle', cycle, '| ms', Date.now() - cycleStart);
        failures = 0;
      } else {
        failures++;
        console.warn(new Date().toISOString(), 'no OCR reading', failures, error ? String(error.message || error) : '', '| ms', Date.now() - cycleStart);
        /* Keep the file moving so a reader can tell the worker is alive while the
           stream is on a break. The read time stays as it was. */
        if (!once) {
          const beat = Object.assign({}, latest, { checked: new Date().toISOString() });
          latestText = JSON.stringify(beat, null, 2);
          if (out && typeof out === 'string') writeAtomic(out, latestText + '\n');
        }
        /* Too many empty cycles in a row means the page is stuck. Let systemd
           start the worker again. */
        if (failures >= 30) throw new Error('no reading for 30 cycles');
        if (once) {
          latest = makeFeed(url, match, {
            status: 'no-read', scoreA: null, scoreB: null, clock: null,
            confidence: {}, raw: {}
          }, series);
          latestText = JSON.stringify(latest, null, 2);
          if (out && typeof out === 'string') writeAtomic(out, latestText + '\n');
        }
      }

      if (once) break;
      const elapsed = Date.now() - cycleStart;
      await new Promise(function (resolve) { setTimeout(resolve, Math.max(0, interval - elapsed)); });
    }
  } finally {
    await engine.close();
    await closeSession();
    if (server) server.close();
  }
}

(async function () {
  const image = arg('image', null);
  const out = arg('out', null);
  const bestOfArg = arg('bestof', 5);
  const bestOf = [3, 5, 7].indexOf(Number(bestOfArg)) !== -1 ? Number(bestOfArg) : 5;
  if (image && typeof image === 'string') {
    await imageMode(image, out, bestOf);
    return;
  }
  const url = arg('url', 'https://www.twitch.tv/rocketleague');
  const intervalArg = arg('interval', 10);
  const intervalSec = intervalArg === true ? 10 : Number(intervalArg) || 10;
  const interval = Math.max(1, intervalSec) * 1000;
  const framesArg = arg('frames', null);
  await liveMode({
    url: url,
    out: out,
    interval: interval,
    once: has('once'),
    serve: arg('serve', null),
    bestOf: bestOf,
    frames: framesArg && typeof framesArg === 'string' ? framesArg : null
  });
})().catch(function (err) {
  console.error('OCR worker failed:', err && err.stack || err);
  process.exit(1);
});
