import * as THREE from 'three';
import { HEIGHT, LIGHT } from './glsl.js';
/** Give a standard PBR material lunar sunlight, our shadow maps and a coat of dust. */
/** Dust the rover has picked up: x = 0 fresh to 1 filthy, y = height of its floor, z = radius around the eye left open so the commander sees out of the helmet. Only materials flagged GRIME use it. */
export const grime = { value: new THREE.Vector3(0, 0, 0) };
export function solid(m, terrain, dust = .5) {
  if (m.userData.solid) return; m.userData.solid = true; m.envMapIntensity = 1;
  m.onBeforeCompile = s => {
    const u = terrain.uniforms; for (const k of ['tH0', 'tH1', 'tH2', 'tDA', 'tDB', 'uL0', 'uL1', 'uL2', 'uRotA', 'uRotB', 'tS0', 'tS1', 'tS2', 'uSun', 'uSunE', 'uAmb', 'tSM0', 'tSM1', 'uSMat0', 'uSMat1', 'uSMi', 'uCam']) s.uniforms[k] = u[k];
    s.uniforms.uDust = { value: dust }; s.uniforms.uGrime = grime; if (m.defines?.FLEX) { s.uniforms.uWh = { value: m.userData.wh }; s.uniforms.uWn = { value: m.userData.wn }; } m.userData.u = s.uniforms;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP, vWN, vOP; uniform vec3 uCam;\n#ifdef FLEX\nuniform vec4 uWh[4]; uniform vec3 uWn[4];\n#endif')
      .replace('#include <project_vertex>', `vec4 wq=modelMatrix*vec4(transformed,1.); 
#ifdef FLEX
        for(int i=0;i<4;i++){ vec3 q=wq.xyz-uWh[i].xyz; float h=dot(q,uWn[i]), f=uWh[i].w; if(f>.0005 && dot(q,q)<.16 && h<f*2.2){ float g=(h+f*2.2)*.5; g=max(h,mix(f,g,smoothstep(0.,f*2.2,h))); wq.xyz+=uWn[i]*(g-h); } } // woven wire flattens where it meets the soil
#endif
        vWP=wq.xyz; vWN=mat3(modelMatrix)*objectNormal; vOP=position; vec2 dq=wq.xz-uCam.xz; wq.y-=dot(dq,dq)/3474800.; vec4 mvPosition=viewMatrix*wq; gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DShadow;\nvarying vec3 vWP, vWN, vOP; uniform float uDust; uniform vec3 uGrime; uniform vec3 uCam;\n' + HEIGHT + LIGHT.replace(/uniform highp/g, 'uniform highp') + `
      float hh3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float nn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hh3(i),hh3(i+vec3(1,0,0)),f.x),mix(hh3(i+vec3(0,1,0)),hh3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh3(i+vec3(0,0,1)),hh3(i+vec3(1,0,1)),f.x),mix(hh3(i+vec3(0,1,1)),hh3(i+1.),f.x),f.y),f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef GRIME
        if(uGrime.z>0. && distance(vWP,uCam)<uGrime.z) discard;
#endif`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float dn=nn3(vOP*7.)*.55+nn3(vOP*31.)*.3+nn3(vOP*120.)*.15, dU=clamp(normalize(vWN).y*.6+.4,0.,1.);
        float dq=uDust;
#ifdef GRIME
        dq*=.45+.65*uGrime.x+.75*uGrime.x*smoothstep(1.,.05,vWP.y-uGrime.y)+.25*uGrime.x*dU; dq=min(dq,.76); // thrown up from the wheels, so thickest low down and on ledges
#endif
        float dA=clamp(smoothstep(.72,.18,dn-dq*.55-dU*.12+.12)*dq*1.35,0.,.95);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.104,.092),dA); roughnessFactor=mix(roughnessFactor,.98,dA)+(nn3(vOP*60.)-.5)*.10;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef FOIL
        { // hand-wrapped Kapton: flat facets between creases, each throwing its own glint
          vec3 q=vOP*vec3(9.,9.,12.); q+=1.3*vec3(nn3(vOP*5.),nn3(vOP*5.+9.),nn3(vOP*5.+21.)); vec3 c=floor(q), w=vec3(0.); float d1=9.; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){ vec3 g=c+vec3(x,y,z), o=vec3(hh3(g),hh3(g+17.),hh3(g+31.)); float d=dot(q-g-o,q-g-o); if(d<d1){ d1=d; w=o; } }
          vec3 fine=vec3(nn3(vOP*46.),nn3(vOP*46.+7.),nn3(vOP*46.+15.))-.5; normal=normalize(normal+(w-.5)*.80+fine*.55); }
#endif`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-dA;')
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        { float sS=macroShadow(vWP.xz); if(sS>0.) sS*=objShadow(vWP,normalize(vWN)*(gl_FrontFacing?1.:-1.)); reflectedLight.directDiffuse*=sS; reflectedLight.directSpecular*=sS; float sm=max(reflectedLight.directSpecular.r,1e-6), lm=uSunE*.55; reflectedLight.directSpecular*=lm/(lm+sm); } // a glint fills only part of a pixel, so it cannot flood the lens`);
  };
  m.customProgramCacheKey = () => 'solid' + (m.defines?.FLEX ?? '') + (m.defines?.GRIME ? 'g' : '') + (m.defines?.FOIL ? 'f' : '');
}
export const solidify = (root, terrain, dust = {}, dirty = false) => root.traverse(o => { if (o.isMesh) { o.layers.enable(1); for (const m of [].concat(o.material)) { if (/foil/.test(m.name)) m.defines = { ...m.defines, FOIL: 1 }; if (dirty) m.defines = { ...m.defines, GRIME: 1 }; solid(m, terrain, dust[m.name] ?? dust.default ?? .5); } } });
