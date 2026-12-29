// Drives the rover on analytic ground and compares it with what the Apollo 15 crew reported (Mission Report 9.8.3).
import * as THREE from 'three';
import { Rover, MODES, sinkage, G } from '../src/rover.js';
const plane = deg => { const t = Math.tan(deg * Math.PI / 180); return { height: (x, z) => -z * t, normal: (x, z, o) => o.set(0, 1, t).normalize() }; }; // climbs toward -z
const make = (deg = 0, mode = MODES.REAL) => { const r = new Rover(plane(deg)); r.mode = mode; r.place(0, 0, 0); if (deg) r.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), deg * Math.PI / 180); go(r, 2, { brake: 1 }); return r; };
const go = (r, sec, i, f) => { Object.assign(r.in, { throttle: 0, steer: 0, brake: 0 }, i); for (let k = 0; k < sec * 240; k++) { r.step(1 / 240); if (f?.(k / 240)) return k / 240; } return sec; };
const slip = r => r.wheels.reduce((a, h) => a + (h.om * .409 - r.speed) / Math.max(.5, h.om * .409), 0) / 4;
let bad = 0; const ok = (name, v, lo, hi, unit = '') => { const p = v >= lo && v <= hi; bad += !p; console.log(`${p ? 'ok  ' : 'FAIL'} ${name}: ${v.toFixed(2)}${unit} (expected ${lo} to ${hi})`); };

let r = make(); ok('wheel sinkage at rest', sinkage(r.wheels[0].load) * 100, 1, 2.5, ' cm');
let z0 = r.p.z; go(r, 20, { throttle: 1 }, () => r.speed > 2.78); ok('distance to reach 10 km/h, about 3 vehicle lengths', z0 - r.p.z, 6, 13, ' m');
go(r, 15, { throttle: 1 }); ok('top speed on the level', r.speed * 3.6, 12, 14.5, ' km/h'); ok('slip at cruise', slip(r) * 100, 0, 6, ' %');
let E = 0; z0 = r.p.z; go(r, 30, { throttle: 1 }, () => { E += r.power / 240; }); ok('energy at the wheels', E / 3600 / ((z0 - r.p.z) / 1000), 20, 60, ' Wh/km');
r = make(); go(r, 30, { throttle: 1 }, () => r.speed > 2.78); z0 = r.p.z; go(r, 10, { brake: 1 }, () => r.speed < .05); ok('stopping distance from 10 km/h', z0 - r.p.z, 3, 8, ' m');
for (const d of [15, 20]) { r = make(d); go(r, 12, { throttle: 1 }); ok(`climbs ${d} degrees`, r.speed * 3.6, d < 18 ? 3 : 0.5, 14, ' km/h'); }
r = make(32); z0 = r.p.z; go(r, 10, { throttle: 1 }); ok('cannot climb 32 degrees', z0 - r.p.z, -50, 6, ' m');
r = make(15); const a = r.p.clone(); go(r, 10, { brake: 1 }); ok('parked on 15 degrees, creep in 10 s', a.distanceTo(r.p), 0, .15, ' m');
const drift = (v, th) => { r = make(); go(r, 30, { throttle: 1 }, () => r.speed * 3.6 > v); let m = 0; go(r, 3, { throttle: th, steer: 1 }, () => { const f = new THREE.Vector3(1, 0, 0).applyQuaternion(r.q); if (r.speed > .3) m = Math.max(m, Math.abs(Math.atan2(r.v.dot(f), r.speed))); }); return m * 57.3; };
ok('side slip in a full-lock turn at 2 km/h', drift(2, .25), 0, 8, ' deg'); ok('side slip in a hard turn at 11 km/h', drift(11, .5), 10, 45, ' deg'); ok('stays upright in that turn', r.up.y, .95, 1);
// across a slope: the soil must hold the rover up the hill with only a little crabbing, and it must not roll
const side = deg => { const t = Math.tan(deg * Math.PI / 180); return { height: x => x * t, normal: (x, z, o) => o.set(-t, 1, 0).normalize() }; };
const across = deg => { const r = new Rover(side(deg)); r.mode = MODES.REAL; r.place(0, 0, 0); r.q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), deg * Math.PI / 180); go(r, 2, { brake: 1 }); const x = r.p.x, z = r.p.z; go(r, 10, { throttle: .5 }); return { crab: Math.atan2(x - r.p.x, z - r.p.z) * 180 / Math.PI, tilt: Math.acos(r.up.y) * 180 / Math.PI, v: r.speed * 3.6 }; };
let s = across(15); ok('crab angle driving across 15 degrees', s.crab, 0, 12, ' deg'); ok('lean there', s.tilt, 14, 20, ' deg'); s = across(25); ok('lean across 25 degrees, no rollover', s.tilt, 23, 33, ' deg');
// in flight only gravity acts
r = make(); go(r, 10, { brake: 1 }); ok('wheel loads add up to the weight', r.wheels.reduce((a, h) => a + h.load, 0) / (700 * G) * 100, 99, 101, ' %'); r.p.y += 3; const y0 = r.p.y; go(r, 1, {}); ok('free fall in the first second', y0 - r.p.y, .80, .82, ' m');
// rolling back over your own tracks takes less work than fresh soil
const cost = () => { r.place(0, 0, 0); go(r, 2, { brake: 1 }); go(r, 10, { throttle: 1 }); const z = r.p.z; let e = 0; go(r, 10, { throttle: 1 }, () => { e += r.power / 240; }); return e / (z - r.p.z); }; r = make(); r.ruts.clear(); const fresh = cost(); ok('energy in old ruts against fresh soil', cost() / fresh * 100, 60, 95, ' %');
// halving the step must not change the result
const far = n => { const r = make(); Object.assign(r.in, { throttle: 1, steer: .15, brake: 0 }); for (let k = 0; k < 10 * n; k++) r.step(1 / n); return r.p.clone(); }; ok('path change after 10 s when the time step is halved', far(240).distanceTo(far(480)), 0, .5, ' m');
process.exit(bad ? 1 : 0);
