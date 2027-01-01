// Geometry helpers. Every vertex carries BOTH a bevelled and a sharp version of itself
// (position/normal = bevelled, aP/aN = sharp) so the "bevel" switch is a uniform, not a rebuild.
// aM   = offset from the tidy to the slightly messy placement ("imperfections" switch)
// aTint= rgb tint, a = how close the vertex is to a worn edge
window.Geo = (() => {
  const T = () => window.THREE;
  let seed = 7;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rr = (a, b) => a + (b - a) * rnd();
  const setSeed = s => { seed = s; };

  const pack = (pos, nor, sp, sn, uv, edge, idx) => ({ pos, nor, sp, sn, uv, edge, idx });

  // Rounded box in metres; grain (u) runs along the longest side.
  function rbox(w, h, d, r = .012, wear = .03) {
    const s = [w, h, d], H = [w / 2, h / 2, d / 2];
    r = Math.min(r, Math.min(w, h, d) * .48);
    const axis = H.map(k => {
      const wr = Math.min(wear, (k - r) * .6), l = [-k, -k + r * .3, -k + r];
      if (k - r > .02) l.push(-k + r + wr, k - r - wr);
      l.push(k - r, k - r * .3, k); return l;
    });
    const long = s.indexOf(Math.max(...s));
    const pos = [], nor = [], sp = [], sn = [], uv = [], edge = [], idx = [];
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
      const a = (ax + 1) % 3, b = (ax + 2) % 3, A = axis[a], B = axis[b], base = pos.length / 3;
      for (const q of B) for (const p of A) {
        const P = [0, 0, 0]; P[ax] = sg * H[ax]; P[a] = p; P[b] = q;
        const I = P.map((v, i) => Math.max(-H[i] + r, Math.min(H[i] - r, v)));
        let n = P.map((v, i) => v - I[i]); const L = Math.hypot(...n) || 1; n = n.map(v => v / L);
        pos.push(...I.map((v, i) => v + n[i] * r)); nor.push(...n); sp.push(...P);
        const N = [0, 0, 0]; N[ax] = sg; sn.push(...N);
        let u, v; if (long === a) { u = p; v = q + sg * H[ax]; } else if (long === b) { u = q; v = p + sg * H[ax]; } else { u = p; v = q; }
        uv.push(u, v);
        const da = H[a] - Math.abs(p), db = H[b] - Math.abs(q);
        edge.push(Math.min(da, db) < r * 1.01 ? 1 : 0);
      }
      const nA = A.length, nB = B.length;
      for (let j = 0; j < nB - 1; j++) for (let i = 0; i < nA - 1; i++) {
        const o = base + j * nA + i, c = [o, o + 1, o + nA + 1, o + nA];
        sg > 0 ? idx.push(c[0], c[1], c[2], c[0], c[2], c[3]) : idx.push(c[0], c[2], c[1], c[0], c[3], c[2]);
      }
    }
    return pack(pos, nor, sp, sn, uv, edge, idx);
  }

  // Surface of revolution from [[r,y],...]; smoothed. Sharp version = 8-sided, flat shaded.
  function lathe(prof, seg = 28, sub = 3, wearY = null) {
    const P = [];
    for (let i = 0; i < prof.length - 1; i++) {
      const p0 = prof[Math.max(0, i - 1)], p1 = prof[i], p2 = prof[i + 1], p3 = prof[Math.min(prof.length - 1, i + 2)];
      for (let k = 0; k < sub; k++) {
        const t = k / sub, f = j => { const m1 = (p2[j] - p0[j]) * .35, m2 = (p3[j] - p1[j]) * .35, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p1[j] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[j] + (t3 - t2) * m2; };
        P.push([Math.max(0, f(0)), f(1)]);
      }
    }
    P.push(prof[prof.length - 1]);
    const pos = [], nor = [], sp = [], sn = [], uv = [], edge = [], idx = [];
    let arc = 0; const rm = Math.max(...P.map(p => p[0]));
    const fac = 8, fa = Math.PI * 2 / fac;
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      let nr = b[1] - a[1], ny = -(b[0] - a[0]); const L = Math.hypot(nr, ny) || 1; nr /= L; ny /= L;
      if (i) arc += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
      // convex profile = worn
      let cv = 0; if (i && i < P.length - 1) { const x1 = p[0] - a[0], y1 = p[1] - a[1], x2 = b[0] - p[0], y2 = b[1] - p[1]; cv = (x2 * y1 - y2 * x1) < 0 ? 0 : Math.min(1, Math.abs(Math.atan2(y1 * x2 - x1 * y2, x1 * x2 + y1 * y2)) * 1.3); }
      for (let s = 0; s <= seg; s++) {
        const th = s / seg * Math.PI * 2, c = Math.cos(th), z = Math.sin(th);
        pos.push(p[0] * c, p[1], p[0] * z); nor.push(nr * c, ny, nr * z);
        const fi = Math.min(fac - 1, Math.floor(th / fa + 1e-6)), t0 = fi * fa, t1 = t0 + fa, k = (th - t0) / fa, mid = t0 + fa / 2;
        sp.push(p[0] * (Math.cos(t0) * (1 - k) + Math.cos(t1) * k), p[1], p[0] * (Math.sin(t0) * (1 - k) + Math.sin(t1) * k));
        sn.push(nr * Math.cos(mid), ny, nr * Math.sin(mid));
        uv.push(arc, th * rm); edge.push(cv);
      }
    });
    const n = seg + 1;
    for (let i = 0; i < P.length - 1; i++) for (let s = 0; s < seg; s++) { const o = i * n + s; idx.push(o, o + n, o + n + 1, o, o + n + 1, o + 1); }
    return pack(pos, nor, sp, sn, uv, edge, idx);
  }

  // Wrap any THREE geometry. sharp = optional matching geometry.
  function wrap(g, sharp, uvScale = 1, worldUV) {
    const nI = a => Array.from(a.array);
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = nI(g.attributes.position), nor = nI(g.attributes.normal);
    const sp = sharp ? nI(sharp.attributes.position) : pos.slice(), sn = sharp ? nI(sharp.attributes.normal) : nor.slice();
    let uv = [];
    if (worldUV || !g.attributes.uv) for (let i = 0; i < pos.length; i += 3) {
      const a = [Math.abs(sn[i]), Math.abs(sn[i + 1]), Math.abs(sn[i + 2])];
      if (a[1] >= a[0] && a[1] >= a[2]) uv.push(pos[i], pos[i + 2]); else if (a[0] >= a[2]) uv.push(pos[i + 2], pos[i + 1]); else uv.push(pos[i], pos[i + 1]);
    } else uv = nI(g.attributes.uv).map(v => v * uvScale);
    const n = pos.length / 3, idx = g.index ? nI(g.index) : Array.from({ length: n }, (_, i) => i);
    return pack(pos, nor, sp, sn, uv, new Array(n).fill(0), idx);
  }

  // Extruded 2D outline (points in metres), depth along +z, rounded rim. holes = arrays of points.
  function extrude(pts, depth, bevel = .012, holes = [], segs = 3) {
    const t = T(), mk = b => {
      const V = p => new t.Vector2(p[0], p[1]), s = new t.Shape(pts.map(V)); holes.forEach(h => s.holes.push(new t.Path(h.map(V))));
      const g = new t.ExtrudeGeometry(s, { depth: depth - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: segs, curveSegments: 8 });
      g.translate(0, 0, b); return g;
    };
    const g = wrap(mk(bevel), mk(1e-4), 1, true);
    return g;
  }
  function tube(pts, r, seg = 24, rad = 8, closed = false) {
    const t = T(), c = new t.CatmullRomCurve3(pts.map(p => new t.Vector3(...p)), closed);
    const g = new t.TubeGeometry(c, seg, r, rad, closed), L = c.getLength();
    const o = wrap(g); for (let i = 0; i < o.uv.length; i += 2) { o.uv[i] *= L; o.uv[i + 1] *= r * 6.28; } return o;
  }
  function torus(R, r, a = 32, b = 10) { const o = wrap(new (T().TorusGeometry)(R, r, b, a)); for (let i = 0; i < o.uv.length; i += 2) { o.uv[i] *= R * 6.28; o.uv[i + 1] *= r * 6.28; } return o; }
  function sphere(r, a = 20, b = 14) { const o = wrap(new (T().SphereGeometry)(r, a, b)); for (let i = 0; i < o.uv.length; i += 2) { o.uv[i] *= r * 6.28; o.uv[i + 1] *= r * 3.14; } return o; }
  // Parametric sheet f(u,v)->[x,y,z]
  function sheet(f, nu, nv, su = 1, sv = 1) {
    const pos = [], uv = [], idx = [], t = T();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...f(i / nu, j / nv)); uv.push(i / nu * su, j / nv * sv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * (nu + 1) + i; idx.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1); }
    const g = new t.BufferGeometry(); g.setAttribute('position', new t.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new t.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return wrap(g);
  }

  // Collects parts per material, then merges each into one draw call.
  class Builder {
    constructor() { this.b = {}; }
    // m: {p:[x,y,z], r:[rx,ry,rz], s:scale, mess:metres/radians of untidiness, tint:[r,g,b]}
    add(mat, g, m = {}) {
      const t = T(), e = new t.Euler(...(m.r || [0, 0, 0]), m.order || 'YXZ'), s = m.s || 1, sc = Array.isArray(s) ? new t.Vector3(...s) : new t.Vector3(s, s, s);
      const p = new t.Vector3(...(m.p || [0, 0, 0]));
      let tidy = new t.Matrix4().compose(p, new t.Quaternion().setFromEuler(e), sc), M = tidy.clone();
      if (m.mess) {
        const k = m.mess, e2 = new t.Euler(e.x, e.y + rr(-k, k) * 4, e.z, e.order), p2 = p.clone().add(new t.Vector3(rr(-k, k), 0, rr(-k, k)));
        M.compose(p2, new t.Quaternion().setFromEuler(e2), sc);
      }
      if (m.pre) { tidy.premultiply(m.pre); M.premultiply(m.pre); }
      const nm = new t.Matrix3().getNormalMatrix(M), B = this.b[mat] ||= { pos: [], nor: [], sp: [], sn: [], mess: [], uv: [], tint: [], idx: [] };
      const tint = m.tint || [1, 1, 1], tv = m.vary ?? .1, kk = 1 + rr(-tv, tv), base = B.pos.length / 3, ou = m.raw ? 0 : rnd() * 5, ov = m.raw ? 0 : rnd() * 5;
      const v = new t.Vector3(), w = new t.Vector3(), n = g.pos.length / 3;
      for (let i = 0; i < n; i++) {
        v.fromArray(g.pos, i * 3).applyMatrix4(M); B.pos.push(v.x, v.y, v.z);
        v.fromArray(g.nor, i * 3).applyMatrix3(nm).normalize(); B.nor.push(v.x, v.y, v.z);
        v.fromArray(g.sp, i * 3); w.copy(v).applyMatrix4(tidy); v.applyMatrix4(M); B.sp.push(v.x, v.y, v.z); B.mess.push(v.x - w.x, v.y - w.y, v.z - w.z);
        v.fromArray(g.sn, i * 3).applyMatrix3(nm).normalize(); B.sn.push(v.x, v.y, v.z);
        B.uv.push(g.uv[i * 2] * (m.uvs || 1) + ou, g.uv[i * 2 + 1] * (m.uvs || 1) + ov);
        B.tint.push(tint[0] * kk, tint[1] * kk, tint[2] * kk, g.edge[i]);
      }
      const flip = M.determinant() < 0;
      for (let i = 0; i < g.idx.length; i += 3) flip ? B.idx.push(base + g.idx[i], base + g.idx[i + 2], base + g.idx[i + 1]) : B.idx.push(base + g.idx[i], base + g.idx[i + 1], base + g.idx[i + 2]);
    }
    box(mat, x0, x1, y0, y1, z0, z1, r, o = {}) { this.add(mat, rbox(x1 - x0, y1 - y0, z1 - z0, r ?? .012, o.wear), { ...o, p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] }); }
    build(mats, parent) {
      const out = {};
      for (const k in this.b) { const g = toGeometry(this.b[k]); const m = new (T().Mesh)(g, mats[k]); if (!mats[k]) throw Error('no material ' + k); m.name = k; m.castShadow = !mats[k].userData.noCast; m.receiveShadow = true; m.frustumCulled = false; m.customDepthMaterial = window.Mats.depthFor(mats[k]); parent.add(m); out[k] = m; }
      this.b = {}; return out;
    }
  }
  function toGeometry(B) {
    const t = T(), g = new t.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new t.BufferAttribute(new Float32Array(a), s));
    A('position', B.pos, 3); A('normal', B.nor, 3); A('aP', B.sp, 3); A('aN', B.sn, 3); A('aM', B.mess || new Array(B.pos.length).fill(0), 3); A('uv', B.uv, 2);
    if (B.tint) A('aTint', B.tint, 4); else A('aTint', B.edge.flatMap(e => [1, 1, 1, e]), 4);
    g.setIndex(new t.BufferAttribute(new Uint32Array(B.idx), 1)); return g;
  }
  return { rnd, rr, setSeed, rbox, lathe, wrap, extrude, tube, torus, sphere, sheet, Builder, toGeometry };
})();
