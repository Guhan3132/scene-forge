// All surface textures are generated on the GPU at load. No image files.
// Each recipe returns colour (c), height in metres (h) and roughness (r) for a tileable patch.
window.Tex = (() => {
  const COMMON = `
  float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float pn(vec2 p,vec2 per){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
    #define H(o) h21(mod(i+o,per)+.37)
    return mix(mix(H(vec2(0,0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1,1)),f.x),f.y);}
  float N(vec2 uv,vec2 k){return pn(uv*k,k);}
  float F(vec2 uv,vec2 k){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*N(uv+float(i)*.173,k);k*=2.;a*=.5;}return s/.97;}
  vec2 cell(vec2 uv,vec2 k,out vec2 id){vec2 p=uv*k,i=floor(p),f=fract(p);float d1=9.,d2=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),c=mod(i+o,k);vec2 q=o+vec2(h21(c+.7),h21(c+7.3))-f;float d=dot(q,q);if(d<d1){d2=d1;d1=d;id=c;}else if(d<d2)d2=d;}return sqrt(vec2(d1,d2));}
  `;
  const R = {
    // old teak / palmyra wood, grain along u
    wood: { size: [1.3, .65], src: `
      float w=F(uv,vec2(2,4)); float ring=.5+.5*sin(6.2832*(uv.y*11.+w*3.2+.35*N(uv,vec2(3,16))));
      float fib=N(uv,vec2(10,260)),fib2=N(uv,vec2(24,420)); float pore=smoothstep(.70,.86,N(uv,vec2(26,210)));
      float ck=N(uv,vec2(3,20)); float crack=(1.-smoothstep(.0,.012,abs(ck-.52)))*smoothstep(.5,.7,N(uv+.3,vec2(4,6)));
      float g=clamp(ring*.5+fib*.35+w*.3-.1,0.,1.);
      c=mix(vec3(.085,.038,.019),vec3(.30,.145,.066),g); c=mix(c,vec3(.19,.10,.055),.35*fib2); c*=1.-.26*pore; c*=1.-.8*crack;
      h=.0006*ring+.0007*fib+.0003*fib2-.0004*pore-.003*crack; r=.50+.16*fib+.2*pore-.10*ring;` },
    // lime-washed wall with trowel marks
    plaster: { size: [2.4, 2.4], src: `
      float a=F(uv,vec2(5,5)),b=F(uv+.4,vec2(14,14)),d=F(uv+.7,vec2(60,60)); float brush=N(uv+.02*a,vec2(7,110));
      vec2 id;vec2 ce=cell(uv+.03*b,vec2(7,7),id); float crack=(1.-smoothstep(0.,.018,ce.y-ce.x))*smoothstep(.56,.72,F(uv+.2,vec2(4,4)));
      float pit=smoothstep(.74,.8,N(uv,vec2(90,90)))*smoothstep(.45,.6,a);
      c=mix(vec3(.70,.655,.565),vec3(.83,.795,.715),clamp(a*.8+d*.35,0.,1.)); c*=.95+.08*brush; c*=1.-.45*crack; c*=1.-.10*pit;
      h=.0045*a+.0022*b+.0008*d+.0005*brush-.0025*crack-.0010*pit; r=.88-.06*b;` },
    // polished red oxide floor
    redoxide: { size: [2., 2.], src: `
      float a=F(uv,vec2(4,4)),b=F(uv+.3,vec2(20,20)),d=N(uv,vec2(180,180)); vec2 id;vec2 ce=cell(uv+.05*b,vec2(3,3),id);
      float crack=(1.-smoothstep(0.,.006,ce.y-ce.x))*smoothstep(.5,.6,a);
      c=mix(vec3(.25,.052,.030),vec3(.37,.092,.050),a*.7+b*.35); c*=.94+.1*d; c*=1.-.7*crack; h=.0010*a+.0004*b-.001*crack; r=.20+.30*b*a+.05*d;` },
    // Athangudi handmade cement tiles, 20 cm, four per patch side
    athangudi: { size: [.84, .84], src: `
      vec2 k=uv*4.; vec2 ci=floor(k), q=fract(k)-.5; float tv=h21(ci+3.1),tv2=h21(ci+9.7);
      float R=length(q),A=atan(q.y,q.x); float n=F(uv,vec2(24,24)),n2=F(uv+.5,vec2(7,7));
      vec3 cream=vec3(.66,.56,.40),red=vec3(.36,.075,.045),och=vec3(.60,.33,.085),blk=vec3(.055,.05,.05),grn=vec3(.10,.17,.12);
      
      #define S(x) (1.-smoothstep(-.006,.006,x))

      c=cream; vec2 aq=abs(q); float dia=aq.x+aq.y;
      c=mix(c,red,S(abs(dia-.5)-.055)); c=mix(c,blk,S(abs(dia-.5)-.016));
      float cor=length(aq-.5); c=mix(c,och,S(cor-.17)); c=mix(c,blk,S(abs(cor-.17)-.010)); c=mix(c,red,S(cor-.07));
      float pet=.235*(.55+.45*abs(cos(A*4.))); c=mix(c,grn,S(R-.285)); c=mix(c,cream,S(R-.268)); c=mix(c,red,S(R-pet)); c=mix(c,och,S(R-pet*.62)); c=mix(c,blk,S(R-.045));
      c*=.80+.28*tv; c*=mix(vec3(1),vec3(1.05,.97,.9),tv2); c*=.86+.26*n;
      float j=max(aq.x,aq.y); float gr=smoothstep(.487,.494,j); c=mix(c,vec3(.12,.10,.08),gr);
      h=-.0016*gr+.0004*n+.0007*n2+.0006*tv; r=mix(.15+.20*n*n2+.08*tv2,.9,gr);` },
    granite: { size: [1.1, 1.1], src: `
      float a=F(uv,vec2(6,6)),b=F(uv+.2,vec2(40,40)); float s1=N(uv,vec2(150,150)),s2=N(uv+.5,vec2(230,230)); vec2 id; vec2 ce=cell(uv,vec2(34,34),id);
      c=vec3(.30,.285,.265)*(.72+.5*a); c=mix(c,vec3(.52,.49,.45),smoothstep(.62,.75,s1)*.6); c=mix(c,vec3(.07,.065,.06),smoothstep(.66,.78,s2)*.75);
      h=.003*a+.0022*b-.0026*smoothstep(.34,.0,ce.x)+.0006*s1; r=.72+.15*b-.1*a;` },
    clay: { size: [.8, .8], src: `
      float a=F(uv,vec2(5,5)),b=F(uv+.2,vec2(30,30)),d=N(uv,vec2(200,200)); float throwr=N(uv,vec2(90,2));
      c=mix(vec3(.30,.105,.050),vec3(.50,.205,.10),a*.8+b*.25); c*=.9+.16*d; c*=.93+.1*throwr; c=mix(c,vec3(.62,.5,.4),smoothstep(.66,.85,a)*.25);
      h=.0011*b+.0003*d+.0009*throwr+.001*a; r=.84-.08*a;` },
    rooftile: { size: [.9, .9], src: `
      float a=F(uv,vec2(4,4)),b=F(uv+.2,vec2(26,26)),d=N(uv,vec2(160,160));
      c=mix(vec3(.19,.066,.036),vec3(.42,.16,.075),a*.9+b*.2); c=mix(c,vec3(.10,.085,.06),smoothstep(.55,.8,b*a*1.9)*.75); c*=.85+.25*d;
      h=.0025*b+.0006*d; r=.92-.1*a;` },
    earth: { size: [3., 3.], src: `
      float a=F(uv,vec2(5,5)),b=F(uv+.1,vec2(22,22)),d=N(uv,vec2(300,300)); vec2 id;vec2 ce=cell(uv,vec2(46,46),id); float keep=step(.72,h21(id)); float peb=smoothstep(.30,.12,ce.x)*keep;
      c=mix(vec3(.30,.155,.085),vec3(.47,.275,.165),a*.75+b*.35); c*=.82+.3*d; c=mix(c,vec3(.38,.31,.25)*(.6+.8*h21(id+2.)),peb); 
      h=.016*a+.007*b+.0015*d+.007*peb; r=.96;` },
    brass: { size: [.6, .6], src: `
      float a=F(uv,vec2(5,5)),b=F(uv+.3,vec2(28,28)),ln=N(uv,vec2(2,260)),ln2=N(uv+.5,vec2(260,3)); float tar=smoothstep(.48,.72,a*.7+b*.35);
      c=mix(vec3(.80,.50,.17),vec3(.42,.235,.085),tar); h=.00018*b+.00005*ln; r=.19+.10*ln*ln+.05*ln2+.28*tar;` },
    iron: { size: [.5, .5], src: `
      float a=F(uv,vec2(6,6)),b=F(uv+.3,vec2(40,40)); c=mix(vec3(.10,.09,.085),vec3(.23,.10,.05),smoothstep(.45,.7,a)); h=.0008*b; r=.6+.25*a;` },
    // hand-woven cotton
    cloth: { size: [.24, .24], src: `
      vec2 k=uv*vec2(120.,120.); float odd=mod(floor(k.x)+floor(k.y),2.); vec2 f=fract(k)-.5; float warp=cos(f.x*3.1416)*(odd<.5?1.:.55),weft=cos(f.y*3.1416)*(odd<.5?.55:1.);
      float t=max(warp,weft); float sl=N(uv,vec2(4,120))*.5+N(uv+.2,vec2(120,4))*.5; c=vec3(.80)*(.62+.42*t)*(.85+.28*sl); h=.0004*t+.0002*sl; r=.95;` },
    // woven korai reed mat / baskets / coir
    reed: { size: [.40, .40], src: `
      vec2 k=uv*vec2(20.,80.); float row=floor(k.y),odd=mod(floor(k.x)+row,2.); float y=cos((fract(k.y)-.5)*3.1416),x=sin(fract(k.x)*3.1416); float v=h21(vec2(floor(k.x*.5),row));
      float t=y*(.55+.45*(odd<.5?x:1.-x)); c=mix(vec3(.34,.22,.095),vec3(.60,.44,.22),v*.6+N(uv,vec2(12,160))*.4)*(.45+.6*t); h=.0013*t; r=.72;` },
    leaf: { size: [.3, .3], src: `
      float a=F(uv,vec2(5,5)),v=abs(fract(uv.x*14.+abs(fract(uv.y*3.)-.5)*3.)-.5); c=mix(vec3(.055,.125,.025),vec3(.13,.23,.05),a)*(.85+.3*smoothstep(.1,.5,v)); h=.0006*v; r=.48+.15*a;` },
    bark: { size: [.6, .6], src: `
      float a=F(uv,vec2(4,8)),b=F(uv,vec2(30,10)); float rg=.5+.5*sin(6.2832*(uv.x*9.+a*.8)); c=mix(vec3(.16,.13,.105),vec3(.34,.29,.24),a*.6+b*.3)*(.65+.4*rg); h=.006*rg+.004*b; r=.95;` },
    skin: { size: [.16, .16], src: `
      float a=F(uv,vec2(5,5)),b=F(uv+.3,vec2(24,24)); vec2 id;vec2 ce=cell(uv,vec2(95,95),id); float pore=smoothstep(.30,.0,ce.x); c=vec3(.97)*(.90+.14*a)*(.96+.07*b); c*=mix(vec3(1),vec3(1.03,.94,.92),b); h=.00006*b+.00005*(ce.y-ce.x)-.00005*pore; r=.46+.14*b+.06*a;` },
    hair: { size: [.22, .16], src: `
      float a=N(uv+.01*N(uv,vec2(3,3)),vec2(2,230)),b=N(uv+.4,vec2(3,90)),d=N(uv,vec2(2,18)); c=mix(vec3(.45),vec3(1.25),a*.6+b*.4)*(.75+.5*d); h=.0007*a+.0011*b+.0016*d; r=.30+.18*a;` },
    plain: { size: [.3, .3], src: `
      float b=F(uv,vec2(20,20)); c=vec3(.95+.05*b); h=.0001*b; r=.28+.1*b;` },
    concrete: { size: [2.6, 2.6], src: `
      float a=F(uv,vec2(3,3)),b=F(uv+.3,vec2(16,16)),d=N(uv,vec2(320,320)); float pit=smoothstep(.76,.82,N(uv,vec2(70,70)))*smoothstep(.45,.6,b);
      c=mix(vec3(.27,.262,.248),vec3(.46,.45,.43),a*.7+b*.35); c*=.93+.12*d; c*=1.-.4*pit; h=.003*a+.0012*b+.0003*d-.004*pit; r=.70+.16*b-.08*a;` },
    brick: { size: [1.72, 1.2], src: `
      vec2 k=uv*vec2(8.,16.); float row=floor(k.y); k.x+=.5*mod(row,2.); vec2 id=mod(vec2(floor(k.x),row),vec2(8.,16.)),q=fract(k); float a=F(uv,vec2(20,20)),d=N(uv,vec2(260,260));
      vec2 e=min(q,1.-q)*vec2(.215,.075); float m=1.-smoothstep(.004,.009+.004*a,min(e.x,e.y)); float tv=h21(id+2.3);
      c=mix(vec3(.24,.075,.045),vec3(.50,.21,.125),tv*.7+a*.35)*(.85+.25*d); c=mix(c,vec3(.50,.46,.40)*(.8+.3*a),m); h=-.008*m+.0025*a+.0015*tv+.0005*d; r=.86+.08*m;` },
    marble: { size: [2.2, 2.2], src: `
      float a=F(uv,vec2(4,4)),b=F(uv+.15*a,vec2(5,7)); float v=1.-smoothstep(0.,.05,abs(b-.5)),v2=1.-smoothstep(0.,.02,abs(F(uv+.3+.2*a,vec2(9,6))-.5)); vec2 q=abs(fract(uv*3.)-.5); float gr=smoothstep(.4965,.499,max(q.x,q.y));
      c=mix(vec3(.80,.79,.765),vec3(.66,.65,.64),a*.6); c=mix(c,vec3(.40,.39,.40),v*.55+v2*.25); c=mix(c,vec3(.3,.29,.27),gr*.8); h=-.0006*gr+.0001*a; r=.13+.06*a+.5*gr;` },
    soot: { size: [1., 1.], src: `
      float a=F(uv,vec2(5,5)),b=F(uv,vec2(40,40)); c=mix(vec3(.025,.02,.018),vec3(.20,.12,.08),smoothstep(.4,.75,a)); h=.003*b+.002*a; r=.93;` },
  };
  const S = 1024, out = {};
  const add = (name, recipe) => { R[name] = recipe; }; // a scene may register its own recipe before init
  function quad(renderer, frag, uniforms, rt) {
    const t = THREE, m = new t.ShaderMaterial({ glslVersion: t.GLSL3, vertexShader: 'out vec2 vu;void main(){vu=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: frag, uniforms, depthTest: false });
    const sc = new t.Scene(); sc.add(new t.Mesh(new t.PlaneGeometry(2, 2), m)); renderer.setRenderTarget(rt); renderer.render(sc, new t.Camera()); renderer.setRenderTarget(null); m.dispose();
  }
  const rt = (s = S) => new THREE.WebGLRenderTarget(s, s, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 16, depthBuffer: false });
  function init(renderer) {
    for (const k in R) {
      const { size, src } = R[k], f = pass => `precision highp float;in vec2 vu;out vec4 o;${COMMON}
        void tex(vec2 uv,out vec3 c,out float h,out float r){${src}\n}
        void main(){vec3 c,c2;float h,r,hx,hy,r2;tex(vu,c,h,r);
        ${pass ? `float e=1./${S}.;tex(vu+vec2(e,0),c2,hx,r2);tex(vu+vec2(0,e),c2,hy,r2);vec3 n=normalize(vec3((h-hx)/(e*${size[0].toFixed(3)}),(h-hy)/(e*${size[1].toFixed(3)}),1.));o=vec4(n*.5+.5,clamp(r,0.,1.));` : `o=vec4(sqrt(clamp(c,0.,1.)),1.);`}}`;
      const a = rt(), b = rt(); quad(renderer, f(0), {}, a); quad(renderer, f(1), {}, b);
      out[k] = { a: a.texture, n: b.texture, size };
    }
    // shared scratch map: r = fine scratches, g = smudges
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024);
    Geo.setSeed(91);
    for (let i = 0; i < 520; i++) { const a = Geo.rnd() * 6.28, l = 20 + Geo.rnd() ** 3 * 330, px = Geo.rnd() * 1024, py = Geo.rnd() * 1024; x.strokeStyle = `rgba(255,0,0,${.12 + .6 * Geo.rnd() ** 2})`; x.lineWidth = .6 + Geo.rnd() * 1.1; for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(px + ox + Math.cos(a) * l * .5 + Geo.rr(-9, 9), py + oy + Math.sin(a) * l * .5 + Geo.rr(-9, 9), px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l); x.stroke(); } }
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 130; i++) { const px = Geo.rnd() * 1024, py = Geo.rnd() * 1024, r = 14 + Geo.rnd() * 90, a = .08 + .22 * Geo.rnd(); for (const ox of [-1024, 0, 1024]) for (const oy of [-1024, 0, 1024]) { const g = x.createRadialGradient(px + ox, py + oy, r * .2, px + ox, py + oy, r); g.addColorStop(0, `rgba(0,255,0,${a})`); g.addColorStop(.8, `rgba(0,255,0,${a * .7})`); g.addColorStop(1, 'rgba(0,255,0,0)'); x.fillStyle = g; x.fillRect(px + ox - r, py + oy - r, 2 * r, 2 * r); } }
    const s = new THREE.CanvasTexture(cv); s.wrapS = s.wrapT = THREE.RepeatWrapping; s.anisotropy = 16; out.scratch = s;
    return out;
  }
  function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; }
  return { init, add, canvas, out };
})();
