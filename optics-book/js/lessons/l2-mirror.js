// 第 2 課 光的反射：平面鏡（反射定律、潛望鏡、平面鏡成像）
import { Stage, THREE, V3, Rays, solid, cyl, rbox, rimMat, makeLaser, makeMirror, makeTarget, makeCandle, arcPoints, deg, rad, clamp } from '../three-kit.js';
import { controls, readouts, emitter, numTags } from './rig.js';
import { reflectSVG } from '../widgets.js';

const CM = 10;
const YR = 0.35;                 // 雷射光的高度
const LASER = [-3.2, 1.4];       // 雷射筆位置 (x, z)
const M1 = [2.0, 1.4], M2 = [2.0, -1.4], HALF = 0.62;
const TGT = [-3.0, -1.4], TR = 0.24;
const WALL = { x0: -3.7, x1: 0.8, z0: -0.16, z1: 0.16 };
const MZ = -0.6;                 // 成像模式：玻璃板的位置（z）

// 2D 光線追跡（x, z 平面）：鏡子反射，牆和標靶吸收
function trace(o, d, mirrors) {
  const pts = [o.clone()];
  let p = o.clone(), dir = d.clone().normalize();
  let first = null, hit = false;
  for (let bounce = 0; bounce < 8; bounce++) {
    let best = { t: Infinity };
    const seg = (a, b, kind, extra) => {
      // 射線 p + t·dir 與線段 ab 的交點
      const ex = b.x - a.x, ez = b.z - a.z;
      const den = dir.x * ez - dir.z * ex; if (Math.abs(den) < 1e-9) return;
      const t = ((a.x - p.x) * ez - (a.z - p.z) * ex) / den;
      const s = ((a.x - p.x) * dir.z - (a.z - p.z) * dir.x) / den;
      if (t > 1e-4 && s >= 0 && s <= 1 && t < best.t) best = { t, kind, ...extra };
    };
    mirrors.forEach((m, i) => {
      const tx = Math.cos(m.th) * HALF, tz = -Math.sin(m.th) * HALF;
      seg(V3(m.x - tx, YR, m.z - tz), V3(m.x + tx, YR, m.z + tz), 'mirror', { i, n: V3(Math.sin(m.th), 0, Math.cos(m.th)) });
    });
    const W = WALL;
    [[W.x0, W.z0, W.x1, W.z0], [W.x1, W.z0, W.x1, W.z1], [W.x1, W.z1, W.x0, W.z1], [W.x0, W.z1, W.x0, W.z0]].forEach(([a, b, c, e]) => seg(V3(a, 0, b), V3(c, 0, e), 'wall'));
    seg(V3(TGT[0] + 0.03, 0, TGT[1] - TR), V3(TGT[0] + 0.03, 0, TGT[1] + TR), 'target');
    if (best.t === Infinity) { pts.push(p.clone().addScaledVector(dir, 9)); break; }
    const q = p.clone().addScaledVector(dir, best.t); q.y = YR; pts.push(q);
    if (best.kind !== 'mirror') { hit = best.kind === 'target'; break; }
    const n = best.n.clone(); if (n.dot(dir) > 0) n.negate();
    const out = dir.clone().addScaledVector(n, -2 * dir.dot(n));
    if (!first) first = { at: q.clone(), n: n.clone(), din: dir.clone(), dout: out.clone(), i: deg(Math.acos(clamp(-dir.dot(n), -1, 1))), mirror: best.i };
    p = q; dir = out;
  }
  // 超出桌面的部分截掉
  const last = pts[pts.length - 1], prev = pts[pts.length - 2];
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  if (Math.abs(last.x) > 4.6 || Math.abs(last.z) > 3.2) {
    const dd = last.clone().sub(prev); let k = 1;
    if (dd.x) k = Math.min(k, ((dd.x > 0 ? 4.6 : -4.6) - prev.x) / dd.x);
    if (dd.z) k = Math.min(k, ((dd.z > 0 ? 3.2 : -3.2) - prev.z) / dd.z);
    pts[pts.length - 1] = prev.clone().addScaledVector(dd, lim(k, 0, 1));
  }
  return { pts, first, hit };
}

function ghostify(group) {
  group.traverse((o) => {
    if (!o.material) return;
    if (o.material.side === THREE.BackSide) { o.visible = false; return; }
    o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.45; o.material.depthWrite = false;
  });
}
function makeEye() {
  const g = new THREE.Group();
  const ball = solid(new THREE.SphereGeometry(0.2, 24, 16), 'sclera'); g.add(ball);
  const iris = cyl(0.1, 0.03, 'iris', { seg: 24, hull: 0, edges: 0 }); iris.rotation.z = Math.PI / 2; iris.position.x = -0.19; g.add(iris);
  const pupil = cyl(0.045, 0.035, 'black', { seg: 20, hull: 0, edges: 0 }); pupil.rotation.z = Math.PI / 2; pupil.position.x = -0.2; g.add(pupil);
  return g;
}

function mount({ stageEl, controlsEl, readoutsEl }) {
  const stage = new Stage(stageEl, { camera: [0, 8.6, 6.8], target: [-0.3, 0, 0.1], fov: 33 });
  const rays = new Rays(stage);
  const ev = emitter();
  const state = { mode: 'laser', laser: 0, m1: 30, m2: 150, d: 1.0 };
  let res = { pts: [], first: null, hit: false };

  /* ---------- 雷射模式 ---------- */
  const laserG = new THREE.Group(); stage.add(laserG);
  const laser = makeLaser({ y: YR }); laser.group.position.set(LASER[0], 0, LASER[1]); laserG.add(laser.group);
  const mir = [M1, M2].map(([x, z]) => { const m = makeMirror({ w: HALF * 2, h: 0.7, double: true }); m.group.position.set(x, 0, z); laserG.add(m.group); return m; });
  const wall = solid(rbox(WALL.x1 - WALL.x0, 0.75, WALL.z1 - WALL.z0, 0.03), 'body2'); wall.position.set((WALL.x0 + WALL.x1) / 2, 0.375, 0); laserG.add(wall);
  const target = makeTarget({ y: YR, r: TR }); target.group.position.set(TGT[0], 0, TGT[1]); laserG.add(target.group);
  const lab = {
    i: stage.addLabel('', () => (res.first ? res.first.at.clone().addScaledVector(res.first.din.clone().negate().add(res.first.n).normalize(), 0.95) : V3()), { cls: 'chip small' }),
    r: stage.addLabel('', () => (res.first ? res.first.at.clone().addScaledVector(res.first.dout.clone().add(res.first.n).normalize(), 0.95) : V3()), { cls: 'chip small' }),
    n: stage.addLabel('法線', () => (res.first ? res.first.at.clone().addScaledVector(res.first.n, 1.25) : V3()), { cls: 'chip small' }),
    hit: stage.addLabel('打中了！', V3(TGT[0], 0.95, TGT[1]), { cls: 'chip good', hidden: true }),
  };

  /* ---------- 成像模式（玻璃板代替鏡子，像後面看得到） ---------- */
  const imgG = new THREE.Group(); stage.add(imgG);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.5, 0.05), rimMat('glass', { fill: 0.28, rim: 0.35 })); plate.position.set(0, 0.79, MZ); plate.renderOrder = 3; imgG.add(plate);
  const plateEdge = new THREE.LineSegments(new THREE.EdgesGeometry(plate.geometry), new THREE.LineBasicMaterial({ color: 0x5a6b7c })); plate.add(plateEdge);
  [-1.6, 1.6].forEach((x) => { const f = solid(rbox(0.4, 0.06, 0.34, 0.02), 'dark'); f.position.set(x, 0.03, MZ); imgG.add(f); });
  const candle = makeCandle({ base: 0.05, h: 0.6 }); imgG.add(candle.group); stage.addTicker(candle.tick);
  const ghost = makeCandle({ base: 0.05, h: 0.6 }); ghostify(ghost.group); imgG.add(ghost.group); stage.addTicker(ghost.tick);
  const eye = makeEye(); eye.position.set(1.7, candle.top, 1.5); eye.rotation.y = Math.atan2(MZ - 1.5, 1.7); imgG.add(eye);
  const dLab = stage.addLabel('', () => V3(-0.55, 0.12, MZ + state.d / 2 + 0.05), { cls: 'chip small' });
  const iLab = stage.addLabel('', () => V3(-0.55, 0.12, MZ - state.d / 2), { cls: 'chip small' });
  const vLab = stage.addLabel('虛像', () => V3(-0.5, candle.top + 0.2, MZ - state.d), { cls: 'chip small' });

  numTags(stage, [
    () => (state.mode === 'laser' ? V3(LASER[0], 0.95, LASER[1]) : V3(0, candle.top + 0.3, MZ + state.d)),
    () => (state.mode === 'laser' ? V3(M1[0], 1.1, M1[1]) : V3(1.9, 1.75, MZ)),
    () => (state.mode === 'laser' ? V3(M2[0], 1.1, M2[1]) : V3(1.7, candle.top + 0.35, 1.5)),
    () => (state.mode === 'laser' ? V3(TGT[0], 0.8, TGT[1] - 0.45) : V3(0.7, candle.top + 0.1, MZ - state.d)),
  ]);

  // 拖曳：轉雷射筆、轉鏡子、移動蠟燭
  const floor = new THREE.Plane(V3(0, 1, 0), -YR);
  const angTo = (c, p) => deg(Math.atan2(-(p.z - c[1]), p.x - c[0]));
  stage.addDraggable(laser.group, { plane: () => floor, onDrag: (p) => set({ laser: Math.round(clamp(angTo(LASER, p), -30, 30)) }, true) });
  mir.forEach((m, k) => stage.addDraggable(m.group, {
    plane: () => floor,
    onDrag: (p) => { let a = angTo(k ? M2 : M1, p); a = ((a % 180) + 180) % 180; set({ [k ? 'm2' : 'm1']: Math.round(a) }, true); },
  }));
  const floor0 = new THREE.Plane(V3(0, 1, 0), 0);
  stage.addDraggable(candle.group, { plane: () => floor0, onDrag: (p) => set({ d: Math.round(clamp(p.z - MZ, 0.4, 2.4) * 10) / 10 }, true) });

  const ui = controls(controlsEl, [
    { type: 'seg', id: 'mode', label: '實驗', value: 'laser', options: [{ value: 'laser', label: '雷射與鏡子' }, { value: 'image', label: '平面鏡成像' }] },
    { type: 'range', id: 'laser', label: '雷射筆方向', min: -30, max: 30, step: 1, value: 0, fmt: (v) => `${v}°` },
    { type: 'range', id: 'm1', label: '鏡子 2 的角度', min: 0, max: 179, step: 1, value: state.m1, fmt: (v) => `${v}°` },
    { type: 'range', id: 'm2', label: '鏡子 3 的角度', min: 0, max: 179, step: 1, value: state.m2, fmt: (v) => `${v}°` },
    { type: 'range', id: 'd', label: '蠟燭到玻璃板', min: 0.4, max: 2.4, step: 0.1, value: state.d, fmt: (v) => `${Math.round(v * CM)} cm` },
  ]);
  ['mode', 'laser', 'm1', 'm2', 'd'].forEach((k) => ui.on(k, (v) => set({ [k]: v }, true)));
  let ro = null, roMode = '';

  function drawLaser() {
    laser.group.rotation.y = rad(state.laser);
    mir[0].group.rotation.y = rad(state.m1); mir[1].group.rotation.y = rad(state.m2);
    const o = laser.group.localToWorld(laser.tip.clone());
    const d = V3(Math.cos(rad(state.laser)), 0, -Math.sin(rad(state.laser)));
    res = trace(o, d, [{ x: M1[0], z: M1[1], th: rad(state.m1) }, { x: M2[0], z: M2[1], th: rad(state.m2) }]);
    const list = [{ pts: res.pts, color: 'laser', w: 0.02, flow: true }];
    const f = res.first;
    if (f) {
      list.push({ pts: [f.at.clone().addScaledVector(f.n, -0.05), f.at.clone().addScaledVector(f.n, 1.1)], dash: true, color: 'guide', w: 0.012 });
      list.push({ pts: arcPoints(f.at, f.din.clone().negate(), f.n, 0.55), color: 'guide', w: 0.008, arrow: false, glow: false });
      list.push({ pts: arcPoints(f.at, f.n, f.dout, 0.62), color: 'guide', w: 0.008, arrow: false, glow: false });
      lab.i.set(`入射角 i = <b>${f.i.toFixed(0)}°</b>`); lab.r.set(`反射角 r = <b>${f.i.toFixed(0)}°</b>`);
    }
    [lab.i, lab.r, lab.n].forEach((l) => l.show(!!f));
    lab.hit.show(res.hit);
    rays.set(list);
  }
  function drawImage() {
    const d = state.d;
    candle.group.position.set(0, 0, MZ + d);
    ghost.group.position.set(0, 0, MZ - d);
    const O = V3(0, candle.top, MZ + d), I = V3(0, candle.top, MZ - d);
    const list = [{ pts: [V3(0, 0.03, MZ + d), V3(0, 0.03, MZ - d)], dash: true, color: 'guide', w: 0.01 }];
    for (const dy of [-0.06, 0.06]) {
      const E = eye.position.clone().add(V3(0, dy, 0));
      // 光從蠟燭出發，在玻璃板上反射後進入眼睛；反射點在「像」和眼睛的連線上
      const t = (MZ - I.z) / (E.z - I.z); const P = I.clone().lerp(E, t);
      list.push({ pts: [O, P, E], color: 'ray', w: 0.016, flow: true });
      list.push({ pts: [I, P], dash: true, color: 'ray', w: 0.014 });
    }
    rays.set(list);
    dLab.set(`物距 ${Math.round(d * CM)} cm`); iLab.set(`像距 ${Math.round(d * CM)} cm`);
  }

  function solve() {
    const L = state.mode === 'laser';
    laserG.visible = L; imgG.visible = !L;
    ['laser', 'm1', 'm2'].forEach((k) => ui.hide(k, !L)); ui.hide('d', L);
    [dLab, iLab, vLab].forEach((l) => l.show(!L));
    if (!L) { [lab.i, lab.r, lab.n, lab.hit].forEach((l) => l.show(false)); }
    if (roMode !== state.mode) {
      roMode = state.mode;
      ro = readouts(readoutsEl, L
        ? [{ id: 'i', label: '入射角 i（第一面鏡子）', cls: 'em' }, { id: 'r', label: '反射角 r', cls: 'em' }, { id: 'hit', label: '打中標靶了嗎', cls: 'wide' }]
        : [{ id: 'do', label: '物距（蠟燭到玻璃板）' }, { id: 'di', label: '像距（像到玻璃板）' }, { id: 'h', label: '像的大小' }, { id: 'k', label: '像的性質', cls: 'wide em' }]);
    }
    if (L) {
      drawLaser();
      const f = res.first;
      ro.set('i', f ? `${f.i.toFixed(0)}°` : '—'); ro.set('r', f ? `${f.i.toFixed(0)}°` : '—');
      ro.set('hit', res.hit ? '打中了！' : '還沒有', res.hit ? 'ok' : '');
    } else {
      drawImage();
      ro.set('do', `${Math.round(state.d * CM)} cm`); ro.set('di', `${Math.round(state.d * CM)} cm`);
      ro.set('h', '和蠟燭一樣大'); ro.set('k', '正立、等大的虛像，左右相反');
    }
  }
  function get() { return { ...state, hit: res.hit, i: res.first ? res.first.i : null }; }
  function set(p, user = false) {
    Object.assign(state, p);
    ['mode', 'laser', 'm1', 'm2', 'd'].forEach((k) => ui.show(k, state[k]));
    solve(); ev.emit(get());
  }

  const VIEWS = {
    top: [[0, 8.6, 6.8], [-0.3, 0, 0.1]],
    m1: [[0.2, 3.4, 4.4], [M1[0], 0.3, M1[1]]],
    image: [[2.8, 3.4, 5.4], [0.3, 0.5, MZ + 0.4]],
    side: [[-3.4, 2.8, 4.2], [0.4, 0.5, MZ + 0.2]],
  };
  solve();
  return {
    stage, set, get, onChange: ev.on,
    view(name, dur) { const v = VIEWS[name]; if (v) stage.flyTo(v[0], v[1], dur ?? 1.1); },
    dispose() { mir.forEach((m) => m.dispose()); stage.dispose(); },
  };
}

export default {
  num: 2, slug: 'mirror', title: '光的反射：平面鏡', en: 'Reflection & plane mirrors',
  short: '轉動雷射筆和鏡子，量入射角和反射角；看鏡子裡的像在哪裡。',
  bigIdea: '光碰到鏡子會反射，<strong>反射角永遠等於入射角</strong>。平面鏡裡的像是<strong>正立、等大的虛像</strong>，像到鏡子的距離等於物體到鏡子的距離。',
  goals: ['說出反射定律：入射角 = 反射角，三條線在同一平面', '畫出光在兩面鏡子之間的路徑（潛望鏡）', '說出平面鏡成像的特性：正立、等大、虛像、等距、左右相反'],
  predict: {
    q: '你站在鏡子前 1 公尺。你看到的「鏡中的自己」離你多遠？',
    options: ['1 公尺，像就在鏡子表面上', '2 公尺，像在鏡子後面 1 公尺', '0.5 公尺，像在鏡子前面'],
    answer: 1,
    why: '<p>平面鏡的像在鏡子<strong>後面</strong>，像到鏡子的距離等於你到鏡子的距離。你離鏡子 1 m，像就在鏡子後 1 m，所以你和像相距 <strong>2 m</strong>。</p><p>鏡子後面其實沒有光，只是反射光進入眼睛時，看起來像從那裡射出來，所以叫<strong>虛像</strong>。</p>',
  },
  figure: {
    title: '雷射筆、兩面鏡子和標靶',
    alt: '立體圖（從上方看桌面）：左下是雷射筆，右邊上下各有一面可以轉動的雙面鏡，中間有一道牆擋住，左上是紅白相間的標靶。紅色雷射光照到鏡子後反射，鏡子上畫出虛線法線和入射角、反射角。切換到平面鏡成像時，桌上有一塊直立的玻璃板，前面是點燃的蠟燭，後面是半透明的像，右邊有一隻眼睛。',
    legend: ['雷射筆（成像時：蠟燭）', '鏡子 2（成像時：玻璃板）', '鏡子 3（成像時：眼睛）', '標靶（成像時：像）'],
    note: '拖曳雷射筆或鏡子就能轉動它們，也可以用下方的滑桿。兩面鏡子的兩面都會反光。',
    mount,
  },
  watch: [
    { text: '雷射筆（1）射出一道光，打到鏡子（2）就反射。垂直鏡面的虛線叫做<strong>法線</strong>。入射光和法線的夾角是<strong>入射角 i</strong>，反射光和法線的夾角是<strong>反射角 r</strong>。', set: { mode: 'laser', laser: 0, m1: 30, m2: 150 }, view: 'm1' },
    { text: '轉動鏡子，入射角變大，反射角也跟著變大，<strong>兩個角永遠相等</strong>。這就是反射定律。', set: { mode: 'laser', laser: 0, m1: 15, m2: 150 }, view: 'm1' },
    { text: '鏡子轉到和光垂直時，入射角是 0°，光沿著原路<strong>反射回來</strong>。腳踏車後面的反光片就利用這個原理，把車燈的光反射回去。', set: { mode: 'laser', laser: 0, m1: 90, m2: 150 }, view: 'top' },
    { text: '光經過一面鏡子後，可以再打到第二面鏡子（3）。每一次反射都遵守反射定律。想想看，兩面鏡子要怎麼擺，光才能繞過牆打中標靶（4）？', set: { mode: 'laser', laser: 0, m1: 40, m2: 150 }, view: 'top' },
    { text: '平面鏡成像：用一塊玻璃板（2）當鏡子，蠟燭（1）的像（4）出現在玻璃板<strong>後面</strong>，和蠟燭一樣大、正立。像到玻璃板的距離等於蠟燭到玻璃板的距離。', set: { mode: 'image', d: 1.0 }, view: 'image' },
    { text: '眼睛（3）收到的光，是從蠟燭射到玻璃板再反射過來的。把反射光往回延長（虛線），會交在像的位置，所以<strong>看起來</strong>光是從像射出來的。像的地方其實沒有光，所以是<strong>虛像</strong>。', set: { mode: 'image', d: 1.8 }, view: 'side' },
  ],
  tryIt: `
    <ul class="try-list">
      <li><p data-read>轉動鏡子 2，記下幾組入射角和反射角。它們有不相等的時候嗎？</p><button type="button" class="act" data-set='{"mode":"laser","laser":0,"m1":20}'>鏡子 20°</button><button type="button" class="act" data-set='{"mode":"laser","laser":0,"m1":60}'>鏡子 60°</button></li>
      <li><p data-read>鏡子不動，只轉動雷射筆。入射角改變多少，反射光就轉多少？</p><button type="button" class="act" data-set='{"mode":"laser","laser":-10,"m1":40}'>雷射 −10°</button><button type="button" class="act" data-set='{"mode":"laser","laser":10,"m1":40}'>雷射 +10°</button></li>
      <li><p data-read>平面鏡成像：把蠟燭移遠，像跟著怎麼移動？像有變小嗎？</p><button type="button" class="act" data-set='{"mode":"image","d":0.6}'>蠟燭靠近</button><button type="button" class="act" data-set='{"mode":"image","d":2.2}'>蠟燭移遠</button></li>
    </ul>`,
  challenge: {
    text: '在「雷射與鏡子」模式，調整雷射筆和兩面鏡子的角度，讓雷射光<strong>經過兩面鏡子反射後打中標靶</strong>。',
    check: (s) => s.mode === 'laser' && s.hit,
    done: '這就是<strong>潛望鏡</strong>：兩面鏡子都斜放 45°，每面鏡子把光轉 90°。潛水艇和戰車用它從看不到的角度觀察。',
  },
  body: `
    <h3>反射定律</h3>
    <p data-read>光碰到物體表面，有一部分會彈回來，這叫做<strong>反射</strong>。描述反射時，先在光打到的點畫一條垂直表面的虛線，叫做<strong>法線</strong>，角度都從法線量起。</p>
    <div class="formula">
      <p class="f-main" data-say="入射角等於反射角">入射角 i = 反射角 r</p>
      <p class="f-note">而且入射光、反射光、法線在<strong>同一個平面</strong>上，入射光和反射光分別在法線的兩側。</p>
    </div>

    <h3>鏡面反射和漫反射</h3>
    <p data-read>光滑的表面（鏡子、平靜的水面）把平行的光反射成平行的光，叫做<strong>鏡面反射</strong>，會形成清楚的像，也可能刺眼。粗糙的表面（紙、牆壁、衣服）凹凸不平，每一小塊的法線方向都不同，平行光被反射到四面八方，叫做<strong>漫反射</strong>。漫反射讓我們從各個角度都看得到物體。<strong>兩種反射都遵守反射定律</strong>。</p>
    <div class="widget" data-widget="reflect"></div>

    <h3>平面鏡成像</h3>
    <p data-read>從物體發出的光經鏡子反射後進入眼睛，大腦以為光是直線走過來的，所以覺得物體在鏡子後面。平面鏡的像有這些特性：</p>
    <table class="tbl"><thead><tr><th>特性</th><th>說明</th></tr></thead><tbody>
      <tr><td>正立</td><td>像沒有上下顛倒</td></tr>
      <tr><td>等大</td><td>像和物體一樣大，走近或走遠都不變</td></tr>
      <tr><td>虛像</td><td>光沒有真的到達像的位置，用屏幕接不到</td></tr>
      <tr><td>等距</td><td>像到鏡子的距離 = 物體到鏡子的距離，連線和鏡面垂直</td></tr>
      <tr><td>左右相反</td><td>舉右手時，鏡中的人舉的是他的「左手」；救護車車頭的「救護車」三個字故意寫成左右相反</td></tr>
    </tbody></table>
    <p data-read>做實驗時常用<strong>玻璃板</strong>代替鏡子：玻璃會反射一部分的光形成像，又看得到後面，可以拿另一根沒點燃的蠟燭去對準像的位置。</p>

    <h3>生活中的反射</h3>
    <ul class="dot-list">
      <li data-read><strong>潛望鏡</strong>：兩面互相平行、都斜放 45° 的鏡子，讓人從低處看到高處。</li>
      <li data-read><strong>反光片、反光標線</strong>：利用好幾個互相垂直的小鏡面，把車燈的光沿原方向反射回去。</li>
      <li data-read>路口的凸面鏡、手電筒的凹面鏡也是反射，只是鏡面是彎的（不在這本書的範圍）。</li>
    </ul>

    <div class="myths">
      <h4>常見迷思</h4>
      <div class="myth"><p class="wrong">走遠一點，鏡子裡的自己會變小。</p><p class="right">像和你一樣大。看起來變小，是因為像也離你變遠了。</p></div>
      <div class="myth"><p class="wrong">像就在鏡子的表面上。</p><p class="right">像在鏡子後面，和你到鏡子一樣遠。</p></div>
      <div class="myth"><p class="wrong">白紙不會反射光，只有鏡子會。</p><p class="right">白紙也反射光（漫反射），所以我們從各個角度都看得到它。</p></div>
    </div>

    <div class="example">
      <h4>例題</h4>
      <p class="ex-q" data-read>（1）光線和鏡面的夾角是 50°，入射角是多少？反射光和入射光的夾角是多少？（2）小明站在穿衣鏡前 1.5 m，往鏡子走近 0.5 m，他和像的距離變成多少？</p>
      <details><summary>看解答</summary>
        <ol class="ex-a"><li>入射角從法線量起：90° − 50° = <strong>40°</strong>；反射角也是 40°，所以兩條光線夾 <strong>80°</strong>。</li><li>他離鏡子 1.0 m，像在鏡子後 1.0 m，人和像相距 <strong>2.0 m</strong>。</li></ol>
      </details>
    </div>`,
  widgets: { reflect: (el) => { el.innerHTML = reflectSVG(); } },
  keywords: [
    { t: '反射', en: 'reflection', d: '光碰到物體表面後彈回原來物質中的現象。' },
    { t: '法線', en: 'normal', d: '在入射點垂直於表面的假想線，量角度的基準。' },
    { t: '入射角', en: 'angle of incidence, i', d: '入射光和法線的夾角。' },
    { t: '反射角', en: 'angle of reflection, r', d: '反射光和法線的夾角，等於入射角。' },
    { t: '反射定律', en: 'law of reflection', d: '入射角等於反射角，入射光、反射光、法線在同一平面。' },
    { t: '鏡面反射', en: 'specular reflection', d: '光滑表面把平行光反射成平行光。' },
    { t: '漫反射', en: 'diffuse reflection', d: '粗糙表面把平行光反射到各個方向。' },
    { t: '虛像', en: 'virtual image', d: '光線的延長線相交形成的像，屏幕接不到。' },
    { t: '平面鏡', en: 'plane mirror', d: '表面平坦的鏡子，形成正立、等大、左右相反的虛像。' },
    { t: '潛望鏡', en: 'periscope', d: '用兩面斜放 45° 的平行鏡子，改變視線高度的裝置。' },
  ],
  quiz: [
    { q: '光線射到平面鏡上，入射角是 35°，反射角是多少？', options: ['35°', '55°', '70°', '145°'], answer: 0, why: '反射定律：反射角 = 入射角 = 35°。' },
    { q: '小華站在鏡子前 2 m，他的像離他多遠？', options: ['2 m', '4 m', '1 m', '0 m'], answer: 1, why: '像在鏡子後 2 m，加上他到鏡子的 2 m，共 4 m。' },
    { q: '我們能從各個方向看到課本上的字，主要是因為：', options: ['課本發光', '鏡面反射', '漫反射', '折射'], answer: 2, why: '紙張表面粗糙，把光反射到各個方向（漫反射），每個角度都有光進入眼睛。' },
    { q: '關於平面鏡的像，下列何者錯誤？', options: ['像是正立的', '像和物體一樣大', '像可以用屏幕接到', '像和物體左右相反'], answer: 2, why: '平面鏡的像是虛像，光沒有真的到像的位置，屏幕接不到。' },
    { q: '潛望鏡裡的兩面鏡子應該怎麼擺？', options: ['互相垂直', '互相平行，都和光線夾 45°', '都和光線垂直', '隨便擺都可以'], answer: 1, why: '每面鏡子斜放 45°，把光轉 90°，兩面鏡子平行，光最後和原方向相同。' },
  ],
  summary: [
    '反射定律：入射角 = 反射角，入射光、反射光、法線在同一平面。角度都從法線量。',
    '光垂直射到鏡面（入射角 0°）會沿原路反射回去。',
    '光滑表面產生鏡面反射，粗糙表面產生漫反射；兩者都遵守反射定律。',
    '平面鏡成正立、等大、左右相反的虛像，像距 = 物距。',
    '潛望鏡用兩面平行、斜放 45° 的鏡子改變光的路線。',
  ],
};
