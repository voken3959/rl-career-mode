// Temporary check: tests the motion layer on the live site.
import { chromium, devices } from 'playwright';
import fs from 'node:fs';

const BASE = 'https://rl-career-mode.vercel.app';
const lines = [];
function log(s) { lines.push(s); console.log(s); fs.writeFileSync('motion-check.txt', lines.join('\n') + '\n'); }
function ok(name, pass, detail) { log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' -- ' + detail : '')); }

const browser = await chromium.launch();

async function newPage(opts) {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => { if (!/ocr-live/.test(r.url())) errors.push('failed: ' + r.url()); });
  return { context, page, errors };
}

/* ---------- desktop: tournaments page ---------- */
async function desktop() {
  const { context, page, errors } = await newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(BASE + '/tournaments', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('#tpxBody tr', { timeout: 60000 });
  await page.waitForTimeout(1300);
  log('== desktop /tournaments');

  const s = await page.evaluate(() => ({
    motion: !!window.__rtpMotion,
    css: !!document.querySelector('link[href*="motion.css"]'),
    spot: !!document.getElementById('mSpot'),
    ind: document.querySelectorAll('#tabs .m-ind').length,
    viewsInd: document.querySelectorAll('#tpxViews .m-ind').length,
    press: document.querySelectorAll('.m-pressable').length,
    label: !!document.querySelector('.icon-btn .m-label'),
    indDur: (() => { const i = document.querySelector('#tabs .m-ind'); return i ? getComputedStyle(i).transitionDuration : ''; })(),
    kpi: Array.from(document.querySelectorAll('#headerStats .hstat-value')).map((e) => e.textContent).join('|')
  }));
  ok('motion.js runs', s.motion);
  ok('motion.css loads', s.css);
  ok('spotlight layer exists', s.spot);
  ok('highlight on tabs and on the view switcher', s.ind === 1 && s.viewsInd === 1, s.ind + '/' + s.viewsInd);
  ok('highlight has a slide transition', /0\.36s/.test(s.indDur), s.indDur);
  ok('pressable controls are marked', s.press > 20, String(s.press));
  ok('star button has its hidden label', s.label);
  log('header numbers: ' + s.kpi);

  /* 1 press shrink + spring */
  const b = await page.locator('#tpxCsv').boundingBox();
  if (b) {
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(130);
    const down = await page.evaluate(() => {
      const el = document.getElementById('tpxCsv');
      return { cls: el.className, tf: getComputedStyle(el).transform };
    });
    await page.mouse.up();
    await page.waitForTimeout(700);
    const up = await page.evaluate(() => getComputedStyle(document.getElementById('tpxCsv')).transform);
    ok('press shrinks the button', /m-down/.test(down.cls) && /0\.9[0-9]/.test(down.tf), down.tf);
    ok('release springs it back', !/0\.9[0-9]/.test(up), up);
  } else {
    log('FAIL press: #tpxCsv has no box');
  }

  /* 3 count-up */
  await page.evaluate(() => { document.getElementById('tpxKpiEvents').textContent = '400'; });
  await page.waitForTimeout(130);
  const mid = await page.evaluate(() => document.getElementById('tpxKpiEvents').textContent);
  await page.waitForTimeout(900);
  const end = await page.evaluate(() => document.getElementById('tpxKpiEvents').textContent);
  ok('a changed number counts up to it', mid !== '400' && end === '400', 'mid ' + mid + ', end ' + end);

  /* 2 sliding highlight on the view switcher */
  const before = await page.evaluate(() => document.querySelector('#tpxViews .m-ind').style.transform);
  await page.locator('#tpxViews button[data-view="champions"]').click();
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => document.querySelector('#tpxViews .m-ind').style.transform);
  ok('the highlight moved to the new tab', before !== after && !!after, before + ' -> ' + after);

  /* 10 sort glide: click the sort button inside the Dates header */
  await page.locator('#tpxViews button[data-view="events"]').click();
  await page.waitForTimeout(600);
  await page.locator('#tpxHead [data-sortkey="date"]').click();
  await page.waitForTimeout(70);
  const sort = await page.evaluate(() => ({
    moving: Array.from(document.querySelectorAll('#tpxBody tr')).filter((tr) => tr.getAnimations && tr.getAnimations().length > 0).length,
    first: (document.querySelector('#tpxBody tr') || {}).textContent ? document.querySelector('#tpxBody tr').textContent.trim().slice(0, 40) : ''
  }));
  ok('sorted rows glide to their new place', sort.moving > 0, sort.moving + ' rows moving; first ' + sort.first);
  await page.waitForTimeout(700);

  /* 4 + 9: tap a row -> the event page opens the panel with the grow animation */
  const rowBox = await page.locator('#tpxBody tr').first().boundingBox();
  if (rowBox) {
    await page.mouse.click(rowBox.x + 6, rowBox.y + rowBox.height / 2);
    await page.waitForURL(/\/tournament\?id=/, { timeout: 30000 });
    await page.waitForFunction(() => { const d = document.getElementById('tpxDrawer'); return !!(d && !d.hidden); }, null, { timeout: 20000, polling: 16 });
    const d1 = await page.evaluate(() => {
      const el = document.getElementById('tpxDrawer');
      const ind = el.querySelector('.tpx-tabs .m-ind');
      const h2 = el.querySelector('.tpx-dtitle h2');
      return {
        url: location.pathname + location.search,
        open: !el.hidden,
        anims: el.getAnimations ? el.getAnimations().length : 0,
        tabInd: !!ind,
        indX: ind ? ind.style.transform : '',
        title: h2 ? h2.textContent : ''
      };
    });
    ok('a tapped row opens its event panel with the grow animation', d1.open && d1.anims > 0, JSON.stringify({ url: d1.url, anims: d1.anims, title: d1.title }));
    ok('the panel tabs have the sliding highlight', d1.tabInd, d1.indX);
    if (d1.tabInd) {
      await page.waitForTimeout(600);
      await page.locator('#tpxDrawer .tpx-tabs button').nth(1).click();
      await page.waitForTimeout(600);
      const d2 = await page.evaluate(() => {
        const ind = document.querySelector('#tpxDrawer .tpx-tabs .m-ind');
        return { x: ind ? ind.style.transform : '', on: Array.from(document.querySelectorAll('#tpxDrawer .tpx-tabs button.on')).map((b) => b.textContent.trim()).join(',') };
      });
      ok('the highlight slides to the panel tab that was pressed', d2.x !== d1.indX && !!d2.x, d1.indX + ' -> ' + d2.x + ' (' + d2.on + ')');
    }
    await page.waitForTimeout(400);
    const backLink = page.locator('.tpx-eventback');
    if (await backLink.count()) {
      await backLink.first().click();
      await page.waitForURL(/\/tournaments$/, { timeout: 30000 });
      ok('the back link returns to the list', true, page.url());
    } else {
      log('FAIL back link: not found');
    }
  } else {
    log('FAIL tap: no row box');
  }
  ok('no page errors on desktop', errors.length === 0, errors.slice(0, 4).join(' | '));
  await context.close();
}

/* ---------- Wikipedia season finals page (rlcs-history.js ids) ---------- */
async function finals() {
  const { context, page, errors } = await newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(BASE + '/tournament/?id=rlcs-season-1-finals', { waitUntil: 'domcontentloaded', timeout: 60000 });
  log('== /tournament?id=rlcs-season-1-finals');
  try {
    await page.waitForFunction(() => { const d = document.getElementById('tpxDrawer'); return !!(d && !d.hidden); }, null, { timeout: 20000, polling: 16 });
    const f = await page.evaluate(() => {
      const el = document.getElementById('tpxDrawer');
      const h2 = el.querySelector('.tpx-dtitle h2');
      return { open: !el.hidden, title: h2 ? h2.textContent : '', text: el.textContent.slice(0, 120) };
    });
    ok('a Wikipedia season finals page opens its panel', f.open && /Season 1 Finals/.test(f.title), f.title);
  } catch (err) {
    const f = await page.evaluate(() => ({ main: (document.getElementById('main') || {}).textContent.trim().slice(0, 120) }));
    ok('a Wikipedia season finals page opens its panel', false, 'timeout; main text: ' + f.main);
  }
  ok('no page errors on the finals page', errors.length === 0, errors.slice(0, 4).join(' | '));
  await context.close();
}

/* ---------- mobile: More icon morph ---------- */
async function mobile() {
  const iphone = { ...devices['iPhone 13'] };
  delete iphone.defaultBrowserType;
  const { context, page, errors } = await newPage(iphone);
  await page.goto(BASE + '/tournaments', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('#tpxBody tr', { timeout: 60000 });
  await page.waitForTimeout(900);
  log('== mobile /tournaments');
  const ico = await page.evaluate(() => {
    const more = document.querySelector('#tabs .tab-more');
    if (!more) return null;
    const bars = more.querySelectorAll('.m-ico i');
    return {
      bars: bars.length,
      display: getComputedStyle(more).display,
      before: bars[0] ? getComputedStyle(bars[0]).transform : '',
      shown: Array.from(document.querySelectorAll('#tabs > .tab')).filter((t) => getComputedStyle(t).display !== 'none').length
    };
  });
  ok('More button has two morph bars', !!ico && ico.bars === 2, JSON.stringify(ico));
  if (ico) {
    await page.locator('#tabs .tab-more').tap();
    await page.waitForTimeout(450);
    const opened = await page.evaluate(() => {
      const more = document.querySelector('#tabs .tab-more');
      const bars = more.querySelectorAll('.m-ico i');
      return { open: document.getElementById('shellMore').classList.contains('open'), exp: more.getAttribute('aria-expanded'), after: getComputedStyle(bars[0]).transform };
    });
    ok('More sheet opens and the icon turns into an X', opened.open && opened.exp === 'true' && opened.after !== ico.before, ico.before + ' -> ' + opened.after);
  }
  ok('no page errors on mobile', errors.length === 0, errors.slice(0, 4).join(' | '));
  await context.close();
}

/* ---------- following: drag reorder + undo ---------- */
async function following() {
  const { context, page, errors } = await newPage({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(() => {
    if (location.pathname.indexOf('/following') === 0) {
      localStorage.setItem('rtp-follows-v1', JSON.stringify({
        teams: [{ name: 'Gentle Mates', at: 300 }, { name: 'Team Vitality', at: 200 }, { name: 'NRG', at: 100 }],
        players: []
      }));
    }
  });
  await page.goto(BASE + '/following', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('#folContent .fol-item', { timeout: 20000 });
  await page.waitForTimeout(400);
  log('== /following');
  const handles = await page.locator('#folContent .m-drag').count();
  ok('drag handles on every followed team', handles === 3, String(handles));

  await page.locator('#folContent .fol-item .fol-remove').first().click();
  await page.waitForTimeout(120);
  const t1 = await page.evaluate(() => {
    const toast = document.querySelector('#mToasts .m-toast');
    return { toast: toast ? toast.textContent.trim() : '' };
  });
  ok('Remove shows an Undo toast at once', /Removed Gentle Mates/.test(t1.toast) && /Undo/.test(t1.toast), t1.toast);
  await page.waitForTimeout(500);
  const t2 = await page.evaluate(() => JSON.parse(localStorage.getItem('rtp-follows-v1') || '{}').teams.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).map(function (t) { return t.name; }));
  ok('the team leaves after the exit animation', t2.join(',') === 'Team Vitality,NRG', t2.join(','));

  await page.locator('#mToasts .m-toast-btn').first().click();
  await page.waitForTimeout(900);
  const t3 = await page.evaluate(() => ({
    store: JSON.parse(localStorage.getItem('rtp-follows-v1') || '{}').teams.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).map(function (t) { return t.name; }),
    view: Array.from(document.querySelectorAll('#folContent .fol-name')).map((e) => e.textContent)
  }));
  ok('Undo brings the team back to the same spot', t3.store.join(',') === 'Gentle Mates,Team Vitality,NRG' && t3.view.join(',') === 'Gentle Mates,Team Vitality,NRG', t3.store.join(',') + ' / ' + t3.view.join(','));

  const h = page.locator('#folContent .fol-item').first().locator('.m-drag');
  const hb = await h.boundingBox();
  if (hb) {
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + 120, { steps: 12 });
    await page.waitForTimeout(160);
    const during = await page.evaluate(() => ({
      lifted: !!document.querySelector('.fol-item.m-dragging'),
      phMoved: (function () { const ph = document.querySelector('.m-placeholder'); if (!ph) return false; const items = Array.from(document.querySelectorAll('#folContent .fol-item')); return items.indexOf(ph.nextElementSibling) > 0; })(),
      moving: Array.from(document.querySelectorAll('#folContent .fol-item')).filter((li) => li.getAnimations && li.getAnimations().length > 0).length
    }));
    await page.mouse.up();
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => ({
      view: Array.from(document.querySelectorAll('#folContent .fol-name')).map((e) => e.textContent),
      store: JSON.parse(localStorage.getItem('rtp-follows-v1') || '{}').teams.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); }).map(function (t) { return t.name; })
    }));
    ok('dragging lifts the row and opens a gap', during.lifted && during.phMoved, JSON.stringify(during));
    ok('the other rows move out of the way while dragging', during.moving > 0, String(during.moving));
    ok('the row moved and the new order is saved', after.view[0] !== 'Gentle Mates' && after.store.join(',') === after.view.join(','), after.view.join(',') + ' / ' + after.store.join(','));
  } else {
    log('FAIL drag: no handle box');
  }
  ok('no page errors on Following', errors.length === 0, errors.slice(0, 4).join(' | '));
  await context.close();
}

/* ---------- reduced motion ---------- */
async function reduced() {
  const { context, page } = await newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(BASE + '/tournaments', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('#tpxBody tr', { timeout: 60000 });
  await page.waitForTimeout(700);
  const r = await page.evaluate(() => ({
    spot: !!document.getElementById('mSpot'),
    ind: document.querySelectorAll('.m-ind').length,
    press: document.querySelectorAll('.m-pressable').length,
    motion: !!window.__rtpMotion
  }));
  log('== reduced motion');
  ok('reduced motion turns the motion off', r.motion && !r.spot && r.ind === 0 && r.press === 0, JSON.stringify(r));
  await context.close();
}

for (const [name, fn] of [['desktop', desktop], ['finals', finals], ['mobile', mobile], ['following', following], ['reduced', reduced]]) {
  try {
    await fn();
  } catch (err) {
    log('FAIL ' + name + ' block: ' + String(err && err.message ? err.message : err).split('\n')[0]);
  }
}

await browser.close();
log('done');
