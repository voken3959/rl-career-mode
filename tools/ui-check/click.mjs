// Temporary check: does a tap on a tournament row open the event page on a phone?
import { chromium, webkit, devices } from 'playwright';
import fs from 'node:fs';

const BASE = 'https://rl-career-mode.vercel.app';
const lines = [];
function log(s) { lines.push(s); console.log(s); }

async function check(name, engine, options, reloadFirst) {
  const errors = [];
  let browser;
  try {
    browser = await engine.launch();
  } catch (err) {
    log('--- ' + name);
    log('browser did not start: ' + err.message.split('\n')[0]);
    log('');
    return;
  }
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', (r) => {
    if (/ocr-live/.test(r.url())) return;
    errors.push('failed: ' + r.url() + ' ' + ((r.failure() && r.failure().errorText) || ''));
  });

  try {
    await page.goto(BASE + '/tournaments', { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (reloadFirst) {
      await page.waitForTimeout(3000);
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
    }
    await page.waitForSelector('#tpxBody tr[data-open]', { timeout: 60000 });
    const row = page.locator('#tpxBody tr[data-open]').first();
    const id = await row.getAttribute('data-open');
    const start = page.url();
    const before = await page.evaluate(() => ({
      events: (window.RL_TOURNAMENTS && window.RL_TOURNAMENTS.events || []).length,
      rows: document.querySelectorAll('#tpxBody tr[data-open]').length
    }));
    try {
      if (options.hasTouch) await row.tap({ timeout: 10000 });
      else await row.click({ timeout: 10000 });
    } catch (err) {
      errors.push('tap failed: ' + err.message.split('\n')[0]);
    }
    await page.waitForTimeout(1200);
    const soon = page.url();
    await page.waitForTimeout(5000);
    const after = page.url();
    const state = await page.evaluate(() => ({
      events: (window.RL_TOURNAMENTS && window.RL_TOURNAMENTS.events || []).length,
      body: document.body.className,
      drawer: !!(document.querySelector('#tpxDrawer') && !document.querySelector('#tpxDrawer').hidden)
    })).catch(() => ({}));

    log('--- ' + name);
    log('start: ' + start);
    log('row id: ' + id);
    log('events before: ' + before.events + ', rows: ' + before.rows);
    log('after tap: ' + soon);
    log('after 6 s: ' + after);
    log('events after: ' + state.events + ', drawer open: ' + state.drawer);
    log('body class: ' + state.body);
    log('page title: ' + (await page.title()));
  } catch (err) {
    log('--- ' + name);
    log('check failed: ' + err.message.split('\n')[0]);
  }
  log('errors: ' + (errors.length ? '\n  ' + errors.slice(0, 10).join('\n  ') : 'none'));
  log('');
  await browser.close();
}

const iphone = { ...devices['iPhone 13'] };
delete iphone.defaultBrowserType;

await check('iphone first visit (webkit)', webkit, iphone, false);
await check('iphone with service worker (webkit)', webkit, iphone, true);
await check('desktop (chromium)', chromium, { viewport: { width: 1280, height: 800 } }, false);

fs.writeFileSync('ui-check-result.txt', lines.join('\n') + '\n');
