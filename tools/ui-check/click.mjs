// Temporary check: tap a tournament in the Safari engine at phone size.
import { chromium, webkit, devices } from 'playwright';
import fs from 'node:fs';

const BASE = 'https://rl-career-mode.vercel.app';
const lines = [];
function log(s) { lines.push(s); console.log(s); fs.writeFileSync('ui-check-result.txt', lines.join('\n') + '\n'); }

async function tapRow(name, engine, options, pagePath, selector) {
  const errors = [];
  let browser;
  try {
    browser = await engine.launch();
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
  try {
    await page.goto(BASE + pagePath, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector(selector, { timeout: 60000 });
    const row = page.locator(selector).first();
    const start = page.url();
    try {
      if (options.hasTouch) await row.tap({ timeout: 10000 });
      else await row.click({ timeout: 10000 });
    } catch (err) {
      errors.push('tap failed: ' + err.message.split('\n')[0]);
    }
    await page.waitForTimeout(1500);
    const soon = page.url();
    await page.waitForTimeout(5000);
    const after = page.url();
    const state = await page.evaluate(() => ({
      events: (window.RL_TOURNAMENTS && window.RL_TOURNAMENTS.events || []).length,
      drawer: !!(document.querySelector('#tpxDrawer') && !document.querySelector('#tpxDrawer').hidden),
      title: (document.querySelector('#tpxDrawer h2') || {}).textContent || '',
      ua: navigator.userAgent
    })).catch(() => ({}));
    log('--- ' + name);
    log('start: ' + start);
    log('after tap: ' + soon);
    log('after 6 s: ' + after);
    log('events: ' + state.events + ', drawer open: ' + state.drawer);
    log('drawer title: ' + String(state.title).trim());
    log('ua: ' + state.ua);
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

await tapRow('iPhone, tournaments list', webkit, iphone, '/tournaments', '#tpxBody tr[data-open]');
await tapRow('iPhone, home page', webkit, iphone, '/', '#hubNext .hub-row');
await tapRow('desktop, tournaments list', chromium, { viewport: { width: 1280, height: 800 } }, '/tournaments', '#tpxBody tr[data-open]');
