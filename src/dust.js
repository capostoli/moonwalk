import * as THREE from 'three';
/** Regolith thrown by the wheels. No air, so every grain flies a clean parabola in 1/6 g. */
export class Dust {
  constructor(max = 40000) {
    this.max = max; this.i = 0; const g = this.g = new THREE.BufferGeometry();
    this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 4);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    g.setAttribute('a', new THREE.BufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('b', new THREE.BufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < max; i++) this.a[i * 4 + 3] = -99;
    this.u = { uT: { value: 0 }, uH: { value: 900 }, uL: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: /* glsl */`in vec4 a, b; uniform float uT, uH; uniform vec3 uSun; out float vA; out float vB;
        void main(){ float t=uT-a.w, sz=fract(b.w), life=floor(b.w)*.02; vec3 p=a.xyz+b.xyz*t; p.y-=.81*t*t; // 0.5 * 1.62
          vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; bool dead=t<0.||t>life; 
          float r=mix(.0025,.075,pow(sz,9.))*(1.+t*1.1*sz); float px=r*projectionMatrix[1][1]*uH/max(.1,-m.z); gl_PointSize=dead?0.:clamp(px,1.5,120.);
          vA=mix(.8,.07,pow(sz,3.))*min(1.,px/1.5)*smoothstep(0.,.05,t)*smoothstep(life,life*.8,t)*smoothstep(.25,.9,-m.z); if(dead) gl_Position=vec4(2.,2.,2.,1.);
          float c=dot(normalize(p-cameraPosition),uSun); vB=.55+1.3*pow(max(0.,c),6.)+.35*pow(max(0.,-c),3.); }`,
      fragmentShader: /* glsl */`precision highp float; in float vA, vB; uniform vec3 uL; out vec4 o; void main(){ vec2 d=gl_PointCoord*2.-1.; float r=dot(d,d); if(r>1.) discard; o=vec4(uL*vB,vA*(1.-r)*(1.-r*.4)); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  emit(p, v, T, life) {
    const i = this.i++ % this.max, a = this.a, b = this.b, k = i * 4, s = Math.random();
    a[k] = p.x; a[k + 1] = p.y; a[k + 2] = p.z; a[k + 3] = T; b[k] = v.x; b[k + 1] = v.y; b[k + 2] = v.z; b[k + 3] = Math.floor(Math.min(12, life) * 50) + Math.min(.98, s);
    this.dirty = true;
  }
  update(T, h) { this.u.uT.value = T; this.u.uH.value = h / 2; if (this.dirty) { this.g.attributes.a.needsUpdate = this.g.attributes.b.needsUpdate = true; this.dirty = false; } }
}
