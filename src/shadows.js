import * as THREE from 'three';
/** Two sun-aligned shadow maps for solid objects: 6 mm texels around the rover, 5 cm texels further out. */
export class SunShadows {
  constructor(renderer, scene, uniforms, sizes = [4096, 4096], spans = [26, 220]) {
    Object.assign(this, { renderer, scene, u: uniforms, spans, sizes });
    this.rev = renderer.capabilities.reversedDepthBuffer;
    this.mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.c = spans.map((s, i) => {
      const d = new THREE.DepthTexture(sizes[i], sizes[i], THREE.FloatType); d.compareFunction = this.rev ? THREE.GreaterEqualCompare : THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
      const rt = new THREE.WebGLRenderTarget(sizes[i], sizes[i], { depthTexture: d, format: THREE.RedFormat, type: THREE.UnsignedByteType });
      const cam = new THREE.OrthographicCamera(-s / 2, s / 2, s / 2, -s / 2, 0, s * 3); cam.layers.set(1); this.u['tSM' + i].value = d; return { rt, cam, at: new THREE.Vector3(1e9, 0, 0) };
    });
    this.u.uSMi.value.set(1 / sizes[0], 1 / sizes[1], 0, 0);
  }
  invalidate() { this.c.forEach(c => c.at.set(1e9, 0, 0)); }
  render(focus, sun) {
    const r = this.renderer, S = this.scene, ov = S.overrideMaterial, old = r.getRenderTarget(), bg = S.background, env = S.environment;
    S.overrideMaterial = this.mat; S.background = null; S.environment = null;
    this.c.forEach((c, i) => {
      const span = this.spans[i], tex = span / this.sizes[i];
      if (i && c.at.distanceTo(focus) < 6) return;             // the wide map only holds rocks and the lander: refresh when we have moved
      c.at.copy(focus); const cam = c.cam;
      cam.up.set(0, 1, 0); cam.position.copy(focus).addScaledVector(sun, span * 1.5); cam.lookAt(focus); cam.updateMatrixWorld();
      // snap to texels so edges do not crawl
      const q = focus.clone().applyMatrix4(new THREE.Matrix4().extractRotation(cam.matrixWorld).invert()), dx = q.x - Math.round(q.x / tex) * tex, dy = q.y - Math.round(q.y / tex) * tex;
      cam.translateX(-dx); cam.translateY(-dy); cam.updateMatrixWorld();
      cam.layers.set(1); if (i) cam.layers.set(2);
      r.setRenderTarget(c.rt); r.clear(); r.render(S, cam);
      const f = span * 3, h = span / 2, z = this.rev ? [1 / f, 1] : [-1 / f, 0], b = this.rev ? 1.2e-2 / f : -1.2e-2 / f;
      this.u['uSMat' + i].value.set(.5 / h, 0, 0, .5, 0, .5 / h, 0, .5, 0, 0, z[0], z[1] + b * (i ? 5 : 1), 0, 0, 0, 1).multiply(cam.matrixWorldInverse);
    });
    S.overrideMaterial = ov; S.background = bg; S.environment = env; r.setRenderTarget(old);
  }
}
