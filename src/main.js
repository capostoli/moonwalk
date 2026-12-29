import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Terrain } from './terrain.js'; import { Rover, MODES } from './rover.js'; import { Rocks } from './rocks.js'; import { SunShadows } from './shadows.js';
import { Tracks } from './tracks.js'; import { Dust } from './dust.js'; import { Sky } from './sky.js'; import { Sound } from './audio.js'; import { solidify, grime } from './solid.js'; import { Hud } from './hud.js'; import { Race } from './race.js'; import { SITES } from './sites.js'; import { pilot, devtools } from './autopilot.js';

const $ = s => document.querySelector(s), Q = new URLSearchParams(location.search), V3 = THREE.Vector3;
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, .08, 600000); cam.layers.enableAll(); scene.add(cam);
const terrain = new Terrain(renderer), snd = new Sound(), E0 = 20;
const S = window.__g = { renderer, scene, cam, terrain, THREE, state: 'load', time: 0, view: 0, sun: 1, orbit: { yaw: 0, pitch: .22, dist: 7.5 }, keys: {}, photo: false, exposure: 1, ev: 0, done: new Set(), battery: 1 };

// ---------------------------------------------------------------- final image
let rt, bloom; const fu = { t: { value: null }, uE: { value: 1 }, uT: { value: 0 }, uTV: { value: 0 }, uR: { value: new THREE.Vector2() } };
const post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: fu, vertexShader: 'out vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: /* glsl */`precision highp float; in vec2 u; out vec4 o; uniform sampler2D t; uniform float uE, uT, uTV; uniform vec2 uR;
    float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    vec3 film(vec3 x){ // reversal-film style curve: firm toe, long shoulder
      x*=.62; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){ vec2 d=u-.5; float r2=dot(d,d); vec3 c=texture(t,u).rgb; if(uTV>.5){ vec2 q=(floor(u*vec2(420.,300.))+.5)/vec2(420.,300.); q=mix(u,q,.55); float n=h(vec2(floor(u.y*300.),floor(uT*24.)))-.5; q.x+=n*.0012; c=vec3(texture(t,q+vec2(.0016,0.)).r,texture(t,q).g,texture(t,q-vec2(.0016,0.)).b)*1.12; c+=n*.012; } c*=uE*(1.-.55*r2);
      c=film(c); c=mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); float l=dot(c,vec3(.3,.6,.1)); c+=(h(gl_FragCoord.xy+fract(uT)*917.)-.5)*mix(.030,.016,l); o=vec4(c,1.); }` })); post.frustumCulled = false;
const pcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, +(Q.get('pr') ?? 1.5)) * (S.scale ?? 1); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  const W = Math.floor(w * pr), H = Math.floor(h * pr); rt?.dispose(); const dt = new THREE.DepthTexture(W, H, THREE.FloatType); rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4, depthTexture: dt }); fu.t.value = rt.texture; fu.uR.value.set(W, H);
  if (!bloom) { bloom = new UnrealBloomPass(new THREE.Vector2(W, H), .10, .6, 1.0); } bloom.setSize(W, H); S.H = H;
}
addEventListener('resize', resize);

// ---------------------------------------------------------------- sun position: hour angle east of the meridian
export const SUNS = [{ name: 'EVA 1', h: 70 }, { name: 'EVA 2', h: 58 }, { name: 'EVA 3', h: 46 }, { name: 'Landing day', h: 79 }, { name: 'Noon', h: 8 }];
let pFull = true, race, sky, shadows, pmrem, envScene, rover, rocks, tracks, dust, hud, envRT;
function setSun(i) {
  S.sun = i; const d = sky.setSun(SUNS[i].h); terrain.setSun(d); shadows.invalidate(); const e = d.y;
  // meter off a flat patch of mare, side lit
  S.meter = 0; terrain.uniforms.uAmb.value = .009;
  envScene.u.s.value.copy(d); const n = pmrem.fromScene(envScene, .02, .1, 100); envRT?.dispose(); envRT = n; scene.environment ??= n.texture; pFull = true; sunLight.position.copy(d);
  document.querySelectorAll('#suns button').forEach((b, k) => b.classList.toggle('sel', k === i));
}
const sunLight = new THREE.DirectionalLight(0xfffaf2, E0); scene.add(sunLight, sunLight.target);
{ envScene = new THREE.Scene(); envScene.u = { s: { value: new V3() }, e: { value: E0 } }; envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: envScene.u, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; uniform vec3 s; uniform float e; void main(){ vec3 v=normalize(d); float g=smoothstep(.03,-.04,v.y+.02*sin(v.x*9.)*cos(v.z*7.)); float ph=dot(v,s); vec3 c=vec3(.034,.031,.0275)*e*(.35+s.y)*(1.+1.1*pow(max(0.,-ph),2.)); gl_FragColor=vec4(c*g,1.); }' }))); }

// ---------------------------------------------------------------- boot
const local = (lat, lon) => { const m = terrain.meta, k = Math.PI / 180 * m.radius; return [(lon - m.lon0) * k * Math.cos(m.lat0 * Math.PI / 180), -(lat - m.lat0) * k]; };
async function boot() {
  const bar = $('#load i'), stat = $('#stat'), gl = new GLTFLoader(), prog = p => bar.style.width = p * 90 + '%'; resize();
  const [, rv, rk, st, gt] = await Promise.all([terrain.load('terrain/', prog), gl.loadAsync('models/rover.glb'), gl.loadAsync('models/rocks.glb'), gl.loadAsync('models/site.glb'), gl.loadAsync('models/gate.glb')]);
  stat.textContent = 'Casting mountain shadows'; await new Promise(r => setTimeout(r, 30));
  pmrem = new THREE.PMREMGenerator(renderer); sky = S.sky = new Sky(scene, terrain.meta.lat0, terrain.meta.lon0);
  shadows = S.shadows = new SunShadows(renderer, scene, terrain.uniforms); tracks = S.tracks = new Tracks(renderer, terrain.uniforms); dust = S.dust = new Dust(terrain.uniforms); scene.add(terrain.mesh, dust.mesh);
  const geos = [...Array(8)].map((_, k) => [0, 1].map(l => rk.scene.getObjectByName(`rock${k}_${l}`).geometry)); rocks = S.rocks = new Rocks(terrain, geos); scene.add(rocks.group); rocks.keep.push([0, 0, 14]);
  for (const s of SITES) {
    if (s.rille) { let x = -900; while (x > -3500 && terrain.macro(x, 250) > terrain.macro(x + 120, 250) - 26) x -= 10; s.x = x + 95; s.z = 250; }
    else { let [x, z] = local(s.lat, s.lon); if (s.id !== 'george') { let b = 1e9, bx = x, bz = z; for (let i = -300; i <= 300; i += 20) for (let j = -300; j <= 300; j += 20) { const h = terrain.macro(x + i, z + j) - (terrain.macro(x + i + 260, z + j) + terrain.macro(x + i - 260, z + j) + terrain.macro(x + i, z + j + 260) + terrain.macro(x + i, z + j - 260)) / 4; if (h < b) { b = h; bx = x + i; bz = z + j; } } x = bx; z = bz; } s.x = x + s.off[0]; s.z = z + s.off[1]; }
  }
  // the landing site, at LROC-surveyed positions
  const put = (n, x, z, ry, r) => { const o = st.scene.getObjectByName(n), a = new V3(), g = new THREE.Group(), pts = r ? [[r, 0], [-r, 0], [0, r], [0, -r]].map(([i, j]) => terrain.height(x + i, z + j)) : null; let y = terrain.height(x, z); if (r) { y = (pts[0] + pts[1] + pts[2] + pts[3]) / 4; a.set(pts[1] - pts[0], 2 * r, pts[3] - pts[2]).normalize(); g.quaternion.setFromUnitVectors(new V3(0, 1, 0), a); } g.position.set(x, y - (r > 2 ? .06 : .01), z); o.position.set(0, 0, 0); o.rotation.y = ry; g.add(o); scene.add(g); g.updateMatrixWorld(true); g.traverse(q => { q.layers.enable(2); q.matrixAutoUpdate = false; }); return g; };
  const [ax, az] = local(26.13406, 3.62991), [lx, lz] = local(26.13341, 3.62850), W = terrain.uniforms.uWalk.value; S.site = [put('LM', 0, 0, Math.PI / 2, 4.2), put('flag', -9, -7.5, 2.5), put('alsep', ax, az, .4, .6), put('lrrr', lx, lz, Math.PI, .5)];
  for (const g of S.site) solidify(g, terrain, { default: .22, gold_foil: .10, amber_foil: .14, silver_foil: .12, lm_glass: .05, flag_red: .12, flag_white: .12, flag_blue: .12, quartz: .1, nozzle: .2 });
  W[0].set(-4, -1, 17, 0); W[1].set(ax, az, 9, 0); W[2].set(lx, lz, 6, 0); W[3].set(4, -13, 7, 0); rocks.keep.push([ax, az, 5], [lx, lz, 2], [-9, -7.5, 1.5]);
  rover = S.rover = new Rover(rocks); scene.add(rover.attach(rv)); rover.wu = [0, 1, 2, 3].map(() => new THREE.Vector4()); rover.wn = [0, 1, 2, 3].map(() => new V3(0, 1, 0)); for (const w of rover.wheels) w.wh.traverse(o => { if (o.isMesh && !o.material.userData.wh) { o.material = o.material.clone(); o.material.defines = { ...o.material.defines, FLEX: 1 }; Object.assign(o.material.userData, { wh: rover.wu, wn: rover.wn }); } }); solidify(rover.obj, terrain, { default: .42, gold_foil: .1, silver_foil: .18, visor: .02, gold_mesh: .15, suit: .34, beta_cloth: .42, fender: .55, dial: .05, wire: .5, titanium: .5, black: .3, red: .2 }, true);
  terrain.soft(0, 0); hud = S.hud = new Hud(terrain, rover, S); race = S.race = new Race(scene, terrain, rocks, gt.scene); load();
  for (const [i, s] of SUNS.entries()) { const b = document.createElement('button'); b.textContent = s.name; b.onclick = () => setSun(i); $('#suns').append(b); }
  for (const m of Object.values(MODES)) { const b = document.createElement('button'); b.textContent = m === MODES.REAL ? 'Real, 14 km/h' : 'Sport, 40 km/h'; b.onclick = () => setMode(m); b._m = m; $('#modes').append(b); }
  await (S.extra?.() ?? 0); setSun(+(Q.get('sun') ?? 0)); setMode(MODES.SPORT); spawn();
  bar.style.width = '100%'; $('#load').hidden = true; stat.hidden = true; $('#go').hidden = false; S.state = 'menu'; S.ready = true; renderer.setAnimationLoop(frame);
}
function setMode(m) { rover.mode = m; document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('sel', b._m === m)); }
function spawn() { if (S.saved?.p) rover.place(...S.saved.p); else rover.place(4, -13, -250 * Math.PI / 180); for (let i = 0; i < 480; i++) rover.step(1 / 240); }
const SAVE = 'moonwalk.traverse';
function load() { try { const d = S.saved = JSON.parse(localStorage.getItem(SAVE)); if (!d) return; S.done.clear(); d.done.forEach(i => S.done.add(i)); hud.mass = d.mass; S.time = d.time; S.battery = d.battery; rover.odo = d.odo; $('[data-start=traverse]').textContent = 'Continue the traverse'; } catch { S.saved = null; } }
S.save = clear => { if (clear) localStorage.removeItem(SAVE); else if (S.kind === 'traverse' && !S.over) localStorage.setItem(SAVE, JSON.stringify({ done: [...S.done], mass: hud.mass, time: S.time, battery: S.battery, odo: rover.odo, p: [rover.p.x, rover.p.z, -rover.heading * Math.PI / 180] })); };
function start(kind) {
  const resume = S.kind === kind && !(kind === 'race' && !race.on); const was = S.kind; S.kind = kind; S.state = 'play'; $('#menu').hidden = true; $('#hud').classList.remove('off'); S.orbit.yaw = 0; snd.start(); if (resume) return; if (was === 'traverse') S.save(); if (kind === 'traverse' || S.saved) $('[data-start=traverse]').textContent = 'Continue the traverse';
  if (kind !== 'race') race.stop(); snd.quindar(); $('#card').hidden = true; first = true;
  if (kind === 'traverse') { if (was) { load(); spawn(); } const n = SITES.find(s => !S.done.has(s.id)) ?? null; hud.target(n); hud.say(n ? `Drive to ${n.name}. Follow the bearing at the top of the screen.` : 'All samples aboard. Drive back to the lunar module.', 7); }
  else if (kind === 'race') race.begin(rover, hud, S); else hud.target(null);
}
document.querySelectorAll('[data-start]').forEach(b => b.onclick = () => start(b.dataset.start));

// ---------------------------------------------------------------- input
const VIEWS = ['chase', 'commander', 'television', 'low'];
addEventListener('keydown', e => {
  if (e.repeat) return; S.keys[e.code] = 1; if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (S.state !== 'play') { if (e.code === 'Escape' && S.kind) start(S.kind); return; }
  if (e.code === 'KeyC') { S.view = (S.view + 1) % VIEWS.length; S.orbit.yaw = 0; } if (e.code === 'KeyT') { setSun((S.sun + 1) % SUNS.length); hud.say('Sun: ' + SUNS[S.sun].name, 2); }
  if (e.code === 'KeyG') { setMode(rover.mode === MODES.REAL ? MODES.SPORT : MODES.REAL); hud.say(rover.mode === MODES.REAL ? 'Real LRV power' : 'Sport power', 2); }
  if (e.code === 'KeyR') { rover.place(rover.p.x, rover.p.z, -rover.heading * Math.PI / 180); }
  if (e.code === 'KeyP') setPhoto(!S.photo); if (e.code === 'Escape') { S.state = 'menu'; $('#menu').hidden = false; $('#hud').classList.add('off'); setPhoto(false, true); S.save(); }
});
addEventListener('keyup', e => { S.keys[e.code] = 0; }); addEventListener('blur', () => { S.keys = {}; });
let drag = 0; const cv = $('#gl'); cv.addEventListener('pointerdown', e => { drag = 1; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointerup', () => { drag = 0; S.idle = 0; });
cv.addEventListener('pointermove', e => { if (!drag) return; S.orbit.yaw -= e.movementX * .005; S.orbit.pitch = Math.max(-.6, Math.min(1.4, S.orbit.pitch + e.movementY * .004)); S.idle = -2; });
cv.addEventListener('wheel', e => { S.orbit.dist = Math.max(3, Math.min(60, S.orbit.dist * Math.exp(e.deltaY * .001))); }, { passive: true });
{ const g = $('#reseau'); let h = ''; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const x = 10 + i * 20, y = 10 + j * 20, k = i === 2 && j === 2 ? 1.5 : .8; h += `<path d="M${x - k * .6} ${y}H${x + k * .6}M${x} ${y - k}V${y + k}" stroke="#000c" stroke-width="1" vector-effect="non-scaling-stroke"/>`; } g.innerHTML = h; }
function setPhoto(on, menu) { S.photo = on; $('#hud').classList.toggle('off', on || !!menu); $('#reseau').style.display = on ? 'block' : 'none'; }
const PAD = { 1: 'KeyR', 2: 'KeyE', 3: 'KeyC', 4: 'KeyT', 5: 'KeyG', 8: 'KeyP', 9: 'Escape' }, held = {};
const gamepad = () => [...(navigator.getGamepads?.() ?? [])].find(p => p?.connected);
function padButtons() { const p = gamepad(); if (!p) return; for (const i in PAD) { const d = !!p.buttons[i]?.pressed; if (d !== !!held[i]) { held[i] = d; dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: PAD[i] })); } } }
function input(dt) {
  const k = S.keys, i = rover.in, pad = gamepad(); let t = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), s = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), b = k.Space ? 1 : 0;
  if (pad) { const a = v => Math.abs(v) < .12 ? 0 : v; t = t || (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0); s = s || a(pad.axes[0] ?? 0); b = b || +pad.buttons[0].pressed; S.orbit.yaw -= a(pad.axes[2] ?? 0) * dt * 2.4; S.orbit.pitch += a(pad.axes[3] ?? 0) * dt * 1.4; }
  if (t < 0 && rover.speed > .8) { b = Math.max(b, -t); t = 0; } if (t > 0 && rover.speed < -.8) { b = 1; t = 0; }
  if (S.battery <= 0) t *= .25; if (S.auto) ({ t, s, b } = S.auto); i.throttle = t; i.steer = s; i.brake = b;
}

// ---------------------------------------------------------------- dust from each wheel
const tmp = new V3(), tv = new V3(), nn = new V3();
function throwDust(dt) {
  const f = new V3(0, 0, -1).applyQuaternion(rover.q), r = new V3(1, 0, 0).applyQuaternion(rover.q);
  for (const w of rover.wheels) {
    tracks.add(w.id, w.c.x, w.c.z, Math.min(.05, .006 + w.z), Math.min(1, Math.abs(w.slip) / 3), w.touch && w.load > 5); if (!w.touch || w.load < 20) continue; rocks.press(w.c.x, w.c.z, w.load, r.x * Math.cos(w.a) - f.x * Math.sin(w.a), r.z * Math.cos(w.a) - f.z * Math.sin(w.a), dt);
    const rim = Math.abs(w.om * .409), sl = Math.abs(w.slip), rate = Math.min(16000, rim * rim * 620 + sl * 6000 + rim * 1100) * Math.min(1.4, w.load / 280); w.acc = (w.acc ?? 0) + rate * dt; const dir = Math.sign(w.om) || 1, cs = Math.cos(w.a), sn = Math.sin(w.a);
    const g1 = Math.sin(w.th * 9.7 + w.sx) * .5 + Math.sin(w.th * 23.3) * .3; while (w.acc > 1) { w.acc--; const fan = Math.random(), th = .06 + fan * Math.sqrt(fan) * 1.12, sp = Math.min(6, rim) * (.28 + .78 * Math.min(1, Math.max(0, .5 + .5 * g1 + (Math.random() - .5) * .75))), o = (Math.random() - .5) * .23;
      tv.copy(f).multiplyScalar(cs).addScaledVector(r, sn); tmp.copy(w.c).addScaledVector(tv, -dir * .08).addScaledVector(r, o); tmp.y += .01;
      // leaves the rim tangentially: backward relative to the hub, carried forward with the rover
      const vx = rover.v.x - tv.x * dir * sp * Math.cos(th), vz = rover.v.z - tv.z * dir * sp * Math.cos(th), vy = sp * Math.sin(th) + Math.random() * .12, sc = .10 + rim * .055;
      const v = nn.set(vx + r.x * (o * 1.6 + (Math.random() - .5) * sc) * (1 + sl * .3), vy, vz + r.z * (o * 1.6 + (Math.random() - .5) * sc) * (1 + sl * .3)); let life = 2 * vy / 1.62 + .06; const gx = tmp.x + v.x * life, gz = tmp.z + v.z * life, dh = terrain.macro(gx, gz) - terrain.macro(tmp.x, tmp.z); life = (vy + Math.sqrt(Math.max(.01, vy * vy - 3.24 * dh))) / 1.62 + .03;
      dust.emit(tmp, v, S.time - Math.random() * dt, life); }
  }
}

function bumpInto(x, z, r) { const dx = rover.p.x - x, dz = rover.p.z - z, d = Math.hypot(dx, dz), R = r + 1.3; if (d >= R) return; const nx = dx / d, nz = dz / d, vn = rover.v.x * nx + rover.v.z * nz; rover.p.x = x + nx * R; rover.p.z = z + nz * R; if (vn < 0) { rover.v.x -= nx * vn * 1.15; rover.v.z -= nz * vn * 1.15; if (vn < -.6) rover.bump = 1; } }
// ---------------------------------------------------------------- cameras
const cp = new V3(), ct = new V3(), cq = new THREE.Quaternion(), cy = { yaw: 0 }; let shake = 0, first = true;
function camera(dt) {
  const v = VIEWS[S.view], o = S.orbit, q = rover.q, p = rover.p; S.idle = (S.idle ?? 0) + dt; if (S.idle > 1.5 && !drag && Math.abs(rover.speed) > 1 && !S.photo) { o.yaw *= Math.exp(-dt * 1.6); o.pitch += (.20 - o.pitch) * (1 - Math.exp(-dt * 1.2)); }
  const hd = -rover.heading * Math.PI / 180; let dy = Math.atan2(Math.sin(hd - cy.yaw), Math.cos(hd - cy.yaw)); cy.yaw += dy * (first ? 1 : 1 - Math.exp(-dt * 3.2)); shake += (rover.bump - shake) * Math.min(1, dt * 20);
  const on = v === 'commander';
  if (v === 'chase' || v === 'low') {
    const D = v === 'low' ? Math.min(o.dist, 4.6) : o.dist, a = cy.yaw + o.yaw + (v === 'low' ? .55 : 0), pit = v === 'low' ? Math.min(o.pitch, .22) - .16 : o.pitch, tgt = ct.set(p.x, p.y + (v === 'low' ? .1 : .55), p.z), want = tmp.set(Math.sin(a) * Math.cos(pit), Math.sin(pit), Math.cos(a) * Math.cos(pit)).multiplyScalar(D).add(tgt);
    if (first) cp.copy(want); else { cp.add(tv.copy(rover.v).multiplyScalar(dt)); cp.lerp(want, 1 - Math.exp(-dt * 7)); } const m = terrain.height(cp.x, cp.z) + .32; if (cp.y < m) cp.y = m;
    cam.position.copy(cp); cam.lookAt(tgt); cam.fov = (v === 'low' ? 42 : 46) + Math.min(9, Math.abs(rover.speed) * .8);
  } else {
    tmp.set(...(on ? [-.40, 1.63 - .74, -.02] : [.36, 1.36 - .74, -1.95])).applyQuaternion(q).add(p); cam.position.copy(tmp); cq.setFromEuler(new THREE.Euler(-(o.pitch - .20) - (on ? .34 : .03), o.yaw, 0, 'YXZ')); cam.quaternion.copy(q).multiply(cq); cam.fov = on ? 78 : 38;
  }
  const isTV = v === 'television' && !S.freeCam ? 1 : 0; if (isTV !== fu.uTV.value) { fu.uTV.value = isTV; $('#tv').classList.toggle('on', !!isTV); }
  if (shake > .02 && !S.photo) { cam.rotateZ((Math.random() - .5) * shake * .006); cam.rotateX((Math.random() - .5) * shake * .010); }
  if (S.freeCam) { cam.position.set(...S.freeCam.p); cam.lookAt(...S.freeCam.t); cam.fov = S.freeCam.fov ?? 45; }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(); first = false;
}

// Eye adaptation: meter the ground the camera is actually facing with the same reflectance model the shader uses.
function hapke(m0, m, cg) { const w = .238, b = .27, b2 = b * b, tg = Math.sqrt(Math.max(0, (1 - cg) / (1 + cg + 1e-4))), B = 1.45 / (1 + tg / .075), P = .78 * (1 - b2) / (1 - 2 * b * cg + b2) ** 1.5 + .22 * (1 - b2) / (1 + 2 * b * cg + b2) ** 1.5, y = Math.sqrt(1 - w); return w / 12.566 * m0 / (m0 + m) * ((1 + B) * P + (1 + 2 * m0) / (1 + 2 * m0 * y) * (1 + 2 * m) / (1 + 2 * m * y) - 1); }
function meter(dt) {
  const s = sky.sunDir, d = tv; let sum = 0, n = 0; cam.getWorldDirection(d); const yaw = Math.atan2(d.x, -d.z), pit = Math.min(-.06, Math.asin(d.y));
  for (const a of [-.45, 0, .45]) for (const q of [0, .12, .35]) { const p = Math.max(-1.45, Math.min(-.05, pit + .1 - q)), c = Math.cos(p), x = -Math.sin(yaw + a) * c, y = -Math.sin(p), z = Math.cos(yaw + a) * c; sum += Math.log(hapke(Math.max(.03, s.y), y, x * s.x + y * s.y + z * s.z)); n++; }
  const L = Math.exp(sum / n) * E0, lit = terrain.sunlit(cam.position.x, cam.position.z), t = Math.log(.25 / Math.pow(L, .88) / Math.pow(.42, .12) / (.45 + .55 * lit)); S.meter = S.meter ? S.meter + (t - S.meter) * (1 - Math.exp(-dt * 2.2)) : t; S.exposure = Math.exp(S.meter);
}
let last = 0; const DT = 1 / 240;
let ema = 0, warm = 0;
function adapt(ms) { // drop resolution before frame rate if the GPU cannot keep up
  if (document.hidden || ms > 200 || S.state !== 'play') { warm = 0; return; } ema += (ms - ema) * .04; if (++warm < 150) return; const s = S.scale ?? 1;
  if (ema > 21 && s > .5) { S.scale = Math.max(.5, s * .85); if (S.scale < .7) terrain.uniforms.uQuality.value = 0; resize(); warm = 0; }
}
function frame(now) { adapt(now - last); const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; tick(dt); }
function sim(dt) {
  S.time += dt; input(dt); race.update(dt); rover.bump *= Math.exp(-dt * 9); const n = Math.max(1, Math.ceil(dt / DT - .01)); for (let i = 0; i < n; i++) rover.step(dt / n); // whole steps every frame, so motion is even at any refresh rate
  bumpInto(0, 0, 4.4); const [ax, az] = local(26.13406, 3.62991); bumpInto(ax, az, 1.6); throwDust(dt); S.battery = Math.max(0, S.battery - (rover.power / .7 + 40) * dt / 3.1e7);
}
function tick(dt) {
  padButtons();
  const play = S.state === 'play';
  if (play && !S.hold) { sim(dt); if (dt > 0) rover.sway(dt); hud.update(dt, snd); snd.update(rover.speed, Math.abs(rover.drive), rover.bump); }
  else if (S.state === 'menu') { S.menuT = (S.menuT ?? 0) + dt; S.orbit.yaw = S.kind ? S.orbit.yaw + dt * .03 : .80 + Math.sin(S.menuT * .05) * .35; S.orbit.pitch = .06; if (!S.kind) S.orbit.dist = 8; }
  rover.sync(sky.earthDir); camera(dt); meter(dt); render();
}
// Live reflections: the real surroundings rendered into a small cube, one face a frame, then filtered for every roughness.
const PN = 192, pRT = new THREE.WebGLCubeRenderTarget(PN, { type: THREE.HalfFloatType }), pc = new THREE.CubeCamera(.4, 3e5, pRT), pAt = new V3(1e9, 0, 0); let pf = 0, pOut = [], pi = 0;
pc.coordinateSystem = renderer.coordinateSystem; pc.updateCoordinateSystem();
S.probe = all => {
  if (pf === 0) { if (!all && pAt.distanceTo(rover.p) < 6) return; pAt.copy(rover.p); pc.position.copy(rover.p); pc.position.y += .9; pc.updateMatrixWorld(true); }
  const hide = [rover.obj, dust.mesh, sky.sun, sky.stars], was = hide.map(o => o.visible), q = terrain.uniforms.uQuality.value, env = scene.environment; hide.forEach(o => o.visible = false); terrain.uniforms.uQuality.value = 0; scene.environment = null; renderer.setClearColor(0, 1);
  do { const f = pc.children[pf]; terrain.update(f); renderer.setRenderTarget(pRT, pf); renderer.clear(); renderer.render(scene, f); pf = (pf + 1) % 6; } while (all && pf);
  hide.forEach((o, i) => o.visible = was[i]); terrain.uniforms.uQuality.value = q; scene.environment = env;
  if (pf === 0) { pi ^= 1; pOut[pi] = pmrem.fromCubemap(pRT.texture, pOut[pi]); scene.environment = pOut[pi].texture; }
};
function render() {
  renderer.info.reset(); rocks.update(rover.p.x, rover.p.z); if (rocks.changed) { rocks.changed = false; shadows.c[1].at.x = 1e9; }
  sky.update(cam, E0); tracks.update(rover.p.x, rover.p.z); rover.obj.updateMatrixWorld(); grime.value.set(1 - Math.exp(-rover.odo / 2200), rover.p.y - .74, VIEWS[S.view] === 'commander' && !S.freeCam ? .36 : 0); shadows.render(rover.p, sky.sunDir); S.probe(pFull); pFull = false; terrain.update(cam); // after the probe, which borrows the ground mesh
  const l = terrain.sunlit(rover.p.x, rover.p.z), e = sky.sunDir.y; dust.u.uL.value.setRGB(.26, .243, .222).multiplyScalar(E0 / 9 * l * (.35 + e)); dust.u.uSun.value.copy(sky.sunDir); dust.update(S.time, S.H);
  fu.uE.value = S.exposure * 2 ** S.ev; fu.uT.value = S.time + performance.now() * .001 % 1;
  renderer.setRenderTarget(rt); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, cam); bloom.threshold = 2.2 / fu.uE.value; bloom.render(renderer, null, rt, 0, false); renderer.setRenderTarget(null); renderer.render(post, pcam);
}
Object.assign(S, { tick, sim, pilot: (...a) => pilot(S, ...a), setSun, setMode, start, spawn, SITES, MODES, setPhoto, render }); S.beep = () => snd.quindar(.3); addEventListener('pagehide', () => S.save()); devtools(S); boot().catch(e => { console.error(e); $('#stat').textContent = 'Could not load: ' + e.message; });
