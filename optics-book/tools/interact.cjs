// 互動測試：在 3D 圖上拖曳（球、鏡子、蠟燭），並用程式把每一課的挑戰做出來，確認會蓋「過關」印章。
// 用法：NODE_PATH=<playwright 所在的 node_modules> node interact.cjs
// 頁面用 ?debug 開啟，app.js 會把目前的立體圖放在 window.__ebookFig。
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, 'shots'));
fs.mkdirSync(OUT, { recursive: true });
const VENDOR = path.join(__dirname, 'vendor', 'three');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
async function screenOf(page, xyz) {
  return page.evaluate(([x, y, z]) => {
    const f = window.__ebookFig; const cam = f.stage.camera;
    const v = new cam.position.constructor(x, y, z).project(cam);
    const r = f.stage.dom.getBoundingClientRect();
    return [r.left + (v.x * 0.5 + 0.5) * r.width, r.top + (-v.y * 0.5 + 0.5) * r.height];
  }, xyz);
}
const state = (page) => page.evaluate(() => { const s = window.__ebookFig.get(); const o = {}; for (const k in s) if (typeof s[k] !== 'object' || Array.isArray(s[k])) o[k] = typeof s[k] === 'number' ? +s[k].toFixed(3) : s[k]; return o; });
const drag = async (page, a, b) => { const [x, y] = await screenOf(page, a); const [x2, y2] = await screenOf(page, b); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 14 }); await page.mouse.up(); await page.waitForTimeout(300); };
const sealed = (page) => page.locator('.ch-card.done').count();

(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  const logs = [];
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') logs.push('[console] ' + m.text()); });
  await page.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', (route) => {
    const f = path.join(VENDOR, route.request().url().replace('https://cdn.jsdelivr.net/npm/three@0.160.0/', ''));
    if (fs.existsSync(f)) route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(f) }); else route.continue();
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const go = async (hash) => { await page.goto(`http://localhost:${port}/index.html?debug#${hash}`); await page.waitForTimeout(2000); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200); };
  const set = (p) => page.evaluate((p) => window.__ebookFig.set(p, true), p);

  // 第 1 課：拖球（影子變小）→ 針孔成像挑戰
  await go('lesson-1');
  const s1 = await state(page);
  await drag(page, [-0.2, 1.3, 0], [1.6, 1.3, 0]);
  console.log('L1 drag ball', s1.xo, '→', (await state(page)).xo);
  await set({ mode: 'pinhole', u: 3, v: 1.5 });
  console.log('L1 pinhole u=30 v=15', JSON.stringify(await state(page)), 'sealed:', await sealed(page));

  // 第 2 課：拖鏡子 2 → 潛望鏡挑戰
  await go('lesson-2');
  await drag(page, [2.0 + 0.5, 0.35, 1.4], [2.0 + 0.4, 0.35, 1.4 - 0.4]);
  console.log('L2 drag mirror →', JSON.stringify(await state(page)));
  await set({ mode: 'laser', laser: 0, m1: 45, m2: 135 });
  console.log('L2 periscope', JSON.stringify(await state(page)), 'sealed:', await sealed(page));
  await page.screenshot({ path: `${OUT}/i-l2.png` });

  // 第 3 課：找臨界角並按「記錄」
  await go('lesson-3');
  await set({ dir: 'out', mat: 'glass', i: 30 });
  console.log('L3 i=30 out', JSON.stringify(await state(page)));
  await set({ i: 42 });
  await page.click('[data-b="rec"]'); await page.waitForTimeout(200);
  console.log('L3 rec at 42°', JSON.stringify(await state(page)), 'sealed:', await sealed(page));

  // 第 4 課：拖蠟燭到 2f
  await go('lesson-4');
  await drag(page, [-3.0, 1.2, 0], [-2.0, 1.0, 0]);
  const s4 = await state(page);
  console.log('L4 drag candle', JSON.stringify(s4));
  if (!(await sealed(page))) { await set({ kind: 'convex', f: 1.0, u: 2.0 }); }
  console.log('L4 u=2f', JSON.stringify(await state(page)), 'sealed:', await sealed(page));
  await page.screenshot({ path: `${OUT}/i-l4.png` });

  // 第 5 課：近視 −2.50 D
  await go('lesson-5');
  await set({ eye: 'myopia', obj: 'far', A: 0, g: -2.25 });
  console.log('L5 g=-2.25', JSON.stringify(await state(page)), 'sealed:', await sealed(page));
  await set({ g: -2.5 });
  console.log('L5 g=-2.50', JSON.stringify(await state(page)), 'sealed:', await sealed(page));
  await set({ eye: 'normal', obj: 'near', A: 4, g: 0 });
  console.log('L5 normal near A=4', JSON.stringify(await state(page)));
  await set({ eye: 'hyper', obj: 'near', A: 4, g: 2.25 });
  console.log('L5 hyper near A=4 g=+2.25', JSON.stringify(await state(page)));

  // 第 6 課：拖光斑做出黃和白
  await go('lesson-6');
  await page.click('.ctl-seg button[data-v="mix"]'); await page.waitForTimeout(300);
  await drag(page, [-1.9, 1.0, -1.79], [0, 1.7, -1.79]);   // 紅
  await drag(page, [0, 2.4, -1.79], [0, 1.75, -1.79]);     // 綠（和紅疊在一起時會先抓到上面那個）
  console.log('L6 after drags', JSON.stringify(await state(page)));
  await set({ rp: [0, 1.7], gp: [0, 1.7], bp: [1.8, 1.7] });
  console.log('L6 solved', JSON.stringify(await state(page)), 'sealed:', await sealed(page));
  await page.screenshot({ path: `${OUT}/i-l6.png` });

  console.log('stamps:', await page.evaluate(() => JSON.parse(localStorage.getItem('optics-book-v1')).stamps));
  logs.forEach((l) => console.log(l));
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
