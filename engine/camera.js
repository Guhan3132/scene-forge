// Camera path. CAMERA.keys = [{ t, pos:[x,y,z], look:[x,y,z], fov?, exposure?, lens?, cut? }, ...]
// The look-at point is also the focus point. `cut:true` starts a new shot. Everything is a pure function of time.
window.Cam = (() => {
  let DUR = 10, segs = [], FOV = 50, hand = 1, meterTable = null, gain = 1;
  function init(cam, scene, meter) {
    const f = cam.format || '16:9', [a, b] = f.split(':').map(Number); DUR = cam.duration; hand = cam.handheld ?? 1; gain = cam.exposure ?? 1; meterTable = meter;
    FOV = cam.fov || (a < b ? 68 : a === b ? 54 : 44); segs = [];
    const ks = cam.keys.map(k => ({ ...k })).sort((p, q) => p.t - q.t); if (!ks.length) throw Error('camera.js needs at least one key');
    for (const k of ks) { if (!segs.length || k.cut) segs.push([]); segs[segs.length - 1].push(k); }
    segs = segs.map((s, i) => {
      const ang = s.map(k => { const d = k.look.map((v, j) => v - k.pos[j]); return [Math.atan2(-d[0], -d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2])), Math.hypot(...d)]; });
      for (let j = 1; j < ang.length; j++) { while (ang[j][0] - ang[j - 1][0] > Math.PI) ang[j][0] -= 2 * Math.PI; while (ang[j][0] - ang[j - 1][0] < -Math.PI) ang[j][0] += 2 * Math.PI; }
      return { a: i ? s[0].t : 0, b: i < segs.length - 1 ? segs[i + 1][0].t : DUR, T: s.map(k => k.t), C: s.map((k, j) => [...k.pos, ...ang[j], k.fov || FOV, k.lens ?? 1, Math.log(k.exposure || 1)]), manual: s.every(k => k.exposure) };
    });
  }
  function curve({ T, C }, t) { // non-uniform Catmull-Rom that eases in and out at the ends of a shot
    if (T.length === 1) return C[0]; t = Math.max(T[0], Math.min(T[T.length - 1], t));
    let i = 0; while (i < T.length - 2 && t > T[i + 1]) i++; const h = T[i + 1] - T[i], s = (t - T[i]) / h, s2 = s * s, s3 = s2 * s;
    const tan = (j, c) => j <= 0 || j >= T.length - 1 ? 0 : ((C[j + 1][c] - C[j][c]) / (T[j + 1] - T[j]) * (T[j] - T[j - 1]) + (C[j][c] - C[j - 1][c]) / (T[j] - T[j - 1]) * (T[j + 1] - T[j])) / (T[j + 1] - T[j - 1]);
    return C[0].map((_, c) => (2 * s3 - 3 * s2 + 1) * C[i][c] + (s3 - 2 * s2 + s) * h * tan(i, c) + (-2 * s3 + 3 * s2) * C[i + 1][c] + (s3 - s2) * h * tan(i + 1, c));
  }
  const segAt = t => { let i = 0; while (i < segs.length - 1 && t >= segs[i].b - 1e-6) i++; return i; };
  const nz = (t, a) => Math.sin(t * 1.31 + a) * .5 + Math.sin(t * 2.17 + a * 2.3) * .3 + Math.sin(t * 3.71 + a * 4.1) * .2 + Math.sin(t * 7.3 + a * 1.7) * .06;
  function autoExp(i, t) { const m = meterTable?.[i]; if (!m) return 1; const f = Math.max(0, Math.min(1, (t - m.a) / Math.max(1e-6, m.b - m.a))) * (m.v.length - 1), k = Math.min(m.v.length - 2, Math.floor(f)); return m.v.length < 2 ? m.v[0] : m.v[k] * (1 - (f - k)) + m.v[k + 1] * (f - k); }
  // shot: optional shot number, so motion blur next to a cut never samples the neighbouring shot
  function at(t, handheld, shot) {
    t = Math.max(0, Math.min(DUR, t)); const i = shot ?? segAt(t), S = segs[i], v = curve(S, t), w = curve(S, t + .05), sp = Math.hypot(w[0] - v[0], w[2] - v[2]) / .05, step = Math.min(1, sp / .8) * hand, H = hand;
    const o = { pos: [v[0], v[1], v[2]], yaw: v[3], pitch: v[4], roll: 0, focus: Math.max(.25, v[5]), fov: v[6], lens: v[7], exposure: (S.manual ? Math.exp(v[8]) : autoExp(i, t)) * gain };
    if (handheld && H) { const z = Math.min(1, v[6] / 50), ph = t * 1.75 * 6.283; o.pos[0] += .011 * H * nz(t, 1); o.pos[1] += .009 * H * nz(t, 2) + .007 * step * Math.sin(ph); o.pos[2] += .009 * H * nz(t, 3); o.yaw += z * (.0075 * H * nz(t * .9, 4) + .0018 * step * Math.sin(ph / 2)); o.pitch += z * (.006 * H * nz(t * .9, 5) + .0014 * step * Math.sin(ph + .6)); o.roll = .0055 * H * nz(t * .7, 6); }
    return o;
  }
  return { init, at, segAt, get DUR() { return DUR; }, get segs() { return segs; }, set meter(m) { meterTable = m; } };
})();
