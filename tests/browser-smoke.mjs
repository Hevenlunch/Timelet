import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { readFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const testRoot = join(tmpdir(), 'shiguang-browser-qa');
const { chromium } = require(process.env.SHIGUANG_PLAYWRIGHT || join(testRoot, 'node_modules', 'playwright-core'));
const browser = await chromium.launch({
  executablePath: process.env.SHIGUANG_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
});
const base = process.env.SHIGUANG_URL || 'http://127.0.0.1:4173/';
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  locale: 'zh-CN', timezoneId: 'Asia/Shanghai', acceptDownloads: true, reducedMotion: 'reduce', colorScheme: 'light' });
const errors = [];
const page = await context.newPage();
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (['error', 'warning'].includes(message.type())) console.log('BROWSER', message.text().slice(0, 500)); });
const visible = text => page.getByText(text, { exact: true }).first().waitFor();
const button = (name, target = page) => target.getByRole('button', { name, exact: true });
const shot = name => page.screenshot({ path: join(testRoot, name + '.png') });
async function matching(name, type, target = page) {
  const promise = target.waitForEvent('download');
  await button(name, target).click();
  const file = await promise;
  assert.match(file.suggestedFilename(), type);
  return file;
}

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await visible('最近记录');
  await page.locator('.hero img').evaluate(image => image.decode());
  await shot('home-mobile');
  await button('动态日历').click();
  await visible('年度足迹');
  assert.equal(await page.locator('.calendar-cell').count(), 42);
  const activeDay = await page.locator('[aria-current=date]').getAttribute('aria-label');
  assert.match(activeDay, /1 张照片/);
  await shot('calendar-mobile');
  await button('下个月').click();
  assert.notEqual(await page.locator('.calendar-heading h2').textContent(), '');
  await button('回到今天').click();
  await page.locator('.calendar-photos button').first().click();
  await page.locator('dialog img').waitFor();
  await button('关闭', page.locator('dialog')).click();
  console.log('PASS 初始界面、年度日历和当天照片');

  await page.goto(base + '#profile');
  await page.locator('[data-page=appearance]').click();
  await button('深色').click();
  await page.locator('html[data-appearance=dark]').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('shiguang-appearance')), 'dark');
  await page.reload();
  await page.getByRole('heading', { name: '外观', exact: true }).waitFor();
  await page.locator('html[data-appearance=dark]').waitFor();
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(20, 25, 24)');
  await page.goto(base);
  await visible('最近记录');
  await page.locator('html[data-appearance=dark]').waitFor();
  await page.locator('.hero img').evaluate(image => image.decode());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await shot('home-dark');
  await page.goto(base + '#profile');
  await shot('profile-dark');
  await page.locator('[data-page=appearance]').click();
  await button('跟随系统').click();
  await page.locator('html[data-appearance=light]').waitFor();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.locator('html[data-appearance=dark]').waitFor();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.locator('html[data-appearance=light]').waitFor();

  await page.goto(base + '#timeline');
  const row = page.locator('.record-card').first();
  const bounds = await row.boundingBox();
  const cdp = await context.newCDPSession(page);
  const y = Math.floor(bounds.y + bounds.height * .58);
  const start = Math.floor(bounds.x + bounds.width * .72);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start, y }] });
  for (const distance of [30, 65, 105, 140]) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start - distance, y }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.locator('.record-card[data-revealed]').waitFor();
  await button('更多', row).click();
  await page.locator('dialog.sheet[open]').waitFor();
  await button('展开操作面板', page.locator('dialog')).press('Enter');
  await page.locator('dialog.sheet-expanded').waitFor();
  await button('收起操作面板', page.locator('dialog')).press('Enter');
  const handle = await page.locator('.sheet-handle').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + 12);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + 126, { steps: 7 });
  await page.mouse.up();
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  console.log('PASS 深浅色、跟随系统、触屏左滑、操作面板展开和拖动关闭');

  await button('拍照').click();
  await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0);
  await button('连拍').click();
  const preview = await page.locator('video').elementHandle();
  await button('拍照').click();
  await visible('精选 1 张');
  await button('拍照').click();
  await visible('精选 2 张');
  assert.equal(await preview.evaluate(node => node === document.querySelector('video')), true);
  await button('精选 2 张').click();
  await button('选第 2 张').click();
  assert.equal(await button('选第 2 张').getAttribute('aria-pressed'), 'true');
  await shot('selection-mobile');
  await button('保留这一组').click();
  await button('稍后识别，先收录照片').click();
  await page.locator('input[name=name]').fill('相机拍摄测试');
  await button('保存到拾光').click();
  await visible('相机拍摄测试');
  assert.equal(await page.locator('.album-rail img').count(), 2);
  await page.locator('.detail-image').click();
  await page.locator('.viewer-counter').getByText('1 / 2').waitFor();
  await button('下一张', page.locator('dialog')).click();
  await page.locator('.viewer-counter').getByText('2 / 2').waitFor();
  await button('关闭', page.locator('dialog')).click();
  assert.equal(await page.locator('video').count(), 0);
  console.log('PASS 相机取景、连拍、代表照和保存');

  await button('返回').click();
  await button('记录').click();
  await page.locator('#album-input').setInputFiles(resolve('web/assets/camellia.webp'));
  await page.locator('.result-panel .display-title').waitFor();
  await page.waitForFunction(() => !document.querySelector('.result-panel .spinner'), null, { timeout: 45000 });
  console.log('MODEL CAMELLIA', (await page.locator('.result-panel').innerText()).split('\n')[0]);
  await shot('recognition-mobile');
  await button('稍后识别，先收录照片').click();
  await page.locator('input[name=name]').fill('山茶花 · 试拍');
  await page.getByRole('button', { name: '分类', exact: true }).click();
  await page.getByRole('option', { name: '花草', exact: true }).click();
  await page.locator('input[name=location]').fill('阳台');
  await page.locator('textarea[name=note]').fill('今天拍了第一朵花。');
  await shot('editor-mobile');
  await button('保存到拾光').click();
  await visible('山茶花 · 试拍');
  await page.reload();
  await visible('山茶花 · 试拍');

  await button('制作分享卡').click();
  await button('清新').click();
  assert.equal(await page.locator('.share-text').getByText('阳台', { exact: true }).count(), 0);
  await page.getByLabel('显示地点').check();
  await page.locator('.share-text').getByText('阳台', { exact: true }).waitFor();
  await shot('share-mobile');
  await matching('保存图片', /\.png$/);
  await page.goto(base + '#search');
  await page.getByRole('searchbox').fill('阳台');
  await visible('找到 1 条相关记录');
  const matches = await page.locator('.record-card').count();
  assert.equal(matches, 1);
  console.log('PASS 导入、改名、地点搜索、刷新持久化和卡片下载');

  await page.goto(base + '#backup');
  await page.evaluate(() => { window.showSaveFilePicker = undefined; });
  const backup = await matching('导出 JSON 备份 2 条个人记录 · 3 张照片', /\.json$/);
  const backupPath = await backup.path();
  const archive = JSON.parse(await readFile(backupPath, 'utf-8'));
  assert.equal(archive.records.length, 2);
  assert.equal(archive.records.reduce((sum, rec) => sum + rec.photos.length, 0), 3);
  assert.match(archive.records[0].photos[0].src, /^data:image/);

  const clean = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const restored = await clean.newPage();
  await restored.goto(base + '#backup');
  await restored.locator('#restore-input').setInputFiles(backupPath);
  await restored.getByText('已恢复 2 条新记录', { exact: true }).waitFor();
  await restored.locator('#restore-input').setInputFiles(backupPath);
  await restored.getByText('已读取备份，已有的记录已保留', { exact: true }).waitFor();
  await restored.goto(base + '#calendar');
  await restored.getByText('年度足迹').waitFor();
  assert.equal(await restored.locator('.calendar-photos img').count(), 3);
  await restored.goto(base + '#backup');
  await restored.locator('#restore-input').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(archive).slice(0, -1)) });
  await restored.getByText('无法读取此备份，已有记录保留', { exact: true }).waitFor();
  assert.match(await restored.locator('.settings-list').innerText(), /2 条个人记录/);
  console.log('PASS JSON 含原照片、空环境恢复、重复导入和动态日历联动');
  await clean.close();

  await page.goto(base);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await visible('最近记录');
  const offline = await page.evaluate(async () => {
    const { recognize } = await import('./recognize.mjs');
    return Promise.all([recognize({ src: 'assets/cat-square.webp' }), recognize({ src: 'assets/sparrow.webp' }), recognize({ src: 'assets/pansy.webp' })]);
  });
  assert.equal(offline[0][0]?.name, '猫');
  assert.equal(offline[1][0]?.name, '麻雀');
  assert.equal(offline[2][0]?.name, '三色堇');
  console.log('PASS 离线重开与本地识别（猫、麻雀、三色堇）');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

