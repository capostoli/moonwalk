// GLSL shared by the ground, the rocks and every solid object.
export const HEIGHT = /* glsl */`
uniform sampler2D tH0, tH1, tH2;      // heights, metres
uniform sampler2D tDA, tDB;           // detail tiles: height, slope x, slope z
uniform vec4 uL0, uL1, uL2;           // min x, min z, 1/size, texel size
uniform vec4 uRotA, uRotB;            // 2x2 matrices, already divided by tile size
float bic(sampler2D t, vec2 uv, float n){
  vec2 p = uv*n-.5, f = fract(p); p = floor(p);
  vec2 f2=f*f, f3=f2*f, w0=(1.-3.*f+3.*f2-f3)/6., w1=(4.-6.*f2+3.*f3)/6., w3=f3/6., w2=1.-w0-w1-w3;
  vec2 g0=w0+w1, g1=w2+w3, h0=(p-.5+w1/g0)/n, h1=(p+1.5+w3/g1)/n;
  return g0.y*(g0.x*textureLod(t,vec2(h0.x,h0.y),0.).r+g1.x*textureLod(t,vec2(h1.x,h0.y),0.).r)
       + g1.y*(g0.x*textureLod(t,vec2(h0.x,h1.y),0.).r+g1.x*textureLod(t,vec2(h1.x,h1.y),0.).r);
}
float edgeIn(vec2 uv, float m){ vec2 d = min(uv,1.-uv); return smoothstep(0.,m,min(d.x,d.y)); }
vec2 luv(vec4 L, vec2 p){ return (p-L.xy)*L.z; }
float macroH(vec2 p, float sp){       // sp = sample spacing in metres
  vec2 u0=luv(uL0,p), u1=luv(uL1,p), u2=luv(uL2,p);
  float a0=edgeIn(u0,.02), a1=edgeIn(u1,.02), h=0.;
  if(a0<1.){ if(a1<1.) h=textureLod(tH2,u2,max(0.,log2(sp/uL2.w))).r;
    if(a1>0.) h=mix(h,textureLod(tH1,u1,max(0.,log2(sp/uL1.w))).r,a1); }
  if(a0>0.){ float l=log2(sp/uL0.w); float q = l<=0.?bic(tH0,u0,4096.):mix(bic(tH0,u0,4096.),textureLod(tH0,u0,l).r,min(l,1.)); h=mix(h,q,a0); }
  return h;
}
float detMod(vec2 p){ return .60+.40*sin(p.x*.0231+1.7*sin(p.y*.0173))*sin(p.y*.0197+1.3*sin(p.x*.0119)); }
vec2 rot(vec4 r, vec2 p){ return vec2(r.x*p.x+r.y*p.y, r.z*p.x+r.w*p.y); }
`;

export const LIGHT = /* glsl */`
uniform sampler2D tS0, tS1, tS2;      // slope x, slope z, sun clearance, regional albedo
uniform vec3 uSun; uniform float uSunE, uAmb;
uniform highp sampler2DShadow tSM0, tSM1; uniform mat4 uSMat0, uSMat1; uniform vec4 uSMi; // 1/size0, 1/size1
float sunFrac(float c){ return smoothstep(-.0050,.0050,c); }
float macroShadow(vec2 p){
  vec2 u0=luv(uL0,p), u1=luv(uL1,p); float a0=edgeIn(u0,.02), a1=edgeIn(u1,.02);
  float c = a0>0.?textureLod(tS0,u0,0.).b:0.; if(a0<1.){ float d=a1>0.?textureLod(tS1,u1,0.).b:0.; if(a1<1.) d=mix(textureLod(tS2,luv(uL2,p),0.).b,d,a1); c=mix(d,c,a0); }
  return sunFrac(c);
}
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float pcf(highp sampler2DShadow t, vec3 c, float rad){
  c.z=clamp(c.z,0.,1.); float s=0., phi=ign(gl_FragCoord.xy)*6.2831853;
  for(int i=0;i<8;i++){ float r=sqrt((float(i)+.5)/8.), a=float(i)*2.3999632+phi; s+=texture(t,vec3(c.xy+vec2(cos(a),sin(a))*r*rad,c.z)); }
  return s*.125;
}
float objShadow(vec3 wp, vec3 n){
  vec3 a=(uSMat0*vec4(wp+n*.012,1.)).xyz; vec2 e=abs(a.xy-.5);
  float k=smoothstep(.49,.44,max(e.x,e.y)), s=1.;
  if(k>0.) s=pcf(tSM0,a,2.4*uSMi.x);
  if(k<1.){ vec3 b=(uSMat1*vec4(wp+n*.10,1.)).xyz; e=abs(b.xy-.5); float q=smoothstep(.5,.45,max(e.x,e.y)); if(q>0.) s=mix(mix(1.,pcf(tSM1,b,1.3*uSMi.y),q),s,k); }
  return s;
}
// Hapke (1986) bidirectional reflectance, lunar-mare-like parameters. Returns radiance / irradiance.
vec3 hapke(vec3 n, vec3 l, vec3 v, vec3 w){
  // a bump-mapped facet turned away from the eye cannot be what the eye sees: swing it back to grazing
  float nv=dot(n,v); if(nv<.10) n=normalize(n+v*(.10-nv)*1.05);
  float m0=dot(n,l), m=max(dot(n,v),.02); if(m0<=0.) return vec3(0.);
  float cg=clamp(dot(l,v),-1.,1.), tg=sqrt(max(0.,(1.-cg)/(1.+cg+1e-4)));
  float B=1.45/(1.+tg/.075);
  const float b=.27; float b2=b*b, P=.78*(1.-b2)/pow(1.-2.*b*cg+b2,1.5)+.22*(1.-b2)/pow(1.+2.*b*cg+b2,1.5);
  vec3 y=sqrt(1.-w), H0=(1.+2.*m0)/(1.+2.*m0*y), H=(1.+2.*m)/(1.+2.*m*y);
  return w/12.56637*smoothstep(0.,.12,m0)*m0/(m0+m)*((1.+B)*P+H0*H-1.);
}
`;
