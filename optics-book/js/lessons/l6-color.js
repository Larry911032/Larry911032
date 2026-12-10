// 第 6 課 色散與顏色：三稜鏡、色光混合、物體在色光下的顏色
import { Stage, THREE, V3, Rays, solid, cyl, rbox, makePrism, makeScreen, deg, rad, clamp } from '../three-kit.js';
import { controls, readouts, emitter, numTags } from './rig.js';
import { primariesSVG } from '../widgets.js';

const YR = 0.35;
// 重火石玻璃 SF10 的柯西近似：n = A + B / λ²（λ 以 μm 計），用 SCHOTT 資料表的 nd = 1.72825、nF − nC = 0.025633 算出 A、B
const nOf = (nm) => 1.6894 + 0.013417 / (nm / 1000) ** 2;
export const SPECTRUM = [
  { name: '紅', nm: 700, c: '#e8352b' }, { name: '橙', nm: 620, c: '#f08a24' }, { name: '黃', nm: 580, c: '#f2cf2e' },
  { name: '綠', nm: 530, c: '#3bb54a' }, { name: '藍', nm: 470, c: '#2f7de1' }, { name: '靛', nm: 445, c: '#4b3fb5' }, { name: '紫', nm: 410, c: '#8a3fc7' },
];
const WALL_Z = -1.8, SPOT_R = 1.0;
const TARGETS = [{ x: -0.9, y: 1.7, want: [1, 1, 0], name: '黃' }, { x: 0.9, y: 1.7, want: [1, 1, 1], name: '白' }];
const LIGHTS = { white: [1, 1, 1], red: [1, 0, 0], green: [0, 1, 0], blue: [0, 0, 1] };
const LNAME = { white: '白光', red: '紅光', green: '綠光', blue: '藍光' };
export function colorName([r, g, b]) {
  const k = `${r > 0.5 ? 1 : 0}${g > 0.5 ? 1 : 0}${b > 0.5 ? 1 : 0}`;
  return { '000': '黑', '100': '紅', '010': '綠', '001': '藍', '110': '黃', '011': '青', '101': '洋紅', '111': '白' }[k];
}

// 2D 折射（xz 平面）：入射方向 d、法線 n（朝向入射的一側）、n1 → n2
function refract(d, n, n1, n2) {
  const cosi = -d.dot(n); const k = n1 / n2; const s2 = k * k * (1 - cosi * cosi);
  if (s2 > 1) return null;
  return d.clone().multiplyScalar(k).addScaledVector(n, k * cosi - Math.sqrt(1 - s2)).normalize();
}

function mount({ stageEl, controlsEl, readoutsEl }) {
  const stage = new Stage(stageEl, { camera: [0.3, 6.4, 6.6], target: [0.3, 0.1, 0.2], fov: 32 });
  const rays = new Rays(stage);
  const ev = emitter();
  const state = { mode: 'prism', i: 50, R: true, G: true, B: true, rp: [-1.9, 1.0], gp: [0, 2.4], bp: [1.9, 1.0], light: 'white' };
  let out = { spread: 0, dev: [] }, tcol = [];

  /* ---------- 三稜鏡 ---------- */
  const prismG = new THREE.Group(); stage.add(prismG);
  const prism = makePrism({ side: 1.8, h: 0.7 }); prismG.add(prism.mesh);
  const lamp = new THREE.Group(); prismG.add(lamp);
  const lampBox = solid(rbox(0.7, 0.36, 0.36, 0.05), 'dark'); lampBox.position.y = YR; lamp.add(lampBox);
  const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.24), new THREE.MeshBasicMaterial({ color: 0xffffff })); slit.rotation.y = Math.PI / 2; slit.position.set(0.352, YR, 0); lamp.add(slit);
  const scr = makeScreen({ w: 2.2, h: 1.0, y0: 0.0 }); prismG.add(scr.group);
  const specLabs = SPECTRUM.map((s) => stage.addLabel(s.name, V3(), { cls: 'chip small' }));
  const V = prism.verts.map((v) => V3(v.x, YR, v.y)); // 頂角、左下、右下
  const faces = [[V[0], V[1]], [V[0], V[2]], [V[1], V[2]]];
  const outward = (a, b) => { const e = b.clone().sub(a); const n = V3(e.z, 0, -e.x).normalize(); const mid = a.clone().add(b).multiplyScalar(0.5); if (n.dot(mid) < 0) n.negate(); return n; };

  /* ---------- 牆和色光 ---------- */
  const wallG = new THREE.Group(); stage.add(wallG);
  const wall = solid(rbox(5.6, 3.4, 0.08, 0.03), 'room'); wall.position.set(0, 1.7, WALL_Z - 0.05); wallG.add(wall);
  const mixG = new THREE.Group(); wallG.add(mixG);
  const spotGeo = new THREE.CircleGeometry(SPOT_R, 48);
  const spots = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((c, k) => {
    const m = new THREE.Mesh(spotGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    m.position.z = WALL_Z + 0.002 + k * 0.001; m.renderOrder = 5; mixG.add(m); return m;
  });
  const lampsM = [-1.6, 0, 1.6].map((x, k) => {
    const g = new THREE.Group(); g.position.set(x, 0, 1.3);
    const body = cyl(0.16, 0.34, 'dark', { seg: 20 }); body.rotation.x = Math.PI / 2 - 0.5; body.position.y = 0.3; g.add(body);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), new THREE.MeshBasicMaterial({ color: ['#ff3b30', '#34c759', '#2f7de1'][k] }));
    lens.position.set(0, 0.38, -0.15); lens.rotation.x = -0.5; g.add(lens);
    const foot = solid(rbox(0.36, 0.06, 0.36, 0.02), 'body2'); foot.position.y = 0.03; g.add(foot);
    mixG.add(g); return g;
  });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false });
  TARGETS.forEach((t) => { const r = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.14, 32), ringMat); r.position.set(t.x, t.y, WALL_Z + 0.01); r.renderOrder = 9; mixG.add(r); });
  const tLabs = TARGETS.map((t, k) => stage.addLabel('', V3(t.x, t.y + 0.32, WALL_Z + 0.02), { cls: 'chip small' }));
  const objG = new THREE.Group(); wallG.add(objG);
  const OBJ = [
    { name: '紅蘋果', refl: [0.85, 0.08, 0.06], ideal: [1, 0, 0], make: () => new THREE.SphereGeometry(0.34, 32, 20), pos: [-1.7, 0.34, 0] },
    { name: '青椒', refl: [0.1, 0.62, 0.15], ideal: [0, 1, 0], make: () => new THREE.CapsuleGeometry(0.22, 0.3, 8, 20), pos: [-0.6, 0.38, 0.1] },
    { name: '香蕉', refl: [0.95, 0.85, 0.1], ideal: [1, 1, 0], make: () => new THREE.TorusGeometry(0.42, 0.11, 12, 32, 2.0), pos: [0.55, 0.13, 0.1], rot: [Math.PI / 2, 0, 0.5] },
    { name: '白色馬克杯', refl: [0.93, 0.93, 0.93], ideal: [1, 1, 1], make: () => new THREE.CylinderGeometry(0.26, 0.24, 0.55, 28), pos: [1.7, 0.28, 0] },
  ];
  OBJ.forEach((o) => {
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(...o.refl), roughness: 0.55 });
    const m = solid(o.make(), 'body', { material: mat }); m.position.set(...o.pos); if (o.rot) m.rotation.set(...o.rot); objG.add(m);
    o.lab = stage.addLabel('', V3(o.pos[0], 1.0, o.pos[2]), { cls: 'chip small' });
  });

  numTags(stage, [
    () => (state.mode === 'prism' ? lamp.position.clone().add(V3(0, 0.75, 0)) : state.mode === 'mix' ? V3(-1.6, 0.9, 1.3) : V3(-1.7, 1.35, 0)),
    () => (state.mode === 'prism' ? V3(0, 1.1, -0.3) : V3(2.5, 3.0, WALL_Z)),
    () => (state.mode === 'prism' ? scr.group.position.clone().add(V3(0, 1.25, 0)) : state.mode === 'mix' ? V3(TARGETS[0].x - 1.0, TARGETS[0].y - 0.5, WALL_Z) : V3(1.7, 1.35, 0)),
  ]);

  // 拖曳牆上的光斑
  const wallPlane = new THREE.Plane(V3(0, 0, 1), -WALL_Z);
  spots.forEach((m, k) => stage.addDraggable(m, {
    plane: () => wallPlane,
    onDrag: (p) => set({ [['rp', 'gp', 'bp'][k]]: [Math.round(clamp(p.x, -2.2, 2.2) * 10) / 10, Math.round(clamp(p.y, 0.6, 2.8) * 10) / 10] }, true),
  }));

  const ui = controls(controlsEl, [
    { type: 'seg', id: 'mode', label: '實驗', value: 'prism', options: [{ value: 'prism', label: '三稜鏡' }, { value: 'mix', label: '色光混合' }, { value: 'object', label: '物體的顏色' }] },
    { type: 'range', id: 'i', label: '白光射入的角度', min: 30, max: 80, step: 1, value: state.i, fmt: (v) => `${v}°` },
    { type: 'chips', id: 'rgb', label: '開燈', items: [{ id: 'R', label: '紅光', value: true }, { id: 'G', label: '綠光', value: true }, { id: 'B', label: '藍光', value: true }] },
    { type: 'seg', id: 'light', label: '照明', value: 'white', options: Object.keys(LIGHTS).map((k) => ({ value: k, label: LNAME[k] })) },
  ]);
  ui.on('mode', (v) => set({ mode: v }, true)).on('i', (v) => set({ i: v }, true)).on('rgb', (k, v) => set({ [k]: v }, true)).on('light', (v) => set({ light: v }, true));
  let ro = null, roMode = '';

  function drawPrism() {
    const [a, b] = faces[0];
    const n1 = outward(a, b); const M = a.clone().add(b).multiplyScalar(0.5);
    // 入射方向：和法線（朝內）夾 i 角，從頂角那一側往下射
    const inward = n1.clone().negate();
    const d = inward.clone().applyAxisAngle(V3(0, 1, 0), -rad(state.i)).normalize();
    const start = M.clone().addScaledVector(d, -2.6);
    lamp.position.set(start.x - 0.38 * d.x, 0, start.z - 0.38 * d.z); lamp.rotation.y = Math.atan2(-d.z, d.x);
    const list = [{ pts: [start, M], color: 'ink', w: 0.05, op: 0.3, glow: false, arrow: false }, { pts: [start, M], color: '#ffffff', w: 0.034, glow: false, flow: true }];
    const ends = []; out.dev = [];
    SPECTRUM.forEach((s) => {
      const n = nOf(s.nm);
      const d1 = refract(d, n1, 1, n); if (!d1) return;
      // 找出口：和另外兩個面的交點
      let best = null;
      for (const [p, q] of faces.slice(1)) {
        const ex = q.x - p.x, ez = q.z - p.z, den = d1.x * ez - d1.z * ex; if (Math.abs(den) < 1e-9) continue;
        const t = ((p.x - M.x) * ez - (p.z - M.z) * ex) / den, u = ((p.x - M.x) * d1.z - (p.z - M.z) * d1.x) / den;
        if (t > 1e-4 && u >= 0 && u <= 1 && (!best || t < best.t)) best = { t, n: outward(p, q) };
      }
      if (!best) return;
      const P = M.clone().addScaledVector(d1, best.t);
      const d2 = refract(d1, best.n.clone().negate(), n, 1);
      if (!d2) { list.push({ pts: [M, P], color: s.c, w: 0.012, arrow: false, glow: false }); return; }
      const E = P.clone().addScaledVector(d2, 3.0);
      ends.push({ s, P, d2, E });
      out.dev.push(deg(Math.acos(clamp(d.dot(d2), -1, 1))));
      list.push({ pts: [M, P, E], color: s.c, w: 0.016, glow: false, arrow: true });
    });
    rays.set(list);
    // 屏幕放在綠光前方 2.6 格處，和綠光垂直
    const g = ends.find((e) => e.s.name === '綠') || ends[0];
    if (g) {
      const C = g.P.clone().addScaledVector(g.d2, 2.6);
      scr.group.position.set(C.x, 0, C.z); scr.group.rotation.y = Math.atan2(-g.d2.z, g.d2.x);
      scr.group.visible = true;
      ends.forEach((e, k) => { const t = (C.clone().sub(e.P).dot(g.d2)) / e.d2.dot(g.d2); specLabs[k].pos = () => e.P.clone().addScaledVector(e.d2, t - 0.15).add(V3(0, 0.55 + (k % 2) * 0.22, 0)); specLabs[k].show(k === 0 || k === ends.length - 1); });
    } else scr.group.visible = false;
    out.spread = out.dev.length > 1 ? Math.abs(out.dev[out.dev.length - 1] - out.dev[0]) : 0;
  }
  function sumAt(x, y) {
    const c = [0, 0, 0];
    [['R', state.rp, 0], ['G', state.gp, 1], ['B', state.bp, 2]].forEach(([k, p, j]) => { if (state[k] && Math.hypot(x - p[0], y - p[1]) <= SPOT_R) c[j] = 1; });
    return c;
  }
  function drawMix() {
    [['R', state.rp], ['G', state.gp], ['B', state.bp]].forEach(([k, p], j) => { spots[j].visible = state[k]; spots[j].position.set(p[0], p[1], spots[j].position.z); });
    const list = [];
    lampsM.forEach((g, j) => { const k = 'RGB'[j]; if (!state[k]) return; const p = [state.rp, state.gp, state.bp][j]; list.push({ pts: [V3(g.position.x, 0.4, 1.1), V3(p[0], p[1], WALL_Z + 0.01)], color: ['#ff3b30', '#34c759', '#2f7de1'][j], w: 0.012, op: 0.5, glow: false, arrow: false }); });
    rays.set(list);
    tcol = TARGETS.map((t) => sumAt(t.x, t.y));
    TARGETS.forEach((t, k) => { const ok = tcol[k].every((v, j) => v === t.want[j]); tLabs[k].set(`目標 ${k + 1}：要${t.name}色・現在${colorName(tcol[k])}${ok ? ' ✓' : ''}`); tLabs[k].el.classList.toggle('good', ok); });
  }
  function drawObjects() {
    const L = LIGHTS[state.light];
    stage.hemi.color.setRGB(...L); stage.hemi.groundColor.setRGB(L[0] * 0.3, L[1] * 0.3, L[2] * 0.3); stage.sun.color.setRGB(...L);
    OBJ.forEach((o) => { const seen = o.ideal.map((v, j) => v * L[j]); o.lab.set(`${o.name}：<b>${colorName(seen)}</b>`); });
    rays.set([]);
  }

  function solve() {
    const m = state.mode;
    prismG.visible = m === 'prism'; wallG.visible = m !== 'prism'; mixG.visible = m === 'mix'; objG.visible = m === 'object';
    ui.hide('i', m !== 'prism'); ui.hide('rgb', m !== 'mix'); ui.hide('light', m !== 'object');
    specLabs.forEach((l) => l.show(false)); tLabs.forEach((l) => l.show(m === 'mix')); OBJ.forEach((o) => o.lab.show(m === 'object'));
    if (m !== 'object') { stage.hemi.color.set(0xffffff); stage.sun.color.set(0xffffff); stage.hemi.groundColor.set(0xc5cfda); }
    if (roMode !== m) {
      roMode = m;
      ro = readouts(readoutsEl, m === 'prism'
        ? [{ id: 'nr', label: '紅光的折射率（700 nm）' }, { id: 'nv', label: '紫光的折射率（410 nm）' }, { id: 'dr', label: '紅光偏折', cls: 'em' }, { id: 'dv', label: '紫光偏折', cls: 'em' }, { id: 'sp', label: '紅光和紫光分開的角度', cls: 'wide' }]
        : m === 'mix'
          ? [{ id: 't1', label: '目標 1（要黃色）', cls: 'em' }, { id: 't2', label: '目標 2（要白色）', cls: 'em' }, { id: 'tip', label: '提示', cls: 'wide' }]
          : [{ id: 'L', label: '照明的光', cls: 'em' }, ...OBJ.map((o, k) => ({ id: `o${k}`, label: o.name }))]);
    }
    if (m === 'prism') {
      drawPrism();
      ro.set('nr', nOf(700).toFixed(3)); ro.set('nv', nOf(410).toFixed(3));
      ro.set('dr', out.dev.length ? `${out.dev[0].toFixed(1)}°` : '—'); ro.set('dv', out.dev.length ? `${out.dev[out.dev.length - 1].toFixed(1)}°` : '—');
      ro.set('sp', `${out.spread.toFixed(1)}°`);
    } else if (m === 'mix') {
      drawMix();
      ro.set('t1', `${colorName(tcol[0])}色`, colorName(tcol[0]) === '黃' ? 'ok' : ''); ro.set('t2', `${colorName(tcol[1])}色`, colorName(tcol[1]) === '白' ? 'ok' : '');
      ro.set('tip', '拖曳牆上的光斑。紅＋綠＝黃，紅＋綠＋藍＝白。');
    } else {
      drawObjects();
      ro.set('L', LNAME[state.light]);
      OBJ.forEach((o, k) => ro.set(`o${k}`, `看起來是${colorName(o.ideal.map((v, j) => v * LIGHTS[state.light][j]))}色`));
    }
  }
  function get() {
    const t = TARGETS.map((x) => sumAt(x.x, x.y));
    return { mode: state.mode, i: state.i, light: state.light, R: state.R, G: state.G, B: state.B, t1: colorName(t[0]), t2: colorName(t[1]) };
  }
  function set(p, user = false) {
    Object.assign(state, p);
    ui.show('mode', state.mode); ui.show('i', state.i); ui.show('light', state.light); ui.show('rgb', { R: state.R, G: state.G, B: state.B });
    solve(); ev.emit(get());
  }
  stage.onTheme(() => { if (state.mode === 'object') drawObjects(); });

  const VIEWS = {
    prism: [[0.3, 6.4, 6.6], [0.3, 0.1, 0.2]],
    close: [[0.8, 3.0, 3.6], [1.2, 0.3, 0.6]],
    wall: [[0, 2.0, 6.0], [0, 1.6, WALL_Z]],
    obj: [[0, 2.8, 6.0], [0, 0.6, -0.5]],
  };
  solve();
  return {
    stage, set, get, onChange: ev.on,
    view(name, dur) { const v = VIEWS[name]; if (v) stage.flyTo(v[0], v[1], dur ?? 1.1); },
    dispose() { spotGeo.dispose(); stage.dispose(); },
  };
}

export default {
  num: 6, slug: 'color', title: '色散與顏色', en: 'Dispersion & colour',
  short: '白光穿過三稜鏡分成七色；開關紅綠藍三盞燈混出各種顏色。',
  bigIdea: '白光是由許多顏色的光混合而成。不同顏色的光在玻璃中的折射率不同，穿過三稜鏡就分開了，這叫<strong>色散</strong>。我們看到物體的顏色，是物體<strong>反射</strong>進眼睛的色光。',
  goals: ['說明白光經三稜鏡色散成紅橙黃綠藍靛紫，紫光偏折最多', '知道色光三原色（紅、綠、藍）和混色的結果', '解釋物體在不同色光下為什麼會變色'],
  predict: {
    q: '舞台上只打<strong>紅光</strong>。一顆綠色的青椒在台上看起來是什麼顏色？',
    options: ['還是綠色', '黑色（很暗）', '紅色'],
    answer: 1,
    why: '<p>綠色的青椒只反射綠光，吸收其他顏色的光。紅光照在它上面，幾乎全被吸收，沒有光反射到眼睛裡，所以看起來是<strong>黑色</strong>（很暗）。</p><p>物體本身不「有」顏色，我們看到的顏色，是它反射回來的那部分光。</p>',
  },
  figure: {
    title: '三稜鏡、三盞色光燈、在色光下的物體',
    alt: '立體圖：三稜鏡模式中，一盞燈射出白光，穿過透明的三角形三稜鏡後分成紅、橙、黃、綠、藍、靛、紫七道光，打在白色屏幕上。色光混合模式中，深色牆上有紅、綠、藍三個圓形光斑，重疊處變成黃、青、洋紅和白色。物體的顏色模式中，紅蘋果、青椒、香蕉和白色馬克杯被不同顏色的光照亮。',
    legend: ['光源（白光燈或色光燈）', '三稜鏡（或深色牆）', '屏幕（或目標、物體）'],
    note: '三稜鏡用重火石玻璃 SF10 的折射率計算（紅光約 1.72、紫光約 1.77），各色光的偏折角是真的算出來的。色光混合模式可以拖曳牆上的光斑。',
    mount,
  },
  watch: [
    { text: '燈（1）射出一道白光，斜射進三稜鏡（2）。穿過兩個面時各折射一次，在屏幕（3）上排成<strong>紅、橙、黃、綠、藍、靛、紫</strong>，這叫<strong>色散</strong>。', set: { mode: 'prism', i: 50 }, view: 'prism' },
    { text: '靠近看：<strong>紫光偏折最多、紅光最少</strong>。因為玻璃對紫光的折射率比較大（紫光在玻璃中比較慢）。', set: { mode: 'prism', i: 50 }, view: 'close' },
    { text: '改變白光射入的角度，每種顏色的偏折角都會變，但順序永遠是紅在最外、紫在最內。彩虹也一樣：陽光在一顆顆小水滴裡折射、反射、再折射，色散成七彩。', set: { mode: 'prism', i: 65 }, view: 'prism' },
    { text: '色光混合：紅、綠、藍三盞燈照在深色牆上。<strong>紅＋綠＝黃</strong>、<strong>綠＋藍＝青</strong>、<strong>紅＋藍＝洋紅</strong>，三種一起<strong>＝白</strong>。', set: { mode: 'mix', R: true, G: true, B: true, rp: [-0.55, 1.4], gp: [0.55, 1.4], bp: [0, 2.3] }, view: 'wall' },
    { text: '紅、綠、藍叫做<strong>色光三原色</strong>，用它們就能混出幾乎所有顏色。手機和電視螢幕的每一個像素，都是由紅、綠、藍三個小發光點組成的。', set: { mode: 'mix', R: true, G: true, B: false, rp: [-0.55, 1.4], gp: [0.55, 1.4], bp: [0, 2.3] }, view: 'wall' },
    { text: '在紅光下：紅蘋果和白杯子反射紅光，看起來是紅的；青椒不反射紅光，變成<strong>黑色</strong>；黃色的香蕉反射紅光和綠光，在紅光下就只剩紅色。', set: { mode: 'object', light: 'red' }, view: 'obj' },
  ],
  tryIt: `
    <ul class="try-list">
      <li><p data-read>改變白光射入三稜鏡的角度，紅光和紫光分開的角度會變大還是變小？</p><button type="button" class="act" data-set='{"mode":"prism","i":35}'>射入角 35°</button><button type="button" class="act" data-set='{"mode":"prism","i":75}'>射入角 75°</button></li>
      <li><p data-read>色光混合：只開綠光和藍光，重疊的地方是什麼顏色？</p><button type="button" class="act" data-set='{"mode":"mix","R":false,"G":true,"B":true,"gp":[-0.5,1.6],"bp":[0.5,1.6]}'>綠＋藍</button><button type="button" class="act" data-set='{"mode":"mix","R":true,"G":false,"B":true,"rp":[-0.5,1.6],"bp":[0.5,1.6]}'>紅＋藍</button></li>
      <li><p data-read>物體的顏色：換成藍光，哪一個物體還看得到顏色？</p><button type="button" class="act" data-set='{"mode":"object","light":"blue"}'>藍光</button><button type="button" class="act" data-set='{"mode":"object","light":"green"}'>綠光</button></li>
    </ul>`,
  challenge: {
    text: '切換到「色光混合」，移動牆上的紅、綠、藍光斑，讓<strong>目標 1 是黃色、目標 2 是白色</strong>（兩個同時達成）。',
    check: (s) => s.mode === 'mix' && s.t1 === '黃' && s.t2 === '白',
    done: '紅光和綠光都要同時照到兩個目標，藍光只照到目標 2。黃 = 紅 + 綠，白 = 紅 + 綠 + 藍。',
  },
  body: `
    <h3>白光的色散</h3>
    <p data-read>1666 年，牛頓讓一道陽光穿過三稜鏡，在牆上看到一條七彩的光帶，叫做<strong>光譜</strong>。他再用第二個倒放的三稜鏡把彩色光合在一起，又變回白光，證明白光本來就是由各種顏色的光混合而成，不是三稜鏡「染」上去的。</p>
    <p data-read>不同顏色的光，<strong>波長</strong>不同：紅光約 700 nm，紫光約 400 nm（1 nm 是十億分之一公尺）。玻璃對波長短的紫光折射率比較大，所以紫光偏折最多、紅光最少。光從空氣進入玻璃再出來，各色光的方向分開，就是<strong>色散</strong>。</p>
    <table class="tbl"><thead><tr><th>顏色</th><th>波長（約）</th><th>本書三稜鏡的折射率</th></tr></thead><tbody>
      ${SPECTRUM.map((s) => `<tr><td><span class="swatch" style="background:${s.c}"></span>${s.name}</td><td>${s.nm} nm</td><td>${nOf(s.nm).toFixed(3)}</td></tr>`).join('')}
    </tbody></table>

    <h3>彩虹</h3>
    <p data-read>雨後背對太陽，陽光射進空中的小水滴，在水滴裡折射、在背面反射、出來時再折射，各色光以不同角度射出，紅光在外圈、紫光在內圈，就成了彩虹。所以彩虹總是出現在和太陽<strong>相反</strong>的方向；早上的彩虹在西邊，傍晚的在東邊。</p>

    <h3>色光三原色</h3>
    <p data-read>紅、綠、藍三種色光，用不同的亮度混合，可以混出幾乎所有我們看得到的顏色，所以叫<strong>色光三原色</strong>。色光越混越亮，三種一起變成白光。手機、電視、LED 看板和舞台燈光都用這個方法。</p>
    <div class="widget" data-widget="primaries"></div>
    <p data-read>顏料（印表機墨水、水彩）的三原色則是<strong>青、洋紅、黃</strong>。顏料是吸收（減去）某些色光，越混越暗，三種一起變成接近黑色。</p>

    <h3>物體的顏色</h3>
    <ul class="dot-list">
      <li data-read><strong>不透明物體</strong>的顏色，由它<strong>反射</strong>的色光決定：紅蘋果反射紅光、吸收其他色光；白紙反射所有色光；黑色物體幾乎吸收所有色光。</li>
      <li data-read><strong>透明物體</strong>的顏色，由它<strong>透過</strong>的色光決定：紅色玻璃紙只讓紅光通過。</li>
      <li data-read>物體在某種色光下，只能反射照到它的那部分光。所以在紅光下，綠色物體變黑、白色物體變紅。買衣服時在店裡的燈光下和在陽光下，顏色可能看起來不一樣。</li>
      <li data-read>夏天穿白衣服比較涼：白色反射大部分的光，黑色吸收大部分的光，轉成熱。</li>
    </ul>

    <div class="myths">
      <h4>常見迷思</h4>
      <div class="myth"><p class="wrong">三稜鏡把顏色加到白光上。</p><p class="right">白光本來就含有各種顏色，三稜鏡只是把它們分開；再用一個三稜鏡可以合回白光。</p></div>
      <div class="myth"><p class="wrong">紅光加綠光會變成咖啡色（像顏料一樣）。</p><p class="right">色光相加越混越亮，紅光加綠光是黃光。顏料混合才會越混越暗。</p></div>
      <div class="myth"><p class="wrong">綠色的葉子在任何光下都是綠的。</p><p class="right">葉子只反射綠光，在紅光或藍光下看起來是黑的。</p></div>
    </div>

    <div class="example">
      <h4>例題</h4>
      <p class="ex-q" data-read>（1）白光經三稜鏡色散，偏折最多的是哪一種色光？（2）在藍光下，一件白襯衫上的紅色字看起來是什麼顏色、襯衫是什麼顏色？（3）舞台上只開紅燈和藍燈，兩束光重疊的地方是什麼顏色？</p>
      <details><summary>看解答</summary>
        <ol class="ex-a"><li><strong>紫光</strong>，玻璃對它的折射率最大。</li><li>紅字不反射藍光，看起來是<strong>黑色</strong>；白襯衫反射藍光，看起來是<strong>藍色</strong>。</li><li>紅 + 藍 = <strong>洋紅色</strong>（紫紅色）。</li></ol>
      </details>
    </div>`,
  widgets: { primaries: (el) => { el.innerHTML = primariesSVG(); } },
  keywords: [
    { t: '色散', en: 'dispersion', d: '白光經過三稜鏡等，分成各種顏色的光的現象。' },
    { t: '光譜', en: 'spectrum', d: '色散後依序排列的彩色光帶：紅、橙、黃、綠、藍、靛、紫。' },
    { t: '三稜鏡', en: 'prism', d: '截面為三角形的透明玻璃，可以使光色散。' },
    { t: '波長', en: 'wavelength', d: '決定光的顏色；可見光約 400～700 nm，紅光最長、紫光最短。' },
    { t: '色光三原色', en: 'primary colours of light', d: '紅、綠、藍，混合可得到幾乎所有顏色的光。' },
    { t: '顏料三原色', en: 'primary colours of pigment', d: '青、洋紅、黃，越混越暗。' },
    { t: '單色光', en: 'monochromatic light', d: '只含一種顏色（一種波長）的光，例如雷射。' },
    { t: '可見光', en: 'visible light', d: '人眼看得到的光，是電磁波的一小部分。' },
  ],
  quiz: [
    { q: '白光經過三稜鏡後，偏折最少的是：', options: ['紫光', '綠光', '紅光', '藍光'], answer: 2, why: '玻璃對紅光的折射率最小，紅光偏折最少。' },
    { q: '紅色光和綠色光照在白牆上重疊，重疊處是：', options: ['咖啡色', '黃色', '白色', '黑色'], answer: 1, why: '色光相加：紅 + 綠 = 黃。' },
    { q: '在只有綠光的房間裡，一顆紅蘋果看起來是：', options: ['紅色', '綠色', '黃色', '黑色'], answer: 3, why: '紅蘋果只反射紅光，綠光被吸收，沒有光反射到眼睛，看起來是黑的。' },
    { q: '透過藍色玻璃紙看白光，看到的是藍色，因為藍色玻璃紙：', options: ['把白光染成藍色', '只讓藍光通過，吸收其他色光', '反射藍光', '把光折射'], answer: 1, why: '透明物體的顏色由它透過的色光決定。' },
    { q: '彩虹出現的原因主要是：', options: ['光在小水滴中的色散（折射和反射）', '光的直線傳播', '平面鏡成像', '光被雲擋住'], answer: 0, why: '陽光在水滴中折射、反射、再折射，各色光以不同角度射出而分開。' },
  ],
  summary: [
    '白光由各種顏色的光組成，經三稜鏡色散成紅、橙、黃、綠、藍、靛、紫。',
    '玻璃對紫光的折射率最大、紫光偏折最多；紅光偏折最少。彩虹是水滴造成的色散。',
    '色光三原色是紅、綠、藍：紅＋綠＝黃、綠＋藍＝青、紅＋藍＝洋紅、三者＝白。',
    '不透明物體的顏色由反射的色光決定，透明物體由透過的色光決定。',
    '物體只能反射照到它的光：在紅光下，綠色物體看起來是黑色。',
  ],
};
