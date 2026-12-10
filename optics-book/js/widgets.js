// 課文裡的平面小工具（SVG）：日食、漫反射、光纖、透鏡計算、眼鏡度數、色光與顏料
const NS = 'http://www.w3.org/2000/svg';
let wid = 0;
const arrowDefs = (id, cls = 'f-ink') => `<defs><marker id="ah${id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" class="${cls}"/></marker></defs>`;

/* ---------- 第 1 課：日食（本影、半影） ---------- */
export function eclipseSVG() {
  const id = ++wid;
  // 太陽（左，大）、月球（中）、地球（右）。從太陽上下緣畫擦過月球的直線
  const S = [40, 120], Sr = 58, M = [250, 120], Mr = 16, Ex = 400;
  const line = (y0, yM, cls) => { const x1 = S[0], y1 = S[1] + y0, x2 = M[0], y2 = M[1] + yM; const k = (Ex - x1) / (x2 - x1); return `<line x1="${x1}" y1="${y1}" x2="${Ex}" y2="${(y1 + (y2 - y1) * k).toFixed(1)}" class="${cls}"/>`; };
  return `<figure class="wfig">
  <svg viewBox="0 0 460 250" role="img" aria-label="日食示意圖：太陽、月球、地球排成一直線。月球的本影落在地球上一小塊地方，那裡看到日全食；周圍較大範圍是半影，看到日偏食。">
    ${arrowDefs(id)}
    <circle cx="${S[0]}" cy="${S[1]}" r="${Sr}" class="f-sun s-ink"/>
    <path d="M${M[0]} ${M[1] - Mr} L${Ex} ${M[1] - 4} L${Ex} ${M[1] + 4} L${M[0]} ${M[1] + Mr}z" class="f-umbra"/>
    <path d="M${M[0]} ${M[1] - Mr} L${Ex} 58 L${Ex} ${M[1] - 4}z M${M[0]} ${M[1] + Mr} L${Ex} 182 L${Ex} ${M[1] + 4}z" class="f-penumbra"/>
    ${line(-Sr, -Mr, 's-ray')}${line(Sr, Mr, 's-ray')}${line(Sr, -Mr, 's-ray dash')}${line(-Sr, Mr, 's-ray dash')}
    <circle cx="${M[0]}" cy="${M[1]}" r="${Mr}" class="f-moon s-ink"/>
    <path d="M${Ex} 20 A140 140 0 0 1 ${Ex} 220" class="f-earth s-ink"/>
    <text x="${S[0]}" y="214" class="t-lab mid">太陽</text><text x="${M[0]}" y="${M[1] + 40}" class="t-lab mid">月球</text><text x="448" y="236" class="t-lab end">地球</text>
    <text x="${Ex - 6}" y="${M[1] + 4}" class="t-note end">本影：日全食</text>
    <text x="${Ex - 6}" y="76" class="t-note end">半影：日偏食</text>
  </svg>
  <figcaption>圖：日食（示意圖，大小和距離不按比例）。站在本影裡的人，太陽完全被月球擋住；站在半影裡的人，只被擋住一部分。</figcaption></figure>`;
}

/* ---------- 第 2 課：鏡面反射與漫反射 ---------- */
export function reflectSVG() {
  const id = ++wid;
  const inc = (x0) => [0, 1, 2].map((k) => `<line x1="${x0 + k * 26}" y1="30" x2="${x0 + 60 + k * 26}" y2="120" class="s-ray" marker-end="url(#ah${id})"/>`).join('');
  const outS = (x0) => [0, 1, 2].map((k) => `<line x1="${x0 + 60 + k * 26}" y1="120" x2="${x0 + 120 + k * 26}" y2="30" class="s-ray" marker-end="url(#ah${id})"/>`).join('');
  const angs = [-62, -18, 34];
  const outD = (x0) => [0, 1, 2].map((k) => { const a = (angs[k] * Math.PI) / 180, x = x0 + 60 + k * 26; return `<line x1="${x}" y1="120" x2="${(x + Math.sin(a) * 85).toFixed(1)}" y2="${(120 - Math.cos(a) * 85).toFixed(1)}" class="s-ray" marker-end="url(#ah${id})"/>`; }).join('');
  let rough = 'M240 120';
  for (let x = 240; x <= 430; x += 10) rough += ` L${x} ${120 + (x / 10) % 2 * 7 - 3}`;
  return `<figure class="wfig">
  <svg viewBox="0 0 450 175" role="img" aria-label="左圖：光滑鏡面把三道平行光反射成三道平行光（鏡面反射）。右圖：粗糙表面把三道平行光反射到不同方向（漫反射）。">
    ${arrowDefs(id, 'f-ray')}
    <rect x="15" y="120" width="200" height="10" class="f-glass s-ink"/>
    ${inc(30)}${outS(30)}
    <path d="${rough} L430 136 L240 136z" class="f-card s-ink"/>
    ${inc(255)}${outD(255)}
    <text x="115" y="160" class="t-lab mid">鏡面反射：光滑表面</text><text x="335" y="160" class="t-lab mid">漫反射：粗糙表面</text>
  </svg>
  <figcaption>圖：每一道光都遵守反射定律。粗糙表面上每一點的法線方向不同，所以反射光散開。</figcaption></figure>`;
}

/* ---------- 第 3 課：光纖（纖芯 n = 1.50，外層包覆 n = 1.46） ---------- */
export function fiber(el) {
  const id = ++wid;
  const n1 = 1.5, n2 = 1.46, crit = Math.asin(n2 / n1) * 180 / Math.PI;
  el.innerHTML = `<figure class="wfig">
    <div class="wctl"><label class="wrange">光射入光纖的角度 <input type="range" min="0" max="40" step="1" value="12"><output>12°</output></label></div>
    <svg viewBox="0 0 560 170" role="img" aria-label="光纖示意圖：中間是纖芯，外面包著折射率較小的包覆層。光在纖芯和包覆層的交界一直全反射前進；射入角度太大時，光會從側面漏出去。"></svg>
    <p class="wread" aria-live="polite"></p>
    <figcaption>圖：光纖的剖面（粗細放大很多倍）。纖芯 n = 1.50，包覆層 n = 1.46，臨界角約 ${crit.toFixed(1)}°。</figcaption></figure>`;
  const svg = el.querySelector('svg'), input = el.querySelector('input'), out = el.querySelector('output'), read = el.querySelector('.wread');
  const x0 = 70, x1 = 545, top = 60, bot = 110, mid = 85;
  function draw() {
    const th = +input.value; out.textContent = `${th}°`;
    const phi = Math.asin(Math.sin(th * Math.PI / 180) / n1); // 纖芯內和軸的夾角
    const inc = 90 - phi * 180 / Math.PI;                       // 碰到側面的入射角
    let pts = `${x0 - 60},${(mid + Math.tan(th * Math.PI / 180) * 60).toFixed(1)} ${x0},${mid}`;
    let x = x0, y = mid, dy = -1, leak = '';
    if (phi < 1e-3) pts += ` ${x1},${mid}`;
    else {
      for (let k = 0; k < 60 && x < x1; k++) {
        const yt = dy < 0 ? top : bot; const dx = Math.abs(yt - y) / Math.tan(phi);
        if (x + dx > x1) { pts += ` ${x1},${(y + dy * (x1 - x) * Math.tan(phi)).toFixed(1)}`; x = x1; break; }
        x += dx; y = yt; pts += ` ${x.toFixed(1)},${y}`;
        if (inc < crit) { const lx = x + 40 / Math.tan(phi) * 0.6; leak = `<line x1="${x.toFixed(1)}" y1="${y}" x2="${lx.toFixed(1)}" y2="${y + dy * 40}" class="s-laser" marker-end="url(#ah${id})"/>`; break; }
        dy = -dy;
      }
    }
    svg.innerHTML = `${arrowDefs(id, 'f-laser')}
      <rect x="${x0}" y="${top - 22}" width="${x1 - x0}" height="${bot - top + 44}" rx="8" class="f-glass s-ink"/>
      <rect x="${x0}" y="${top}" width="${x1 - x0}" height="${bot - top}" class="f-card s-ink" opacity="0.7"/>
      <text x="${x0 + 8}" y="${top - 6}" class="t-note">包覆層 n = 1.46</text><text x="${x0 + 8}" y="${bot - 6}" class="t-note">纖芯 n = 1.50</text>
      <polyline points="${pts}" class="s-laser" marker-end="url(#ah${id})"/>${leak}`;
    read.innerHTML = inc >= crit
      ? `光碰到側面的入射角 <b>${inc.toFixed(1)}°</b> 大於臨界角 ${crit.toFixed(1)}°，每次都<b>全反射</b>，光一路傳到另一端。`
      : `入射角只有 <b>${inc.toFixed(1)}°</b>，小於臨界角 ${crit.toFixed(1)}°，光會從側面<b>漏出去</b>。所以光要從接近光纖軸線的方向射進去。`;
  }
  input.addEventListener('input', draw);
  draw();
}

/* ---------- 第 5 課：眼鏡度數換算 ---------- */
export function glassesCalc(el) {
  el.innerHTML = `<figure class="wfig">
    <div class="wctl"><label class="wrange">近視度數 <input type="range" min="50" max="800" step="25" value="300"><output>300 度</output></label></div>
    <svg viewBox="0 0 420 70" role="img" aria-label="一條代表距離的數線，標出這個度數的近視眼不戴眼鏡時，能看清楚的最遠距離。"></svg>
    <p class="wread" aria-live="polite"></p>
    <figcaption>台灣說的「度數」＝屈光度 × 100。近視眼看得清楚的最遠距離（遠點）約等於 1 ÷ 屈光度（公尺），這裡忽略鏡片和眼睛之間的距離。</figcaption></figure>`;
  const input = el.querySelector('input'), out = el.querySelector('output'), read = el.querySelector('.wread'), svg = el.querySelector('svg');
  function draw() {
    const deg = +input.value, D = deg / 100, far = 100 / D; // cm
    out.textContent = `${deg} 度`;
    const X = (cm) => 30 + Math.min(1, cm / 200) * 360;
    svg.innerHTML = `<line x1="30" y1="40" x2="390" y2="40" class="s-ink"/>
      ${[0, 50, 100, 150, 200].map((c) => `<line x1="${X(c)}" y1="36" x2="${X(c)}" y2="44" class="s-ink"/><text x="${X(c)}" y="60" class="t-tick mid">${c} cm</text>`).join('')}
      <rect x="30" y="30" width="${X(far) - 30}" height="20" rx="4" class="f-earth" opacity="0.7"/>
      <text x="34" y="22" class="t-note">看得清楚</text><text x="${Math.min(386, X(far) + 4)}" y="22" class="t-note ${far > 180 ? 'end' : ''}">${far >= 200 ? '' : '再遠就模糊'}</text>`;
    read.innerHTML = `${deg} 度 = <b>−${D.toFixed(2)} D</b>（凹透鏡），焦距 <b>${(far).toFixed(0)} cm</b>。不戴眼鏡時，大約 <b>${far.toFixed(0)} cm</b> 以外的東西就看不清楚。`;
  }
  input.addEventListener('input', draw); draw();
}

/* ---------- 第 6 課：色光三原色與顏料三原色 ---------- */
export function primariesSVG() {
  const c = (cx, cy, fill, blend) => `<circle cx="${cx}" cy="${cy}" r="46" fill="${fill}" style="mix-blend-mode:${blend}"/>`;
  return `<figure class="wfig">
  <svg viewBox="0 0 440 210" role="img" aria-label="左圖：黑色背景上紅、綠、藍三個圓形色光重疊，兩兩重疊變成黃、青、洋紅，中間三個重疊是白色。右圖：白色背景上青、洋紅、黃三種顏料重疊，兩兩重疊變成藍、紅、綠，中間接近黑色。">
    <rect x="10" y="10" width="200" height="170" rx="10" fill="#0b0f16"/>
    <g style="isolation:isolate">${c(85, 75, '#ff0000', 'screen')}${c(135, 75, '#00ff00', 'screen')}${c(110, 117, '#0000ff', 'screen')}</g>
    <rect x="230" y="10" width="200" height="170" rx="10" fill="#ffffff" class="s-ink"/>
    <g style="isolation:isolate">${c(305, 75, '#00ffff', 'multiply')}${c(355, 75, '#ff00ff', 'multiply')}${c(330, 117, '#ffff00', 'multiply')}</g>
    <text x="110" y="200" class="t-lab mid">色光三原色：越加越亮</text><text x="330" y="200" class="t-lab mid">顏料三原色：越混越暗</text>
  </svg>
  <figcaption>圖：色光是「相加」：紅＋綠＝黃、綠＋藍＝青、紅＋藍＝洋紅、三者＝白。顏料是「相減」：每種顏料吸收一部分色光。</figcaption></figure>`;
}

export { NS, arrowDefs };
