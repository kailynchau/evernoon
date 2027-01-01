// Evernoon: terrain, sky, water, grass, trees, colliders and hour-walls.
'use strict';
const WORLD = { half: 640, seg: 400 };
WORLD.step = WORLD.half * 2 / WORLD.seg;
// The four nations sit around the island like the quarters of a clock face.
const REG = [
  { id: 0, key: 'aubade', name: 'Aubade', sub: 'The Dawn That Never Breaks', x: -280, z: 270 },
  { id: 1, key: 'zenithar', name: 'Zenithar', sub: 'The Noon Without Shadows', x: -280, z: -280 },
  { id: 2, key: 'vesperine', name: 'Vesperine', sub: 'The Long Goodbye', x: 280, z: -280 },
  { id: 3, key: 'nocthollow', name: 'Nocthollow', sub: 'One Minute to Midnight', x: 280, z: 270 },
  { id: 4, key: 'thirteenth', name: 'The Thirteenth Hour', sub: 'It Does Not Exist', x: 0, z: 0 }
];
// flats: [x, z, radius, height, falloff]
const FLATS = [
  [-280, 270, 112, -7, 15], [-280, 270, 62, 7, 9], [-378, 372, 15, 27, 9], [-412, 270, 13, 7, 10], [-148, 270, 13, 7, 10],
  [-280, -280, 72, 9, 22], [-430, -380, 30, 12, 16], [-400, -170, 16, 13, 12], [-170, -400, 16, 13, 12], [-160, -180, 15, 14, 12],
  [280, -280, 76, 4, 22], [420, -400, 24, 20, 16], [420, -190, 16, 11, 12], [160, -410, 16, 11, 12], [170, -170, 15, 13, 12],
  [280, 270, 70, 9, 22], [430, 380, 20, 14, 14], [180, 410, 18, 12, 14], [420, 180, 18, 12, 14], [170, 170, 15, 12, 12],
  [-430, 190, 14, 15, 12], [-210, 420, 15, 15, 12], [-160, 150, 15, 14, 12], [0, 0, 100, -12, 34]
];
// roads carry their own heights so they are always walkable: [x, z, height]
const ROADS = [
  [[-378, 372, 27], [-404, 358, 22], [-428, 332, 14], [-430, 300, 9], [-414, 272, 7]],
  [[-414, 268, 7], [-412, 215, 10], [-370, 150, 12], [-310, 70, 12], [-280, 0, 12], [-282, -70, 11], [-280, -205, 9], [-280, -230, 9]],
  [[-212, -280, 9], [-110, -262, 11], [0, -280, 12], [100, -268, 9], [205, -280, 4.2]],
  [[280, -204, 4.2], [292, -110, 9], [280, 0, 12], [268, 100, 10], [280, 198, 9]],
  [[210, 272, 9], [100, 262, 12], [0, 285, 12], [-90, 276, 10], [-148, 270, 7]],
  [[-318, -326, 9], [-370, -350, 10], [-410, -372, 12]],
  [[300, -332, 4.2], [340, -350, 5], [378, -372, 11], [408, -392, 20]]
];
const CANALS = [[[196, -312], [364, -312]], [[244, -204], [244, -312]], [[316, -204], [316, -312]]];
function segDist(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)); return [Math.hypot(px - ax - dx * t, pz - az - dz * t), t]; }
function roadAt(x, z) { let best = 1e9, h = 0; for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) { const a = r[i], b = r[i + 1]; const [d, t] = segDist(x, z, a[0], a[1], b[0], b[1]); if (d < best) { best = d; h = lerp(a[2], b[2], t); } } return [best, h]; }
function regionW(x, z, soft = 34) { const e = sstep(-soft, soft, x), s = sstep(-soft, soft, z); return [(1 - e) * s, (1 - e) * (1 - s), e * (1 - s), e * s]; }
const regionAt = (x, z, y = 0) => y > 88 ? 4 : x < 0 ? (z > 0 ? 0 : 1) : (z > 0 ? 3 : 2);

function rawHeight(x, z) {
  const r = Math.hypot(x, z), w = regionW(x, z, 60), n = fbm(x * .0042 + 3, z * .0042 + 8, 4), n2 = fbm(x * .013, z * .013, 3);
  const terr = v => { const s = 9, k = Math.floor(v / s), f = v / s - k; return (k + sstep(.32, .6, f)) * s; };
  const hA = terr(11 + n * 17 + n2 * 3) + n2 * 1.2;
  const mesa = sstep(.16, .24, fbm(x * .009 + 40, z * .009 + 4, 2));
  const hZ = 10 + n * 6 + ridged(x * .012 + z * .006, z * .009, 2) * 5 - 2 + mesa * (17 + n2 * 3);
  const hV = terr(9 + n * 15 + n2 * 3) * .85 + n2 * 1.6 + 1;
  const hN = 10 + n * 13 + Math.abs(n2) * 7 + sstep(.3, .36, fbm(x * .011 - 20, z * .011, 2)) * 12;
  let h = hA * w[0] + hZ * w[1] + hV * w[2] + hN * w[3];
  const rim = sstep(430, 500, r) * (1 - sstep(520, 590, r + n2 * 20));
  h += rim * sstep(165, 240, Math.hypot(x + 280, z - 270)) * (14 + 62 * Math.pow(ridged(x * .007, z * .007, 4), 2.2));
  h = lerp(h, -16, sstep(535, 612, r + n * 45));
  for (const [fx, fz, fr, fh, ff] of FLATS) { const big = fr > 90, d = Math.hypot(x - fx, z - fz) + (big ? n2 * 7 : 0); if (d < fr + ff) h = lerp(h, fh, 1 - sstep(fr, fr + ff, d)); }
  const [rd, rh] = roadAt(x, z); if (rd < 15) { const lake = Math.hypot(x + 280, z - 270); if (lake > 124 || rh > 8) h = lerp(h, rh, 1 - sstep(4, 15, rd)); }
  for (const [a, b] of CANALS) { const [d] = segDist(x, z, a[0], a[1], b[0], b[1]); if (d < 9) h = lerp(h, -3, 1 - sstep(4.5, 8, d)); }
  return h;
}
const HN = WORLD.seg + 1, heights = new Float32Array(HN * HN);
const gridPos = i => -WORLD.half + i * WORLD.step;
function heightAt(x, z) { // matches the triangles that are drawn
  const gx = clamp((x + WORLD.half) / WORLD.step, 0, WORLD.seg - .001), gz = clamp((z + WORLD.half) / WORLD.step, 0, WORLD.seg - .001), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
  const a = heights[j * HN + i], b = heights[j * HN + i + 1], c = heights[(j + 1) * HN + i], d = heights[(j + 1) * HN + i + 1];
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
function normalAt(x, z, e = 1.6) { return new V3(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); }

// ---- colliders ----------------------------------------------------------
const COL = { cells: new Map(), all: [] };
function addCol(c) { // {t:'b',x,z,hx,hz,rot,y0,y1} or {t:'c',x,z,r,y0,y1}
  const R = c.t === 'c' ? c.r : Math.hypot(c.hx, c.hz); c.R = R; c.cos = Math.cos(c.rot || 0); c.sin = Math.sin(c.rot || 0); COL.all.push(c);
  for (let i = Math.floor((c.x - R - 1) / 16); i <= Math.floor((c.x + R + 1) / 16); i++)for (let j = Math.floor((c.z - R - 1) / 16); j <= Math.floor((c.z + R + 1) / 16); j++) { const k = i * 4096 + j; (COL.cells.get(k) || COL.cells.set(k, []).get(k)).push(c); }
  return c;
}
const colsNear = (x, z) => COL.cells.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)) || [];
function colLocal(c, x, z) { const dx = x - c.x, dz = z - c.z; return [dx * c.cos - dz * c.sin, dx * c.sin + dz * c.cos]; }
function insideCol(c, x, z, pad = 0) { if (c.off) return false; if (c.t === 'c') return Math.hypot(x - c.x, z - c.z) < c.r + pad; const [a, b] = colLocal(c, x, z); return Math.abs(a) < c.hx + pad && Math.abs(b) < c.hz + pad; }
function groundAt(x, z, y) { // highest surface the feet can rest on
  let g = heightAt(x, z); for (const c of colsNear(x, z)) if (c.y1 > g && c.y1 <= y + .65 && insideCol(c, x, z, .1)) g = c.y1; return g;
}
function pushOut(p, r, h = 1.5) { // slides p out of walls; returns the last wall touched
  let hit = null;
  for (const c of colsNear(p.x, p.z)) {
    if (c.off || p.y > c.y1 - .6 || p.y + h < c.y0) continue;
    if (c.t === 'c') { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || .001; if (d < c.r + r) { const k = (c.r + r) / d; p.x = c.x + dx * k; p.z = c.z + dz * k; hit = c; } }
    else {
      const [a, b] = colLocal(c, p.x, p.z), ox = c.hx + r - Math.abs(a), oz = c.hz + r - Math.abs(b);
      if (ox > 0 && oz > 0) { let na = a, nb = b; if (ox < oz) na = Math.sign(a || 1) * (c.hx + r); else nb = Math.sign(b || 1) * (c.hz + r); p.x = c.x + na * c.cos + nb * c.sin; p.z = c.z - na * c.sin + nb * c.cos; hit = c; }
    }
  } return hit;
}

// ---- hour-walls: closed until the clock before them runs --------------------
const WALLS = [
  { key: 'w', axis: 'z', sign: -1, open: false, name: 'noon' },   // Aubade | Zenithar
  { key: 'n', axis: 'x', sign: -1, open: false, name: 'sunset' },   // Zenithar | Vesperine
  { key: 'e', axis: 'z', sign: 1, open: false, name: 'midnight' },   // Vesperine | Nocthollow
  { key: 's', axis: 'x', sign: 1, open: false, name: 'dawn' }      // Nocthollow | Aubade
];
function wallBlock(ox, oz, p) { // returns the wall that stops a move from (ox,oz) to p
  for (const w of WALLS) {
    if (w.open) continue; const along = w.axis === 'z' ? p.x : p.z, a = w.axis === 'z' ? oz : ox, b = w.axis === 'z' ? p.z : p.x;
    if (Math.sign(along) === w.sign || Math.abs(along) < .5) { const s = a >= 0 ? 1 : -1; if (b * s < 1.2) { if (w.axis === 'z') p.z = 1.2 * s; else p.x = 1.2 * s; return w; } }
  } return null;
}

// ---- time-of-day looks ----------------------------------------------------
const SKY = {
  dawn: { top: '#8d86c4', mid: '#dfb0c9', hor: '#ffe7b4', sun: '#fff0cc', shade: '#a29fd2', fog: '#e0c0d6', fogSun: '#ffeab6', cl: '#ffeb9c', cd: '#c79fc6', dir: [.93, .33, -.16], den: .00165, night: 0, star: 0, cloud: .62, shadow: 1 },
  morning: { top: '#4b9fe8', mid: '#9bd4f5', hor: '#f3fbe9', sun: '#fff6e0', shade: '#8ca5d8', fog: '#bfe0f2', fogSun: '#fff6d4', cl: '#ffffff', cd: '#a9c3e6', dir: [.62, .72, -.1], den: .0013, night: 0, star: 0, cloud: .55, shadow: 1 },
  noon: { top: '#2e8fe4', mid: '#86c9f0', hor: '#fff0c4', sun: '#fff4d2', shade: '#d8c6b8', fog: '#f4dfb6', fogSun: '#fff3cc', cl: '#ffffff', cd: '#f0dcc0', dir: [.03, .999, .03], den: .0014, night: 0, star: 0, cloud: .42, shadow: 0 },
  after: { top: '#3d84cf', mid: '#a6cbe0', hor: '#ffdf9e', sun: '#ffe9ba', shade: '#a892b8', fog: '#f0d3a8', fogSun: '#ffe2a0', cl: '#fff3cf', cd: '#c9b0c4', dir: [-.66, .58, -.47], den: .0014, night: 0, star: 0, cloud: .45, shadow: 1 },
  sunset: { top: '#54539f', mid: '#e5848a', hor: '#ffc46a', sun: '#ffcf96', shade: '#8f7cb8', fog: '#e59c90', fogSun: '#ffce7c', cl: '#ffc07a', cd: '#9a6aa6', dir: [-.9, .24, -.36], den: .00165, night: .7, star: .12, cloud: .62, shadow: 1 },
  night: { top: '#1b2358', mid: '#3f478c', hor: '#8f7bb4', sun: '#b4c0f2', shade: '#5b62a8', fog: '#555a9c', fogSun: '#9a92cc', cl: '#8d90cc', cd: '#3c417f', dir: [-.5, .62, -.6], den: .0015, night: 1, star: .9, cloud: .5, shadow: 1 },
  midnight: { top: '#0c1444', mid: '#24408a', hor: '#4f9cba', sun: '#a5c8ff', shade: '#4b62ae', fog: '#32589a', fogSun: '#74b8d4', cl: '#6c9ccc', cd: '#22397a', dir: [.35, .78, .5], den: .0018, night: 1, star: 1, cloud: .5, shadow: 1 },
  last: { top: '#12081f', mid: '#3a1f4c', hor: '#c2604e', sun: '#e0a7a0', shade: '#6a5390', fog: '#5b3a62', fogSun: '#d07a60', cl: '#b5606a', cd: '#33204a', dir: [.35, .6, .5], den: .0017, night: 1, star: .12, cloud: .6, shadow: 1 },
  thirteenth: { top: '#2b1d57', mid: '#8a62b4', hor: '#ffdca6', sun: '#ffe9c4', shade: '#8f83cc', fog: '#9f7fc0', fogSun: '#ffe2ac', cl: '#ffd9a8', cd: '#7a5cab', dir: [-.3, .5, -.8], den: .0014, night: .8, star: .9, cloud: .6, shadow: 1 },
  tomorrow: { top: '#5a9fe0', mid: '#ffcdb8', hor: '#fff0b8', sun: '#fff2d0', shade: '#98a2dc', fog: '#f2d5d2', fogSun: '#fff0bc', cl: '#fff4c8', cd: '#d9aecb', dir: [.86, .42, -.28], den: .0012, night: 0, star: 0, cloud: .62, shadow: 1 }
};
const SKYC = {}; for (const k in SKY) { const s = SKY[k], o = SKYC[k] = { ...s }; for (const c of ['top', 'mid', 'hor', 'sun', 'shade', 'fog', 'fogSun', 'cl', 'cd']) o[c] = hex(s[c]); o.dir = new V3(...s.dir).normalize(); }
const skyUni = { cl: { value: hex('#fff') }, cd: { value: hex('#ccc') }, star: { value: 0 }, cloud: { value: .5 }, drift: { value: 0 }, aurora: { value: 0 } };
const World = { scene: null, skyOf: ['dawn', 'noon', 'sunset', 'midnight', 'thirteenth'], alive: [0, 0, 0, 0, 0], liveliness: 0, override: null, swayMats: [] };

// Cumulus are sculpted once from overlapping puffs; the texture stores their surface direction so any sun can light them.
function cloudTexture() {
  const W = 2048, H = 512, Z = new Float32Array(W * H).fill(-1e9), d = new Uint8Array(W * H * 4), r = rng(77), EL = .8; // H covers .8 rad of sky
  const puffAt = (cx, cy, rad, zc, base, top) => {
    const R = rad * 1.02, pxR = Math.ceil(R / (2 * Math.PI) * W), pyR = Math.ceil(R / EL * H), ix = Math.round(cx / (2 * Math.PI) * W), iy = Math.round(cy / EL * H);
    for (let y = -pyR; y <= pyR; y++) { const Y = iy + y; if (Y < 0 || Y >= H) continue; const ey = y / H * EL; for (let x = -pxR; x <= pxR; x++) {
      const ex = x / W * 2 * Math.PI, wob = 1 + .1 * noise2((cx + ex) * 46, (cy + ey) * 46) + .05 * noise2((cx + ex) * 110, (cy + ey) * 110), q = (ex * ex + ey * ey) / (rad * rad) * wob; if (q >= 1) continue;
      const X = ((ix + x) % W + W) % W, k = Y * W + X, nz = Math.sqrt(1 - q), z = zc + nz * rad; const a = clamp((1 - q) * 5) * sstep(base - .012, base + .02, cy + ey); const i = k * 4; if (a * 255 > d[i + 3]) d[i + 3] = a * 255;
      if (z > Z[k] && a > .25) { Z[k] = z; d[i] = (ex / rad * .5 + .5) * 255; d[i + 1] = (ey / rad * .5 + .5) * 255; d[i + 2] = clamp((cy + ey - base) / (top - base)) * 255; }
    } }
  };
  const cloud = (az, base, w, h, n) => { const L = []; for (let i = 0; i < n; i++) { const t = (r() + r()) - 1, hump = Math.pow(1 - t * t, .8) * (.7 + .5 * noise2(t * 3 + az * 9, az)), y = base + r() * h * hump * .85, rad = h * (.13 + .2 * r()) * (1 - .45 * Math.abs(t)) * (1.15 - .5 * (y - base) / h); L.push([az + t * w, y, rad, (r() - .5) * h * .5 - (y - base) * .35]); } for (const q of L) puffAt(q[0], q[1], q[2], q[3], base, base + h); };
  for (let i = 0; i < 26; i++) cloud(r() * 6.283, .015 + r() * .02, .12 + r() * .2, .05 + r() * .07, 36);
  for (let i = 0; i < 11; i++) cloud(i / 11 * 6.283 + r() * .35, .03 + r() * .03, .2 + r() * .2, .2 + r() * .24, 90);
  for (let i = 0; i < 7; i++) cloud(r() * 6.283, .4 + r() * .16, .1 + r() * .1, .05 + r() * .05, 30);
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function makeSky(scene) {
  skyUni.ct = { value: cloudTexture() };
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: Object.assign({}, U, skyUni),
    vertexShader: `varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `varying vec3 d;uniform vec3 skyTop,skyMid,skyHor,cl,cd;uniform float star,cloud,drift,aurora;uniform sampler2D ct;${GLSL_NOISE}${GLSL_FOG}
      void main(){
        vec3 v=normalize(d);float y=max(v.y,0.);
        vec3 c=mix(skyHor,skyMid,smoothstep(0.,.2,y));c=mix(c,skyTop,smoothstep(.12,.62,y));
        float s=max(dot(v,sunDir),0.);
        c=mix(c,fogSun,pow(s,4.)*.45*(1.-night*.5));
        if(star>.01){
          vec3 q=v*130.;vec3 iq=floor(q);float h=h31(iq);float r=length(fract(q)-.5);
          float st=step(.985,h)*smoothstep(.42,.0,r)*(.55+.45*sin(time*(1.+h*2.)+h*90.));
          float band=pow(vn3(v*5.+2.)*vn3(v*11.),1.3)*smoothstep(.55,0.,abs(dot(v,normalize(vec3(.5,.45,-.7)))));
          c+=(st*1.5+band*vec3(.5,.45,.75)*.8)*star*smoothstep(0.,.25,v.y);
        }
        if(aurora>.01){float a=atan(v.z,v.x);float f=vn(vec2(a*5.+sin(time*.05),time*.04));float yy=v.y-.22-f*.25;
          c+=mix(vec3(.15,.95,.75),vec3(.55,.35,1.),clamp(yy*3.,0.,1.))*smoothstep(0.,.03,yy)*exp(-yy*6.)*(.35+.4*vn(vec2(a*42.,time*.3)))*aurora;}
        float disc=smoothstep(.9994,.9997,s),moon=night;
        if(moon>.85){ disc=smoothstep(.9985,.9988,s);c=mix(c,vec3(.95,.97,1.)*(.9+.1*vn(v.xy*80.)),disc);c+=pow(s,300.)*.35*vec3(.7,.8,1.); }
        else {c+=disc*vec3(1.,.95,.8);c+=pow(s,160.)*.55*sunCol+pow(s,24.)*.16*sunCol;}
        vec2 hp=v.xz/(v.y+.22);float hi=smoothstep(.52,.95,vn(hp*vec2(1.1,2.9)+drift*2.)*.65+vn(hp*vec2(2.7,8.)+drift*2.)*.35)*smoothstep(.12,.45,v.y);
        c=mix(c,mix(cl,skyMid,.35),hi*.42*(1.-night*.5));
        float el=asin(clamp(v.y,-1.,1.)),az=atan(v.z,v.x);
        if(el>0.&&el<.79){
          vec2 cu=vec2(az/6.28318+drift*.08,el/.8);cu+=(vec2(vn(vec2(az*40.,el*40.)),vn(vec2(az*40.+9.,el*40.)))-.5)*vec2(.0016,.005);
          vec4 t=textureLod(ct,cu,0.);vec2 n=t.rg*2.-1.;float sAz=atan(sunDir.z,sunDir.x),sEl=asin(sunDir.y);float da=mod(sAz-az+3.14159,6.28318)-3.14159;
          vec3 L=normalize(vec3(clamp(da,-1.2,1.2),clamp(sEl-el,-.2,1.)+.45,.28));
          float l=dot(vec3(n,sqrt(max(1.-dot(n,n),0.))),L)*.62+t.b*.55+(vn(vec2(az*60.,el*60.))-.5)*.12;
          l=smoothstep(.34,.52,l)*.62+smoothstep(.5,.86,l)*.38;
          vec3 cc=mix(cd,cl,l);cc+=pow(s,6.)*.22*fogSun*(1.-night);cc=mix(cc,mix(skyHor,skyMid,.5),smoothstep(.16,.0,el)*.5);
          c=mix(c,cc,smoothstep(.15,.75,t.a)*mix(.55,.97,smoothstep(0.,.5,cloud)));
        }
        vec3 fc=mix(fogCol,fogSun,pow(s,5.)*.85);c=mix(c,fc,smoothstep(.05,.0,v.y));
        gl_FragColor=vec4(c,1.);
      }`
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); s.frustumCulled = false; s.renderOrder = 1; scene.add(s);
}

// ---- terrain -----------------------------------------------------------------
const PAL = [
  { g1: '#a5dc62', g2: '#62b45c', rock: '#aaa098', dirt: '#dcbc80' }, { g1: '#f0d08c', g2: '#e2b56c', rock: '#d59c66', dirt: '#f5dfab' },
  { g1: '#dcc064', g2: '#bd9350', rock: '#96838c', dirt: '#d8ab7c' }, { g1: '#4f9f9e', g2: '#3c6c9c', rock: '#625f98', dirt: '#8d84b8' }
].map(p => ({ g1: hex(p.g1), g2: hex(p.g2), rock: hex(p.rock), dirt: hex(p.dirt) }));
let mapTexH, mapTexC; const grassDen = new Float32Array(HN * HN);
function makeTerrain(scene) {
  for (let j = 0; j < HN; j++)for (let i = 0; i < HN; i++)heights[j * HN + i] = rawHeight(gridPos(i), gridPos(j));
  const colr = new Float32Array(HN * HN * 3), rock = new Float32Array(HN * HN * 3), nor = new Float32Array(HN * HN * 3);
  const half = new Uint16Array(HN * HN * 4), rgba = new Uint8Array(HN * HN * 4), A = new THREE.Color(), B = new THREE.Color();
  for (let j = 0; j < HN; j++)for (let i = 0; i < HN; i++) {
    const k = j * HN + i, x = gridPos(i), z = gridPos(j), h = heights[k], w = regionW(x, z, 26 + 10 * noise2(x * .05, z * .05));
    const l = heights[j * HN + Math.max(0, i - 1)], r = heights[j * HN + Math.min(HN - 1, i + 1)], u = heights[Math.max(0, j - 1) * HN + i], d = heights[Math.min(HN - 1, j + 1) * HN + i];
    const nx = l - r, nz = u - d, ny = 2 * WORLD.step, nl = Math.hypot(nx, ny, nz); nor[k * 3] = nx / nl; nor[k * 3 + 1] = ny / nl; nor[k * 3 + 2] = nz / nl;
    const n = clamp(fbm(x * .018 + 5, z * .018, 3) * 1.1 + .5), [rd] = roadAt(x, z);
    let dirt = 1 - sstep(2.4, 5, rd + noise2(x * .3, z * .3) * 1.1);
    const lakeD = Math.hypot(x + 280, z - 270); if (lakeD < 124) dirt = 0;
    for (const c of REG) if (c.id < 4) { const q = Math.hypot(x - c.x, z - c.z); dirt = Math.max(dirt, (1 - sstep(c.id === 0 ? 50 : 50, c.id === 0 ? 55 : 62, q)) * .92); }
    A.setRGB(0, 0, 0); B.setRGB(0, 0, 0); let R = [0, 0, 0];
    for (let q = 0; q < 4; q++) { const P = PAL[q], a = P.g1.clone().lerp(P.g2, n).lerp(P.dirt, dirt); A.r += a.r * w[q]; A.g += a.g * w[q]; A.b += a.b * w[q]; R[0] += P.rock.r * w[q]; R[1] += P.rock.g * w[q]; R[2] += P.rock.b * w[q]; }
    colr.set([A.r, A.g, A.b], k * 3); rock.set(R, k * 3);
    const gd = (w[0] + w[1] * .12 + w[2] * .95 + w[3] * .9) * (1 - dirt) * sstep(.78, .9, nor[k * 3 + 1]) * sstep(1.6, 2.6, h) * (REG.some(c => c.id < 4 && Math.hypot(x - c.x, z - c.z) < 57) ? 0 : 1); grassDen[k] = gd;
    half[k * 4] = THREE.DataUtils.toHalfFloat(h); half[k * 4 + 1] = THREE.DataUtils.toHalfFloat(nor[k * 3]); half[k * 4 + 2] = THREE.DataUtils.toHalfFloat(nor[k * 3 + 2]); half[k * 4 + 3] = THREE.DataUtils.toHalfFloat(w[3]);
    rgba.set([A.r * 255, A.g * 255, A.b * 255, gd * 255], k * 4);
  }
  World.colr = colr;
  mapTexH = new THREE.DataTexture(half, HN, HN, THREE.RGBAFormat, THREE.HalfFloatType); mapTexC = new THREE.DataTexture(rgba, HN, HN, THREE.RGBAFormat);
  for (const t of [mapTexH, mapTexC]) { t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
  const mat = toonMat({ terrain: true }), C = 50;
  for (let cj = 0; cj < WORLD.seg; cj += C)for (let ci = 0; ci < WORLD.seg; ci += C) {
    const N = C + 1, p = [], n = [], c = [], m = [], uv = [], id = []; let top = -99;
    for (let j = 0; j < N; j++)for (let i = 0; i < N; i++) {
      const k = (cj + j) * HN + ci + i; top = Math.max(top, heights[k]); p.push(gridPos(ci + i), heights[k], gridPos(cj + j)); n.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]); c.push(colr[k * 3], colr[k * 3 + 1], colr[k * 3 + 2]); uv.push(rock[k * 3], rock[k * 3 + 1]); m.push(rock[k * 3 + 2]);
      if (i < C && j < C) { const a = j * N + i; id.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
    }
    if (top < -9) continue;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('mt', new THREE.Float32BufferAttribute(m, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id);
    const me = new THREE.Mesh(g, mat); me.receiveShadow = true; me.castShadow = true; scene.add(me);
  }
  // far painted mountains beyond the sea
  const g = new GB();
  for (let q = 0; q < 2; q++) {
    const R = 1250 + q * 420, seg = 420, pos = [], id = [];
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, e = i % seg, hh = 40 + q * 70 + Math.pow(ridged(e * .042 + q * 30, q * 9, 5), 3) * (330 + q * 130) * sstep(-.35, .3, noise2(Math.cos(a) * 2 + q * 5, Math.sin(a) * 2)); pos.push(Math.cos(a) * R, -20, Math.sin(a) * R, Math.cos(a) * (R + 30), hh, Math.sin(a) * (R + 30)); if (i < seg) { const k = i * 2; id.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(id); geo.computeVertexNormals(); g.col(q ? '#9aa4d8' : '#8794c8').add(geo);
  }
  const far = g.mesh(new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: Object.assign({}, U),
    vertexShader: `varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 w;uniform vec3 skyTop,skyMid;${GLSL_FOG}void main(){vec3 v=normalize(w-cameraPosition);float R=length(w.xz);vec3 c=mix(skyTop,skyMid,.25+.35*smoothstep(1250.,1700.,R));float s=pow(max(dot(v,sunDir),0.),5.);vec3 f=mix(fogCol,fogSun,s*.85);gl_FragColor=vec4(mix(f,c,smoothstep(-10.,170.,w.y)*.8),1.);}`
  }), false); far.frustumCulled = false; far.receiveShadow = false; scene.add(far);
}

// ---- water ------------------------------------------------------------------------
function makeWater(scene) {
  const m = new THREE.ShaderMaterial({
    transparent: true, uniforms: Object.assign({ hmap: { value: mapTexH }, hw: { value: WORLD.half }, flow: { value: 0 } }, U, skyUni),
    vertexShader: `varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 w;uniform sampler2D hmap;uniform float hw;uniform float flow;uniform vec3 skyTop,skyMid,skyHor,cl;${GLSL_NOISE}${GLSL_FOG}
      float wv(vec2 p){return vn(p*.32+flow*.35)+.5*vn(p*.9-flow*vec2(.5,.3))+.25*vn(p*2.3+flow*.8);}
      void main(){
        vec2 uv=(w.xz+hw)/(2.*hw);float H=-16.;if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.)H=texture2D(hmap,uv).r;
        float dep=max(w.y-H,0.);vec3 V=normalize(cameraPosition-w);float dist=length(cameraPosition-w);
        vec2 e=vec2(.35,0);float a=wv(w.xz);vec2 g=vec2(wv(w.xz+e.xy)-a,wv(w.xz+e.yx)-a)/e.x;
        vec3 N=normalize(vec3(-g.x*.34,1.,-g.y*.34)*vec3(1./(1.+dist*.006),1.,1./(1.+dist*.006)));
        float fr=pow(1.-max(dot(N,V),0.),4.);vec3 R=reflect(-V,N);R.y=abs(R.y);
        vec3 sky=mix(skyHor,skyMid,smoothstep(0.,.22,R.y));sky=mix(sky,skyTop,smoothstep(.15,.7,R.y));
        vec3 deep=mix(vec3(.16,.42,.66),skyTop*.62,.45)*mix(1.,.6,night),shal=mix(vec3(.45,.86,.84),skyMid,.3)*mix(1.,.55,night);
        vec3 c=mix(shal,deep,smoothstep(.2,6.5,dep));c=mix(c,sky,clamp(.16+fr*.85,0.,.92));
        float band=smoothstep(.72,.95,vn(w.xz*.55+g*.8+flow*.2)+.12*a);c+=band*.10*cl;
        vec3 h=normalize(V+sunDir);float sp=pow(max(dot(N,h),0.),260.);vec2 tc=w.xz*2.6+g*.5,ti=floor(tc),tf=fract(tc)-.5;float th=h21(ti);tf-=(vec2(h21(ti+7.3),h21(ti+3.1))-.5)*.5;float tw=step(.72,th)*pow(max(0.,sin(flow*(2.+th*3.)+th*40.)),6.)*smoothstep(.24,.0,length(tf*vec2(1.,1.)))*smoothstep(70.,25.,dist);
        c+=(sp*1.5+pow(max(dot(N,h),0.),30.)*tw*1.1)*sunCol;
        float fo=vn(w.xz*1.4+flow*.4);float edge=smoothstep(1.05+.45*sin(flow*.9+w.x*.1),.0,dep+fo*.55);float line=smoothstep(.07,.0,abs(dep-1.5-.35*sin(flow*.8+w.z*.08)-fo*.55))*.6;
        float foam=max(smoothstep(.25,.5,edge),line);c=mix(c,mix(vec3(1.),sunCol,.4)*mix(1.,.7,night),foam*.85);
        float al=mix(.62,.96,smoothstep(0.,3.5,dep));al=max(al,foam);
        gl_FragColor=vec4(applyFog(c,w),al*smoothstep(0.,.07,dep));
      }`
  });
  World.water = m; const p = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200), m); p.rotation.x = -Math.PI / 2; p.position.y = 0; p.renderOrder = 2; scene.add(p);
}

// ---- grass: one patch that follows the camera and reads the terrain ---------------
function makeGrass(scene, count = 60000) {
  const S = 80, g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.36, .5, 0, .36, .5, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const r = rng(4), off = new Float32Array(count * 4); for (let i = 0; i < count; i++)off.set([r() * S, r() * S, r(), r()], i * 4);
  g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
  const uni = Object.assign({ hmap: { value: mapTexH }, cmap: { value: mapTexC }, hw: { value: WORLD.half }, S: { value: S }, ctr: { value: new THREE.Vector2() } }, U);
  const head = `attribute vec4 off;uniform sampler2D hmap,cmap;uniform float hw,S,wind;uniform vec2 ctr;uniform vec3 playerPos;${GLSL_NOISE}`;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: uni,
    vertexShader: `${head}uniform float time;varying vec3 c,w;varying float k;varying float lit;
      void main(){
        vec2 p=mod(off.xy-ctr,S)-S*.5+ctr;vec2 uv=(p+hw)/(2.*hw)*(${WORLD.seg}./${HN}.)+.5/${HN}.;
        vec4 H=texture2D(hmap,uv),C=texture2D(cmap,uv);float d=distance(p,ctr)/(S*.5);
        float den=C.a*(.45+.75*vn(p*.09));float sc=step(off.z,den)*smoothstep(1.,.72,d);
        float h=(.34+.42*off.w)*sc*(.75+.6*vn(p*.13+4.));float a=off.z*41.+off.w*17.;k=position.y;
        vec3 q=vec3(cos(a)*position.x,0.,sin(a)*position.x)*.13*(.6+sc*.4)*sc;
        float gust=vn(p*.07+time*.55*wind);float sway=(sin(time*2.2*wind+p.x*.5+p.y*.3)*.1+gust*.42)*wind+.1*(off.w-.5);
        q.xz+=vec2(.8,.45)*sway*k*k*h*1.6+vec2(cos(a*1.7),sin(a*1.7))*k*k*h*.35;
        vec2 away=p-playerPos.xz;float pd=length(away);q.xz+=normalize(away+.001)*smoothstep(1.1,0.,pd)*k*.5*step(abs(playerPos.y-H.r),1.5);
        q.y=k*h*(1.-.45*smoothstep(1.,0.,pd)*step(abs(playerPos.y-H.r),1.5));
        w=vec3(p.x,H.r-.03,p.y)+q;c=C.rgb;vec3 nn=normalize(vec3(H.g,1.,H.b));lit=.5+.5*gust;
        c*=mix(.93,1.1,off.w*k);c=mix(c,c*vec3(.72,1.35,1.5)+vec3(.0,.1,.14),H.a*k*k*step(.72,off.z/max(den,.01)));
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);if(sc<.01)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `varying vec3 c,w;varying float k,lit;${GLSL_FOG}void main(){vec3 a=c*mix(.9,1.16,k);vec3 l=mix(shadeCol,sunCol,mix(.66,1.,k)*(.88+.18*lit));gl_FragColor=vec4(applyFog(a*l,w),1.);}`
  });
  World.grass = new THREE.Mesh(g, m); World.grass.frustumCulled = false; scene.add(World.grass);
  // flowers
  const fc = 1500, fg = new THREE.InstancedBufferGeometry(), fo = new Float32Array(fc * 4); for (let i = 0; i < fc; i++) fo.set([r() * S, r() * S, r(), r()], i * 4);
  const pl = new THREE.PlaneGeometry(1, 1); fg.setIndex(pl.index); fg.setAttribute('position', pl.attributes.position); fg.setAttribute('uv', pl.attributes.uv); fg.setAttribute('off', new THREE.InstancedBufferAttribute(fo, 4)); fg.instanceCount = fc;
  const tex = canvasTex(128, 128, (x) => { x.translate(64, 64); x.fillStyle = '#4d9a4a'; x.fillRect(-2, 0, 4, 64); x.beginPath(); x.ellipse(12, 40, 14, 5, -.5, 0, 7); x.fill(); x.translate(0, -18); for (let i = 0; i < 9; i++) { x.rotate(Math.PI * 2 / 9); x.fillStyle = i % 2 ? '#ffffff' : '#f1edf6'; x.beginPath(); x.ellipse(0, -24, 9, 20, 0, 0, 7); x.fill(); } x.fillStyle = '#ffc93c'; x.beginPath(); x.arc(0, 0, 12, 0, 7); x.fill(); });
  const fm = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: Object.assign({ map: { value: tex } }, uni),
    vertexShader: `${head}uniform float time;varying vec3 tn,w;varying vec2 vv;void main(){vv=uv;vec2 p=mod(off.xy-ctr,S)-S*.5+ctr;vec2 u=(p+hw)/(2.*hw)*(${WORLD.seg}./${HN}.)+.5/${HN}.;vec4 H=texture2D(hmap,u);float den=texture2D(cmap,u).a;
      float patchy=smoothstep(.56,.7,vn(p*.06+9.));float s=step(off.z,den*patchy)*(.42+.22*off.w)*smoothstep(.5,.4,distance(p,ctr)/S);
      vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);w=vec3(p.x,H.r+s*.5,p.y)+(rt*position.x+vec3(0,1,0)*position.y)*s;w.x+=sin(time*1.6*wind+p.x)*.06*uv.y*wind;
      float q=vn(p*.05);tn=q<.42?vec3(1.):q<.56?vec3(1.,.82,.5):vec3(.82,.78,1.);tn=mix(tn,vec3(.5,1.,1.),H.a);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);if(s<.01)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader: `uniform sampler2D map;varying vec3 tn,w;varying vec2 vv;${GLSL_FOG}void main(){vec4 t=texture2D(map,vv);if(t.a<.5)discard;gl_FragColor=vec4(applyFog(t.rgb*tn*mix(shadeCol,sunCol,.85),w),1.);}`
  });
  const fl = new THREE.Mesh(fg, fm); fl.frustumCulled = false; scene.add(fl); World.flowers = fl; World.grassU = uni;
}

// ---- trees & rocks ------------------------------------------------------------------
function leafTexture() {
  return canvasTex(256, 256, (x) => {
    const r = rng(7); for (let i = 0; i < 150; i++) { const a = r() * 7, d = Math.pow(r(), .6) * 92, v = Math.floor(95 + r() * 155); x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(r() * 7); x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.moveTo(0, -17); x.quadraticCurveTo(13, -3, 0, 17); x.quadraticCurveTo(-13, -3, 0, -17); x.fill(); x.restore(); }
  });
}
function canopy(blobs, cards, size, seed, c1, c2) { // leaf cards on blobs; normals point out of the blob so light wraps softly
  const r = rng(seed), p = [], n = [], uv = [], c = [], m = [], id = [], A = hex(c1), B = hex(c2); let ymin = 1e9, ymax = -1e9; for (const b of blobs) { ymin = Math.min(ymin, b[1] - b[3]); ymax = Math.max(ymax, b[1] + b[3]); }
  const mid = (ymin + ymax) / 2;
  for (const b of blobs) for (let i = 0; i < cards; i++) {
    const u = r() * 2 - 1, a = r() * 7, q = Math.sqrt(1 - u * u), d = new V3(q * Math.cos(a), u, q * Math.sin(a)), ce = new V3(b[0], b[1], b[2]).addScaledVector(d, b[3] * (.62 + .34 * r()));
    const nn = d.clone().multiplyScalar(.75).add(new V3(ce.x * .12, (ce.y - mid) * .16, ce.z * .12)).normalize();
    const f = d.clone().add(new V3(r() - .5, r() - .5, r() - .5).multiplyScalar(1.3)).normalize(), X = new V3().crossVectors(f, new V3(0, 1, .01)).normalize(), Y = new V3().crossVectors(X, f), s = size * (.75 + .5 * r()), k = p.length / 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(ce.x + (X.x * sx + Y.x * sy) * s, ce.y + (X.y * sx + Y.y * sy) * s, ce.z + (X.z * sx + Y.z * sy) * s); n.push(nn.x, nn.y, nn.z); uv.push(sx * .5 + .5, sy * .5 + .5); const h = clamp((ce.y - ymin) / (ymax - ymin)); c.push(lerp(B.r, A.r, h), lerp(B.g, A.g, h), lerp(B.b, A.b, h)); m.push(0); }
    id.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('mt', new THREE.Float32BufferAttribute(m, 1)); g.setIndex(id); return g;
}
function lodBlob(blobs, c1, c2, seed) { const g = new GB().col(c2, 0, c1); for (const b0 of blobs) { const b = blobs.length > 3 || b0[1] > 2 ? [b0[0], b0[1], b0[2], b0[3] * 1.14] : b0; g.push().t(b[0], b[1], b[2]); const s = new THREE.IcosahedronGeometry(b[3] * .98, 1); const P = s.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 + .16 * noise2(P.getX(i) * 2 + seed, P.getY(i) * 2 + P.getZ(i) * 2); P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k); } g.add(s); g.pop(); } return g.geo(); }
const TREES = {};
function treeDefs() {
  const oakB = [[0, 5.3, 0, 2.2], [1.7, 4.5, .5, 1.5], [-1.6, 4.4, -.4, 1.5], [.2, 4.3, 1.6, 1.4], [-.2, 4.6, -1.6, 1.4], [0, 6.7, 0, 1.3]];
  const trunk = (c, h, r, lean = .2) => new GB().col(c, 3).tube([[0, -.6, 0, r * 1.7], [0, .5, 0, r * 1.05], [lean, h * .55, 0, r * .8], [0, h, lean, r * .45]], 7).tube([[lean * .8, h * .5, 0, r * .5], [1.1, h * .82, .3, r * .2]], 5).tube([[lean * .8, h * .55, 0, r * .45], [-1, h * .85, -.3, r * .2]], 5);
  TREES.oak = { leaf: canopy(oakB, 30, .88, 1, '#8fdc55', '#3fa070'), lod: lodBlob(oakB.slice(0, 3), '#86d055', '#45a06c', 3), trunk: trunk('#8a6248', 4.6, .3).geo(), r: .45 };
  const mapB = [[0, 5.6, 0, 2], [2, 4.9, .6, 1.5], [-1.9, 5.1, -.6, 1.5], [.4, 4.9, 1.8, 1.3], [-.4, 6.9, -.7, 1.4]];
  TREES.maple = { leaf: canopy(mapB, 32, .84, 2, '#ff9a4c', '#d8475a'), lod: lodBlob([mapB[0], mapB[1], mapB[2], mapB[4]], '#ff964c', '#d24d5c', 5), trunk: trunk('#5d4450', 5, .3, .5).geo(), r: .45 };
  TREES.gold = { leaf: canopy(mapB, 32, .84, 12, '#ffd75e', '#e8923e'), lod: lodBlob([mapB[0], mapB[1], mapB[2], mapB[4]], '#fcd05c', '#e29243', 5), trunk: trunk('#5d4450', 5, .3, .4).geo(), r: .45 };
  const gloB = [[0, 6.6, 0, 2.3], [2.2, 5.8, .4, 1.5], [-2.1, 6, -.3, 1.6], [.2, 5.5, 2, 1.3], [.1, 8.2, 0, 1.4]];
  TREES.glow = { leaf: canopy(gloB, 32, .9, 3, '#7ff2ec', '#4b57c4'), lod: lodBlob([gloB[0], gloB[1], gloB[2], gloB[4]], '#74dee0', '#4a58bc', 7), trunk: trunk('#3a3566', 6, .36, .4).geo(), r: .5, glow: .35 };
  const pine = new GB().col('#7a5844', 3).cyl(.28, .2, 2.2, 0, -.5); for (let i = 0; i < 4; i++) { pine.col(['#2f8a6c', '#379874', '#45a878', '#5cba7e'][i], 0); pine.push().ry(i * .5); pine.cone(2.1 - i * .42, 2.7, 0, 1.3 + i * 1.55, 0, 9); pine.pop(); }
  TREES.pine = { solid: pine.geo(), r: .4 };
  const palm = new GB().col('#b98d5e', 3).tube([[0, -.5, 0, .34], [.25, 2.5, 0, .24], [.8, 5, 0, .19], [1.4, 6.6, 0, .16]], 7); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, L = 2.9; palm.col(i % 2 ? '#7fbf58' : '#5fa857', 0, '#a8d566').push().t(1.4, 6.5, 0).ry(a); palm.tube([[0, 0, 0, .12], [L * .35, .75, 0, .42], [L * .7, .45, 0, .36], [L, -.7, 0, .03]], 4, .12, [0, 1, 0]); palm.pop(); } palm.col('#a5673c').sph(.24, 1.4, 6.25, .2).sph(.24, 1.55, 6.25, -.15);
  TREES.palm = { solid: palm.geo(), r: .32 };
  const cac = new GB().col('#6fa965', 0, '#93c470').tube([[0, -.3, 0, .32], [0, 1, 0, .38], [0, 2.9, 0, .34], [0, 3.25, 0, .05]], 8).tube([[0, 1.2, 0, .2], [.85, 1.3, 0, .22], [.95, 2.2, 0, .2], [.95, 2.5, 0, .04]], 7).tube([[0, 1.6, 0, .18], [-.75, 1.75, 0, .2], [-.8, 2.6, 0, .18], [-.8, 2.85, 0, .04]], 7).col('#ff8fa6').sph(.14, 0, 3.3, 0);
  TREES.cactus = { solid: cac.geo(), r: .42 };
  const mush = (c1, c2) => new GB().col('#c9c4ee', 0, '#9f9ae0').tube([[0, -.5, 0, .62], [.15, 1.5, 0, .4], [0, 4.2, 0, .34]], 9).col(c2, 0, c1).push().t(0, 3.7, 0).slathe([[.3, .25], [1.5, 0], [2.5, .12], [2.35, .9], [1.5, 1.75], [.02, 2.1]].map(p => p), 20).pop().col('#f4feff', 6).sph(.22, 1.2, 5.35, .7, 1, .5, 1).sph(.28, -.9, 5.55, .5, 1, .5, 1).sph(.2, .2, 5.5, -1.2, 1, .5, 1).sph(.16, -1.7, 4.8, -.6).sph(.17, 1.9, 4.6, -.5);
  TREES.mush = { solid: mush('#7f8cff', '#4f50c8').geo(), r: .55 }; TREES.mush2 = { solid: mush('#ff8fd6', '#9a4fc0').geo(), r: .55 };
  const ro = (c, sd) => { const g = new THREE.IcosahedronGeometry(1, 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + .32 * noise2(x * 1.3 + sd, y * 1.3 + z * 1.7 + sd) + .1 * noise2(x * 4 + sd, z * 4 + y * 3); P.setXYZ(i, x * k, y * k * .78, z * k); } return new GB().col(c, 0).add(g, true).geo(); };
  TREES.rockA = { solid: ro('#b3aaa4', 1), r: .85, rock: 1 }; TREES.rockZ = { solid: ro('#dba473', 5), r: .85, rock: 1 }; TREES.rockV = { solid: ro('#9c8a94', 9), r: .85, rock: 1 }; TREES.rockN = { solid: ro('#6f6ca8', 13), r: .85, rock: 1 };
  const bushB = [[0, .55, 0, .85], [.8, .42, .2, .6], [-.7, .4, -.2, .62]];
  TREES.bush = { leaf: canopy(bushB, 26, .42, 21, '#9fe05f', '#46a56c'), lod: lodBlob(bushB, '#8fd458', '#46a06a', 2), r: 0 };
  TREES.bushV = { leaf: canopy(bushB, 26, .42, 22, '#ffb65c', '#c9566a'), lod: lodBlob(bushB, '#f0a558', '#c25c68', 2), r: 0 };
  TREES.bushN = { leaf: canopy(bushB, 26, .42, 23, '#8cf0ff', '#5350b8'), lod: lodBlob(bushB, '#70cfe4', '#5050b0', 2), r: 0, glow: .3 };
  const cry = new GB(); for (let i = 0; i < 6; i++) { const a = i * 1.1; cry.col(i % 2 ? '#a8f4ff' : '#d0b6ff', 6, '#6a7cf0').push().t(Math.cos(a) * .45, -.2, Math.sin(a) * .45).rx(Math.sin(a) * .45).rz(-Math.cos(a) * .45); cry.cyl(.2, .26, 1 + (i % 3) * .5, 0, 0, 0, 6).cone(.26, .5, 0, 1 + (i % 3) * .5, 0, 6); cry.pop(); } TREES.crystal = { solid: cry.geo(), r: .6 };
}
function placeTrees(scene) {
  treeDefs(); const r = rng(99), cells = new Map(), leafT = leafTexture(), CELL = 110;
  const put = (kind, x, z, s, tint) => { const y = heightAt(x, z), T = TREES[kind], k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); const e = cells.get(k) || cells.set(k, {}).get(k); (e[kind] = e[kind] || []).push([x, y - (T.rock ? s * .25 : 0), z, s, r() * 7, tint]); if (T.r && s > .55) addCol({ t: 'c', x, z, r: T.r * s, y0: y - 2, y1: y + (T.rock ? s * .55 : 6 * s) }); };
  const mixes = [
    { k: [['oak', .5], ['pine', .2], ['bush', .18], ['rockA', .12]], n: 1150 }, { k: [['palm', .34], ['cactus', .2], ['rockZ', .46]], n: 430 },
    { k: [['maple', .36], ['gold', .32], ['bushV', .18], ['rockV', .14]], n: 980 }, { k: [['glow', .3], ['mush', .2], ['mush2', .12], ['bushN', .18], ['crystal', .1], ['rockN', .1]], n: 1000 }];
  mixes.forEach((mx, q) => {
    let placed = 0, tries = 0; while (placed < mx.n && tries++ < mx.n * 40) {
      const sx = q === 0 || q === 1 ? -1 : 1, sz = q === 0 || q === 3 ? 1 : -1, x = sx * (8 + r() * 560), z = sz * (8 + r() * 560), h = heightAt(x, z);
      if (h < 2.6 || h > 62 || Math.hypot(x, z) < 128) continue; if (fbm(x * .014 + 7, z * .014 + 2, 2) + .28 < r() * .8) continue;
      const n = normalAt(x, z); if (n.y < .84) continue; if (roadAt(x, z)[0] < 6.5) continue;
      let bad = false; for (const f of FLATS) if (f[3] > 0 && Math.hypot(x - f[0], z - f[1]) < f[2] + 3) { bad = true; break; } if (bad) continue;
      for (const c of colsNear(x, z)) if (insideCol(c, x, z, 1.6)) { bad = true; break; } if (bad) continue;
      let t = r(), kind = mx.k[0][0]; for (const [kk, p] of mx.k) { if (t < p) { kind = kk; break; } t -= p; }
      const T = TREES[kind], s = T.rock ? .5 + Math.pow(r(), 2) * 2.6 : .8 + r() * .65; put(kind, x, z, s, .9 + r() * .2); placed++;
    }
  });
  World.cells = [];
  const solidMat = toonMat({ rim: .12 }), trunkMat = solidMat, dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafT, alphaTest: .45, side: THREE.DoubleSide });
  const leafMats = {}, lodMat = toonMat({ rim: .1, sway: true }), lodGlow = toonMat({ rim: .1, glow: .3 }); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new V3(0, 1, 0), col = new THREE.Color();
  for (const [key, e] of cells) {
    const [cx, cz] = key.split(',').map(Number), near = new THREE.Group(), far = new THREE.Group(), all = new THREE.Group();
    for (const kind in e) {
      const T = TREES[kind], L = e[kind]; const mk = (geo, mat, par, sh) => { const im = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((t, i) => { Q.setFromAxisAngle(UP, t[4]); M.compose(new V3(t[0], t[1], t[2]), Q, new V3(t[3], t[3], t[3])); im.setMatrixAt(i, M); im.setColorAt(i, col.setRGB(t[5], t[5], t[5] * .98)); }); im.castShadow = sh; im.receiveShadow = true; im.computeBoundingSphere(); par.add(im); return im; };
      if (T.solid) mk(T.solid, solidMat, all, true);
      if (T.trunk) mk(T.trunk, trunkMat, all, true);
      if (T.leaf) { const gm = T.glow || 0; leafMats[gm] = leafMats[gm] || toonMat({ leaf: true, sway: true, map: leafT, side: THREE.DoubleSide, rim: 0, glow: gm }); const im = mk(T.leaf, leafMats[gm], near, true); im.customDepthMaterial = dep; mk(T.lod, gm ? lodGlow : lodMat, far, false); }
    }
    scene.add(near, far, all); World.cells.push({ x: (cx + .5) * CELL, z: (cz + .5) * CELL, near, far, all });
  }
}

// ---- hour-wall curtains --------------------------------------------------------------
function makeWalls(scene) {
  for (const w of WALLS) {
    const g = new THREE.PlaneGeometry(620, 150, 1, 1), m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { nT: U.nT, time: U.time, a: { value: 1 }, playerPos: U.playerPos, col: { value: hex({ w: '#ffe9a0', n: '#ffab7c', e: '#8fc8ff', s: '#ffc4dc' }[w.key]) } },
      vertexShader: `varying vec2 v;varying vec3 w;void main(){v=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: `varying vec2 v;varying vec3 w;uniform float time,a;uniform vec3 col,playerPos;${GLSL_NOISE}void main(){float s=w.x+w.z;float th=vn(vec2(s*.5,time*.12))*vn(vec2(s*.11+time*.05,w.y*.02));float line=smoothstep(.97,1.,sin(s*1.3+vn(vec2(s*.2,w.y*.06+time*.15))*2.));
        float tick=smoothstep(.46,.5,abs(fract(w.y*.12-time*.1)-.5))*step(.86,h21(vec2(floor(s*.7),floor(w.y*.12-time*.1))));
        float near=smoothstep(22.,0.,distance(w,playerPos));float f=(th*.4+line*.18*smoothstep(170.,40.,distance(w,playerPos))+tick*.5*near+near*.28)*pow(clamp(1.-v.y,0.,1.),2.2)*mix(.45,1.,smoothstep(140.,20.,distance(w,playerPos)));gl_FragColor=vec4(col*f*a*.8,1.);}`
    });
    const p = new THREE.Mesh(g, m); p.position.y = 70; if (w.axis === 'z') p.position.x = 310 * w.sign; else { p.rotation.y = Math.PI / 2; p.position.z = 310 * w.sign; } p.renderOrder = 4; p.frustumCulled = false; scene.add(p); w.mesh = p; w.mat = m;
  }
}

// ---- per-frame world update -------------------------------------------------------------
const curSky = {}; for (const k in SKYC.dawn) { const v = SKYC.dawn[k]; curSky[k] = v.clone ? v.clone() : v; }
function updateWorld(dt, pos, cam, snap) {
  const w = regionW(pos.x, pos.z, 46), up = sstep(70, 105, pos.y); let list = w.map((v, i) => [World.skyOf[i], v * (1 - up)]); list.push([World.skyOf[4], up]);
  if (World.override) list = [[World.override, 1]];
  const k = snap ? 1 : 1 - Math.exp(-dt * (World.skySpeed || 1.1));
  for (const f of ['top', 'mid', 'hor', 'sun', 'shade', 'fog', 'fogSun', 'cl', 'cd']) { let r = 0, g = 0, b = 0; for (const [n, a] of list) { const c = SKYC[n][f]; r += c.r * a; g += c.g * a; b += c.b * a; } const c = curSky[f]; c.r += (r - c.r) * k; c.g += (g - c.g) * k; c.b += (b - c.b) * k; }
  const d = new V3(); for (const [n, a] of list) d.addScaledVector(SKYC[n].dir, a); d.normalize(); curSky.dir.lerp(d, k).normalize();
  for (const f of ['den', 'night', 'star', 'cloud', 'shadow']) { let s = 0; for (const [n, a] of list) s += SKYC[n][f] * a; curSky[f] += (s - curSky[f]) * k; }
  U.skyTop.value.copy(curSky.top); U.skyMid.value.copy(curSky.mid); U.skyHor.value.copy(curSky.hor); U.sunCol.value.copy(curSky.sun); U.shadeCol.value.copy(curSky.shade); U.fogCol.value.copy(curSky.fog); U.fogSun.value.copy(curSky.fogSun); U.sunDir.value.copy(curSky.dir); U.fogDen.value = curSky.den; U.night.value = curSky.night; U.shadowAmt.value = curSky.shadow;
  skyUni.cl.value.copy(curSky.cl); skyUni.cd.value.copy(curSky.cd); skyUni.star.value = curSky.star; skyUni.cloud.value = curSky.cloud; skyUni.aurora.value = damp(skyUni.aurora.value, (World.skyOf[3] === 'midnight' && !World.override ? w[3] * (1 - up) : up * .5), 1, dt);
  const rg = regionAt(pos.x, pos.z, pos.y), live = World.override ? 1 : World.alive[rg]; World.liveliness = damp(World.liveliness, live, 1.2, dt);
  U.time.value += dt; U.wind.value = damp(U.wind.value, .32 + .75 * World.liveliness, 1, dt); skyUni.drift.value += dt * .012 * World.liveliness; World.water.uniforms.flow.value += dt * (.3 + .75 * World.liveliness);
  U.playerPos.value.copy(pos);
  World.grassU.ctr.value.set(pos.x + (pos.x - cam.position.x) * 2.4, pos.z + (pos.z - cam.position.z) * 2.4);
  for (const c of World.cells) { const q = Math.hypot(c.x - cam.position.x, c.z - cam.position.z); c.near.visible = q < World.lod; c.far.visible = !c.near.visible && q < World.far; c.all.visible = q < World.far; if (c.sh !== q < 100) { c.sh = q < 100; for (const o of [...c.near.children, ...c.all.children]) o.castShadow = c.sh; } }
  for (const q of WALLS) { const t = q.open ? 0 : 1; q.mat.uniforms.a.value = damp(q.mat.uniforms.a.value, t, .8, dt); q.mesh.visible = q.mat.uniforms.a.value > .01; }
}
World.lod = 105; World.far = 520;
