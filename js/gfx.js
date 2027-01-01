// Evernoon: renderer, shadows, bloom, light shafts, particles.
'use strict';
const Gfx = { q: 1, scale: 1 }; // 0 low, 1 balanced, 2 high
function initGfx(canvas) {
  const r = Gfx.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.BasicShadowMap; r.autoClear = false; r.info.autoReset = false;
  const scene = Gfx.scene = World.scene = new THREE.Scene(), cam = Gfx.cam = new THREE.PerspectiveCamera(48, 1, .12, 3200);
  const sun = Gfx.sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; scene.add(sun, sun.target);
  setShadowRange(48);
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const vs = 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
  const pass = (fs, u) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
  Gfx.fsq = new THREE.Mesh(tri, null); Gfx.fsq.frustumCulled = false; Gfx.fsScene = new THREE.Scene(); Gfx.fsScene.add(Gfx.fsq); Gfx.fsCam = new THREE.Camera();
  Gfx.mBright = pass('varying vec2 v;uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=(texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+px*vec2(1,-1)).rgb+texture2D(t,v+px*vec2(-1,1)).rgb)*.25;c=min(c,vec3(3.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(th,th+.5,l),1.);}', { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: .97 } });
  Gfx.mBlur = pass('varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.23).rgb+texture2D(t,v-d*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: { value: null }, d: { value: new THREE.Vector2() } });
  Gfx.mRays = pass('varying vec2 v;uniform sampler2D t;uniform vec2 s;uniform float a;void main(){vec3 c=vec3(0.);vec2 d=(s-v)/26.;vec2 p=v;float w=1.;for(int i=0;i<24;i++){p+=d*.9;c+=texture2D(t,clamp(p,0.,1.)).rgb*w;w*=.94;}gl_FragColor=vec4(c*a*.055,1.);}', { t: { value: null }, s: { value: new THREE.Vector2() }, a: { value: 0 } });
  Gfx.mOut = pass(`varying vec2 v;uniform sampler2D t,b1,b2,b3,ry;uniform float bloom,vig,sat,fade,slow,fl;uniform vec3 fadeCol;
    uniform vec2 px;uniform float aa;
    float lm(vec3 c){return dot(min(c,vec3(1.)),vec3(.3,.59,.11));}
    vec3 fxaa(vec2 p){vec3 M=texture2D(t,p).rgb;if(aa<.5)return M;float nw=lm(texture2D(t,p+vec2(-1,-1)*px).rgb),ne=lm(texture2D(t,p+vec2(1,-1)*px).rgb),sw=lm(texture2D(t,p+vec2(-1,1)*px).rgb),se=lm(texture2D(t,p+px).rgb),m=lm(M);
      float lo=min(m,min(min(nw,ne),min(sw,se))),hi=max(m,max(max(nw,ne),max(sw,se)));if(hi-lo<max(.04,hi*.1))return M;
      vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));float r=max((nw+ne+sw+se)*.03,.008);d=clamp(d/(min(abs(d.x),abs(d.y))+r),-8.,8.)*px;
      vec3 a=.5*(texture2D(t,p+d*(1./3.-.5)).rgb+texture2D(t,p+d*(2./3.-.5)).rgb),b=a*.5+.25*(texture2D(t,p-d*.5).rgb+texture2D(t,p+d*.5).rgb);float l=lm(b);return l<lo||l>hi?a:b;}
    void main(){vec2 uv=v;vec2 q=v-.5;vec3 c=fxaa(uv);
      if(slow>.01){float k=slow*.006*dot(q,q)*4.;c.r=texture2D(t,uv+q*k*3.).r;c.b=texture2D(t,uv-q*k*3.).b;}
      c+=(texture2D(b1,v).rgb*.35+texture2D(b2,v).rgb*.4+texture2D(b3,v).rgb*.45)*bloom+texture2D(ry,v).rgb;
      float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,sat-slow*.55);
      c=mix(c,1.-exp(-c*1.55),smoothstep(.8,1.8,max(c.r,max(c.g,c.b)))*.6);
      c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),.16);c*=1.-vig*smoothstep(.25,.95,dot(q,q)*2.);c=mix(c,vec3(.72,.8,1.)*(l+.08),slow*.22);
      c=mix(c,vec3(1.),fl);c=mix(c,fadeCol,fade);gl_FragColor=vec4(c,1.);}`, { t: { value: null }, b1: { value: null }, b2: { value: null }, b3: { value: null }, ry: { value: null }, px: { value: new THREE.Vector2() }, aa: { value: 1 }, bloom: { value: .5 }, vig: { value: .28 }, sat: { value: 1.08 }, fade: { value: 0 }, slow: { value: 0 }, fl: { value: 0 }, fadeCol: { value: hex('#000') } });
  Gfx.out = Gfx.mOut.uniforms; resizeGfx(); addEventListener('resize', resizeGfx);
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
}
function setShadowRange(s) { const c = Gfx.sun.shadow.camera; c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = 320; c.updateProjectionMatrix(); Gfx.shR = s; }
function resizeGfx() {
  const w = innerWidth, h = innerHeight, q = Gfx.q, pr = Math.min(devicePixelRatio || 1, [.75, 1.25, 1.5][q]) * (q === 2 ? 1 : Gfx.scale), W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)), r = Gfx.r;
  r.setPixelRatio(1); r.setSize(W, H, false); Gfx.cam.aspect = w / h; Gfx.cam.updateProjectionMatrix();
  for (const k in Gfx.rt || {}) Gfx.rt[k].dispose(); const mk = (d, s = 0) => new THREE.WebGLRenderTarget(Math.max(2, W / d | 0), Math.max(2, H / d | 0), { type: THREE.HalfFloatType, samples: s, depthBuffer: s > 0 || d === 1, generateMipmaps: false });
  Gfx.rt = { main: mk(1, q > 1 ? 4 : 0), a1: mk(2), b1: mk(2), a2: mk(6), b2: mk(6), a3: mk(16), b3: mk(16), rays: mk(6) }; Gfx.W = W; Gfx.H = H;
}
function fsPass(mat, target) { Gfx.fsq.material = mat; Gfx.r.setRenderTarget(target); Gfx.r.render(Gfx.fsScene, Gfx.fsCam); }
const _p = new V3();
function renderFrame(focus) {
  const { r, rt, cam, scene, sun, out } = Gfx, d = U.sunDir.value; r.info.reset();
  // shadow camera follows in texel steps so edges do not shimmer
  const tx = Gfx.shR * 2 / sun.shadow.mapSize.x, sd = _p.copy(d); if (sd.y < .2) sd.setY(.2).normalize();
  sun.target.position.set(Math.round(focus.x / tx / 8) * tx * 8, Math.round(focus.y / tx / 8) * tx * 8, Math.round(focus.z / tx / 8) * tx * 8); sun.position.copy(sun.target.position).addScaledVector(sd, 150);
  r.setRenderTarget(rt.main); r.clear(); r.render(scene, cam);
  const blur = (src, a, b, w, h) => { Gfx.mBlur.uniforms.t.value = src; Gfx.mBlur.uniforms.d.value.set(1 / w, 0); fsPass(Gfx.mBlur, a); Gfx.mBlur.uniforms.t.value = a.texture; Gfx.mBlur.uniforms.d.value.set(0, 1 / h); fsPass(Gfx.mBlur, b); };
  if (Gfx.q > 0) {
    Gfx.mBright.uniforms.t.value = rt.main.texture; Gfx.mBright.uniforms.px.value.set(.5 / rt.a1.width, .5 / rt.a1.height); fsPass(Gfx.mBright, rt.a1);
    blur(rt.a1.texture, rt.b1, rt.a1, rt.a1.width, rt.a1.height); blur(rt.a1.texture, rt.a2, rt.b2, rt.a2.width, rt.a2.height); blur(rt.b2.texture, rt.a3, rt.b3, rt.a3.width, rt.a3.height);
    _p.copy(cam.position).addScaledVector(d, 1000).project(cam); const vis = _p.z < 1 ? clamp(1.6 - Math.hypot(_p.x, _p.y)) : 0; Gfx.mRays.uniforms.s.value.set(_p.x * .5 + .5, _p.y * .5 + .5); Gfx.mRays.uniforms.a.value = vis * (1 - U.night.value * .7); Gfx.mRays.uniforms.t.value = rt.b2.texture; fsPass(Gfx.mRays, rt.rays);
  }
  out.px.value.set(1 / Gfx.W, 1 / Gfx.H); out.aa.value = Gfx.q === 2 ? 0 : 1; out.t.value = rt.main.texture; out.b1.value = rt.a1.texture; out.b2.value = rt.b2.texture; out.b3.value = rt.b3.texture; out.ry.value = rt.rays.texture; out.bloom.value = Gfx.q > 0 ? .38 + U.night.value * .5 : 0;
  fsPass(Gfx.mOut, null);
}

// ---- particles ---------------------------------------------------------------
const FX = { max: 2600, i: 0 };
function initFX(scene) {
  const n = FX.max, g = FX.g = new THREE.BufferGeometry(); FX.pos = new Float32Array(n * 3); FX.col = new Float32Array(n * 4); FX.siz = new Float32Array(n * 2); FX.p = Array.from({ length: n }, () => ({ life: 0 }));
  g.setAttribute('position', new THREE.BufferAttribute(FX.pos, 3)); g.setAttribute('c', new THREE.BufferAttribute(FX.col, 4)); g.setAttribute('s', new THREE.BufferAttribute(FX.siz, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { h: { value: 900 } },
    vertexShader: `attribute vec4 c;attribute vec2 s;varying vec4 vc;varying float k;uniform float h;void main(){vc=c;k=s.y;vec4 p=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(s.x*h/max(-p.z,.1),240.);if(s.x<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
    // kinds: 0 glow, 1 star, 2 petal, 3 smoke, 4 ring
    fragmentShader: `varying vec4 vc;varying float k;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p),a;float add=1.;
      if(k<.5){a=pow(max(1.-r,0.),1.6);}else if(k<1.5){float q=max(1.-r,0.);a=q*q*.6+max(0.,1.-abs(p.x)*9.)*q+max(0.,1.-abs(p.y)*9.)*q;}
      else if(k<2.5){vec2 q=mat2(.8,-.6,.6,.8)*p;a=step(length(q*vec2(1.,2.1)),.8);add=0.;}else if(k<3.5){a=smoothstep(1.,.2,r)*.6;add=0.;}else{a=smoothstep(.12,0.,abs(r-.82));}
      a*=vc.a;if(a<.004)discard;gl_FragColor=vec4(vc.rgb*a,a*(1.-add));}`
  });
  FX.m = m; const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 6; scene.add(pts);
}
const _c = new THREE.Color();
function spark(x, y, z, o = {}) {
  const p = FX.p[FX.i]; FX.i = (FX.i + 1) % FX.max; p.x = x; p.y = y; p.z = z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.g = o.g || 0; p.drag = o.drag || 0; p.life = p.max = o.life || 1; p.size = o.size || .2; p.grow = o.grow || 0; p.kind = o.kind || 0; _c.set(o.col || '#ffffff'); p.r = _c.r; p.gc = _c.g; p.b = _c.b; p.a = o.a ?? 1; p.amb = o.amb; return p;
}
function burst(pos, n, o = {}) { const sp = o.speed || 4; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), s = sp * (.35 + .65 * Math.random()); spark(pos.x + (o.r || 0) * q * Math.cos(a), pos.y + (o.r || 0) * u, pos.z + (o.r || 0) * q * Math.sin(a), { ...o, col: Array.isArray(o.col) ? pick(o.col) : o.col, vx: q * Math.cos(a) * s, vy: u * s * (o.flat ?? 1) + (o.up || 0), vz: q * Math.sin(a) * s, life: (o.life || .7) * (.6 + Math.random() * .7), size: (o.size || .22) * (.6 + Math.random() * .8) }); } }
const AMB = { 0: ['#fff6d8', '#ffd3e0', '#ffffff'], 1: ['#fff0b8', '#ffe08a'], 2: ['#ff9e5e', '#ffcf70', '#ff6f6f'], 3: ['#8ff4ff', '#b79cff', '#9dffcf'], 4: ['#ffe2a0', '#d9b8ff'] };
let ambT = 0;
function updateFX(dt, focus) {
  const live = World.liveliness, rg = regionAt(focus.x, focus.z, focus.y); ambT += dt * 34;
  while (ambT > 1) { ambT--; const a = Math.random() * 6.283, d = 3 + Math.random() * 20, petal = rg === 2 || (rg === 0 && Math.random() < .5); spark(focus.x + Math.cos(a) * d, focus.y + Math.random() * 9 - .5, focus.z + Math.sin(a) * d, { col: pick(AMB[rg]), life: 7, size: petal ? .1 : rg === 3 || rg === 4 ? .17 : .08, kind: petal ? 2 : 0, a: .9, amb: 1, vx: .5 + Math.random() * .8, vy: petal ? -.35 : .12, vz: Math.random() * .7 }); }
  FX.m.uniforms.h.value = Gfx.H / (2 * Math.tan(Gfx.cam.fov * Math.PI / 360));
  for (let i = 0; i < FX.max; i++) {
    const p = FX.p[i], a = i * 3, b = i * 4, c = i * 2; if (p.life <= 0) { FX.siz[c] = 0; continue; } p.life -= dt; const k = clamp(p.life / p.max);
    if (p.amb) { const m = .04 + live; p.x += p.vx * dt * m; p.y += p.vy * dt * m; p.z += p.vz * dt * m; }   // in a stopped hour, petals hang in the air
    else { const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy = p.vy * dr - p.g * dt; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    FX.pos[a] = p.x; FX.pos[a + 1] = p.y; FX.pos[a + 2] = p.z; FX.col[b] = p.r; FX.col[b + 1] = p.gc; FX.col[b + 2] = p.b; FX.col[b + 3] = p.a * (p.amb ? Math.min(1, (1 - k) * 5, k * 5) : Math.min(1, k * 2)); FX.siz[c] = Math.max(0, p.size + p.grow * (1 - k)) * 2; FX.siz[c + 1] = p.kind;
  }
  for (const k of ['position', 'c', 's']) FX.g.attributes[k].needsUpdate = true;
}
