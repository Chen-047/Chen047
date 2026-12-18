// 整頁煙霧測試：node car/tests/smoke.mjs（需要 Playwright）
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

// 優先用專案內的 playwright，沒有就用全域安裝的
let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  const globalRoot = execSync('npm root -g').toString().trim();
  ({ chromium } = createRequire(import.meta.url)(path.join(globalRoot, 'playwright')));
}

const root = fileURLToPath(new URL('../..', import.meta.url));
const PORT = 8765;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const URL_ = `http://localhost:${PORT}/car/`;
const shotDir = process.env.SHOTS;
let failed = 0;

async function check(name, fn) {
  try { await fn(); console.log(`ok - ${name}`); } catch (e) { failed++; console.log(`not ok - ${name}\n  ${e.message}`); }
}

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  await new Promise((r) => setTimeout(r, 600));
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL_);
  await page.waitForFunction(() => window.__car, null, { timeout: 15000 });
  await page.waitForTimeout(800);

  await check('沒有頁面錯誤', () => assert.deepEqual(errors, []));
  await check('六個系統加「全部」', async () => {
    assert.equal(await page.locator('#systems button[data-system]').count(), 7);
  });
  await check('點動力系統列出該系統零件', async () => {
    await page.click('#systems button[data-system="power"]');
    const names = await page.locator('#info button[data-part]').allTextContents();
    assert.ok(names.some((n) => n.includes('CVT')), names.join(','));
    assert.ok(!names.some((n) => n.includes('水箱')));
  });
  await check('從清單點零件顯示說明卡', async () => {
    await page.click('#info button[data-part="engine"]');
    await page.waitForSelector('#info[data-part="engine"]');
    assert.match(await page.textContent('#info'), /引擎/);
    assert.match(await page.textContent('#info'), /保養/);
  });
  await check('說明卡的連動零件可以點', async () => {
    await page.click('#info button[data-part="cvt"]');
    await page.waitForSelector('#info[data-part="cvt"]');
  });
  await check('拆解後在 3D 上點引擎仍選到引擎', async () => {
    await page.click('#systems button[data-system="all"]');
    await page.fill('#explode', '1');
    await page.dispatchEvent('#explode', 'input');
    await page.evaluate(() => window.__car.select(null));
    await page.waitForTimeout(900);
    const p = await page.evaluate(() => window.__car.screenPos('engine'));
    await page.mouse.click(p.x, p.y);
    await page.waitForSelector('#info[data-part="engine"]', { timeout: 3000 });
  });
  await check('拖曳旋轉不會選到零件', async () => {
    await page.evaluate(() => window.__car.select(null));
    await page.click('#systems button[data-system="all"]');
    const p = await page.evaluate(() => window.__car.screenPos('cvt'));
    await page.mouse.move(p.x, p.y); await page.mouse.down();
    await page.mouse.move(p.x + 60, p.y + 10, { steps: 5 }); await page.mouse.up();
    assert.notEqual(await page.getAttribute('#info', 'data-part'), 'cvt');
  });
  await check('點「全部」後零件恢復不透明', async () => {
    await page.click('#systems button[data-system="cooling"]');
    await page.click('#systems button[data-system="all"]');
    assert.equal(await page.evaluate(() => window.__car.dimmedCount()), 0);
  });
  await check('動力傳遞按鈕切換', async () => {
    await page.click('#flow');
    assert.equal(await page.getAttribute('#flow', 'aria-pressed'), 'true');
  });
  if (shotDir) await page.screenshot({ path: `${shotDir}/desktop.png` });

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.goto(URL_);
  await phone.waitForFunction(() => window.__car, null, { timeout: 15000 });
  await check('手機：畫布高度至少佔畫面三成', async () => {
    const box = await phone.locator('#stage canvas').boundingBox();
    assert.ok(box.height >= 844 * 0.3, `canvas 高 ${box.height}`);
  });
  await check('手機：點一下零件可以選取', async () => {
    await phone.waitForTimeout(800);
    const p = await phone.evaluate(() => window.__car.screenPos('engine'));
    await phone.touchscreen.tap(p.x, p.y);
    await phone.waitForSelector('#info[data-part]', { timeout: 3000 });
  });
  await check('手機：雙指縮放（一指不動）不會選到零件', async () => {
    await phone.evaluate(() => window.__car.select(null));
    await phone.evaluate(() => document.getElementById('info').removeAttribute('data-part'));
    const a = await phone.evaluate(() => window.__car.screenPos('engine'));
    const b = { x: a.x - 80, y: a.y - 60 };
    const cdp = await phone.context().newCDPSession(phone);
    const tp = (p, id) => ({ x: p.x, y: p.y, id });
    // 移動的手指先放，不動的手指（壓在引擎上）後放、最後才抬起
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(b, 2)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(b, 2), tp(a, 1)] });
    let last = b;
    for (let i = 1; i <= 5; i++) {
      last = { x: b.x - i * 12, y: b.y - i * 8 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [tp(last, 2), tp(a, 1)] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [tp(a, 1)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await phone.waitForTimeout(300);
    assert.equal(await phone.getAttribute('#info', 'data-part'), null);
  });
  if (shotDir) await phone.screenshot({ path: `${shotDir}/phone.png` });

  const broken = await browser.newPage();
  await broken.route('**/vendor/three.module.min.js', (r) => r.abort());
  await broken.goto(URL_);
  await check('函式庫載入失敗時顯示錯誤訊息', async () => {
    await broken.waitForSelector('#error:not([hidden])', { timeout: 8000 });
    assert.match(await broken.textContent('#error'), /載入失敗/);
  });
} finally {
  await browser.close();
  server.kill();
}
console.log(failed ? `# fail ${failed}` : '# all passed');
process.exit(failed ? 1 : 0);
