// Evernoon: shared maths, noise, toon shading and the geometry builder.
'use strict';
THREE.ColorManagement.enabled = false;

const V3 = THREE.Vector3;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
const hex = h => new THREE.Color(h);
const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---- value noise -------------------------------------------------------
function hash2(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v) * 2 - 1;
}
function fbm(x, y, o = 4) { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, y); t += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / t; }
function ridged(x, y, o = 4) { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += a * (1 - Math.abs(noise2(x, y))); t += a; a *= .5; x = x * 2.1 + 31.7; y = y * 2.1 + 11.3; } return s / t; }

// ---- uniforms every material shares -------------------------------------
const U = {
  time: { value: 0 }, wind: { value: .3 },
  sunDir: { value: new V3(1, .4, -.2).normalize() }, sunCol: { value: hex('#fff3d6') },
  shadeCol: { value: hex('#8d9ad0') }, fogCol: { value: hex('#e8c9d0') }, fogSun: { value: hex('#ffe9b0') },
  fogDen: { value: .0016 }, night: { value: 0 }, shadowAmt: { value: 1 },
  skyTop: { value: hex('#8f86bd') }, skyMid: { value: hex('#e8b7c4') }, skyHor: { value: hex('#ffe9b8') },
  playerPos: { value: new V3() }
};
// Noise lives in a small texture: one fetch replaces a stack of hashes, which matters on laptop graphics.
U.nT = { value: (() => { const n = 256, d = new Uint8Array(n * n * 4), v = new Uint8Array(n * n), r = rng(5); for (let i = 0; i < n * n; i++) v[i] = r() * 256; for (let y = 0; y < n; y++)for (let x = 0; x < n; x++) { const i = y * n + x; d[i * 4] = v[i]; d[i * 4 + 1] = v[((y + 239) % n) * n + (x + 37) % n]; d[i * 4 + 2] = v[((y + 91) % n) * n + (x + 113) % n]; d[i * 4 + 3] = 255; } const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })() };
const GLSL_NOISE = `
uniform sampler2D nT;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return texture2D(nT,(i+f+.5)/256.).r;}
float vn3(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 a=texture2D(nT,(i.xy+vec2(37.,239.)*i.z+f.xy+.5)/256.).rg;return mix(a.x,a.y,f.z);}
`;
// four-tap filtered shadow lookup
const GLSL_SHADOW = `
float softShadow(){
  #if NUM_DIR_LIGHT_SHADOWS > 0
    vec3 c=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;c.z-=.0007;
    if(c.x<=0.||c.x>=1.||c.y<=0.||c.y>=1.||c.z>=1.)return 1.;
    vec2 sz=directionalLightShadows[0].shadowMapSize,q=c.xy*sz-.5,i=floor(q),f=q-i;f=f*f*(3.-2.*f);
    #define SM(o) step(c.z,unpackRGBAToDepth(texture2D(directionalShadowMap[0],(i+o+.5)/sz)))
    float s=mix(mix(SM(vec2(0.)),SM(vec2(1,0)),f.x),mix(SM(vec2(0,1)),SM(vec2(1)),f.x),f.y);
    vec2 e=abs(c.xy*2.-1.);return mix(s,1.,smoothstep(.85,1.,max(e.x,e.y)));
  #else
    return 1.;
  #endif
}`;
const GLSL_FOG = `
uniform vec3 sunDir,sunCol,shadeCol,fogCol,fogSun;uniform float fogDen,night,time,shadowAmt;
vec3 applyFog(vec3 c,vec3 wp){
  vec3 v=wp-cameraPosition;float d=length(v);v/=max(d,.001);
  float f=1.-exp(-pow(d*fogDen,1.35));
  f*=mix(1.,.62,clamp((wp.y-10.)/120.,0.,1.));
  float s=pow(max(dot(v,sunDir),0.),5.);
  return mix(c,mix(fogCol,fogSun,s*.85),clamp(f,0.,.96));
}`;

/* Toon material.
   kinds: default (vertex colour + surface id), leaf (alpha textured foliage), terrain, face (texture over skin) */
function toonMat(o = {}) {
  const defs = {};
  for (const k of ['LEAF', 'TERRAIN', 'FACE', 'CHAR', 'SWAY', 'GHOST']) if (o[k.toLowerCase()]) defs[k] = 1;
  const m = new THREE.ShaderMaterial({
    defines: defs, lights: true, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, depthWrite: o.depthWrite ?? true,
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), U, {
      map: { value: o.map || null }, tint: { value: hex(o.tint || '#ffffff') }, flash: { value: 0 }, flashCol: { value: hex(o.flashCol || '#ffffff') },
      glow: { value: o.glow || 0 }, opacity: { value: o.opacity ?? 1 }, rim: { value: o.rim ?? .25 }
    }),
    vertexShader: `
      attribute vec3 color;attribute float mt;
      varying vec3 vC,vN,vW,vL;varying float vM;varying vec2 vUv;
      uniform float time,wind;uniform vec3 playerPos;
      #include <common>
      #include <shadowmap_pars_vertex>
      void main(){
        vUv=uv;vC=color;vM=mt;vL=position;
        mat4 im=modelMatrix;
        #ifdef USE_INSTANCING
          im=modelMatrix*instanceMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC*=instanceColor;
        #endif
        vec4 wp=im*vec4(position,1.);
        #ifdef SWAY
          float sw=max(position.y-1.,0.)*.035*wind;
          wp.x+=sin(time*1.3+wp.x*.15+wp.z*.1)*sw;wp.z+=cos(time*1.1+wp.z*.13)*sw*.7;
        #endif
        #ifdef LEAF
          wp.xyz+=vec3(sin(time*2.3+position.x*3.+wp.z),cos(time*2.+position.z*4.),sin(time*1.7+position.y*3.))*.05*wind;
        #endif
        vec3 wn=normalize(mat3(im)*normal);vN=wn;vW=wp.xyz;
        vec3 transformedNormal=(viewMatrix*vec4(wn,0.)).xyz;
        vec4 worldPosition=wp;
        #include <shadowmap_vertex>
        gl_Position=projectionMatrix*viewMatrix*wp;
      }`,
    fragmentShader: `
      varying vec3 vC,vN,vW,vL;varying float vM;varying vec2 vUv;
      uniform sampler2D map;uniform vec3 tint,flashCol;uniform float flash,glow,opacity,rim;
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      ${GLSL_SHADOW}${GLSL_NOISE}${GLSL_FOG}
      void main(){
        vec3 N=normalize(vN);vec3 alb=vC*tint;float emi=glow;float alpha=opacity;
        #ifndef LEAF
          if(!gl_FrontFacing)N=-N;
        #endif
        vec3 Vd=normalize(cameraPosition-vW);
        float ndl=dot(N,sunDir);float sh=mix(1.,softShadow(),shadowAmt);
        float lit;
        #ifdef LEAF
          vec4 tx=texture2D(map,vUv);if(tx.a<.45)discard;
          lit=smoothstep(-.35,.75,ndl+(tx.r-.5)*.5)*mix(.45,1.,sh);
          alb*=mix(.86,1.1,tx.r);
          alb=mix(alb*vec3(.68,.78,.95),alb*vec3(1.16,1.12,.86),lit);
        #elif defined(TERRAIN)
          float n1=vn(vW.xz*.35),n2=vn(vW.xz*1.7),n3=vn(vW.xz*.05);
          float steep=1.-smoothstep(.62,.78,N.y+(n1-.5)*.12);
          vec3 g=alb*(.93+.12*n1)*(.96+.08*n2);
          float st=vn(vec2(dot(vW.xz,vec2(.13,.11)),vW.y*.9))*.6+vn(vec2(dot(vW.xz,vec2(.5,-.4)),vW.y*.35))*.4;
          vec2 aw=pow(abs(N.xz),vec2(4.));aw/=aw.x+aw.y+.0001;
          #define TRI(f) (f(vW.zy)*aw.x+f(vW.xy+37.)*aw.y)
          #define F1(q) abs(vn((q)*vec2(.42,.13))*2.-1.)
          #define F2(q) abs(vn((q)*vec2(1.3,.45))*2.-1.)
          #define F3(q) vn((q)*vec2(.7,.42))
          float cr=TRI(F1),c2=TRI(F2);
          float ck=smoothstep(.0,.16,cr)*.5+.5;ck*=smoothstep(0.,.13,c2)*.15+.85;float fac=smoothstep(.3,.7,TRI(F3));
          vec3 rk=vec3(vUv.x,vUv.y,vM)*(.74+.26*st+.24*fac)*ck;
          rk=mix(rk,alb,smoothstep(.75,.95,st)*.25);
          alb=mix(g,rk,steep);
          float beach=1.-smoothstep(.5,1.9,vW.y+n1*.7);alb=mix(alb,vec3(.93,.84,.64)*(.94+.1*n2),beach*(1.-steep*.6)*step(-.2,vW.y+10.));
          lit=smoothstep(-.02,.42,ndl)*sh;
        #else
          lit=smoothstep(-.04,.1,ndl)*sh;
          int mt=int(vM+.5);
          float uu=abs(N.x)>abs(N.z)?vW.z:vW.x,vv=vW.y;if(abs(N.y)>.75){uu=vW.x;vv=vW.z;}
          if(mt==1){ // stone
            vec2 b=vec2(uu*1.1,vv*1.9);b.x+=step(1.,mod(b.y,2.))*.5;vec2 f=fract(b);float id=h21(floor(b));
            float e=step(.05,f.x)*step(.09,f.y);alb*=mix(.8,.94+.14*id,e)*(.95+.1*vn(vec2(uu,vv)*.6));
          }else if(mt==2){ // roof tile
            vec2 b=vec2(uu*2.2,vv*3.4);b.x+=step(1.,mod(b.y,2.))*.5;vec2 f=fract(b);float id=h21(floor(b));
            alb*=mix(.74,1.,smoothstep(0.,.3,f.y))*(.88+.24*id);
          }else if(mt==3){ // wood
            alb*=.9+.16*vn(vec2(uu*6.,vv*.9));
          }else if(mt==4){ // window
            emi=mix(.12,1.15,night);
          }else if(mt==5){ // hair
            float a=1.-abs(dot(N,Vd));float band=smoothstep(.13,.02,abs(N.y-.42-.06*sin(vL.x*60.)));
            alb+=band*.16*lit;alb*=mix(1.,.92,a);
          }else if(mt==6){emi=1.;
          }else if(mt==7){ // gold
            vec3 h=normalize(Vd+sunDir);alb*=.8+.35*smoothstep(.2,.8,N.y*.5+.5);alb+=vec3(1.,.9,.6)*smoothstep(.93,.97,dot(N,h))*.8;
          }else if(mt==8){alb*=.95+.08*vn(vec2(uu,vv)*1.4);
          }else if(mt==9){ // marble
            float m=abs(vn3(vW*.45)+vn3(vW*1.3)*.5-.75);alb*=.9+.12*smoothstep(0.,.14,m);
          }
        #endif
        #ifdef FACE
          vec4 tx=texture2D(map,vUv);alb=mix(alb,tx.rgb,tx.a);
          lit=mix(.72,1.,smoothstep(-.3,.2,dot(normalize(vec3(N.x,0.,N.z)),normalize(sunDir*vec3(1,0,1)+.001))))*mix(.75,1.,sh);
        #endif
        vec3 sc=shadeCol;
        #if !defined(TERRAIN)&&!defined(LEAF)
          sc=mix(sc,vec3(dot(sc,vec3(.33)))*1.08,.38)*1.08;
        #endif
        #ifdef CHAR
          sc=mix(shadeCol,vec3(.93,.84,.88),.42);
        #endif
        vec3 c=alb*mix(sc,sunCol,lit);
        #ifndef TERRAIN
          float fr=pow(1.-max(dot(N,Vd),0.),3.);c+=fr*rim*mix(shadeCol,sunCol,.6)*(.4+.6*lit);
        #endif
        c=mix(c,alb*1.15,clamp(emi,0.,1.));
        c=mix(c,flashCol,flash);
        #ifdef GHOST
          c=mix(alb,flashCol,.35)+fr*flashCol*.8;alpha*=.35+fr*.65;
        #endif
        gl_FragColor=vec4(applyFog(c,vW),alpha);
      }`
  });
  return m;
}
const outlineMat = (w = .012) => new THREE.ShaderMaterial({
  side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 3, uniforms: Object.assign({ w: { value: w }, opacity: { value: 1 } }, U),
  vertexShader: `attribute vec3 color;varying vec3 vC,vW;uniform float w;
    void main(){vec4 p=modelMatrix*vec4(position,1.);vec3 n=normalize(mat3(modelMatrix)*normal);
      float d=distance(cameraPosition,p.xyz);p.xyz+=n*w*clamp(d*.22,.35,2.2);vW=p.xyz;vC=color;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader: `varying vec3 vC,vW;${GLSL_FOG}void main(){gl_FragColor=vec4(applyFog(vC*vC*.42*mix(shadeCol,sunCol,.5),vW),1.);}`
});

function smooth(pts, k) { // Catmull-Rom through points of any dimension
  const out = [], n = pts.length; for (let i = 0; i < n - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)]; for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t; out.push(b.map((_, q) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } } out.push(pts[n - 1]); return out;
}

// ---- geometry builder: many primitives merged into one coloured mesh ----
class GB {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.idx = []; this.M = new THREE.Matrix4(); this.st = []; this.a = hex('#fff'); this.b = null; this.mt = 0; }
  push() { this.st.push(this.M.clone()); return this; }
  pop() { this.M = this.st.pop(); return this; }
  t(x, y, z) { this.M.multiply(new THREE.Matrix4().makeTranslation(x, y, z)); return this; }
  rx(a) { this.M.multiply(new THREE.Matrix4().makeRotationX(a)); return this; }
  ry(a) { this.M.multiply(new THREE.Matrix4().makeRotationY(a)); return this; }
  rz(a) { this.M.multiply(new THREE.Matrix4().makeRotationZ(a)); return this; }
  s(x, y = x, z = x) { this.M.multiply(new THREE.Matrix4().makeScale(x, y, z)); return this; }
  col(a, mt = 0, b = null) { this.a = hex(a); this.b = b ? hex(b) : null; this.mt = mt; return this; }
  add(g, flat = false) {
    if (flat && g.index) g = g.toNonIndexed();
    if (flat) g.computeVertexNormals();
    const base = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, v = new V3(), nm = new THREE.Matrix3().getNormalMatrix(this.M);
    g.computeBoundingBox(); const y0 = g.boundingBox.min.y, yh = Math.max(1e-5, g.boundingBox.max.y - y0), flip = this.M.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); const k = (v.y - y0) / yh; v.applyMatrix4(this.M); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      const a = this.a, b = this.b || a; this.c.push(lerp(a.r, b.r, k), lerp(a.g, b.g, k), lerp(a.b, b.b, k)); this.m.push(this.mt);
      if (T) this.uv.push(T.getX(i), T.getY(i)); else this.uv.push(0, 0);
    }
    const I = g.index ? g.index.array : null, n = I ? I.length : P.count;
    for (let i = 0; i < n; i += 3) { const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, c = I ? I[i + 2] : i + 2; if (flip) this.idx.push(base + a, base + c, base + b); else this.idx.push(base + a, base + b, base + c); }
    return this;
  }
  // y is the bottom of the shape for box / cyl / cone / roof
  box(w, h, d, x = 0, y = 0, z = 0) { this.push().t(x, y + h / 2, z); this.add(new THREE.BoxGeometry(w, h, d)); return this.pop(); }
  cyl(r1, r2, h, x = 0, y = 0, z = 0, seg = 12, open = false) { this.push().t(x, y + h / 2, z); this.add(new THREE.CylinderGeometry(r2, r1, h, seg, 1, open)); return this.pop(); }
  cone(r, h, x = 0, y = 0, z = 0, seg = 12) { return this.cyl(r, .001, h, x, y, z, seg); }
  sph(r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 14) { this.push().t(x, y, z).s(sx, sy, sz); this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * .7))); return this.pop(); }
  tor(R, r, x = 0, y = 0, z = 0, seg = 28) { this.push().t(x, y, z); this.add(new THREE.TorusGeometry(R, r, 6, seg)); return this.pop(); }
  slathe(pts, seg = 16, sm = 4) { return this.lathe(smooth(pts, sm).map(p => [Math.max(0, p[0]), p[1]]), seg); }
  lathe(pts, seg = 16) { return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg)); }
  roof(w, h, d, x = 0, y = 0, z = 0, over = .35) { // gable, ridge along z
    const W = w / 2 + over, D = d / 2 + over, k = -over * h / (w / 2), g = new THREE.BufferGeometry();
    const q = [[-W, k, D], [0, h, D], [0, h, -D], [-W, k, D], [0, h, -D], [-W, k, -D], [W, k, -D], [0, h, -D], [0, h, D], [W, k, -D], [0, h, D], [W, k, D],
    [-W, k, D], [W, k, D], [0, h, D], [W, k, -D], [-W, k, -D], [0, h, -D], [-W, k, D], [-W, k, -D], [W, k, -D], [-W, k, D], [W, k, -D], [W, k, D]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.flat(), 3)); g.computeVertexNormals();
    this.push().t(x, y, z); this.add(g); return this.pop();
  }
  // tapered tube along a list of points [x,y,z,r], flattened by fl
  tube(pts, seg = 6, fl = 1, up = [0, 0, 1], sm = 3) {
    if (sm > 1 && pts.length > 2) pts = smooth(pts, sm);
    const pos = [], nor = [], id = [], U0 = new V3(...up), n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], T = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const S = new V3().crossVectors(T, U0); if (S.lengthSq() < .001) S.set(1, 0, 0); S.normalize(); const B = new V3().crossVectors(S, T);
      for (let j = 0; j < seg; j++) { const an = j / seg * Math.PI * 2, cx = Math.cos(an), cy = Math.sin(an) * fl, r = pts[i][3]; pos.push(pts[i][0] + (S.x * cx + B.x * cy) * r, pts[i][1] + (S.y * cx + B.y * cy) * r, pts[i][2] + (S.z * cx + B.z * cy) * r); const N = S.clone().multiplyScalar(cx).addScaledVector(B, Math.sin(an) / Math.max(.3, fl)).normalize(); nor.push(N.x, N.y, N.z); }
    }
    for (let i = 0; i < n - 1; i++)for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; id.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(id); return this.add(g);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('mt', new THREE.Float32BufferAttribute(this.m, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx); g.computeBoundingSphere(); return g;
  }
  mesh(mat, shadow = true) { const m = new THREE.Mesh(this.geo(), mat); m.castShadow = shadow; m.receiveShadow = true; return m; }
}
function canvasTex(w, h, fn, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = o.mip ?? true; if (!t.generateMipmaps) t.minFilter = THREE.LinearFilter; t.anisotropy = 4; return t;
}
