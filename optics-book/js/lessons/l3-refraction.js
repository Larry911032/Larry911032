// 第 3 課 光的折射與全反射：半圓形玻璃磚（或水）＋ 雷射筆
import { Stage, THREE, V3, Rays, makeLaser, makeHalfDisc, arcPoints, deg, rad, clamp } from '../three-kit.js';
import { controls, readouts, emitter, numTags } from './rig.js';
import { fiber } from '../widgets.js';

const YR = 0.25, R = 1.6, LD = 2.7; // 光的高度、半圓半徑、雷射筆到圓心的距離
const N = { glass: 1.5, water: 1.33 };
const NAME = { glass: '玻璃', water: '水' };

// 菲涅耳公式（不偏振光）：反射光占的比例
function fresnel(n1, n2, i, t) {
  const ci = Math.cos(i), ct = Math.cos(t);
  const rs = ((n1 * ci - n2 * ct) / (n1 * ci + n2 * ct)) ** 2;
  const rp = ((n1 * ct - n2 * ci) / (n1 * ct + n2 * ci)) ** 2;
  return (rs + rp) / 2;
}
export const critical = (n) => deg(Math.asin(1 / n));

function mount({ stageEl, controlsEl, readoutsEl }) {
  const stage = new Stage(stageEl, { camera: [0.4, 6.4, 5.6], target: [0, 0, 0.1], fov: 32 });
  const rays = new Rays(stage);
  const ev = emitter();
  const state = { dir: 'in', mat: 'glass', i: 40, rec: null };
  let out = { r: null, R: 0, tir: false };

  const blocks = { glass: makeHalfDisc({ R, h: 0.5, role: 'glass' }), water: makeHalfDisc({ R, h: 0.5, role: 'water' }) };
  Object.values(blocks).forEach((b) => stage.add(b.mesh));
  const laser = makeLaser({ y: YR }); stage.add(laser.group);
  const O = V3(0, YR, 0);

  const lab = {
    i: stage.addLabel('', () => O.clone().add(dirs.inArc.clone().multiplyScalar(0.95)), { cls: 'chip small' }),
    r: stage.addLabel('', () => O.clone().add(dirs.outArc.clone().multiplyScalar(0.95)), { cls: 'chip small' }),
    tir: stage.addLabel('全反射！', () => O.clone().add(V3(0.9, 0.3, 0.5)), { cls: 'chip warn', hidden: true }),
    air: stage.addLabel('空氣', V3(-1.9, 0.05, 1.2), { cls: 'chip small' }),
    med: stage.addLabel('', V3(-0.9, 0.55, -0.7), { cls: 'chip small' }),
  };
  const dirs = { inArc: V3(0, 0, 1), outArc: V3(0, 0, -1) };
  numTags(stage, [() => laser.group.position.clone().add(V3(0, 0.75, 0)), V3(0.9, 0.8, -1.1), V3(0.18, 0.1, 1.9)]);

  // 拖曳雷射筆：繞圓心轉動
  const floor = new THREE.Plane(V3(0, 1, 0), -YR);
  stage.addDraggable(laser.group, {
    plane: () => floor,
    onDrag: (p) => {
      const side = state.dir === 'in' ? 1 : -1;
      const a = deg(Math.atan2(Math.abs(p.x), side * p.z));
      set({ i: Math.round(clamp(p.x < 0 ? 0 : a, 0, 85) * 2) / 2 }, true);
    },
  });

  const ui = controls(controlsEl, [
    { type: 'seg', id: 'dir', label: '光的方向', value: 'in', options: [{ value: 'in', label: '從空氣射入' }, { value: 'out', label: '從玻璃（水）射出' }] },
    { type: 'seg', id: 'mat', label: '材料', value: 'glass', options: [{ value: 'glass', label: '玻璃 n = 1.5' }, { value: 'water', label: '水 n = 1.33' }] },
    { type: 'range', id: 'i', label: '入射角', min: 0, max: 85, step: 0.5, value: state.i, fmt: (v) => `${(+v).toFixed(1)}°` },
    { type: 'buttons', id: 'rec', label: '', items: [{ id: 'rec', label: '我找到臨界角了，記錄這個角度', cls: 'ghost' }] },
  ]);
  ui.on('dir', (v) => set({ dir: v }, true)).on('mat', (v) => set({ mat: v }, true)).on('i', (v) => set({ i: v }, true)).on('rec', () => set({ rec: state.i }, true));
  const ro = readouts(readoutsEl, [
    { id: 'i', label: '入射角 i', cls: 'em' }, { id: 'r', label: '折射角', cls: 'em' },
    { id: 'R', label: '反射光的比例' }, { id: 'v', label: '光在介質中的速度' },
    { id: 'rec', label: '你記錄的臨界角', cls: 'wide' },
  ]);

  function solve() {
    const n = N[state.mat], i = rad(state.i);
    blocks.glass.mesh.visible = state.mat === 'glass'; blocks.water.mesh.visible = state.mat === 'water';
    lab.med.set(NAME[state.mat]);
    const list = [];
    // 法線
    list.push({ pts: [V3(0, YR, 2.0), V3(0, YR, -2.0)], dash: true, color: 'guide', w: 0.011 });
    if (state.dir === 'in') {
      const d = V3(-Math.sin(i), 0, -Math.cos(i));
      const start = O.clone().addScaledVector(d, -LD);
      const t = Math.asin(Math.sin(i) / n);
      const Rf = fresnel(1, n, i, t);
      const dt = V3(-Math.sin(t), 0, -Math.cos(t));
      const exitP = O.clone().addScaledVector(dt, R);
      list.push({ pts: [start, O], color: 'laser', w: 0.02, flow: true });
      list.push({ pts: [O, exitP, exitP.clone().addScaledVector(dt, 1.1)], color: 'laser', w: 0.02, op: clamp(1 - Rf, 0.3, 1), flow: true });
      list.push({ pts: [O, O.clone().add(V3(-Math.sin(i), 0, Math.cos(i)).multiplyScalar(2.2))], color: 'laser', w: 0.016, op: clamp(0.12 + Math.sqrt(Rf) * 1.2, 0.12, 1), arrow: true });
      dirs.inArc = d.clone().negate(); dirs.outArc = dt.clone();
      list.push({ pts: arcPoints(O, V3(0, 0, 1), d.clone().negate(), 0.6), color: 'guide', w: 0.008, arrow: false, glow: false });
      list.push({ pts: arcPoints(O, V3(0, 0, -1), dt, 0.7), color: 'guide', w: 0.008, arrow: false, glow: false });
      out = { r: deg(t), R: Rf, tir: false };
      placeLaser(start, d);
    } else {
      const d = V3(-Math.sin(i), 0, Math.cos(i));
      const start = O.clone().addScaledVector(d, -LD);
      const enter = O.clone().addScaledVector(d, -R);
      const s = n * Math.sin(i);
      const refl = V3(-Math.sin(i), 0, -Math.cos(i));
      const reflExit = O.clone().addScaledVector(refl, R);
      list.push({ pts: [start, enter, O], color: 'laser', w: 0.02, flow: true });
      dirs.inArc = d.clone().negate();
      list.push({ pts: arcPoints(O, V3(0, 0, -1), d.clone().negate(), 0.6), color: 'guide', w: 0.008, arrow: false, glow: false });
      if (s <= 1) {
        const t = Math.asin(s); const Rf = fresnel(n, 1, i, t);
        const dt = V3(-Math.sin(t), 0, Math.cos(t));
        list.push({ pts: [O, O.clone().addScaledVector(dt, 2.4)], color: 'laser', w: 0.02, op: clamp(1 - Rf, 0.25, 1), flow: true });
        list.push({ pts: [O, reflExit, reflExit.clone().addScaledVector(refl, 1.0)], color: 'laser', w: 0.016, op: clamp(0.12 + Math.sqrt(Rf) * 1.1, 0.12, 1), arrow: true });
        list.push({ pts: arcPoints(O, V3(0, 0, 1), dt, 0.7), color: 'guide', w: 0.008, arrow: false, glow: false });
        dirs.outArc = dt.clone();
        out = { r: deg(t), R: Rf, tir: false };
      } else {
        list.push({ pts: [O, reflExit, reflExit.clone().addScaledVector(refl, 1.0)], color: 'laser', w: 0.02, flow: true });
        list.push({ pts: arcPoints(O, V3(0, 0, -1), refl, 0.7), color: 'guide', w: 0.008, arrow: false, glow: false });
        dirs.outArc = refl.clone();
        out = { r: null, R: 1, tir: true };
      }
      placeLaser(start, d);
    }
    rays.set(list);
    lab.i.set(`入射角 <b>${state.i.toFixed(1)}°</b>`);
    lab.r.set(out.tir ? `反射角 <b>${state.i.toFixed(1)}°</b>` : `折射角 <b>${out.r.toFixed(1)}°</b>`);
    lab.tir.show(out.tir);
    ro.set('i', `${state.i.toFixed(1)}°`);
    ro.set('r', out.tir ? '沒有折射光（全反射）' : `${out.r.toFixed(1)}°`, out.tir ? 'bad' : '');
    ro.set('R', `${(out.R * 100).toFixed(out.R < 0.1 ? 1 : 0)}%`);
    ro.set('v', `${(3 / n).toFixed(2)} × 10⁸ m/s`);
    ro.set('rec', state.rec == null ? '還沒記錄（在「從玻璃（水）射出」時按下方按鈕）' : `${state.rec.toFixed(1)}°（${NAME[state.mat]}）`);
    ui.hide('rec', state.dir !== 'out');
  }
  function placeLaser(tipPos, d) {
    const a = Math.atan2(-d.z, d.x);
    laser.group.rotation.y = a;
    laser.group.position.set(tipPos.x - 0.25 * d.x, 0, tipPos.z - 0.25 * d.z);
  }
  function get() { return { ...state, r: out.r, tir: out.tir, crit: critical(N[state.mat]) }; }
  function set(p, user = false) {
    const recOnly = 'rec' in p;
    if (!recOnly && ('dir' in p || 'mat' in p)) state.rec = null;
    Object.assign(state, p);
    ui.show('dir', state.dir); ui.show('mat', state.mat); ui.show('i', state.i);
    solve(); ev.emit(get());
  }

  const VIEWS = {
    top: [[0.4, 6.4, 5.6], [0, 0, 0.1]],
    close: [[0.6, 3.2, 3.4], [0, 0.2, 0]],
    low: [[-3.6, 2.2, 3.6], [0, 0.2, 0]],
  };
  solve();
  return {
    stage, set, get, onChange: ev.on,
    view(name, dur) { const v = VIEWS[name]; if (v) stage.flyTo(v[0], v[1], dur ?? 1.1); },
    dispose() { stage.dispose(); },
  };
}

export default {
  num: 3, slug: 'refraction', title: '光的折射與全反射', en: 'Refraction & total internal reflection',
  short: '雷射射進玻璃和水，量折射角；找出臨界角，看全反射和光纖。',
  bigIdea: '光從一種物質斜射進另一種物質時，速度改變，前進方向就會<strong>偏折</strong>（折射）。光從玻璃或水射向空氣時，入射角大於<strong>臨界角</strong>，光就<strong>全部反射</strong>回來。',
  goals: ['知道光進入較密的介質會偏向法線，射出時偏離法線', '說出折射率的意思：n = 真空光速 ÷ 介質光速', '找出臨界角，說明全反射的條件和光纖的原理'],
  predict: {
    q: '光從玻璃裡斜射向空氣。把入射角慢慢加大，會發生什麼事？',
    options: ['折射光一直都在，只是越來越斜', '到某個角度以後，光全部反射回玻璃裡，空氣中沒有光', '光會沿著玻璃表面一直往前走'],
    answer: 1,
    why: '<p>光從玻璃射進空氣時，折射角比入射角大。入射角加大到某個角度（玻璃約 42°），折射角就到了 90°，折射光貼著表面走，這個入射角叫<strong>臨界角</strong>。</p><p>入射角再大一點，就沒有折射光了，光<strong>全部反射</strong>回玻璃裡，這叫<strong>全反射</strong>。光纖、鑽石的閃亮都是靠它。</p>',
  },
  figure: {
    title: '雷射筆和半圓形玻璃磚',
    alt: '立體圖（從上方看）：桌上有一塊半圓形的透明玻璃磚，平的一面朝向前方。雷射筆對準平面的圓心，紅色雷射光在圓心偏折，虛線是法線，圖上標出入射角和折射角。',
    legend: ['雷射筆（對準圓心）', '半圓形玻璃磚（或裝水的半圓形盒子）', '法線（虛線）'],
    note: '拖曳雷射筆就能改變入射角。光一律對準圓心，所以穿過彎曲那一面時是沿著半徑走，不會偏折。反射光的亮度依菲涅耳公式估算，為了看得清楚有加強。',
    mount,
  },
  watch: [
    { text: '雷射筆（1）的光從空氣斜射進玻璃（2）。在交界面上，光的前進方向<strong>偏折</strong>了，這叫<strong>折射</strong>。同時也有一小部分光被反射回去。', set: { dir: 'in', mat: 'glass', i: 40 }, view: 'top' },
    { text: '光從空氣進入玻璃時，折射光<strong>偏向法線</strong>（3）：折射角（25.4°）比入射角（40°）小。因為光在玻璃中比較慢。', set: { dir: 'in', mat: 'glass', i: 40 }, view: 'close' },
    { text: '光垂直射入（入射角 0°）時，速度一樣會變慢，但<strong>方向不偏折</strong>。', set: { dir: 'in', mat: 'glass', i: 0 }, view: 'top' },
    { text: '換成水：同樣 60° 的入射角，水的折射角比玻璃大，偏折得比較少。水的<strong>折射率</strong>（1.33）比玻璃（1.5）小，光在水中沒有那麼慢。', set: { dir: 'in', mat: 'water', i: 60 }, view: 'top' },
    { text: '反過來，光從玻璃射向空氣：折射光<strong>偏離法線</strong>，折射角比入射角大。入射角加大到約 40° 時，折射光幾乎貼著表面走，反射光也越來越亮。', set: { dir: 'out', mat: 'glass', i: 40 }, view: 'close' },
    { text: '入射角超過<strong>臨界角</strong>（玻璃約 42°），空氣中就沒有折射光了，光<strong>全部反射</strong>回玻璃裡。這就是<strong>全反射</strong>。', set: { dir: 'out', mat: 'glass', i: 55 }, view: 'top' },
  ],
  tryIt: `
    <ul class="try-list">
      <li><p data-read>光從空氣射入玻璃，入射角從 0° 加大到 80°。折射角有沒有可能比入射角大？</p><button type="button" class="act" data-set='{"dir":"in","mat":"glass","i":20}'>入射角 20°</button><button type="button" class="act" data-set='{"dir":"in","mat":"glass","i":80}'>入射角 80°</button></li>
      <li><p data-read>同樣 50° 的入射角，比較玻璃和水，哪一個讓光偏折得比較多？</p><button type="button" class="act" data-set='{"dir":"in","mat":"glass","i":50}'>玻璃</button><button type="button" class="act" data-set='{"dir":"in","mat":"water","i":50}'>水</button></li>
      <li><p data-read>從水射向空氣，慢慢加大入射角。水的臨界角比玻璃大還是小？</p><button type="button" class="act" data-set='{"dir":"out","mat":"water","i":45}'>水，入射角 45°</button></li>
    </ul>`,
  challenge: {
    text: '選「從玻璃（水）射出」和<strong>玻璃</strong>，慢慢加大入射角，找出折射光剛好消失的<strong>臨界角</strong>，按下「記錄」按鈕。誤差要在 ±1° 以內。',
    check: (s) => s.dir === 'out' && s.mat === 'glass' && s.rec != null && Math.abs(s.rec - s.crit) <= 1,
    done: '玻璃的臨界角約 41.8°：sin c = 1 ÷ 1.5，所以 c ≈ 41.8°。入射角比它大，就全反射。',
  },
  body: `
    <h3>為什麼會折射</h3>
    <p data-read>光在不同物質中的速度不一樣：真空中最快，空氣中幾乎一樣快，水中約慢 25%，玻璃中約慢 33%。光斜著進入另一種物質時，一邊先進去、先變慢，整道光就轉了個方向，像推著購物車斜斜從柏油路推進草地，先碰到草地的輪子先變慢，車子就轉向。</p>
    <ul class="dot-list">
      <li data-read>光從<strong>快</strong>的物質進入<strong>慢</strong>的物質（空氣 → 水、玻璃）：<strong>偏向法線</strong>，折射角 &lt; 入射角。</li>
      <li data-read>光從<strong>慢</strong>的物質進入<strong>快</strong>的物質（玻璃 → 空氣）：<strong>偏離法線</strong>，折射角 &gt; 入射角。</li>
      <li data-read>垂直射入時不偏折。光路是可逆的：光沿原來的折射光反方向射回去，會沿原來的入射光路徑出來。</li>
    </ul>

    <h3>折射率</h3>
    <div class="formula">
      <p class="f-main" data-say="n 等於 c 除以 v">n = c ÷ v</p>
      <dl class="f-legend"><div><dt>n</dt><dd>折射率（沒有單位）</dd></div><div><dt>c</dt><dd>真空中的光速，約 3 × 10⁸ m/s</dd></div><div><dt>v</dt><dd>光在這種物質中的速度</dd></div></dl>
      <p class="f-note">折射率越大，光在裡面越慢，偏折得越多。</p>
    </div>
    <table class="tbl"><thead><tr><th>物質</th><th>折射率 n</th><th>光速（× 10⁸ m/s）</th></tr></thead><tbody>
      <tr><td>空氣</td><td>1.0003（通常當作 1）</td><td>3.00</td></tr>
      <tr><td>水</td><td>1.33</td><td>2.25</td></tr>
      <tr><td>玻璃（一般）</td><td>約 1.5</td><td>2.0</td></tr>
      <tr><td>鑽石</td><td>2.42</td><td>1.24</td></tr>
    </tbody></table>

    <h3>進階（IGCSE）：斯乃耳定律</h3>
    <div class="formula">
      <p class="f-main" data-say="n 一 sin 西塔一，等於 n 二 sin 西塔二">n₁ sin θ₁ = n₂ sin θ₂</p>
      <p class="f-note">θ₁、θ₂ 是兩邊光線和法線的夾角。從空氣（n₁ = 1）射入時，常寫成 n = sin i ÷ sin r。國中生可以跳過這一段。</p>
    </div>

    <h3>臨界角與全反射</h3>
    <p data-read>光從折射率大的物質射向折射率小的物質（例如玻璃 → 空氣）時，折射角比入射角大。入射角加大到某個值，折射角等於 90°，這個入射角叫<strong>臨界角 c</strong>。入射角大於臨界角，光就<strong>全部反射</strong>，沒有折射光，叫做<strong>全反射</strong>。</p>
    <div class="formula">
      <p class="f-main" data-say="sin c 等於 1 除以 n">sin c = 1 ÷ n（進階）</p>
      <p class="f-note">水 n = 1.33，c ≈ 48.8°；玻璃 n = 1.5，c ≈ 41.8°；鑽石 n = 2.42，c ≈ 24.4°。鑽石的臨界角很小，光在裡面反射很多次才出來，所以特別閃亮。</p>
    </div>
    <p data-read>全反射的兩個條件：光從<strong>折射率大</strong>的物質射向<strong>折射率小</strong>的物質，而且<strong>入射角大於臨界角</strong>。</p>
    <div class="widget" data-widget="fiber"></div>
    <p data-read><strong>光纖</strong>是一根比頭髮還細的玻璃絲。光在裡面每次碰到側面，入射角都大於臨界角，就一路全反射前進，幾乎不漏光。家裡的光纖網路、醫生的內視鏡都用到它。</p>

    <h3>生活中的折射</h3>
    <ul class="dot-list">
      <li data-read>插在水裡的筷子看起來在水面「折斷」，游泳池看起來比實際淺：水底的光射出水面時偏離法線，我們順著光的方向往回看，就覺得東西比較高。</li>
      <li data-read>夏天柏油路面上的「水窪」（海市蜃樓）：靠近地面的熱空氣讓光慢慢彎曲。</li>
    </ul>

    <div class="myths">
      <h4>常見迷思</h4>
      <div class="myth"><p class="wrong">光進入玻璃時一定會偏折。</p><p class="right">垂直射入時不偏折，只是速度變慢。</p></div>
      <div class="myth"><p class="wrong">光從空氣射進水裡，入射角夠大也會全反射。</p><p class="right">全反射只會發生在光從折射率大的物質射向折射率小的物質時。</p></div>
      <div class="myth"><p class="wrong">折射時光全部穿過去。</p><p class="right">交界面上總有一部分光被反射；入射角越大，反射的比例越多。</p></div>
    </div>

    <div class="example">
      <h4>例題</h4>
      <p class="ex-q" data-read>（1）光在某種塑膠中的速度是 2.0 × 10⁸ m/s，這種塑膠的折射率是多少？（2）進階：光從空氣以 30° 的入射角射進水（n = 1.33），折射角是多少？（3）進階：這種塑膠的臨界角大約是多少？</p>
      <details><summary>看解答</summary>
        <ol class="ex-a"><li>n = c ÷ v = 3 × 10⁸ ÷ 2.0 × 10⁸ = <strong>1.5</strong>。</li><li>sin r = sin 30° ÷ 1.33 = 0.5 ÷ 1.33 ≈ 0.376，r ≈ <strong>22°</strong>。</li><li>sin c = 1 ÷ 1.5 ≈ 0.667，c ≈ <strong>41.8°</strong>。</li></ol>
      </details>
    </div>`,
  widgets: { fiber: (el) => fiber(el) },
  keywords: [
    { t: '折射', en: 'refraction', d: '光從一種物質斜射進另一種物質時，前進方向改變的現象。' },
    { t: '折射角', en: 'angle of refraction', d: '折射光和法線的夾角。' },
    { t: '折射率', en: 'refractive index, n', d: '真空光速 ÷ 物質中的光速，越大代表光在裡面越慢、偏折越多。' },
    { t: '介質', en: 'medium', d: '光通過的物質，例如空氣、水、玻璃。' },
    { t: '斯乃耳定律', en: "Snell's law", d: 'n₁ sin θ₁ = n₂ sin θ₂（進階）。' },
    { t: '臨界角', en: 'critical angle, c', d: '折射角剛好是 90° 時的入射角，sin c = 1 ÷ n（進階）。' },
    { t: '全反射', en: 'total internal reflection', d: '光從折射率大射向折射率小的物質、入射角大於臨界角時，光全部反射回來。' },
    { t: '光纖', en: 'optical fibre', d: '利用全反射在細玻璃絲中傳送光的線路。' },
  ],
  quiz: [
    { q: '光從空氣斜射進水中，折射光會：', options: ['偏向法線', '偏離法線', '方向不變', '全部反射'], answer: 0, why: '光進入速度較慢（折射率較大）的水中，偏向法線，折射角小於入射角。' },
    { q: '某種玻璃的折射率是 1.6，光在裡面的速度大約是多少？', options: ['4.8 × 10⁸ m/s', '1.9 × 10⁸ m/s', '3.0 × 10⁸ m/s', '1.6 × 10⁸ m/s'], answer: 1, why: 'v = c ÷ n = 3 × 10⁸ ÷ 1.6 ≈ 1.9 × 10⁸ m/s。' },
    { q: '下列哪一種情況「不可能」發生全反射？', options: ['光從水射向空氣', '光從玻璃射向空氣', '光從空氣射向玻璃', '光從鑽石射向空氣'], answer: 2, why: '全反射只發生在光從折射率大射向折射率小的物質時；空氣 → 玻璃是由小到大。' },
    { q: '光纖能把光傳到很遠，主要是利用：', options: ['漫反射', '全反射', '光的直線傳播', '色散'], answer: 1, why: '光在光纖裡每次碰到側面都發生全反射，幾乎不漏光。' },
    { q: '泳池的水看起來比實際淺，原因是：', options: ['光的反射', '光從水射出時折射', '水會吸收光', '光沿直線前進'], answer: 1, why: '池底的光射出水面時偏離法線，眼睛順著折射光往回看，覺得池底比較高。' },
  ],
  summary: [
    '光從一種物質斜射進另一種物質，速度改變，方向偏折，這是折射；垂直射入不偏折。',
    '進入光速較慢的物質偏向法線，射出到光速較快的物質偏離法線。',
    '折射率 n = 真空光速 ÷ 物質中的光速；水 1.33、玻璃約 1.5。',
    '光從折射率大射向折射率小的物質、入射角大於臨界角時，發生全反射。',
    '光纖、內視鏡利用全反射傳光；進階：n₁ sin θ₁ = n₂ sin θ₂，sin c = 1 ÷ n。',
  ],
};
