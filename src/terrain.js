import * as THREE from 'three';
import { HEIGHT, LIGHT } from './glsl.js';

const N0 = 4096;
async function readBin(url, n, q, onProgress) {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const total = +res.headers.get('content-length') || 0; let got = 0;
  const body = res.body.pipeThrough(new TransformStream({ transform(c, k) { got += c.length; onProgress?.(got, total); k.enqueue(c); } }));
  // some servers already decode gzip for us, so look at the magic bytes
  const raw = new Uint8Array(await new Response(body).arrayBuffer());
  const b = raw[0] === 0x1f && raw[1] === 0x8b ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : raw;
  const L = n * n, out = new Float32Array(L), row = new Int32Array(n);
  for (let y = 0, i = 0; y < n; y++) {
    let left = 0, upLeft = 0;
    for (let x = 0; x < n; x++, i++) {
      const z = b[i] | (b[i + L] << 8) | (b[i + 2 * L] << 16), d = z & 1 ? -((z + 1) >> 1) : z >> 1;
      const up = row[x], p = y === 0 ? left : x === 0 ? up : left + up - upLeft, v = p + d;
      out[i] = v * q; upLeft = up; row[x] = v; left = v;
    }
  }
  return out;
}
function mipChain(data, n) {
  const out = [{ data, width: n, height: n }];
  while (n > 1) {
    const m = n >> 1, s = out[out.length - 1].data, d = new Float32Array(m * m);
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const i = 2 * y * n + 2 * x; d[y * m + x] = (s[i] + s[i + 1] + s[i + n] + s[i + n + 1]) * .25; }
    out.push({ data: d, width: m, height: m }); n = m;
  }
  return out;
}
function floatTex(data, n, repeat) {
  const t = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.FloatType);
  t.mipmaps = mipChain(data, n); t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}

export class Terrain {
  constructor(renderer) {
    this.renderer = renderer;
    const v = () => ({ value: null });
    this.uniforms = {
      tH0: v(), tH1: v(), tH2: v(), tDA: v(), tDB: v(), tS0: v(), tS1: v(), tS2: v(), tAlb: v(),
      uL0: { value: new THREE.Vector4() }, uL1: { value: new THREE.Vector4() }, uL2: { value: new THREE.Vector4() },
      uRotA: { value: new THREE.Vector4() }, uRotB: { value: new THREE.Vector4() },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunE: { value: 20 }, uAmb: { value: .008 },
      tSM0: v(), tSM1: v(), uSMat0: { value: new THREE.Matrix4() }, uSMat1: { value: new THREE.Matrix4() }, uSMi: { value: new THREE.Vector4() },
      tT0: v(), tT1: v(), uT0: { value: new THREE.Vector4() }, uT1: { value: new THREE.Vector4() },
      uCam: { value: new THREE.Vector3() }, uWalk: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(1e6, 1e6, 1, 0)) }, uQuality: { value: 1 },
    };
  }

  async load(base, progress) {
    const meta = this.meta = await (await fetch(base + 'terrain.json')).json(), L = meta.levels, parts = {};
    const pr = k => (g, t) => { parts[k] = t ? g / t : .5; progress(Object.values(parts).reduce((a, b) => a + b, 0) / 7); };
    const img = async (u, k) => { const r = await fetch(base + u); const b = await r.blob(); pr(k)(1, 1); return createImageBitmap(b, { colorSpaceConversion: 'none' }); };
    const [h0, h1, h2, dA, dB, a0, a1] = await Promise.all([
      readBin(base + 'height0.bin', 4096, meta.quant[0], pr(0)), readBin(base + 'height1.bin', 2048, meta.quant[1], pr(1)), readBin(base + 'height2.bin', 1024, meta.quant[2], pr(2)),
      readBin(base + 'detailA.bin', 1024, meta.detail[0].q, pr(3)), readBin(base + 'detailB.bin', 1024, meta.detail[1].q, pr(4)), img('albedo0.webp', 5), img('albedo1.webp', 6)]);
    this.h = [h0, h1, h2]; this.dA = dA; this.dB = dB; const u = this.uniforms;
    // image rows run north to south, which is exactly +z, so no flips are needed anywhere
    this.box = L.map(l => ({ x: l.cx - l.n * l.res / 2, z: -l.cy - l.n * l.res / 2, n: l.n, res: l.res, size: l.n * l.res }));
    this.box.forEach((b, i) => u['uL' + i].value.set(b.x, b.z, 1 / b.size, b.res));
    u.tH0.value = floatTex(h0, 4096); u.tH1.value = floatTex(h1, 2048); u.tH2.value = floatTex(h2, 1024);
    const rot = (a, s) => [Math.cos(a) / s, Math.sin(a) / s, -Math.sin(a) / s, Math.cos(a) / s];
    this.rA = rot(.43, meta.detail[0].size); this.rB = rot(1.17, meta.detail[1].size);
    u.uRotA.value.set(...this.rA); u.uRotB.value.set(...this.rB);
    const max = this.renderer.capabilities.maxTextureSize;
    let bm = a0; if (max < 8192) bm = await createImageBitmap(a0, { resizeWidth: 4096, resizeHeight: 4096 });
    const t = new THREE.Texture(bm); t.flipY = false; t.format = THREE.RedFormat; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; u.tAlb.value = t;
    const t1 = new THREE.Texture(a1); t1.flipY = false; t1.needsUpdate = true; this.alb1 = t1;
    const c = new OffscreenCanvas(1024, 1024), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(a0, 0, 0, 1024, 1024);
    const px = g.getImageData(0, 0, 1024, 1024).data; this.albCPU = new Float32Array(1 << 20); for (let i = 0; i < 1 << 20; i++) this.albCPU[i] = 2 * (px[i * 4] / 255) ** 2.2;
    this.#detailTargets(); this.#slopeTargets(); this.#buildMesh();
  }

  // ---- CPU sampling: mirrors macroH + detail in GLSL
  #bic(d, n, x, y) {
    const px = x - .5, py = y - .5, ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
    const w = f => { const f2 = f * f, f3 = f2 * f; return [(1 - 3 * f + 3 * f2 - f3) / 6, (4 - 6 * f2 + 3 * f3) / 6, (1 + 3 * f + 3 * f2 - 3 * f3) / 6, f3 / 6]; };
    const wx = w(fx), wy = w(fy), c = v => v < 0 ? 0 : v > n - 1 ? n - 1 : v; let s = 0;
    for (let j = 0; j < 4; j++) { const r = c(iy - 1 + j) * n; s += wy[j] * (wx[0] * d[r + c(ix - 1)] + wx[1] * d[r + c(ix)] + wx[2] * d[r + c(ix + 1)] + wx[3] * d[r + c(ix + 2)]); }
    return s;
  }
  #lin(d, n, x, y, wrap) {
    x -= .5; y -= .5; let ix = Math.floor(x), iy = Math.floor(y); const fx = x - ix, fy = y - iy, m = n - 1;
    const c = wrap ? v => v & m : v => v < 0 ? 0 : v > m ? m : v, a = c(iy) * n, b = c(iy + 1) * n, x0 = c(ix), x1 = c(ix + 1);
    return (d[a + x0] * (1 - fx) + d[a + x1] * fx) * (1 - fy) + (d[b + x0] * (1 - fx) + d[b + x1] * fx) * fy;
  }
  macro(x, z) {
    const [A, B, C] = this.box, e = (b) => { const u = (x - b.x) / b.size, v = (z - b.z) / b.size, d = Math.min(u, v, 1 - u, 1 - v), t = Math.max(0, Math.min(1, d / .02)); return t * t * (3 - 2 * t); };
    const a0 = e(A); if (a0 >= 1) return this.#bic(this.h[0], 4096, (x - A.x) / A.res, (z - A.z) / A.res);
    const a1 = e(B); let h = 0; if (a1 < 1) h = this.#lin(this.h[2], 1024, (x - C.x) / C.res, (z - C.z) / C.res);
    if (a1 > 0) h = h * (1 - a1) + a1 * this.#lin(this.h[1], 2048, (x - B.x) / B.res, (z - B.z) / B.res);
    return a0 > 0 ? h * (1 - a0) + a0 * this.#bic(this.h[0], 4096, (x - A.x) / A.res, (z - A.z) / A.res) : h;
  }
  /** Ground as a 23 cm wide wire tyre feels it: clods crushed, craterlets kept. */
  soft(x, z) {
    if (!this.dBs) { const n = 1024, k = 6; let s = this.dB; for (let pass = 0; pass < 4; pass++) { const o = new Float32Array(n * n), dx = pass & 1 ? 0 : 1; for (let a = 0; a < n; a++) { const at = i => { const q = (i + n) & 1023; return dx ? a * n + q : q * n + a; }; let sum = 0; for (let i = -k; i <= k; i++) sum += s[at(i)]; for (let i = 0; i < n; i++) { o[at(i)] = sum / (2 * k + 1); sum += s[at(i + k + 1)] - s[at(i - k)]; } } s = o; } this.dBs = s; }
    return this.height(x, z, this.dBs);
  }
  height(x, z, dB = this.dB) {
    const m = .60 + .40 * Math.sin(x * .0231 + 1.7 * Math.sin(z * .0173)) * Math.sin(z * .0197 + 1.3 * Math.sin(x * .0119)), a = this.rA, b = this.rB;
    return this.macro(x, z) + m * this.#lin(this.dA, 1024, (a[0] * x + a[1] * z) * 1024, (a[2] * x + a[3] * z) * 1024, true) + this.#lin(dB, 1024, (b[0] * x + b[1] * z) * 1024, (b[2] * x + b[3] * z) * 1024, true);
  }
  normal(x, z, out, e = .12) { return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }
  albedo(x, z) { const b = this.box[0], i = Math.floor((x - b.x) / 8), j = Math.floor((z - b.z) / 8); return i < 0 || j < 0 || i > 1023 || j > 1023 ? 1 : this.albCPU[j * 1024 + i]; }
  /** Fraction of the solar disc visible past the mountains and ridges. */
  sunlit(x, z) {
    const y = this.macro(x, z) + .4, s = this.sunDir, hz = Math.hypot(s.x, s.z), t = s.y / hz, dx = s.x / hz, dz = s.z / hz; let c = 1;
    for (let d = 4; d < 60000; d *= 1.09) c = Math.min(c, (y + d * t + d * d / 3474800 - this.macro(x + dx * d, z + dz * d)) / d);
    c = Math.max(0, Math.min(1, (c + .005) / .01)); return c * c * (3 - 2 * c);
  }

  // ---- GPU derived maps
  #pass(frag, uniforms, target, scissor) {
    const r = this.renderer; this.fsq ??= new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsCam ??= new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.mc ??= new Map();
    let m = this.mc.get(frag);
    if (!m) { m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v.value }])), vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o;\n' + frag }); this.mc.set(frag, m); }
    for (const k in uniforms) m.uniforms[k].value = uniforms[k].value;   // three caches the uniforms object, so only values may change
    this.fsq.material = m; this.fsq.frustumCulled = false; const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    target.scissorTest = !!scissor; if (scissor) target.scissor.set(...scissor);
    r.setRenderTarget(target); r.render(this.fsq, this.fsCam); r.setRenderTarget(old); r.autoClear = ac;
  }
  #detailTargets() {
    for (const [k, d, s] of [['tDA', this.dA, this.meta.detail[0].size], ['tDB', this.dB, this.meta.detail[1].size]]) {
      const src = floatTex(d, 1024, true), rt = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, depthBuffer: false });
      this.#pass(`uniform sampler2D t; uniform float s; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); float e=2.*s/1024.;
        #define F(x,y) texelFetch(t,(p+ivec2(x,y))&1023,0).r
        o=vec4(F(0,0),(F(1,0)-F(-1,0))/e,(F(0,1)-F(0,-1))/e,1.); }`, { t: { value: src }, s: { value: s } }, rt);
      this.uniforms[k].value = rt.texture; src.dispose();
    }
  }
  #slopeTargets() {
    this.srt = this.box.map((b, i) => new THREE.WebGLRenderTarget(b.n, b.n, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, anisotropy: 8, depthBuffer: false }));
    this.srt.forEach((r, i) => { this.uniforms['tS' + i].value = r.texture; });
  }
  /** Re-bake slope + "how far the sun clears the skyline" maps for a new sun position. */
  setSun(dir) {
    this.sunDir = dir.clone(); this.uniforms.uSun.value.copy(dir); const h = Math.hypot(dir.x, dir.z);
    const frag = HEIGHT + /* glsl */`uniform vec4 uBox; uniform vec3 uDir; uniform int uLvl; uniform sampler2D tMe, tA1;
      void main(){ ivec2 p=ivec2(gl_FragCoord.xy); int n=textureSize(tMe,0).x;
        #define F(x,y) texelFetch(tMe,clamp(p+ivec2(x,y),ivec2(0),ivec2(n-1)),0).r
        vec2 w=uBox.xy+(vec2(p)+.5)*uBox.z; float h=F(0,0);
        vec2 s=vec2(F(1,0)-F(-1,0),F(0,1)-F(0,-1))/(2.*uBox.z)*.75+vec2(F(1,1)+F(1,-1)-F(-1,1)-F(-1,-1),F(1,1)+F(-1,1)-F(1,-1)-F(-1,-1))/(4.*uBox.z)*.25;
        float c=1., t=uBox.z*1.6;
        for(int i=0;i<190;i++){ if(t>70000.) break; float q=macroH(w+uDir.xy*t,max(t*.05,uBox.z*.9)); c=min(c,(h+uBox.z*.012+t*uDir.z+t*t/3474800.-q)/t); t*=1.055; }
        float a=uLvl==2?1.+.3*smoothstep(150.,1100.,h):pow(texelFetch(tA1,min(p,ivec2(2047)),0).r,2.2)*2.; o=vec4(s,c,a); }`;
    this.box.forEach((b, i) => {
      const u = { ...this.uniforms, uBox: { value: new THREE.Vector4(b.x, b.z, b.res, 0) }, uDir: { value: new THREE.Vector3(dir.x / h, dir.z / h, dir.y / h) }, uLvl: { value: i }, tMe: this.uniforms['tH' + i], tA1: { value: this.alb1 } };
      for (const k of ['tS0', 'tS1', 'tS2']) delete u[k];
      const T = i ? 1 : 4, s = b.n / T; for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { this.srt[i].texture.generateMipmaps = y === T - 1 && x === T - 1; this.#pass(frag, u, this.srt[i], [x * s, y * s, s, s]); }
    });
  }

  // ---- clipmap mesh: one 40x40 block, instanced
  #buildMesh() {
    const B = this.B = 40, LV = this.LV = 16, S0 = this.S0 = .04, g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
    for (let y = 0; y <= B; y++) for (let x = 0; x <= B; x++) pos.push(x, 0, y);
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const a = y * (B + 1) + x, b = a + 1, c = a + B + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array(LV * 36 * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aB', this.inst); g.instanceCount = 0;
    const m = this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: this.uniforms,
      vertexShader: 'precision highp sampler2D;\n' + HEIGHT + /* glsl */`
        in vec4 aB; uniform vec3 uCam; out vec3 vW; out float vD;
        void main(){
          float s=aB.z, H=s*120.; vec2 p=aB.xy+position.xz*s;               // aB = block origin x z, cell size, has-hole flag
          vec2 d=abs(p-uCam.xz); float m=max(d.x,d.y)/H, w=smoothstep(.72,.90,m);
          vec2 odd=mod(position.xz,2.); p-=odd*s*w;
          float sp=s*(1.+w), h=macroH(p,sp);
          if(s<1.3){ float fa=1.-smoothstep(.55,1.,sp/1.28), l=log2(sp/.09375); h+=fa*detMod(p)*textureLod(tDA,rot(uRotA,p),max(0.,l)).r; }
          if(s<.33){ float fb=1.-smoothstep(.55,1.,sp/.32); h+=fb*textureLod(tDB,rot(uRotB,p),max(0.,log2(sp/.0166))).r; }
          float r2=dot(p-uCam.xz,p-uCam.xz); vW=vec3(p.x,h,p.y); vD=sqrt(r2);
          vec4 q=vec4(vW.x,h-r2/3474800.,vW.z,1.);
          gl_Position=projectionMatrix*viewMatrix*q;
          if(aB.w>.5 && max(d.x,d.y)<H*.5*.925-s*2.) gl_Position=vec4(0./0.);
        }`,
      fragmentShader: 'precision highp float; precision highp sampler2D; precision highp sampler2DShadow;\n' + HEIGHT + LIGHT + /* glsl */`
        in vec3 vW; in float vD; out vec4 o; uniform vec3 uCam; uniform sampler2D tAlb, tT0, tT1; uniform vec4 uT0, uT1; uniform float uQuality;
        float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }
        vec2 unrot(vec4 r, vec2 s){ float k=length(r.xy); vec2 a=r.xy/k, b=r.zw/k; return vec2(a.x*s.x+b.x*s.y, a.y*s.x+b.y*s.y); }
        // boot prints trodden around the lander and the experiments
        uniform vec4 uWalk[4];
        float boots(vec2 p){ float z=0.; for(int k=0;k<2;k++){ vec2 g=p/.52+float(k)*vec2(.37,.71), c=floor(g); float a=h21(c+float(k)*19.), b=h21(c+7.3); vec2 q=p-(c+.5+.32*(vec2(a,b)-.5)-float(k)*vec2(.37,.71))*.52; float dens=0.; for(int i=0;i<4;i++) dens=max(dens,1.-length((c+.5)*.52-uWalk[i].xy)/uWalk[i].z); if(h21(c+3.1)>dens*1.15) continue; float fr=h21(c+11.7); fr=.12+.88*fr*fr;
          float th=a*6.2831+b; q=vec2(cos(th)*q.x+sin(th)*q.y,cos(th)*q.y-sin(th)*q.x); float w=.052-.012*smoothstep(-.02,-.07,q.y)*smoothstep(-.12,-.06,q.y); float d=length(vec2(q.x,max(abs(q.y)-.090,0.)))-w-.012; float in_=smoothstep(.014,-.010,d); z+=fr*(-.017*in_*(1.-.22*fr*smoothstep(-.6,.6,sin(q.y*340.)))+.005*exp(-pow((d-.02)/.018,2.))); } return z; }
        // boulders too far away for real meshes, drawn as lit hemispheres with a cast shadow
        void blocks(vec2 p, float cell, float r0, float r1, float dens, float px, inout vec2 sl, inout float shd, inout float al){
          vec2 g=floor(p/cell), sd=normalize(uSun.xz); float L=length(uSun.xz)/uSun.y;
          for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c=g+vec2(i,j); float a=h21(c+cell); if(a>dens) continue;
            float b=h21(c*1.7+3.1), r=r0+(r1-r0)*b*b*b*b, k=smoothstep(.35,1.1,r/px); if(k<=0.) continue; vec2 q=p-(c+.5+.7*(vec2(h21(c+9.2),h21(c+4.4))-.5))*cell; float w=atan(q.y,q.x); float re=r*(1.+.16*sin(w*3.+a*40.)+.1*sin(w*5.+b*30.)), d=length(q)/re;
            if(d<1.){ vec2 h=q/re; sl=mix(sl,h/max(.28,sqrt(1.-d*d))*1.1,k); al*=mix(1.,1.18,k); shd=mix(shd,1.,k); }
            else { vec2 h=vec2(dot(q,-sd),dot(q,vec2(-sd.y,sd.x))); float len=r*(.9+min(L,3.)*.7); if(h.x>0.) shd*=1.-k*.92*smoothstep(1.,.55,h.y*h.y/(r*r)+h.x*h.x/(len*len)); } } }
        void main(){
          vec2 p=vW.xz; vec3 V=normalize(uCam-vW);
          vec2 u0=luv(uL0,p), u1=luv(uL1,p), u2=luv(uL2,p); float a0=edgeIn(u0,.02), a1=edgeIn(u1,.02);
          vec4 M=mix(texture(tS2,u2),texture(tS1,u1),a1); if(a0>0.) M=mix(M,vec4(texture(tS0,u0).rgb,pow(texture(tAlb,u0).r,2.2)*2.),a0);
          vec2 S=M.xy; float alb=M.w, cl=M.z;
          vec2 qa=rot(uRotA,p), qb=rot(uRotB,p), qc=rot(uRotA.yxwz,p)*31.7, qd=qb.yx*21.3; float mo=detMod(p);
          vec4 A=texture(tDA,qa), B=texture(tDB,qb); vec2 sA=unrot(uRotA,A.yz)*mo, sB=unrot(uRotB,B.yz);
          vec2 sd=sA+sB, sm=vec2(0.);
          float nf=smoothstep(60.,5.,vD);
          if(nf>0.){ vec4 C=texture(tDB,qc), D=texture(tDA,qd); sm=(C.zy*1.25+D.yz*1.2)*nf; }       // centimetre clods
          float rk=1., ra=1., stp=smoothstep(.27,.46,length(S)), far=smoothstep(300.,800.,vD); vec2 rs=vec2(0.);
          if(stp*far>0. && vD<9000.){ float px=vD*.0011, cl_=vn(p*.011)*.65+vn(p*.037)*.35;
            // mare basalt layers standing out below the rille rim, broken and half buried in talus
            float hy=vW.y+vD*vD/3474800., yy=hy+vn(p*.021)*9.+vn(p*.09)*2.6, led=smoothstep(-92.,-62.,yy)*smoothstep(-4.,-20.,yy)*edgeIn(u0,.02), fy=fract(yy/13.5), face=smoothstep(.0,.12,fy)*smoothstep(.42,.30,fy), br=smoothstep(.44,.60,vn(p*.033+floor(yy/13.5)*7.3)*.7+vn(p*.16)*.3);
            float f=led*face*br*stp*far; rs+=S*2.2*f+f*(vec2(vn(p*.30),vn(p*.30+31.))-.5)*4.5; ra*=1.+.28*f*(.6+.8*vn(p*.5)); ra*=1.-.45*led*br*stp*far*smoothstep(.10,.0,abs(fy-.45));
            float de=stp*far*smoothstep(.25,.7,cl_+.25*led*br); vec2 bs=vec2(0.); float bk=1., bl=1.; blocks(p,8.,.5,2.4,.85*de,px,bs,bk,bl); blocks(p,31.,1.3,5.5,.6*de,px,bs,bk,bl); rs+=bs; rk*=bk; ra*=bl; }
          float gr=0.; float gf=smoothstep(9.,1.,vD); if(gf>0.){ gr=(vn(p*170.)+vn(p*390.)-1.)*gf; }
          // wheel tracks
          vec2 st=vec2(0.); float dk=0.; vec2 t0=abs(p-uT0.xy)*uT0.z, t1=abs(p-uT1.xy)*uT1.z; float k0=smoothstep(.48,.44,max(t0.x,t0.y)), k1=smoothstep(.48,.44,max(t1.x,t1.y));
          if(k1>0.) dk=texture(tT1,p*uT1.z).g*k1;
          if(k0>0.){ float e=uT0.w; vec2 c=p*uT0.z; vec4 T=texture(tT0,c); st=vec2(texture(tT0,c+vec2(e,0)).r-texture(tT0,c-vec2(e,0)).r,texture(tT0,c+vec2(0,e)).r-texture(tT0,c-vec2(0,e)).r)*uT0.z/(2.*e)*k0; dk=mix(dk,T.g,k0); sm*=1.-.75*T.g*k0; }
          float wk=0.; for(int i=0;i<4;i++) wk=max(wk,1.-length(p-uWalk[i].xy)/uWalk[i].z);
          if(wk>0. && vD<45.){ float b0=boots(p), e=.006; vec2 bs=vec2(boots(p+vec2(e,0.))-b0,boots(p+vec2(0.,e))-b0)/e; st+=bs*smoothstep(45.,25.,vD)*(1.-.8*dk); }
          if(wk>0.) dk=max(dk,.55*smoothstep(0.,.7,wk));
          vec2 s=S+sd+sm+st+rs; alb*=ra; vec3 n=normalize(vec3(-s.x,1.,-s.y)), gn=normalize(vec3(-S.x,1.,-S.y));
          // detail-scale cast shadows: march the relief toward the sun
          float sh=sunFrac(cl)*rk, hz=length(uSun.xz);
          if(sh>0. && vD<150. && uQuality>.5){
            vec2 dir=uSun.xz/hz; float tE=uSun.y/hz-dot(S,dir), h0=A.x*mo+B.x, c=1., t=.05*(1.+.6*ign(gl_FragCoord.xy)); 
            float vl=log2(max(1.,vD*.012/.09)), vb=log2(max(1.,vD*.012/.0166));
            for(int i=0;i<13;i++){ vec2 q=p+dir*t; float hh=textureLod(tDA,rot(uRotA,q),max(vl,log2(t*.18/.094))).r*mo+textureLod(tDB,rot(uRotB,q),max(vb,log2(t*.18/.0166))).r; c=min(c,(h0+.004+vD*.0005+t*tE-hh)/(t+.06)); t*=1.46; }
            sh*=mix(1.,smoothstep(-.12,.06,c),smoothstep(150.,90.,vD));
          }
          if(sh>0.) sh*=objShadow(vW,gn);
          alb*=1.+(vn(p*.9)-.5)*.10+(vn(p*7.)-.5)*.08*nf+gr*.22;
          alb*=1.-.34*dk;
          vec3 w=clamp(vec3(.262,.238,.212)*alb,0.,.8);
          vec3 L=hapke(n,uSun,V,w)*uSunE*sh;
          // light bounced from sunlit terrain: the only fill there is without an atmosphere
          float up=.55+.45*n.y; vec2 sdir=uSun.xz/hz; float side=.5-.5*dot(n.xz,sdir);
          L+=w*uSunE*uAmb*up*(.5+side)*(.35+.65*clamp(uSun.y*2.2,0.,1.));
          o=vec4(L,1.);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
  }
  update(cam) {
    const u = this.uniforms, c = cam.position, B = this.B, a = this.inst.array; u.uCam.value.copy(c);
    this.fr ??= new THREE.Frustum(); this.pm ??= new THREE.Matrix4(); this.sp ??= new THREE.Sphere();
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
    // skip rings far finer than needed when the camera is high up
    const agl = Math.max(0, c.y - this.macro(c.x, c.z)), first = Math.max(0, Math.min(8, Math.floor(Math.log2(Math.max(1e-3, agl / 5) + 1e-6)))); let n = 0;
    for (let l = first; l < this.LV; l++) {
      const s = this.S0 * 2 ** l, sn = s * 2, ox = Math.floor(c.x / sn) * sn, oz = Math.floor(c.z / sn) * sn, w = B * s, hole = l > first;
      for (let j = -3; j < 3; j++) for (let i = -3; i < 3; i++) {
        if (hole && i >= -1 && i < 1 && j >= -1 && j < 1) continue;
        const x = ox + i * w, z = oz + j * w, mx = x + w / 2, mz = z + w / 2, r2 = (mx - c.x) ** 2 + (mz - c.z) ** 2;
        this.sp.center.set(mx, this.macro(mx, mz) - r2 / 3474800, mz); this.sp.radius = w * 1.1 + 2;
        if (!this.fr.intersectsSphere(this.sp)) continue;
        a[n * 4] = x; a[n * 4 + 1] = z; a[n * 4 + 2] = s; a[n * 4 + 3] = hole ? 1 : 0; n++;
      }
    }
    this.mesh.geometry.instanceCount = n; this.inst.needsUpdate = true;
  }
}
