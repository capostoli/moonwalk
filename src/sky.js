import * as THREE from 'three';
const D = Math.PI / 180;
export class Sky {
  constructor(scene, lat, lon) {
    this.lat = lat * D; this.lon = lon * D; const t = new THREE.TextureLoader(), day = t.load('tex/earth.jpg'); day.colorSpace = THREE.SRGBColorSpace; day.anisotropy = 8;
    // direction to a point overhead at selenographic (lat 0, lon a), in x east / y up / -z north
    this.dir = (a, dec = 0) => { const h = a - this.lon, s = Math.sin, c = Math.cos, p = this.lat; return new THREE.Vector3(c(dec) * s(h), s(p) * s(dec) + c(p) * c(dec) * c(h), -(c(p) * s(dec) - s(p) * c(dec) * c(h))).normalize(); };
    this.earthDir = this.dir(-3.5 * D, -2 * D);
    this.eu = { d: { value: day }, s: { value: new THREE.Vector3() }, e: { value: 20 } };
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.eu, vertexShader: 'out vec2 u; out vec3 n,p; void main(){ u=uv; n=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.); p=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */`precision highp float; in vec2 u; in vec3 n,p; uniform sampler2D d; uniform vec3 s; uniform float e; out vec4 o;
        float hh(vec3 q){ q=fract(q*.1031); q+=dot(q,q.zyx+31.32); return fract((q.x+q.y)*q.z); }
        float nz(vec3 q){ vec3 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+1.),f.x),f.y),f.z); }
        float fb(vec3 q){ float a=.5, r=0.; for(int i=0;i<6;i++){ r+=a*nz(q); q=q*2.13+7.1; a*=.52; } return r; }
        void main(){ vec3 N=normalize(n), V=normalize(p); float la=(u.y-.5)*3.14159; vec3 b=vec3(cos(u.x*6.28318)*cos(la),sin(la)*2.2,sin(u.x*6.28318)*cos(la)); vec3 wv=vec3(fb(b*2.),fb(b*2.+9.),fb(b*2.+17.))-.5;
        float k=smoothstep(.47,.74,fb(b*2.6+wv*2.4)+.10*cos(la*6.)-.03); float m=dot(N,s), v=max(dot(N,V),0.); vec3 g=texture(d,u).rgb; float w=smoothstep(.12,.03,g.r)*(1.-k); vec3 a=mix(g*vec3(.9,1.,1.15),vec3(.80),k*.95)+vec3(.03,.06,.13);
        float t=smoothstep(-.06,.22,m)*max(m,.02); vec3 H=normalize(s+V); vec3 L=a*t/3.14159*e*.62+w*pow(max(dot(N,H),0.),60.)*e*.12*t; L+=vec3(.20,.45,1.)*pow(1.-v,3.5)*smoothstep(-.1,.3,m)*e*.10; o=vec4(L,1.); }` }));
    this.dist = 250000; this.earth.scale.setScalar(this.dist * Math.tan(.95 * D)); this.earth.rotation.set(.35, 2.2, -.41); this.earth.frustumCulled = false; scene.add(this.earth);
    this.su = { e: { value: 20 } };
    this.sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.su, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'out vec2 u; void main(){ u=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'precision highp float; in vec2 u; uniform float e; out vec4 o; void main(){ float r=length(u)*12.; float d=smoothstep(1.03,.97,r); float g=exp(-r*1.1)*.05+max(0.,1.-r/12.)*.0025/(.08+r*r*.03); o=vec4(vec3(1.,.985,.95)*(d*60.+g*e*1.6),1.); }' }));
    this.sun.scale.setScalar(this.dist * Math.tan(.267 * D) * 12); this.sun.frustumCulled = false; scene.add(this.sun);
    // stars are only bright enough to record with a long exposure, so they stay off by default
    const n = 5000, p = new Float32Array(n * 3), c = new Float32Array(n * 3); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const z = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - z * z), m = Math.pow(r(), 9) * 1.4 + .05, b = r(); p.set([q * Math.cos(a) * 2.6e5, z * 2.6e5, q * Math.sin(a) * 2.6e5], i * 3); c.set([m * (.8 + .3 * b), m * .92, m * (1.15 - .35 * b)], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.stars.frustumCulled = false; this.stars.visible = false; scene.add(this.stars);
  }
  setSun(hour) { this.sunDir = this.dir(this.lon + hour * D, .6 * D); this.eu.s.value.copy(this.sunDir); return this.sunDir; }
  update(cam, E) { this.eu.e.value = this.su.e.value = E; this.earth.position.copy(cam.position).addScaledVector(this.earthDir, this.dist); this.sun.position.copy(cam.position).addScaledVector(this.sunDir, this.dist * 1.02); this.sun.quaternion.copy(cam.quaternion); this.stars.position.copy(cam.position); }
}
