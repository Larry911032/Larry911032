# 光學立體書

國中理化（光學單元）與 IGCSE／GCSE Physics「Light」的互動 3D 課本。六堂課，每一課都照《電學立體書》的九段流程：先猜猜看 → 看示範 → 翻開答案 → 動手試 → 挑戰過關 → 課文 → 名詞小卡 → 小測驗 → 重點整理。

網址：https://larry911032.github.io/Larry911032/optics-book/

| 課 | 主題 | 立體圖 | 挑戰 |
| --- | --- | --- | --- |
| 1 | 光的直線傳播：影子與針孔成像 | 燈泡、球、屏幕（本影／半影）；針孔相機 | 像高剛好是物高的一半 |
| 2 | 光的反射：平面鏡 | 雷射筆、兩面可轉的鏡子、牆和標靶；玻璃板成像 | 光經兩面鏡子反射打中標靶 |
| 3 | 光的折射與全反射 | 半圓形玻璃磚（或水）、雷射筆 | 找出玻璃的臨界角（±1°） |
| 4 | 透鏡成像 | 光具座：蠟燭、凸／凹透鏡、光屏、三條主要光線 | 倒立等大的實像（u = 2f） |
| 5 | 眼睛與視力矯正 | 眼球剖面、水晶體調節、近視／遠視、眼鏡 | 幫近視眼選對度數 |
| 6 | 色散與顏色 | 三稜鏡（SF10 色散）、紅綠藍色光、色光下的物體 | 同時混出黃色和白色 |

書末：公式總表、名詞索引、綜合測驗、給老師和家長的說明（含模型簡化）、資料來源。

## 目前狀態

- **完整版**：`index.html` 直接載入 `js/` 的原始碼，六課全部開放。
- **還沒拆試讀版**。要賣的時候，比照 `electricity-book/`：
  1. `index.html` 改名成 `dev.template.html`，`<script>` 換成 `<!--APP-SCRIPT-->`。
  2. 新增 `js/lessons/index.trial.js`（試讀的課完整匯入，其他課只留標題、大概念、目標，加上 `locked: true` 和 `figTitle`）。
  3. 複製 `electricity-book/tools/build.mjs`，把檔名、要排除的課（`l3-refraction` 等）改掉；`tools/package.json` 加上 `esbuild`。
  4. `js/edition.js` 的 `BUY_URL` 改成光學立體書的商品頁。

## 檔案

```
index.html            頁面骨架
css/book.css          全部樣式（從電學立體書複製，最後加了光學用的顏色）
js/app.js             路由、課程版面、預測／示範／挑戰／測驗、朗讀、進度（localStorage key：optics-book-v1）
js/three-kit.js       3D 工具組（從電學複製）＋ 光學元件：Rays（光線）、arcPoints（量角）、雷射筆、鏡子、透鏡、蠟燭、平面蠟燭像、光屏、燈泡、標靶、半圓玻璃磚、三稜鏡
js/widgets.js         平面小工具：日食、鏡面／漫反射、光纖、眼鏡度數、色光與顏料三原色
js/review.js          書末
js/hero.js            封面：平行光穿過凸透鏡／凹透鏡
js/lessons/rig.js     控制面板、讀數、編號標籤
js/lessons/l1～l6     六課
tools/                測試腳本
```

## 測試

```bash
cd tools
npm install                 # three.js（測試時離線用）
bash fetch-vendor.sh        # 或：連不到 jsDelivr 時，從 node_modules/three 複製到 vendor/three
node shoot.cjs '{"shots":[{"hash":"lesson-1","out":"shots/l1.png"},{"hash":"lesson-1","w":390,"h":844,"touch":true,"out":"shots/l1-phone.png"},{"hash":"lesson-1","dark":true,"out":"shots/l1-dark.png"}]}'
node interact.cjs           # 拖曳球、鏡子、蠟燭、光斑，並把六課的挑戰都做一次，確認都會蓋章
node flow.cjs               # 預測、翻答案、步驟、測驗、目錄、主題、進度
```

Playwright 需要另外安裝，或用環境內建的（`NODE_PATH=…/node_modules node shoot.cjs …`）。
