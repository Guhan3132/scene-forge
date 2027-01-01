// Turns SCENE (the user's scene.js) into a lit three.js world: sky, sun, geometry, air and baked bounce light.
window.World = (() => {
  const lum = a => a[0] * .25 + a[1] * .65 + a[2] * .1;
  let slow = false; // no graphics card: coarser bounced light
  let S, scene, renderer, sun, mats, groups = {}, flames, steam, dust, rain, grid, GRID, lights = [], floors = [], dyn, V;
  const v3 = a => new THREE.Vector3(...a);
  const DAY = { dir: [.58, 1.11, .8], color: [1, .885, .7], intensity: 17 }, SKY = { zenith: [.42, .8, 1.62], horizon: [1.75, 1.72, 1.6], ground: [.75, .52, .38], glow: 1, clouds: .8, stars: 0 };

  function sky(k, toSun) {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { uS: { value: toSun }, uZ: { value: v3(k.zenith) }, uH: { value: v3(k.horizon) }, uG: { value: v3(k.ground) }, uK: { value: v3([k.glow, k.clouds, k.stars]) }, uC: { value: v3(k.cloudColor || [2.5, 2.42, 2.3]) } }, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 d;uniform vec3 uS,uZ,uH,uG,uK,uC;${Pipe.NOISE} float f(vec3 p){return n3(p)*.5+n3(p*2.1)*.27+n3(p*4.4)*.15+n3(p*9.1)*.08;}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(uH,uZ,pow(smoothstep(0.,.75,y),.6));float mu=max(dot(v,uS),0.);c+=uK.x*(vec3(1.3,1.1,.8)*pow(mu,9.)*.8+vec3(3.,2.6,2.)*pow(mu,90.));
      vec2 q=v.xz/(y+.16);float k=f(vec3(q*1.25,1.));float cl=smoothstep(.50,.74,k)*smoothstep(.02,.25,y);
      if(uK.z>0.){vec3 g=v*170.,i=floor(g);float h=h3(i);float r=length(fract(g)-.5);c+=uK.z*vec3(1.,.95,.85)*step(.9965,h)*smoothstep(.45,.0,r)*(1.-cl)*smoothstep(.0,.2,y);}
      c=mix(c,uC*(.75+.5*smoothstep(.5,.8,f(vec3(q*1.25+.12,1.)))),cl*uK.y);if(v.y<0.)c=mix(c,uG,smoothstep(0.,-.05,v.y));gl_FragColor=vec4(c,1.);}` });
    const s = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), m); s.frustumCulled = false; s.renderOrder = -10; return s;
  }
  function cards(list, frag, vert, blending) { // camera-facing quads for flames and steam
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f => f.p)), 3)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f => [f.s, f.k])), 2)); g.instanceCount = list.length;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide, toneMapped: false, uniforms: { uT: Mats.G.uT, ...Pipe.shadowU }, vertexShader: `in vec3 iP;in vec2 iS;uniform float uT;out vec2 vU;out float vA;out float vL;out float vK;${Pipe.SHADOW}
      void main(){vU=uv;vK=iS.y;vA=1.;vL=0.;vec3 R=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])),c=iP;vec2 s=vec2(iS.x);${vert} vec3 w=c+R*position.x*s.x+vec3(0,1,0)*position.y*s.y;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, fragmentShader: `precision highp float;in vec2 vU;in float vA,vL,vK;out vec4 o;uniform float uT;${Pipe.NOISE} void main(){${frag}}` });
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; scene.add(me); return me;
  }
  function air() {
    const rr = Geo.rr, sunK = Math.min(1, sun.intensity / 17), fl = dyn.flames.map(f => ({ ...f }));
    for (const f of dyn.fires) for (let i = 0; i < 8; i++) fl.push({ p: [f.p[0] + rr(-.09, .09) * f.s, f.p[1] - rr(0, .03) * f.s, f.p[2] + rr(-.06, .06) * f.s], s: rr(.07, .13) * f.s, k: rr(0, 9) });
    if (fl.length) { flames = cards(fl, `vec2 q=vU*2.-1.;float y=vU.y;q.x+=(n3(vec3(y*3.-uT*2.6,vK*7.,uT*1.1))-.5)*.5*y;float w=.85*pow(y+.03,.45)*pow(1.-y,.8);float d=smoothstep(w,w*.35,abs(q.x))*step(.02,y);float core=smoothstep(.75,.1,y)*smoothstep(w*.7,0.,abs(q.x));o=vec4(mix(vec3(9.,2.6,.35),vec3(13.,8.4,3.2),core)*d,d);`,
      `float fk=.82+.25*sin(uT*4.6+iS.y*5.)*sin(uT*3.1+iS.y*3.);s=vec2(iS.x*.85,iS.x*1.9*fk);c.y+=s.y*.5;`, THREE.AdditiveBlending); flames.renderOrder = 2; }
    const amb = lum(Mats.G.uSkyAmb.value.toArray()), steamCol = [.34, .30, .26].map(x => (x * Math.max(.3 + .7 * sunK, Math.min(1.6, amb * .45))).toFixed(3)).join(','), st = []; for (const p of dyn.steams) for (let i = 0; i < 22; i++) st.push({ p: p.p, s: p.s, k: Math.min(.999, i / 22 + rr(0, .03)) + 10 * Math.round(p.k * 10) });
    if (st.length) { steam = cards(st, `vec2 q=vU*2.-1.;float r=dot(q,q);float n=n3(vec3(q*1.7+vK*31.,uT*.35+vK*9.))*.65+n3(vec3(q*4.+vK*17.,uT*.6))*.35;float a=min(.9,smoothstep(1.,.05,r)*smoothstep(.36,.72,n)*vA*.30*floor(vK/10.)*.1);o=vec4(vec3(${steamCol})+vec3(5.2,4.6,3.7)*vL*${sunK.toFixed(3)},a);`,
      `float l=fract(iS.y+uT*.13);vA=smoothstep(0.,.1,l)*pow(1.-l,1.3);c+=iS.x*vec3(.10*sin(uT*.5+iS.y*20.)*l+.10*l,l*1.45,.07*cos(uT*.4+iS.y*31.)*l);s=iS.x*vec2(.14+.62*l);vL=sunVis(c);`, THREE.NormalBlending); steam.renderOrder = 3; }
    const boxes = S.indoor?.length ? S.indoor : [S.bounds], vol = boxes.map(b => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2])), tot = vol.reduce((a, b) => a + b, 0), N = Math.round(Math.min(12000, 24 * tot + 1500) * (S.look?.dust ?? 1)), P = new Float32Array(N * 3), K = new Float32Array(N);
    for (let i = 0; i < N; i++) { let r = Geo.rnd() * tot, b = 0; while (b < boxes.length - 1 && r > vol[b]) r -= vol[b++]; P.set(boxes[b].min.map((m, a) => rr(m, boxes[b].max[a])), i * 3); K[i] = Geo.rnd(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('k', new THREE.BufferAttribute(K, 1));
    dust = new THREE.Points(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uT: Mats.G.uT, uH: { value: 1080 }, uB: { value: sunK }, ...Pipe.shadowU }, vertexShader: `in float k;uniform float uT,uH;out float vA;${Pipe.SHADOW} void main(){vec3 p=position;float a=k*60.;p+=vec3(.16*sin(uT*.21+a)+.05*sin(uT*.9+a*2.),.13*sin(uT*.17+a*1.7),.16*cos(uT*.19+a*1.3));vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;float s=uH*.0021*(.5+k)/max(-v.z,.2);gl_PointSize=clamp(s,1.3,9.);vA=sunVis(p)*min(1.,s*s/1.7)*(.35+k)*smoothstep(.8,2.2,-v.z);}`, fragmentShader: `precision highp float;in float vA;uniform float uB;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float a=smoothstep(1.,.2,dot(q,q))*vA*uB;o=vec4(vec3(3.4,2.9,2.1)*a,a);}` })); dust.frustumCulled = false; dust.renderOrder = 4; scene.add(dust);
    if (S.rain) { // thin falling streaks inside S.rain = {min,max,amount,color}
      const q = S.rain, n = Math.round(4000 * (q.amount ?? 1)), A = new Float32Array(n * 6), B = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const p = q.min.map((m, a) => rr(m, q.max[a])), k = Geo.rnd(); A.set([...p, ...p], i * 6); B.set([0, k, 1, k], i * 4); }
      const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(A, 3)); h.setAttribute('e', new THREE.BufferAttribute(B, 2));
      rain = new THREE.LineSegments(h, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uT: Mats.G.uT, uK: { value: 1 }, a: { value: v3(q.min) }, b: { value: v3(q.max) }, uC: { value: v3(q.color || [.5, .55, .62]) } }, vertexShader: `in vec2 e;uniform float uT;uniform vec3 a,b;out float v;void main(){vec3 p=position;float H=b.y-a.y;p.y=a.y+mod(p.y-a.y-uT*(6.5+2.5*e.y),H)+e.x*.16;p.x+=e.x*.012;v=(1.-e.x)*(.4+.6*e.y);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, fragmentShader: `precision highp float;in float v;uniform vec3 uC;uniform float uK;out vec4 o;void main(){o=vec4(uC*v*.5*uK,v*.5);}` })); rain.frustumCulled = false; rain.renderOrder = 5; scene.add(rain);
    }
  }

  async function init(r, def, progress) {
    S = def; renderer = r; scene = new THREE.Scene(); const tick = async (n, s) => { progress(n, s); await new Promise(q => setTimeout(q, 16)); }, G = Mats.G;
    for (const k of ['bounds', 'build']) if (!S[k]) throw Error(`scene.js must define ${k}`);
    await tick(.05, 'Making materials'); S.textures?.(Tex); Tex.init(r);
    const s = { ...DAY, ...S.sun }, k = { ...SKY, ...S.sky }, L = S.look || {}, toSun = v3(s.dir).normalize();
    G.uSkyAmb.value = v3(S.ambient || [0, 1, 2].map(i => 1.9 * (k.horizon[i] * .5 + k.zenith[i] * .9))); G.uGround.value = S.groundY ?? 0; G.uLift.value = L.indoorLift ?? 1.4;
    const ind = (S.indoor || []).slice(0, 4); if ((S.indoor || []).length > 4) console.warn('only 4 indoor boxes are used'); G.uBoxN.value = ind.length; G.uBoxA.value = [0, 1, 2, 3].map(i => v3(ind[i]?.min || [0, 0, 0])); G.uBoxB.value = [0, 1, 2, 3].map(i => v3(ind[i]?.max || [0, 0, 0]));
    mats = Mats.init(); if (S.materials) Object.assign(mats, S.materials(Mats.make, mats, Tex));
    scene.add(sky(k, toSun)); const b0 = v3(S.bounds.min), b1 = v3(S.bounds.max), rad = (S.shadowRadius ?? b0.distanceTo(b1) / 2 + .5);
    sun = new THREE.DirectionalLight(new THREE.Color(...s.color), s.intensity); sun.target.position.copy(b0).add(b1).multiplyScalar(.5); sun.position.copy(sun.target.position).addScaledVector(toSun, rad * 2 + 2); sun.castShadow = true;
    const c = sun.shadow.camera; c.left = c.bottom = -rad; c.right = c.top = rad; c.near = .5; c.far = rad * 4 + 4; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.00025; sun.shadow.normalBias = .0011 * rad; scene.add(sun, sun.target);

    await tick(.2, 'Building the scene'); dyn = { flames: [], fires: [], steams: [], groups: [], inst: [], lamps: [] }; Geo.setSeed(S.seed ?? 7); const B = new Geo.Builder(), rr = Geo.rr;
    const fx = { flame: (p, s = .06) => dyn.flames.push({ p, s, k: rr(0, 9) }), fire: (p, s = 1) => dyn.fires.push({ p, s }), steam: (p, s = 1, o = {}) => dyn.steams.push({ p, s, k: o.strength ?? 1 }), light: (p, o = {}) => dyn.lamps.push({ p, ...o }) };
    // moving object: fn(builder) draws it around its own origin; animate() gets the THREE.Group by name
    const group = (name, pos, fn) => { const q = new Geo.Builder(); fn(q); dyn.groups.push({ name, pos, q }); };
    // many copies of one small thing: parts = geometry list, list = [{p,r,s,tint}]
    const scatter = (mat, parts, list) => dyn.inst.push({ mat, parts, list });
    await S.build({ B, Geo, THREE, rr, rnd: Geo.rnd, group, scatter, mats, ...fx });
    await tick(.6, 'Joining the parts'); const meshes = B.build(mats, scene); floors = Object.values(meshes).filter(m => m.material.defines.REFLECT);
    for (const g of dyn.groups) { const o = new THREE.Group(); o.position.set(...g.pos); g.q.build(mats, o); scene.add(o); groups[g.name] = o; }
    for (const { mat, parts, list } of dyn.inst) {
      const q = new Geo.Builder(); parts.forEach(x => q.add('x', x, { raw: 1, vary: 0 })); const g = Geo.toGeometry(q.b.x), im = new THREE.InstancedMesh(g, mats[mat], list.length), at = new Float32Array(list.length * 4), e = new THREE.Euler(), m = new THREE.Matrix4(); if (!mats[mat]) throw Error('no material ' + mat);
      list.forEach((o, i) => { const s = o.s ?? 1; m.compose(v3(o.p), new THREE.Quaternion().setFromEuler(e.set(...(o.r || [0, 0, 0]), 'YXZ')), Array.isArray(s) ? v3(s) : v3([s, s, s])); im.setMatrixAt(i, m); at.set([...(o.tint || [1, 1, 1]), o.edge ?? 0], i * 4); });
      g.setAttribute('aTint', new THREE.InstancedBufferAttribute(at, 4)); im.castShadow = !mats[mat].userData.noCast; im.receiveShadow = true; im.frustumCulled = false; im.customDepthMaterial = Mats.depthFor(mats[mat]); scene.add(im);
    }
    for (const l of dyn.lamps) { const p = new THREE.PointLight(new THREE.Color(...(l.color || [1, .55, .22])), l.intensity ?? 2, l.distance ?? 5, 2); p.position.set(...l.p); p.userData = { i: p.intensity, flicker: l.flicker ?? 0 }; scene.add(p); lights.push(p); }
    const H = Pipe.HAZE, sk = lum(s.color) * s.intensity / 15, hz = { inside: .045, outside: .010, distance: 18, ...L.haze }; H.uHaze.value = new THREE.Vector4(hz.inside, hz.outside, hz.distance, 0);
    H.uHazeIn.value = v3(L.haze?.insideColor || [.045, .039, .033].map(x => x * Math.max(Math.min(1, sk), Math.min(.6, lum(k.horizon) * .35)))); H.uHazeOut.value = v3(L.haze?.outsideColor || k.horizon.map(x => x * .105));
    const wet = (S.wetGlass || []).slice(0, 4); H.uWn.value = wet.length; H.uWa.value = [0, 1, 2, 3].map(i => v3(wet[i]?.min || [0, 0, 0])); H.uWb.value = [0, 1, 2, 3].map(i => v3(wet[i]?.max || [0, 0, 0])); H.uWk.value = [0, 1, 2, 3].map(i => wet[i]?.amount ?? 1);
    const glow = lights.slice().sort((a, b) => b.intensity - a.intensity).slice(0, 4); H.uLn.value = glow.length; H.uLp.value = [0, 1, 2, 3].map(i => glow[i]?.position || v3([0, 0, 0])); H.uLc.value = [0, 1, 2, 3].map(i => glow[i] ? v3(glow[i].color.toArray()).multiplyScalar(glow[i].intensity) : v3([0, 0, 0]));
    Pipe.init(r, scene, sun, floors); air(); V = v3([0, 0, 0]); return scene;
  }
  let hidden = false; // the flicker test hides rain, flames, steam and dust, which really do change every frame
  function setTime(t, FX) {
    Mats.G.uT.value = t; S.animate?.(t, groups, { lights, THREE, FX });
    lights.forEach((l, i) => { const f = l.userData.flicker; l.intensity = l.userData.i * (1 + f * (.6 * Math.sin(t * 2.3 + i) + .4 * Math.sin(t * 3.7 + i * 2))); });
    if (steam) steam.visible = !!FX.vol; dust.visible = !!FX.vol; if (rain) rain.material.uniforms.uK.value = Math.min(1, Math.min(renderer.domElement.height, renderer.domElement.width) / 1080); dust.material.uniforms.uH.value = renderer.domElement.height; if (hidden) quiet(false); scene.updateMatrixWorld();
  }

  // ---- bounced light: a grid of light probes baked once per scene --------
  function gridFor() {
    const pad = [1.5, .35, 1.5], lo = S.bounds.min.map((v, i) => v - pad[i]), hi = S.bounds.max.map((v, i) => v + pad[i]), sz = hi.map((v, i) => v - lo[i]); let d = S.probeSpacing || .5;
    const cnt = d => sz.map(v => Math.max(2, Math.ceil(v / d))); while (cnt(d).reduce((a, b) => a * b) > (slow ? 900 : 7000)) d *= 1.05; const n = cnt(d);
    return { nx: n[0], ny: n[1], nz: n[2], dx: sz[0] / n[0], dy: sz[1] / n[1], dz: sz[2] / n[2], x0: lo[0], y0: lo[1], z0: lo[2] };
  }
  function makeGrid(LPG) { const g = GRID = gridFor(), o = new LPG(g.nx * g.dx, g.ny * g.dy, g.nz * g.dz, g.nx, g.ny, g.nz); o.position.set(g.x0 + g.nx * g.dx / 2, g.y0 + g.ny * g.dy / 2, g.z0 + g.nz * g.dz / 2); o.updateBoundingBox(); return o; }
  const quiet = on => { for (const m of [flames, steam, dust, rain]) if (m) m.visible = on; };
  async function bake(LPG, log) {
    grid = makeGrid(LPG); scene.add(grid); setTime(0, { vol: 0 }); quiet(false); const n = GRID.nx * GRID.ny * GRID.nz, opt = { cubemapSize: 16, near: .03, far: 120 }; log(`baking ${n} light probes`);
    const passes = slow ? 2 : 4; for (let pass = 0; pass < passes; pass++) { for (let s = 0; s < n; s += 176) { grid.bake(renderer, scene, { ...opt, start: s, count: Math.min(176, n - s), pass }); await new Promise(r => setTimeout(r, 0)); } log(`bounce ${pass + 1}/${passes}`); }
    const { nx, ny, nz } = GRID, D = 7 * (nz + 2), rt = new THREE.WebGLRenderTarget(nx, ny, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), all = new Float32Array(nx * ny * D * 4), m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { t: { value: grid._renderTarget.texture }, z: { value: 0 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'precision highp float;precision highp sampler3D;uniform sampler3D t;uniform int z;out vec4 o;void main(){o=texelFetch(t,ivec3(ivec2(gl_FragCoord.xy),z),0);}' }), sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q); const row = new Float32Array(nx * ny * 4);
    for (let z = 0; z < D; z++) { m.uniforms.z.value = z; renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.readRenderTargetPixels(rt, 0, 0, nx, ny, row); all.set(row, z * nx * ny * 4); } renderer.setRenderTarget(null);
    const at = (x, y, z, s) => ((s * (nz + 2) + z + 1) * ny * nx + y * nx + x) * 4, copy = (x, y, z, X, Y, Z) => { for (let s = 0; s < 7; s++) for (let c = 0; c < 4; c++) all[at(x, y, z, s) + c] = all[at(X, Y, Z, s) + c]; };
    // Probes outside an indoor room would leak daylight through thin walls and roofs: give those next to a room the value of the nearest probe inside it.
    const P = (x, y, z) => [GRID.x0 + (x + .5) * GRID.dx, GRID.y0 + (y + .5) * GRID.dy, GRID.z0 + (z + .5) * GRID.dz], m0 = .12, leak = S.sealRooms === false ? [] : (S.indoor || []); let fixed = 0;
    const inside = (p, b, e) => p.every((v, i) => v > b.min[i] + e && v < b.max[i] - e);
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const p = P(x, y, z); if (leak.some(b => inside(p, b, m0))) continue; const b = leak.find(b => p.every((v, i) => v > b.min[i] - [GRID.dx, GRID.dy, GRID.dz][i] && v < b.max[i] + [GRID.dx, GRID.dy, GRID.dz][i])); if (!b) continue;
      const near = (v, i, o, d, n) => { let k = Math.round((Math.max(b.min[i] + m0 + d * .5, Math.min(b.max[i] - m0 - d * .5, v)) - o) / d - .5); return Math.max(0, Math.min(n - 1, k)); }, X = near(p[0], 0, GRID.x0, GRID.dx, nx), Y = near(p[1], 1, GRID.y0, GRID.dy, ny), Z = near(p[2], 2, GRID.z0, GRID.dz, nz); if (X !== x || Y !== y || Z !== z) { copy(x, y, z, X, Y, Z); fixed++; } }
    for (let s = 0; s < 7; s++) { const L = nx * ny * 4, b = s * (nz + 2); all.copyWithin(b * L, (b + 1) * L, (b + 2) * L); all.copyWithin((b + nz + 1) * L, (b + nz) * L, (b + nz + 1) * L); }
    log('sealed ' + fixed + ' probes'); scene.remove(grid); quiet(true); const u = new Uint16Array(all.length); for (let i = 0; i < u.length; i++) u[i] = THREE.DataUtils.toHalfFloat(Math.max(-6e4, Math.min(6e4, all[i] || 0))); return u;
  }
  function useGI(LPG, u16) {
    grid = makeGrid(LPG); const { nx, ny, nz } = GRID; if (u16.length !== nx * ny * 7 * (nz + 2) * 4) throw Error('baked light does not match the scene: run bake again'); const t = new THREE.Data3DTexture(u16, nx, ny, 7 * (nz + 2)); t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; grid.texture = t; scene.add(grid);
    // mirror-like reflections: one capture, rescaled by the local bounce light in the shader
    const b = S.indoor?.[0] || S.bounds, P = S.reflectAt || [(b.min[0] + b.max[0]) / 2, Math.min(b.max[1] - .2, Math.max(0, b.min[1]) + 1.4), (b.min[2] + b.max[2]) / 2], cl = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v))), ix = cl((P[0] - GRID.x0) / GRID.dx, nx), iy = cl((P[1] - GRID.y0) / GRID.dy, ny), iz = cl((P[2] - GRID.z0) / GRID.dz, nz), o = ((iz + 1) * ny * nx + iy * nx + ix) * 4, h = THREE.DataUtils.fromHalfFloat;
    Mats.G.uEnvRef.value = Math.max(.01, (h(u16[o]) * .3 + h(u16[o + 1]) * .6 + h(u16[o + 2]) * .1) * .886); setTime(0, { vol: 0 }); quiet(false); renderer.shadowMap.needsUpdate = true;
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(scene, 0, .05, 120, { position: v3(P) }).texture; quiet(true);
  }
  return { set slow(v) { slow = v; }, init, setTime, bake, useGI, particles: on => { hidden = !on; }, get scene() { return scene; }, get sun() { return sun; } };
})();
