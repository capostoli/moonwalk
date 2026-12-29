/** Test driver: steers at a point, slows for steep ground. Used from the console: __g.pilot(x, z, seconds) */
export function pilot(g, x, z, sec, stop = 25) {
  const r = g.rover, log = { max: 0, tips: 0, air: 0, bump: 0 }; g.hold = false; const n = sec * 60, R = g.render; g.render = null; let i = 0;
  for (; i < n; i++) {
    const dx = x - r.p.x, dz = z - r.p.z, d = Math.hypot(dx, dz); if (d < stop) break; const e = ((Math.atan2(dx, -dz) * 180 / Math.PI - r.heading + 540) % 360) - 180;
    g.auto = { t: Math.abs(e) > 50 && r.speed > 4 ? 0 : 1, s: Math.max(-1, Math.min(1, e / 25)), b: 0 }; g.sim(1 / 60);
    log.max = Math.max(log.max, r.speed * 3.6); if (r.wheels.every(w => !w.touch)) log.air++; log.bump = Math.max(log.bump, r.bump); (log.h ??= []).push([i, r.speed * 3.6, r.up.y, r.wheels.filter(w => w.touch).length, r.in.steer, r.w.length(), r.bump, r.p.x, r.p.z].map(v => +v.toFixed(2))); if (log.h.length > 150) log.h.shift(); if (r.up.y < .3) { log.tips++; (log.at ??= []).push(log.h.filter((_, j) => j % 10 === 0)); log.h = []; r.place(r.p.x, r.p.z, -r.heading * Math.PI / 180); }
  }
  g.auto = { t: 0, s: 0, b: 1 }; for (let k = 0; k < 240; k++) g.sim(1 / 60); g.auto = null; g.tracks.skip(); g.render = R; g.hold = true; return { ...log, sec: i / 60, x: Math.round(r.p.x), z: Math.round(r.p.z), left: Math.round(Math.hypot(x - r.p.x, z - r.p.z)) };
}

/** Framing helpers for screenshots. */
export function devtools(g) {
  const H = (x, z) => g.terrain.height(x, z);
  g.drive = (n, a, dt = 1 / 60) => { g.auto = a; g.hold = false; for (let i = 0; i < n; i++) g.tick(dt); g.hold = true; };
  g.at = (x, y, z, tx, ty, tz, fov) => { g.freeCam = { p: [x, H(x, z) + y, z], t: [tx, H(tx, tz) + ty, tz], fov }; g.settle(); };
  g.rel = (f, r, y, tf, tr, ty, fov) => { const p = g.rover.p, h = g.rover.heading * Math.PI / 180, s = Math.sin(h), c = Math.cos(h), X = (a, b) => [p.x + s * a + c * b, p.z - c * a + s * b], [x, z] = X(f, r), [u, v] = X(tf, tr); g.freeCam = { p: [x, H(x, z) + y, z], t: [u, p.y - .74 + ty, v], fov }; g.settle(); };
  g.settle = (n = 30) => { const h = g.hold; g.hold = true; for (let i = 0; i < n; i++) g.tick(.05); g.hold = h; };
}
