// Rendering: shadow map -> mirrored pass for polished floors -> main pass -> AO + sun shafts -> lens -> accumulate -> tone map
window.Pipe = (() => {
  const FX = { bevel: 1, pbr: 1, gi: 1, imp: 1, vol: 1, dof: 1 };
  const HAZE = { uHaze: { value: null }, uHazeIn: { value: null }, uHazeOut: { value: null }, uLp: { value: [] }, uLc: { value: [] }, uLn: { value: 0 }, uWa: { value: [] }, uWb: { value: [] }, uWk: { value: [0, 0, 0, 0] }, uWn: { value: 0 } };
  const LENS = .019; // lens radius in metres
  const VS = 'out vec2 vu;void main(){vu=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const SHADOW = `precision highp sampler2DShadow; uniform sampler2DShadow tShadow; uniform mat4 uSM;
    float sunVis(vec3 w){vec4 p=uSM*vec4(w,1.);p.xyz/=p.w;if(any(lessThan(p.xy,vec2(0)))||any(greaterThan(p.xy,vec2(1))))return 1.;return texture(tShadow,vec3(p.xy,p.z-.0006));}`;
  const NOISE = `float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
  let R, scene, W, H, rtMain, rtPost, rtDof, rtAcc, rtRefl, qs, qc, qm, mPost, mDof, mAcc, mFinal, count = 0, baseSun, lensCam, reflCam, floors = [], sun;
  const shadowU = { tShadow: { value: null }, uSM: { value: null } };

  const sm = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: 'precision highp float;in vec2 vu;out vec4 o;' + frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  function init(r, sc, s, fl) {
    R = r; scene = sc; sun = s; shadowU.uSM.value = new THREE.Matrix4(); floors = fl; baseSun = s.position.clone().sub(s.target.position); lensCam = new THREE.PerspectiveCamera(50, 1, .06, 160); lensCam.rotation.order = 'YXZ'; reflCam = new THREE.PerspectiveCamera();
    qs = new THREE.Scene(); qc = new THREE.Camera(); qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); qm.frustumCulled = false; qs.add(qm);
    mPost = sm(`${SHADOW}${NOISE}
      uniform sampler2D tC,tD; uniform mat4 uPI,uVW,uP; uniform vec2 uPx; uniform vec3 uToSun,uSunC; uniform float uSeed,uVol,uAO,uT; uniform int uSteps,uAOn; uniform vec3 uBoxA[4],uBoxB[4]; uniform int uBoxN;
        float inBox(vec3 p){float m=0.;for(int i=0;i<4;i++){if(i>=uBoxN)break;vec3 a=p-uBoxA[i],b=uBoxB[i]-p;m=max(m,smoothstep(-.05,.25,min(min(min(a.x,a.y),a.z),min(min(b.x,b.y),b.z))));}return m;} uniform vec4 uHaze; uniform vec3 uHazeIn,uHazeOut,uLp[4],uLc[4]; uniform int uLn; uniform vec3 uWa[4],uWb[4]; uniform float uWk[4]; uniform int uWn;
      vec2 h2(vec2 p){return vec2(h3(vec3(p,1.7)),h3(vec3(p,9.2)));}
      // Water on a window: returns the lens tilt of the drop at p (metres on the glass) and how solid it is. px = size of one pixel on the glass.
      vec3 drop(vec2 d,float r,float px){float q=length(d)/r;return vec3(d/r*(.35+.65*q*q),(1.-smoothstep(1.-clamp(px/r,.12,1.),1.,q))*clamp(r/px*.8,0.,1.));}
      vec3 wet(vec2 p,float k,float px){vec3 a=vec3(0.);
        for(int s=0;s<3;s++){float c=s==0?.030:s==1?.016:.008;vec2 g=p/c+float(s)*7.3,i=floor(g),h=h2(i+float(s)*31.);float life=fract(h.x*7.+uT*.035*(.5+h.y));if(fract(h.y*13.)>.52*k+.1)continue;float r=c*(.16+.20*fract(h.x*19.))*smoothstep(0.,.12,life)*(1.-smoothstep(.86,1.,life));if(r<1e-5)continue;vec3 o=drop((fract(g)-.5-(h-.5)*.42)*c,r,px);if(o.z>a.z)a=o;}
        {float cw=.052,ch=.42;float ci=floor(p.x/cw),sh=h3(vec3(ci,3.,5.));vec2 g=vec2(p.x/cw,p.y/ch+sh*5.+uT*(.05+.08*sh)),i=floor(g),f=fract(g),h=h2(i+71.);if(h.y<.62*k){float tt=fract(uT*.16+h.x*5.),y=.86-.72*(tt-.055*sin(tt*25.)),x=.5+(h.x-.5)*.5+.05*sin(p.y*38.+h.x*9.);float r=.0042+.0022*h.y;vec2 d=vec2((f.x-x)*cw,(f.y-y)*ch);vec3 o=drop(d*vec2(1.,.8),r,px);if(o.z>a.z)a=o;
          float up=smoothstep(0.,.03,f.y-y)*smoothstep(.95,.55,f.y)*(1.-smoothstep(.5,1.,abs(d.x)/(r*.62)));if(up>.01&&a.z<.5){vec2 bg=vec2(0.,(p.y*95.));float bh=h3(vec3(i,floor(bg.y)));vec3 b=drop(vec2(d.x,(fract(bg.y)-.5)/95.),r*(.25+.35*bh),px);b.z*=step(.35,bh);if(b.z>a.z)a=b;a.z=max(a.z,0.);}}}
        return a;}
      vec3 vp(vec2 u){float d=texture(tD,u).r;vec4 p=uPI*vec4(vec3(u,d)*2.-1.,1.);return p.xyz/p.w;}
      float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      bool bad(vec3 c){uvec3 b=floatBitsToUint(c)&0x7f800000u;return b.x==0x7f800000u||b.y==0x7f800000u||b.z==0x7f800000u;}
      void main(){
        vec3 c=texture(tC,vu).rgb; if(bad(c))c=vec3(0.); c=clamp(c,0.,60.);
        { // a lone pixel far brighter than everything around it is noise, and lens blur would turn it into a dotted ring
          float m=.15; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ if(x==0&&y==0)continue; vec3 q=texture(tC,vu+vec2(x,y)*uPx).rgb; if(!bad(q))m=max(m,dot(q,vec3(.25,.65,.1))); } float l=dot(c,vec3(.25,.65,.1)); c*=min(1.,m*1.15/max(l,1e-4)); }
        float d=texture(tD,vu).r; vec3 P=vp(vu);
        if(uWn>0){ vec3 o1=(uVW*vec4(0,0,0,1)).xyz,w1=(uVW*vec4(P,1.)).xyz-o1; float far=length(w1); vec3 r1=w1/far;
          for(int i=0;i<4;i++){ if(i>=uWn)break; vec3 m=(uWa[i]+uWb[i])*.5,e=abs(uWb[i]-uWa[i])*.5; bool sx=e.x<e.z; float n=sx?r1.x:r1.z,t=(sx?m.x-o1.x:m.z-o1.z)/n; if(t<=0.||t>=far-.01)continue; vec3 h=o1+r1*t; vec3 q=abs(h-m); if(q.y>e.y||(sx?q.z>e.z:q.x>e.x))continue;
            float px=t*2.*uPx.y/uP[1][1]/max(.25,abs(n)); vec3 w=wet(vec2(sx?h.z:h.x,h.y),uWk[i],px); if(w.z<.004)continue; float sg=sx?-sign(n):sign(-n); vec2 u=vu-vec2((sx?sg:sg)*w.x,w.y)*vec2(uPx.x/uPx.y,1.)*.085; 
            vec3 b=c; if(all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))){ float z=-vp(u).z,zp=-(-t*dot(r1,-vec3(uVW[2].xyz))); if(z>abs(zp)){ vec3 s=texture(tC,u).rgb; if(!bad(s))b=min(s,vec3(20.)); } }
            float rim=dot(w.xy,w.xy); b*=mix(1.12,.5,smoothstep(.45,1.,rim)); b+=c*.5*smoothstep(.35,.0,length(w.xy-vec2(-.35,.45))); c=mix(c,b,w.z); } } float rnd=fract(ign(gl_FragCoord.xy)+uSeed*.61803399);
        vec3 keep=c;
        if(uAO>.5&&d<1.){
          vec3 a=vp(vu+vec2(uPx.x,0))-P,b=P-vp(vu-vec2(uPx.x,0)),e=vp(vu+vec2(0,uPx.y))-P,f=P-vp(vu-vec2(0,uPx.y));
          vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(e.z)<abs(f.z)?e:f)); float occ=0.,ra=fract(rnd+uSeed*.37)*6.2832;
          for(int i=0;i<uAOn;i++){ float k=(float(i)+rnd)/float(uAOn),an=ra+float(i)*2.39996,cz=sqrt(1.-k*.96),rr=mix(.03,.55,fract(float(i)*.754877+rnd)); 
            vec3 t=abs(N.y)<.9?vec3(0,1,0):vec3(1,0,0),bx=normalize(cross(t,N)),by=cross(N,bx); vec3 S=P+N*.012+(bx*cos(an)*sqrt(1.-cz*cz)+by*sin(an)*sqrt(1.-cz*cz)+N*cz)*rr;
            vec4 q=uP*vec4(S,1.); vec2 u=q.xy/q.w*.5+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)continue; float z=vp(u).z; float dz=z-S.z; occ+=step(.008,dz)*smoothstep(1.1,.25,dz); }
          float ao=1.-occ/float(uAOn); ao=pow(ao,1.35); float l=dot(c,vec3(.3,.6,.1)); c*=mix(ao,1.,clamp(l*.35,0.,.75));
        }
        if(bad(c))c=keep; else keep=c; // flat or edge-on surfaces can give an undefined normal
        if(uVol>.5){
          vec3 o0=(uVW*vec4(0,0,0,1)).xyz; vec3 wp=(uVW*vec4(P,1.)).xyz; vec3 rd=wp-o0; float L=min(length(rd),uHaze.z); rd=normalize(rd); float ds=L/float(uSteps); vec3 acc=vec3(0.); float tr=1.;
          float mu=dot(rd,uToSun),g=.62; float ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.0796*.75+.035;
          for(int i=0;i<uSteps;i++){ vec3 w=o0+rd*(float(i)+rnd)*ds; float in_=inBox(w); float den=mix(uHaze.y,uHaze.x,in_);
            den*=.45+1.1*n3(w*vec3(1.6,1.1,1.6)+vec3(uT*.05,-uT*.07,uT*.03));
            float s=sunVis(w); acc+=tr*den*ds*(uSunC*ph*s+mix(uHazeOut,uHazeIn,in_)); tr*=exp(-den*ds*.55); }
          for(int i=0;i<4;i++){ if(i>=uLn)break; vec3 q=o0-uLp[i]; float b=dot(rd,q),s=1./sqrt(max(dot(q,q)-b*b,.0025)); acc+=uLc[i]*s*(atan((L+b)*s)-atan(b*s))*mix(uHaze.y,uHaze.x,inBox(uLp[i]))*.1; } // glow around lamps
          c=c*tr+acc; if(bad(c))c=keep;
        }
        o=vec4(c,1.);
      }`, { ...shadowU, tC: { value: null }, tD: { value: null }, uPI: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() }, uVW: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uToSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uSeed: { value: 0 }, uVol: { value: 1 }, uAO: { value: 1 }, uT: { value: 0 }, uBoxA: Mats.G.uBoxA, uBoxB: Mats.G.uBoxB, uBoxN: Mats.G.uBoxN, ...HAZE, uSteps: { value: 14 }, uAOn: { value: 8 } });
    // single-pass lens blur, used only while playing live (few samples per frame)
    mDof = sm(`uniform sampler2D tC,tD; uniform mat4 uPI; uniform float uF,uA,uSeed; uniform vec2 uPx;
      float z(vec2 u){vec4 p=uPI*vec4(vec3(u,texture(tD,u).r)*2.-1.,1.);return -p.z/p.w;} float coc(float d){return clamp(uA*(1./uF-1./d),-26.,26.);}
      float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){float d0=z(vu),c0=abs(coc(d0));float rm=0.; for(int i=0;i<6;i++){float a=float(i)*1.0472;rm=max(rm,abs(coc(z(vu+vec2(cos(a),sin(a))*uPx*9.))));} float R=max(c0,rm*.8); vec3 s=texture(tC,vu).rgb;float w=1.,rn=ign(gl_FragCoord.xy+uSeed*7.)*6.2832;
        if(R>.6)for(int i=0;i<28;i++){float r=sqrt((float(i)+.5)/28.)*R,a=rn+float(i)*2.39996;vec2 u=vu+vec2(cos(a),sin(a))*r*uPx;float d=z(u),c=abs(coc(d));float k=smoothstep(r-1.,r+1.,d<d0?c:min(c,c0+1.5));s+=min(texture(tC,u).rgb,vec3(12.))*k;w+=k;} o=vec4(s/w,1.);}`, { tC: { value: null }, tD: { value: null }, uPI: { value: new THREE.Matrix4() }, uF: { value: 3 }, uA: { value: 1 }, uSeed: { value: 0 }, uPx: { value: new THREE.Vector2() } });
    mAcc = sm('uniform sampler2D tC;bool bad(vec3 c){uvec3 b=floatBitsToUint(c)&0x7f800000u;return b.x==0x7f800000u||b.y==0x7f800000u||b.z==0x7f800000u;}void main(){vec3 c=texture(tC,vu).rgb;if(bad(c))c=vec3(0.);o=vec4(c,1.);}', { tC: { value: null } }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    mFinal = sm(`uniform sampler2D tC; uniform float uE,uT; uniform vec2 uRes;
      vec3 at(vec2 u,float l){vec4 c=textureLod(tC,u,l);return c.rgb/max(c.a,1e-4);}
      vec3 soft(vec2 u,float l){vec2 t=exp2(l)/uRes;vec3 s=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=at(u+vec2(x,y)*t*.8,l)*(x==0?2.:1.)*(y==0?2.:1.);return s/16.;}
      vec3 fit(vec3 v){vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return a/b;}
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){ vec3 c=at(vu,0.); vec3 b=soft(vu,3.)*.4+soft(vu,4.6)*.35+soft(vu,6.)*.25; c=mix(c,b,.055); c*=uE; vec2 q=vu-.5; c*=1.-dot(q,q)*.55;
        const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
        c=clamp(B*fit(A*(c/.6)),0.,1.); c=mix(c,c*c*(3.-2.*c),.12); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); c+=(h(gl_FragCoord.xy+fract(uT*7.13)*311.)-.5)*.009; o=vec4(c,1.);}`, { tC: { value: null }, uE: { value: 1 }, uT: { value: 0 }, uRes: { value: new THREE.Vector2() } });
  }
  function resize(w, h) {
    if (w === W && h === H) return; W = w; H = h; R.setPixelRatio(1); R.setSize(w, h, false); [rtMain, rtPost, rtDof, rtAcc, rtRefl].forEach(t => t && t.dispose());
    const o = { type: THREE.HalfFloatType, depthBuffer: false }; rtMain = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) }); rtPost = new THREE.WebGLRenderTarget(w, h, o); rtDof = new THREE.WebGLRenderTarget(w, h, o);
    const fl = R.extensions.has('EXT_float_blend') && R.extensions.has('OES_texture_float_linear'); rtAcc = new THREE.WebGLRenderTarget(w, h, { type: fl ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    rtRefl = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type: THREE.HalfFloatType, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); mFinal.uniforms.uRes.value.set(w, h); count = 0;
  }
  const draw = (m, rt) => { qm.material = m; R.setRenderTarget(rt); R.render(qs, qc); };
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

  function reflection(cam) { // mirror the camera in the y=0 floor
    const p = cam.position, rc = reflCam; if (p.y < .05) return; const d = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    rc.position.set(p.x, -p.y, p.z); rc.up.set(up.x, -up.y, up.z); rc.lookAt(p.x + d.x, -p.y - d.y, p.z + d.z); rc.updateMatrixWorld(); rc.projectionMatrix.copy(cam.projectionMatrix); rc.projectionMatrix.elements[8] *= -1; rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
    Mats.G.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.004).applyMatrix4(rc.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = rc.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    floors.forEach(f => f.visible = false); Mats.G.uReflOn.value = 0; R.setRenderTarget(rtRefl); R.clear(); R.render(scene, rc); floors.forEach(f => f.visible = true); Mats.G.uRefl.value = rtRefl.texture; Mats.G.uReflOn.value = 1;
  }

  // one sample; i = index in the sequence, many = true when enough samples will be averaged for a real lens
  function sample(t, i, many, setTime, cam, total = 32) {
    const G = Mats.G; G.uBevel.value = FX.bevel; G.uPBR.value = FX.pbr; G.uGI.value = FX.gi; G.uImp.value = FX.imp;
    setTime(t, FX); const c = Cam.at(t, FX.dof); if (cam) Object.assign(c, cam); const L = lensCam; L.aspect = W / H; L.fov = c.fov; G.uFlat.value = 1.1 / c.exposure; G.uGI.value = FX.gi; L.updateProjectionMatrix(); L.position.set(...c.pos); L.rotation.set(c.pitch, c.yaw, c.roll); L.updateMatrixWorld();
    const e = L.projectionMatrix.elements, j = i + 1; e[8] -= (halton(j, 2) - .5) * 2 / W; e[9] -= (halton(j, 3) - .5) * 2 / H;
    if (FX.dof && many) { const r = LENS * (c.lens ?? 1) * Math.sqrt((.5 + j * .7548776662) % 1), a = 6.2832 * ((.5 + j * .5698402910) % 1), dx = r * Math.cos(a), dy = r * Math.sin(a); L.translateX(dx); L.translateY(dy); e[8] -= e[0] * dx / c.focus; e[9] -= e[5] * dy / c.focus; }
    L.projectionMatrixInverse.copy(L.projectionMatrix).invert(); L.updateMatrixWorld();
    // the sun is a small disc: jitter it for soft shadows
    const soft = FX.gi ? .0085 : 0, b = baseSun, u1 = halton(j, 11), u2 = halton(j, 13) * 6.2832, rad = many ? soft * Math.sqrt(u1) * b.length() : 0; const s1 = new THREE.Vector3().crossVectors(b, new THREE.Vector3(0, 1, 0)).normalize(), s2 = new THREE.Vector3().crossVectors(s1, b).normalize();
    sun.position.copy(sun.target.position).add(b).addScaledVector(s1, rad * Math.cos(u2)).addScaledVector(s2, rad * Math.sin(u2)); sun.shadow.radius = FX.gi ? (many ? 1.2 : 2.6) : .01; sun.updateMatrixWorld();
    const ga = halton(j, 17) * 6.2832, gr = Math.sqrt(-2 * Math.log(1 - .95 * halton(j, 19))) * .5; if (many) G.uJit.value.set(gr * Math.cos(ga), gr * Math.sin(ga), 0, 0); else G.uJit.value.set(0, 0, H * .5, 0);
    R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true; reflection(L);
    R.setRenderTarget(rtMain); R.clear(); R.render(scene, L);
    if (sun.shadow.map) { shadowU.tShadow.value = sun.shadow.map.depthTexture; shadowU.uSM.value = sun.shadow.matrix; }
    const P = mPost.uniforms; P.tC.value = rtMain.texture; P.tD.value = rtMain.depthTexture; P.uPI.value.copy(L.projectionMatrixInverse); P.uP.value.copy(L.projectionMatrix); P.uVW.value.copy(L.matrixWorld); P.uPx.value.set(1 / W, 1 / H); P.uToSun.value.copy(baseSun).normalize(); P.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity); P.uSeed.value = i; P.uVol.value = FX.vol; P.uAO.value = FX.gi; P.uT.value = t; P.uSteps.value = many ? 14 : 20; P.uAOn.value = many ? 7 : 12;
    draw(mPost, rtPost); let out = rtPost;
    if (FX.dof) { /* live: the whole blur. Final: a small blur that fills the gaps between lens samples, so bright specks do not break up into dots */ const D = mDof.uniforms; D.tC.value = rtPost.texture; D.tD.value = rtMain.depthTexture; D.uPI.value.copy(L.projectionMatrixInverse); D.uF.value = c.focus; D.uA.value = LENS * (c.lens ?? 1) * e[5] * H / 2 * (many ? 1.5 / Math.sqrt(total) : 1); D.uSeed.value = i; D.uPx.value.set(1 / W, 1 / H); draw(mDof, rtDof); out = rtDof; }
    mAcc.uniforms.tC.value = out.texture; if (count === 0) { R.setRenderTarget(rtAcc); R.setClearColor(0, 0); R.clear(); } const ac = R.autoClear; R.autoClear = false; draw(mAcc, rtAcc); R.autoClear = ac; count++;
    return c;
  }
  function present(t, c) { const F = mFinal.uniforms; F.tC.value = rtAcc.texture; F.uE.value = c.exposure; F.uT.value = t; draw(mFinal, null); }
  // average brightness of the current picture, used for automatic exposure
  function meter() { const w = W, h = H, hf = rtAcc.texture.type === THREE.HalfFloatType, raw = hf ? new Uint16Array(w * h * 4) : new Float32Array(w * h * 4); R.readRenderTargetPixels(rtAcc, 0, 0, w, h, raw); const a = hf ? Float32Array.from(raw, THREE.DataUtils.fromHalfFloat) : raw; let s = 0, k = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, n = a[i + 3] || 1, l = (a[i] * .25 + a[i + 1] * .65 + a[i + 2] * .1) / n, dx = x / w - .5, dy = y / h - .5, g = Math.exp(-(dx * dx + dy * dy) * 4); s += g * Math.log(Math.max(l, 1e-3)); k += g; } return Math.exp(s / k); }
  return { HAZE, meter, FX, init, resize, sample, present, reset: () => { count = 0; }, get count() { return count; }, shadowU, SHADOW, NOISE, halton };
})();
