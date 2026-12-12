# Stream OCR beta

This worker reads the RLCS broadcast scoreboard from a video frame and writes a
small JSON feed. It is a beta. It can be wrong.

It reads the **in-game** score and clock from the top-centre overlay. That is not
the series score that BLAST shows. The official data stays on BLAST.

## What it does

- Takes a saved image, or screenshots the Twitch player in headless Chromium.
- Crops the left score, the clock, the right score and the two team tags.
- Reads each crop with Tesseract.js.
- Writes `ocr-live.json`.

The site page `/ocr` can read this feed. Open `/ocr?feed=https://your-host/ocr-live.json`
when the worker serves the feed from a public HTTPS host.

## Limits

- The crop positions match the BLAST RLCS overlay. A different broadcast layout
  will need new crop positions.
- The score box supports one digit in this beta. A score of 10 is not supported.
- Normal-time clocks are supported. Overtime clocks with a plus sign may fail.
- Ads, replays, camera cuts and stream overlays can cause a wrong reading or no
  reading. The worker keeps the last good reading, so the page can mark it stale.
- The twitch page layout can change. The worker may need a new selector.
- The OCR confidence is low for the broadcast font. A correct reading can still
  report 0% confidence. Do not use confidence alone to drop a reading.
- This is not an official score feed.

- The team tags are small and can misread. The worker uses the stream title as a fallback for the team names.

## Install

You need Node 18 or newer and a Chromium install for Playwright.

```sh
cd tools/stream-ocr
npm install
npx playwright install chromium
```

On a Linux server, also install the system libraries:

```sh
npx playwright install --with-deps chromium
```

## Test one image

```sh
node worker.js --image ../../artifacts/twitch-video.png --once
```

Known test frame: visual in-game score 1–0, clock 1:43. The visual team tags are SR and VIT; the left tag reads well, but the right tag is not reliable. The live worker uses the stream title as a fallback. The left score and clock
read well. The right score can misread; check the `raw` and `confidence` fields.

## Run on the live Twitch player

```sh
node worker.js \
  --url https://www.twitch.tv/rocketleague \
  --interval 1 \
  --out ./ocr-live.json
```

`--once` reads one frame and exits. The default interval is 10 seconds. Use `--interval 1` for the fastest updates; the OCR work can make the real rate about 1–2 seconds.

The worker screenshots the video element, not the whole page. It does not
download the stream. It does not log in or bypass a block.

### Serve the feed

```sh
node worker.js --url https://www.twitch.tv/rocketleague --interval 1 --serve 8787 --out ./ocr-live.json
```

Then open:

```text
https://rl-career-mode.vercel.app/ocr?feed=https://YOUR-HOST/ocr-live.json
```

The server sends `Access-Control-Allow-Origin: *`. Use HTTPS for the feed,
because the site is HTTPS and browsers block mixed content.

You can also host `ocr-live.json` on any static host. The site is static, so it
cannot run this worker. The worker needs a machine that stays on during the
match.

## Feed shape

```json
{
  "generated": "2026-12-11T19:30:00.000Z",
  "source": "https://www.twitch.tv/rocketleague",
  "match": "Shopify Rebellion vs Team Vitality | Lower Round 3",
  "teamA": "SR",
  "teamB": "VIT",
  "status": "ok",
  "scoreA": 1,
  "scoreB": 0,
  "clock": "1:43",
  "confidence": { "scoreA": 87, "scoreB": 0, "clock": 0 },
  "raw": { "left": "1", "clock": "1:43", "right": "0" }
}
```

`status` is `ok`, `partial`, `no-read` or `starting`. The page treats a feed
older than 5 seconds as stale, and older than 15 seconds as old.

## Warning

Twitch and YouTube have their own terms. Automated capture may break those
terms. Use this worker for a private test, check the platform rules, and prefer
an official data feed if you need a public or commercial product.
