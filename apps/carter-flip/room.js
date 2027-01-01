// The inside of a giant gaming PC: six walls, each a different part, plus the bugs that live on them.
import * as THREE from "three";
import { kit, rbox, ball, cyl, solid, gloss, steel, glow, Pool, rand, lerp } from "./kit.js";

export const S = 5, TAU = Math.PI * 2, uT = { value: 0 };
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const NORMAL = [V(0, 1, 0), V(0, -1, 0), V(1, 0, 0), V(-1, 0, 0), V(0, 0, 1), V(0, 0, -1)]; // pointing into the room
export const TINT = ["#1fe08a", "#ffa030", "#22c3ff", "#b06bff", "#ff3d5e", "#ff4fd0"];

/* a painted panel: colour map plus a glowing map */
function panel(base, paint) {
  const mk = () => { const c = document.createElement("canvas"); c.width = c.height = 1024; const g = c.getContext("2d"); g.scale(102.4, 102.4); g.lineCap = g.lineJoin = "round"; return [c, g]; }, [c, g] = mk(), [d, e] = mk(); g.fillStyle = base; g.fillRect(0, 0, 10, 10); e.fillStyle = "#000"; e.fillRect(0, 0, 10, 10); paint(g, e);
  const t = new THREE.CanvasTexture(c), u = new THREE.CanvasTexture(d); for (const q of [t, u]) { q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; } return new THREE.MeshStandardMaterial({ map: t, emissiveMap: u, emissive: "#ffffff", emissiveIntensity: 1.5, roughness: 0.5, metalness: 0.25 });
}
const line = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i < p.length; i += 2) g[i ? "lineTo" : "moveTo"](p[i], p[i + 1]); g.stroke(); };
const screws = () => { const o = []; for (const x of [-4.6, 4.6]) for (const z of [-4.6, 4.6]) o.push([cyl(0.16, 0.18, 0.08, 16), "#c8cedd", [x, 0.03, z]], [rbox(0.2, 0.03, 0.04, 0.005, 1), "#333", [x, 0.075, z]]); return o; };

function blades(n, r, color) { const o = [[cyl(r * 0.3, r * 0.34, 0.3, 28), "#1b1f2c", [0, 0, 0]]]; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; o.push([rbox(r * 0.68, 0.05, r * 0.5, 0.02, 1), color, [Math.cos(a) * r * 0.62, 0, -Math.sin(a) * r * 0.62], [0.5, a, 0, "YXZ"]]); } return kit(o); }

export function makeRoom(scene) {
  const faces = NORMAL.map((n, i) => { const g = new THREE.Group(); g.position.copy(n).multiplyScalar(-S); g.quaternion.setFromUnitVectors(UP, n); scene.add(g); return g; }), spin = [], add = (i, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; faces[i].add(m); return m; }, flat = (i, mat) => { const g = new THREE.PlaneGeometry(10, 10); g.rotateX(-Math.PI / 2); return add(i, g, mat); };
  const fan = (i, x, z, r, n, c, glowC, s) => {
    add(i, new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#05060c", roughness: 0.9 }), x, 0.01, z); const b = add(i, blades(n, r, c), gloss, x, 0.06, z); b.scale.y = 0.35; spin.push([b, s]);
    add(i, new THREE.TorusGeometry(r, 0.07, 10, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(glowC).multiplyScalar(1.7) }), x, 0.05, z); const o = []; for (let q = 0; q < 4; q++) o.push([rbox(r * 2, 0.04, 0.07, 0.01, 1), "#39405a", [0, 0.15, 0], [0, (q / 4) * Math.PI, 0]]); add(i, kit(o), steel, x, 0, z);
  };

  // 0 motherboard
  flat(0, panel("#0d3b35", (g, e) => { for (let i = 0; i < 60; i++) { let x = rand(0, 10), y = rand(0, 10); const p = [x, y]; for (let k = 0; k < 3; k++) { const d = rand(0.5, 2.2), a = (Math.floor(rand(0, 8)) * Math.PI) / 4; x += Math.cos(a) * d; y += Math.sin(a) * d; p.push(x, y); } line(g, i % 3 ? "#1b6a58" : "#2c8b6c", 0.05, ...p); if (i % 5 === 0) line(e, "#0c8f5c", 0.05, ...p); g.fillStyle = "#d8b25a"; g.beginPath(); g.arc(p[0], p[1], 0.09, 0, 7); g.arc(x, y, 0.09, 0, 7); g.fill(); } }));
  { const o = [...screws(), [rbox(2.6, 0.12, 2.6, 0.04), "#b9c2d2", [-0.2, 0.05, -0.4]], [rbox(1.9, 0.08, 1.9, 0.03), "#8e99ae", [-0.2, 0.13, -0.4]]]; for (let i = 0; i < 4; i++) o.push([rbox(0.22, 0.14, 4.2, 0.03), i % 2 ? "#1c2230" : "#2b3350", [2.5 + i * 0.5, 0.05, -1.6]]); for (const z of [2.6, 3.5]) o.push([rbox(5.4, 0.13, 0.3, 0.03), "#1c2230", [-0.6, 0.05, z]]); for (let i = 0; i < 9; i++) o.push([cyl(0.17, 0.17, 0.16, 16), i % 2 ? "#3aa0ff" : "#c8cedd", [-3.9 + (i % 3) * 0.5, 0.07, -4 + Math.floor(i / 3) * 0.5]]); add(0, kit(o), steel); }
  // 1 power supply: an orange honeycomb
  flat(1, panel("#3a2a1e", (g, e) => { for (let r = 0; r < 16; r++) for (let c = 0; c < 13; c++) { const x = c * 0.82 + (r % 2) * 0.41, y = r * 0.71, h = (q, k) => { q.beginPath(); for (let i = 0; i < 6; i++) q.lineTo(x + Math.sin((i * Math.PI) / 3) * k, y + Math.cos((i * Math.PI) / 3) * k); q.closePath(); }; h(g, 0.38); g.fillStyle = "#120c08"; g.fill(); h(e, 0.36); e.strokeStyle = (r + c) % 4 ? "#3a1c04" : "#c66a10"; e.lineWidth = 0.05; e.stroke(); } })); add(1, kit([...screws(), [rbox(3.4, 0.14, 1.7, 0.05), "#20242f", [0, 0.05, 0]], [rbox(3.1, 0.16, 0.14, 0.03), "#ffa030", [0, 0.06, 0.55]]]), steel);
  // 2 four case fans
  flat(2, panel("#16324a", (g) => { for (let i = 0; i < 20; i++) line(g, "#1d4161", 0.06, 0, i * 0.5, 10, i * 0.5); })); add(2, kit(screws()), steel); for (const x of [-2.4, 2.4]) for (const z of [-2.4, 2.4]) fan(2, x, z, 2.05, 9, "#3a5f86", "#22c3ff", x * z > 0 ? 5 : -5);
  // 3 memory with light bars
  flat(3, panel("#2a1c46", (g) => { for (let i = 0; i < 20; i++) line(g, "#35245a", 0.06, i * 0.5, 0, i * 0.5, 10); })); { const o = screws(), l = []; for (let i = 0; i < 6; i++) { const x = -3.5 + i * 1.4; o.push([rbox(0.9, 0.18, 8.6, 0.05), "#171a26", [x, 0.06, 0]]); for (let k = 0; k < 6; k++) o.push([rbox(0.62, 0.06, 0.9, 0.02), "#343b52", [x, 0.17, -3.4 + k * 1.36]]); l.push([rbox(0.1, 0.1, 8.4, 0.03), new THREE.Color().setHSL(0.68 + i * 0.045, 1, 0.6), [x + 0.52, 0.14, 0], [0, 0, 0], [1, 1, 1], 1.7]); } add(3, kit(o), steel); add(3, kit(l), glow); }
  // 4 graphics card: two huge fans in a red shroud
  flat(4, panel("#3b1220", (g, e) => { for (let i = -10; i < 20; i += 1) line(g, "#511a2c", 0.3, i, 0, i + 5, 10); line(e, "#ff2a4a", 0.12, 0.4, 5, 3, 5, 3.6, 4.2, 6.4, 5.8, 7, 5, 9.6, 5); })); add(4, kit([...screws(), [rbox(9.6, 0.1, 0.35, 0.03), "#171a26", [0, 0.04, -4.1]], [rbox(9.6, 0.1, 0.35, 0.03), "#171a26", [0, 0.04, 4.1]]]), steel); fan(4, -2.3, -1.9, 1.9, 11, "#8d2338", "#ff3d5e", -6); fan(4, 2.3, 1.9, 1.9, 11, "#8d2338", "#ff3d5e", 6);
  // 5 a keyboard wall
  const keyM = new THREE.MeshStandardMaterial({ roughness: 0.45, color: "#8a8a92" }); keyM.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor * 0.55;"); };
  flat(5, panel("#14121f", () => {})); const keys = new THREE.InstancedMesh(rbox(0.98, 0.2, 0.98, 0.07, 1), keyM, 64), m = new THREE.Matrix4(), col = new THREE.Color(); for (let i = 0; i < 64; i++) { keys.setMatrixAt(i, m.makeTranslation(-4.2 + (i % 8) * 1.2, 0.06, -4.2 + Math.floor(i / 8) * 1.2)); keys.setColorAt(i, col); } keys.receiveShadow = true; faces[5].add(keys);

  // glowing frame along all twelve edges
  const ed = []; for (let a = 0; a < 3; a++) for (const p of [-1, 1]) for (const q of [-1, 1]) { const s = [0.16, 0.16, 0.16], c = [p * S, p * S, p * S]; s[a] = 10.2; c[a] = 0; c[(a + 1) % 3] = p * S; c[(a + 2) % 3] = q * S; ed.push([rbox(...s, 0.05, 2), "#ffffff", c]); }
  const edgeM = new THREE.MeshBasicMaterial({ color: "#8040ff" }); scene.add(new THREE.Mesh(kit(ed), edgeM));

  // the heat on every wall: striped warning first, then fire
  const heat = faces.map((f) => { const u = { uT, uW: { value: 0 }, uF: { value: 0 } }, h = new THREE.Mesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: `varying vec2 v; uniform float uT, uW, uF;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){ float e = max(abs(v.x - .5), abs(v.y - .5)) * 2.; float s = smoothstep(.44, .5, abs(fract((v.x + v.y) * 5. - uT * 1.4) - .5) * 2. * .5 + .24); float fill = smoothstep(1. - uW * 1.15, 1. - uW * 1.15 + .12, e); float w = uW * fill * (.3 + .5 * s) * (.75 + .25 * sin(uT * 22.)); vec3 c = vec3(2.2, .55, .05);
vec2 p = v * 7.; float q = n(p + vec2(uT * .9, -uT * 1.3)) * .6 + n(p * 2.3 - vec2(uT * 1.7, uT)) * .4; vec3 f = mix(vec3(1., .07, .02), vec3(2.6, 1.05, .14), smoothstep(.35, .72, q)); float a = max(w, uF * (.72 + .28 * q)); gl_FragColor = vec4(mix(c, f, uF), a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); h.position.y = 0.26; h.visible = false; f.add(h); return { h, u }; });

  const c = new THREE.Color(); return { faces, heat, update(T, dt, cam, hue) { uT.value = T; for (const [b, s] of spin) b.rotation.y += s * dt; faces.forEach((f, i) => (f.visible = cam.dot(NORMAL[i]) > -S + 0.05)); c.setHSL(hue, 1, 0.55); edgeM.color.copy(c).multiplyScalar(1.15 / Math.max(0.45, c.r * 0.3 + c.g * 0.6 + c.b * 0.1)); if (faces[5].visible) { for (let i = 0; i < 64; i++) keys.setColorAt(i, col.setHSL((T * 0.22 + (i % 8) * 0.05 + Math.floor(i / 8) * 0.04) % 1, 1, 0.5)); keys.instanceColor.needsUpdate = true; } } };
}

/* ---------- bugs: they look along +x and stand on y = 0 ---------- */
const eyes = (x, y, z, r) => [[ball(r, 2), "#ffffff", [x, y, z]], [ball(r, 2), "#ffffff", [x, y, -z]], [ball(r * 0.55, 2), "#08080c", [x + r * 0.62, y + 0.02, z * 0.92]], [ball(r * 0.55, 2), "#08080c", [x + r * 0.62, y + 0.02, -z * 0.92]], [rbox(r * 1.7, 0.05, r * 1.5, 0.02, 1), "#15161d", [x + 0.04, y + r * 0.92, z], [0.45, 0, -0.5]], [rbox(r * 1.7, 0.05, r * 1.5, 0.02, 1), "#15161d", [x + 0.04, y + r * 0.92, -z], [-0.45, 0, -0.5]]];
const beetle = (a, b, x = []) => kit([[ball(0.5, 3), a, [-0.08, 0.38, 0], [0, 0, 0], [1.2, 0.84, 1]], [rbox(1.1, 0.05, 0.035, 0.01, 1), "#16161e", [-0.1, 0.8, 0]], [ball(0.13, 2), b, [-0.2, 0.69, 0.25], [0, 0, 0], [1, 0.5, 1]], [ball(0.13, 2), b, [-0.2, 0.69, -0.25], [0, 0, 0], [1, 0.5, 1]], [ball(0.1, 2), b, [-0.48, 0.56, 0.18]], [ball(0.1, 2), b, [-0.48, 0.56, -0.18]], [ball(0.3, 3), "#1c1d28", [0.48, 0.34, 0]], ...eyes(0.64, 0.46, 0.16, 0.16), [cyl(0.02, 0.025, 0.4, 8), "#1c1d28", [0.62, 0.78, 0.14], [0.35, 0, -0.4]], [cyl(0.02, 0.025, 0.4, 8), "#1c1d28", [0.62, 0.78, -0.14], [-0.35, 0, -0.4]], ...x]);

export function makeBugs(scene) {
  const heartS = new THREE.Shape(); heartS.moveTo(0, -0.34); heartS.bezierCurveTo(-0.62, 0.1, -0.3, 0.52, 0, 0.2); heartS.bezierCurveTo(0.3, 0.52, 0.62, 0.1, 0, -0.34); const heartG = new THREE.ExtrudeGeometry(heartS, { depth: 0.14, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }).translate(0, 0, -0.07).rotateY(Math.PI / 2);
  const spk = []; for (let i = 0; i < 15; i++) { const y = 1 - (i / 14) * 0.85, r = Math.sqrt(1 - y * y), a = i * 2.4, d = V(Math.cos(a) * r * 1.1 - 0.02, y * 0.9, Math.sin(a) * r).normalize(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d)); spk.push([new THREE.ConeGeometry(0.1, 0.62, 8), "#f4f0ff", [d.x * 0.68, d.y * 0.68, d.z * 0.68], [e.x, e.y, e.z]]); }
  const leg = kit([[cyl(0.04, 0.04, 0.36, 7), "#1c1d28", [0, 0.07, 0.15], [1.15, 0, 0]], [cyl(0.025, 0.04, 0.36, 7), "#1c1d28", [0, -0.02, 0.38], [-0.5, 0, 0]]]);
  return {
    bug: new Pool(scene, [[beetle("#ff4330", "#ffd23e"), gloss]], 40), spike: new Pool(scene, [[beetle("#8a3cff", "#d9b8ff"), gloss]], 20), heart: new Pool(scene, [[beetle("#ff5fa8", "#ffffff"), gloss], [heartG.index ? kit([[heartG, "#ff2a68", [-0.1, 1.2, 0], [0, 0, 0], [1, 1, 1], 2.4]]) : kit([[heartG, "#ff2a68", [-0.1, 1.2, 0], [0, 0, 0], [1, 1, 1], 2.4]]), glow]], 4),
    bomb: new Pool(scene, [[kit([[ball(0.52, 3), "#23252f", [-0.05, 0.5, 0]], [cyl(0.16, 0.2, 0.16, 16), "#8892a8", [-0.05, 1.02, 0]], ...eyes(0.34, 0.58, 0.2, 0.17)]), gloss], [kit([[new THREE.TorusGeometry(0.5, 0.06, 8, 32).rotateX(Math.PI / 2), "#ff7a14", [-0.05, 0.4, 0], [0, 0, 0], [1.06, 1, 1.06], 2.6], [ball(0.12, 2), "#ffd23e", [-0.05, 1.18, 0], [0, 0, 0], [1, 1, 1], 4]]), glow]], 12),
    spikes: new Pool(scene, [[kit(spk), steel]], 20), legs: new Pool(scene, [[leg, solid]], 340),
  };
}
export function makeBoss(scene) {
  const g = new THREE.Group(), shell = new THREE.Mesh(ball(1.35, 4), new THREE.MeshPhysicalMaterial({ color: "#3a0f5c", roughness: 0.3, clearcoat: 1, emissive: "#ff1040", emissiveIntensity: 0.1 })), o = [], n = 34; for (let i = 0; i < n; i++) { const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = V(Math.cos(a) * r, y, Math.sin(a) * r); if (d.z > 0.72) continue; const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d)); o.push([new THREE.ConeGeometry(0.17, 0.85, 10), "#ffe9f4", [d.x * 1.65, d.y * 1.65, d.z * 1.65], [e.x, e.y, e.z]]); }
  const spikes = new THREE.Mesh(kit(o), steel), eye = new THREE.Mesh(kit([[ball(0.72, 3), "#ffffff", [0, 0, 0.82]], [ball(0.42, 3), "#ffcf20", [0, 0, 1.2], [0, 0, 0], [1, 1, 1], 1.6], [ball(0.22, 3), "#08080c", [0, 0, 1.49]]]), gloss), lid = new THREE.Mesh(new THREE.SphereGeometry(0.83, 32, 16, 0, TAU, 0, Math.PI / 2), shell.material); lid.position.z = 0.82; for (const m of [shell, spikes, eye, lid]) { m.castShadow = true; g.add(m); } g.visible = false; scene.add(g); return { g, shell, spikes, eye, lid };
}
/* loose parts that tumble around the case every time gravity flips */
export function makeLoose(scene, n) {
  const geos = [[kit([[cyl(0.13, 0.13, 0.09, 12), "#d5dcec", [0, 0.16, 0]], [cyl(0.06, 0.05, 0.3, 10), "#aab4c8", [0, 0, 0]]]), steel], [kit([[rbox(0.34, 0.2, 0.34, 0.06, 2), "#f4f5fb"], [rbox(0.2, 0.02, 0.05, 0.005, 1), "#ff3b30", [0, 0.1, 0]]]), gloss], [kit([[rbox(0.42, 0.09, 0.3, 0.02, 1), "#1a1d28"], [rbox(0.46, 0.03, 0.05, 0.005, 1), "#e8b84a", [0, -0.02, 0.08]], [rbox(0.46, 0.03, 0.05, 0.005, 1), "#e8b84a", [0, -0.02, -0.08]]]), steel]];
  const pools = geos.map((g) => new Pool(scene, [g], n)); const d = Array.from({ length: n }, (_, i) => ({ k: i % 3, p: V(rand(-4, 4), rand(-4.8, 3), rand(-4, 4)), v: V(0, 0, 0), q: new THREE.Quaternion().random(), ax: V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), w: 0 })); const m = new THREE.Matrix4(), one = V(1, 1, 1), dq = new THREE.Quaternion();
  return { d, update(dt, down) { for (const o of d) { o.v.addScaledVector(down, 22 * dt).multiplyScalar(Math.exp(-dt * 0.5)); o.p.addScaledVector(o.v, dt); for (const a of ["x", "y", "z"]) if (Math.abs(o.p[a]) > S - 0.14) { const hit = Math.abs(o.v[a]); o.p[a] = Math.sign(o.p[a]) * (S - 0.14); o.v[a] *= -0.38; if (hit > 1.2) o.w = hit * 1.6; o.v.multiplyScalar(0.9); if (hit < 1.2) { o.w *= 0.8; o.v.multiplyScalar(0.9); } } o.q.premultiply(dq.setFromAxisAngle(o.ax, Math.min(o.w, 14) * dt)); pools[o.k].add(m.compose(o.p, o.q, one)); } pools.forEach((p) => p.flush()); } };
}
