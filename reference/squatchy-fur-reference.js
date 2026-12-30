// Squatchy in Three.js: his own joints and sculpted parts from the Babylon game, with new shell fur drawn on the graphics card.
import * as THREE from 'three';
import { RIG, BIN } from './squatchy.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

export function buildSquatchy(layers, noise) {
  const bin = Uint8Array.from(atob(BIN), c => c.charCodeAt(0)).buffer, lit = { value:1 }, root = new THREE.Group();
  const shade = m => { m.onBeforeCompile = s => { s.uniforms.lit = lit; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float lit;').replace('#include <opaque_fragment>', 'outgoingLight*=mix(vec3(.5,.56,.68),vec3(1.),lit);\n#include <opaque_fragment>'); }; return m; };
  const bones = RIG.bones.map(b => { const n = new THREE.Group(); n.position.set(...b.p); n.rotation.set(...b.r, 'YXZ'); n.scale.setScalar(b.s); return n; });
  RIG.bones.forEach((b, i) => (b.par < 0 ? root : bones[b.par]).add(bones[i]));
  const evenFaces = m => { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal*=faceDirection;'); }; m.customProgramCacheKey = () => 'skin'; return m; };   // the sculpted meshes mix windings, so trust their stored normals
  const skin = evenFaces(shade(new THREE.MeshLambertMaterial({ vertexColors:true, side:THREE.DoubleSide, emissive:'#2a1806' })));
  for (const s of RIG.sculpt) {
    const g = new THREE.BufferGeometry(), P = new Int16Array(bin, s.P, s.v * 3), C = new Uint8Array(bin, s.C, s.v * 3), p = new Float32Array(s.v * 3), c = new Float32Array(s.v * 3); for (let i = 0; i < p.length; i++) { p[i] = P[i] / 32767 * s.m; c[i] = C[i] / 255; } for (let i = 0; i < c.length; i += 3) { const k = new THREE.Color().setRGB(c[i], c[i + 1], c[i + 2], THREE.SRGBColorSpace); c[i] = k.r; c[i + 1] = k.g; c[i + 2] = k.b; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin, s.Q, s.v * 3), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, s.I, s.i), 1));
    const m = new THREE.Mesh(g, skin); m.position.set(s.t[1], s.t[2], s.t[3]); m.rotation.set(s.t[4], s.t[5], s.t[6], 'YXZ'); m.castShadow = true; bones[s.t[0]].add(m);
  }
  for (const s of RIG.solid) {
    const [b, x, y, z, a, c, d, sx, sy, sz, r, g, bl] = s, k = new THREE.Color().setRGB(r, g, bl, THREE.SRGBColorSpace), white = r > .95 && g > .95, blush = r > .8 && g < .6;
    const m = new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 14), white ? new THREE.MeshBasicMaterial({ color:'#d9d6d0' }) : shade(new THREE.MeshLambertMaterial({ color:k, transparent:blush, opacity:blush ? .45 : 1 }))); m.position.set(x, y, z); m.rotation.set(a, c, d, 'YXZ'); m.scale.set(sx, sy, sz); bones[b].add(m);
  }
  // fur: every furry lump on a joint is baked into one mesh, then drawn many times, each copy a little further out and with fewer hairs left
  const by = new Map(); RIG.fur.forEach(f => (by.get(f[0]) || by.set(f[0], []).get(f[0])).push(f));
  const mat = (kind) => { const m = new THREE.MeshLambertMaterial({ color:'#ffffff' }); m.onBeforeCompile = s => {
    s.uniforms.lit = lit; s.uniforms.tnoise = { value:noise }; s.uniforms.wind = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float layer; uniform vec3 wind; varying float vh; varying vec3 vb, vf;`).replace('#include <begin_vertex>', `vh=layer; vb=position; vf=normal; vec3 transformed=position+normal*(layer*${kind === 'head' ? '.05' : '.058'}-.02); { vec3 pull=(vec4(vec3(0.,-.03,0.)+wind,0.)*modelMatrix).xyz; transformed+=pull*layer*layer; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vh; varying vec3 vb, vf; uniform float lit; uniform sampler2D tnoise;
      float h31(vec3 p){ p=fract(p*.3183099+vec3(.71,.113,.419)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float el(vec2 p,vec2 c,vec2 r){ return length((p-c)/r); }`)
      .replace('#include <color_fragment>', `
      vec3 q=mat3(.66,-.42,.62,.71,.62,-.33,-.24,.66,.71)*vb*58.; q+=(texture2D(tnoise,vb.xy*2.3).rgb-.5)*3.+(texture2D(tnoise,vb.zy*2.1+.4).gbr-.5)*3.; vec3 cell=floor(q), fr=fract(q)-.5; float hs=h31(cell); fr+=(vec3(hs,fract(hs*7.3),fract(hs*13.7))-.5)*.45; float len=.45+.55*hs; float clump=texture2D(tnoise,vb.xy*1.6+vb.z).r; len*=.7+.45*clump;
      ${kind === 'head' ? 'if(vb.z<-.12){ vec2 f=vb.xy/.0102; if(min(min(el(f,vec2(-9.5,1.),vec2(14.,15.)),el(f,vec2(9.5,1.),vec2(14.,15.))),el(f,vec2(0.,-17.),vec2(21.5,16.)))<1.) discard; }' : ''}
      ${kind === 'torso' ? 'if(vb.z<-.1){ vec2 f=vb.xy/.0102; if(el(f,vec2(0.,12.),vec2(17.6,20.6))<1.) discard; }' : ''}
      ${kind === 'foot' ? 'if(vb.y<-.075) discard;' : ''}
      if(vh>.0){ if(vh>len) discard; if(length(fr)>.66*(1.-vh*.72/len)) discard; }
      vec3 dk=vec3(.3,.085,.012), mid=vec3(.61,.2,.028), lt=vec3(.84,.36,.085); diffuseColor.rgb=mix(dk,mix(mid,lt,hs*.6+clump*.35),smoothstep(0.,.8,vh)*.85+.15);`)
      .replace('#include <opaque_fragment>', `outgoingLight*=mix(vec3(.5,.56,.68),vec3(1.),lit); outgoingLight+=vec3(.5,.24,.08)*pow(1.-abs(normalize(vNormal).z),3.)*vh*(.25+.5*lit);\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'fur' + kind; return m; };
  const feet = new Set(RIG.sculpt.filter(q => q.name === 'foot').map(q => q.t[0])), wind = { value:new THREE.Vector3() }, mats = {};
  for (const [b, list] of by) {
    const pos = [], nor = [], idx = [], E = new THREE.Euler(), Q = new THREE.Quaternion(), v = new THREE.Vector3();
    for (const [, x, y, z, a, c, d, sx, sy, sz] of list) { const big = Math.max(sx, sy, sz) > .8, g = new THREE.SphereGeometry(.5, big ? 32 : 18, big ? 22 : 12), base = pos.length / 3; Q.setFromEuler(E.set(a, c, d, 'YXZ')); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { v.set(p.getX(i) * (sx - .05), p.getY(i) * (sy - .05), p.getZ(i) * (sz - .05)).applyQuaternion(Q); pos.push(v.x + x, v.y + y, v.z + z); v.set(p.getX(i) / sx, p.getY(i) / sy, p.getZ(i) / sz).normalize().applyQuaternion(Q); nor.push(v.x, v.y, v.z); } for (const i of g.index.array) idx.push(base + i); }
    const kind = b === RIG.head ? 'head' : b === RIG.torso ? 'torso' : feet.has(b) ? 'foot' : 'limb', g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.setAttribute('layer', new THREE.InstancedBufferAttribute(Float32Array.from({ length:layers }, (_, i) => i / (layers - 1)), 1)); g.instanceCount = layers;
    const m = new THREE.Mesh(g, mats[kind] ||= mat(kind)); m.frustumCulled = false; m.receiveShadow = false; bones[b].add(m);
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', g.attributes.position); cg.setIndex(g.index); const cast = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ colorWrite:false, depthWrite:false })); cast.castShadow = true; bones[b].add(cast);
  }
  // the gliding leaf
  const leaf = new THREE.Group(); { const g = new THREE.PlaneGeometry(4.6, 2.7, 24, 14).rotateX(-Math.PI / 2), p = g.attributes.position, col = []; for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i); const u = x / 2.3, w = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 2.4))); z *= w; p.setXYZ(i, x, -u * u * .75 - z * z * .16 + Math.abs(Math.sin(u * 9 + Math.abs(z) * 1.5)) * .06, z); const v = Math.abs(z) < .07 || Math.abs(Math.sin(u * 9 + Math.abs(z) * 1.5)) < .16 ? .72 : 1; col.push(.2 * v + (1 - v) * .4, .46 * v + (1 - v) * .8, .07 * v + (1 - v) * .2); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, shade(new THREE.MeshLambertMaterial({ vertexColors:true, side:THREE.DoubleSide }))); m.castShadow = true; leaf.add(m); leaf.position.y = 3.15; leaf.scale.setScalar(.001); }
  root.add(leaf);
  const g = k => Array.isArray(RIG[k]) ? RIG[k].map(i => bones[i]) : bones[RIG[k]];
  return { root, model:bones[0], legs:g('legs'), knees:g('knees'), arms:g('arms'), elbows:g('elbows'), fingers:g('fingers'), head:g('head'), torso:g('torso'), eyes:g('eyes'), baseY:bones[0].position.y, leaf, wind:wind.value, lit, ph:0, w:{ air:0, glide:0, swim:0, climb:0 }, sp:0, blink:2, look:0, lookTo:0, lookT:1, leafK:0 };
}

// blend between walking, jumping, gliding, swimming and climbing (turns about x and y are mirrored from the Babylon version)
export function poseSquatchy(S, dt, t, o) {
  const e = k => 1 - Math.exp(-k * dt), w = S.w; for (const k in w) w[k] = lerp(w[k], o.mode === k ? 1 : 0, e(k === 'glide' ? 7 : 11));
  S.sp = lerp(S.sp, o.mode === 'glide' ? 0 : Math.min(1.1, o.speed), e(9)); const sp = S.sp, free = clamp(1 - w.air - w.glide - w.swim - w.climb, 0, 1), mv = ss(.03, .18, sp) * free, run = ss(.45, .95, sp), idle = (1 - ss(.03, .18, sp)) * free;
  S.ph += dt * (o.mode === 'climb' ? 9 * Math.min(1, o.speed * 3 + .0) : o.mode === 'swim' ? 5 + sp * 5 : sp > .02 ? 4 + sp * 8.5 : 0); const s1 = Math.sin(S.ph), c1 = Math.cos(S.ph), amp = mv * (.6 + run * .5), up = w.air * clamp(o.vy / 9, 0, 1), fall = w.air * clamp(-o.vy / 9, 0, 1), hang = w.glide, sway = Math.sin(t * 1.9) * .12;
  S.lookT -= dt; if (S.lookT < 0) { S.lookT = 1.5 + Math.random() * 3; S.lookTo = Math.random() < .35 ? 0 : (Math.random() - .5) * 1.2; } S.look = lerp(S.look, S.lookTo * idle, e(3.5));
  S.legs.forEach((l, i) => { const s = i ? -1 : 1, v = s * s1; l.rotation.x = v * amp * .95 - (up * (i ? .35 : .75) + fall * (i ? -.35 : .15)) * -1 + hang * (-.55 + sway * s * .7 - o.dive * .35) + w.swim * (-.9 + Math.sin(S.ph * 1.5 + i * 3.1) * .4) + w.climb * (.75 + v * .5); l.rotation.z = -s * -1 * (w.climb * .28 + hang * .05);
    S.knees[i].rotation.x = -(.08 + Math.max(0, Math.sin(S.ph + (i ? Math.PI : 0) + .9)) * (.75 + run * .8) * mv + up * (i ? .9 : 1.3) + fall * .4 + Math.sin(o.squash * Math.PI) * .6 + hang * .5 + w.climb * (1.35 + v * .5) + w.swim * .5); });
  S.arms.forEach((a, i) => { const s = i ? 1 : -1, v = (i ? 1 : -1) * s1, flap = fall * (.95 + Math.sin(t * 17) * .16);
    a.rotation.x = -(v * amp * (.65 + run * .5) - w.climb * (2.3 + v * .55) - w.swim * (1.35 + Math.sin(S.ph + i * Math.PI) * .9)) - 0; a.rotation.z = s * (up * 1.2 + flap + hang * 1.95 + .04 * Math.sin(t * 2) - .4 * (1 - Math.max(up, flap, hang)) + w.climb * .3 + w.swim * .25);
    S.elbows[i].rotation.x = .18 + run * .95 * mv + sp * .25 * mv + Math.max(0, v) * .45 * mv + up * .5 + fall * .25 + w.climb * (.9 - v * .5) + hang * .12; });
  const m = S.model; m.position.y = S.baseY + (.5 - .5 * Math.cos(2 * S.ph)) * (.05 + run * .1) * mv + w.climb * 0; m.position.z = 0;
  m.rotation.x = -(.04 + run * .18) * mv - hang * (.25 + o.dive * .55) - w.swim * (.55 + sp * .5) + w.climb * .06; m.rotation.z = s1 * .04 * mv + hang * (o.bank * -.0 + sway * .5) + Math.sin(t * .55) * .025 * idle; S.root.rotation.z = 0;
  m.rotation.y = 0; const q = Math.sin(o.squash * Math.PI) * .22; m.scale.set(1 + q, 1 - q, 1 + q); S.torso.scale.y = 1 + Math.sin(t * 2.2) * .018 * (1 - sp);
  S.head.rotation.x = (.04 + run * .18) * mv * .6 + up * .2 - fall * .2 + hang * (.2 + o.dive * .4) + w.swim * .8 + w.climb * .25; S.head.rotation.y = S.look; S.head.rotation.z = Math.sin(t * 1.3) * .05 * idle;
  S.blink -= dt; S.eyes.forEach(a => { a.scale.y = S.blink < .12 ? .14 : 1; }); if (S.blink < 0) S.blink = 2.5 + Math.random() * 3;
  S.root.rotation.order = 'YXZ'; S.root.rotation.z = o.bank * .55 * hang * -1 * -1; S.leafK = lerp(S.leafK, o.mode === 'glide' ? 1 : 0, e(12)); S.leaf.scale.setScalar(Math.max(.001, S.leafK)); S.leaf.visible = S.leafK > .02; S.leaf.position.y = 2.2 + S.leafK * .95; S.leaf.rotation.x = -o.dive * .25 + Math.sin(t * 2.3) * .03;
  const k = clamp(o.mode === 'glide' ? .8 : sp * .35 + fall * .8, 0, 1), y = S.root.rotation.y; S.wind.set(Math.sin(y) * .035 * k + Math.sin(t * 7) * .004, fall * .04, Math.cos(y) * .035 * k + Math.cos(t * 6) * .004);
}
