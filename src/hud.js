import { SITES } from './sites.js';
const $ = s => document.querySelector(s);
export class Hud {
  constructor(terrain, rover, S) {
    Object.assign(this, { t: terrain, r: rover, S }); this.tape = $('#tape').getContext('2d'); this.map = $('#map canvas').getContext('2d'); this.trail = []; this.hold = 0; this.mass = 0;
    // shaded relief for the map, straight from the elevation model
    const n = 1024, h = terrain.h[0], c = this.rel = new OffscreenCanvas(n, n), g = c.getContext('2d'), d = g.createImageData(n, n), at = (x, y) => h[Math.min(4095, y * 4) * 4096 + Math.min(4095, x * 4)];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = Math.max(1, Math.min(n - 2, x)), Y = Math.max(1, Math.min(n - 2, y)), sx = (at(X + 1, Y) - at(X - 1, Y)) / 16, sy = (at(X, Y + 1) - at(X, Y - 1)) / 16, l = Math.max(0, (-sx * .75 + sy * .2 + .5) / Math.sqrt(1 + sx * sx + sy * sy)), i = (y * n + x) * 4, v = 35 + l * 250; d.data[i] = v; d.data[i + 1] = v * .97; d.data[i + 2] = v * .92; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  target(s) { this.tg = s; const b = $('#tgt b'); b.textContent = s ? s.name : ''; }
  clock(t) { $('#clock').textContent = t; }
  card(h, t, small) { const c = $('#card'), mk = (e, v) => { const n = document.createElement(e); n.textContent = v; return n; }; c.replaceChildren(mk('h2', h), mk('p', t), mk('small', small)); c.hidden = false; clearTimeout(this._c); this._c = setTimeout(() => c.hidden = true, 15000); }
  say(t, sec = 4) { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(this._m); this._m = setTimeout(() => m.classList.remove('on'), sec * 1000); }
  update(dt, snd) {
    const { r, S } = this, p = r.p, hd = r.heading, home = { name: 'Lunar module', x: 0, z: 0 }, tg = this.tg ?? home, dx = tg.x - p.x, dz = tg.z - p.z, dist = Math.hypot(dx, dz), brg = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
    this.f = (this.f ?? 0) + 1; if (this.f % 3 === 0) {
      const g = this.tape, W = 840, px = W / 90; g.clearRect(0, 0, W, 76); g.fillStyle = g.strokeStyle = '#ece8df'; g.font = '600 24px Archivo, Arial'; g.textAlign = 'center'; g.lineWidth = 2;
      for (let a = Math.ceil((hd - 45) / 5) * 5; a <= hd + 45; a += 5) { const x = W / 2 + (a - hd) * px, m = ((a % 360) + 360) % 360, al = 1 - Math.abs(a - hd) / 46; g.globalAlpha = Math.max(0, al); g.beginPath(); g.moveTo(x, 62); g.lineTo(x, m % 15 ? 54 : 46); g.stroke(); if (m % 15 === 0) g.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[m] ?? m, x, 36); }
      g.globalAlpha = 1; let rel = ((brg - hd + 540) % 360) - 180; const x = W / 2 + Math.max(-45, Math.min(45, rel)) * px; g.fillStyle = '#f0a63a'; g.beginPath(); g.moveTo(x, 60); g.lineTo(x - 11, 76); g.lineTo(x + 11, 76); g.fill();
      $('#tgt b').textContent = tg.name; $('#tgt span').textContent = `${dist > 999 ? (dist / 1000).toFixed(2) + ' km' : Math.round(dist) + ' m'}, bearing ${String(Math.round(brg) % 360).padStart(3, '0')}°`;
      $('#spd').textContent = Math.round(Math.abs(r.speed) * 3.6); $('#slp').textContent = Math.round(Math.acos(Math.min(1, r.up.y)) * 57.3) + '°'; $('#bat').textContent = Math.round(S.battery * 100) + '%'; $('#odo').textContent = (r.odo / 1000).toFixed(2) + ' km'; $('#mode').textContent = r.mode.name;
    }
    if (this.f % 6 === 0) this.drawMap(tg, hd);
    const l = this.trail[this.trail.length - 1]; if (!l || Math.hypot(l[0] - p.x, l[1] - p.z) > 6) { this.trail.push([p.x, p.z]); if (this.trail.length > 4000) this.trail.shift(); }
    if (r.up.y < .35 && Math.abs(r.speed) < .5) this.say('Rolled over. Press R to right the rover.', 1.5);
    this.sample(dt, dist, snd);
    if (S.kind === 'traverse' && !this.tg && S.done.size === SITES.length && !S.over && Math.hypot(p.x, p.z) < 30 && Math.abs(r.speed) < 1) { S.over = true; const m = Math.round(S.time / 60); this.card('Traverse complete', `${this.mass.toFixed(1)} kg of samples home in ${m} minutes, over ${(r.odo / 1000).toFixed(1)} km. The Apollo 15 crew covered 27.9 km in three days.`, 'Free drive from here.'); snd.quindar(); S.save(true); }
  }
  sample(dt, dist, snd) {
    const { S, r } = this, a = $('#act'), near = this.tg?.text && dist < 45, stop = Math.abs(r.speed) < .4; a.classList.toggle('on', !!near); if (!near) { this.hold = 0; return; }
    a.firstElementChild.textContent = stop ? 'Hold E to collect a sample' : 'Stop here to collect a sample'; this.hold = stop && S.keys.KeyE ? this.hold + dt / 3 : Math.max(0, this.hold - dt); a.querySelector('i').style.width = Math.min(1, this.hold) * 100 + '%';
    if (this.hold < 1) return; this.hold = 0; const s = this.tg; S.done.add(s.id); this.mass += s.mass; snd.quindar(1); this.card(s.name, s.text, `${s.mass} kg collected, ${this.mass.toFixed(1)} kg aboard`); S.save();
    const nx = SITES.find(q => !S.done.has(q.id)); this.target(nx ?? null); this.say(nx ? `Next stop: ${nx.name}` : 'All samples aboard. Drive back to the lunar module.', 6);
  }
  drawMap(tg, hd) {
    const g = this.map, W = 440, b = this.t.box[0], p = this.r.p, span = 1500, k = W / span; g.save(); g.clearRect(0, 0, W, W); g.translate(W / 2, W / 2); g.rotate(-hd * Math.PI / 180); g.scale(k, k); g.translate(-p.x, -p.z); g.fillStyle = '#2a2927'; g.fillRect(p.x - span, p.z - span, span * 2, span * 2); g.drawImage(this.rel, b.x, b.z, b.size, b.size);
    g.strokeStyle = '#f0a63a'; g.lineWidth = 3 / k; g.beginPath(); this.trail.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.lineTo(p.x, p.z); g.stroke(); const dot = (x, z, c, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, z, r / k, 0, 7); g.fill(); }; dot(0, 0, '#ece8df', 7);
    for (const s of SITES) dot(s.x, s.z, this.S.done.has(s.id) ? '#8d887c' : '#f0a63a', s === this.tg ? 8 : 5); if (this.S.race?.on) this.S.race.g.forEach(q => dot(q.x, q.z, '#ece8df', 4)); if (this.tg) dot(this.tg.x, this.tg.z, '#f0a63a', 8); g.restore();
    const dx = tg.x - p.x, dz = tg.z - p.z, a = Math.atan2(dx, -dz) - hd * Math.PI / 180; if (Math.hypot(dx, dz) * k > W / 2 - 16) { g.save(); g.translate(W / 2, W / 2); g.rotate(a); g.fillStyle = '#f0a63a'; g.beginPath(); g.moveTo(0, -W / 2 + 6); g.lineTo(-11, -W / 2 + 26); g.lineTo(11, -W / 2 + 26); g.fill(); g.restore(); }
    g.fillStyle = '#ece8df'; g.beginPath(); g.moveTo(W / 2, W / 2 - 13); g.lineTo(W / 2 - 9, W / 2 + 10); g.lineTo(W / 2, W / 2 + 5); g.lineTo(W / 2 + 9, W / 2 + 10); g.fill();
  }
}
