import * as THREE from 'three';
import { HEIGHT, LIGHT } from './glsl.js';
const rnd = (a, b, c) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647 ^ 0x5bd1e995); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
const CLASSES = [
  { cell: 4, reach: 22, dens: 2.6, rmin: .010, rmax: .06, pow: 1.9, cap: 9000 },
  { cell: 16, reach: 110, dens: .034, rmin: .06, rmax: .30, pow: 1.9, cap: 6000 },
  { cell: 64, reach: 900, dens: .0006, rmin: .30, rmax: 2.4, pow: 1.7, cap: 6000 },
];
export class Rocks {
  constructor(terrain, geos) {
    this.t = terrain; this.group = new THREE.Group(); this.keep = [];
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: terrain.uniforms,
      vertexShader: 'precision highp sampler2D;\n' + /* glsl */`out vec3 vW, vN, vO; uniform vec3 uCam; void main(){ mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.); vW=w.xyz; vN=mat3(m)*(normal/vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz))); vO=position*length(m[0].xyz)+fract(m[3].xyz*.137)*19.; vec2 d=w.xz-uCam.xz; w.y-=dot(d,d)/3474800.; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: 'precision highp float; precision highp sampler2D; precision highp sampler2DShadow;\n' + HEIGHT + LIGHT + /* glsl */`in vec3 vW, vN, vO; out vec4 o; uniform vec3 uCam;
        float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z); }
        float cr(vec3 p){ float w=n3(p*2.1)*.16+n3(p*7.)*.035, a=abs(fract(dot(p,vec3(.36,.21,.52))*.9+w)-.5), b=abs(fract(dot(p,vec3(-.55,.38,.17))*.7+w*.8+.3)-.5); return smoothstep(.022,.0,a)*smoothstep(.46,.60,n3(p*.8+3.))+smoothstep(.016,.0,b)*smoothstep(.50,.62,n3(p*.7+11.))*.8; }
        float rel(vec3 p, float f){ float h=n3(p*9.)*.030+n3(p*23.)*.013; h-=cr(p*2.6)*.012*f; if(f>.3){ vec3 g=p*34., c=floor(g); float v=length(fract(g)-.5-.25*(vec3(h31(c),h31(c+3.),h31(c+9.))-.5)); h-=smoothstep(.36,.16,v)*step(.55,h31(c+1.7))*.0055; h+=n3(p*70.)*.0045+n3(p*190.)*.0016*f; } return h; }
        void main(){ vec3 V=uCam-vW; float D=length(V); V/=D; vec3 n=normalize(vN), g=n; float k=smoothstep(30.,2.,D), cv=0.;
          if(D<60.){ float e=max(.0022,D*.0012), a=rel(vO,k); vec3 q=vec3(rel(vO+vec3(e,0,0),k),rel(vO+vec3(0,e,0),k),rel(vO+vec3(0,0,e),k))-a; q/=e; q-=n*dot(q,n); n=normalize(n-q*smoothstep(60.,20.,D)*1.05); cv=cr(vO*2.6)*k; }
          float sh=macroShadow(vW.xz); if(sh>0.) sh*=objShadow(vW,g);
          float dust=smoothstep(.45,.95,n.y+.3*(n3(vO*9.)-.5)), al=mix(1.35,.95,dust)*(.86+.28*n3(vO*5.))*(.9+.2*n3(vO*60.)*k)*(1.-.35*cv)*(1.+.35*k*smoothstep(.70,.82,n3(vO*95.)));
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
    const cl = Math.sin(cx * .031 + Math.sin(cz * .023) * 2.1) * Math.sin(cz * .027 + 1.7 * Math.sin(cx * .019)), f = Math.max(.06, .45 + .9 * cl) * (1 + 5 * Math.max(0, al - 1.05)) * (1 + 7 * Math.max(0, sl - .28));
    const n = Math.floor(C.dens * S * S * Math.min(6, f) + r());
    for (let i = 0; i < n; i++) {
      const x = (ix + r()) * S, z = (iz + r()) * S, q = Math.min(C.rmax, C.rmin * Math.pow(1 - r() * .999, -1 / C.pow)), ty = Math.floor(r() * 8), yaw = r() * 6.283, tilt = (r() - .5) * .9, sq = .6 + r() * .4, bury = r();
      if (this.keep.some(([a, b, d]) => (x - a) ** 2 + (z - b) ** 2 < (d + q) ** 2)) continue;
      L.push({ x, z, r: q, ty, yaw, tilt, sq, y: t.height(x, z) + q * sq * (.28 - .5 * bury) });
    }
    return L;
  }
  update(px, pz) {
    CLASSES.forEach((C, k) => {
      const ix = Math.floor(px / C.cell), iz = Math.floor(pz / C.cell), a = this.at[k]; if (a && a[0] === ix && a[1] === iz && (k < 2 || Math.hypot(px - a[2], pz - a[3]) < 12)) return; this.at[k] = [ix, iz, px, pz];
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
  /** A loaded wheel rolls over loose stones: each sinks until the soil under it carries the load, and a glancing hit squeezes it aside. */
  press(x, z, N, ax, az, dt) {
    for (let k = 0; k < 2; k++) { const S = CLASSES[k].cell, ix = Math.floor(x / S), iz = Math.floor(z / S); let hit = false;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.cells[k].get((ix + i) * 65536 + iz + j) ?? []) {
        const dx = o.x - x, dz = o.z - z, reach = o.r * .8 + .115; if (dx * dx + dz * dz > reach * reach) continue;
        const side = dx * ax + dz * az, cover = Math.min(1, Math.max(0, (reach - Math.abs(side)) / Math.min(o.r * 1.6, .23))), to = Math.min(o.r * o.sq * 1.1, N * cover / (820000 * Math.PI * o.r * o.r * .7)), dy = (to - (o.p ??= 0)) * Math.min(1, dt * 25);
        if (dy > 1e-4) { o.p += dy; o.y -= dy; hit = true; } if (cover < .6 && o.r < .14) { const s = Math.sign(side) * dt * .25 * N / 280 * Math.min(1, .05 / o.r); o.x += ax * s; o.z += az * s; hit = true; }
      }
      if (hit) this.at[k] = null;
    }
  }
  /** Ground height including rocks big enough to matter to a wheel. */
  height(x, z) {
    let h = this.t.soft(x, z);
    for (let k = 1; k < 3; k++) { const S = CLASSES[k].cell, fx = x / S, fz = z / S, ix = Math.floor(fx), iz = Math.floor(fz), e = CLASSES[k].rmax / S; for (let i = fx - ix < e ? -1 : 0; i <= (fx - ix > 1 - e ? 1 : 0); i++) for (let j = fz - iz < e ? -1 : 0; j <= (fz - iz > 1 - e ? 1 : 0); j++) for (const o of this.cell(k, ix + i, iz + j)) { const d = ((x - o.x) ** 2 + (z - o.z) ** 2) / (o.r * o.r * .74); if (d < 1) h = Math.max(h, o.y + o.r * o.sq * .82 * Math.sqrt(1 - d)); } }
    return h;
  }
  normal(x, z, out, e = .12) { return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
}
