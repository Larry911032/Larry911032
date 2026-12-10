// 第 1 課 光的直線傳播：影子（本影、半影）與針孔成像
import { Stage, THREE, V3, Rays, solid, cyl, rbox, rimMat, makeBulb, makeScreen, makeCandle, flatCandle, pal, clamp } from '../three-kit.js';
import { controls, readouts, emitter, numTags } from './rig.js';
import { eclipseSVG } from '../widgets.js';

// 單位：立體圖裡 1 格 = 10 cm
const CM = 10;
const SRC_X = -3.0, SCR_X = 2.6, YC = 1.3, RB = 0.25; // 光源位置、屏幕位置、光軸高度、球的半徑
const BIG = 0.2, SMALL = 0.03;

function mount({ stageEl, controlsEl, readoutsEl }) {
  const stage = new Stage(stageEl, { camera: [-2.2, 4.6, 8.6], target: [0, 1.0, 0], fov: 32 });
  const rays = new Rays(stage);
  const ev = emitter();
  const state = { mode: 'shadow', src: 'point', xo: -0.2, u: 2.5, v: 1.5 };

  /* ---------- 影子場景 ---------- */
  const shadowG = new THREE.Group(); stage.add(shadowG);
  const bulb = makeBulb({ r: SMALL, y: YC }); bulb.group.position.x = SRC_X; shadowG.add(bulb.group);
  const ballG = new THREE.Group(); shadowG.add(ballG);
  const ball = solid(new THREE.SphereGeometry(RB, 32, 24), 'red'); ball.position.y = YC; ballG.add(ball);
  const ballPost = cyl(0.025, YC - RB, 'metal', { hull: 0.006, seg: 10 }); ballPost.position.y = (YC - RB) / 2; ballG.add(ballPost);
  const ballFoot = solid(rbox(0.34, 0.05, 0.3, 0.02), 'body2'); ballFoot.position.y = 0.025; ballG.add(ballFoot);
  const scr = makeScreen({ w: 2.8, h: 2.4, y0: 0.1 }); scr.group.position.x = SCR_X; shadowG.add(scr.group);
  // 屏幕上的影子：畫在貼圖上（本影全黑、半影由暗到亮）
  const SW = 2.8, SH = 2.4, PX = 512 / SW;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * SH / SW);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  shadowPlane.rotation.y = -Math.PI / 2; shadowPlane.position.set(SCR_X - 0.035, 0.1 + SH / 2, 0); shadowPlane.renderOrder = 2; shadowG.add(shadowPlane);
  const umLab = stage.addLabel('本影', () => V3(SCR_X - 0.05, YC, 0), { cls: 'chip small' });
  const peLab = stage.addLabel('半影', () => V3(SCR_X - 0.05, YC + (shadowInfo.ru + shadowInfo.rp) / 2, 0), { cls: 'chip small' });
  const shadowInfo = { ru: 0, rp: 0 };

  /* ---------- 針孔成像場景 ---------- */
  const pinG = new THREE.Group(); stage.add(pinG);
  const candle = makeCandle({ base: 0.8, h: 0.42 }); pinG.add(candle.group); stage.addTicker(candle.tick);
  const YP = candle.base + candle.height / 2; // 針孔高度：對準蠟燭中間
  const BOXH = 1.7, BOXW = 1.3;
  const plate = solid(rbox(0.05, BOXH, BOXW, 0.015), 'dark', { hull: 0.008 }); plate.position.set(0, YP, 0); pinG.add(plate);
  const hole = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  hole.rotation.y = Math.PI / 2; hole.position.set(-0.03, YP, 0); pinG.add(hole);
  const boxG = new THREE.Group(); boxG.position.set(0, YP, 0); pinG.add(boxG);
  const boxGeo = new THREE.BoxGeometry(1, BOXH, BOXW).translate(0.5, 0, 0);
  const box = new THREE.Mesh(boxGeo, rimMat('body2', { fill: 0.1, rim: 0.2 })); box.renderOrder = 3; boxG.add(box);
  const boxEdges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), new THREE.LineBasicMaterial({ color: pal().ink, transparent: true, opacity: 0.6 })); boxG.add(boxEdges);
  stage.onTheme((p) => boxEdges.material.color.set(p.ink));
  const paperMat = new THREE.MeshBasicMaterial({ color: pal().screen, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
  stage.onTheme((p) => paperMat.color.set(p.screen));
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(BOXW, BOXH), paperMat); paper.rotation.y = Math.PI / 2; paper.renderOrder = 4; pinG.add(paper);
  const image = flatCandle(candle.height); image.rotation.y = Math.PI / 2; pinG.add(image);
  const supports = [0, 1].map(() => { const m = solid(rbox(0.3, YP - BOXH / 2, 0.3, 0.02), 'body2'); pinG.add(m); return m; });
  const imgLab = stage.addLabel('', () => V3(state.v + 0.1, YP - BOXH / 2 - 0.22, 0), { cls: 'chip small' });

  numTags(stage, [
    () => (state.mode === 'shadow' ? V3(SRC_X, YC + 0.45, 0) : V3(-state.u, candle.top + 0.25, 0)),
    () => (state.mode === 'shadow' ? V3(state.xo, YC + RB + 0.3, 0) : V3(0, YP + BOXH / 2 + 0.2, 0)),
    () => (state.mode === 'shadow' ? V3(SCR_X, 2.75, 0) : V3(state.v, YP + BOXH / 2 + 0.2, 0)),
  ]);

  // 拖曳：影子模式拖球，針孔模式拖蠟燭
  const floor = new THREE.Plane(V3(0, 1, 0), -YC);
  stage.addDraggable(ballG, { plane: () => floor, onDrag: (p) => set({ xo: Math.round(clamp(p.x, -1.6, 2.0) * 10) / 10 }, true) });
  const floor2 = new THREE.Plane(V3(0, 1, 0), -YP);
  stage.addDraggable(candle.group, { plane: () => floor2, onDrag: (p) => set({ u: Math.round(clamp(-p.x, 1.0, 4.0) * 10) / 10 }, true) });

  const ui = controls(controlsEl, [
    { type: 'seg', id: 'mode', label: '實驗', value: 'shadow', options: [{ value: 'shadow', label: '影子' }, { value: 'pinhole', label: '針孔成像' }] },
    { type: 'seg', id: 'src', label: '光源', value: 'point', options: [{ value: 'point', label: '小燈泡（點光源）' }, { value: 'big', label: '大燈泡' }] },
    { type: 'range', id: 'xo', label: '球的位置', min: -1.6, max: 2.0, step: 0.1, value: state.xo, fmt: (v) => `離燈 ${Math.round((v - SRC_X) * CM)} cm` },
    { type: 'range', id: 'u', label: '物距（蠟燭到針孔）', min: 1.0, max: 4.0, step: 0.1, value: state.u, fmt: (v) => `${Math.round(v * CM)} cm` },
    { type: 'range', id: 'v', label: '像距（針孔到描圖紙）', min: 0.5, max: 2.5, step: 0.05, value: state.v, fmt: (v) => `${(v * CM).toFixed(1).replace(/\.0$/, '')} cm` },
  ]);
  ui.on('mode', (v) => set({ mode: v }, true)).on('src', (v) => set({ src: v }, true)).on('xo', (v) => set({ xo: v }, true)).on('u', (v) => set({ u: v }, true)).on('v', (v) => set({ v }, true));
  let ro = null, roMode = '';

  function drawShadow() {
    const a = state.src === 'big' ? BIG : SMALL;
    const D = SCR_X - SRC_X, d = state.xo - SRC_X, k = D / d;
    const ru = a + (RB - a) * k;     // 本影半徑（從光源上緣擦過球頂的光線）
    const rp = -a + (RB + a) * k;    // 半影外緣半徑（從光源下緣擦過球頂的光線）
    shadowInfo.ru = Math.max(0, ru); shadowInfo.rp = rp;
    const x = cv.getContext('2d'); const W = cv.width, H = cv.height;
    x.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H - (YC - 0.1) * PX;
    const col = pal().shadow; const rgb = new THREE.Color(col);
    const c = (al) => `rgba(${Math.round(rgb.r * 255)},${Math.round(rgb.g * 255)},${Math.round(rgb.b * 255)},${al})`;
    if (rp - Math.max(0, ru) > 0.01) {
      const g = x.createRadialGradient(cx, cy, Math.max(0, ru) * PX, cx, cy, rp * PX);
      g.addColorStop(0, c(0.82)); g.addColorStop(1, c(0));
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rp * PX, 0, Math.PI * 2); x.fill();
    }
    if (ru > 0) { x.fillStyle = c(0.86); x.beginPath(); x.arc(cx, cy, ru * PX, 0, Math.PI * 2); x.fill(); }
    tex.needsUpdate = true;
    // 邊緣光線（側面看，畫在 z = 0 的平面上）
    const list = [];
    const S = (y) => V3(SRC_X, YC + y, 0);
    const toScreen = (y0, yObj) => V3(SCR_X - 0.04, YC + y0 + (yObj - y0) * k, 0);
    for (const sgn of [1, -1]) {
      if (state.src === 'big') {
        list.push({ pts: [S(sgn * a), toScreen(sgn * a, sgn * RB)], color: 'ray', w: 0.016, arrow: true });
        list.push({ pts: [S(-sgn * a), toScreen(-sgn * a, sgn * RB)], color: 'ray', w: 0.016, op: 0.55, arrow: true });
      } else list.push({ pts: [S(0), toScreen(0, sgn * RB)], color: 'ray', w: 0.018, arrow: true, flow: true });
    }
    rays.set(list);
    umLab.show(ru > 0.04); peLab.show(state.src === 'big' && rp - ru > 0.1);
    return { ru, rp };
  }
  function drawPinhole() {
    const { u, v } = state;
    candle.group.position.x = -u;
    boxG.scale.x = v;
    paper.position.set(v, YP, 0);
    const m = v / u; // 放大率（像高 ÷ 物高）
    image.scale.set(m, -m, 1);
    image.position.set(v + 0.008, YP + (YP - candle.base) * m, 0);
    supports[0].position.set(0.15, (YP - BOXH / 2) / 2, 0); supports[1].position.set(Math.max(0.3, v - 0.15), (YP - BOXH / 2) / 2, 0);
    const P = V3(0, YP, 0);
    const top = V3(-u, candle.top, 0), bot = V3(-u, candle.base, 0);
    const end = (s) => P.clone().add(P.clone().sub(s).multiplyScalar(v / u));
    rays.set([
      { pts: [top, P, end(top)], color: 'ray', w: 0.018, flow: true },
      { pts: [bot, P, end(bot)], color: 'ray', w: 0.018, flow: true, op: 0.8 },
    ]);
    imgLab.set(`倒立的像・高 ${(candle.height * m * CM).toFixed(1)} cm`);
  }

  function solve() {
    const sh = state.mode === 'shadow';
    shadowG.visible = sh; pinG.visible = !sh;
    ui.hide('src', !sh); ui.hide('xo', !sh); ui.hide('u', sh); ui.hide('v', sh);
    imgLab.show(!sh); if (!sh) { umLab.show(false); peLab.show(false); }
    if (roMode !== state.mode) {
      roMode = state.mode;
      ro = readouts(readoutsEl, sh
        ? [{ id: 'd', label: '燈到球' }, { id: 'D', label: '燈到屏幕' }, { id: 'um', label: '本影直徑', cls: 'em' }, { id: 'pe', label: '半影寬度', cls: 'em' }]
        : [{ id: 'u', label: '物距 u' }, { id: 'v', label: '像距 v' }, { id: 'ho', label: '物高（蠟燭＋火焰）' }, { id: 'hi', label: '像高', cls: 'em' }, { id: 'm', label: '像高 ÷ 物高', cls: 'em wide' }]);
    }
    if (sh) {
      bulb.setRadius(state.src === 'big' ? BIG : SMALL);
      ballG.position.x = state.xo;
      const { ru, rp } = drawShadow();
      ro.set('d', `${Math.round((state.xo - SRC_X) * CM)} cm`); ro.set('D', `${Math.round((SCR_X - SRC_X) * CM)} cm`);
      ro.set('um', ru > 0 ? `${(2 * ru * CM).toFixed(1)} cm` : '沒有本影');
      ro.set('pe', state.src === 'big' ? `${((rp - Math.max(0, ru)) * CM).toFixed(1)} cm` : '0（點光源沒有半影）');
    } else {
      drawPinhole();
      const m = state.v / state.u;
      ro.set('u', `${Math.round(state.u * CM)} cm`); ro.set('v', `${(state.v * CM).toFixed(1)} cm`);
      ro.set('ho', `${(candle.height * CM).toFixed(1)} cm`); ro.set('hi', `${(candle.height * m * CM).toFixed(1)} cm`);
      ro.set('m', `${(state.v * CM).toFixed(1)} ÷ ${Math.round(state.u * CM)} = ${m.toFixed(2)}`);
    }
  }
  function get() { return { ...state, ratio: state.v / state.u }; }
  function set(p, user = false) {
    Object.assign(state, p);
    if (!user || p.mode) ui.show('mode', state.mode);
    ui.show('src', state.src); ui.show('xo', state.xo); ui.show('u', state.u); ui.show('v', state.v);
    solve(); ev.emit(get());
  }
  stage.onTheme(() => { if (state.mode === 'shadow') drawShadow(); });

  const VIEWS = {
    all: [[-2.2, 4.6, 8.6], [0, 1.0, 0]],
    screen: [[-1.6, 2.6, 4.2], [SCR_X, 1.2, 0]],
    side: [[-0.2, 1.6, 7.4], [-0.2, 1.2, 0]],
    pinhole: [[4.6, 2.4, 3.6], [0.6, 1.1, 0]],
  };
  solve();
  return {
    stage, set, get, onChange: ev.on,
    view(name, dur) { const v = VIEWS[name]; if (v) stage.flyTo(v[0], v[1], dur ?? 1.1); },
    dispose() { bulb.dispose(); tex.dispose(); stage.dispose(); },
  };
}

export default {
  num: 1, slug: 'shadow', title: '光的直線傳播：影子與針孔成像', en: 'Light travels in straight lines',
  short: '移動燈泡和球，看影子怎麼變；用針孔相機看到倒立的像。',
  bigIdea: '光在同一種均勻的物質裡<strong>沿直線前進</strong>。光被不透明的物體擋住，後面就形成<strong>影子</strong>；光穿過小孔，就在後面形成<strong>倒立的像</strong>。',
  goals: ['用「光沿直線前進」解釋影子的大小', '分辨本影和半影，知道大光源才有半影', '用相似三角形算出針孔成像的像高'],
  predict: {
    q: '用針孔相機對著一根點燃的蠟燭，箱子後面的描圖紙上會看到什麼？',
    options: ['一根正立的小蠟燭', '一根倒立的蠟燭', '一個圓形的亮點（小孔的形狀）'],
    answer: 1,
    why: '<p>火焰上每一點發出的光，只有一條能穿過小孔。火焰<strong>頂端</strong>的光往下斜穿過小孔，落在描圖紙的<strong>下方</strong>；蠟燭<strong>底部</strong>的光往上斜，落在<strong>上方</strong>。所以像是<strong>倒立</strong>的（左右也相反）。</p><p>像的形狀和物體一樣，和小孔是圓的還是方的無關。只有小孔開得很大時，像才會糊成一片亮光。</p>',
  },
  figure: {
    title: '燈泡、球和屏幕；針孔相機',
    alt: '立體圖：左邊是燈泡，中間是放在支架上的紅色球，右邊是白色屏幕，屏幕上有球的影子。切換到針孔成像時，左邊是一根點燃的蠟燭，中間是前面有小孔的半透明箱子，箱子後面的描圖紙上有一根倒立的蠟燭像。',
    legend: ['光源（燈泡或蠟燭）', '擋光的球（或有針孔的板子）', '屏幕（或描圖紙）'],
    note: '可以直接拖曳紅色的球或蠟燭。圖中 1 個大方格代表 10 cm。',
    mount,
  },
  watch: [
    { text: '小燈泡（1）可以當成一個點光源。光沿直線前進，被球（2）擋住，屏幕（3）上就出現邊緣清楚的<strong>影子</strong>。橘色線是擦過球邊緣的光線。', set: { mode: 'shadow', src: 'point', xo: -0.2 }, view: 'all' },
    { text: '把球移近燈泡，擦過球邊的光線張得更開，<strong>影子變大</strong>；把球移近屏幕，影子變小，接近球本身的大小。', set: { mode: 'shadow', src: 'point', xo: -1.4 }, view: 'screen' },
    { text: '換成大燈泡：燈泡上不同點發出的光，被球擋住的範圍不一樣。中間完全照不到光的是<strong>本影</strong>，外圈只被擋住一部分光、半暗的是<strong>半影</strong>。', set: { mode: 'shadow', src: 'big', xo: -0.6 }, view: 'side' },
    { text: '球越靠近屏幕，半影越窄，影子邊緣越清楚。所以陽光下貼近地面的影子很清楚，高處物體的影子邊緣比較模糊。', set: { mode: 'shadow', src: 'big', xo: 1.8 }, view: 'screen' },
    { text: '針孔成像：蠟燭（1）每一點的光，只有一條能穿過小孔（2）。頂端的光落到描圖紙（3）的下方，底部的光落到上方，所以像是<strong>倒立</strong>的。', set: { mode: 'pinhole', u: 2.5, v: 1.5 }, view: 'pinhole' },
    { text: '箱子拉長（像距變大），像變大；蠟燭移遠（物距變大），像變小。兩個三角形相似，所以 <strong>像高 ÷ 物高 = 像距 ÷ 物距</strong>。', set: { mode: 'pinhole', u: 2.0, v: 2.0 }, view: 'side' },
  ],
  tryIt: `
    <ul class="try-list">
      <li><p data-read>用小燈泡，把球從靠近燈泡拖到靠近屏幕。影子的大小怎麼變？</p><button type="button" class="act" data-set='{"mode":"shadow","src":"point","xo":-1.5}'>球靠近燈泡</button><button type="button" class="act" data-set='{"mode":"shadow","src":"point","xo":1.9}'>球靠近屏幕</button></li>
      <li><p data-read>換成大燈泡。球放在哪裡時，本影會消失、只剩半影？</p><button type="button" class="act" data-set='{"mode":"shadow","src":"big","xo":-1.6}'>大燈泡，球靠近燈泡</button></li>
      <li><p data-read>針孔成像：物距固定 20 cm，把像距從 10 cm 拉到 20 cm，像高變成幾倍？</p><button type="button" class="act" data-set='{"mode":"pinhole","u":2,"v":1}'>像距 10 cm</button><button type="button" class="act" data-set='{"mode":"pinhole","u":2,"v":2}'>像距 20 cm</button></li>
    </ul>`,
  challenge: {
    text: '切換到針孔成像，調整物距和像距，讓<strong>像高剛好是物高的一半</strong>。',
    check: (s) => s.mode === 'pinhole' && Math.abs(s.ratio - 0.5) < 0.012,
    done: '像高 ÷ 物高 = 像距 ÷ 物距 = 0.5，所以像距要是物距的一半，例如物距 30 cm、像距 15 cm。',
  },
  body: `
    <h3>光沿直線前進</h3>
    <p data-read>在空氣、水或玻璃這類均勻的物質裡，光沿著直線前進。我們用一條帶箭頭的直線表示光前進的路徑，叫做<strong>光線</strong>。雷射光在有煙霧的房間裡、陽光從雲縫射下來的光束，都能看到光走直線。</p>
    <p data-read>自己會發光的物體叫做<strong>光源</strong>，例如太陽、燈泡、燭火、螢火蟲。月亮和課本不會發光，我們看得到它們，是因為它們把光源的光反射到我們眼睛裡。</p>

    <h3>光有多快</h3>
    <div class="formula">
      <p class="f-main" data-say="真空中的光速 c 大約是每秒 3 乘以 10 的 8 次方公尺">c ≈ 3 × 10⁸ m/s</p>
      <p class="f-note">真空中的光速是 299 792 458 m/s，大約每秒 30 萬公里，一秒可以繞地球 7 圈半。太陽光要大約 8 分 20 秒才到達地球。光在空氣中幾乎一樣快，在水和玻璃中會變慢（第 3 課）。</p>
    </div>

    <h3>影子：本影和半影</h3>
    <p data-read>不透明的物體擋住光，後面照不到光的地方就是<strong>影子</strong>。影子的大小，可以從光源畫兩條擦過物體邊緣的直線來找：</p>
    <ul class="dot-list">
      <li data-read>物體越靠近光源，擦邊的光線張得越開，影子越大。</li>
      <li data-read>點光源（很小的光源）的影子邊緣清楚，只有<strong>本影</strong>。</li>
      <li data-read>大光源的影子分兩區：完全照不到光的<strong>本影</strong>，和只照到一部分光、半暗的<strong>半影</strong>。</li>
    </ul>
    <p data-read>日食和月食也是影子。月球的本影落在地球上，那裡的人看到<strong>日全食</strong>；在半影裡的人看到<strong>日偏食</strong>。</p>
    <div class="widget" data-widget="eclipse"></div>

    <h3>針孔成像</h3>
    <p data-read>在暗箱前面開一個小孔，物體每一點的光只有一條能穿過小孔，在後面的屏幕上排成一個<strong>倒立的實像</strong>（上下、左右都相反）。兩個三角形相似，所以：</p>
    <div class="formula">
      <p class="f-main" data-say="像高除以物高，等於像距除以物距">像高 ÷ 物高 = 像距 ÷ 物距</p>
      <dl class="f-legend"><div><dt>物距</dt><dd>物體到小孔的距離</dd></div><div><dt>像距</dt><dd>小孔到屏幕的距離</dd></div><div><dt>像高</dt><dd>屏幕上像的高度</dd></div></dl>
    </div>
    <ul class="dot-list">
      <li data-read>小孔開大一點：像變亮，但變模糊（每一點的光變成一小塊光斑）。</li>
      <li data-read>小孔的形狀不影響像的形狀。樹蔭下的圓形光斑，其實是太陽透過葉縫形成的針孔像。</li>
      <li data-read>照相機就是在針孔的位置放上透鏡，讓像又亮又清楚（第 4 課）。</li>
    </ul>

    <div class="myths">
      <h4>常見迷思</h4>
      <div class="myth"><p class="wrong">影子的大小只看物體的大小。</p><p class="right">還要看物體、光源、屏幕之間的距離：物體越靠近光源，影子越大。</p></div>
      <div class="myth"><p class="wrong">針孔是三角形，像就是三角形。</p><p class="right">像的形狀和物體一樣，和小孔的形狀無關（小孔夠小的話）。</p></div>
      <div class="myth"><p class="wrong">我們看得見東西，是因為眼睛發出光。</p><p class="right">是物體發出或反射的光進入眼睛，我們才看得見。</p></div>
    </div>

    <div class="example">
      <h4>例題</h4>
      <p class="ex-q" data-read>（1）一棵樹高 6 m，離針孔相機 30 m，相機箱長 10 cm，像高多少？（2）同一台相機要讓一根 20 cm 的蠟燭成 10 cm 的像，蠟燭要放在離小孔多遠？</p>
      <details><summary>看解答</summary>
        <ol class="ex-a"><li>像高 = 物高 × 像距 ÷ 物距 = 600 cm × 10 ÷ 3000 = <strong>2 cm</strong>，倒立。</li><li>像高 ÷ 物高 = 10 ÷ 20 = 0.5 = 像距 ÷ 物距，物距 = 10 cm ÷ 0.5 = <strong>20 cm</strong>。</li></ol>
      </details>
    </div>`,
  widgets: { eclipse: (el) => { el.innerHTML = eclipseSVG(); } },
  keywords: [
    { t: '光源', en: 'light source', d: '自己會發光的物體，例如太陽、燈泡、燭火。' },
    { t: '光線', en: 'ray', d: '表示光前進路徑和方向的直線，畫成帶箭頭的線。' },
    { t: '光的直線傳播', en: 'rectilinear propagation of light', d: '光在均勻的物質中沿直線前進。' },
    { t: '光速', en: 'speed of light, c', d: '真空中約 3 × 10⁸ m/s，是宇宙中最快的速度。' },
    { t: '本影', en: 'umbra', d: '完全照不到光源的影子區域，最暗。' },
    { t: '半影', en: 'penumbra', d: '只被擋住一部分光、半暗的影子區域，只有大光源才有。' },
    { t: '針孔成像', en: 'pinhole camera', d: '光穿過小孔，在後面的屏幕上形成倒立的實像。' },
    { t: '不透明', en: 'opaque', d: '光無法穿過的物體，會形成影子。' },
  ],
  quiz: [
    { q: '針孔相機的物距 40 cm、像距 10 cm，物體高 20 cm，像高多少？', options: ['5 cm，正立', '5 cm，倒立', '80 cm，倒立', '20 cm，倒立'], answer: 1, why: '像高 = 20 × 10 ÷ 40 = 5 cm，針孔成像一定是倒立的。' },
    { q: '下列哪一個現象最能說明「光沿直線前進」？', options: ['影子的形成', '彩虹', '水中的筷子看起來折斷', '鏡子裡的像'], answer: 0, why: '光被擋住後不會繞過去，所以物體後面形成影子。彩虹和筷子折斷是折射，鏡子是反射。' },
    { q: '用大燈泡照一顆球，屏幕上的影子分成中間全黑和外圈半暗。外圈半暗的部分叫做什麼？', options: ['本影', '半影', '虛像', '實像'], answer: 1, why: '外圈只照到燈泡一部分的光，所以是半暗的半影。' },
    { q: '針孔相機的小孔從圓形換成三角形（仍然很小），像會：', options: ['變成三角形', '形狀不變，仍然是倒立的物體', '變成正立', '消失'], answer: 1, why: '像的形狀由物體決定，小孔只要夠小，形狀不影響像。' },
    { q: '球放在燈泡和牆壁中間。把球往燈泡移近，牆上的影子會：', options: ['變大', '變小', '不變', '消失'], answer: 0, why: '球越靠近光源，擦過球邊的光線張開的角度越大，影子越大。' },
  ],
  summary: [
    '光在均勻的物質中沿直線前進；真空中的光速約 3 × 10⁸ m/s。',
    '不透明物體擋住光就形成影子；物體越靠近光源，影子越大。',
    '點光源只形成本影；大光源還會形成外圈半暗的半影。日食、月食就是天體的影子。',
    '針孔成像是倒立的實像，像的形狀和小孔的形狀無關。',
    '針孔成像：像高 ÷ 物高 = 像距 ÷ 物距。',
  ],
};
