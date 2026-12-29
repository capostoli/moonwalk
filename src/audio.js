/** No air outside: everything here is what reaches you through the suit, the seat and the radio. */
export class Sound {
  start() {
    if (this.c) { this.c.resume(); return; } const c = this.c = new AudioContext(), m = this.m = c.createGain(); m.gain.value = .7; const cp = c.createDynamicsCompressor(); m.connect(cp).connect(c.destination);
    const nb = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = nb.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; d[i] = (l = l * .6 + w * .4); } this.nb = nb;
    const noise = (f, q, type = 'lowpass') => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(m); s.start(Math.random() * 0); return { b, g }; };
    this.fan = noise(420, .4); this.fan.g.gain.value = .035; this.roll = noise(120, .8); this.breath = noise(900, 1.1, 'bandpass'); this.rattle = noise(1500, 3, 'bandpass');
    this.mo = [1, 2.01, 5.03].map((k, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = i ? 'triangle' : 'sawtooth'; g.gain.value = 0; const f = c.createBiquadFilter(); f.frequency.value = 520; o.connect(f).connect(g).connect(m); o.start(); return { o, g, k }; }); this.next = 0;
  }
  update(sp, load, bump) {
    const c = this.c; if (!c) return; const t = c.currentTime, s = Math.abs(sp), S = (p, v, k = .06) => p.setTargetAtTime(v, t, k);
    for (const m of this.mo) { S(m.o.frequency, 34 * m.k + s * 19 * m.k); S(m.g.gain, Math.min(.05, (.006 * Math.min(1, s) + load * .03) / Math.sqrt(m.k))); }
    S(this.roll.g.gain, Math.min(.5, s * .055)); S(this.roll.b.frequency, 70 + s * 28); S(this.rattle.g.gain, Math.min(.16, s * .004));
    if (bump > .12 && t > (this.lb ?? 0)) { this.lb = t + .09; const b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); b.buffer = this.nb; f.frequency.value = 90 + 160 * bump; g.gain.setValueAtTime(Math.min(1.3, bump * 1.6), t); g.gain.exponentialRampToValueAtTime(.001, t + .28); b.connect(f).connect(g).connect(this.m); b.start(t, Math.random() * 3); b.stop(t + .3); }
    if (t > this.next) { const ex = Math.min(1, s / 9), T = 3.6 - ex * 1.2, g = this.breath.g.gain, f = this.breath.b.frequency; g.setValueAtTime(.0001, t); g.linearRampToValueAtTime(.030, t + T * .22); g.linearRampToValueAtTime(.0001, t + T * .40); g.linearRampToValueAtTime(.042, t + T * .56); g.linearRampToValueAtTime(.0001, t + T * .9); f.setValueAtTime(1300, t); f.setValueAtTime(760, t + T * .45); this.next = t + T; }
  }
  /** Quindar tones: 2525 Hz key, 2475 Hz unkey. */
  quindar(gap = 1.6) { const c = this.c; if (!c) return; [[2525, 0], [2475, gap]].forEach(([f, d]) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + d; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.03, t + .005); g.gain.setValueAtTime(.03, t + .24); g.gain.linearRampToValueAtTime(0, t + .25); o.connect(g).connect(this.m); o.start(t); o.stop(t + .3); }); }
}
