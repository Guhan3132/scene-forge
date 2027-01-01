// One physically based shader for everything, extended with the comparison switches.
// G holds uniforms shared by every material, so flipping a switch never recompiles or re-bakes.
window.Mats = (() => {
  const G = { uFar: { value: 1 }, uBevel: { value: 1 }, uPBR: { value: 1 }, uGI: { value: 1 }, uImp: { value: 1 }, uT: { value: 0 }, uSun: { value: null }, uRefl: { value: null }, uReflM: { value: null }, uJit: { value: null }, uEnvRef: { value: 1 }, uScratch: { value: null }, uReflOn: { value: 0 }, uSkyAmb: { value: null }, uFlat: { value: 1.15 }, uGround: { value: 0 }, uLift: { value: 1.4 }, uBoxA: { value: [] }, uBoxB: { value: [] }, uBoxN: { value: 0 } };
  const VP = `
    attribute vec3 aP; attribute vec3 aN; attribute vec3 aM; attribute vec4 aTint;
    uniform float uBevel,uImp,uT; varying vec3 vW; varying vec3 vWN; varying vec2 vU; varying vec4 vT;
    #ifdef FURL
      varying float vH; varying vec3 vF;
    #endif`;
  const SWAY = `#ifdef SWAY
      { vec3 q=(modelMatrix*vec4(transformed,1.)).xyz; float am=SWAY*aTint.a; transformed+=am*vec3(sin(uT*1.3+q.x*1.7+q.z*2.1)+.5*sin(uT*2.9+q.y*3.),.25*sin(uT*1.9+q.x*4.),sin(uT*1.1+q.z*1.9+q.y)+.4*sin(uT*3.3+q.x*5.)); }
    #endif`;
  const POS = `vec3 transformed = mix(aP, position, uBevel) - (1.-uImp)*aM;\n${SWAY}`;
  const depthCache = new Map();
  function depthFor(mat) {
    const key = mat.userData.sway || 0; if (depthCache.has(key)) return depthCache.get(key);
    const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); if (key) d.defines = { SWAY: key.toFixed(4) };
    d.onBeforeCompile = s => { Object.assign(s.uniforms, { uBevel: G.uBevel, uImp: G.uImp, uT: G.uT }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aP; attribute vec3 aM; attribute vec4 aTint; uniform float uBevel,uImp,uT;').replace('#include <begin_vertex>', POS); };
    d.customProgramCacheKey = () => 'depth' + key; depthCache.set(key, d); return d;
  }

  // o: tex, flat colour, tint, metal, normal strength, rough offset, grime/stain/wear/scratch amounts, floor reflection...
  function make(tex, o = {}) {
    const m = new THREE.MeshPhysicalMaterial({ roughness: 1, metalness: o.metal || 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.DoubleSide });
    const tx = Tex.out[tex]; if (!tx) throw Error(`no texture "${tex}" (make() takes a texture, not a material). Use one of: ${Object.keys(Tex.out).filter(k => k !== 'scratch').join(', ')}`); const f = (o.flat || [.5, .5, .5]), v3 = a => `vec3(${a.map(n => n.toFixed(4)).join(',')})`, n = x => (+x).toFixed(4);
    if (o.glass) { m.transparent = true; m.depthWrite = false; o.noCast = 1; }
    if (o.sheen) { m.sheen = o.sheen; m.sheenRoughness = .8; m.sheenColor = new THREE.Color(.5, .45, .4); }
    if (o.alpha) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    m.userData = { sway: o.sway || 0, noCast: o.noCast };
    m.defines = { ...m.defines }; if (o.sway) m.defines.SWAY = n(o.sway); if (o.reflect) m.defines.REFLECT = n(o.reflect); if (o.skyTop) m.defines.SKYTOP = 1; if (o.ripple) m.defines.RIPPLE = n(o.ripple);
    if (o.sss) m.defines.SSS = n(o.sss); if (o.skin) m.defines.SKIN = n(o.skin);
    if (o.fur) { m.defines.FURL = n(o.fur.len); m.defines.FURD = n(o.fur.density); m.defines.FURN = n(o.fur.shells); m.defines.FURC = n(o.fur.comb ?? .55); }
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, G, { uA: { value: o.map || tx.a }, uN: { value: tx.n } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VP)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(aN, normal, uBevel));')
        
        .replace('#include <begin_vertex>', POS + `
          #ifdef FURL
            { float fh=(float(gl_InstanceID)+1.)/FURN; vH=fh; vF=aP; float L=FURL*aTint.a; vec3 dn=vec3(0.,-1.,0.); dn-=objectNormal*dot(dn,objectNormal); transformed+=objectNormal*L*fh*(1.-.25*fh)+(dn*FURC+sin(position.yzx*31.)*.22)*L*fh*fh; }
          #endif`)
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vec4 wq=vec4(transformed,1.); vec3 wn=objectNormal;
          #ifdef USE_INSTANCING
            wq=instanceMatrix*wq; wn=mat3(instanceMatrix)*wn;
          #endif
          vW=(modelMatrix*wq).xyz; vWN=normalize(mat3(modelMatrix)*wn); vU=uv; vT=aTint;`);
      let F = s.fragmentShader;
      F = F.replace('#include <common>', `#include <common>
        uniform float uFar,uFlat,uGround,uLift,uT; float gFar; uniform vec3 uBoxA[4],uBoxB[4]; uniform int uBoxN;
        float inBox(vec3 p){float m=0.;for(int i=0;i<4;i++){if(i>=uBoxN)break;vec3 a=p-uBoxA[i],b=uBoxB[i]-p;m=max(m,smoothstep(-.05,.25,min(min(min(a.x,a.y),a.z),min(min(b.x,b.y),b.z))));}return m;} uniform float uPBR,uGI,uImp,uEnvRef,uReflOn; uniform sampler2D uA,uN,uScratch,uRefl; uniform mat4 uReflM; uniform vec4 uJit; uniform vec3 uSun,uSkyAmb;
        varying vec3 vW; varying vec3 vWN; varying vec2 vU; varying vec4 vT; float gRough; float gGrime;
        #ifdef FURL
          varying float vH; varying vec3 vF;
        #endif
        float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
        float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
        float f3(vec3 p){return n3(p)*.5+n3(p*2.1+3.)*.3+n3(p*4.3+7.)*.2;}`);
      const scale = o.raw ? '' : `*vec2(${n(1 / tx.size[0])},${n(1 / tx.size[1])})`;
      F = F.replace('#include <map_fragment>', `
        vec3 fw=fwidth(vW); gFar=uFar*smoothstep(.004,.022,max(fw.x,max(fw.y,fw.z))); // detail smaller than a pixel would sparkle when the camera moves
        vec2 tuv=vU*vec2(${n(1 / tx.size[0])},${n(1 / tx.size[1])}); vec4 tN=texture2D(uN,tuv);
        vec3 alb=${o.map ? 'texture2D(uA,vU' + (o.mapScale ? `*vec2(${o.mapScale.map(n).join(',')})` : '') + ').rgb*' + v3([1, 1, 1]) : 'pow(texture2D(uA,tuv).rgb,vec3(2.))'}; alb*=vT.rgb*${v3(o.tint || [1, 1, 1])};
        vec2 scr=texture2D(uScratch,vU*${n(o.scrScale || .9)}).rg; gRough=tN.a+${n(o.rough || 0)}; gGrime=0.;
        #ifdef FURL
          { if(vT.a<.06)discard; float bd=9.,sh=1.; for(int k=0;k<2;k++){ vec3 q=vF*FURD+float(k)*vec3(.5,.37,.61),c=floor(q); vec3 j=(vec3(h31(c+.5),h31(c+17.3),h31(c+31.7))-.5)*.45; float d=length(fract(q)-.5-j); if(d<bd){bd=d;sh=h31(c+5.1);} } if(bd>.62*pow(1.-vH,.65)+.03)discard; alb*=mix(.38,1.22,vH)*(.72+.56*sh); }
        #endif
        if(uImp>.001){
          alb*=mix(1.,.80+.40*f3(vW*.9+vT.rgb*9.),uImp*${n(o.macro ?? .8)});
          float fl=vW.y<-.05?uGround:0.; float hh=vW.y-fl;
          float g1=(1.-smoothstep(.0,.55,hh+(f3(vW*vec3(3.1,1.2,3.1))-.5)*.9))*${n(o.grime ?? .6)}; 
          float st=smoothstep(.50,.78,n3(vec3(vW.x*5.3,vW.y*.55,vW.z*5.3))*.65+f3(vW*1.3)*.42)*${n(o.stain || 0)};
          float patchy=smoothstep(.56,.72,f3(vW*1.7+11.))*${n(o.patch || 0)};
          gGrime=clamp(g1+st*.7,0.,1.)*uImp;
          alb=mix(alb,alb*vec3(.50,.39,.28),clamp(g1,0.,1.)*uImp); alb=mix(alb,alb*vec3(.60,.52,.42),clamp(st,0.,1.)*uImp);
          alb=mix(alb,alb*vec3(.70,.62,.56)+vec3(.03,.018,.01),patchy*uImp);
          #ifdef SOOTZ
          #endif
          float wr=smoothstep(.50,.78,vT.a*.62+(mix(f3(vW*13.),.5,gFar)-.5)*1.0)*${n(o.wear || 0)}*uImp;
          alb=mix(alb,${v3(o.wearCol || [.34, .22, .13])},wr); gRough=mix(gRough,.78,wr);
          alb=mix(alb,alb*${n(o.scrCol || 1.6)}+.012,scr.r*${n(o.scratch || 0)}*uImp); gRough+=(scr.r*.3+scr.g*.55)*${n(o.smudge || .25)}*uImp+gGrime*.18;
        }
        alb=mix(${v3(f)}*vT.rgb,alb,uPBR); gRough=clamp(gRough,.07,1.);
        #ifdef REFLECT
          gRough=mix(gRough,.34,gFar);
        #endif
        gRough=mix(.62,gRough,uPBR);
        diffuseColor.rgb=alb; ${o.alpha ? 'diffuseColor.a=texture2D(uA,vU).a*mix(1.,smoothstep(.18,.5,f3(vW*9.)+.12),uImp*'+n(o.alpha)+');' : ''}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*uPBR;')
        .replace('#include <normal_fragment_maps>', `
          { vec3 mN=tN.xyz*2.-1.; mN.xy*=${n(o.bump ?? 1)}*uPBR; mN.x+=scr.r*.10*${n(o.scratch || 0)}*uPBR*uImp; mN.xy*=1.-gFar;
            #ifdef RIPPLE
              { vec3 rq=vec3(vW.xz*3.1,uT*.55); float r0=n3(rq)+.5*n3(rq*2.3+5.),e=.06; mN.xy+=RIPPLE*uPBR*vec2(r0-n3(rq+vec3(e,0,0))-.5*n3((rq+vec3(e,0,0))*2.3+5.),r0-n3(rq+vec3(0,e,0))-.5*n3((rq+vec3(0,e,0))*2.3+5.))/e; }
            #endif
            vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(vU),s1=dFdy(vU); vec3 Nn=normal;
            vec3 q1p=cross(q1,Nn),q0p=cross(Nn,q0); vec3 Tt=q1p*s0.x+q0p*s1.x,Bb=q1p*s0.y+q0p*s1.y; float det=max(dot(Tt,Tt),dot(Bb,Bb)); float sc=det==0.?0.:inversesqrt(det);
            normal=normalize(Tt*(mN.x*sc)+Bb*(mN.y*sc)+Nn*mN.z); }`)
        // geometric specular anti-aliasing is kept by three; probes give diffuse GI, env map only gives reflections
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('irradiance += getLightProbeGridIrradiance', 'probeIrr += getLightProbeGridIrradiance')
          .replace('vec3 iblIrradiance = vec3( 0.0 );', 'vec3 iblIrradiance = vec3( 0.0 ); vec3 probeIrr=vec3(0.);') + `
          vec3 fall=uSkyAmb*mix(.42,1.,vWN.y*.5+.5);
          #if NUM_LIGHT_PROBE_GRIDS > 0
            { vec3 a0=(vW-probesMin[0])/.9,a1=(probesMax[0]-vW)/.9; float e0=clamp(min(min(a0.x,a1.x),min(a0.z,a1.z))-.35,0.,1.); if(probeGrid<0)e0=0.; probeIrr=mix(fall,probeIrr,e0); }
          #else
            probeIrr=fall;
          #endif
          #ifdef SKYTOP
            probeIrr=mix(probeIrr,uSkyAmb,smoothstep(.0,.35,vWN.y));
          #endif
          float pl=dot(probeIrr,vec3(.3,.6,.1));
          probeIrr*=mix(1.,uLift,inBox(vW)); // eyes adapt indoors
          irradiance+=mix(vec3(1.05,1.02,1.)*uFlat,probeIrr,uGI);
          #ifdef SKIN
            { float nl=dot(geometryNormal,directionalLights[0].direction); vec3 w=max(vec3(0.),(vec3(nl)+vec3(.42,.16,.09))/vec3(1.42,1.16,1.09))-max(nl,0.); reflectedLight.directDiffuse+=max(w,vec3(0.))*directLight.color*diffuseColor.rgb*SKIN*RECIPROCAL_PI; irradiance*=vec3(1.07,1.,.95); }
          #endif
          #ifdef SSS
            { float back=max(0.,dot(-geometryNormal,directionalLights[0].direction)); reflectedLight.directDiffuse+=back*directLight.color*diffuseColor.rgb*SSS*RECIPROCAL_PI; }
          #endif`)
        .replace('#include <lights_fragment_maps>', `
          #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
            { vec3 er=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness); float k=mix(1.,clamp(pl/uEnvRef,.0,3.),uGI);
              #ifdef REFLECT
                k*=1.-uReflOn*step(abs(vW.y),.03)*uPBR;
              #endif
              radiance+=er*k*mix(.25,1.,uPBR); }
          #endif`)
        .replace('#include <opaque_fragment>', `
          #ifdef REFLECT
            if(uReflOn>.5&&abs(vW.y)<.03){ vec4 rp=uReflM*vec4(vW,1.); vec2 ru=rp.xy/rp.w; vec3 nW=(vec4(normal,0.)*viewMatrix).xyz;
              float gl=max(.02,gRough*gRough); ru+=nW.xz*vec2(.16,.22)+uJit.xy*gl*.9*vec2(.35,1.);
              float fr=.045+.42*pow(1.-max(0.,dot(normal,normalize(vViewPosition))),5.); 
              float lod=uJit.z>0.?clamp(log2(max(1.,gl*.9*uJit.z*.8)),0.,5.):0.; vec2 rt=exp2(lod)*.5/vec2(textureSize(uRefl,0)); vec3 rc=lod>0.?(min(textureLod(uRefl,ru+rt,lod).rgb,vec3(5.))+min(textureLod(uRefl,ru-rt,lod).rgb,vec3(5.))+min(textureLod(uRefl,ru+rt*vec2(1,-1),lod).rgb,vec3(5.))+min(textureLod(uRefl,ru-rt*vec2(1,-1),lod).rgb,vec3(5.)))*.25:min(textureLod(uRefl,ru,0.).rgb,vec3(5.));
              outgoingLight+=rc*fr*REFLECT*uPBR*mix(1.,.45,smoothstep(.15,.8,gRough)); }
          #endif
          ${o.emit ? `outgoingLight+=${v3(o.emit)}*${o.map ? 'diffuseColor.rgb' : '1.'};` : ''}
          ${o.glass ? `diffuseColor.a=mix(.07,.75,pow(1.-abs(dot(normal,normalize(vViewPosition))),3.));` : ''}
          #include <opaque_fragment>`);
      s.fragmentShader = F;
    };
    m.customProgramCacheKey = () => JSON.stringify([tex, { ...o, map: !!o.map }]);
    return m;
  }

  function init() {
    G.uSun.value = new THREE.Vector3(); G.uReflM.value = new THREE.Matrix4(); G.uJit.value = new THREE.Vector4(); G.uScratch.value = Tex.out.scratch; G.uSkyAmb.value ||= new THREE.Vector3(3.2, 3.8, 4.6);
    const worn = [.36, .235, .145], M = {};
    M.wood = make('wood', { flat: [.17, .08, .04], wear: .75, wearCol: worn, scratch: .55, smudge: .5, grime: .55, rough: -.10, bump: 1.1 });
    M.woodDry = make('wood', { flat: [.25, .15, .09], tint: [1.35, 1.5, 1.7], wear: .5, wearCol: [.42, .32, .23], scratch: .3, grime: .4, rough: .18, bump: 1.5 });
    M.woodRoof = make('wood', { flat: [.13, .07, .04], tint: [.95, 1., 1.05], rough: .15, grime: 0, bump: 1.4, macro: 1 });
    M.woodPaint = make('wood', { flat: [.05, .15, .13], tint: [.42, 1.9, 2.7], wear: 1, wearCol: [.30, .18, .10], scratch: .7, scrCol: 2.2, rough: -.02 });
    M.plaster = make('plaster', { flat: [.78, .73, .64], stain: .75, grime: .95, patch: .35, wear: .6, wearCol: [.42, .27, .18], scratch: .12, scrCol: .8, bump: 1.2 });
    M.plasterBlue = make('plaster', { flat: [.45, .62, .66], tint: [.60, .86, .96], stain: .7, grime: .9, patch: .5, wear: .6, wearCol: [.62, .58, .5], bump: 1.2 });
    M.plasterSoot = make('plaster', { flat: [.55, .46, .36], tint: [.80, .66, .50], stain: 1, grime: 1, patch: 1, bump: 1.4 });
    M.redoxide = make('redoxide', { flat: [.34, .085, .05], wear: .7, wearCol: [.42, .22, .15], scratch: .35, smudge: .3, grime: .25, patch: .25, reflect: 1.25 });
    M.athangudi = make('athangudi', { flat: [.45, .30, .18], scratch: .35, smudge: .3, grime: .25, patch: .25, scrScale: .55, reflect: 1.3, bump: .9 });
    M.granite = make('granite', { flat: [.27, .26, .24], wear: .4, wearCol: [.42, .40, .37], stain: .5, grime: .6, patch: .6, bump: 1.3 });
    M.clay = make('clay', { flat: [.42, .17, .085], wear: .45, wearCol: [.55, .33, .22], stain: .4, grime: .45, patch: .5, scratch: .2 });
    M.rooftile = make('rooftile', { flat: [.36, .14, .07], stain: .5, grime: 0, patch: .8, macro: 1, double: true, skyTop: true, bump: 1.2 });
    M.tileUnder = make('rooftile', { flat: [.36, .14, .07], tint: [1.15, 1.1, 1.05], grime: 0, patch: .6, double: true });
    M.earth = make('earth', { flat: [.42, .24, .15], grime: 0, patch: .6, macro: 1, bump: 1.1, skyTop: true });
    M.brass = make('brass', { flat: [.62, .40, .14], metal: 1, scratch: .5, smudge: .6, grime: .2, patch: .3, wear: .3, wearCol: [.85, .58, .24], scrScale: 2.2, scrCol: 1.25 });
    M.iron = make('iron', { flat: [.14, .12, .11], metal: .7, scratch: .3 });
    M.cloth = make('cloth', { flat: [.62, .62, .62], grime: .25, patch: .3, double: true, sheen: .3, sway: 0 });
    M.clothSway = make('cloth', { flat: [.62, .62, .62], grime: .2, patch: .3, double: true, sheen: .3, sway: .012, sss: .35 });
    M.reed = make('reed', { flat: [.48, .34, .17], grime: .2, patch: .5, wear: .2, double: true });
    M.leaf = make('leaf', { flat: [.10, .19, .04], grime: 0, patch: .2, double: true, sway: .02, sss: .8, skyTop: true });
    M.leafIn = make('leaf', { flat: [.10, .19, .04], grime: 0, patch: .2, double: true, sway: .006, sss: .7 });
    M.bark = make('bark', { flat: [.25, .21, .17], grime: .3, skyTop: true });
    M.soot = make('soot', { flat: [.10, .07, .05], grime: .3 });
    M.petal = make('cloth', { flat: [.8, .8, .8], grime: 0, double: true, sss: .4, macro: .3 });
    // general-purpose set, so a scene rarely needs a custom material
    const F = Object.assign;
    M.oak = make('wood', { flat: [.42, .25, .12], tint: [1.9, 2.25, 2.5], wear: .5, wearCol: [.55, .38, .22], scratch: .4, smudge: .4, grime: .35, bump: 1 });
    M.floorboard = make('wood', { flat: [.24, .13, .07], tint: [1.25, 1.4, 1.5], wear: .7, wearCol: [.42, .28, .17], scratch: .6, smudge: .5, grime: .15, rough: -.08, reflect: .8 });
    M.paint = make('plaster', { flat: [.8, .8, .8], stain: .15, grime: .35, patch: .1, wear: .5, wearCol: [.5, .42, .34], bump: .45, rough: -.25 });
    M.concrete = make('concrete', { flat: [.42, .41, .39], stain: .6, grime: .6, patch: .5, wear: .4, wearCol: [.55, .53, .5] });
    M.concreteFloor = make('concrete', { flat: [.36, .35, .34], stain: .3, grime: .2, patch: .5, scratch: .3, smudge: .6, rough: -.34, reflect: 1.1 });
    M.brick = make('brick', { flat: [.42, .16, .10], stain: .5, grime: .6, patch: .5, bump: 1.2 });
    M.marble = make('marble', { flat: [.8, .79, .76], scratch: .25, smudge: .35, grime: .15, reflect: 1.2, bump: .4 });
    M.steel = make('plain', { flat: [.55, .55, .57], tint: [.58, .59, .61], metal: 1, scratch: .6, smudge: .7, grime: .1, scrScale: 1.6, scrCol: 1.3 });
    M.lacquer = make('plain', { flat: [.5, .5, .5], tint: [.62, .62, .62], scratch: .3, smudge: .4, grime: .1, wear: .3, wearCol: [.35, .3, .26] });
    M.ceramic = make('plain', { flat: [.8, .79, .76], tint: [.84, .83, .8], scratch: .1, smudge: .25, grime: .1 });
    M.leather = make('skin', { flat: [.22, .1, .05], tint: [.24, .11, .055], wear: .6, wearCol: [.42, .25, .14], scratch: .3, smudge: .4, bump: 2.4 });
    M.paper = make('plain', { flat: [.8, .75, .62], tint: [.84, .78, .64], rough: .6, patch: .5, macro: .6 });
    M.glass = make('plain', { flat: [.7, .78, .8], tint: [.5, .6, .62], rough: -.25, smudge: .8, glass: 1, macro: 0 });
    M.water = make('plain', { flat: [.10, .22, .26], tint: [.035, .07, .075], rough: -.22, macro: .3, grime: 0, reflect: 2.1, ripple: .16, smudge: 0 });
    M.wet = make('concrete', { flat: [.07, .07, .075], tint: [.17, .17, .185], rough: -.5, stain: .2, grime: 0, patch: .6, smudge: .5, reflect: 1.9, ripple: .035, bump: .5 }); // rain-soaked road
    M.grass = make('leaf', { flat: [.14, .26, .05], tint: [1.3, 1.3, 1.1], grime: 0, patch: .4, double: true, sway: .03, sss: .8, skyTop: true });
    M.bulb = make('plain', { flat: [1, .8, .5], emit: [14, 8.5, 3.6], noCast: 1, grime: 0 });
    return M;
  }
  return { G, make, init, depthFor };
})();
