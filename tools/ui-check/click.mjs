// Temporary check: does a tap on a tournament row open the event page on a phone?
import { chromium, devices } from 'playwright';
import fs from 'node:fs';

const BASE = 'https://rl-career-mode.vercel.app';
const lines = [];
function log(s) { lines.push(s); console.log(s); }

async function check(name, options, reloadFirst = false) {
  const browser = await chromium.launch();
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', (r) => errors.push('failed: ' + r.url() + ' ' + ((r.failure() && r.failure().errorText) || '')));

  await page.goto(BASE + '/tournaments', { waitUntil: 'domcontentloaded', timeout: 60000 });
  if (reloadFirst) {
    await page.waitForTimeout(3000);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
  }
  await page.waitForSelector('#tpxBody tr[data-open]', { timeout: 60000 });
  const row = page.locator('#tpxBody tr[data-open]').first();
  const id = await row.getAttribute('data-open');
  const start = page.url();
  try {
    if (options.hasTouch) await row.tap({ timeout: 10000 });
    else await row.click({ timeout: 10000 });
  } catch (err) {
    errors.push('tap failed: ' + err.message.split('\n')[0]);
  }
  await page.waitForTimeout(5000);

  log('--- ' + name);
  log('start: ' + start);
  log('row id: ' + id);
  log('after: ' + page.url());
  log('drawer visible: ' + (await page.locator('#tpxDrawer').isVisible().catch(() => false)));
  log('drawer title: ' + (await page.locator('#tpxDrawer h2').first().textContent().catch(() => '')));
  log('page title: ' + (await page.title()));
  log('errors: ' + (errors.length ? '\n  ' + errors.slice(0, 10).join('\n  ') : 'none'));
  log('');
  await browser.close();
}

const iphone = { ...devices['iPhone 13'] };
delete iphone.defaultBrowserType;

await check('mobile first visit', iphone);
await check('mobile with service worker', iphone, true);
await check('desktop', { viewport: { width: 1280, height: 800 } });

fs.writeFileSync('ui-check-result.txt', lines.join('\n') + '\n');
