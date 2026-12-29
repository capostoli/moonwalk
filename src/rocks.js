import * as THREE from 'three';
import { HEIGHT, LIGHT } from './glsl.js';
const rnd = (a, b, c) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647 ^ 0x5bd1e995); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
const CLASSES = [
  { cell: 4, reach: 22, dens: 3.2, rmin: .012, rmax: .06, pow: 1.9, cap: 9000 },
  { cell: 16, reach: 110, dens: .075, rmin: .06, rmax: .30, pow: 1.9, cap: 6000 },
  { cell: 64, reach: 900, dens: .0011, rmin: .30, rmax: 2.4, pow: 1.7, cap: 6000 },
];
export class Rocks {
  constructor(terrain, geos) {
    this.t = terrain; this.group = new THREE.Group(); this.keep = [];
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: terrain.uniforms,
      vertexShader: 'precision highp sampler2D;\n' + /* glsl */`out vec3 vW, vN, vO; uniform vec3 uCam; void main(){ mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.); vW=w.xyz; vN=mat3(m)*(normal/vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz))); vO=position*length(m[0].xyz)+m[3].xyz*.37; vec2 d=w.xz-uCam.xz; w.y-=dot(d,d)/3474800.; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: 'precision highp float; precision highp sampler2D; precision highp sampler2DShadow;\n' + HEIGHT + LIGHT + /* glsl */`in vec3 vW, vN, vO; out vec4 o; uniform vec3 uCam;
        float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z); }
        void main(){ vec3 V=uCam-vW; float D=length(V); V/=D; vec3 n=normalize(vN), g=n; float k=smoothstep(25.,3.,D);
          if(k>0.){ float a=n3(vO*42.)+.5*n3(vO*110.); vec3 e=vec3(a-n3(vO*42.+vec3(.35,0,0))-.5*n3(vO*110.+vec3(.35,0,0)),a-n3(vO*42.+vec3(0,.35,0))-.5*n3(vO*110.+vec3(0,.35,0)),a-n3(vO*42.+vec3(0,0,.35))-.5*n3(vO*110.+vec3(0,0,.35))); n=normalize(n+e*.55*k); }
          float sh=macroShadow(vW.xz); if(sh>0.) sh*=objShadow(vW,g);
          float dust=smoothstep(.45,.95,n.y+.3*(n3(vO*9.)-.5)), al=mix(1.35,.95,dust)*(.86+.28*n3(vO*5.))*(.9+.2*n3(vO*60.)*k);
          vec3 w=clamp(mix(vec3(.262,.246,.228),vec3(.262,.238,.212),dust)*al,0.,.8), s2=vec3(uSun.xz/length(uSun.xz),0.);
          vec3 L=hapke(n,uSun,V,w)*uSunE*sh + w*uSunE*uAmb*(.45-.35*n.y+.6)*(1.-.5*dot(n.xz,s2.xy))*(.35+.65*clamp(uSun.y*2.2,0.,1.));
          o=vec4(L,1.); }` });
    this.sets = [[0, 1], [1, 0], [2, 0], [2, 1]].map(([cls, lod]) => ({ cls, lod, m: geos.map(g => { const im = new THREE.InstancedMesh(g[lod], this.mat, Math.ceil(CLASSES[cls].cap / 4)); im.count = 0; im.frustumCulled = false; if (cls < 2) im.layers.enable(1); if (cls === 2) { im.layers.enable(1); im.layers.enable(2); } if (cls === 1) im.layers.enable(2); this.group.add(im); return im; }) }));
    this.cells = CLASSES.map(() => new Map()); this.at = CLASSES.map(() => null);
  }
  cell(k, ix, iz) {
    const key = ix * 65536 + iz, m = this.cells[k]; let L = m.get(key); if (L) return L; L = []; m.set(key, L);
    const C = CLASSES[k], r = rnd(ix, iz, k + 7), S = C.cell, cx = (ix + .5) * S, cz = (iz + .5) * S, t = this.t;
    const e = 6, sl = Math.hypot(t.macro(cx + e, cz) - t.macro(cx - e, cz), t.macro(cx, cz + e) - t.macro(cx, cz - e)) / (2 * e), al = t.albedo(cx, cz);
    // real brightness marks fresh, blocky ground; steep rille walls shed blocks; the rest comes in clumps
    const cl = Math.sin(cx * .031 + Math.sin(cz * .023) * 2.1) * Math.sin(cz * .027 + 1.7 * Math.sin(cx * .019)), f = Math.max(.12, .75 + .85 * cl) * (1 + 5 * Math.max(0, al - 1.05)) * (1 + 7 * Math.max(0, sl - .28));
    const n = Math.floor(C.dens * S * S * Math.min(6, f) + r());
    for (let i = 0; i < n; i++) {
      const x = (ix + r()) * S, z = (iz + r()) * S, q = Math.min(C.rmax, C.rmin * Math.pow(1 - r() * .999, -1 / C.pow)), ty = Math.floor(r() * 8), yaw = r() * 6.283, tilt = (r() - .5) * .9, sq = .6 + r() * .4, bury = r();
      if (this.keep.some(([a, b, d]) => (x - a) ** 2 + (z - b) ** 2 < (d + q) ** 2)) continue;
      L.push({ x, z, r: q, ty, yaw, tilt, sq, y: t.height(x, z) + q * sq * (.45 - .5 * bury) });
    }
    return L;
  }
  update(px, pz) {
    CLASSES.forEach((C, k) => {
      const ix = Math.floor(px / C.cell), iz = Math.floor(pz / C.cell), a = this.at[k]; if (a && a[0] === ix && a[1] === iz) return; this.at[k] = [ix, iz];
      const R = Math.ceil(C.reach / C.cell), sets = this.sets.filter(s => s.cls === k), M = this._m ??= new THREE.Matrix4(), Q = this._q ??= new THREE.Quaternion(), E = this._e ??= new THREE.Euler(), P = this._p ??= new THREE.Vector3(), Sc = this._s ??= new THREE.Vector3();
      sets.forEach(s => s.m.forEach(m => m.count = 0));
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const d2 = i * i + j * j; if (d2 > R * R) continue;
        for (const o of this.cell(k, ix + i, iz + j)) {
          const d = Math.hypot(o.x - px, o.z - pz); if (o.r < d * .0011) continue;
          const s = sets.length > 1 ? sets[d < 40 + o.r * 60 ? 0 : 1] : sets[0], m = s.m[o.ty]; if (m.count >= m.instanceMatrix.count) continue;
          m.setMatrixAt(m.count++, M.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E.set(o.tilt, o.yaw, o.tilt * .7)), Sc.set(o.r, o.r * o.sq, o.r)));
        }
      }
      sets.forEach(s => s.m.forEach(m => m.instanceMatrix.needsUpdate = true));
      if (this.cells[k].size > 6000) for (const key of this.cells[k].keys()) { if (this.cells[k].size < 3000) break; this.cells[k].delete(key); }
      this.changed = true;
    });
  }
  /** Ground height including rocks big enough to matter to a wheel. */
  height(x, z) {
    let h = this.t.height(x, z);
    for (let k = 1; k < 3; k++) { const S = CLASSES[k].cell, fx = x / S, fz = z / S, ix = Math.floor(fx), iz = Math.floor(fz), e = CLASSES[k].rmax / S; for (let i = fx - ix < e ? -1 : 0; i <= (fx - ix > 1 - e ? 1 : 0); i++) for (let j = fz - iz < e ? -1 : 0; j <= (fz - iz > 1 - e ? 1 : 0); j++) for (const o of this.cell(k, ix + i, iz + j)) { const d = ((x - o.x) ** 2 + (z - o.z) ** 2) / (o.r * o.r * .74); if (d < 1) h = Math.max(h, o.y + o.r * o.sq * .82 * Math.sqrt(1 - d)); } }
    return h;
  }
  normal(x, z, out, e = .12) { return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
}
