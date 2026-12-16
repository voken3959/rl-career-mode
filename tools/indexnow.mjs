#!/usr/bin/env node
/* Road To Pro — IndexNow ping.
 *
 * Tells search engines that support IndexNow (Bing, Yandex, Seznam, Naver and
 * others) which URLs changed, so new events and pages are crawled sooner.
 * It needs no account or secret: the key is a public text file at the site
 * root named after the key (for example 15a069...cc5.txt).
 *
 * Usage:
 *   node tools/indexnow.mjs --dry-run        print the request, send nothing
 *   node tools/indexnow.mjs                  submit every URL in sitemap.xml
 *   node tools/indexnow.mjs --urls=/tournaments,/pickems   submit only these
 *
 * INDEXNOW_ENDPOINT overrides the API address (useful for a test server).
 * Every failure is printed; the exit code is 1 on error so CI can ignore it
 * with `|| true`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = 'rl-career-mode.vercel.app';
const ORIGIN = 'https://' + HOST;
const ENDPOINT = process.env.INDEXNOW_ENDPOINT || 'https://api.indexnow.org/indexnow';

function readKey() {
  const files = fs.readdirSync(ROOT).filter((name) => /^[a-f0-9]{32,128}\.txt$/i.test(name));
  for (const file of files) {
    const bare = file.replace(/\.txt$/i, '');
    let content = '';
    try { content = fs.readFileSync(path.join(ROOT, file), 'utf8').trim(); } catch (err) { continue; }
    if (content === bare) return bare;
  }
  return '';
}

function sitemapUrls() {
  const xml = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const urls = [];
  const re = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let m;
  while ((m = re.exec(xml))) urls.push(m[1].replace(/&amp;/g, '&'));
  return urls;
}

function wantedUrls(arg) {
  if (!arg) return sitemapUrls();
  return arg.split(',').map((value) => value.trim()).filter(Boolean).map((value) => {
    if (/^https?:\/\//i.test(value)) return value;
    return ORIGIN + (value.startsWith('/') ? value : '/' + value);
  });
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const urlsArg = args.find((value) => value.startsWith('--urls='));
  const key = readKey();
  if (!key) {
    console.error('IndexNow: no key file found at the project root (<key>.txt containing <key>).');
    process.exitCode = 1;
    return;
  }
  const urlList = wantedUrls(urlsArg ? urlsArg.slice('--urls='.length) : '');
  if (!urlList.length) {
    console.error('IndexNow: no URLs to submit.');
    process.exitCode = 1;
    return;
  }
  const payload = {
    host: HOST,
    key,
    keyLocation: ORIGIN + '/' + key + '.txt',
    urlList
  };
  if (dryRun) {
    console.log('IndexNow dry run: POST ' + ENDPOINT);
    console.log(JSON.stringify(payload, null, 2));
    return;
  }
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000)
  });
  const text = await res.text().catch(() => '');
  if (res.status === 200 || res.status === 202) {
    console.log('IndexNow: submitted ' + urlList.length + ' URL' + (urlList.length === 1 ? '' : 's') + ' (' + res.status + ').');
    return;
  }
  console.error('IndexNow: the service answered ' + res.status + (text ? ' — ' + text.slice(0, 300) : ''));
  process.exitCode = 1;
}

main().catch((err) => {
  console.error('IndexNow: request failed — ' + (err && err.message ? err.message : err));
  process.exitCode = 1;
});
