// Squatchy canyon test: one stretch of the Snake River Canyon in Three.js.
// World axes: x is east, y is up, z is SOUTH (so north is -z). One unit is about a metre next to Squatchy.
import * as THREE from 'three';
import { META, HEIGHTS, LAND } from './canyon.js';
import { buildSquatchy, poseSquatchy } from './rig.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const angD = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const PHONE = matchMedia('(pointer: coarse)').matches;
const WATER = -126.18, SUN = new THREE.Vector3(-.5, .62, .52).normalize();
let seed = 7; const rnd = (a = 0, b = 1) => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return a + ((t ^ t >>> 14) >>> 0) / 4294967296 * (b - a); };

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({ canvas:$('c'), antialias:true, powerPreference:'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, .2, 4000);
const HAZE = new THREE.Color().setRGB(.5, .68, .86); scene.fog = new THREE.FogExp2(HAZE, .00105);
const maxRes = Math.min(devicePixelRatio || 1, PHONE ? 2 : 1.75); let res = maxRes;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(res); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

const hemi = new THREE.HemisphereLight('#cfe4ff', '#a07c55', 1.5); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d2', 3.1); sun.castShadow = true; scene.add(sun, sun.target);
sun.shadow.mapSize.setScalar(PHONE ? 1024 : 2048); { const c = sun.shadow.camera, s = 34; c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = 260; sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; }

/* ---------- a tiling noise texture that every shader shares ---------- */
const NOISE = (() => {
  const S = 256, d = new Uint8Array(S * S * 4), h = (x, y, k) => { let n = Math.imul(x * 374761393 + y * 668265263 + k * 97531, 1274126177); n ^= n >>> 13; n = Math.imul(n, 1103515245); return ((n ^ n >>> 16) >>> 0) / 4294967295; };
  const vn = (x, y, p, k) => { const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (i, j) => h((i % p + p) % p, (j % p + p) % p, k); return lerp(lerp(g(xi, yi), g(xi + 1, yi), a), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), a), b); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let k = 0; k < 4; k++) { let s = 0, a = .5; for (let p = 8, o = 0; o < 5; o++, p *= 2) { s += a * vn(x / S * p, y / S * p, p, k * 11 + o); a *= .5; } d[(y * S + x) * 4 + k] = clamp((s - .2) / .58, 0, 1) * 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; t.data8 = d; return t;
})();
const noise = (x, y, k = 0) => { x = ((x % 1) + 1) % 1 * 256; y = ((y % 1) + 1) % 1 * 256; const a = x | 0, b = y | 0, u = x - a, v = y - b, g = (i, j) => NOISE.data8[((j & 255) * 256 + (i & 255)) * 4 + k] / 255; return lerp(lerp(g(a, b), g(a + 1, b), u), lerp(g(a, b + 1), g(a + 1, b + 1), u), v); };

/* ---------- the ground: survey heights, refined three times over, with basalt benches cut into the walls ---------- */
const SUB = 3, W = (META.W - 1) * SUB + 1, H = (META.H - 1) * SUB + 1, CELL = META.cell / SUB, X0 = META.x0, Z0 = -META.z0, X1 = X0 + (W - 1) * CELL, Z1 = Z0 + (H - 1) * CELL;
const G = new Float32Array(W * H), SH = new Float32Array(W * H).fill(1);
function makeGround() {
  const bin = Uint8Array.from(atob(HEIGHTS), c => c.charCodeAt(0)), raw = new Int16Array(bin.buffer), g = (c, r) => raw[clamp(r, 0, META.H - 1) * META.W + clamp(c, 0, META.W - 1)] / 100;
  const cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = Math.floor(i / SUB), r = Math.floor(j / SUB), u = i / SUB - c, v = j / SUB - r, q = [-1, 0, 1, 2].map(k => cr(g(c - 1, r + k), g(c, r + k), g(c + 1, r + k), g(c + 2, r + k), u));
    let y = cr(q[0], q[1], q[2], q[3], v); const slope = Math.hypot(g(c + 1, r) - g(c, r), g(c, r + 1) - g(c, r)) / META.cell, x = X0 + i * CELL, z = Z0 + j * CELL;
    if (y > WATER + 1.5) {
      const steep = sstep(.45, 1.1, slope), n = noise(x / 210, z / 210), S = 17, t = (y + n * 16) / S, f = Math.floor(t), bench = (f + sstep(.3, .78, t - f)) * S - n * 16;   // each lava flow is a sheer face over a ledge
      y = Math.max(WATER + 1, lerp(y, bench, steep * .8)) + (noise(x / 34, z / 34, 1) - .5) * (.7 + steep * 5);
    }
    G[j * W + i] = y;
  }
  // canyon-scale sun shadows, worked out once: walk from each spot towards the sun
  const step = 2, hx = SUN.x / Math.hypot(SUN.x, SUN.z), hz = SUN.z / Math.hypot(SUN.x, SUN.z), rise = SUN.y / Math.hypot(SUN.x, SUN.z) * CELL * step;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let y = Math.max(G[j * W + i], WATER) + .6, s = 1;
    for (let k = 1; k < 46; k++) { const a = Math.round(i + hx * k * step), b = Math.round(j + hz * k * step); if (a < 0 || b < 0 || a >= W || b >= H) break; y += rise; const over = G[b * W + a] - y; if (over > 0) { s = 0; break; } s = Math.min(s, clamp(-over / (k * .5 + 1), 0, 1)); if (y > 16) break; }
    SH[j * W + i] = s;
  }
}
const bil = (A, x, z) => { const fx = clamp((x - X0) / CELL, 0, W - 1.001), fz = clamp((z - Z0) / CELL, 0, H - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * W + i; return lerp(lerp(A[o], A[o + 1], u), lerp(A[o + W], A[o + W + 1], u), v); };
const ground = (x, z) => bil(G, x, z);
const grad = (x, z, e = 1.2) => [(ground(x + e, z) - ground(x - e, z)) / (2 * e), (ground(x, z + e) - ground(x, z - e)) / (2 * e)];

const U = { time:{ value:0 }, noise:{ value:NOISE }, hmap:{ value:null }, land:{ value:null }, sun:{ value:SUN }, haze:{ value:HAZE }, eye:{ value:new THREE.Vector3() }, who:{ value:new THREE.Vector3() } };
const HM = `uniform sampler2D hmap, land, tnoise; uniform float time;
vec2 hAt(vec2 p){ vec2 f=clamp((p-vec2(${X0.toFixed(3)},${Z0.toFixed(3)}))/${CELL.toFixed(5)},vec2(0.),vec2(${W - 2}.,${H - 2}.)); ivec2 i=ivec2(f); vec2 u=fract(f);
 return mix(mix(texelFetch(hmap,i,0).rg,texelFetch(hmap,i+ivec2(1,0),0).rg,u.x),mix(texelFetch(hmap,i+ivec2(0,1),0).rg,texelFetch(hmap,i+ivec2(1),0).rg,u.x),u.y); }
vec2 luv(vec2 p){ return (p-vec2(${X0.toFixed(3)},${Z0.toFixed(3)}))/vec2(${(X1 - X0).toFixed(3)},${(Z1 - Z0).toFixed(3)}); }
float cloudSh(vec2 p){ return .62+.38*smoothstep(.35,.62,texture2D(tnoise,p/900.+time*.0035).r); }`;
const bind = s => { s.uniforms.hmap = U.hmap; s.uniforms.land = U.land; s.uniforms.tnoise = U.noise; s.uniforms.time = U.time; s.uniforms.who = U.who; };

const terrainMat = new THREE.MeshLambertMaterial({ color:'#ffffff' }), edgeMat = new THREE.MeshLambertMaterial({ color:'#ffffff', side:THREE.DoubleSide });
terrainMat.onBeforeCompile = s => {
  bind(s);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp, wn;').replace('#include <fog_vertex>', '#include <fog_vertex>\nwp=(modelMatrix*vec4(transformed,1.)).xyz; wn=normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wp, wn;\n${HM}
float rk1(float s, float y){ vec2 w=texture2D(tnoise,vec2(s,y)/83.).rg-.5; s+=w.x*7.; y+=w.y*7.; return texture2D(tnoise,vec2(s/17.,y/96.)).r*.5+texture2D(tnoise,vec2(s/5.3,y/27.)).g*.3+texture2D(tnoise,vec2(s/130.,y/15.)).b*.3+.04; }
float rk(vec3 p, float k){ return mix(rk1(p.x,p.y),rk1(p.z+37.,p.y),k); }`)
    .replace('#include <color_fragment>', `
    vec3 n0=normalize(wn); float cliff=smoothstep(.83,.6,n0.y), dist=length(cameraPosition-wp);
    float side=smoothstep(.35,.65,abs(n0.x)/(abs(n0.x)+abs(n0.z)+1e-4));
    vec3 soil=pow(texture2D(land,luv(wp.xz)).rgb,vec3(.8)); soil=mix(vec3(dot(soil,vec3(.3,.55,.15))),soil,.62)*vec3(1.2,1.02,.86); float nA=texture2D(tnoise,wp.xz/46.).r, nB=texture2D(tnoise,wp.xz/5.7).g, nC=texture2D(tnoise,wp.xz/1.3).b;
    soil*=mix(vec3(.76,.77,.72),vec3(1.22,1.18,1.08),nA*.65+nB*.35); soil*=.9+.2*mix(.5,nC,smoothstep(60.,6.,dist));
    float r=rk(wp,side), band=texture2D(tnoise,vec2(wp.y/31.+nA*.12,.3)).r;
    vec3 rock=mix(vec3(.16,.115,.085),vec3(.56,.43,.31),smoothstep(.25,.95,r)); rock=mix(rock,vec3(.6,.38,.21),smoothstep(.5,.78,band)*.5); rock=mix(rock,vec3(.5,.5,.27),smoothstep(.66,.85,nB)*.35);
    float fine=mix(texture2D(tnoise,wp.xy/vec2(2.3,3.1)).a,texture2D(tnoise,wp.zy/vec2(2.3,3.1)).a,side); rock*=mix(1.,.55+.9*fine,smoothstep(45.,5.,dist)); r=mix(r,r*.8+fine*.35,smoothstep(45.,5.,dist));
    vec3 col=mix(soil,rock,cliff);
    float wet=smoothstep(${(WATER + 2.4).toFixed(2)},${(WATER + .2).toFixed(2)},wp.y); col*=mix(vec3(1.),vec3(.45,.5,.48),wet);
    diffuseColor.rgb=col;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { float e=.35, amp=smoothstep(520.,20.,dist); vec3 T=mix(vec3(1.,0.,0.),vec3(0.,0.,1.),step(.5,side));
      float r0=rk(wp,side), bt=(rk(wp+T*e,side)-r0)/e, by=(rk(wp+vec3(0.,e,0.),side)-r0)/e; vec3 gr=(T*bt+vec3(0.,by,0.))*cliff*2.1*amp;
      float f=smoothstep(35.,4.,dist)*(1.-cliff); if(f>0.) gr+=vec3(texture2D(tnoise,vec2(wp.x+.12,wp.z)/1.3).b-nC,0.,texture2D(tnoise,vec2(wp.x,wp.z+.12)/1.3).b-nC)*1.1*f;
      normal=normalize((viewMatrix*vec4(normalize(n0-(gr-n0*dot(gr,n0))),0.)).xyz); }`)
    .replace('#include <opaque_fragment>', `float lit=min(hAt(wp.xz).g,cloudSh(wp.xz)); outgoingLight*=mix(vec3(.4,.43,.52),vec3(1.),lit); outgoingLight*=mix(1.,.55+.75*r,cliff*.8);
    #include <opaque_fragment>`);
};
function buildTerrain() {
  const hd = new Float32Array(W * H * 2); for (let i = 0; i < W * H; i++) { hd[i * 2] = G[i]; hd[i * 2 + 1] = SH[i]; }
  const ht = new THREE.DataTexture(hd, W, H, THREE.RGFormat, THREE.FloatType); ht.needsUpdate = true; U.hmap.value = ht;
  const at = (i, j) => G[clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)], N = 48, group = new THREE.Group();
  for (let cj = 0; cj < H - 1; cj += N) for (let ci = 0; ci < W - 1; ci += N) {   // a tile, at three levels of detail
    const lod = new THREE.LOD(), cx = X0 + (ci + N / 2) * CELL, cz = Z0 + (cj + N / 2) * CELL, w = Math.min(N, W - 1 - ci), h = Math.min(N, H - 1 - cj); lod.position.set(cx, 0, cz);
    [[1, 0], [2, 190], [4, 430]].forEach(([st, far]) => {
      const xs = [], zs = []; for (let i = 0; i < w; i += st) xs.push(i); xs.push(w); for (let j = 0; j < h; j += st) zs.push(j); zs.push(h);
      const xi = [-1, ...xs, -2], zi = [-1, ...zs, -2], cols = xi.length, pos = new Float32Array(cols * zi.length * 3), nor = new Float32Array(pos.length), idx = []; let o = 0;   // the outer ring hangs down as a skirt to hide seams
      zi.forEach((zz, b) => xi.forEach((xx, a) => { const sk = xx < 0 || zz < 0, i = ci + (xx === -1 ? 0 : xx === -2 ? w : xx), j = cj + (zz === -1 ? 0 : zz === -2 ? h : zz);
        pos[o] = X0 + i * CELL - cx; pos[o + 1] = at(i, j) - (sk ? st * 2.5 : 0); pos[o + 2] = Z0 + j * CELL - cz;
        const nx = at(i - st, j) - at(i + st, j), nz = at(i, j - st) - at(i, j + st), ny = 2 * CELL * st, l = Math.hypot(nx, ny, nz); nor[o] = nx / l; nor[o + 1] = ny / l; nor[o + 2] = nz / l; o += 3;
        if (a && b) { const k = b * cols + a; idx.push(k - cols - 1, k - 1, k - cols, k - cols, k - 1, k); } }));
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, terrainMat); m.receiveShadow = st === 1; m.matrixAutoUpdate = true; lod.addLevel(m, far, .05);
    });
    group.add(lod);
  }
  // beyond the survey: carry the edge heights on out into the haze
  { const ring = []; for (let i = 0; i < W; i += 4) ring.push([i, 0, 0, -1]); ring.push([W - 1, 0, 0, -1], [W - 1, 0, 1, -1]); for (let j = 0; j < H; j += 4) ring.push([W - 1, j, 1, 0]); ring.push([W - 1, H - 1, 1, 0], [W - 1, H - 1, 1, 1]); for (let i = W - 1; i >= 0; i -= 4) ring.push([i, H - 1, 0, 1]); ring.push([0, H - 1, 0, 1], [0, H - 1, -1, 1]); for (let j = H - 1; j >= 0; j -= 4) ring.push([0, j, -1, 0]); ring.push([0, 0, -1, 0], [0, 0, -1, -1], [0, 0, 0, -1]);
    const pos = [], idx = []; ring.forEach(([i, j, dx, dz], k) => { const x = X0 + i * CELL, z = Z0 + j * CELL, y = at(i, j); pos.push(x, y, z, x + dx * 2600, y, z + dz * 2600); if (k) { const a = k * 2; idx.push(a - 2, a - 1, a, a, a - 1, a + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } edgeMat.onBeforeCompile = terrainMat.onBeforeCompile; const me = new THREE.Mesh(g, edgeMat); me.frustumCulled = false; group.add(me); }
  scene.add(group);
}

/* ---------- sky and river ---------- */
const SKY = `vec3 skyCol(vec3 d){ float h=max(d.y,0.); vec3 c=mix(vec3(.5,.68,.86),vec3(.07,.24,.62),pow(h,.5)); float s=max(dot(d,sunD),0.); return c+vec3(1.,.75,.45)*(pow(s,6.)*.12+pow(s,60.)*.25); }`;
{ const m = new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, uniforms:{ sunD:U.sun, tnoise:U.noise, time:U.time },
    vertexShader:'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader:`uniform vec3 sunD; uniform sampler2D tnoise; uniform float time; varying vec3 d; ${SKY}
      void main(){ vec3 v=normalize(d); vec3 c=skyCol(v); float s=dot(v,sunD); c+=vec3(5.,4.2,3.)*smoothstep(.9994,.9998,s);
      if(v.y>.015){ vec2 p=v.xz/(v.y+.12)*.11+time*.0009; float n=texture2D(tnoise,p).r*.62+texture2D(tnoise,p*2.7+.3).g*.28+texture2D(tnoise,p*7.).b*.13; float a=smoothstep(.52,.74,n)*smoothstep(.015,.16,v.y); float l=smoothstep(.5,.9,n-.16*(texture2D(tnoise,p+sunD.xz*.018).r-.4)); c=mix(c,mix(vec3(1.25,1.2,1.15),vec3(.66,.72,.82),l*.7),a*.9); }
      gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const s = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), m); s.frustumCulled = false; s.renderOrder = 5; scene.add(s); }
function buildRiver() {
  const m = new THREE.ShaderMaterial({ transparent:true, uniforms:{ sunD:U.sun, hmap:U.hmap, land:U.land, tnoise:U.noise, time:U.time, haze:U.haze, who:U.who },
    vertexShader:'varying vec3 wp; void main(){ wp=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }',
    fragmentShader:`uniform vec3 sunD, haze, who; varying vec3 wp; ${HM} ${SKY}
      void main(){ vec3 v=wp-cameraPosition; float dist=length(v); v/=dist; vec2 p=wp.xz;
        vec2 fl=vec2(-time*.9,time*.12); vec4 a=texture2D(tnoise,(p+fl)/23.), b=texture2D(tnoise,(p*1.13-fl.yx*.7+fl*.6)/7.3), c=texture2D(tnoise,(p+fl*1.6)/2.6);
        vec2 r=((a.rg-.5)*.5+(b.gb-.5)*.4+(c.rb-.5)*.3*smoothstep(90.,8.,dist)); vec3 n=normalize(vec3(r.x,2.6+dist*.012,r.y));
        float depth=${WATER.toFixed(2)}-hAt(p).r; float fres=.03+.97*pow(1.-max(dot(-v,n),0.),5.);
        vec3 R=reflect(v,n); R.y=abs(R.y)+.01; vec3 q=wp; float st=2.5; vec3 ref=skyCol(normalize(R)); float hit=0.;
        for(int i=0;i<${PHONE ? 9 : 16};i++){ q+=R*st; st*=1.32; vec2 h=hAt(q.xz); if(h.x>q.y){ vec3 lc=texture2D(land,luv(q.xz)).rgb*.5+vec3(.15,.11,.08); ref=mix(ref,lc*mix(.38,1.15,h.y),.72); hit=1.; break; } if(q.y>20.) break; }
        float lit=min(hAt(p).g,cloudSh(p)); vec3 body=mix(vec3(.2,.42,.33),vec3(.015,.115,.125),smoothstep(.2,7.,depth))*mix(.5,1.15,lit);
        vec3 col=mix(body,ref,clamp(fres*1.1+.05,0.,1.)); col+=vec3(3.,2.6,1.9)*pow(max(dot(normalize(R),sunD),0.),260.)*lit*(1.-hit);
        float edge=smoothstep(1.5,.0,depth+(b.r-.5)*1.4); float d=length(p-who.xz), rip=who.y<${(WATER + .6).toFixed(2)}?smoothstep(.5,1.,sin(d*3.4-time*7.))*smoothstep(6.,.8,d):0.; float foam=edge*smoothstep(.35,.7,b.g+c.r*.35)+rip*.45;
        col=mix(col,vec3(.88,.94,.93)*mix(.6,1.05,lit),clamp(foam,0.,1.)*.75);
        float f=1.-exp(-dist*dist*.00105*.00105); col=mix(col,haze,f);
        gl_FragColor=vec4(col,smoothstep(-.05,.5,depth)*.985);
#include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const g = new THREE.PlaneGeometry(X1 - X0 + 3000, Z1 - Z0).rotateX(-Math.PI / 2), w = new THREE.Mesh(g, m); w.position.set((X0 + X1) / 2, WATER, (Z0 + Z1) / 2); w.renderOrder = 2; scene.add(w);
}

/* ---------- the Perrine Bridge ---------- */
const BR = { x:16, z0:14, z1:-372, half:6.4, top:1.5 };
function buildBridge() {
  const S = [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), strut = (a, b, t, u = t) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(); q.setFromUnitVectors(up, d.normalize()); S.push(new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), q, new THREE.Vector3(t, l, u))); };
  const zA = -44, zB = -316, yA = -52, yB = -46, crown = -5, arch = z => { const u = (z - zA) / (zB - zA); return lerp(yA, yB, u) + (crown - lerp(yA, yB, .5)) * 4 * u * (1 - u); }, P = 26, step = (zB - zA) / P, dk = BR.top - 1.4;
  for (const s of [-5, 5]) { const x = BR.x + s; for (let i = 0; i <= P; i++) { const z = zA + i * step, u = Math.abs(i / P - .5) * 2, y = arch(z), y2 = Math.min(dk - 1, y + 5 + u * u * 9), z2 = z + step, u2 = Math.abs((i + 1) / P - .5) * 2, yn = arch(z2), yn2 = Math.min(dk - 1, yn + 5 + u2 * u2 * 9);
      strut([x, y, z], [x, y2, z], .5); if (i < P) { strut([x, y, z], [x, yn, z2], 1.1); strut([x, y2, z], [x, yn2, z2], .9); i < P / 2 ? strut([x, y2, z], [x, yn, z2], .4) : strut([x, y, z], [x, yn2, z2], .4); }
      if (i % 2 === 0 && dk - y2 > 1.5) strut([x, y2, z], [x, dk, z], .55);
      if (s < 0) { strut([x, y, z], [x + 10, y, z], .4); strut([x, y2, z], [x + 10, y2, z], .4); if (i < P) strut([x, y, z], [x + 10, yn, z2], .3); } } }
  for (const z of [-22, -336, -354]) for (const s of [-5, 5]) strut([BR.x + s, ground(BR.x + s, z) - 3, z], [BR.x + s, dk, z], 1.4);
  const L = BR.z0 - BR.z1, zc = (BR.z0 + BR.z1) / 2, bar = (x, y, w, h) => S.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, zc), new THREE.Quaternion(), new THREE.Vector3(w, h, L)));
  for (const s of [-1, 1]) { bar(BR.x + s * 5, dk - .4, .6, 1.5); bar(BR.x + s * 6.3, BR.top + 1.02, .12, .12); bar(BR.x + s * 6.3, BR.top + .55, .08, .08); for (let z = BR.z0; z >= BR.z1; z -= 4) S.push(new THREE.Matrix4().compose(new THREE.Vector3(BR.x + s * 6.3, BR.top + .5, z), new THREE.Quaternion(), new THREE.Vector3(.12, 1.05, .12))); }
  const steel = new THREE.MeshLambertMaterial({ color:'#a89c84' }), im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, S.length); S.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = '#5d5b59'; c.fillRect(0, 0, 128, 64); for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.06)`; c.fillRect(Math.random() * 128, Math.random() * 64, 2, 2); } c.fillStyle = '#b9b2a3'; c.fillRect(0, 0, 15, 64); c.fillRect(113, 0, 15, 64); c.fillStyle = '#f2ede0'; c.fillRect(18, 0, 2, 64); c.fillRect(108, 0, 2, 64); c.fillStyle = '#f0b73a'; c.fillRect(63, 0, 3, 34);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.repeat.y = L / 9; t.anisotropy = 8;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(BR.half * 2, L).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map:t })); top.position.set(BR.x, BR.top + .01, zc); top.receiveShadow = true; const slab = new THREE.Mesh(new THREE.BoxGeometry(BR.half * 2, .8, L), steel); slab.position.set(BR.x, BR.top - .4, zc); slab.castShadow = true; scene.add(top, slab);
}
const deckAt = (x, z) => Math.abs(x - BR.x) < BR.half && z < BR.z0 && z > BR.z1 ? BR.top : -1e9;

/* ---------- plants and rocks ---------- */
const swayMat = (o, sway, key) => { const m = new THREE.MeshLambertMaterial(o); m.onBeforeCompile = s => { bind(s); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HM} varying float vL;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n vec3 ip=instanceMatrix[3].xyz; transformed.xz+=vec2(sin(time*1.7+ip.x*.4+ip.z*.2),cos(time*1.3+ip.z*.4))*${sway}*max(position.y,0.); vL=min(hAt(ip.xz).g,cloudSh(ip.xz));`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vL;').replace('#include <opaque_fragment>', 'outgoingLight*=mix(vec3(.5,.52,.58),vec3(1.),vL);\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => key; return m; };
function blob(parts) {   // a few soft lumps welded into one plant, darker underneath
  const pos = [], nor = [], col = []; for (const [x, y, z, sx, sy, sz, c, det = 1, jag = .18] of parts) { const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, k = new THREE.Color(c); for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), d = p.getZ(i), j = 1 + (Math.sin(a * 9 + x * 5) * Math.sin(b * 8 + 2) * Math.sin(d * 9 + z * 5)) * jag * 2; pos.push(x + a * sx * j, y + b * sy * j, z + d * sz * j); nor.push(a, b * .7 + .5, d); const s = .62 + .48 * (b * .5 + .5); col.push(k.r * s, k.g * s, k.b * s); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.normalizeNormals(); return g;
}
function scatter(geo, mat, n, fit, size, cast) {   // copies, sorted into map squares so the ones behind you are skipped
  const cells = new Map(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (let i = 0, k = 0; k < n && i < n * 30; i++) { const x = rnd(X0 + 4, X1 - 4), z = rnd(Z0 + 4, Z1 - 4), y = ground(x, z), [a, b] = grad(x, z, 2); if (!fit(x, y, z, Math.hypot(a, b)) || (Math.abs(x - BR.x) < 10 && z < 40 && z > -400 && y > -30)) continue; k++; const s = rnd(...size), key = Math.floor(x / 160) + ',' + Math.floor(z / 160); q.setFromAxisAngle(up, rnd(0, 6.28)); (cells.get(key) || cells.set(key, []).get(key)).push([new THREE.Matrix4().compose(new THREE.Vector3(x, y - .08 * s, z), q, new THREE.Vector3(s * rnd(.85, 1.2), s * rnd(.8, 1.2), s)), rnd(.82, 1.18)]); }
  for (const L of cells.values()) { const im = new THREE.InstancedMesh(geo, mat, L.length); L.forEach(([m, t], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c.setRGB(t, t * rnd(.95, 1.05), t * .97)); }); im.castShadow = cast; im.receiveShadow = !PHONE; im.computeBoundingSphere(); scene.add(im); }
}
function buildPlants() {
  const vc = { vertexColors:true }, k = PHONE ? .6 : 1;
  scatter(blob([[0, .35, 0, .6, .45, .55, '#8f9a78'], [.4, .3, .2, .4, .35, .4, '#9aa585'], [-.35, .28, -.2, .42, .34, .38, '#848f6c']]), swayMat(vc, '.05', 'sage'), 3600 * k, (x, y, z, s) => s < .8 && y > WATER + 3, [.7, 1.7], !PHONE);
  scatter(blob([[0, 1.1, 0, 1, 1.1, 1, '#6f8a4e', 1], [.55, 1.9, .2, .75, .9, .7, '#7c9857', 1], [-.45, 2.1, -.25, .7, 1, .75, '#6a8449', 1], [.05, 2.9, 0, .5, .8, .5, '#8aa562', 1], [0, .2, 0, .16, .6, .16, '#5b4230', 0]]), swayMat(vc, '.012', 'tree'), 520 * k, (x, y, z, s) => s < .9 && (y < -70 ? y > WATER + 2.5 : noise(x / 200, z / 200, 2) > .6), [1.1, 2.4], true);
  scatter(blob([[0, .3, 0, 1, .7, .8, '#8d7a68', 1, .2], [.5, .15, .3, .55, .45, .5, '#806e5e', 1, .2]]), swayMat({ ...vc, flatShading:true }, '0.', 'rock'), 1500 * k, (x, y, z, s) => y > WATER - 1 && (s > .5 && s < 1.6 || y < WATER + 3), [.3, 1.7], true);
}
/* grass: one patch of blades that travels with the camera; the graphics card plants every blade on the ground */
let grass; const GR = 34;
function buildGrass() {
  const n = PHONE ? 15000 : 46000, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, -.3, .55, 0, .3, .55, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { o[i * 4] = rnd() * GR * 2; o[i * 4 + 1] = rnd() * GR * 2; o[i * 4 + 2] = rnd() * 6.283; o[i * 4 + 3] = rnd(); } g.setAttribute('o', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ side:THREE.DoubleSide, uniforms:{ hmap:U.hmap, land:U.land, tnoise:U.noise, time:U.time, who:U.who, haze:U.haze },
    vertexShader:`attribute vec4 o; uniform vec3 who; varying vec3 c; ${HM}
      void main(){ vec2 mid=who.xz, p=mid+mod(o.xy-mid,${GR * 2}.)-${GR}.; vec2 h=hAt(p); float e=.9, sl=length(vec2(hAt(p+vec2(e,0.)).r-h.r,hAt(p+vec2(0.,e)).r-h.r))/e;
        float d=length(p-mid), patchy=texture2D(tnoise,p/29.).g; float s=smoothstep(${GR}.,${GR * .55},d)*smoothstep(1.1,.6,sl)*smoothstep(${(WATER + 1).toFixed(2)},${(WATER + 2.2).toFixed(2)},h.r)*smoothstep(.3,.55,patchy+o.w*.25);
        if(abs(p.x-${BR.x}.)<8.&&p.y<${BR.z0}.&&h.r>-30.) s=0.;
        float ht=(.28+o.w*.42)*s; float w=texture2D(tnoise,p/38.-time*.05).r; vec2 push=(p-mid)/max(d,.01)*smoothstep(1.5,.2,d)*step(abs(who.y-h.r),1.4);
        vec3 v=vec3(position.x*.055*cos(o.z),position.y*ht,position.x*.055*sin(o.z)); v.xz+=(vec2(cos(o.z*3.),sin(o.z*3.))*.16+vec2(w-.35,.1)*.55+push*.8)*position.y*position.y*ht*1.5; v.y-=dot(push,push)*ht*position.y*.5;
        vec3 l=pow(texture2D(land,luv(p)).rgb,vec3(.8)); l=mix(vec3(dot(l,vec3(.3,.55,.15))),l,.62)*vec3(1.2,1.02,.86); c=mix(l*.75,mix(vec3(.62,.5,.2),vec3(.42,.46,.17),smoothstep(.45,.75,patchy))*(.75+o.w*.6),.35+position.y*.65)*mix(vec3(.45,.52,.66),vec3(1.25,1.18,1.),min(h.g,cloudSh(p)))*(.6+position.y*.55);
        gl_Position=s<.03?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p.x+v.x,h.r+v.y,p.y+v.z,1.); }`,
    fragmentShader:'varying vec3 c; void main(){ gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  grass = new THREE.Mesh(g, m); grass.frustumCulled = false; scene.add(grass);
}

/* ---------- rings and golden pinecones ---------- */
const rings = [], cones = []; let ringsGot = 0, saved = {}; try { saved = JSON.parse(localStorage.getItem('squatchyThreeTest') || '{}'); } catch (e) {}
function buildGoals() {
  const tor = new THREE.TorusGeometry(4.6, .28, 10, 44), pts = [[46, -22, -122], [92, -36, -126], [138, -50, -118], [184, -64, -122], [230, -77, -128], [274, -90, -124], [318, -102, -112], [360, -113, -100]];
  pts.forEach((p, i) => { const m = new THREE.Mesh(tor, new THREE.MeshBasicMaterial({ color:'#ffc83a' })); m.position.set(...p); const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; m.lookAt(p[0] + b[0] - a[0], p[1] + b[1] - a[1], p[2] + b[2] - a[2]); scene.add(m); rings.push({ m, p:m.position, got:false }); });
  const cg = blob([[0, 0, 0, .42, .6, .42, '#ffbe2e', 2, .5], [0, .55, 0, .2, .22, .2, '#ffd86a', 1, .3]]), cm = new THREE.MeshLambertMaterial({ vertexColors:true, emissive:'#8a5200' }), beam = new THREE.MeshBasicMaterial({ color:'#ffe08a', transparent:true, opacity:.2, depthWrite:false, fog:false });
  [[BR.x, BR.top + 1.3, -170], [70, ground(70, 34) + 1.2, 34], [212, ground(212, -108) < WATER ? WATER + 1.1 : ground(212, -108) + 1.2, -108]].forEach(([x, y, z], i) => { const m = new THREE.Mesh(cg, cm); m.position.set(x, y, z); const b = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, 26, 8, 1, true), beam); b.position.y = 13; m.add(b); m.visible = !saved[i]; scene.add(m); cones.push({ m, p:m.position, got:!!saved[i] }); });
}
const score = () => { $('score').textContent = `Rings ${ringsGot}/${rings.length} · Cones ${cones.filter(c => c.got).length}/${cones.length}`; };

/* ---------- sound: little synth notes and rushing wind ---------- */
let ac, wind, mute = false;
function audio() { if (ac) return; try { ac = new AudioContext(); const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .96 + (Math.random() * 2 - 1) * .04; d[i] = l * 5; } const s = ac.createBufferSource(); s.buffer = b; s.loop = true; wind = ac.createGain(); wind.gain.value = 0; s.connect(wind).connect(ac.destination); s.start(); } catch (e) { ac = null; } }
const tone = (f, d, v = .06, f2, dl = 0, ty = 'triangle') => { if (!ac || mute) return; const t = ac.currentTime + dl, o = ac.createOscillator(), g = ac.createGain(); o.type = ty; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); };
const chime = a => a.forEach((f, i) => tone(f, .3, .07, null, i * .07));
$('snd').onclick = () => { mute = !mute; $('snd').textContent = mute ? 'Muted' : 'Sound'; };
let toastT = 0; const toast = (s, t = 3) => { $('toast').textContent = s; $('toast').classList.add('on'); toastT = t; };

/* ---------- input ---------- */
const keys = {}, inp = { x:0, y:0, jump:false, held:false }; let yaw = 0, pitch = .3, zoom = 7.5, dragT = -9, playing = false;
addEventListener('keydown', e => { if (!playing) return; if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; keys[e.code] = true; if (e.code === 'Space') { inp.jump = true; inp.held = true; } if (e.code === 'KeyR') home(); });
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Space') inp.held = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; inp.held = false; });
addEventListener('wheel', e => { zoom = clamp(zoom * Math.exp(e.deltaY * .001), 4, 16); }, { passive:true });
const ptr = new Map(), cv = $('c');
const isTouch = () => document.body.classList.add('touch'); if (PHONE) isTouch();
cv.addEventListener('pointerdown', e => { if (!playing) return; if (e.pointerType === 'touch') isTouch(); cv.setPointerCapture(e.pointerId); const st = e.pointerType === 'touch' && e.clientX < innerWidth * .45 && ![...ptr.values()].some(p => p.st); ptr.set(e.pointerId, { st, x:e.clientX, y:e.clientY, x0:e.clientX, y0:e.clientY }); if (st) { $('stick').style.cssText = `display:block;left:${e.clientX}px;top:${e.clientY}px`; $('stick').firstChild.style.transform = ''; } });
cv.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; if (p.st) { let dx = e.clientX - p.x0, dy = e.clientY - p.y0; const l = Math.hypot(dx, dy), m = 50; if (l > m) { dx *= m / l; dy *= m / l; } $('stick').firstChild.style.transform = `translate(${dx}px,${dy}px)`; const k = Math.max(0, Math.hypot(dx, dy) / m - .12) / .88, a = Math.atan2(dy, dx); inp.x = Math.cos(a) * k; inp.y = -Math.sin(a) * k; } else { yaw -= (e.clientX - p.x) * .0052; pitch = clamp(pitch + (e.clientY - p.y) * .004, -.5, 1.35); p.x = e.clientX; p.y = e.clientY; dragT = now; } });
const upP = e => { const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); if (p.st) { inp.x = inp.y = 0; $('stick').style.display = 'none'; } }; cv.addEventListener('pointerup', upP); cv.addEventListener('pointercancel', upP);
$('jump').addEventListener('pointerdown', e => { e.preventDefault(); inp.jump = true; inp.held = true; }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('jump').addEventListener(t, () => { inp.held = false; });
$('home').onclick = () => home();

/* ---------- Squatchy's movement: a fixed 120 steps a second, drawn smoothly in between ---------- */
const P = { x:0, y:0, z:0, vx:0, vy:0, vz:0, a:0, mode:'air', px:0, py:0, pz:0, coy:0, buf:0, air:0, bank:0, spd:0, fell:0 };
function place(x, z, a, y) { Object.assign(P, { x, z, a, y:y ?? Math.max(ground(x, z), deckAt(x, z)), vx:0, vy:0, vz:0, mode:'ground', air:0, fell:0 }); P.px = P.x; P.py = P.y; P.pz = P.z; }
function home() { place(BR.x + 2, -118, -Math.PI / 2, BR.top); yaw = -Math.PI / 2; pitch = .32; snapCam(); toast(document.body.classList.contains('touch') ? 'Run off the edge, then tap Jump to open the leaf' : 'Run off the edge, then press Space to open the leaf', 4); }
let S, squash = 0;
function step(dt) {
  P.px = P.x; P.py = P.y; P.pz = P.z;
  let ix = inp.x + (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), iy = inp.y + (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0); const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
  if (!playing) ix = iy = 0;
  const sy = Math.sin(yaw), cy = Math.cos(yaw), wx = -sy * iy + cy * ix, wz = -cy * iy - sy * ix, mag = Math.hypot(wx, wz);
  if (inp.jump) { P.buf = .14; inp.jump = false; } P.buf -= dt; P.coy -= dt;
  const deck = P.y > BR.top - 1 ? deckAt(P.x, P.z) : -1e9, g = Math.max(ground(P.x, P.z), deck), [gx, gz] = deck > -1e8 ? [0, 0] : grad(P.x, P.z), slope = Math.hypot(gx, gz);
  if (P.mode === 'glide') {
    P.a += -ix * 1.75 * dt; P.bank = damp(P.bank, -ix, 5, dt);
    P.spd = damp(P.spd, 17 + iy * 8, 1.1, dt); const sink = 3.1 + Math.max(0, iy) * 5.5 - Math.max(0, -iy) * 1.2 + Math.abs(P.bank) * 1.2; P.vy = damp(P.vy, -sink, 2.2, dt);
    P.vx = -Math.sin(P.a) * P.spd; P.vz = -Math.cos(P.a) * P.spd; if (P.buf > 0) { P.buf = 0; P.mode = 'air'; P.air = .3; tone(420, .2, .05, 260); }
  } else if (P.mode === 'swim') {
    const k = 1 - Math.exp(-3.2 * dt); P.vx += (wx * 5.4 - P.vx) * k; P.vz += (wz * 5.4 - P.vz) * k; P.vy += ((WATER - 1.05 - P.y) * 14 - P.vy * 5) * dt; if (P.buf > 0) { P.buf = 0; P.vy = 9; P.mode = 'air'; P.air = 0; tone(330, .15, .05, 640); }
  } else {
    const on = P.mode === 'ground', climb = P.mode === 'climb', max = 8.4, acc = on ? 11 : 3; let tx = wx * max, tz = wz * max;
    if (on || climb) {
      const upx = slope > .01 ? gx / slope : 0, upz = slope > .01 ? gz / slope : 0, into = wx * upx + wz * upz;
      if (slope > 1.25 && into > .25) { if (!climb) { P.mode = 'climb'; } const v = 6.2 * mag, h = v / Math.max(1, slope); tx = upx * h * into + (wx - upx * into) * 3.4; tz = upz * h * into + (wz - upz * into) * 3.4; P.vx = damp(P.vx, tx, 14, dt); P.vz = damp(P.vz, tz, 14, dt); }
      else { if (climb) P.mode = 'ground'; if (slope > 1.45) { const s = Math.min(9, (slope - 1) * 7); tx = tx * .4 - upx * s; tz = tz * .4 - upz * s; } else { const f = clamp(1 - into * slope * .4, .5, 1.25); tx *= f; tz *= f; } const k = 1 - Math.exp(-acc * dt); P.vx += (tx - P.vx) * k; P.vz += (tz - P.vz) * k; }
    } else { const k = 1 - Math.exp(-(mag > .1 ? acc : .6) * dt); P.vx += (tx - P.vx) * k; P.vz += (tz - P.vz) * k; }
    if (P.buf > 0 && (P.mode !== 'air' || P.coy > 0)) { if (P.mode === 'climb') { P.vx = -gx / slope * 6; P.vz = -gz / slope * 6; } P.buf = 0; P.vy = 12; P.mode = 'air'; P.air = 0; P.coy = 0; tone(330, .16, .05, 660); }
    else if (P.mode === 'air' && P.buf > 0 && P.air > .12 && P.y - g > 1.6) { P.buf = 0; P.mode = 'glide'; P.spd = Math.max(11, Math.hypot(P.vx, P.vz)); if (P.spd > 11.1 || mag > .1) P.a = Math.atan2(-P.vx, -P.vz); tone(300, .35, .06, 700); }
    if (P.mode === 'air') { P.air += dt; P.vy = Math.max(-52, P.vy - (P.vy > 0 && !inp.held ? 44 : 28) * dt); }
  }
  let nx = clamp(P.x + P.vx * dt, X0 + 8, X1 - 8), nz = clamp(P.z + P.vz * dt, Z0 + 8, Z1 - 8);
  if (P.mode === 'air' || P.mode === 'glide') {   // meeting a wall in the air: slide round it, or grab on
    const ny = ground(nx, nz); if (ny > P.y + .9 && deck < -1e8) { const [a, b] = grad(nx, nz), l = Math.hypot(a, b) || 1, into = (P.vx * a + P.vz * b) / l; if (into > 0) { P.vx -= a / l * into; P.vz -= b / l * into; nx = clamp(P.x + P.vx * dt, X0 + 8, X1 - 8); nz = clamp(P.z + P.vz * dt, Z0 + 8, Z1 - 8); } if (ground(nx, nz) > P.y + .9) { nx = P.x; nz = P.z; } P.mode = 'climb'; P.vy = 0; } }
  P.x = nx; P.z = nz;
  const d2 = P.y > BR.top - 1 ? deckAt(P.x, P.z) : -1e9, g2 = Math.max(ground(P.x, P.z), d2);
  if (P.mode === 'ground' || P.mode === 'climb') { if (P.y - g2 > (P.mode === 'climb' ? 2 : .55)) { P.mode = 'air'; P.air = 0; P.coy = .12; P.vy = 0; } else { P.y = g2; P.vy = 0; if (WATER - g2 > 1.15) P.mode = 'swim'; } }
  else {
    const vy0 = P.vy; P.y += P.vy * dt;
    if (P.y < BR.top - .8 + 0 && P.py >= BR.top - .8 && deckAt(P.x, P.z) > 0 && P.vy < 0 && P.py > BR.top - .1) { P.y = BR.top; P.mode = 'ground'; }
    if (P.y <= g2 && P.mode !== 'swim') { P.y = g2; P.mode = 'ground'; if (vy0 < -7) { squash = 1; tone(140, .1, .1, 70, 0, 'sine'); } P.vy = 0; }
    else if (P.mode !== 'swim' && P.vy <= 0 && P.y < WATER - .7 && g2 < WATER - 1) { P.mode = 'swim'; P.vy *= .35; splash(clamp(-vy0 / 20, .3, 1)); }
    else if (P.mode === 'swim' && g2 > WATER - 1.05) { P.mode = 'ground'; P.y = g2; }
    if (P.mode === 'swim' && P.y < g2) P.y = g2;
  }
  const hs = Math.hypot(P.vx, P.vz); if (P.mode === 'climb') P.a += angD(P.a, Math.atan2(-gx, -gz)) * (1 - Math.exp(-10 * dt)); else if (P.mode !== 'glide' && mag > .05 && hs > .3) P.a += angD(P.a, Math.atan2(-P.vx, -P.vz)) * (1 - Math.exp(-(P.mode === 'air' ? 5 : 12) * dt)); if (P.mode !== 'glide') P.bank = damp(P.bank, 0, 6, dt);
  for (const r of rings) if (!r.got && Math.hypot(r.p.x - P.x, r.p.y - P.y - 1, r.p.z - P.z) < 5.2) { r.got = true; r.t = 0; ringsGot++; score(); chime([784, 988, 1318]); if (ringsGot === rings.length) toast('Every ring! What a flight.'); }
  for (const [i, c] of cones.entries()) if (!c.got && Math.hypot(c.p.x - P.x, c.p.y - P.y - 1, c.p.z - P.z) < 2.3) { c.got = true; c.m.visible = false; saved[i] = 1; try { localStorage.setItem('squatchyThreeTest', JSON.stringify(saved)); } catch (e) {} score(); chime([523, 659, 784, 1046]); toast('Golden pinecone! It is saved straight away.'); }
}
/* splashes */
const DN = 90, dropP = new Float32Array(DN * 3).fill(-999), dropV = Array.from({ length:DN }, () => [0, 0, 0]); const dropG = new THREE.BufferGeometry(); dropG.setAttribute('position', new THREE.BufferAttribute(dropP, 3)); const drops = new THREE.Points(dropG, new THREE.PointsMaterial({ color:'#eafaff', size:.34, transparent:true, opacity:.85 })); drops.frustumCulled = false; scene.add(drops); let dropLive = 0;
function splash(k) { for (let i = 0; i < DN; i++) { const a = Math.random() * 6.28, r = Math.random(); dropP[i * 3] = P.x + Math.cos(a) * .5; dropP[i * 3 + 1] = WATER + .1; dropP[i * 3 + 2] = P.z + Math.sin(a) * .5; dropV[i] = [Math.cos(a) * r * 6 * k, (4 + Math.random() * 10) * k, Math.sin(a) * r * 6 * k]; } dropLive = 2; tone(500, .25, .08, 120, 0, 'sine'); tone(220, .5, .05, 60, .03, 'sawtooth'); }

/* ---------- camera ---------- */
const cam = new THREE.Vector3(), look = new THREE.Vector3(); let fov = 58, dist = 7.5, shotT = 0;
function snapCam() { look.set(P.x, P.y + 1.7, P.z); cam.set(0, 0, 0); dist = zoom; }
function moveCam(dt, x, y, z) {
  if (!playing) { shotT += dt; const a = .12 + Math.sin(shotT * .09) * .2, r = innerHeight > innerWidth ? 6.4 : 5.2; look.set(x, y + 1.15, z); camera.position.set(x + Math.sin(a) * r, 0, z + Math.cos(a) * r); camera.position.y = Math.max(y + 1.5, ground(camera.position.x, camera.position.z) + .9); camera.lookAt(look.x, look.y - (innerHeight > innerWidth ? 1.1 : .75), look.z); return; }
  const gl = P.mode === 'glide', hs = Math.hypot(P.vx, P.vz);
  if (gl && now - dragT > .9) yaw += angD(yaw, P.a) * (1 - Math.exp(-2.4 * dt)); else if (hs > 3 && now - dragT > 1.4 && P.mode === 'ground') yaw += clamp(angD(yaw, P.a), -1, 1) * (1 - Math.exp(-.55 * dt));
  if (gl && now - dragT > .9) pitch = damp(pitch, .3, 1.5, dt);
  look.x = damp(look.x, x, 18, dt); look.z = damp(look.z, z, 18, dt); look.y = damp(look.y, y + 1.7, P.mode === 'air' && P.vy < -10 ? 26 : 11, dt);
  dist = damp(dist, zoom * (gl ? 1.35 : P.mode === 'climb' ? 1.15 : 1), 3, dt); const cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp; let D = dist; for (let k = 1; k <= 12; k++) { const t = dist * k / 12, a = look.x + dx * t, b = look.y + dy * t, c = look.z + dz * t; if (ground(a, c) > b - .5) { D = Math.max(1.8, dist * (k - 1) / 12); break; } }
  cam.w = damp(cam.w ?? D, D, D < (cam.w ?? D) ? 22 : 4, dt); camera.position.set(look.x + dx * cam.w, look.y + dy * cam.w, look.z + dz * cam.w); camera.position.y = Math.max(camera.position.y, ground(camera.position.x, camera.position.z) + .5, camera.position.y < WATER + .5 ? WATER + .5 : -1e9); camera.lookAt(look);
  const want = 58 + (gl ? clamp((P.spd - 12) * .9, 0, 12) : P.mode === 'air' ? clamp(-P.vy * .5, 0, 14) : 0) + (camera.aspect < 1 ? 8 : 0); fov = damp(fov, want, 3, dt); if (Math.abs(camera.fov - fov) > .02) { camera.fov = fov; camera.updateProjectionMatrix(); }
}

/* ---------- the loop ---------- */
let now = 0, last = 0, acc = 0, fpsN = 0, fpsT = 0, slow = 0, fast = 0;
function frame(ms) {
  const t = ms / 1000, raw = Math.min(.25, t - last || .016); last = t; const dt = Math.min(raw, .05); now += dt; acc += dt;
  while (acc >= 1 / 120) { step(1 / 120); acc -= 1 / 120; }
  const u = acc * 120, x = lerp(P.px, P.x, u), y = lerp(P.py, P.y, u), z = lerp(P.pz, P.z, u);
  U.time.value = now; U.who.value.set(x, y, z);
  squash = Math.max(0, squash - dt * 5); S.root.position.set(x, y, z); S.root.rotation.y = P.a; S.lit.value = Math.abs(x - BR.x) < 7 && y > 0 ? 1 : bil(SH, x, z);
  poseSquatchy(S, dt, now, { mode:P.mode, speed:Math.hypot(P.vx, P.vz) / 8.4, vy:P.vy, bank:P.bank, squash, dive:P.mode === 'glide' ? clamp((P.spd - 17) / 8, -1, 1) : 0 });
  moveCam(dt, x, y, z);
  sun.target.position.set(x, y, z); sun.position.copy(SUN).multiplyScalar(120).add(sun.target.position);
  for (const r of rings) { if (r.got && r.m.visible) { r.t += dt; r.m.scale.setScalar(1 + r.t * 1.6); r.m.material.transparent = true; r.m.material.opacity = 1 - r.t * 1.6; if (r.t > .6) r.m.visible = false; } } for (const c of cones) c.m.rotation.y = now * 1.6;
  if (dropLive > 0) { dropLive -= dt; for (let i = 0; i < DN; i++) { const v = dropV[i]; v[1] -= 22 * dt; for (let k = 0; k < 3; k++) dropP[i * 3 + k] += v[k] * dt; if (dropP[i * 3 + 1] < WATER - .2) dropP[i * 3 + 1] = -999; } dropG.attributes.position.needsUpdate = true; }
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  if (wind) wind.gain.value = damp(wind.gain.value, mute || !playing ? 0 : clamp(Math.hypot(P.vx, P.vy, P.vz) / 60 - .08, .015, .4), 4, dt);
  renderer.render(scene, camera);
  // frame rate readout, and picture sharpness that eases down (or back up) to keep the game smooth
  fpsN++; fpsT += raw; if (fpsT >= .5) { const f = fpsN / fpsT; $('stats').textContent = `${Math.round(f)} fps`; fpsN = fpsT = 0; if (playing) { slow = f < 50 ? slow + 1 : 0; fast = f > 58 ? fast + 1 : 0; if (slow >= 3 && res > .8) { res = Math.max(.8, res * .85); slow = 0; resize(); } else if (fast >= 16 && res < maxRes && !frame.dropped) { res = Math.min(maxRes, res * 1.1); fast = 0; frame.dropped = true; resize(); } } }
}

/* ---------- start up ---------- */
const beat = () => new Promise(r => setTimeout(r, 0));
(async () => {
  try {
    await beat(); makeGround(); await beat();
    const lt = await new THREE.TextureLoader().loadAsync(LAND); lt.colorSpace = THREE.SRGBColorSpace; lt.flipY = false; lt.anisotropy = 4; U.land.value = lt;
    buildTerrain(); buildRiver(); buildBridge(); buildGoals(); await beat(); buildPlants(); buildGrass(); await beat();
    S = buildSquatchy(PHONE ? 10 : 16, U.noise); scene.add(S.root); place(64, 6, Math.PI); resize(); score();
    renderer.compile(scene, camera); renderer.setAnimationLoop(frame);
    $('go').disabled = false; $('go').textContent = 'Play'; $('how').textContent = document.body.classList.contains('touch') ? 'Left thumb moves, right thumb looks around. Tap Jump in the air to open your leaf, and push into a cliff to climb it.' : 'WASD or arrows move, drag to look, Space jumps. Press Space in the air to open your leaf, and push into a cliff to climb it.';
    $('go').onclick = () => { audio(); playing = true; document.body.classList.add('play'); home(); };
  } catch (e) { console.error(e); $('go').textContent = 'The canyon could not load'; $('how').textContent = 'This test needs WebGL 2 and a connection to load Three.js. Try reloading the page.'; }
})();
window.TEST = { P, inp, keys, set:(o) => { if ('yaw' in o) yaw = o.yaw; if ('pitch' in o) pitch = o.pitch; if ('zoom' in o) zoom = o.zoom; dragT = 1e9; }, place, renderer, ground, WATER, camera, step, snapCam, get S() { return S; } };
