import * as THREE from 'three';
export const G = 1.62;                       // lunar gravity, m/s^2
const V = () => new THREE.Vector3(), R = .409, WB = 1.143, TR = .915, M = 700, COM = .74, LOW = .16;
export const MODES = { REAL: { name: 'LRV', vmax: 3.75, power: 1100, force: 145, damp: [520, 640] }, SPORT: { name: 'SPORT', vmax: 11, power: 5200, force: 330, damp: [720, 900] } };
/** Mare regolith under a wire-mesh wheel. Bekker sinkage, Janosi-Hanamoto shear, with the usual textbook values for lunar soil. */
export const SOIL = { b: .23, L: .22, k: 1400 / .23 + 820000, c: 170, tan: Math.tan(35 * Math.PI / 180), K: .0178 };
export const sinkage = N => Math.pow(1.5 * Math.max(0, N) / (SOIL.b * SOIL.k * Math.sqrt(2 * R)), 2 / 3);
const shear = (N, s) => { const x = s * SOIL.L / SOIL.K, H = SOIL.b * SOIL.L * SOIL.c + N * SOIL.tan; return x < 1e-4 ? H * x / 2 : H * (1 - (1 - Math.exp(-x)) / x); };
const I = new THREE.Vector3(430, 520, 250);  // pitch, yaw, roll inertia about the centre of mass

export class Rover {
  constructor(ground) {
    this.ground = ground; this.p = V(); this.v = V(); this.q = new THREE.Quaternion(); this.w = V(); this.mode = MODES.SPORT;
    this.in = { throttle: 0, steer: 0, brake: 0 }; this.steer = 0; this.drive = 0; this.odo = 0; this.ruts = new Map(); this.bump = 0; this.power = 0;
    this.wheels = [['FL', -1, -1], ['FR', 1, -1], ['RL', -1, 1], ['RR', 1, 1]].map(([id, sx, sz]) => ({ id, sx, sz, base: new THREE.Vector3(sx * TR, R - COM, sz * WB), s: 0, sv: 0, om: 0, th: 0, a: 0, load: 0, slip: 0, touch: false, c: V(), n: new THREE.Vector3(0, 1, 0), vs: V() }));
    this.hull = []; for (const x of [-.5, .5]) for (const z of [-1.55, 0, 1.55]) this.hull.push(new THREE.Vector3(x, .42 - COM, z)); for (const x of [-.55, .55]) for (const z of [-.1, .5]) this.hull.push(new THREE.Vector3(x, 1.75 - COM, z)); this.hull.push(new THREE.Vector3(-.36, 1.9 - COM, -1.5));
  }
  place(x, z, yaw = 0) { this.p.set(x, this.ground.height(x, z) + COM + .25, z); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw); for (const w of this.wheels) { w.om = 0; w.s = 0; } this.steer = 0; }
  get heading() { const f = this.fwd ??= V(); f.set(0, 0, -1).applyQuaternion(this.q); return (Math.atan2(f.x, -f.z) * 180 / Math.PI + 360) % 360; }
  get speed() { return this.v.dot((this._f ??= V()).set(0, 0, -1).applyQuaternion(this.q)); }
  get up() { return (this._u ??= V()).set(0, 1, 0).applyQuaternion(this.q); }
  step(dt) {
    const { p, v, q, w, ground: g, mode } = this, T = this.t ??= { F: V(), T: V(), f: V(), r: V(), u: V(), a: V(), b: V(), c: V(), wh: V(), fw: V(), ax: V(), iq: new THREE.Quaternion(), dq: new THREE.Quaternion() };
    const fwd = T.f.set(0, 0, -1).applyQuaternion(q), up = T.u.set(0, 1, 0).applyQuaternion(q); T.r.set(1, 0, 0).applyQuaternion(q);
    const sp = v.dot(fwd), as = Math.abs(sp);
    T.F.set(0, -M * G, 0); T.T.set(0, 0, 0);
    // steering: front and rear axles turn in opposition, 1.9 m to the middle of the turn, inner wheels near 50 degrees and outer near 22
    const lim = Math.min(1, 1.15 / (1 + as * as * .135)), tgt = this.in.steer * lim; this.steer += Math.max(-dt * 2.6, Math.min(dt * 2.6, tgt - this.steer));
    const k = this.steer * .587; this.drive += (this.in.throttle - this.drive) * Math.min(1, dt * 7);
    let used = 0;
    for (const h of this.wheels) {
      const inner = Math.sign(k) === h.sx, t = Math.abs(k) > 1e-3 ? Math.atan(WB / Math.max(.4, WB / Math.tan(Math.abs(k) * .92) + (inner ? -TR : TR))) * Math.sign(k) : 0; h.a = -h.sz * t; // + = right
      const hub = T.wh.set(h.base.x, h.base.y, h.base.z).applyQuaternion(q), hb = T.c.copy(hub);
      const ca = Math.cos(h.a), sa = Math.sin(h.a), wf = T.fw.copy(fwd).multiplyScalar(ca).addScaledVector(T.r, sa), ax = T.ax.copy(T.r).multiplyScalar(ca).addScaledVector(fwd, -sa);
      // roll the rim over the ground profile and keep the contact that lifts the wheel most
      let best = -1e9, bt = 0; for (let i = -5; i <= 5; i++) { const th = i * .235, sn = Math.sin(th) * R, cs = Math.cos(th) * R, x = p.x + hub.x + wf.x * sn - up.x * cs, y = p.y + hub.y + wf.y * sn - up.y * cs, z = p.z + hub.z + wf.z * sn - up.z * cs; const pen = g.height(x, z) - y; if (pen > best) { best = pen; bt = th; } }
      h.y0 = (h.y0 ?? 0) + (Math.min(.06, sinkage(h.load)) - (h.y0 ?? 0)) * Math.min(1, dt * 14); // soil and wire both give way over a few hundredths of a second
      const sink = h.z = h.y0 + (h.dig ??= 0), comp = best / Math.max(.4, up.y) - sink - (h.flex = (h.flex ?? 0) + (Math.min(.07, h.load * 1.25e-4) - (h.flex ?? 0)) * Math.min(1, dt * 14)), old = h.s; h.s = Math.max(-.12, Math.min(.30, comp)); h.sv = (h.s - old) / dt; h.touch = comp > -.12;
      if (!h.touch) { h.load = 0; h.slip = 0; const tq = this.drive * mode.force * R * (Math.abs(h.om * R) < mode.vmax ? 1 : 0); h.om += (tq / 2.2 - h.om * (this.in.brake ? 6 : .15)) * dt; h.th += h.om * dt; continue; }
      const sn = Math.sin(bt) * R, cs = Math.cos(bt) * R; h.c.copy(p).add(hub).addScaledVector(wf, sn).addScaledVector(up, -cs);
      g.normal(h.c.x, h.c.z, h.n, .16); if (Math.abs(bt) > .3) { T.a.copy(wf).multiplyScalar(-Math.sin(bt)).addScaledVector(up, Math.cos(bt)); h.n.lerp(T.a, .6).normalize(); }
      const x = h.s + .05, stop = Math.max(0, h.s - .055); let N = 5600 * x + 34000 * stop + Math.max(-900, Math.min(2600, h.sv * mode.damp[h.sv > 0 ? 0 : 1])) + (stop > 0 ? Math.max(0, h.sv) * 1500 : 0); N = Math.max(0, Math.min(9000, N)); h.load += (N - h.load) * (1 - Math.exp(-69 * dt)); if (h.sv > .6) this.bump = Math.max(this.bump, Math.min(1, h.sv * N / 5000));
      const arm = T.a.copy(h.c).sub(p).addScaledVector(up, LOW), pv = T.b.copy(w).cross(arm).add(v);
      const tf = wf.addScaledVector(h.n, -wf.dot(h.n)).normalize(), tl = ax.addScaledVector(h.n, -ax.dot(h.n)).addScaledVector(tf, -ax.dot(tf)).normalize();
      const vl = pv.dot(tf), vs = pv.dot(tl), surf = h.om * R;
      // drive: constant force up to the power limit, governed at the top speed
      const fMax = Math.min(mode.force, mode.power / 4 / Math.max(.3, Math.abs(surf))), over = Math.sign(this.drive) * surf - mode.vmax * (this.drive < 0 ? .4 : 1); let tq = this.drive * fMax * R * Math.max(0, Math.min(1, -over * 1.6)); used += Math.abs(tq * h.om);
      // soil shear: grip builds with slip and never exceeds what the ground can bear
      const den = Math.max(Math.abs(vl), Math.abs(surf), .45), sx = (surf - vl) / den, sy = -vs / den, sl = Math.hypot(sx, sy), pk = sl > 1e-5 ? shear(N, sl) / sl : shear(N, 1e-5) / 1e-5, Fx = pk * sx, Fy = pk * sy;
      // work done pressing the rut (soil flung out by a spinning wheel costs less than soil pressed down); the rear wheels run in ground the front pair has already packed
      const cell = Math.round(h.c.x * 4) * 131072 + Math.round(h.c.z * 4); if (cell !== h.cell) { // remember 25 cm squares already rolled flat, to within the last few metres
        h.cell = cell; const at = this.ruts.get(cell); h.packed = at !== undefined && Math.abs(this.odo - at) > 5; if (at === undefined) { this.ruts.set(cell, this.odo); if (this.ruts.size > 3e5) this.ruts.delete(this.ruts.keys().next().value); } }
      const zc = h.y0 + .35 * h.dig, Rc = SOIL.b * SOIL.k * zc * zc / 2 * (h.sz > 0 || h.packed ? .45 : 1) * Math.max(-1, Math.min(1, vl / .12));
      h.dig = Math.max(0, Math.min(.04, h.dig + (Math.min(6, Math.abs(surf - vl)) * .010 * Math.min(1, N / 200) - h.dig * Math.abs(vl) * 1.6) * dt));
      const brk = this.in.brake * 420 + (Math.abs(this.drive) < .03 ? 26 : 0) + 5; // brakes, motor drag, bearings
      h.om += (tq - Fx * R) / 2.2 * dt / (1 + pk / den * R * R * dt / 2.2); const db = brk * R / 2.2 * dt; h.om = Math.abs(h.om) < db ? 0 : h.om - Math.sign(h.om) * db;
      h.th += h.om * dt; h.slip = surf - vl; h.vs.copy(pv);
      const Fv = T.c.copy(h.n).multiplyScalar(N).addScaledVector(tf, Fx - Rc).addScaledVector(tl, Fy); T.F.add(Fv); T.T.add(arm.cross(Fv));
    }
    this.power = used;
    for (const c of this.hull) {                                                                     // belly, helmets and antenna can touch down too
      const r = T.a.copy(c).applyQuaternion(q), x = p.x + r.x, y = p.y + r.y, z = p.z + r.z, d = g.height(x, z) - y; if (d <= 0) continue;
      const n = g.normal(x, z, T.b, .2), pv = T.c.copy(w).cross(r).add(v), vn = pv.dot(n), N = Math.max(0, Math.min(14000, 22000 * d - 900 * vn)); if (vn < -.7) this.bump = 1;
      const vt = pv.addScaledVector(n, -vn), s = vt.length(), F = T.wh.copy(n).multiplyScalar(N); if (s > 1e-3) F.addScaledVector(vt, -Math.min(.7 * N, s * 500) / s); T.F.add(F); T.T.add(r.cross(F));
    }
    v.addScaledVector(T.F, dt / M); T.iq.copy(q).invert(); const tb = T.T.applyQuaternion(T.iq), wb = T.a.copy(w).applyQuaternion(T.iq);
    const Lx = I.x * wb.x, Ly = I.y * wb.y, Lz = I.z * wb.z; wb.x += (tb.x - (wb.y * Lz - wb.z * Ly)) / I.x * dt; wb.y += (tb.y - (wb.z * Lx - wb.x * Lz)) / I.y * dt; wb.z += (tb.z - (wb.x * Ly - wb.y * Lx)) / I.z * dt; wb.multiplyScalar(1 - .06 * dt); wb.z *= 1 - .9 * dt; if (!this.wheels.some(h => h.touch)) { wb.x *= 1 - .8 * dt; wb.z *= 1 - .8 * dt; }
    // sport power only: gyros hold the rover level in flight, where 1/6 g leaves seconds to tumble
    if (mode === MODES.SPORT && this.wheels.filter(h => h.load > 20).length < 2 && up.y > -.2) { const k = 1 - 2.4 * dt, l = T.b.set(0, 1, 0).applyQuaternion(T.iq); wb.x = wb.x * k + l.z * 5.5 * dt; wb.z = wb.z * k - l.x * 5.5 * dt; } // crew leaning into it
    if (as < .06 && Math.abs(this.drive) < .03) { // standing still: soil holds until the slope beats its friction angle
      const u = T.u, vn = v.dot(u), hold = u.y > .84 && this.wheels.filter(h => h.touch).length > 2 ? Math.max(0, 1 - 70 * dt) : 1 - 5 * dt; v.addScaledVector(u, -vn).multiplyScalar(hold).addScaledVector(u, vn); wb.multiplyScalar(1 - 5 * dt); }
    w.copy(wb).applyQuaternion(q); p.addScaledVector(v, dt); const a = w.length() * dt; if (a > 1e-9) q.premultiply(T.dq.setFromAxisAngle(T.b.copy(w).normalize(), a)).normalize(); this.odo += as * dt;
  }
  attach(gltf) {
    const o = this.obj = new THREE.Group(), body = this.body = gltf.scene; body.position.y = -COM; o.add(body); const f = n => body.getObjectByName(n);
    for (const h of this.wheels) { h.kn = f('steer_' + h.id); h.arm = f('arm_' + h.id); h.wh = f('wheel_' + h.id); h.ky = h.kn.position.y; h.wq = h.wh.quaternion.clone(); }
    this.dish = f('dish'); this.tv = f('tvcam'); this.crewL = f('crew_L'); this.crewR = f('crew_R'); return o;
  }
  sway(dt) { // suited crew on webbing seats: loose springs pushed around by the chassis
    const s = this._s ??= { v: V(), a: V(), q: new THREE.Quaternion(), c: [[52, 5.2], [44, 4.4]].map(([k, d]) => ({ k, d, x: V(), u: V() })), e: new THREE.Euler(), o: V() };
    s.a.copy(this.v).sub(s.v).divideScalar(dt).clampLength(0, 14).applyQuaternion(s.q.copy(this.q).invert()); s.v.copy(this.v);
    s.c.forEach((c, i) => { const o = i ? this.crewR : this.crewL, n = 4, h = dt / n; for (let j = 0; j < n; j++) { c.u.addScaledVector(c.x, -c.k * h).addScaledVector(s.a, -h).multiplyScalar(1 - c.d * h); c.x.addScaledVector(c.u, h); } c.x.clampLength(0, .16);
      const px = i ? .40 : -.40; s.e.set(c.x.z * .95, 0, -c.x.x * .95); o.rotation.copy(s.e); s.o.set(px, .88, .1); o.position.copy(s.o).sub(s.o.applyEuler(s.e)); o.position.y += Math.max(-.012, Math.min(.05, c.x.y * .3)); });
  }
  sync(earth) {
    if (this.wu) this.wheels.forEach((h, i) => { const f = h.fx = (h.fx ?? 0) + ((h.touch ? h.flex ?? 0 : 0) - (h.fx ?? 0)) * .4; this.wu[i].set(h.c.x, h.c.y, h.c.z, f); this.wn[i].copy(h.n); });
    this.obj.position.copy(this.p); this.obj.quaternion.copy(this.q); const rx = this._rx ??= new THREE.Quaternion(), X = this._X ??= new THREE.Vector3(1, 0, 0);
    for (const h of this.wheels) { const s = Math.min(.16, h.s); h.vis = (h.vis ?? 0) + (s - (h.vis ?? 0)) * .5; h.kn.position.y = h.ky + h.vis; h.kn.rotation.y = -h.a; h.arm.rotation.z = h.sx * Math.atan(h.vis / .32); h.wh.quaternion.copy(h.wq).multiply(rx.setFromAxisAngle(X, -h.sx * h.th)); }
    const d = this._d ??= V(); d.copy(earth).applyQuaternion(this._iq ??= new THREE.Quaternion()).copy(earth); this._iq.copy(this.q).invert(); d.applyQuaternion(this._iq); this.dish.quaternion.setFromUnitVectors(this._Y ??= new THREE.Vector3(0, 1, 0), d);
  }
}
