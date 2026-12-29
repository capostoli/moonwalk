import * as THREE from 'three';
/** Wheel ruts painted into two wrap-around textures that follow the rover (48 m fine, 1 km coarse). */
export class Tracks {
  constructor(renderer, uniforms) {
    this.r = renderer; this.L = [{ T: 48, n: 4096, key: 0 }, { T: 1024, n: 4096, key: 1 }];
    for (const l of this.L) {
      l.rt = new THREE.WebGLRenderTarget(l.n, l.n, { type: THREE.HalfFloatType, format: THREE.RGFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: l.key ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
      uniforms['tT' + l.key].value = l.rt.texture; l.u = uniforms['uT' + l.key].value; l.u.set(1e6, 1e6, 1 / l.T, 1 / l.n); l.block = l.T / 32; l.c = null;
      renderer.setRenderTarget(l.rt); renderer.setClearColor(0, 0); renderer.clear();
    }
    renderer.setRenderTarget(null);
    const MAX = this.MAX = 64, g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(MAX * 4 * 3); this.uv = new Float32Array(MAX * 4 * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(this.uv, 4)); const ix = []; for (let i = 0; i < MAX; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); g.setIndex(ix);
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uCo: { value: 0 } },
      vertexShader: 'in vec4 a; out vec4 v; void main(){ v=a; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */`precision highp float; in vec4 v; uniform float uCo; out vec4 o; // v = across -1..1 (1 = 0.2 m), metres along, depth, slip
        void main(){ float x=abs(v.x)*.20, e=x-.115;
          if(uCo>.5){ o=vec4(0.,1.,0.,smoothstep(.5,.0,abs(v.x))*.75); return; }
          float fl=smoothstep(.012,-.012,e), berm=exp(-pow((e-.022)/.020,2.));
          float ch=fract(v.y/.105+x*4.2), tread=smoothstep(.0,.10,ch)*smoothstep(.60,.48,ch)*fl*smoothstep(.0,.015,.108-x);   // titanium chevrons press in, soil squeezes up between them
          vec2 np=vec2(v.x*7.,v.y*28.), ni=floor(np), nf=fract(np); nf=nf*nf*(3.-2.*nf);
          #define H2(q) fract(sin(dot(q,vec2(12.9,78.2)))*43758.5)
          float n=mix(mix(H2(ni),H2(ni+vec2(1,0)),nf.x),mix(H2(ni+vec2(0,1)),H2(ni+1.),nf.x),nf.y)-.5;
          float h=v.z*(-fl+berm*(.75+1.1*n+.7*v.w)+.55*tread*(1.-.85*v.w)+n*.22*fl+v.w*.7*n*fl);
          o=vec4(h,fl*(.75+.25*tread)+berm*.35,0.,max(fl,smoothstep(.0,.35,berm))); }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.cam = new THREE.OrthographicCamera(); this.q = []; this.last = {};
  }
  skip() { this.q.length = 0; this.last = {}; }
  /** Extend the rut under one wheel. */
  add(id, x, z, depth, slip, touching) {
    const l = this.last[id]; if (!touching) { this.last[id] = null; return; }
    if (!l) { this.last[id] = { x, z, s: 0, nx: null }; return; }
    const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz); if (d < .03) return; if (d > 3) { this.last[id] = null; return; }
    const nx = -dz / d, nz = dx / d, n = { x, z, s: (l.s + d) % 92, nx, nz };
    this.q.push([l.x, l.z, l.nx ?? nx, l.nz ?? nz, l.s, x, z, nx, nz, l.s + d, depth, slip]); this.last[id] = n;
  }
  update(cx, cz) {
    const r = this.r, old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    for (const l of this.L) {
      const b = l.block, gx = Math.round(cx / b), gz = Math.round(cz / b), N = 32;
      l.rt.scissorTest = true; const px = l.n / N; r.setClearColor(0, 0);
      const wipe = (ix, iz, w, h) => { l.rt.scissor.set(ix * px, iz * px, w * px, h * px); r.setRenderTarget(l.rt); r.clear(true, false, false); };
      if (l.c) {
        const mod = v => ((v % N) + N) % N; let { x, z } = l.c;
        if (Math.abs(gx - x) >= N || Math.abs(gz - z) >= N) wipe(0, 0, N, N);
        else { while (x !== gx) { if (gx > x) wipe(mod(x + N / 2), 0, 1, N), x++; else x--, wipe(mod(x - N / 2), 0, 1, N); } while (z !== gz) { if (gz > z) wipe(0, mod(z + N / 2), N, 1), z++; else z--, wipe(0, mod(z - N / 2), N, 1); } }
      }
      l.c = { x: gx, z: gz }; l.u.x = gx * b; l.u.y = gz * b; l.rt.scissorTest = false;
      if (!this.q.length) continue;
      let k = 0; const P = this.pos, U = this.uv, w = l.key ? .5 : .20;
      const flush = () => { if (!k) return; this.g.setDrawRange(0, k * 6); this.g.attributes.position.needsUpdate = this.g.attributes.a.needsUpdate = true; this.m.uniforms.uCo.value = l.key; r.setRenderTarget(l.rt); r.render(this.mesh, this.cam); k = 0; };
      for (const [x0, z0, ax, az, s0, x1, z1, bx, bz, s1, dep, sl] of this.q) {
        if (Math.abs(x0 - l.u.x) > l.T * .47 || Math.abs(z0 - l.u.y) > l.T * .47) continue;
        const ux = Math.floor(x0 / l.T), uz = Math.floor(z0 / l.T);
        for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
          const f = (x, z) => [((x / l.T) - ux + ox) * 2 - 1, ((z / l.T) - uz + oz) * 2 - 1], v = [f(x0 - ax * w, z0 - az * w), f(x0 + ax * w, z0 + az * w), f(x1 - bx * w, z1 - bz * w), f(x1 + bx * w, z1 + bz * w)];
          if (Math.min(...v.map(q => q[0])) > 1 || Math.max(...v.map(q => q[0])) < -1 || Math.min(...v.map(q => q[1])) > 1 || Math.max(...v.map(q => q[1])) < -1) continue;
          v.forEach((q, i) => { const j = k * 4 + i; P[j * 3] = q[0]; P[j * 3 + 1] = q[1]; U[j * 4] = i & 1 ? 1 : -1; U[j * 4 + 1] = i < 2 ? s0 : s1; U[j * 4 + 2] = dep; U[j * 4 + 3] = sl; });
          if (++k === this.MAX) flush();
        }
      }
      l.rt.texture.generateMipmaps = !!l.key; flush();
    }
    this.q.length = 0; r.setRenderTarget(old); r.autoClear = ac;
  }
}
