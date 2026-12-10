// 第 4 課 透鏡成像：光具座上的蠟燭、透鏡、光屏，畫出三條主要光線
import { Stage, THREE, V3, Rays, solid, rbox, makeLens, makeCandle, makeScreen, flatCandle, clamp } from '../three-kit.js';
import { controls, readouts, emitter, numTags } from './rig.js';

const CM = 10, Y = 1.0, XEND = 6.4, XMIN = -4.8;

// 薄透鏡成像：u > 0（物距），f（凸透鏡為正、凹透鏡為負）→ v（正：實像在右邊；負：虛像在左邊），m = −v/u
export function thinLens(u, f) {
  if (Math.abs(u - f) < 1e-6) return { v: Infinity, m: Infinity };
  const v = (u * f) / (u - f);
  return { v, m: -v / u };
}
export function describe(u, f) {
  const { v, m } = thinLens(u, f);
  if (!isFinite(v)) return { text: '不成像（折射光互相平行）', real: false, none: true };
  const a = Math.abs(m);
  const size = Math.abs(a - 1) < 0.015 ? '等大' : a > 1 ? '放大' : '縮小';
  return { text: `${m < 0 ? '倒立' : '正立'}、${size}的${v > 0 ? '實像' : '虛像'}`, real: v > 0, inverted: m < 0, size, none: false };
}

function mount({ stageEl, controlsEl, readoutsEl }) {
  const stage = new Stage(stageEl, { camera: [0.8, 2.9, 12.0], target: [0.8, 1.0, 0], fov: 32, maxDistance: 20, refAspect: 1.6 });
  const rays = new Rays(stage);
  const ev = emitter();
  const state = { kind: 'convex', f: 1.0, u: 3.0 };
  let img = { v: 0, m: 0 };

  // 光具座
  const rail = solid(rbox(XEND - XMIN + 0.4, 0.08, 0.34, 0.03), 'body2'); rail.position.set((XEND + XMIN) / 2, 0.04, 0); stage.add(rail);
  const lens = makeLens({ r: 1.1, y: Y, kind: 'convex', thick: 0.3 }); stage.add(lens.group);
  const candle = makeCandle({ base: Y, h: 0.3 }); stage.add(candle.group); stage.addTicker(candle.tick);
  const H = candle.height;
  const screen = makeScreen({ w: 1.3, h: 2.2, y0: 0.1 }); stage.add(screen.group);
  const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, XEND - XMIN, 6).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7a8796 }));
  axis.position.set((XEND + XMIN) / 2, Y, 0); stage.add(axis);
  // 焦點和 2 倍焦距的記號
  const marks = [-2, -1, 1, 2].map((k) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0x2343a3 }));
    stage.add(m);
    const lab = stage.addLabel(k === -1 ? 'F' : k === 1 ? 'F′' : k === -2 ? '2F' : '2F′', () => m.position.clone().add(V3(0, -0.24, 0)), { cls: 'chip small' });
    return { k, m, lab };
  });
  let image = null, imageGhost = null;
  const imgLab = stage.addLabel('', () => V3(clamp(img.v, XMIN + 0.4, XEND - 0.4), Y + clamp(img.m * H, -2, 2) + (img.m < 0 ? -0.25 : 0.28), 0.05), { cls: 'chip small' });
  const farLab = stage.addLabel('', V3(XEND - 1.0, Y + 1.35, 0), { cls: 'chip small', hidden: true });

  numTags(stage, [() => V3(-state.u, candle.top + 0.3, 0), V3(0, Y + 1.4, 0), () => V3(img.v, Y + 1.45, 0.1)]);

  const floor = new THREE.Plane(V3(0, 1, 0), -Y);
  stage.addDraggable(candle.group, { plane: () => floor, onDrag: (p) => set({ u: Math.round(clamp(-p.x, 0.3, 4.5) * 20) / 20 }, true) });

  const ui = controls(controlsEl, [
    { type: 'seg', id: 'kind', label: '透鏡', value: 'convex', options: [{ value: 'convex', label: '凸透鏡' }, { value: 'concave', label: '凹透鏡' }] },
    { type: 'range', id: 'f', label: '焦距 f', min: 0.8, max: 1.5, step: 0.1, value: state.f, fmt: (v) => `${Math.round(v * CM)} cm` },
    { type: 'range', id: 'u', label: '物距 u（蠟燭到透鏡）', min: 0.3, max: 4.5, step: 0.05, value: state.u, fmt: (v) => `${(v * CM).toFixed(1).replace(/\.0$/, '')} cm` },
  ]);
  ui.on('kind', (v) => set({ kind: v }, true)).on('f', (v) => set({ f: v }, true)).on('u', (v) => set({ u: v }, true));
  const ro = readouts(readoutsEl, [
    { id: 'u', label: '物距 u' }, { id: 'v', label: '像距 v' }, { id: 'm', label: '放大率（像高 ÷ 物高）', cls: 'em' },
    { id: 'k', label: '像的性質', cls: 'em' }, { id: 'use', label: '生活中的例子', cls: 'wide' },
  ]);

  function setImage(v, m) {
    if (image) { stage.scene.remove(image); image.traverse((o) => o.geometry?.dispose()); image = null; }
    if (!isFinite(v) || Math.abs(v) > 30) return;
    const ghost = v < 0;
    image = flatCandle(H, { ghost }); stage.add(image);
    image.position.set(v, Y, 0.0);
    image.scale.set(Math.abs(m), m, 1);
    image.visible = v > XMIN && v < XEND && Math.abs(m) < 4;
    imageGhost = ghost;
  }

  function solve() {
    const F = state.f, fs = state.kind === 'convex' ? F : -F, u = state.u;
    lens.setShape(state.kind, 0.3);
    candle.group.position.x = -u;
    marks.forEach(({ k, m }) => m.position.set(k * F, Y, 0));
    img = thinLens(u, fs);
    const { v, m } = img;
    setImage(v, m);

    // 三條主要光線（從火焰尖端 T 出發）
    const T = V3(-u, Y + H, 0), O = V3(0, Y, 0);
    const hits = [V3(0, Y + H, 0), O.clone()];
    const y3 = fs > 0 ? Y - (H * F) / (u - F) : Y + (H * F) / (u + F);
    const ray3ok = Math.abs(y3 - Y) < 1.6 && Math.abs(u - F) > 0.04;
    if (ray3ok) hits.push(V3(0, y3, 0));
    const I = isFinite(v) ? V3(v, Y + m * H, 0) : null;
    const list = [];
    const tags = ['平行主軸 → 折射後經過焦點', '經過光心 → 直線前進', '經過焦點 → 折射後平行主軸'];
    hits.forEach((P, k) => {
      let dir;
      if (!I) dir = k === 1 ? O.clone().sub(T).normalize() : (k === 0 ? V3(F, Y, 0).sub(P).normalize() : V3(1, 0, 0));
      else if (v > 0) dir = I.clone().sub(P).normalize();
      else dir = P.clone().sub(I).normalize();
      if (k === 1) dir = O.clone().sub(T).normalize();
      if (k === 2 && ray3ok) dir = V3(1, 0, 0);
      if (k === 0 && fs > 0) dir = V3(F, Y, 0).sub(P).normalize();
      if (k === 0 && fs < 0) dir = P.clone().sub(V3(-F, Y, 0)).normalize();
      const len = (XEND - P.x) / Math.max(0.2, dir.x);
      let end = P.clone().addScaledVector(dir, len);
      if (end.y < 0.02) end = P.clone().addScaledVector(dir, (0.02 - P.y) / dir.y);
      if (end.y > 3.2) end = P.clone().addScaledVector(dir, (3.2 - P.y) / dir.y);
      list.push({ pts: [T, P, end], color: 'ray', w: 0.018, flow: true, arrow: true, tag: tags[k] });
      if (I && v < 0) list.push({ pts: [P, I], dash: true, color: 'ray', w: 0.014 });
      // 經過焦點的光線：物體在焦點內時，「好像從焦點出發」
      if (k === 2 && fs > 0 && u < F) list.push({ pts: [V3(-F, Y, 0), T], dash: true, color: 'guide', w: 0.011 });
      if (k === 0 && fs < 0) list.push({ pts: [V3(-F, Y, 0), P], dash: true, color: 'guide', w: 0.011 });
      if (k === 2 && fs < 0) list.push({ pts: [P, V3(F, Y, 0)], dash: true, color: 'guide', w: 0.011 });
    });
    rays.set(list);

    // 光屏：實像時移到像的位置
    const real = isFinite(v) && v > 0 && v < XEND;
    screen.group.visible = real;
    if (real) screen.group.position.x = v + 0.05;
    const d = describe(u, fs);
    imgLab.set(d.none ? '' : `${d.text}${real ? '（光屏上看得到）' : v > 0 ? '' : '（光屏接不到）'}`);
    imgLab.show(!d.none && image?.visible);
    farLab.show(d.none || (isFinite(v) && (v >= XEND || v <= XMIN || Math.abs(m) >= 4)));
    farLab.set(d.none ? '物體在焦點上：不成像' : v > 0 ? `像在很遠的地方（v = ${Math.round(v * CM)} cm）` : '虛像在很遠的地方');

    ro.set('u', `${(u * CM).toFixed(1)} cm`);
    ro.set('v', !isFinite(v) ? '無限遠' : `${(Math.abs(v) * CM).toFixed(1)} cm（${v > 0 ? '透鏡右邊，實像' : '和物體同一邊，虛像'}）`);
    ro.set('m', !isFinite(m) ? '—' : `${Math.abs(m).toFixed(2)} 倍`);
    ro.set('k', d.text);
    let use = '';
    if (fs > 0) {
      if (d.none) use = '燈塔、手電筒：光源放在焦點，射出平行光';
      else if (u > 2 * F + 0.01) use = '照相機、眼睛：遠處的物體縮小成倒立實像';
      else if (Math.abs(u - 2 * F) <= 0.01) use = '影印機等大複印：物距 = 2f，倒立等大';
      else if (u > F) use = '投影機、幻燈機：把小圖片放大投到銀幕上';
      else use = '放大鏡：物體放在焦點內，看到正立放大的虛像';
    } else use = '近視眼鏡、門上的窺視孔：凹透鏡永遠形成正立縮小的虛像';
    ro.set('use', use);
  }
  function get() { const { v, m } = thinLens(state.u, state.kind === 'convex' ? state.f : -state.f); return { ...state, v, m }; }
  function set(p, user = false) {
    Object.assign(state, p);
    ['kind', 'f', 'u'].forEach((k) => ui.show(k, state[k]));
    solve(); ev.emit(get());
  }

  const VIEWS = {
    all: [[0.8, 2.9, 12.0], [0.8, 1.0, 0]],
    obj: [[-1.6, 2.6, 6.6], [-1.4, 1.1, 0]],
    img: [[2.6, 2.6, 6.8], [2.0, 1.0, 0]],
    lens: [[0.4, 2.0, 5.8], [0, 1.0, 0]],
  };
  solve();
  return {
    stage, set, get, onChange: ev.on,
    view(name, dur) { const v = VIEWS[name]; if (v) stage.flyTo(v[0], v[1], dur ?? 1.1); },
    dispose() { if (image) image.traverse((o) => o.geometry?.dispose()); stage.dispose(); },
  };
}

export default {
  num: 4, slug: 'lens', title: '透鏡成像', en: 'Lenses & images',
  short: '推動蠟燭，看凸透鏡的像怎麼從縮小、等大、放大變成虛像。',
  bigIdea: '凸透鏡把平行光<strong>會聚</strong>到焦點，凹透鏡把平行光<strong>發散</strong>。物體離凸透鏡的遠近不同，像的位置、大小、正倒和虛實都會改變，只要畫三條主要光線就能找到像。',
  goals: ['認識焦點、焦距、光心和主軸', '用三條主要光線畫出凸透鏡和凹透鏡的像', '說出物距和像的關係，以及照相機、投影機、放大鏡的原理'],
  predict: {
    q: '凸透鏡前的蠟燭在光屏上成了一個清楚的倒立像。用一張紙把透鏡的<strong>上半部遮住</strong>，光屏上的像會怎樣？',
    options: ['像的上半部不見了', '像的下半部不見了', '像仍然完整，只是變暗'],
    answer: 2,
    why: '<p>蠟燭上每一點發出的光，會穿過整片透鏡的每一個地方，然後會聚到像上的同一點。遮住上半部，每一點仍有光從下半部穿過，所以<strong>像仍然完整</strong>，只是光變少、<strong>變暗</strong>。</p><p>這也是為什麼畫圖時，只要畫兩三條光線就能找到像：所有光線都會聚到同一點。</p>',
  },
  figure: {
    title: '光具座：蠟燭、透鏡和光屏',
    alt: '立體圖：一條長長的光具座上，左邊是點燃的蠟燭，中間是透鏡，主軸上標出 F、2F 等焦點位置。從火焰尖端畫出三條橘色光線穿過透鏡，交會處畫出蠟燭的像；實像時右邊有白色光屏。',
    legend: ['蠟燭（物體）', '透鏡（凸透鏡或凹透鏡）', '像（實像在光屏上，虛像畫成半透明）'],
    note: '直接拖曳蠟燭沿光具座移動。光線畫在穿過主軸的平面上；虛線是光線往回延長的方向。薄透鏡近似：光線在透鏡中央的平面上一次偏折。',
    mount,
  },
  watch: [
    { text: '凸透鏡（2）的中心叫做<strong>光心</strong>，穿過光心的橫線是<strong>主軸</strong>。平行主軸的光會聚到<strong>焦點 F′</strong>，光心到焦點的距離是<strong>焦距 f</strong>（這裡是 10 cm）。', set: { kind: 'convex', f: 1.0, u: 3.0 }, view: 'all' },
    { text: '從火焰尖端畫三條容易預測的光線：① 平行主軸 → 折射後經過焦點；② 經過光心 → 直線前進；③ 經過焦點 → 折射後平行主軸。三條光線交在一點，就是像的尖端。', set: { kind: 'convex', f: 1.0, u: 3.0 }, view: 'lens' },
    { text: '蠟燭在 2F 外（物距 30 cm）：像在 F′ 和 2F′ 之間，是<strong>倒立縮小的實像</strong>，光屏接得到。照相機和眼睛就是這樣。', set: { kind: 'convex', f: 1.0, u: 3.0 }, view: 'img' },
    { text: '蠟燭在 F 和 2F 之間（物距 15 cm）：像跑到 2F′ 外，變成<strong>倒立放大的實像</strong>。投影機就是這樣把小圖片放大到銀幕上。', set: { kind: 'convex', f: 1.0, u: 1.5 }, view: 'all' },
    { text: '蠟燭在焦點內（物距 6 cm）：折射光散開，不會交在一起。把光線往回延長（虛線），交在蠟燭後面，看到<strong>正立放大的虛像</strong>。這就是放大鏡。', set: { kind: 'convex', f: 1.0, u: 0.6 }, view: 'obj' },
    { text: '換成凹透鏡：平行光折射後散開，好像從左邊的焦點射出來。不管蠟燭放在哪裡，凹透鏡都形成<strong>正立縮小的虛像</strong>。', set: { kind: 'concave', f: 1.0, u: 2.5 }, view: 'obj' },
  ],
  tryIt: `
    <ul class="try-list">
      <li><p data-read>把蠟燭從很遠慢慢推向凸透鏡，像的大小和位置怎麼變？在哪一點像會突然「消失」？</p><button type="button" class="act" data-set='{"kind":"convex","f":1,"u":4.5}'>物距 45 cm</button><button type="button" class="act" data-set='{"kind":"convex","f":1,"u":1.2}'>物距 12 cm</button><button type="button" class="act" data-set='{"kind":"convex","f":1,"u":1}'>物距 = 焦距</button></li>
      <li><p data-read>物距固定 25 cm，換一片焦距比較長的凸透鏡，像會變大還是變小？</p><button type="button" class="act" data-set='{"kind":"convex","f":0.8,"u":2.5}'>f = 8 cm</button><button type="button" class="act" data-set='{"kind":"convex","f":1.5,"u":2.5}'>f = 15 cm</button></li>
      <li><p data-read>凹透鏡：把蠟燭推近或拉遠，像有沒有可能變成倒立或放大？</p><button type="button" class="act" data-set='{"kind":"concave","f":1,"u":0.6}'>凹透鏡，物體很近</button><button type="button" class="act" data-set='{"kind":"concave","f":1,"u":4.5}'>凹透鏡，物體很遠</button></li>
    </ul>`,
  challenge: {
    text: '用<strong>凸透鏡</strong>，移動蠟燭，讓光屏上的像剛好是<strong>倒立、和蠟燭一樣大的實像</strong>。',
    check: (s) => s.kind === 'convex' && isFinite(s.m) && Math.abs(s.m + 1) < 0.02,
    done: '物距 = 2f 時，像距也是 2f，像是倒立等大的實像。焦距 10 cm 時，蠟燭要放在 20 cm 處。',
  },
  body: `
    <h3>凸透鏡和凹透鏡</h3>
    <p data-read>中間厚、邊緣薄的透鏡是<strong>凸透鏡</strong>，平行光通過後會<strong>會聚</strong>，所以又叫會聚透鏡。中間薄、邊緣厚的是<strong>凹透鏡</strong>，平行光通過後會<strong>發散</strong>，叫發散透鏡。透鏡讓光偏折，靠的就是上一課的折射。</p>
    <ul class="dot-list">
      <li data-read><strong>主軸</strong>：通過透鏡中心、和鏡面垂直的直線。</li>
      <li data-read><strong>光心</strong>：透鏡的中心點，光穿過光心幾乎不偏折。</li>
      <li data-read><strong>焦點 F</strong>：凸透鏡把平行主軸的光會聚到的點（實焦點）；凹透鏡的平行光散開後，往回延長會交在焦點（虛焦點）。透鏡兩邊各有一個焦點。</li>
      <li data-read><strong>焦距 f</strong>：光心到焦點的距離。透鏡越凸（越厚），焦距越短，偏折光的能力越強。</li>
    </ul>

    <h3>三條主要光線</h3>
    <table class="tbl"><thead><tr><th>射向透鏡的光</th><th>凸透鏡</th><th>凹透鏡</th></tr></thead><tbody>
      <tr><td>① 平行主軸</td><td>折射後經過另一邊的焦點</td><td>折射後散開，延長線經過同一邊的焦點</td></tr>
      <tr><td>② 經過光心</td><td>直線前進</td><td>直線前進</td></tr>
      <tr><td>③ 經過焦點（或朝向另一邊的焦點）</td><td>折射後平行主軸</td><td>朝向另一邊焦點的光，折射後平行主軸</td></tr>
    </tbody></table>
    <p data-read>畫任意兩條就能找到像的位置：折射光真的交在一起，是<strong>實像</strong>（光屏接得到）；折射光散開、只有延長線交在一起，是<strong>虛像</strong>（光屏接不到，要透過透鏡看）。</p>

    <h3>凸透鏡成像的規律</h3>
    <table class="tbl"><thead><tr><th>物體的位置</th><th>像的位置</th><th>像的性質</th><th>應用</th></tr></thead><tbody>
      <tr><td>很遠（無限遠）</td><td>焦點上</td><td>一個亮點</td><td>用放大鏡聚光</td></tr>
      <tr><td>2F 外</td><td>F′ 和 2F′ 之間</td><td>倒立、縮小、實像</td><td>照相機、眼睛</td></tr>
      <tr><td>2F 上</td><td>2F′ 上</td><td>倒立、等大、實像</td><td>等大複印</td></tr>
      <tr><td>F 和 2F 之間</td><td>2F′ 外</td><td>倒立、放大、實像</td><td>投影機</td></tr>
      <tr><td>F 上</td><td>不成像</td><td>折射光平行</td><td>手電筒、燈塔</td></tr>
      <tr><td>F 內</td><td>和物體同一邊</td><td>正立、放大、虛像</td><td>放大鏡</td></tr>
    </tbody></table>
    <p data-read>記憶的訣竅：以 F 為界，外面是倒立實像、裡面是正立虛像；以 2F 為界，外面縮小、裡面放大。物體越靠近 F，像越遠、越大。凹透鏡則永遠形成<strong>正立、縮小的虛像</strong>。</p>

    <h3>進階（IGCSE）：透鏡公式</h3>
    <div class="formula">
      <p class="f-main" data-say="1 除以 f，等於 1 除以 u，加上 1 除以 v">1/f = 1/u + 1/v</p>
      <dl class="f-legend"><div><dt>u</dt><dd>物距</dd></div><div><dt>v</dt><dd>像距（虛像取負值）</dd></div><div><dt>f</dt><dd>焦距（凹透鏡取負值）</dd></div></dl>
      <p class="f-note">放大率 m = 像高 ÷ 物高 = v ÷ u。這是「薄透鏡近似」：把透鏡當成沒有厚度的一個平面。國中生可以跳過這一段，用作圖就夠了。</p>
    </div>

    <div class="myths">
      <h4>常見迷思</h4>
      <div class="myth"><p class="wrong">遮住透鏡的一半，像就少一半。</p><p class="right">像仍然完整，只是變暗。</p></div>
      <div class="myth"><p class="wrong">凸透鏡一定形成放大的像。</p><p class="right">物體在 2F 外時，凸透鏡形成縮小的像（照相機）。</p></div>
      <div class="myth"><p class="wrong">虛像是看不到的像。</p><p class="right">虛像看得到（放大鏡裡、鏡子裡），只是光屏接不到。</p></div>
    </div>

    <div class="example">
      <h4>例題</h4>
      <p class="ex-q" data-read>（1）焦距 10 cm 的凸透鏡，物體放在 25 cm 處，像在哪一個範圍？是什麼像？（2）進階：用透鏡公式算出像距和放大率。（3）要用這片透鏡當放大鏡，物體要放在哪裡？</p>
      <details><summary>看解答</summary>
        <ol class="ex-a"><li>25 cm 在 2F（20 cm）外，像在 F′ 和 2F′ 之間（10～20 cm），<strong>倒立縮小的實像</strong>。</li><li>1/v = 1/10 − 1/25 = 3/50，v ≈ <strong>16.7 cm</strong>；m = 16.7 ÷ 25 ≈ <strong>0.67</strong>。</li><li>放在焦點內，也就是離透鏡<strong>不到 10 cm</strong> 的地方。</li></ol>
      </details>
    </div>`,
  widgets: {},
  keywords: [
    { t: '凸透鏡', en: 'convex (converging) lens', d: '中間厚、邊緣薄，使平行光會聚的透鏡。' },
    { t: '凹透鏡', en: 'concave (diverging) lens', d: '中間薄、邊緣厚，使平行光發散的透鏡。' },
    { t: '主軸', en: 'principal axis', d: '通過透鏡中心、垂直鏡面的直線。' },
    { t: '光心', en: 'optical centre', d: '透鏡的中心點，經過它的光直線前進。' },
    { t: '焦點', en: 'focal point, principal focus', d: '平行主軸的光經透鏡後會聚（或延長線交會）的點。' },
    { t: '焦距', en: 'focal length, f', d: '光心到焦點的距離。' },
    { t: '實像', en: 'real image', d: '折射光真的會聚形成的像，倒立，光屏接得到。' },
    { t: '虛像', en: 'virtual image', d: '只有光線延長線交會形成的像，光屏接不到。' },
    { t: '放大率', en: 'magnification', d: '像高 ÷ 物高（進階：= v ÷ u）。' },
  ],
  quiz: [
    { q: '焦距 10 cm 的凸透鏡，物體放在 15 cm 處，形成的像是：', options: ['倒立縮小的實像', '倒立放大的實像', '正立放大的虛像', '正立縮小的虛像'], answer: 1, why: '15 cm 在 F（10 cm）和 2F（20 cm）之間，形成倒立放大的實像，像在 2F′ 外。' },
    { q: '用放大鏡看螞蟻，螞蟻要放在哪裡？', options: ['2F 外', '2F 上', 'F 和 2F 之間', '焦點內'], answer: 3, why: '物體在焦點內，凸透鏡形成正立放大的虛像。' },
    { q: '平行主軸的光射向凹透鏡，折射後會：', options: ['會聚到另一邊的焦點', '散開，延長線經過同一邊的焦點', '直線前進', '全部反射'], answer: 1, why: '凹透鏡使光發散，折射光往回延長會交在入射那一邊的焦點（虛焦點）。' },
    { q: '照相機拍遠處的風景，底片（感光元件）上的像是：', options: ['正立縮小的虛像', '倒立縮小的實像', '倒立放大的實像', '正立放大的虛像'], answer: 1, why: '風景在 2F 外，形成倒立縮小的實像，落在感光元件上。' },
    { q: '進階：焦距 10 cm 的凸透鏡，物距 30 cm，像距是多少？', options: ['15 cm', '20 cm', '30 cm', '7.5 cm'], answer: 0, why: '1/v = 1/10 − 1/30 = 2/30，v = 15 cm。' },
  ],
  summary: [
    '凸透鏡使平行光會聚到焦點；凹透鏡使平行光發散，延長線交在焦點。',
    '三條主要光線：平行主軸、經過光心、經過焦點；畫兩條就能找到像。',
    '凸透鏡：物體在 F 外成倒立實像（2F 外縮小、F～2F 放大），在 F 內成正立放大的虛像。',
    '凹透鏡永遠形成正立縮小的虛像。',
    '照相機、投影機、放大鏡分別利用縮小實像、放大實像、放大虛像；進階：1/f = 1/u + 1/v。',
  ],
};
