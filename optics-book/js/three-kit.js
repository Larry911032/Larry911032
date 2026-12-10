// 光學立體圖工具組：舞台、墨線風格、紙面、標籤，加上光線、鏡子、透鏡、雷射筆、燭火等光學元件
// （由《電學立體書》的 three-kit.js 複製後擴充）
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export { THREE };
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------------- 主題（白天：方格筆記紙；夜間：藍晒圖） ---------------- */
const PALETTES = {
  light: {
    paper: '#f7f9f6', gridMinor: '#e1e8ef', gridMajor: '#c3d1e2',
    ink: '#1d2b3a', body: '#f3f1ea', body2: '#d7dee7', dark: '#3b4757', metal: '#b9c1cb',
    glass: '#bfe0ee', water: '#9fd0f0', mirror: '#dfe8f0', mirrorBack: '#58616d', red: '#cf4436', black: '#2b3038', wood: '#dcc8a6',
    glow: '#ffbf2e', hot: '#fff1b8', sky: '#ffffff', groundLight: '#c5cfda', danger: '#e0352b', safe: '#2f8a57',
    ray: '#e8890c', laser: '#e3261b', guide: '#3d5a80', wax: '#f4ead3', flame: '#ffb321', screen: '#fbfaf4', target: '#2f8a57',
    shadow: '#2b3440', penumbra: '#8b95a3', room: '#1b2330', skin: '#f0c9a8', iris: '#5a7d4f', retina: '#d0555a', sclera: '#f6f3ee', vitreous: '#d9ecf6',
    plastic: '#f6f4ee', leaf: '#4f9a4a', trunk: '#8a6a45',
  },
  dark: {
    paper: '#0f2a4a', gridMinor: '#163a63', gridMajor: '#22507f',
    ink: '#d9e7f7', body: '#1b3b62', body2: '#264c78', dark: '#0d213b', metal: '#5d7ea6',
    glass: '#88aedb', water: '#3f79b8', mirror: '#9fb9d6', mirrorBack: '#0b1a2e', red: '#ff7266', black: '#0b1728', wood: '#3c5d84',
    glow: '#ffc94f', hot: '#fff3c8', sky: '#cfe2ff', groundLight: '#1c3a5f', danger: '#ff5a4e', safe: '#5fd08a',
    ray: '#ffd25e', laser: '#ff4d42', guide: '#9cc2ff', wax: '#e9dcc0', flame: '#ffc94f', screen: '#d7e4f2', target: '#5fd08a',
    shadow: '#061424', penumbra: '#3f5d80', room: '#08111d', skin: '#d9b08e', iris: '#7fae6c', retina: '#ff7a7f', sclera: '#cfdced', vitreous: '#24507e',
    plastic: '#24476f', leaf: '#5fb05a', trunk: '#9a7a55',
  },
};

export function isDark() {
  const t = document.documentElement.getAttribute('data-theme');
  if (t === 'dark') return true;
  if (t === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}
let PAL = isDark() ? PALETTES.dark : PALETTES.light;
export const pal = () => PAL;

const themeHooks = new Set();
function addThemeHook(fn) { themeHooks.add(fn); fn(PAL); return fn; }
function refreshTheme() {
  const next = isDark() ? PALETTES.dark : PALETTES.light;
  if (next === PAL) return;
  PAL = next;
  themeHooks.forEach((f) => f(PAL));
}
new MutationObserver(refreshTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refreshTheme);

/* ---------------- 共用材質 ---------------- */
const matCache = new Map();
function shared(key, make) {
  if (!matCache.has(key)) { const m = make(); m.userData.shared = true; matCache.set(key, m); }
  return matCache.get(key);
}
export function surf(role, { rough = 0.82 } = {}) {
  return shared(`s:${role}:${rough}`, () => {
    const m = new THREE.MeshStandardMaterial({ color: PAL[role], roughness: rough, metalness: 0 });
    addThemeHook((p) => m.color.set(p[role]));
    return m;
  });
}
export function basic(role) {
  return shared(`b:${role}`, () => {
    const m = new THREE.MeshBasicMaterial({ color: PAL[role] });
    addThemeHook((p) => m.color.set(p[role]));
    return m;
  });
}
function lineMat() {
  return shared('line', () => {
    const m = new THREE.LineBasicMaterial({ color: PAL.ink, transparent: true, opacity: 0.85 });
    addThemeHook((p) => m.color.set(p.ink));
    return m;
  });
}
function hullMat(w) {
  const key = w.toFixed(4);
  return shared(`h:${key}`, () => {
    const m = new THREE.MeshBasicMaterial({ color: PAL.ink, side: THREE.BackSide });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  transformed += normal * ${key};`);
    };
    m.customProgramCacheKey = () => `hull${key}`;
    addThemeHook((p) => m.color.set(p.ink));
    return m;
  });
}
// 透明物體（玻璃、導線外皮）用「邊緣描線」著色器：中間透明、輪廓變成墨線
export function rimMat(fillRole, { fill = 0.16, rim = 0.4, inkRole = 'ink' } = {}) {
  return shared(`r:${fillRole}:${fill}:${rim}:${inkRole}`, () => {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uFill: { value: new THREE.Color(PAL[fillRole]) }, uInk: { value: new THREE.Color(PAL[inkRole]) }, uA: { value: fill }, uRim: { value: rim } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uFill; uniform vec3 uInk; uniform float uA; uniform float uRim; varying vec3 vN; varying vec3 vV;
        void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          float r = smoothstep(1.0 - uRim, 1.0 - uRim*0.3, f);
          gl_FragColor = vec4(mix(uFill, uInk, r), mix(uA, 0.95, r));
          #include <colorspace_fragment>
        }`,
    });
    addThemeHook((p) => { m.uniforms.uFill.value.set(p[fillRole]); m.uniforms.uInk.value.set(p[inkRole]); });
    return m;
  });
}

/* ---------------- 墨線輪廓 ---------------- */
const noRay = () => {};
export function ink(mesh, { hull = 0.014, edges = 40 } = {}) {
  if (hull) {
    const h = new THREE.Mesh(mesh.geometry, hullMat(hull));
    h.raycast = noRay; h.castShadow = false; h.receiveShadow = false;
    mesh.add(h);
  }
  if (edges) {
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, edges), lineMat());
    e.raycast = noRay;
    mesh.add(e);
  }
  return mesh;
}
export function rbox(w, h, d, r = 0.04) { return new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)); }
export function solid(geo, role, opts = {}) {
  const m = new THREE.Mesh(geo, opts.material || surf(role, opts));
  m.castShadow = opts.shadow !== false; m.receiveShadow = true;
  return ink(m, opts);
}
export function cyl(r, h, role, opts = {}) { return solid(new THREE.CylinderGeometry(r, opts.r2 ?? r, h, opts.seg ?? 24), role, opts); }

/* ---------------- 貼圖 ---------------- */
let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace; glowTex.userData.shared = true;
  return glowTex;
}
export function textSprite(text, { color = '#ffffff', bg = null, size = 0.26, weight = 800 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.fill(); }
  x.fillStyle = color; x.font = `${weight} 92px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.scale.set(size, size, 1); s.raycast = noRay;
  return s;
}

function drawPaper(canvas, p, size) {
  const x = canvas.getContext('2d'); const W = canvas.width; const k = W / size;
  x.globalCompositeOperation = 'source-over';
  x.clearRect(0, 0, W, W); x.fillStyle = p.paper; x.fillRect(0, 0, W, W);
  const grid = (step, color, lw) => {
    x.strokeStyle = color; x.lineWidth = lw; x.beginPath();
    for (let u = 0; u <= size + 1e-6; u += step) { const q = Math.round(u * k) + 0.5; x.moveTo(q, 0); x.lineTo(q, W); x.moveTo(0, q); x.lineTo(W, q); }
    x.stroke();
  };
  grid(0.25, p.gridMinor, 1); grid(1, p.gridMajor, 1.6);
  x.globalCompositeOperation = 'destination-in';
  const g = x.createRadialGradient(W / 2, W / 2, W * 0.2, W / 2, W / 2, W * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, W);
  x.globalCompositeOperation = 'source-over';
}

/* ---------------- 舞台 ---------------- */
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class Stage {
  constructor(host, opts = {}) {
    const { camera = [0, 5.2, 7.4], target = [0, 0.4, 0], fov = 30, minDistance = 3, maxDistance = 16, groundSize = 18, maxPolar = 1.36 } = opts;
    this.host = host; this.baseFov = fov; this.refAspect = opts.refAspect ?? 1.35;
    this.tickers = new Set(); this.labels = []; this.clickables = []; this.draggables = []; this.hooks = [];
    this.paused = false; this.visible = true; this.disposed = false; this.w = 1; this.h = 1;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.coarse = window.matchMedia('(pointer: coarse)').matches;
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (err) {
      this.renderer = null;
    }
    if (this.renderer) {
      const r = this.renderer;
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
      r.domElement.className = 'stage-canvas';
      host.appendChild(r.domElement);
    } else {
      const fb = document.createElement('p'); fb.className = 'stage-fallback';
      fb.textContent = '這台裝置無法顯示 3D 立體圖。下方的按鈕、滑桿和讀數仍然可以用。';
      host.appendChild(fb);
    }
    this.dom = this.renderer ? this.renderer.domElement : document.createElement('div');
    this.labelLayer = document.createElement('div'); this.labelLayer.className = 'stage-labels';
    host.appendChild(this.labelLayer);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(fov, 1.4, 0.1, 200);
    this.camera.position.set(...camera);
    this.homeView = { pos: [...camera], target: [...target] };
    this.controls = new OrbitControls(this.camera, this.dom);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, enableZoom: false, rotateSpeed: 0.7, minDistance, maxDistance, maxPolarAngle: maxPolar, minPolarAngle: 0.12 });
    this.controls.target.set(...target);
    this.controls.update();
    this.setOrbit(!this.coarse);

    // 光源
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xc5cfda, 2.1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.3);
    this.sun.position.set(-3.5, 8, 4.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 });
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.hemi, this.sun);

    // 紙面（不受光照，顏色與頁面一致）＋ 影子接收面
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    if (this.renderer) tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    paper.rotation.x = -Math.PI / 2; paper.renderOrder = -2; paper.raycast = noRay;
    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), new THREE.ShadowMaterial({ opacity: 0.16, depthWrite: false, transparent: true }));
    catcher.rotation.x = -Math.PI / 2; catcher.position.y = 0.001; catcher.receiveShadow = true; catcher.renderOrder = -1; catcher.raycast = noRay;
    this.scene.add(paper, catcher);
    this.onTheme((p) => {
      drawPaper(cv, p, groundSize); tex.needsUpdate = true;
      const dark = p === PALETTES.dark;
      this.hemi.color.set(p.sky); this.hemi.groundColor.set(p.groundLight);
      this.hemi.intensity = dark ? 1.7 : 2.1; this.sun.intensity = dark ? 1.5 : 2.3;
      catcher.material.opacity = dark ? 0.3 : 0.16;
    });

    this.raycaster = new THREE.Raycaster(); this.pointer = new THREE.Vector2(); this._v = V3();
    this._bindPointer();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.io = new IntersectionObserver((es) => { this.visible = es[0].isIntersecting; }, { rootMargin: '80px' });
    this.io.observe(host);
    this.resize();
    this._last = performance.now();
    this._loop = this._loop.bind(this);
    this._raf = requestAnimationFrame(this._loop);
  }

  onTheme(fn) { this.hooks.push(addThemeHook(fn)); return fn; }
  add(...objs) { this.scene.add(...objs); return objs[0]; }
  addTicker(fn) { this.tickers.add(fn); return () => this.tickers.delete(fn); }

  setOrbit(on) {
    this.orbit = on; this.controls.enabled = on;
    this.dom.style.touchAction = on ? 'none' : 'pan-y pinch-zoom';
  }
  setPaused(p) { this.paused = p; }

  resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.w = w; this.h = h;
    if (this.renderer) this.renderer.setSize(w, h, false);
    const aspect = w / h; this.camera.aspect = aspect;
    if (aspect < this.refAspect) {
      const t = Math.tan(THREE.MathUtils.degToRad(this.baseFov) / 2) * this.refAspect / aspect;
      this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(t));
    } else this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  flyTo(pos, target, dur = 1.1) {
    const p1 = V3(...pos), t1 = V3(...target);
    if (this.reduced || dur <= 0) { this.camera.position.copy(p1); this.controls.target.copy(t1); this.controls.update(); this._fly = null; return; }
    this._fly = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1, t1, t: 0, dur };
  }
  home(dur) { this.flyTo(this.homeView.pos, this.homeView.target, dur); }
  zoom(f) {
    const off = this.camera.position.clone().sub(this.controls.target);
    const d = clamp(off.length() * f, this.controls.minDistance, this.controls.maxDistance);
    off.setLength(d);
    const p = this.controls.target.clone().add(off);
    this.flyTo(p.toArray(), this.controls.target.toArray(), 0.35);
  }

  addLabel(html, pos, { cls = '', hidden = false } = {}) {
    const el = document.createElement('div');
    el.className = `lbl ${cls}`; el.innerHTML = html;
    this.labelLayer.appendChild(el);
    const lab = {
      el, pos: typeof pos === 'function' ? pos : () => pos, hidden, html,
      set(h) { if (h !== lab.html) { lab.html = h; el.innerHTML = h; } },
      show(v) { lab.hidden = !v; el.style.display = v ? '' : 'none'; },
    };
    if (hidden) el.style.display = 'none';
    this.labels.push(lab);
    return lab;
  }
  addClickable(obj, onClick) { this.clickables.push({ obj, onClick }); }
  addDraggable(obj, spec) { this.draggables.push({ obj, ...spec }); }

  _ray(e) {
    const r = this.dom.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster;
  }
  _pick(list, e) {
    if (!list.length) return null;
    const hits = this._ray(e).intersectObjects(list.map((i) => i.obj), true);
    for (const h of hits) {
      let o = h.object;
      while (o) { const item = list.find((i) => i.obj === o); if (item) return { item, hit: h }; o = o.parent; }
    }
    return null;
  }
  _bindPointer() {
    const dom = this.dom;
    this._onDown = (e) => {
      this._down = { x: e.clientX, y: e.clientY, t: performance.now() };
      const d = this._pick(this.draggables, e);
      if (d) {
        this._drag = d.item; this.controls.enabled = false;
        try { dom.setPointerCapture(e.pointerId); } catch (_) { /* 忽略 */ }
        d.item.onStart?.(d.hit.point);
        e.preventDefault();
      }
    };
    this._onMove = (e) => {
      if (this._drag) {
        const p = V3();
        if (this._ray(e).ray.intersectPlane(this._drag.plane(), p)) this._drag.onDrag(p);
        return;
      }
      if (e.pointerType === 'mouse' && !e.buttons) {
        const h = this._pick(this.clickables.concat(this.draggables), e);
        dom.style.cursor = h ? 'pointer' : '';
      }
    };
    this._onUp = (e) => {
      if (this._drag) {
        this._drag.onEnd?.(); this._drag = null; this.controls.enabled = this.orbit;
        try { dom.releasePointerCapture(e.pointerId); } catch (_) { /* 忽略 */ }
        this._down = null;
        return;
      }
      const d = this._down; this._down = null;
      if (!d) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && performance.now() - d.t < 700) {
        const c = this._pick(this.clickables, e);
        if (c) c.item.onClick(c.hit);
      }
    };
    this._onCancel = () => { this._down = null; if (this._drag) { this._drag.onEnd?.(); this._drag = null; this.controls.enabled = this.orbit; } };
    dom.addEventListener('pointerdown', this._onDown);
    dom.addEventListener('pointermove', this._onMove);
    dom.addEventListener('pointerup', this._onUp);
    dom.addEventListener('pointercancel', this._onCancel);
  }

  _loop(now) {
    if (this.disposed) return;
    this._raf = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, Math.max(0, (now - this._last) / 1000));
    this._last = now;
    if (document.hidden) return;
    // 看不到圖的時候仍然繼續模擬（例如跳電計時），只是不畫
    if (!this.visible) { const sdt = this.paused ? 0 : dt; this.tickers.forEach((fn) => fn(sdt, dt)); return; }
    if (this._fly) {
      const f = this._fly; f.t = Math.min(1, f.t + dt / f.dur); const k = ease(f.t);
      this.camera.position.lerpVectors(f.p0, f.p1, k); this.controls.target.lerpVectors(f.t0, f.t1, k);
      if (f.t >= 1) this._fly = null;
    }
    this.controls.update();
    const sdt = this.paused ? 0 : dt;
    this.tickers.forEach((fn) => fn(sdt, dt));
    if (this.renderer) this.renderer.render(this.scene, this.camera);
    this._updateLabels();
  }
  _updateLabels() {
    const v = this._v;
    for (const l of this.labels) {
      if (l.hidden) continue;
      v.copy(l.pos()).project(this.camera);
      if (v.z > 1 || v.z < -1) { l.el.style.visibility = 'hidden'; continue; }
      l.el.style.visibility = '';
      l.el.style.transform = `translate(${((v.x * 0.5 + 0.5) * this.w).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * this.h).toFixed(1)}px)`;
    }
  }
  renderOnce() { this.controls.update(); if (this.renderer) this.renderer.render(this.scene, this.camera); this._updateLabels(); }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this._raf);
    this.ro.disconnect(); this.io.disconnect(); this.controls.dispose();
    const dom = this.dom;
    dom.removeEventListener('pointerdown', this._onDown); dom.removeEventListener('pointermove', this._onMove);
    dom.removeEventListener('pointerup', this._onUp); dom.removeEventListener('pointercancel', this._onCancel);
    this.hooks.forEach((h) => themeHooks.delete(h));
    disposeTree(this.scene);
    if (this.renderer) { this.renderer.dispose(); this.renderer.forceContextLoss?.(); this.renderer.domElement.remove(); }
    this.labelLayer.remove();
    this.host.querySelector('.stage-fallback')?.remove();
  }
}

export function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.userData?.shared) continue;
      if (m.map && !m.map.userData?.shared) m.map.dispose();
      m.dispose();
    }
  });
}

/* ---------------- 路徑 ---------------- */
export function roundedPath(points, r = 0.12) {
  const pts = [];
  for (const p of points) { const v = p.isVector3 ? p.clone() : V3(...p); if (!pts.length || pts[pts.length - 1].distanceTo(v) > 1e-4) pts.push(v); }
  const path = new THREE.CurvePath();
  if (pts.length < 2) { path.add(new THREE.LineCurve3(pts[0], pts[0].clone().add(V3(0.001, 0, 0)))); return path; }
  let prev = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], p = pts[i], b = pts[i + 1];
    const d1 = p.clone().sub(a), d2 = b.clone().sub(p);
    const rr = Math.min(r, d1.length() / 2, d2.length() / 2);
    d1.normalize(); d2.normalize();
    if (d1.dot(d2) > 0.9999) continue; // 共線點直接略過
    const p1 = p.clone().addScaledVector(d1, -rr), p2 = p.clone().addScaledVector(d2, rr);
    if (prev.distanceTo(p1) > 1e-4) path.add(new THREE.LineCurve3(prev.clone(), p1));
    path.add(new THREE.QuadraticBezierCurve3(p1, p.clone(), p2));
    prev = p2;
  }
  const last = pts[pts.length - 1];
  if (prev.distanceTo(last) > 1e-4) path.add(new THREE.LineCurve3(prev.clone(), last.clone()));
  return path;
}
export class XCurve extends THREE.Curve {
  constructor(curve, matrix) { super(); this.c = curve; this.m = matrix.clone(); }
  getPoint(t, target = new THREE.Vector3()) { return this.c.getPoint(t, target).applyMatrix4(this.m); }
}
export class HelixX extends THREE.Curve {
  // 沿 x 軸的螺旋線（可變電阻的線圈、燈絲）
  constructor(radius, pitch, x0, x1, y = 0, z = 0) { super(); Object.assign(this, { radius, pitch, x0, x1, y, z }); }
  getPoint(t, target = new THREE.Vector3()) {
    const x = this.x0 + (this.x1 - this.x0) * t;
    const ang = ((x - this.x0) / this.pitch) * Math.PI * 2;
    return target.set(x, this.y + this.radius * Math.cos(ang), this.z + this.radius * Math.sin(ang));
  }
}


/* ================================================================
   光學元件
   ================================================================ */

// 顏色可以是調色盤名稱（會跟著白天／夜間切換）或 '#rrggbb'
function colorOf(c) { return PAL[c] || c; }
const rayMats = new Map();
export function rayMat(color, op = 1, { additive = false, depth = true, double = false } = {}) {
  const key = `${color}:${op}:${additive}:${depth}:${double}`;
  if (!rayMats.has(key)) {
    const m = new THREE.MeshBasicMaterial({ color: colorOf(color), transparent: op < 1 || additive, opacity: op, depthWrite: op >= 1 && !additive, depthTest: depth, side: double ? THREE.DoubleSide : THREE.FrontSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    m.userData.shared = true;
    if (PAL[color]) addThemeHook((p) => m.color.set(p[color]));
    rayMats.set(key, m);
  }
  return rayMats.get(key);
}
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); UNIT_CYL.userData.shared = true;
const UNIT_CONE = new THREE.ConeGeometry(1, 1, 12); UNIT_CONE.userData.shared = true;
const UNIT_BALL = new THREE.SphereGeometry(1, 12, 8); UNIT_BALL.userData.shared = true;
const _up = V3(0, 1, 0);

// 光線組：每次 set() 給一批折線，畫成有粗細的線條，可以加箭頭、虛線、流動的光點
//   { pts: [Vector3…], color: 'ray', w: 0.022, op: 1, dash: false, arrow: true, flow: false, glow: true }
export class Rays {
  constructor(stage, { order = 5 } = {}) {
    this.stage = stage; this.group = new THREE.Group(); stage.add(this.group);
    this.pool = []; this.cones = []; this.order = order;
    this.flows = []; this.t = 0;
    this.dots = new THREE.InstancedMesh(UNIT_BALL, new THREE.MeshBasicMaterial({ color: 0xffffff }), 600);
    this.dots.count = 0; this.dots.frustumCulled = false; this.dots.raycast = noRay; this.dots.renderOrder = order + 1;
    this.dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.dots);
    this._m = new THREE.Matrix4(); this._p = V3(); this._s = V3(); this._q = new THREE.Quaternion(); this._c = new THREE.Color();
    stage.addTicker((dt) => this._tick(dt));
  }
  _piece(list, geo) {
    let m = list.find((x) => !x.visible);
    if (!m) { m = new THREE.Mesh(geo); m.raycast = noRay; m.renderOrder = this.order; this.group.add(m); list.push(m); }
    m.visible = true; return m;
  }
  _seg(a, b, w, mat) {
    const d = b.clone().sub(a); const L = d.length(); if (L < 1e-4) return;
    const m = this._piece(this.pool, UNIT_CYL); m.material = mat;
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(_up, d.divideScalar(L));
    m.scale.set(w, L, w);
  }
  _cone(p, dir, w, mat) {
    const m = this._piece(this.cones, UNIT_CONE); m.material = mat;
    m.position.copy(p); m.quaternion.setFromUnitVectors(_up, dir); m.scale.set(w * 3.4, w * 9, w * 3.4);
  }
  set(list) {
    this.pool.forEach((m) => { m.visible = false; }); this.cones.forEach((m) => { m.visible = false; });
    this.flows = [];
    for (const r of list) {
      if (!r || !r.pts || r.pts.length < 2) continue;
      const w = r.w ?? 0.022, op = r.op ?? 1, color = r.color || 'ray';
      const mat = rayMat(color, op, { depth: r.depth !== false });
      const glowMat = rayMat(color, Math.min(0.22, op * 0.22), { depth: r.depth !== false });
      let len = 0;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i], b = r.pts[i + 1]; const L = a.distanceTo(b); len += L;
        if (r.dash) {
          const dl = r.dashLen ?? 0.12, gap = r.gap ?? 0.08; const dir = b.clone().sub(a).normalize();
          for (let s = 0; s < L; s += dl + gap) this._seg(a.clone().addScaledVector(dir, s), a.clone().addScaledVector(dir, Math.min(L, s + dl)), w * 0.8, mat);
        } else {
          this._seg(a, b, w, mat);
          if (r.glow !== false && op > 0.3) this._seg(a, b, w * 2.6, glowMat);
          if (r.arrow !== false && L > 0.5) {
            const dir = b.clone().sub(a).normalize();
            this._cone(a.clone().addScaledVector(dir, Math.min(L * 0.5, 0.9)), dir, w, mat);
          }
        }
      }
      if (r.flow && !r.dash) this.flows.push({ pts: r.pts, len, color: colorOf(color), w, speed: r.speed ?? 2.2, gap: r.flowGap ?? 0.55 });
    }
    this._tick(0);
  }
  _tick(dt) {
    this.t += dt;
    let n = 0; const { _m: m, _p: p, _s: s, _q: q, _c: c } = this;
    for (const f of this.flows) {
      const k = Math.max(1, Math.floor(f.len / f.gap));
      for (let j = 0; j < k && n < 600; j++) {
        let u = ((j * f.gap + this.t * f.speed) % f.len + f.len) % f.len;
        for (let i = 0; i < f.pts.length - 1; i++) {
          const L = f.pts[i].distanceTo(f.pts[i + 1]);
          if (u <= L || i === f.pts.length - 2) { p.lerpVectors(f.pts[i], f.pts[i + 1], L > 0 ? Math.min(1, u / L) : 0); break; }
          u -= L;
        }
        s.setScalar(f.w * 1.35); m.compose(p, q, s);
        this.dots.setMatrixAt(n, m); this.dots.setColorAt(n, c.set(f.color).lerp(new THREE.Color(1, 1, 1), 0.55)); n++;
      }
    }
    this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true;
    if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
  }
}

// 兩個方向之間的圓弧（量角度用），回傳點列
export function arcPoints(center, u, v, r, n = 24) {
  const a = u.clone().normalize(), b = v.clone().normalize();
  const ang = Math.acos(clamp(a.dot(b), -1, 1));
  let axis = a.clone().cross(b); if (axis.lengthSq() < 1e-8) axis = V3(0, 1, 0); axis.normalize();
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(center.clone().add(a.clone().applyAxisAngle(axis, (ang * i) / n).multiplyScalar(r)));
  return pts;
}
export const deg = (r) => (r * 180) / Math.PI;
export const rad = (d) => (d * Math.PI) / 180;

/* ---------------- 雷射筆：沿本地 +x 射出，光從 tip 發出 ---------------- */
export function makeLaser({ y = 0.35, length = 0.9 } = {}) {
  const g = new THREE.Group();
  const foot = solid(rbox(0.5, 0.06, 0.34, 0.03), 'body2'); foot.position.y = 0.03; g.add(foot);
  const post = cyl(0.03, y - 0.06, 'metal', { hull: 0.008, seg: 12 }); post.position.y = 0.06 + (y - 0.06) / 2; g.add(post);
  const body = cyl(0.075, length, 'black', { seg: 20 }); body.rotation.z = Math.PI / 2; body.position.set(-length / 2 + 0.1, y, 0); g.add(body);
  const nose = cyl(0.06, 0.14, 'metal', { r2: 0.075, seg: 20 }); nose.rotation.z = -Math.PI / 2; nose.position.set(0.17, y, 0); g.add(nose);
  const btn = cyl(0.025, 0.04, 'red', { seg: 12, hull: 0.006 }); btn.position.set(-0.2, y + 0.08, 0); g.add(btn);
  const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: PAL.laser, transparent: true, depthWrite: false }));
  dot.scale.set(0.22, 0.22, 1); dot.position.set(0.25, y, 0); dot.raycast = noRay; g.add(dot);
  return { group: g, tip: V3(0.25, y, 0), y };
}

/* ---------------- 平面鏡：反射面朝本地 +z，底部中心在原點 ---------------- */
// double = true：兩面都是鏡面，鏡子中心在原點（第 2 課可以從兩邊反射）
export function makeMirror({ w = 1.4, h = 0.7, t = 0.06, y0 = 0.04, double = false } = {}) {
  const g = new THREE.Group();
  const zc = double ? 0 : -t / 2;
  const back = solid(rbox(w, h, t, 0.015), double ? 'mirror' : 'mirrorBack', { hull: 0.01 }); back.position.set(0, y0 + h / 2, zc); g.add(back);
  const faceMat = new THREE.MeshStandardMaterial({ color: PAL.mirror, roughness: 0.18, metalness: 0.55 });
  const hook = addThemeHook((p) => faceMat.color.set(p.mirror));
  const sheen = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
  const sides = double ? [1, -1] : [1];
  let face = null;
  for (const sd of sides) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), faceMat); f.position.set(0, y0 + h / 2, zc + sd * (t / 2 + 0.002)); if (sd < 0) f.rotation.y = Math.PI; g.add(f); face = face || f;
    // 鏡面上的反光斜線
    for (const k of [-0.3, -0.18, 0.22]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.03, h * 0.7), sheen);
      s.position.set(k * w * sd, y0 + h / 2, zc + sd * (t / 2 + 0.004)); s.rotation.set(0, sd < 0 ? Math.PI : 0, 0.5 * sd); g.add(s);
    }
  }
  const foot = solid(rbox(Math.min(0.5, w * 0.5), 0.05, 0.3, 0.02), 'dark'); foot.position.set(0, 0.025, zc); g.add(foot);
  return { group: g, face, w, h, dispose() { themeHooks.delete(hook); } };
}

/* ---------------- 透鏡：光軸沿本地 x，鏡心在 (0, y, 0) ---------------- */
export function lensGeometry(r, kind, thick) {
  const edge = kind === 'convex' ? 0.03 : thick;
  const mid = kind === 'convex' ? thick : 0.04;
  const pts = [];
  const N = 20;
  for (let i = 0; i <= N; i++) { const rho = (r * i) / N; pts.push(new THREE.Vector2(rho, (mid + (edge - mid) * (rho / r) ** 2) / 2)); }
  for (let i = N; i >= 0; i--) { const rho = (r * i) / N; pts.push(new THREE.Vector2(rho, -(mid + (edge - mid) * (rho / r) ** 2) / 2)); }
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.rotateZ(-Math.PI / 2);
  return geo;
}
export function makeLens({ r = 1.1, y = 1, kind = 'convex', thick = 0.32, stand = true } = {}) {
  const g = new THREE.Group();
  if (stand) {
    const foot = solid(rbox(0.5, 0.06, 0.4, 0.03), 'body2'); foot.position.y = 0.03; g.add(foot);
    const post = cyl(0.035, y - r - 0.02, 'metal', { hull: 0.008, seg: 12 }); post.position.y = (y - r) / 2 + 0.03; g.add(post);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.03, 8, 64), surf('dark'));
  ring.rotation.y = Math.PI / 2; ring.position.y = y; g.add(ring);
  const glass = new THREE.Mesh(lensGeometry(r, kind, thick), rimMat('glass', { fill: 0.22, rim: 0.45 }));
  glass.position.y = y; glass.renderOrder = 3; g.add(glass);
  return {
    group: g, glass, y, r,
    setShape(k, t = thick) { glass.geometry.dispose(); glass.geometry = lensGeometry(r, k, t); },
  };
}

/* ---------------- 蠟燭（放在支架上，燭身底部在高度 base） ---------------- */
export function makeCandle({ base = 0.6, h = 0.42, r = 0.07 } = {}) {
  const g = new THREE.Group();
  const foot = solid(rbox(0.36, 0.05, 0.3, 0.02), 'body2'); foot.position.y = 0.025; g.add(foot);
  if (base > 0.12) { const post = cyl(0.028, base - 0.07, 'metal', { hull: 0.008, seg: 12 }); post.position.y = 0.05 + (base - 0.07) / 2; g.add(post); }
  const dish = cyl(0.13, 0.03, 'metal', { seg: 20, hull: 0.008 }); dish.position.y = base - 0.015; g.add(dish);
  const wax = cyl(r, h, 'wax', { seg: 20 }); wax.position.y = base + h / 2; g.add(wax);
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 6), basic('black')); wick.position.y = base + h + 0.025; g.add(wick);
  const flameH = 0.2;
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), basic('flame'));
  flame.scale.set(1, flameH / 0.09, 1); flame.position.y = base + h + 0.03 + flameH / 2; g.add(flame);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: PAL.glow, transparent: true, depthWrite: false, opacity: 0.85 }));
  halo.scale.set(0.5, 0.6, 1); halo.position.copy(flame.position); halo.raycast = noRay; g.add(halo);
  const top = base + h + 0.03 + flameH; // 火焰尖端高度
  let t = Math.random() * 10;
  return {
    group: g, top, base, height: top - base,
    tick(dt) { t += dt; const k = 1 + Math.sin(t * 13) * 0.04 + Math.sin(t * 7.3) * 0.05; flame.scale.y = (flameH / 0.09) * k; halo.material.opacity = 0.75 + 0.1 * Math.sin(t * 9); },
  };
}
// 平面的蠟燭圖案（畫在 xy 平面，底部在原點，高度 H）：用來表示透鏡或針孔成的「像」
export function flatCandle(H, { ghost = false } = {}) {
  const g = new THREE.Group();
  const op = ghost ? 0.38 : 0.95;
  const mat = (role) => rayMat(role, op, { double: true });
  const bodyH = H * 0.6, flameH = H * 0.32, bw = H * 0.17;
  const body = new THREE.Mesh(new THREE.PlaneGeometry(bw, bodyH), mat('wax')); body.position.y = bodyH / 2; g.add(body);
  const s = new THREE.Shape();
  const fy = bodyH + H * 0.06, fw = H * 0.11;
  s.moveTo(0, fy); s.bezierCurveTo(fw * 1.3, fy + flameH * 0.25, fw * 0.6, fy + flameH * 0.7, 0, fy + flameH);
  s.bezierCurveTo(-fw * 0.6, fy + flameH * 0.7, -fw * 1.3, fy + flameH * 0.25, 0, fy);
  const flame = new THREE.Mesh(new THREE.ShapeGeometry(s, 16), mat('flame')); g.add(flame);
  // 外框
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), lineMat());
  edge.position.copy(body.position); g.add(edge);
  const fl = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(s.getPoints(24)), lineMat()); g.add(fl);
  g.traverse((o) => { o.raycast = noRay; o.renderOrder = 6; });
  return g;
}

/* ---------------- 光屏（白色屏幕，面向本地 ±x） ---------------- */
export function makeScreen({ w = 1.4, h = 1.3, y0 = 0.2, role = 'screen' } = {}) {
  const g = new THREE.Group();
  const board = solid(rbox(0.05, h, w, 0.015), role, { hull: 0.01 }); board.position.y = y0 + h / 2; g.add(board);
  const foot = solid(rbox(0.36, 0.05, 0.5, 0.02), 'body2'); foot.position.y = 0.025; g.add(foot);
  if (y0 > 0.08) { const post = cyl(0.03, y0, 'metal', { hull: 0.008, seg: 12 }); post.position.y = y0 / 2 + 0.03; g.add(post); }
  return { group: g, board, w, h, y0 };
}

/* ---------------- 發光的燈泡（點光源或大光源） ---------------- */
export function makeBulb({ r = 0.12, y = 0.9 } = {}) {
  const g = new THREE.Group();
  const foot = solid(rbox(0.36, 0.05, 0.3, 0.02), 'body2'); foot.position.y = 0.025; g.add(foot);
  const post = cyl(0.028, y - 0.05, 'metal', { hull: 0.008, seg: 12 }); post.position.y = (y - 0.05) / 2 + 0.03; g.add(post);
  const ballMat = new THREE.MeshBasicMaterial({ color: PAL.hot }); const hook = addThemeHook((p) => ballMat.color.set(p.hot));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), ballMat); ball.position.y = y; g.add(ball);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: PAL.glow, transparent: true, depthWrite: false, opacity: 0.9 }));
  halo.position.y = y; halo.raycast = noRay; g.add(halo);
  const api = {
    group: g, ball, y, r,
    setRadius(x) { api.r = x; ball.scale.setScalar(x); halo.scale.setScalar(Math.max(0.45, x * 4)); },
    dispose() { themeHooks.delete(hook); },
  };
  api.setRadius(r);
  return api;
}

/* ---------------- 標靶 ---------------- */
export function makeTarget({ y = 0.35, r = 0.24 } = {}) {
  const g = new THREE.Group();
  const foot = solid(rbox(0.3, 0.05, 0.24, 0.02), 'body2'); foot.position.y = 0.025; g.add(foot);
  const post = cyl(0.025, y - r, 'metal', { hull: 0.006, seg: 10 }); post.position.y = (y - r) / 2 + 0.03; g.add(post);
  const disc = new THREE.Group(); disc.position.y = y; g.add(disc);
  [[r, 'red'], [r * 0.66, 'screen'], [r * 0.33, 'red']].forEach(([rr, role], i) => {
    const m = cyl(rr, 0.04 + i * 0.006, role, { seg: 32, hull: i === 0 ? 0.008 : 0, edges: 0 }); m.rotation.z = Math.PI / 2; disc.add(m);
  });
  return { group: g, disc, y, r };
}

/* ---------------- 半圓形玻璃磚（平面在本地 z = 0，圓弧朝 −z） ---------------- */
export function makeHalfDisc({ R = 1.6, h = 0.5, role = 'glass' } = {}) {
  const s = new THREE.Shape();
  s.moveTo(-R, 0); s.absarc(0, 0, R, Math.PI, 2 * Math.PI, false); s.lineTo(-R, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 64 });
  geo.rotateX(Math.PI / 2); // 形狀平面轉到水平面（y 往上）；原本的 −y 半圓變成 −z
  geo.translate(0, h, 0);
  const mesh = new THREE.Mesh(geo, rimMat(role, { fill: role === 'water' ? 0.32 : 0.24, rim: 0.3 }));
  mesh.renderOrder = 3;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), lineMat()); edges.raycast = noRay; mesh.add(edges);
  return { mesh, R, h };
}

/* ---------------- 三稜鏡（正三角形，軸沿 y） ---------------- */
export function makePrism({ side = 1.6, h = 0.7 } = {}) {
  const s = new THREE.Shape();
  const R = side / Math.sqrt(3);
  for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + (i * 2 * Math.PI) / 3; const x = R * Math.cos(a), y = R * Math.sin(a); if (i === 0) s.moveTo(x, y); else s.lineTo(x, y); }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, rimMat('glass', { fill: 0.26, rim: 0.3 })); mesh.renderOrder = 3;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), lineMat()); edges.raycast = noRay; mesh.add(edges);
  // 頂點（世界 xz 平面中的位置，未旋轉時）：頂角朝 −z
  const verts = [0, 1, 2].map((i) => { const a = Math.PI / 2 + (i * 2 * Math.PI) / 3; return new THREE.Vector2(R * Math.cos(a), -R * Math.sin(a)); });
  return { mesh, verts, h, side };
}

/* ---------------- 小工具 ---------------- */
export function fmt(x, d = 2) {
  if (!isFinite(x)) return '—';
  const v = Math.abs(x) < 0.5 * Math.pow(10, -d) ? 0 : x;
  return v.toFixed(d);
}
