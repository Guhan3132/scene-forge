// A small soundscape made entirely in code, so it has no licence or copyright claims.
// sound: { mood:'calm'|'warm'|'mysterious'|'none', music:.5, ambience:{ room,wind,rain,birds,fire,clock,crickets,hum : 0..1 } }
import fs from 'node:fs';
const SR = 44100;
export function make(o, dur, file) {
  const N = Math.round(dur * SR), L = new Float32Array(N), R = new Float32Array(N); let seed = 5; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const put = (i, v, pan = 0) => { if (i >= 0 && i < N) { L[i] += v * Math.cos((pan + 1) * Math.PI / 4); R[i] += v * Math.sin((pan + 1) * Math.PI / 4); } }, A = { room: .3, ...o.ambience }, mus = o.music ?? .5;
  const noise = (amp, lo, hi, mod, pan) => { if (!amp) return; let a = 0, b = 0; const kl = 1 - Math.exp(-6.283 * hi / SR), kh = 1 - Math.exp(-6.283 * lo / SR); for (let i = 0; i < N; i++) { a += kl * (rnd() * 2 - 1 - a); b += kh * (a - b); put(i, (a - b) * amp * (mod ? mod(i / SR) : 1), pan); } };
  const drift = (s, d) => t => 1 - d + d * (.5 + .3 * Math.sin(t * s) + .2 * Math.sin(t * s * 2.7 + 1));
  for (const p of [-.7, .7]) { noise(.05 * A.room, 60, 420, null, p); noise(.5 * (A.wind || 0), 90, 520 + p * 60, drift(.45 + p * .05, .7), p); noise(.16 * (A.rain || 0), 900, 7000, drift(.2, .2), p); noise(.05 * (A.fire || 0), 80, 700, drift(3, .5), p); }
  const ping = (t, f, d, v, pan, fm = 0) => { const s = Math.round(t * SR), n = Math.round(d * 6 * SR); for (let i = 0; i < n && s + i < N; i++) { const x = i / SR; put(s + i, Math.sin(6.283 * f * x + fm * Math.sin(6.283 * f * 2.01 * x) * Math.exp(-x / d * 2)) * Math.exp(-x / d) * Math.min(1, x * 400) * v, pan); } };
  if (A.clock) for (let t = .25, k = 0; t < dur; t += .5, k++) { ping(t, k % 2 ? 2300 : 1900, .006, .16 * A.clock, .25, 2); ping(t, k % 2 ? 410 : 350, .012, .07 * A.clock, .25); }
  if (A.fire) for (let t = 0; t < dur; t += .03 + .25 * rnd()) ping(t, 900 + 3000 * rnd(), .003 + .004 * rnd(), .14 * A.fire * rnd(), rnd() - .5, 5);
  if (A.rain) for (let t = 0; t < dur; t += .02 + .09 * rnd()) ping(t, 1200 + 2600 * rnd(), .008, .03 * A.rain * rnd(), rnd() * 2 - 1);
  if (A.birds) for (let t = .6; t < dur; t += 1.1 + 2.6 * rnd()) { const f = 2500 + 1700 * rnd(), pan = rnd() * 1.6 - .8, n = 2 + Math.floor(rnd() * 4), v = (.03 + .05 * rnd()) * A.birds; for (let k = 0; k < n; k++) { const s = Math.round((t + k * .13) * SR), d = .06 + .03 * rnd(); let ph = 0; for (let i = 0; i < d * SR; i++) { const x = i / SR / d; ph += 6.283 * (f * (1 + .22 * Math.sin(3.14 * x) - .1 * k)) / SR; put(s + i, Math.sin(ph) * Math.sin(3.1416 * x) ** 2 * v, pan); } } }
  if (A.crickets) for (let i = 0; i < N; i++) { const t = i / SR, g = Math.max(0, Math.sin(6.283 * 17 * t)) * (Math.sin(6.283 * .9 * t) > -.1 ? 1 : 0); put(i, Math.sin(6.283 * 4300 * t) * g * .018 * A.crickets, -.5); put(i, Math.sin(6.283 * 4680 * t) * Math.max(0, Math.sin(6.283 * 14.3 * t)) * .012 * A.crickets, .6); }
  if (A.hum) for (let i = 0; i < N; i++) { const t = i / SR; put(i, (Math.sin(6.283 * 60 * t) + .5 * Math.sin(6.283 * 120 * t) + .2 * Math.sin(6.283 * 240 * t)) * .02 * A.hum); }
  if (mus && o.mood !== 'none') {
    const M = { calm: [[0, 2, 4, 7, 9], [0, -3, 5, 7], 220, 1.25], warm: [[0, 2, 4, 7, 9, 11], [0, 5, -3, 7], 196, 1.05], mysterious: [[0, 2, 3, 7, 8], [0, -4, 3, -2], 185, 1.6] }[o.mood || 'calm'] || die(o.mood), [sc, roots, base, beat] = M, hz = s => base * 2 ** (s / 12), bar = beat * 4;
    for (let b = 0; b * bar < dur; b++) { const r = roots[b % roots.length], third = o.mood === 'mysterious' || r === -3 ? 3 : 4, s0 = Math.round(b * bar * SR), len = Math.round((bar + 1.6) * SR);
      for (const [k, iv] of [0, 7, 12 + third].entries()) { const f = hz(r + iv - 12), pan = (k - 1) * .5; for (let i = 0; i < len && s0 + i < N; i++) { const x = i / SR, e = Math.min(1, x / 1.5) * Math.min(1, (len / SR - x) / 1.6); put(s0 + i, (Math.sin(6.283 * f * x) + .5 * Math.sin(6.283 * f * 1.003 * x + 1) + .18 * Math.sin(6.283 * f * 2 * x)) * e * .045 * mus, pan); } }
      let n = 2; for (let k = 0; k < 8; k++) if (rnd() < (k % 2 ? .4 : .75)) { n = Math.max(0, Math.min(sc.length * 2 - 1, n + Math.round(rnd() * 4 - 2))); ping((b + k / 8) * bar + rnd() * .012, hz(sc[n % sc.length] + 12 * Math.floor(n / sc.length) + 12), .55, .075 * mus * (.7 + .5 * rnd()), rnd() - .5, .6); } }
  }
  // soft echo, fades, and a level that suits social video
  const d1 = Math.round(.231 * SR), d2 = Math.round(.317 * SR); for (let i = d2; i < N; i++) { const l = L[i - d1], r = R[i - d2]; L[i] += r * .24; R[i] += l * .24; }
  let rms = 0, pk = 0; for (let i = 0; i < N; i++) { const t = i / SR, f = Math.min(1, t / .4) * Math.min(1, (dur - t) / .9); L[i] *= f; R[i] *= f; rms += L[i] ** 2 + R[i] ** 2; } const g = Math.min(12, .11 / Math.sqrt(rms / N / 2 + 1e-12)), sat = x => Math.tanh(x * g * 1.05) * .84;
  const b = Buffer.alloc(44 + N * 4); b.write('RIFF'); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) { const l = sat(L[i]), r = sat(R[i]); pk = Math.max(pk, Math.abs(l), Math.abs(r)); b.writeInt16LE(Math.round(l * 32767), 44 + i * 4); b.writeInt16LE(Math.round(r * 32767), 46 + i * 4); } fs.writeFileSync(file, b); console.log('peak ' + (20 * Math.log10(pk)).toFixed(1) + ' dB');
}
const die = m => { throw Error(`unknown mood "${m}": use calm, warm, mysterious or none`); };
