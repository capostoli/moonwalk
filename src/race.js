import * as THREE from 'three';
import { solidify } from './solid.js';
const KEY = 'moonwalk.best', fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
/** Timed loop over the plain south-west of the lander. Twelve gates, best time kept per power setting. */
export class Race {
  constructor(scene, terrain, rocks, model) {
    this.g = []; const n = 12, cx = -330, cz = 420; this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    for (let i = 0; i < n; i++) { const a = -.55 - i / n * 6.2832, r = 300 + 95 * Math.sin(i * 2.4) + 40 * Math.cos(i * 5.1); this.g.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r }); }
    this.g.forEach((q, i) => { const b = this.g[(i + 1) % n], a = this.g[(i + n - 1) % n], d = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d; q.nx = nx; q.nz = nz; q.name = `Gate ${i + 1} of ${n}`;
      for (const s of [-1, 1]) { const o = model.clone(true), x = q.x + nx * 5.5 * s, z = q.z + nz * 5.5 * s; o.position.set(x, terrain.height(x, z), z); o.scale.setScalar(1.5); o.rotation.y = Math.atan2(-nz * s, nx * s); o.traverse(m => { m.layers.enable(1); m.layers.enable(2); }); this.group.add(o); rocks.keep.push([x, z, .6]); } });
    solidify(this.group, terrain, { default: .2, pennant: .12 }); this.best = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  }
  begin(rover, hud, S) {
    Object.assign(this, { rover, hud, S, i: 1, t: 0, on: true, count: 3.99 }); this.group.visible = true; const a = this.g[0], b = this.g[1]; rover.place(a.x, a.z, -Math.atan2(b.x - a.x, -(b.z - a.z))); hud.target(b); S.battery = 1;
  }
  stop() { this.on = false; this.group.visible = false; this.hud?.clock(''); }
  update(dt) {
    if (!this.on) return; const { rover: r, hud } = this;
    if (this.count > 0) { const c = Math.floor(this.count); this.count -= dt; r.in.brake = 1; r.in.throttle = 0; if (c !== this._c) { this._c = c; hud.say(c > 0 ? String(c) : 'Go', 1); } if (this.count <= 1) this.count = 0; return; }
    this.t += dt; hud.clock(fmt(this.t)); const q = this.g[this.i], dx = r.p.x - q.x, dz = r.p.z - q.z, across = Math.abs(dx * q.nx + dz * q.nz), along = Math.abs(dx * q.nz - dz * q.nx); if (across > 6.2 || along > 2.5) return;
    if (this.i === 0) { const m = r.mode.name, b = this.best[m], win = !b || this.t < b; if (win) { this.best[m] = +this.t.toFixed(2); localStorage.setItem(KEY, JSON.stringify(this.best)); } hud.card('Time trial', win ? `New best time: ${fmt(this.t)}.` : `Finished in ${fmt(this.t)}. Best is ${fmt(b)}.`, `${m} power`); this.stop(); hud.target(null); return; }
    this.i = (this.i + 1) % this.g.length; hud.target(this.i ? this.g[this.i] : { ...this.g[0], name: 'Finish' }); this.S.beep?.();
  }
  get blocking() { return this.on && this.count > 0; }
}
