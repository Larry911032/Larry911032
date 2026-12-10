// 第 5 課 眼睛與視力矯正：眼球剖面、調節、近視與遠視、眼鏡
import { Stage, THREE, V3, Rays, solid, rbox, cyl, rimMat, lensGeometry, makeLens, pal, clamp } from '../three-kit.js';
import { controls, readouts, emitter, numTags } from './rig.js';
import { glassesCalc } from '../widgets.js';

// 簡化眼（真實單位 mm、屈光度 D）：角膜和水晶體合成一片薄透鏡，放鬆時 60 D
const P0 = 60, G = 12, NEAR = 250;
const L0 = 1000 / P0;                                    // 正常眼：透鏡到視網膜 16.7 mm
const EYES = {
  normal: { name: '正常眼', L: L0 },
  myopia: { name: '近視眼（需要 −2.50 D）', L: 1000 / (P0 - 1000 / (400 + G)) },   // 遠點在眼前 41.2 cm
  hyper: { name: '遠視眼（需要 +2.00 D）', L: 1000 / (P0 + 1000 / (500 - G)) },     // 眼球比較短
};
const S = 0.12, K = 5, YE = 1.75;  // 立體圖比例（每 mm 0.12 格）、焦點偏差放大倍數、眼睛高度

// 近軸光線追跡：從眼鏡（或眼睛）前面出發，回傳透鏡上的高度和焦點位置
export function focusOf(eye, obj, A, g) {
  const P = P0 + A;
  const trace = (h) => {
    let y = h, a = obj === 'far' ? 0 : h / (NEAR - G);
    a -= (y * g) / 1000;               // 眼鏡
    y += a * G;                        // 走到眼睛
    a -= (y * P) / 1000;               // 眼睛（角膜＋水晶體）
    return { yEye: y, a, z: -y / a };  // z：交到主軸的位置（透鏡後幾 mm）
  };
  const m = trace(1.8);
  const L = EYES[eye].L;
  return { z: m.z, L, err: m.z - L, spot: Math.abs((2 * m.yEye * (m.z - L)) / m.z), trace };
}

function mount({ stageEl, controlsEl, readoutsEl }) {
  const stage = new Stage(stageEl, { camera: [-1.5, 7.4, 7.6], target: [-1.5, 1.2, 0], fov: 32 });
  const rays = new Rays(stage);
  const ev = emitter();
  const state = { eye: 'normal', obj: 'far', A: 0, g: 0 };
  let res = null;
  const X = (mm) => mm * S;
  const drawLen = (L) => L0 + K * (L - L0);

  // 眼球：下半部是實心的剖面，上半部是透明的殼
  const eyeG = new THREE.Group(); eyeG.position.y = YE; stage.add(eyeG);
  const R = 12 * S;
  const lower = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: pal().sclera, roughness: 0.7, side: THREE.DoubleSide }));
  stage.onTheme((p) => lower.material.color.set(p.sclera));
  eyeG.add(lower);
  const upper = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), rimMat('sclera', { fill: 0.05, rim: 0.28 }));
  upper.renderOrder = 4; eyeG.add(upper);
  const cut = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: pal().vitreous }));
  stage.onTheme((p) => cut.material.color.set(p.vitreous));
  cut.position.y = -0.004; eyeG.add(cut);
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: pal().sclera }));
  rim.position.y = 0.0; eyeG.add(rim);
  const retinaMat = new THREE.MeshBasicMaterial({ color: pal().retina }); stage.onTheme((p) => retinaMat.color.set(p.retina));
  let retina = null;
  const nerve = cyl(0.1, 0.6, 'retina', { seg: 16 }); nerve.rotation.z = Math.PI / 2; eyeG.add(nerve);
  const cornea = new THREE.Mesh(new THREE.SphereGeometry(7.8 * S, 32, 16, 0, Math.PI * 2, 0, 0.75), rimMat('glass', { fill: 0.18, rim: 0.4 }));
  cornea.rotation.z = Math.PI / 2; cornea.renderOrder = 4; eyeG.add(cornea);
  const irisMat = new THREE.MeshStandardMaterial({ color: pal().iris, roughness: 0.6 }); stage.onTheme((p) => irisMat.color.set(p.iris));
  [-1, 1].forEach((sd) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, X(3.6)), irisMat); b.position.set(X(-0.7), -0.1, sd * X(4.3)); eyeG.add(b); });
  const lensMesh = new THREE.Mesh(lensGeometry(4.4 * S, 'convex', 0.55), rimMat('glass', { fill: 0.45, rim: 0.4 }));
  lensMesh.renderOrder = 5; eyeG.add(lensMesh);
  const muscles = [-1, 1].map((sd) => { const m = solid(rbox(0.12, 0.12, 0.22, 0.04), 'red', { hull: 0.006 }); m.position.set(0, -0.04, sd * X(6.2)); eyeG.add(m); return m; });

  const stand = cyl(0.05, YE - 1.4, 'metal', { hull: 0.008, seg: 12 }); stand.position.set(X(8), (YE - 1.4) / 2 + 0.03, 0); stage.add(stand);
  const standFoot = solid(rbox(0.6, 0.06, 0.5, 0.02), 'body2'); standFoot.position.set(X(8), 0.03, 0); stage.add(standFoot);
  // 眼鏡
  const glasses = makeLens({ r: 0.95, y: 0, kind: 'concave', thick: 0.3, stand: false });
  glasses.group.position.set(X(-G), YE, 0); stage.add(glasses.group);
  // 物體：遠處的樹、近處的書
  const tree = new THREE.Group(); stage.add(tree); tree.position.set(-5.1, 0, 0);
  const trunk = cyl(0.08, 1.4, 'trunk', { seg: 10 }); trunk.position.y = 0.7; tree.add(trunk);
  const crown = solid(new THREE.IcosahedronGeometry(0.55, 1), 'leaf'); crown.position.y = 1.65; tree.add(crown);
  const book = new THREE.Group(); stage.add(book);
  const bookBody = solid(rbox(0.1, 0.7, 0.55, 0.02), 'red'); bookBody.position.y = YE; book.add(bookBody);
  const bookStand = cyl(0.03, YE - 0.45, 'metal', { hull: 0.006, seg: 10 }); bookStand.position.y = (YE - 0.45) / 2; book.add(bookStand);
  const bookFoot = solid(rbox(0.36, 0.05, 0.3, 0.02), 'body2'); bookFoot.position.y = 0.025; book.add(bookFoot);
  book.position.set(-3.4, 0, 0);
  const spot = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0xffd25e, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
  spot.rotation.y = Math.PI / 2; spot.renderOrder = 8; stage.add(spot);

  const lab = {
    obj: stage.addLabel('', () => (state.obj === 'far' ? V3(-5.1, 2.5, 0) : V3(-3.4, YE + 0.6, 0)), { cls: 'chip small' }),
    focus: stage.addLabel('', () => V3(focusX(), YE + 0.32, 0), { cls: 'chip small' }),
    retina: stage.addLabel('視網膜', () => V3(X(drawLen(EYES[state.eye].L)) + 0.1, YE + 0.05, -1.0), { cls: 'chip small' }),
    lens: stage.addLabel('', () => V3(0, YE + 0.75, 0), { cls: 'chip small' }),
    g: stage.addLabel('', () => V3(X(-G), YE + 1.05, 0), { cls: 'chip small' }),
  };
  function focusX() { return res ? X(L0 + K * (res.z - L0)) : 0; }
  numTags(stage, [V3(X(-4), YE + 0.35, -1.0), () => V3(0, YE + 0.4, -0.45), () => V3(X(drawLen(EYES[state.eye].L)), YE + 0.35, 0.75), () => V3(X(-G), YE + 0.8, -0.7)]);

  const ui = controls(controlsEl, [
    { type: 'seg', id: 'eye', label: '眼睛', value: 'normal', options: [{ value: 'normal', label: '正常' }, { value: 'myopia', label: '近視' }, { value: 'hyper', label: '遠視' }] },
    { type: 'seg', id: 'obj', label: '看', value: 'far', options: [{ value: 'far', label: '遠處的樹' }, { value: 'near', label: '25 cm 的書' }] },
    { type: 'range', id: 'A', label: '水晶體變厚（調節）', min: 0, max: 4, step: 0.25, value: 0, fmt: (v) => `+${(+v).toFixed(2)} D` },
    { type: 'range', id: 'g', label: '眼鏡', min: -5, max: 5, step: 0.25, value: 0, fmt: (v) => (+v === 0 ? '不戴' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)} D（${v > 0 ? '凸透鏡' : '凹透鏡'}，${v > 0 ? '遠視' : '近視'} ${Math.round(Math.abs(v) * 100)} 度）`) },
  ]);
  ['eye', 'obj', 'A', 'g'].forEach((k) => ui.on(k, (v) => set({ [k]: v }, true)));
  const ro = readouts(readoutsEl, [
    { id: 'p', label: '眼睛的屈光度（放鬆 60 D ＋ 調節）' }, { id: 'f', label: '焦點在哪裡', cls: 'em' },
    { id: 'blur', label: '視網膜上的光斑' }, { id: 'ok', label: '看得清楚嗎', cls: 'em' },
  ]);

  let shownL = -1;
  function buildEye(L) {
    const Ld = drawLen(L);
    const front = -4.2, back = Ld + 0.6;            // 角膜頂點到視網膜外側（mm）
    const a = X((back - front) / 2), cx = X((back + front) / 2);
    [lower, upper, cut, rim].forEach((m) => { m.scale.set(a, m === cut || m === rim ? 1 : R, R); m.position.x = cx; });
    cut.scale.set(a, 1, R); rim.scale.set(a, 1, R);
    nerve.position.set(cx + a + 0.22, -0.25, 0.12);
    cornea.position.set(X(front) + 7.8 * S - 0.02, 0, 0);
    // 視網膜：剖面後方的紅色弧線
    if (retina) { eyeG.remove(retina); retina.geometry.dispose(); }
    const pts = [];
    for (let i = 0; i <= 40; i++) { const t = -1.1 + (2.2 * i) / 40; pts.push(V3(cx + (a - 0.03) * Math.cos(t), 0.012, (R - 0.03) * Math.sin(t))); }
    retina = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.035, 6), retinaMat); eyeG.add(retina);
  }

  function solve() {
    const E = EYES[state.eye];
    if (shownL !== E.L) { buildEye(E.L); shownL = E.L; }
    res = focusOf(state.eye, state.obj, state.A, state.g);
    lensMesh.geometry.dispose(); lensMesh.geometry = lensGeometry(4.4 * S, 'convex', 0.42 + state.A * 0.07);
    muscles.forEach((m, i) => { m.position.z = (i ? 1 : -1) * X(6.2 - state.A * 0.25); });
    glasses.group.visible = state.g !== 0;
    if (state.g !== 0) glasses.setShape(state.g > 0 ? 'convex' : 'concave', 0.18 + Math.abs(state.g) * 0.05);
    tree.visible = state.obj === 'far'; book.visible = state.obj === 'near';

    // 畫光線（高度用真實 mm × S；眼睛裡的焦點偏差放大 K 倍）
    const Ld = X(drawLen(E.L)), xf = focusX();
    const list = [];
    const hs = [-1.8, -0.9, 0.9, 1.8];
    for (const h of hs) {
      const tr = res.trace(h);
      const zEye = X(tr.yEye);
      const zG = X(h);
      const start = state.obj === 'far' ? V3(-4.6, YE, zG) : V3(-3.34, YE, 0);
      const pts = [start];
      if (state.g !== 0) pts.push(V3(X(-G), YE, zG));
      pts.push(V3(0, YE, zEye));
      // 從透鏡往焦點畫，直到視網膜
      const dir = V3(xf, YE, 0).sub(V3(0, YE, zEye));
      const k = (Ld - 0) / dir.x;
      pts.push(V3(0, YE, zEye).addScaledVector(dir, Math.min(k, 3)));
      list.push({ pts, color: 'ray', w: 0.016, flow: true, arrow: false });
    }
    rays.set(list);
    // 視網膜上的光斑
    const spotR = Math.max(0.035, Math.abs(X(1.8) * (Ld - xf) / xf));
    spot.scale.setScalar(spotR); spot.position.set(Ld - 0.02, YE + 0.02, 0); spot.rotation.set(-Math.PI / 2, 0, 0);
    const sharp = Math.abs(res.err) < 0.03;
    spot.material.color.set(sharp ? 0x4fd08a : 0xffb321);

    const ahead = res.err < 0;
    lab.obj.set(state.obj === 'far' ? '遠處的樹（光幾乎平行）' : '25 cm 的書（圖中距離不按比例）');
    lab.focus.set(sharp ? '焦點剛好在視網膜上' : ahead ? '焦點在視網膜前' : '焦點在視網膜後');
    lab.lens.set(`水晶體 ${state.A > 0 ? '變厚' : '放鬆'}`);
    lab.g.set(state.g > 0 ? '凸透鏡眼鏡' : '凹透鏡眼鏡'); lab.g.show(state.g !== 0);
    lab.focus.show(isFinite(res.z) && res.z > 0 && focusX() < Ld + 2.2);

    ro.set('p', `${(P0 + state.A).toFixed(2)} D`);
    ro.set('f', sharp ? '剛好在視網膜上' : `視網膜${ahead ? '前' : '後'} ${Math.abs(res.err).toFixed(2)} mm`, sharp ? 'ok' : '');
    ro.set('blur', `直徑約 ${(res.spot).toFixed(2)} mm`);
    ro.set('ok', sharp ? '清楚' : res.spot < 0.06 ? '有一點模糊' : '模糊', sharp ? 'ok' : 'bad');
  }
  function get() { return { ...state, err: res.err, sharp: Math.abs(res.err) < 0.03 }; }
  function set(p, user = false) {
    Object.assign(state, p);
    ['eye', 'obj', 'A', 'g'].forEach((k) => ui.show(k, state[k]));
    solve(); ev.emit(get());
  }

  const VIEWS = {
    all: [[-1.5, 7.4, 7.6], [-1.5, 1.2, 0]],
    eye: [[0.9, 4.6, 3.4], [0.9, 1.6, 0]],
    retina: [[2.0, 3.9, 2.2], [1.8, 1.7, 0]],
    front: [[-3.0, 4.0, 4.0], [-1.4, 1.6, 0]],
  };
  solve();
  return {
    stage, set, get, onChange: ev.on,
    view(name, dur) { const v = VIEWS[name]; if (v) stage.flyTo(v[0], v[1], dur ?? 1.1); },
    dispose() { if (retina) retina.geometry.dispose(); stage.dispose(); },
  };
}

export default {
  num: 5, slug: 'eye', title: '眼睛與視力矯正', en: 'The eye & correcting vision',
  short: '調整水晶體看遠看近；幫近視眼和遠視眼選對眼鏡。',
  bigIdea: '眼睛像一台照相機：角膜和水晶體是<strong>凸透鏡</strong>，在視網膜上形成倒立縮小的實像。看遠看近時，水晶體改變厚度來對焦。近視的焦點落在視網膜<strong>前面</strong>，用<strong>凹透鏡</strong>矯正；遠視落在<strong>後面</strong>，用<strong>凸透鏡</strong>矯正。',
  goals: ['說出眼睛各部分的功能，以及眼睛和照相機的對應', '解釋調節：看近物時水晶體變厚、焦距變短', '分辨近視和遠視，選出矯正的鏡片'],
  predict: {
    q: '近視的人不戴眼鏡看遠處的招牌，覺得模糊。從招牌來的光，聚焦在哪裡？',
    options: ['視網膜的前面', '視網膜的後面', '剛好在視網膜上，只是像太小'],
    answer: 0,
    why: '<p>近視眼的眼球通常太長（或角膜、水晶體太凸），遠處來的光太早會聚，焦點落在視網膜<strong>前面</strong>，到了視網膜已經散開成一團光斑，所以模糊。</p><p>要讓光晚一點會聚，就在眼前放一片<strong>凹透鏡</strong>，先讓光散開一點。</p>',
  },
  figure: {
    title: '眼球剖面和眼鏡',
    alt: '立體圖：一個切開一半的大眼球，切面朝上。前面是透明的角膜和虹膜，中間是透明的水晶體，兩側有紅色的睫狀肌，後面一圈紅色的線是視網膜。左邊有一棵樹或一本書，橘色光線穿過眼鏡和水晶體，聚焦在視網膜上或前後，視網膜上的光斑顯示清楚（綠色）或模糊（橘色）。',
    legend: ['角膜（和水晶體一起當凸透鏡）', '水晶體', '視網膜（像落在這裡）', '眼鏡'],
    note: '眼球放大很多倍。為了看得清楚，焦點偏離視網膜的距離、近視和遠視眼球長度的差別都放大了 5 倍；書的距離也不按比例。',
    mount,
  },
  watch: [
    { text: '正常的眼睛看遠處：角膜（1）和水晶體（2）一起把光會聚，<strong>剛好聚焦在視網膜（3）上</strong>，視網膜上是一個清楚的小光點（綠色）。', set: { eye: 'normal', obj: 'far', A: 0, g: 0 }, view: 'all' },
    { text: '改看 25 cm 的書，水晶體還是放鬆的：近處的光散得比較開，<strong>焦點跑到視網膜後面</strong>，光斑變大，看起來模糊。', set: { eye: 'normal', obj: 'near', A: 0, g: 0 }, view: 'eye' },
    { text: '睫狀肌收縮，水晶體<strong>變厚</strong>，焦距變短，偏折光的能力變強，焦點拉回視網膜上。這叫<strong>調節</strong>。長時間看近處，睫狀肌一直用力，眼睛就會疲勞。', set: { eye: 'normal', obj: 'near', A: 4, g: 0 }, view: 'eye' },
    { text: '近視眼看遠處：眼球比較長，光在<strong>視網膜前面</strong>就會聚了，到了視網膜已經散開。水晶體再怎麼調節，只會讓焦點更往前，沒有用。', set: { eye: 'myopia', obj: 'far', A: 0, g: 0 }, view: 'retina' },
    { text: '戴一片<strong>凹透鏡</strong>（4），讓光先散開一點，焦點就往後移。−1.00 D 還不夠，焦點仍在視網膜前。度數要剛好，太深反而讓眼睛一直用力調節。', set: { eye: 'myopia', obj: 'far', A: 0, g: -1 }, view: 'retina' },
    { text: '遠視眼看近處：眼球比較短，即使水晶體調到最厚，焦點還是在視網膜後面。戴<strong>凸透鏡</strong>先幫忙會聚，就看清楚了。', set: { eye: 'hyper', obj: 'near', A: 4, g: 2.25 }, view: 'retina' },
  ],
  tryIt: `
    <ul class="try-list">
      <li><p data-read>正常的眼睛看 25 cm 的書，水晶體至少要調節多少，才看得清楚？</p><button type="button" class="act" data-set='{"eye":"normal","obj":"near","A":2,"g":0}'>調節 +2 D</button><button type="button" class="act" data-set='{"eye":"normal","obj":"near","A":4,"g":0}'>調節 +4 D</button></li>
      <li><p data-read>近視眼看近處的書，不戴眼鏡看得清楚嗎？為什麼近視的人看書常常拿下眼鏡？</p><button type="button" class="act" data-set='{"eye":"myopia","obj":"near","A":1.5,"g":0}'>近視眼看書</button></li>
      <li><p data-read>遠視眼看遠處的樹：只靠調節可以看清楚嗎？</p><button type="button" class="act" data-set='{"eye":"hyper","obj":"far","A":0,"g":0}'>不調節</button><button type="button" class="act" data-set='{"eye":"hyper","obj":"far","A":2,"g":0}'>調節 +2 D</button></li>
    </ul>`,
  challenge: {
    text: '切換到<strong>近視</strong>眼，看<strong>遠處的樹</strong>，水晶體保持放鬆（調節 0）。選一副度數剛好的眼鏡，讓光<strong>剛好聚焦在視網膜上</strong>。',
    check: (s) => s.eye === 'myopia' && s.obj === 'far' && s.A === 0 && s.g !== 0 && s.sharp,
    done: '這隻近視眼要 −2.50 D 的凹透鏡，也就是一般說的「近視 250 度」。凹透鏡讓平行光先散開，好像從眼睛看得清楚的最遠點射過來。',
  },
  body: `
    <h3>眼睛的構造</h3>
    <table class="tbl"><thead><tr><th>部位</th><th>功能</th><th>照相機裡的對應</th></tr></thead><tbody>
      <tr><td>角膜</td><td>透明的外殼，負責大部分的折射</td><td>鏡頭</td></tr>
      <tr><td>虹膜、瞳孔</td><td>虹膜改變瞳孔大小，控制進光量</td><td>光圈</td></tr>
      <tr><td>水晶體</td><td>有彈性的凸透鏡，改變厚度來對焦</td><td>對焦鏡片</td></tr>
      <tr><td>睫狀肌</td><td>拉緊或放鬆，改變水晶體的厚度</td><td>對焦馬達</td></tr>
      <tr><td>視網膜</td><td>感光細胞把光變成神經訊號</td><td>感光元件（底片）</td></tr>
      <tr><td>視神經</td><td>把訊號送到大腦</td><td>傳輸線</td></tr>
    </tbody></table>
    <p data-read>遠處的物體在眼睛的 2F 外，所以視網膜上的像是<strong>倒立、縮小的實像</strong>。大腦會把它「轉正」，我們不會覺得世界是倒的。</p>

    <h3>調節：看遠看近</h3>
    <p data-read>看遠處時，睫狀肌放鬆，水晶體被拉薄，焦距較長；看近處時，睫狀肌收縮，水晶體變厚、變凸，焦距變短，把近處的光也聚焦在視網膜上。眼睛能看清楚的最近距離叫<strong>近點</strong>，年輕人約 10～25 cm；最遠距離叫<strong>遠點</strong>，正常眼在無限遠。</p>
    <p data-read>透鏡偏折光的能力用<strong>屈光度（D）</strong>表示：屈光度 = 1 ÷ 焦距（公尺）。焦距 0.5 m 的凸透鏡是 +2 D，凹透鏡取負號。台灣常說的「近視 300 度」就是 −3.00 D。</p>
    <div class="widget" data-widget="glasses"></div>

    <h3>近視和遠視</h3>
    <table class="tbl"><thead><tr><th></th><th>近視</th><th>遠視</th></tr></thead><tbody>
      <tr><td>原因</td><td>眼球太長，或角膜、水晶體太凸</td><td>眼球太短，或角膜、水晶體太平</td></tr>
      <tr><td>遠處的光聚焦在</td><td>視網膜前面</td><td>視網膜後面</td></tr>
      <tr><td>看不清楚的</td><td>遠處</td><td>近處（嚴重時遠處也是）</td></tr>
      <tr><td>矯正鏡片</td><td>凹透鏡（負度數）</td><td>凸透鏡（正度數）</td></tr>
    </tbody></table>
    <ul class="dot-list">
      <li data-read><strong>老花眼</strong>：年紀大了水晶體變硬，調節能力變差，看不清近處，要戴凸透鏡的「老花眼鏡」看書。</li>
      <li data-read><strong>散光</strong>：角膜各方向的彎曲程度不同，橫線和直線無法同時對焦，要用特殊的柱面鏡片矯正。</li>
      <li data-read>保護眼睛：用眼 30 分鐘休息 10 分鐘、多到戶外活動、看書時保持適當距離，都能減少睫狀肌長時間緊繃。</li>
    </ul>

    <div class="myths">
      <h4>常見迷思</h4>
      <div class="myth"><p class="wrong">近視是因為眼睛的光聚焦得不夠。</p><p class="right">近視是聚焦得「太強、太早」，焦點在視網膜前，所以用讓光發散的凹透鏡。</p></div>
      <div class="myth"><p class="wrong">遠視就是「看得比較遠」的好眼睛。</p><p class="right">遠視的焦點在視網膜後面，看近處特別吃力，嚴重時看遠處也模糊。</p></div>
      <div class="myth"><p class="wrong">視網膜上的像是正立的。</p><p class="right">是倒立縮小的實像，大腦再把它解讀成正立。</p></div>
    </div>

    <div class="example">
      <h4>例題</h4>
      <p class="ex-q" data-read>（1）一副眼鏡是 −4.00 D，它是凸透鏡還是凹透鏡？焦距多少？矯正的是近視還是遠視？（2）老花眼鏡的焦距是 40 cm，屈光度是多少？</p>
      <details><summary>看解答</summary>
        <ol class="ex-a"><li>負號表示<strong>凹透鏡</strong>，焦距 = 1 ÷ 4 = 0.25 m = <strong>25 cm</strong>，矯正<strong>近視</strong>（近視 400 度）。</li><li>屈光度 = 1 ÷ 0.4 m = <strong>+2.5 D</strong>（老花 250 度）。</li></ol>
      </details>
    </div>`,
  widgets: { glasses: (el) => glassesCalc(el) },
  keywords: [
    { t: '角膜', en: 'cornea', d: '眼球前方透明的外殼，負責大部分的折射。' },
    { t: '水晶體', en: 'lens (of the eye)', d: '有彈性的凸透鏡，可以改變厚度來對焦。' },
    { t: '睫狀肌', en: 'ciliary muscle', d: '改變水晶體厚度的肌肉。' },
    { t: '視網膜', en: 'retina', d: '眼球後方的感光層，像落在這裡。' },
    { t: '瞳孔', en: 'pupil', d: '虹膜中間的開口，控制進入眼睛的光量。' },
    { t: '調節', en: 'accommodation', d: '改變水晶體厚度，讓遠近不同的物體都聚焦在視網膜上。' },
    { t: '近視', en: 'short sight (myopia)', d: '遠處的光聚焦在視網膜前，用凹透鏡矯正。' },
    { t: '遠視', en: 'long sight (hyperopia)', d: '光聚焦在視網膜後，用凸透鏡矯正。' },
    { t: '屈光度', en: 'dioptre, D', d: '透鏡偏折光的能力，= 1 ÷ 焦距（m）；100 度 = 1 D。' },
  ],
  quiz: [
    { q: '眼睛裡負責改變焦距、讓我們看清遠近物體的是：', options: ['視網膜', '水晶體', '瞳孔', '視神經'], answer: 1, why: '睫狀肌改變水晶體的厚度，改變焦距。' },
    { q: '視網膜上的像是：', options: ['正立縮小的實像', '倒立縮小的實像', '正立放大的虛像', '倒立放大的實像'], answer: 1, why: '物體在眼睛的 2F 外，形成倒立縮小的實像。' },
    { q: '近視眼要戴哪一種鏡片？', options: ['凸透鏡', '凹透鏡', '平面鏡', '三稜鏡'], answer: 1, why: '近視的焦點在視網膜前，用凹透鏡讓光先發散，焦點後移。' },
    { q: '從看遠處改成看書，睫狀肌和水晶體會：', options: ['睫狀肌放鬆，水晶體變薄', '睫狀肌收縮，水晶體變厚', '瞳孔變大，水晶體不變', '水晶體往前移動'], answer: 1, why: '看近物需要更強的偏折，睫狀肌收縮使水晶體變厚、焦距變短。' },
    { q: '「近視 200 度」的眼鏡，屈光度和焦距是：', options: ['+2 D，50 cm', '−2 D，50 cm', '−200 D，0.5 cm', '−2 D，2 m'], answer: 1, why: '200 度 = 2 D，近視為負；焦距 = 1 ÷ 2 = 0.5 m = 50 cm。' },
  ],
  summary: [
    '眼睛像照相機：角膜和水晶體是凸透鏡，在視網膜上形成倒立縮小的實像。',
    '調節：看近物時睫狀肌收縮、水晶體變厚、焦距變短。',
    '近視：焦點在視網膜前，看不清遠處，用凹透鏡矯正。',
    '遠視：焦點在視網膜後，看不清近處，用凸透鏡矯正；老花眼也用凸透鏡。',
    '屈光度 = 1 ÷ 焦距（m），台灣說的 100 度 = 1 D；凹透鏡為負、凸透鏡為正。',
  ],
};
