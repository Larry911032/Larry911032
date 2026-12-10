// 封面的小立體圖：平行光穿過透鏡。凸透鏡讓光會聚到焦點，凹透鏡讓光發散（好像從焦點射出來）
import { Stage, Rays, V3, makeLens } from './three-kit.js';

export function mountHero(el) {
  const stage = new Stage(el, { camera: [0.3, 4.4, 8.8], target: [0.2, 0.75, 0], fov: 30 });
  const Y = 1.0, F = 1.6;
  const lens = makeLens({ r: 0.95, y: Y, kind: 'convex', thick: 0.3 });
  stage.add(lens.group);
  const rays = new Rays(stage);
  let kind = 'convex';
  const hs = [-0.6, -0.3, 0, 0.3, 0.6];
  function draw() {
    const list = [];
    for (const h of hs) {
      const a = V3(-3.4, Y + h, 0), c = V3(0, Y + h, 0);
      let d;
      if (kind === 'convex') { const f = V3(F, Y, 0); d = f.clone().sub(c).normalize(); }
      else { const f = V3(-F, Y, 0); d = c.clone().sub(f).normalize(); list.push({ pts: [f, c], dash: true, w: 0.012, color: 'guide' }); }
      list.push({ pts: [a, c, c.clone().addScaledVector(d, kind === 'convex' ? 3.4 : 2.6)], flow: true, arrow: h === 0.6 || h === -0.6, w: 0.02 });
    }
    rays.set(list);
    lens.setShape(kind, 0.3);
  }
  const fLab = stage.addLabel('焦點 F', () => V3(kind === 'convex' ? F : -F, Y - 0.32, 0), { cls: 'chip small' });
  draw();

  let t = 0;
  if (!stage.reduced) stage.addTicker((dt, rdt) => {
    t += rdt;
    const a = Math.sin(t * 0.18) * 0.4;
    if (!stage._fly && !stage._userTouched) stage.camera.position.set(0.2 + Math.sin(a) * 8.8, 4.4, Math.cos(a) * 8.8);
  });
  stage.dom.addEventListener('pointerdown', () => { stage._userTouched = true; });
  stage.addClickable(lens.group, () => { kind = kind === 'convex' ? 'concave' : 'convex'; draw(); });
  void fLab;
  return { toggle() { kind = kind === 'convex' ? 'concave' : 'convex'; draw(); }, dispose() { stage.dispose(); } };
}
