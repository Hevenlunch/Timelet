import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SHIGUANG_PLAYWRIGHT || join(tmpdir(), 'shiguang-browser-qa/node_modules/playwright-core'));
const browser = await chromium.launch({
  executablePath: process.env.SHIGUANG_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
});
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', locale: 'zh-CN' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.nativeCalls = { background: 0, files: [], settings: 0 };
    window.ShiguangAndroid = {
      background: () => window.nativeCalls.background++,
      openSettings: () => window.nativeCalls.settings++,
      permission: () => false,
      beginFile: (name, mime) => {
        window.nativeCalls.files.push({ name, mime, bytes: [] });
        return true;
      },
      writeFile: chunk => {
        window.nativeCalls.files.at(-1).bytes.push(...Uint8Array.from(atob(chunk), char => char.charCodeAt(0)));
        return true;
      },
      finishFile: (share, captured) => {
        Object.assign(window.nativeCalls.files.at(-1), { share, captured });
        queueMicrotask(() => window.shiguangFileResult('ok'));
      },
      cancelFile() {}
    };
  });
  const back = () => page.evaluate(() => window.shiguangBack?.());
  const route = name => page.locator('.route-' + name).waitFor({ timeout: 8000 });
  const click = (name, selector = 'body') => page.locator(selector).getByRole('button', { name, exact: true }).click();
  await page.goto(process.env.SHIGUANG_URL || 'http://127.0.0.1:4173/');
  await route('home');
  assert.equal(await page.evaluate(() => typeof window.shiguangBack), 'function');
  await back();
  assert.equal(await page.evaluate(() => window.nativeCalls.background), 1);
  await click('拍照', 'nav');
  await route('capture');
  await page.waitForFunction(() => document.querySelector('video')?.srcObject?.getVideoTracks().length);
  const camera = await page.evaluateHandle(() => document.querySelector('video').srcObject.getVideoTracks()[0]);
  await back();
  await route('home');
  assert.equal(await camera.evaluate(track => track.readyState), 'ended');
  console.log('PASS 首页返回、相机启动及退出时释放');

  const photo = new URL('../web/assets/rose.webp', import.meta.url);
  await page.locator('#album-input').setInputFiles(fileURLToPath(photo));
  await route('identify');
  await click('稍后识别，先收录照片');
  await route('editor');
  await page.locator('textarea[name=note]').fill('保留这段草稿');
  await back();
  await route('identify');
  await back();
  await page.getByRole('dialog', { name: '放弃这次收录？' }).waitFor();
  await back();
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  await click('稍后识别，先收录照片');
  assert.equal(await page.locator('textarea[name=note]').inputValue(), '保留这段草稿');
  await page.locator('[data-action=save-record][data-value=""]').click();
  await route('detail');
  await page.locator('button[data-action=view-photo]').first().click();
  await page.locator('dialog[open]').waitFor();
  await back();
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  await route('detail');
  await page.locator('[data-page=share]').first().click();
  await route('share');
  await click('分享');
  await page.waitForFunction(() => window.nativeCalls.files[0]?.share === true);
  const image = await page.evaluate(() => window.nativeCalls.files[0]);
  assert.equal(image.mime, 'image/png');
  assert.deepEqual(image.bytes.slice(0, 8), [137, 80, 78, 71, 13, 10, 26, 10]);
  console.log('PASS 编辑与识别之间返回、草稿确认、照片弹层、分享卡原生交接');

  await back();
  await route('detail');
  await click('编辑记录');
  await route('edit');
  await page.locator('textarea[name=note]').fill('修改后仍保留草稿');
  await back();
  await page.getByRole('dialog', { name: '放弃未保存的修改？' }).waitFor();
  await back();
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  await page.locator('textarea[name=note]').fill('保留这段草稿');
  await click('保存更改');
  await route('detail');
  await back();
  await route('home');
  await page.locator('nav [data-page=profile]').first().click();
  await page.locator('[data-page=backup]').click();
  await page.locator('[data-action=export]').click();
  await page.waitForFunction(() => window.nativeCalls.files[1]?.share === false);
  const backup = await page.evaluate(() => window.nativeCalls.files[1]);
  const data = JSON.parse(Buffer.from(backup.bytes).toString('utf8'));
  assert.equal(backup.mime, 'application/json');
  assert.equal(data.records[0].note, '保留这段草稿');
  assert.match(data.records[0].photos[0].src, /^data:image\//);
  console.log('PASS 原生备份交接、中文备注和完整照片');

  await back();
  await route('profile');
  await click('拍照', 'nav');
  await route('capture');
  await page.waitForFunction(() => document.querySelector('video')?.srcObject?.getVideoTracks().length);
  await page.evaluate(() => { window.ShiguangAndroid.permission = name => name === 'camera'; });
  const cameraChooser = page.waitForEvent('filechooser');
  await click('系统相机');
  assert.equal(await (await (await cameraChooser).element()).getAttribute('id'), 'camera-input');
  const original = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 4000;
    canvas.height = 3000;
    const context = canvas.getContext('2d');
    for (let y = 0; y < 3000; y += 4) {
      context.fillStyle = y % 24 < 12 ? '#447b60' : '#d1aa76';
      context.fillRect(0, y, 4000, 4);
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .98));
    const files = new DataTransfer();
    files.items.add(new File([blob], 'camera.jpg', { type: blob.type }));
    const input = document.querySelector('#camera-input');
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return { size: blob.size, sha: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('') };
  });
  await route('identify');
  const dimensions = await page.locator('.result-image img').evaluate(async img => {
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
  assert.deepEqual(dimensions, [4000, 3000]);
  const gallery = await page.evaluate(() => window.nativeCalls.files.find(file => file.captured));
  assert.equal(gallery.mime, 'image/jpeg');
  assert.equal(gallery.bytes.length, original.size);
  assert.equal(createHash('sha256').update(Buffer.from(gallery.bytes)).digest('hex'), original.sha);
  const local = await page.locator('.result-image img').evaluate(async img => {
    const bytes = await fetch(img.src).then(response => response.arrayBuffer());
    return Array.from(new Uint8Array(bytes));
  });
  assert.equal(createHash('sha256').update(Buffer.from(local)).digest('hex'), original.sha);
  console.log('PASS 系统相册和拾光均保留同一份 4000 × 3000 原片');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
