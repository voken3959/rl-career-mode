// Temporary check: opens the event page in a headless phone browser.
import { chromium, devices } from 'playwright';
import fs from 'node:fs';

const BASE = 'https://rl-career-mode.vercel.app';
const EVENT = '/tournament/?id=rlcs-club-championship-kick-off-2027';
const lines = [];
function log(s) { lines.push(s); console.log(s); fs.writeFileSync('ui-check-result.txt', lines.join('\n') + '\n'); }

async function open(name, options, block) {
  const errors = [];
  let browser;
  try {
    browser = await chromium.launch();
  } catch (err) {
    log('--- ' + name + '\nbrowser did not start: ' + err.message.split('\n')[0] + '\n');
    return;
  }
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => {
    if (/ocr-live/.test(r.url())) return;
    errors.push('failed: ' + r.url() + ' ' + ((r.failure() && r.failure().errorText) || ''));
  });
  for (const pattern of block) await page.route(pattern, (route) => route.abort());

  try {
    await page.goto(BASE + EVENT, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(9000);
    const state = await page.evaluate(() => ({
      events: (window.RL_TOURNAMENTS && window.RL_TOURNAMENTS.events || []).length,
      drawer: !!(document.querySelector('#tpxDrawer') && !document.querySelector('#tpxDrawer').hidden),
      title: (document.querySelector('#tpxDrawer h2') || {}).textContent || '',
      lede: (document.querySelector('#main .tpx-lede') || {}).textContent || ''
    }));
    log('--- ' + name);
    log('url: ' + page.url());
    log('events: ' + state.events + ', drawer open: ' + state.drawer);
    log('drawer title: ' + state.title.trim());
    log('main text: ' + state.lede.trim().slice(0, 160));
  } catch (err) {
    log('--- ' + name);
    log('check failed: ' + err.message.split('\n')[0]);
  }
  log('errors: ' + (errors.length ? '\n  ' + errors.slice(0, 6).join('\n  ') : 'none'));
  log('');
  await browser.close();
}

const iphone = { ...devices['iPhone 13'] };
delete iphone.defaultBrowserType;

await open('event page, normal', iphone, []);
await open('event page, list script blocked', iphone, ['**/assets/tournaments.js*']);
await open('event page, list script and JSON blocked', iphone, ['**/assets/tournaments.js*', '**/assets/tournaments.json*']);
