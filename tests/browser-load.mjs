import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const area = join(tmpdir(), 'shiguang-browser-qa');
const { chromium } = require(process.env.SHIGUANG_PLAYWRIGHT || join(area, 'node_modules', 'playwright-core'));
const browser = await chromium.launch({ executablePath: process.env.SHIGUANG_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const base = process.env.SHIGUANG_URL || 'http://127.0.0.1:4173/';

try {
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai', serviceWorkers: 'block' });
  const page = await mobile.newPage();
  await page.goto(base);
  await page.locator('.hero').waitFor();
  await page.evaluate(async () => {
    const photo = await fetch('assets/camellia.webp').then(response => response.blob());
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shiguang-v1');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('records', 'readwrite');
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      const store = tx.objectStore('records');
      const categories = ['flowers', 'trees', 'pets', 'birds', 'scenery', 'other'];
      for (let i = 0; i < 2500; i++) {
        const taken = new Date(2026, 10, 23 - Math.floor(i / 5), 10, 0, i % 60).toISOString();
        store.put({ id: 'perf-' + i, name: '样本照片 ' + i, category: categories[i % 6], location: '公园 ' + (i % 20),
          weather: '晴', taken, photos: [{ blob: photo, thumb: photo, source: 'album' }] });
      }
    });
    db.close();
  });

  await page.goto(base + '#timeline');
  await page.reload();
  await page.locator('.record-card').first().waitFor();
  const cdp = await mobile.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const result = await page.evaluate(async () => {
    const initialRows = document.querySelectorAll('.record-card').length;
    const target = document.querySelector('#page');
    const elapsed = performance.now();
    let last = 0;
    const frames = [];
    await new Promise(resolve => {
      const frame = now => {
        if (last) frames.push(now - last);
        last = now;
        target.scrollTop = (now - elapsed) * 1.4;
        if (now - elapsed < 1250) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
    frames.sort((a, b) => a - b);
    return { initialRows, frames: frames.length, medianMs: frames[Math.floor(frames.length * .5)],
      p95Ms: frames[Math.floor(frames.length * .95)] };
  });
  assert.equal(result.initialRows, 32);
  await page.getByRole('button', { name: '加载更多' }).click();
  assert.equal(await page.locator('.record-card').count(), 64);
  await page.goto(base + '#search');
  const started = Date.now();
  await page.getByRole('searchbox').fill('照片 2499');
  await page.getByText('找到 1 条相关记录', { exact: true }).waitFor();
  console.log('PERFORMANCE', JSON.stringify({ ...result, searchWallMs: Date.now() - started }));
  await page.locator('.record-link').first().click();
  await page.getByRole('button', { name: '返回', exact: true }).click();
  assert.equal(await page.getByRole('searchbox').inputValue(), '照片 2499');
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(base + '#calendar');
  await page.getByText('年度足迹').waitFor();
  assert.equal(await page.evaluate(() => document.querySelector('#page').scrollWidth > innerWidth), false);
  await page.screenshot({ path: join(area, 'calendar-320.png') });
  await mobile.close();

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const desktopPage = await desktop.newPage();
  await desktopPage.goto(base);
  await desktopPage.locator('.hero img').evaluate(image => image.decode());
  await desktopPage.screenshot({ path: join(area, 'home-desktop.png') });
  await desktopPage.goto(base + '#backup');
  await desktopPage.getByRole('heading', { name: '备份与恢复' }).waitFor();
  const ref = (await fs.readdir('软件参考图')).filter(name => name.endsWith('.png')).sort()[0];
  const photo = 'data:image/png;base64,' + (await fs.readFile(join('软件参考图', ref))).toString('base64');
  const records = Array.from({ length: 18 }, (_, i) => ({ id: 'large-' + i, name: '恢复 ' + i,
    category: 'flowers', taken: new Date().toISOString(), photos: [{ src: photo, source: 'album' }] }));
  const buffer = Buffer.from(JSON.stringify({ format: 'shiguang', version: 1, pets: [], records }));
  const file = join(area, 'large-restore.json');
  await fs.writeFile(file, buffer);
  try {
    const time = Date.now();
    await desktopPage.locator('#restore-input').setInputFiles(file);
    await desktopPage.getByText('已恢复 18 条新记录', { exact: true }).waitFor({ timeout: 60000 });
    assert.match(await desktopPage.locator('.settings-list').innerText(), /18 张照片/);
    await desktopPage.reload();
    await desktopPage.getByText('18 条个人记录 · 18 张照片', { exact: true }).waitFor();
    console.log('LARGE_BACKUP', Math.round(buffer.byteLength / 1024 / 1024), 'MiB', Date.now() - time, 'ms');
  } finally {
    await fs.unlink(file);
  }
} finally {
  await browser.close();
}

