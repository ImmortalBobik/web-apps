// Everything on the mountain that is not Carter: terrain, sky, trees, props, avalanche and particles.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

export const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;
export const uT = { value: 0 };

/* ---------- the mountain: s is metres downhill, world z = -s ---------- */
export const mid = (s) => Math.sin(s * 0.011) * 11 + Math.sin(s * 0.027 + 1) * 4;
export const half = (s) => 14.5 - Math.min(3, Math.max(0, s) * 0.0008);
export function H(x, s) {
  const d = Math.abs(x - mid(s)) - half(s), berm = d <= 0 ? 0 : d < 7 ? d * d * 0.055 : 2.7 + (d - 7) * 0.62;
  return -0.3 * s + Math.sin(s * 0.045) * 0.9 + Math.sin(s * 0.021 + 1) * 1.8 + Math.sin(x * 0.33 + s * 0.17) * 0.13 + Math.sin(x * 0.21 - s * 0.26) * 0.1 + berm + (d > 0 ? Math.sin(x * 0.6 + s * 0.5) * 0.25 * Math.min(1, d / 6) : 0);
}
export function normalAt(x, s, out) { const e = 0.35; return out.set(H(x - e, s) - H(x + e, s), 2 * e, H(x, s + e) - H(x, s - e)).normalize(); }

/* ---------- geometry kit: merge coloured parts into one mesh ---------- */
const C = new THREE.Color(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
export function kit(parts) {
  return mergeGeometries(parts.map(([g, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], k = 1]) => {
    let q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(M4.compose(V1.set(...p), Q.setFromEuler(E.set(...r)), V2.set(...s)));
    for (const n of Object.keys(q.attributes)) if (n !== "position" && n !== "normal") q.deleteAttribute(n);
    C.set(color).multiplyScalar(k); const n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([C.r, C.g, C.b], i * 3); q.setAttribute("color", new THREE.BufferAttribute(a, 3)); return q;
  }));
}
export const rbox = (w, h, d, r = 0.04, n = 3) => new RoundedBoxGeometry(w, h, d, n, r), cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, n = 2) => new THREE.IcosahedronGeometry(r, n);
export class Pool {
  // many copies of one prop, refilled every frame
  constructor(scene, layers, cap) { this.m = layers.map(([g, m, shadow = true]) => { const i = new THREE.InstancedMesh(g, m, cap); i.castShadow = shadow; i.receiveShadow = shadow; i.frustumCulled = false; i.count = 0; scene.add(i); return i; }); this.cap = cap; this.n = 0; }
  add(mat) { if (this.n >= this.cap) return; for (const m of this.m) m.setMatrixAt(this.n, mat); this.n++; }
  flush() { for (const m of this.m) { m.count = this.n; m.instanceMatrix.needsUpdate = true; } this.n = 0; }
}

export const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
export const gloss = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 1.4 });
export const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85, envMapIntensity: 2 });
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
const twinkle = new THREE.MeshBasicMaterial({ vertexColors: true });
twinkle.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.vertexShader = "uniform float uT;\n" + s.vertexShader.replace("#include <color_vertex>", "#include <color_vertex>\n vColor.rgb *= 0.35 + 0.95 * smoothstep(-0.3, 0.6, sin(uT * 3.0 + dot(floor(position * 2.3), vec3(1.7, 2.9, 4.1)) + float(gl_InstanceID)));"); };

/* ---------- props ---------- */
function treeGeometry(tiers, spikes) {
  const p = [], c = [], n = [], push = (a, ca) => { p.push(...a); c.push(...ca); }; const snow = [0.86, 0.93, 1.0];
  for (let t = 0; t < tiers; t++) {
    const q = t / (tiers - 1), y = 0.55 + q * 4.1, R = lerp(1.8, 0.42, Math.pow(q, 0.85)), up = lerp(1.25, 0.95, q), g = [0.025 + q * 0.02, 0.15 + q * 0.05, 0.1 + q * 0.02], ring = []; const off = rand(0, 1);
    for (let i = 0; i < spikes; i++) { const a = ((i + off) / spikes) * TAU, out = i % 2 ? 0.7 : rand(0.92, 1.08); ring.push({ a, tip: [Math.cos(a) * R * out, y - (i % 2 ? 0 : rand(0.16, 0.34)), Math.sin(a) * R * out], m: [Math.cos(a) * R * 0.52, y + up * 0.42 + rand(-0.03, 0.05), Math.sin(a) * R * 0.52], w: rand(0.55, 1) }); }
    const top = [0, y + up, 0], mix = (w) => g.map((v, k) => lerp(v, snow[k], w));
    for (let i = 0; i < spikes; i++) { const a = ring[i], b = ring[(i + 1) % spikes], ca = mix(a.w), cb = mix(b.w), ta = mix(i % 2 ? 0.02 : 0.2), tb = mix(i % 2 ? 0.2 : 0.02); push(top, snow); push(b.m, cb); push(a.m, ca); push(a.m, ca); push(b.m, cb); push(a.tip, ta); push(b.m, cb); push(b.tip, tb); push(a.tip, ta); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
  return mergeGeometries([g, kit([[cyl(0.16, 0.24, 1.4, 8), "#4a2e1e", [0, 0.45, 0]]])]);
}
const NEON = ["#ff3528", "#ffb01f", "#2bff7a", "#2a8bff", "#ff3ec8"];
function bulbGeometry() { const b = ball(0.085, 1), out = []; for (let i = 0; i < 46; i++) { const q = i / 46, y = 0.85 + q * 4.1, r = lerp(1.68, 0.3, q) * 0.93, a = i * 0.86; out.push([b, NEON[i % 5], [Math.cos(a) * r, y - 0.06, Math.sin(a) * r], [0, 0, 0], [1, 1, 1], 5]); } const st = new THREE.OctahedronGeometry(0.34, 0); out.push([st, "#ffd257", [0, 5.95, 0], [0, 0, 0], [1, 1.35, 0.55], 5], [st, "#ffd257", [0, 5.95, 0], [0, 0, 0], [1.35, 0.6, 0.45], 5]); return kit(out); }

export const GIFTS = [["#e8281e", "#ffcf4a"], ["#1f6fff", "#f4f7ff"], ["#0fa968", "#ff4438"], ["#7a3cf0", "#ffcf4a"], ["#ff5fa8", "#ffffff"]];
function giftGeometry([a, b]) {
  const bow = new THREE.TorusGeometry(0.15, 0.05, 8, 18), body = [[rbox(0.62, 1.02, 0.82, 0.07), a, [0, 0.55, 0]], [rbox(0.655, 1.05, 0.13, 0.02), b, [0, 0.55, -0.2]], [rbox(0.655, 0.13, 0.85, 0.02), b, [0, 0.34, 0]], [bow, b, [0.13, 1.17, -0.2], [0, 0.2, 0.5], [1.2, 0.8, 1]], [bow, b, [-0.13, 1.17, -0.2], [0, -0.2, -0.5], [1.2, 0.8, 1]], [ball(0.08), b, [0, 1.12, -0.2]]];
  for (const q of [-1, 1]) body.push([rbox(0.03, 0.46, 0.42, 0.012), "#07080c", [q * 0.31, 0.72, 0.15]]);
  const fan = new THREE.TorusGeometry(0.1, 0.022, 8, 24), lights = [], rgb = ["#ff2f6d", "#18d8ff"]; for (const y of [0.83, 0.6]) { lights.push([fan, rgb[y > 0.7 ? 0 : 1], [0, y, 0.415], [0, 0, 0], [1, 1, 1], 4]); for (const q of [-1, 1]) lights.push([fan, rgb[y > 0.7 ? 1 : 0], [q * 0.33, y, 0.15], [0, Math.PI / 2, 0], [1, 1, 1], 4]); } return [kit(body), kit(lights)];
}
function sinkGeometry() { const o = [[rbox(2.1, 0.32, 1.3, 0.05), "#8d98aa", [0, 0.35, 0]]]; for (let i = 0; i < 11; i++) o.push([rbox(0.075, 1.35, 1.15, 0.02, 1), "#cbd5e4", [-0.9 + i * 0.18, 1.12, 0]]); for (const q of [-0.36, 0.36]) o.push([cyl(0.075, 0.075, 2.3, 12), "#d9793a", [0, 1.1, q], [0, 0, Math.PI / 2]]); return kit(o); }
const drift = (w, d, n) => { const o = []; for (let i = 0; i < n; i++) o.push([ball(0.5, 3), "#eaf3ff", [rand(-w, w), 0, rand(-d, d)], [0, 0, 0], [rand(0.8, 1.4), rand(0.35, 0.7), rand(0.8, 1.2)]]); return o; };
function plowGeometry() {
  const body = [[rbox(1.35, 0.75, 1.5, 0.14), "#ff9d14", [0, 1.02, 0.05]], [rbox(1.0, 0.62, 0.8, 0.12), "#ffb53d", [0, 1.62, 0.2]], [rbox(0.82, 0.38, 0.1, 0.05), "#0a0c12", [0, 1.66, -0.2]], [rbox(1.9, 0.72, 0.16, 0.06), "#e8281e", [0, 0.55, -1.12], [0.22, 0, 0]], [rbox(0.18, 0.18, 0.7, 0.04), "#30343f", [0, 0.6, -0.85]], [cyl(0.03, 0.03, 0.5, 8), "#30343f", [0.32, 2.1, 0.35]]];
  for (const q of [-1, 1]) { body.push([rbox(0.4, 0.55, 1.9, 0.24), "#20242e", [q * 0.62, 0.34, 0.05]]); for (let i = 0; i < 3; i++) body.push([cyl(0.17, 0.17, 0.44, 16), "#8b94a6", [q * 0.62, 0.34, -0.5 + i * 0.55], [0, 0, Math.PI / 2]]); }
  const eye = ball(0.1, 2); return [kit(body), kit([[eye, "#ff3020", [-0.2, 1.67, -0.24], [0, 0, 0.3], [1.5, 0.8, 0.5], 6], [eye, "#ff3020", [0.2, 1.67, -0.24], [0, 0, -0.3], [1.5, 0.8, 0.5], 6], [ball(0.11, 2), "#ffaa20", [0.32, 2.38, 0.35], [0, 0, 0], [1, 1, 1], 7]])];
}
function rampGeometry() {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(2.6, 0.1, 4.2, 1.5); s.lineTo(4.5, 1.5); s.lineTo(4.5, 0); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 5.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 14 }); g.rotateY(Math.PI / 2); g.translate(-2.6, 0, 2.2);
  const l = []; for (let i = 0; i < 4; i++) { const u = 0.22 + i * 0.2, z = 2.2 - u * 4.2, y = 1.5 * Math.pow(u, 1.9) + 0.13, tilt = Math.min(0.72, u * 0.75); for (const q of [-1, 1]) l.push([rbox(1.05, 0.05, 0.2, 0.02, 1), "#35c8ff", [q * 0.42, y, z + 0.18], [tilt, -q * 0.6, 0], [1, 1, 1], 4]); } for (const q of [-1, 1]) l.push([rbox(0.09, 0.09, 0.1, 0.03, 1), "#ff3ec8", [q * 2.6, 1.55, -2.2], [0, 0, 0], [1, 1, 1], 5]); l.push([rbox(5.2, 0.09, 0.09, 0.03, 1), "#ff3ec8", [0, 1.55, -2.28], [0, 0, 0], [1, 1, 1], 5]); return [kit([[g, "#4aa8ff"]]), kit(l)];
}
export const GATE = 4.6;
function gateGeometry() {
  const b = [], l = []; for (const q of [-1, 1]) { for (let i = 0; i < 16; i++) b.push([cyl(0.27, 0.27, 0.4, 20), i % 2 ? "#f7f9ff" : "#e8281e", [q * GATE, 0.2 + i * 0.4, 0], [0, 0, 0.12 * (i % 2 ? 1 : -1)]]); b.push([ball(0.75, 3), "#eaf3ff", [q * GATE, 0.05, 0], [0, 0, 0], [1.3, 0.6, 1.3]]); }
  const N = 26; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI, x = -Math.cos(a) * GATE, y = 6.3 + Math.sin(a) * 2.3; for (let k = 0; k < 3; k++) b.push([ball(0.36, 1), k ? "#0c6b45" : "#11885a", [x + rand(-0.15, 0.15), y + rand(-0.15, 0.15), rand(-0.2, 0.2)], [rand(0, 3), rand(0, 3), 0]]); l.push([ball(0.15, 2), NEON[i % 5], [x, y - 0.1, 0.36], [0, 0, 0], [1, 1, 1], 6], [ball(0.15, 2), NEON[(i + 2) % 5], [x, y - 0.1, -0.36], [0, 0, 0], [1, 1, 1], 6]); if (i % 4 === 2) b.push([ball(0.26, 3), i % 8 === 2 ? "#e8281e" : "#ffcf4a", [x, y - 0.55, 0]]); }
  const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.46 : 1.1, a = (i / 10) * TAU + Math.PI / 2; i ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); } l.push([new THREE.ExtrudeGeometry(st, { depth: 0.22, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 2 }), "#ffc23a", [0, 9.7, -0.11], [0, 0, 0], [1, 1, 1], 4]); return [kit(b), kit(l)];
}

export function makeProps(scene, small) {
  const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), snow = new THREE.MeshStandardMaterial({ color: "#eaf3ff", roughness: 0.8 }), ice = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, transmission: 0, emissive: "#0b4a9a", emissiveIntensity: 0.5 });
  const gate = gateGeometry(), plow = plowGeometry(), ramp = rampGeometry(), trees = small ? [6, 12] : [8, 18];
  return {
    tree: new Pool(scene, [[treeGeometry(...trees), wood], [bulbGeometry(), twinkle, false]], 90), sink: new Pool(scene, [[sinkGeometry(), steel], [kit(drift(1.0, 0.5, 7)), solid]], 50),
    bot: new Pool(scene, [[plow[0], gloss], [plow[1], glow, false]], 30), ramp: new Pool(scene, [[ramp[0], ice], [ramp[1], glow, false]], 8), gate: new Pool(scene, [[gate[0], solid], [gate[1], twinkle, false]], 4),
    gift: GIFTS.map((c) => { const g = giftGeometry(c); return new Pool(scene, [[g[0], gloss], [g[1], glow, false]], 50); }), wood, snow, trees,
  };
}

/* ---------- wind-blown snow relief, baked once into a tiling normal map ---------- */
function reliefTexture() {
  const n = 256, h = new Float32Array(n * n), oct = [[6, 14, 1], [13, 22, 0.5], [40, 40, 0.24], [90, 90, 0.1]]; for (const [fx, fy, a] of oct) { const g = Float32Array.from({ length: fx * fy }, () => Math.random()), sm = (t) => t * t * (3 - 2 * t); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x / n) * fx, v = (y / n) * fy, i = Math.floor(u), j = Math.floor(v), p = sm(u - i), q = sm(v - j), at = (a1, b1) => g[(b1 % fy) * fx + (a1 % fx)]; h[y * n + x] += a * lerp(lerp(at(i, j), at(i + 1, j), p), lerp(at(i, j + 1), at(i + 1, j + 1), p), q); } }
  const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = y * n + x, gx = h[y * n + ((x + 1) % n)] - h[k], gy = h[((y + 1) % n) * n + x] - h[k]; d.set([clamp(128 + gx * 900, 0, 255), clamp(128 + gy * 900, 0, 255), 0, 255], k * 4); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ---------- terrain in recycled strips, each with its own bank of forest ---------- */
export class Terrain {
  constructor(scene, small) {
    this.L = 40; this.N = small ? 7 : 9; this.K = small ? 34 : 62; this.WX = 112; this.nx = small ? 72 : 112; this.ns = small ? 26 : 40; this.chunks = [];
    const mat = new THREE.MeshStandardMaterial({ color: "#dfeaff", roughness: 0.72, envMapIntensity: 0.7 });
    const relief = { value: reliefTexture() }; mat.onBeforeCompile = (s) => { s.uniforms.tR = relief;
      s.vertexShader = "varying vec3 vLP;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vLP = position;"); s.fragmentShader = `varying vec3 vLP; uniform sampler2D tR;
        float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }\n` + s.fragmentShader
        .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
          { vec2 g = texture2D(tR, vLP.xz * 0.1).xy + texture2D(tR, vLP.zx * 0.023).xy - 1.004; normal = normalize(normal - mat3(viewMatrix) * vec3(g.x, 0., g.y) * 0.62); }`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          { vec3 c = floor((vLP + 200.0) * 15.0); float h = h31(c), d = vViewPosition.z; if (h > 0.972 && d < 34.0) { float view = h31(c + floor(normalize(vViewPosition) * 26.0)); totalEmissiveRadiance += vec3(0.8, 0.92, 1.25) * smoothstep(0.86, 1.0, view) * 3.2 * (1.0 - d / 34.0); } totalEmissiveRadiance += vec3(0.012, 0.024, 0.06); }`);
    };
    const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), kinds = [0, 1].map(() => treeGeometry(...(small ? [5, 10] : [6, 12])));
    for (let i = 0; i < this.N; i++) { const g = new THREE.PlaneGeometry(1, 1, this.nx, this.ns), m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); const trees = kinds.map((k) => { const t = new THREE.InstancedMesh(k, bark, this.K / 2); t.castShadow = true; t.receiveShadow = !small; scene.add(t); return t; }); this.chunks.push({ m, i, at: null, trees }); }
  }
  build(c, n) {
    c.at = n; const s0 = n * this.L, p = c.m.geometry.attributes.position, nn = c.m.geometry.attributes.normal, cx = Math.round(mid(s0 + this.L / 2)); c.m.position.set(cx, 0, -s0); let k = 0;
    // finer in the middle of the run, coarser out in the forest
    for (let j = 0; j <= this.ns; j++) for (let i = 0; i <= this.nx; i++, k++) { const u = (i / this.nx) * 2 - 1, x = Math.sign(u) * (Math.abs(u) * 0.55 + Math.pow(Math.abs(u), 3) * 0.45) * this.WX * 0.5, s = this.L * (1 - j / this.ns); p.setXYZ(k, x, H(cx + x, s0 + s), -s); normalAt(cx + x, s0 + s, V1); nn.setXYZ(k, V1.x, V1.y, V1.z); }
    p.needsUpdate = nn.needsUpdate = true; const h = this.K / 2;
    for (let t = 0; t < 2; t++) { const m = c.trees[t]; for (let i = 0; i < h; i++) { const s = s0 + rand(0, this.L), side = i % 2 ? 1 : -1, d = 3 + Math.pow(Math.random(), 1.5) * 30, x = mid(s) + side * (half(s) + d), z = rand(1.05, 1.9); M4.compose(V1.set(x, H(x, s) - 0.25, -s), Q.setFromEuler(E.set(rand(-0.05, 0.05), rand(0, 6), rand(-0.05, 0.05))), V2.set(z, z * rand(0.95, 1.25), z)); m.setMatrixAt(i, M4); } m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); } c.m.geometry.computeBoundingSphere();
  }
  update(s, force) { const first = Math.floor((s - 62) / this.L); for (let n = first; n < first + this.N; n++) { const c = this.chunks[((n % this.N) + this.N) % this.N]; if (c.at !== n || force) this.build(c, n); } }
}

const NOISE = `float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.), f.x), f.y); }
    float fbm(vec2 p){ float a = .5, r = 0.; for (int i = 0; i < 5; i++) { r += a * n(p); p = p * 2.03 + 7.1; a *= .5; } return r; }`;
export class Aurora {
  constructor() { this.rt = new THREE.WebGLRenderTarget(640, 160, { type: THREE.HalfFloatType, depthBuffer: false }); this.rt.texture.wrapS = THREE.RepeatWrapping; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { uT }, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: `varying vec2 u; uniform float uT; ${NOISE}
    void main(){ float az = (u.x - .5) * 6.28318, y = u.y; vec3 v = vec3(sin(az) * sqrt(1. - y * y), y, -cos(az) * sqrt(1. - y * y)), a = vec3(0.); vec2 p = v.xz / (y + .22); for (int i = 0; i < 3; i++) { float fi = float(i), w = fbm(p * (.5 + fi * .16) + vec2(uT * .035 + fi * 5., uT * .02)), band = exp(-pow(abs(p.y * .34 + p.x * (.16 - fi * .13) + 1.02 + fi * .62 + (w - .5) * 2.6) * 2.4, 1.25)), ray = .45 + .85 * n(vec2(p.x * 7. + w * 9., uT * .5 + fi * 4.)); a += band * ray * mix(vec3(.08, 1.05, .52), vec3(.55, .2, 1.1), clamp(y * 1.5 + fi * .16 - .12, 0., 1.)); } gl_FragColor = vec4(a * smoothstep(.03, .26, y) * .72, 1.); }` })); q.frustumCulled = false; this.scene.add(q); }
  render(r) { r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(null); }
}

/* ---------- sky: stars, moon, northern lights and far-off peaks ---------- */
export const MOON = new THREE.Vector3(-0.42, 0.5, -0.76).normalize();
export function makeSky(aurora) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT, uM: { value: MOON }, tA: { value: aurora.rt.texture } }, vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }", fragmentShader: `
    varying vec3 d; uniform float uT; uniform vec3 uM; uniform sampler2D tA; ${NOISE}
    float ridge(float x, float f){ return abs(n(vec2(x * f, 3.)) - .5) * 1.1 + abs(n(vec2(x * f * 2.7, 9.)) - .5) * .5 + n(vec2(x * f * 7., 5.)) * .14; }
    void main(){
      vec3 v = normalize(d); float y = v.y; vec3 col = mix(vec3(.075, .15, .34), vec3(.008, .018, .075), smoothstep(-.05, .6, y)); col += vec3(.1, .13, .2) * exp(-max(y + .06, 0.) * 9.);
      vec2 g = vec2(atan(v.x, -v.z), asin(clamp(y, -1., 1.)));
      for (int k = 0; k < 2; k++) { float f = k == 0 ? 90. : 190.; vec2 q = g * f, c = floor(q); float r = h(c + float(k) * 17.); vec2 o = vec2(h(c + 3.), h(c + 9.)) * .6 + .2; float st = smoothstep(.16, .0, length(fract(q) - o)) * step(.955, r); col += st * (.6 + .5 * sin(uT * 2. + r * 900.)) * vec3(.85, .92, 1.1) * (k == 0 ? 1.9 : .9) * smoothstep(.02, .3, y); }
      // northern lights: tall rippling curtains
      if (y > .02) col += texture2D(tA, vec2(g.x / 6.28318 + .5, y)).rgb;
      float md = dot(v, uM), disc = smoothstep(.99905, .99925, md); col += vec3(.75, .85, 1.) * (pow(max(md, 0.), 900.) * .8 + pow(max(md, 0.), 60.) * .2); col = mix(col, vec3(1.9, 1.95, 2.1) * (.72 + .4 * (md > .999 ? fbm(v.xy * 46.) : 0.)), disc);
      // two rows of moonlit peaks and a village glowing in the valley
      if (y < .34) for (int k = 0; k < 2; k++) { float f = k == 0 ? 2.6 : 4.3, x = g.x + float(k) * 9., top = ridge(x, f) * (k == 0 ? .36 : .2) - (k == 0 ? .045 : .06), dd = top - y; if (dd > 0.) { float e = ridge(x + .012, f) - ridge(x - .012, f), lit = smoothstep(-.02, .05, -e * 1. + (n(g * vec2(60., 90.)) - .5) * .05), sn = smoothstep(.2, .0, dd - n(vec2(x * 40., y * 30.)) * .07); vec3 rock = mix(vec3(.035, .06, .15), vec3(.3, .4, .66), lit * sn); col = mix(rock, vec3(.12, .18, .36), k == 0 ? .42 : .22); col = mix(col, vec3(.11, .17, .35), smoothstep(.02, -.1, y)); } }
      if (y < .0 && y > -.13) { vec2 q = g * vec2(150., 210.), c = floor(q); float r = h(c + 40.); col += smoothstep(.22, .0, length(fract(q) - .5)) * step(.9, r) * exp(-g.x * g.x * 7.) * vec3(3.2, 1.7, .6) * (.7 + .3 * sin(uT * 3. + r * 99.)); }
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); m.frustumCulled = false; m.renderOrder = 10; return m;
}

/* ---------- the avalanche: a tumbling wall of snow ---------- */
export class Avalanche {
  constructor(scene, small) {
    const raw = ball(1, small ? 3 : 4); raw.deleteAttribute("uv"); raw.deleteAttribute("normal"); const g = mergeVertices(raw, 1e-4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { V1.fromBufferAttribute(p, i); let k = 1; for (const [f, a] of [[2.6, 0.2], [5.3, 0.13], [10.5, 0.055]]) k += a * (1 - 2 * Math.abs(Math.sin(V1.x * f + 1.3 * Math.sin(V1.y * f * 0.8)) * Math.sin(V1.y * f * 1.1 + V1.z * f) * Math.cos(V1.z * f * 0.9 + 0.5)) ); p.setXYZ(i, V1.x * k, V1.y * k, V1.z * k); } g.computeVertexNormals();
    this.n = small ? 130 : 220; this.m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: "#eef5ff", roughness: 0.95, emissive: "#5f86d8", emissiveIntensity: 0.16 }), this.n); this.m.frustumCulled = false; this.m.castShadow = false; this.m.receiveShadow = false; scene.add(this.m);
    this.b = Array.from({ length: this.n }, (_, i) => { const q = Math.random(); return { x: rand(-34, 34), q, r: rand(1.3, 3.4), t: rand(0, TAU), w: rand(1.5, 3.4), a: rand(0, 6) }; });
  }
  update(s, T) {
    this.b.forEach((b, i) => { const u = (b.t + T * b.w * 0.55) % TAU, edge = 1 - Math.pow(Math.abs(b.x) / 38, 2) * 0.45, lift = (0.5 - Math.cos(u) * 0.5) * (3.5 + 7.5 * b.q) * edge, back = b.q * 13 + Math.sin(u) * 2.6 + Math.sin(b.x * 0.4 + T * 1.7) * 1.6, x = mid(s) + b.x, r = b.r * (0.75 + 0.35 * Math.sin(u * 0.5)) * (0.8 + b.q * 0.8); M4.compose(V1.set(x, H(clamp(x, mid(s) - 26, mid(s) + 26), s - back) + lift, -(s - back)), Q.setFromEuler(E.set(-T * b.w + b.a, b.a, T * 0.4)), V2.setScalar(r)); this.m.setMatrixAt(i, M4); }); this.m.instanceMatrix.needsUpdate = true;
  }
}

/* ---------- soft particles ---------- */
export class Particles {
  constructor(scene, cap, add) {
    this.cap = cap; this.i = 0; this.d = Array.from({ length: cap }, () => ({ life: 0 })); const g = (this.g = new THREE.BufferGeometry()); this.p = new Float32Array(cap * 3); this.c = new Float32Array(cap * 4); this.s = new Float32Array(cap);
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); g.setAttribute("aC", new THREE.BufferAttribute(this.c, 4)); g.setAttribute("aS", new THREE.BufferAttribute(this.s, 1));
    this.u = { value: 800 }; this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uS: this.u }, vertexShader: `attribute vec4 aC; attribute float aS; uniform float uS; varying vec4 vC; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(420., aS * uS / max(.3, -m.z)); vC = aC; vC.a *= ${add ? "smoothstep(.4, 1.8, -m.z)" : "mix(.12, 1., smoothstep(2., 7., -m.z))"}; }`, fragmentShader: `varying vec4 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float a = ${add ? "pow(1. - r, 2.2)" : "smoothstep(1., .1, r) * (.72 + .28 * smoothstep(1., 0., length(gl_PointCoord - vec2(.4, .36)) * 2.))"}; gl_FragColor = vec4(vC.rgb, vC.a * a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); this.m.frustumCulled = false; scene.add(this.m);
  }
  emit(o) { const d = this.d[(this.i = (this.i + 1) % this.cap)]; Object.assign(d, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 6, drag: 1.2, life: 1, size: 0.3, grow: 0, a: 1, r: 0.56, gg: 0.67, b: 0.9 }, o); d.max = d.life; }
  update(dt) { for (let i = 0; i < this.cap; i++) { const d = this.d[i]; if (d.life <= 0) { this.s[i] = 0; continue; } d.life -= dt; const q = Math.exp(-d.drag * dt); d.vx *= q; d.vy = d.vy * q - d.g * dt; d.vz *= q; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; const k = Math.max(0, d.life / d.max); this.p.set([d.x, d.y, d.z], i * 3); this.c.set([d.r, d.gg, d.b, d.a * Math.min(1, k * 2.2)], i * 4); this.s[i] = d.life > 0 ? d.size + d.grow * (1 - k) : 0; } for (const n in this.g.attributes) this.g.attributes[n].needsUpdate = true; }
}
export function makeSnowfall(scene, n) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3).map(() => Math.random()); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); const u = { uT, uC: { value: new THREE.Vector3() }, uS: { value: 800 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: "uniform float uT, uS; uniform vec3 uC; varying float a; void main(){ vec3 b = vec3(44., 26., 60.); vec3 w = position * b + vec3(sin(uT * .7 + position.y * 40.) * .8, -uT * (1.6 + position.x * 1.4), 0.); w = mod(w - uC, b) - b * vec3(.5, .5, .85) + uC; vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((.05 + position.z * .05) * uS / max(.4, -mv.z), 1., 26.); a = smoothstep(.5, 3., -mv.z) * smoothstep(50., 22., -mv.z); }", fragmentShader: "varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.7, .8, .97), smoothstep(1., .2, r) * a * .85);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" })); m.frustumCulled = false; scene.add(m); return { m, u };
}
