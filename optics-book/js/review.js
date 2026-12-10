// 書末：公式總表、名詞索引、綜合測驗、給老師和家長、資料來源
const FORMULAS = [
  { f: 'c ≈ 3 × 10⁸ m/s', say: '真空中的光速（精確值 299 792 458 m/s）', unit: 'm/s', n: 1 },
  { f: '像高 ÷ 物高 = 像距 ÷ 物距', say: '針孔成像（相似三角形）', unit: '', n: 1 },
  { f: '入射角 i = 反射角 r', say: '反射定律（角度從法線量起）', unit: '度', n: 2 },
  { f: '像距 = 物距', say: '平面鏡成像：正立、等大、虛像、左右相反', unit: '', n: 2 },
  { f: 'n = c ÷ v', say: '折射率 = 真空光速 ÷ 介質中的光速', unit: '沒有單位', n: 3 },
  { f: 'n₁ sin θ₁ = n₂ sin θ₂', say: '斯乃耳定律（進階・IGCSE）', unit: '', n: 3, adv: true },
  { f: 'sin c = 1 ÷ n', say: '臨界角（進階・IGCSE）：光從折射率 n 射向空氣', unit: '', n: 3, adv: true },
  { f: '1/f = 1/u + 1/v', say: '透鏡公式（進階・IGCSE；虛像 v 取負、凹透鏡 f 取負）', unit: '', n: 4, adv: true },
  { f: 'm = 像高 ÷ 物高 = v ÷ u', say: '放大率（進階・IGCSE）', unit: '倍', n: 4, adv: true },
  { f: 'P = 1 ÷ f', say: '屈光度 = 1 ÷ 焦距（公尺）；台灣說的 100 度 = 1 D', unit: 'D（屈光度）', n: 5 },
  { f: '紅＋綠＝黃，綠＋藍＝青，紅＋藍＝洋紅，紅＋綠＋藍＝白', say: '色光混合（越加越亮）', unit: '', n: 6 },
];

const SOURCES = [
  { t: 'NIST：真空中的光速 c = 299 792 458 m/s（定義值）', u: 'https://physics.nist.gov/cgi-bin/cuu/Value?c' },
  { t: 'OpenStax《College Physics 2e》25.3 The Law of Refraction：折射率表（水 1.333、冕牌玻璃 1.52、鑽石 2.419）與斯乃耳定律', u: 'https://openstax.org/books/college-physics-2e/pages/25-3-the-law-of-refraction' },
  { t: 'OpenStax《College Physics 2e》25.4 Total Internal Reflection：臨界角、光纖、鑽石', u: 'https://openstax.org/books/college-physics-2e/pages/25-4-total-internal-reflection' },
  { t: 'OpenStax《College Physics 2e》25.5 Dispersion: The Rainbow and Prisms：色散與彩虹', u: 'https://openstax.org/books/college-physics-2e/pages/25-5-dispersion-the-rainbow-and-prisms' },
  { t: 'OpenStax《College Physics 2e》26.1 Physics of the Eye：調節、近點 25 cm、屈光度', u: 'https://openstax.org/books/college-physics-2e/pages/26-1-physics-of-the-eye' },
  { t: 'SCHOTT 光學玻璃資料表：SF10 的 nd = 1.728、nF − nC = 0.0256（第 6 課三稜鏡的折射率由此估算）', u: 'https://www.schott.com/shop/advanced-optics/en/Optical-Glass/SF10/c/glass-SF10' },
  { t: 'PhET 互動模擬「光的折射」與「幾何光學」：學完之後可以自己做實驗', u: 'https://phet.colorado.edu/zh_TW/simulations/bending-light' },
  { t: '這本書的形式參考 Techartist 的 3D 物理書《Every Joule》：先預測、再觀察、再動手、最後挑戰', u: 'https://iamtechartist.com/every-joule/' },
];

export function renderReview(LESSONS) {
  return `
  <section>
    <p class="eyebrow">書末 <span class="en">Review</span></p>
    <h1 class="rv-title">總複習</h1>
    <p class="rv-lead">${LESSONS.length} 堂課的公式、名詞和題目都整理在這裡。考試前翻一翻，或用綜合測驗檢查自己哪一課還不熟。標「進階」的是 IGCSE／GCSE 才需要的公式，國中生可以跳過。</p>
  </section>

  <section aria-labelledby="rv-f">
    <h2 class="h2" id="rv-f">公式總表</h2>
    <table class="tbl"><thead><tr><th>公式</th><th>意思</th><th>單位</th><th>課</th></tr></thead>
      <tbody>${FORMULAS.map((r) => `<tr><td class="f">${r.f}</td><td>${r.adv ? '<span class="adv">進階</span>' : ''}${r.say}</td><td>${r.unit}</td><td><a href="#lesson-${r.n}">第 ${r.n} 課</a></td></tr>`).join('')}</tbody></table>
  </section>

  <section aria-labelledby="rv-g">
    <h2 class="h2" id="rv-g">名詞索引（中英對照）</h2>
    <div class="gloss">${LESSONS.map((L) => `
      <div><h3><a href="#lesson-${L.num}">第 ${L.num} 課　${L.title}</a></h3>
        <dl>${L.keywords.map((k) => `<div><dt>${k.t}<span class="en">${k.en}</span></dt><dd>${k.d}</dd></div>`).join('')}</dl></div>`).join('')}
    </div>
  </section>

  <section aria-labelledby="rv-q">
    <h2 class="h2" id="rv-q">綜合測驗</h2>
    <p>每一課挑兩題，一共 ${LESSONS.length * 2} 題。答錯的題目會顯示解析，也可以回到那一課再看一次。</p>
    <div id="review-quiz"></div>
  </section>

  <section class="notes" aria-labelledby="rv-t">
    <h2 class="h2" id="rv-t">給老師和家長</h2>
    <ul>
      <li><strong>怎麼用：</strong>每一課大約 25 到 40 分鐘。先讓學生自己完成「先猜猜看」，再用投影帶「看示範」，請學生說說自己的預測為什麼對或錯。「動手試」適合兩人一組用平板或電腦操作，「挑戰過關」可以當作下課前的小任務，「小測驗」可以當作形成性評量。</li>
      <li><strong>對應的課程：</strong>國中自然科學（八年級理化）的光學單元：光的直線傳播、光的反射與平面鏡、光的折射、透鏡成像、眼睛與光學儀器、色散與顏色。也涵蓋 IGCSE Physics（Cambridge 0625、Edexcel 4PH1）與 GCSE Physics 的 Light 主題（反射、折射、臨界角與全反射、薄透鏡、色散）。名詞小卡附英文，方便雙語學習。</li>
      <li><strong>模型做了哪些簡化：</strong>
        <ul>
          <li>第 1 課的大燈泡當成均勻發光的圓盤，半影由暗到亮的變化畫成線性漸層；真實的亮度分布略有不同。</li>
          <li>第 3 課的光一律對準半圓形玻璃磚的圓心，所以穿過圓弧面時不偏折；反射光的亮度用菲涅耳公式（不偏振光）估算，為了看得清楚有加強。</li>
          <li>第 4 課用<strong>薄透鏡近似</strong>：把透鏡當成沒有厚度的一個平面，光線在中央平面一次偏折，也忽略了球面像差和色差。</li>
          <li>第 5 課用「簡化眼」：角膜和水晶體合成一片放鬆時 60 D 的薄透鏡，近視眼和遠視眼只改變眼球長度；眼鏡離眼睛 12 mm。焦點偏離視網膜的距離和眼球長度的差別放大 5 倍畫出，書本的距離也不按比例。</li>
          <li>第 6 課的三稜鏡用 SF10 重火石玻璃的折射率（柯西公式近似），各色光的偏折角是真的算出來的；色光混合和物體顏色把色光當成純紅、純綠、純藍，真實的燈光和顏料會混雜其他波長。</li>
        </ul>
      </li>
      <li><strong>進度存在哪裡：</strong>過關印章和測驗分數只存在這台裝置的瀏覽器裡，換裝置或清除瀏覽資料就會重來。</li>
      <li><strong>朗讀：</strong>使用瀏覽器內建的語音，有沒有中文語音、聽起來怎麼樣，會因裝置而不同。</li>
    </ul>
  </section>

  <section aria-labelledby="rv-s">
    <h2 class="h2" id="rv-s">資料來源與說明</h2>
    <ol class="src">${SOURCES.map((s) => `<li>${s.t}：<a href="${s.u}" target="_blank" rel="noopener">${s.u.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a></li>`).join('')}</ol>
    <p class="f-note">書中的折射率取常見的教科書數值：水 1.33、一般玻璃約 1.5；實際數值會隨材料和光的顏色略有不同。</p>
  </section>`;
}
