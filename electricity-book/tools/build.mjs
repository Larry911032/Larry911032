// 打包兩個版本：
//   試讀版 → ../trial.js（公開網站 index.html 載入它，只含第 1、2 課）
//   完整版 → dist/電學立體書-完整版.html（單一檔案、three.js 內嵌，下載後雙擊就能開，給付費買家）
// 另外產生 ../dev.html（載入原始碼，開發用；已列入 .gitignore，不會推上公開網站）
// 用法：cd tools && npm install && node build.mjs
import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'tools', 'dist');
fs.mkdirSync(dist, { recursive: true });
const base = { entryPoints: [path.join(root, 'js/app.js')], bundle: true, format: 'esm', write: false, minify: true, charset: 'utf8', target: 'es2020', legalComments: 'none' };

// 試讀版：課程清單換成 index.trial.js，第 3～7 課的內容不會進到檔案裡
const trialAlias = { name: 'trial-lessons', setup(b) {
  b.onResolve({ filter: /^\.\/lessons\/index\.js$/ }, (a) => ({ path: path.join(a.resolveDir, 'lessons', 'index.trial.js') }));
} };
const trial = await build({ ...base, external: ['three', 'three/addons/*'], define: { __EDITION__: '"trial"' }, plugins: [trialAlias] });
const trialJs = trial.outputFiles[0].text;
for (const bad of ['l3-voltage', 'l4-resistance', 'l5-circuits', 'l6-power', 'l7-mains', '用伏特計量兩個燈泡的電壓']) {
  if (trialJs.includes(bad)) throw new Error(`試讀版不該包含：${bad}`);
}
fs.writeFileSync(path.join(root, 'trial.js'), trialJs);

// 完整版：three.js 一起打包進來，不需要 import map，也不用網路就能跑 3D
const nm = path.join(root, 'tools', 'node_modules');
const threeLocal = { name: 'three-local', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(nm, 'three/build/three.module.js') }));
  b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: path.join(nm, 'three/examples/jsm', a.path.slice('three/addons/'.length)) }));
} };
const full = await build({ ...base, define: { __EDITION__: '"full"' }, plugins: [threeLocal] });
const fullJs = full.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync(path.join(root, 'css/book.css'), 'utf8');
const src = fs.readFileSync(path.join(root, 'dev.template.html'), 'utf8');
const fullHtml = src
  .replace(/<link rel="stylesheet" href="css\/book\.css">/, () => `<style>\n${css}\n</style>`)
  .replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '')
  .replace(/<p>靈感來自/, '<p>本檔案為完整版，僅供購買者個人（或已購買教師授權的班級）使用，請勿轉傳或公開分享。</p>\n  <p>靈感來自')
  .replace(/<!--APP-SCRIPT-->/, () => `<script type="module">\n${fullJs}\n</script>`);
if (/src="js\/|href="css\//.test(fullHtml)) throw new Error('完整版還有外部檔案路徑');
const fullName = '電學立體書-完整版.html';
fs.writeFileSync(path.join(dist, fullName), fullHtml);

// 公開網站的 index.html：同一個骨架，改成載入試讀版
const stamp = Date.now().toString(36);
fs.writeFileSync(path.join(root, 'index.html'), src.replace('<!--APP-SCRIPT-->', `<script type="module" src="trial.js?v=${stamp}"></script>`)
  .replace('<title>電學立體書</title>', '<title>電學立體書（試讀版）</title>'));
// 開發用頁面（不推上 GitHub）
fs.writeFileSync(path.join(root, 'dev.html'), src.replace('<!--APP-SCRIPT-->', '<script type="module" src="js/app.js"></script>'));

const kb = (s) => `${Math.round(Buffer.byteLength(s) / 1024)} KB`;
console.log(`試讀版 trial.js ${kb(trialJs)}；完整版 ${fullName} ${kb(fullHtml)}`);
