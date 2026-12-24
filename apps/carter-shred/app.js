// Carter Shred 3D — Carter snowboards down a moonlit mountain on an RGB keyboard, towing a train of
// gift PCs, with an avalanche behind him. A live facecam shows his face and how close the snow is.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { rand, clamp, lerp, uT, mid, half, H, normalAt, GATE, GIFTS, MOON, makeProps, Terrain, makeSky, Aurora, Avalanche, Particles, makeSnowfall } from "./world.js";
import { makeCarter } from "./carter.js";

const $ = (s) => document.querySelector(s), canvas = $("#game"), box0 = $("#wrap"), TAU = Math.PI * 2, pick = (a) => a[Math.floor(Math.random() * a.length)], ease = (t) => t * t * (3 - 2 * t);
const small = Math.min(innerWidth, innerHeight) < 600 || matchMedia("(pointer: coarse)").matches;

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.2, 1400), face = new THREE.PerspectiveCamera(40, 0.82, 0.2, 1400); scene.fog = new THREE.FogExp2("#16264f", 0.0078);
const aurora = new Aurora(); aurora.render(renderer); const sky = makeSky(aurora); { const s = new THREE.Scene(), k = makeSky(aurora); s.add(k); const g = new THREE.Mesh(new THREE.CircleGeometry(300, 24), new THREE.MeshBasicMaterial({ color: "#5f7fc0" })); g.rotation.x = -Math.PI / 2; g.position.y = -30; s.add(g); const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(s, 0.03, 1, 1000).texture; } scene.add(sky);
scene.add(new THREE.HemisphereLight("#86a8ff", "#3d58a4", 0.62));
const moon = new THREE.DirectionalLight("#c9dcff", 2.7); moon.castShadow = true; moon.shadow.mapSize.set(small ? 1024 : 1536, small ? 1024 : 1536); Object.assign(moon.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 150 }); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.05; scene.add(moon, moon.target);
const under = new THREE.PointLight("#ff00aa", 4, 7, 1.8), key = new THREE.PointLight("#ffd9b0", 16, 9, 1.7), gateL = new THREE.PointLight("#ffb45a", 0, 26, 1.6); scene.add(under, key, gateL);
const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 2 }), composer = new EffectComposer(renderer, rt), bloom = new UnrealBloomPass(new THREE.Vector2(8, 8), 0.5, 0.55, 1.0);
{ const full = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => full(w / 2, h / 2); }
const lens = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uV: { value: 0 }, uW: { value: 0 } }, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 u; uniform sampler2D tDiffuse; uniform float uV, uW; void main(){ vec2 d = u - vec2(.5, .47); float r = dot(d, d); vec3 c = vec3(0.); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453), k = smoothstep(.06, .42, r) * uV; for (int i = 0; i < 5; i++) c += texture2D(tDiffuse, u - d * k * (float(i) + j) / 5.).rgb; c /= 5.; c *= 1. - r * .7; float l = dot(c, vec3(.3, .55, .15)); c = max(vec3(0.), mix(vec3(l), c, 1.16)); c = c * (c * .22 + .86); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.93, .96, 1.), uW); }" });
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(lens);
const pipT = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 2 }), pipS = new THREE.Scene(), pipC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: pipT.texture } }, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: "varying vec2 u; uniform sampler2D t; void main(){ gl_FragColor = vec4(texture2D(t, u).rgb, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" })); q.frustumCulled = false; pipS.add(q); } let tick = 0;
let W = 1, HH = 1, ratio = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.25), pip = { x: 0, y: 0, w: 1, h: 1 };
function resize() {
  W = box0.clientWidth || 1; HH = box0.clientHeight || 1; renderer.setPixelRatio(ratio); renderer.setSize(W, HH, false); composer.setPixelRatio(ratio); composer.setSize(W, HH); camera.aspect = W / HH; const w = Math.round(clamp(W * 0.2, 104, 210)), h = Math.round(w * 1.22); pip = { x: W - w - 12, y: 12, w, h }; Object.assign($("#cam").style, { left: pip.x + "px", top: "12px", width: w + "px", height: h + "px" }); face.aspect = w / h; pipT.setSize(Math.round(w * Math.max(1.25, ratio)), Math.round(h * Math.max(1.25, ratio))); face.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(box0);

/* ---------- the cast ---------- */
const terrain = new Terrain(scene, small), props = makeProps(scene, small), aval3 = new Avalanche(scene, small), carter = makeCarter(small), snowP = new Particles(scene, small ? 700 : 1500, false), spark = new Particles(scene, small ? 500 : 1100, true), flakes = makeSnowfall(scene, small ? 700 : 1500); scene.add(carter.root);
const TR = 260, trailG = new THREE.BufferGeometry(), trailP = new Float32Array(TR * 6), trailA = new Float32Array(TR * 2); { const id = []; for (let i = 0; i < TR - 1; i++) { const a = i * 2; id.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } trailG.setIndex(id); trailG.setAttribute("position", new THREE.BufferAttribute(trailP, 3)); trailG.setAttribute("aA", new THREE.BufferAttribute(trailA, 1)); } const trail = new THREE.Mesh(trailG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: "attribute float aA; varying float a, e; void main(){ a = aA; e = float(gl_VertexID % 2) * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying float a, e; void main(){ float g = smoothstep(1., .82, abs(e)) * (.35 + .65 * smoothstep(.4, .75, abs(e))); gl_FragColor = vec4(.03, .07, .2, a * .42 * g);\n#include <colorspace_fragment>\n}" })); trail.frustumCulled = false; scene.add(trail);

/* ---------- state (x across, s metres downhill, z height above the snow) ---------- */
const STEP = 1 / 120, ROW = 8.3, SEEK = 34;
let state = "menu", T = 0, score = 0, best = 0, things = [], train = [], flying = [], marks = [], row = 0, lane = 0, wait = 0, aval = -26, shake = 0, freeze = 0, endT = 0, overAt = 0, trainT = 0, intro = 0, cheer = 0, white = 0, jingle = 0;
try { best = +localStorage.getItem("carter-shred-best") || 0; } catch {}
const P = { x: 0, s: 0, v: 11, th: 0, z: 0, vz: 0, spin: 0, dir: 1, down: 0, inv: 0, far: 0, turn: 0 }, cam = { phi: 0.55, dist: 3.4, h: 0.9, head: 0, fwd: 0, lift: 1.3, fov: 46, look: 0.6 };
function addRow() {
  const s = 32 + row * ROW, m = mid(s), h = half(s); row++; lane = clamp(lane + rand(-4.6, 4.6), m - h + 4, m + h - 4); const near = things.slice(-14), free = (x, y, d) => Math.abs(x - lane) > d && !near.some((o) => Math.hypot(o.x - x, o.s - y) < 3.9);
  if (row >= 9 && (row - 9) % 14 === 0) { things.push({ k: "gate", x: lane, s, n: 0, pay: 0, on: 0 }); wait = 2; return; }
  if (Math.random() < (row < 9 ? 0.88 : 0.64)) things.push({ k: "gift", x: lane + rand(-2.4, 2.4), s: s + rand(-1.5, 1.5), c: Math.floor(rand(0, 5)), q: rand(0, 9) }); if (Math.random() < 0.22) things.push({ k: "gift", x: clamp(lane + pick([-1, 1]) * rand(5, 9), m - h + 2, m + h - 2), s, c: Math.floor(rand(0, 5)), q: rand(0, 9) });
  if (row > 5 && wait <= 0 && Math.random() < 0.11) { things.push({ k: "ramp", x: lane, s: s + 2 }); wait = 4; } wait--; const n = row < 4 ? 0 : Math.min(4, 1 + Math.floor(rand(0, 1.3 + row * 0.02)));
  for (let i = 0; i < n; i++) for (let t = 0; t < 8; t++) { const x = rand(m - h + 1, m + h - 1), y = s + rand(-2.4, 2.4); if (!free(x, y, Math.max(3.1, 4.9 - row * 0.012))) continue; const q = Math.random(); things.push(row > 20 && q < 0.2 ? { k: "bot", x, x0: x, s: y, m: rand(1.8, 3.8), q: rand(0, 9), r: 1.05 } : q < 0.4 ? { k: "sink", x, s: y, r: 1.15, a: rand(-0.4, 0.4) } : { k: "tree", x, s: y, r: 0.72, a: rand(0, 6), z: rand(0.85, 1.1) }); break; }
}
function world() { things = []; train = []; flying = []; marks = []; row = 0; wait = 0; jingle = 0; Object.assign(P, { x: mid(0), s: 0, v: 11, th: 0, z: 0, vz: 0, spin: 0, down: 0, inv: 0, far: 0, turn: 0 }); lane = P.x; aval = -26; while (32 + row * ROW < 130) addRow(); }
function start() { audio(); world(); state = "play"; score = 0; endT = freeze = shake = white = cheer = 0; intro = 0; stick = null; $("#ui").classList.add("hide"); $("#cam").classList.add("on"); $("#score").textContent = "0"; burst(0.7, 1.6, 240); tone(70, 1.4, 0.2, "sine", 32); shake = 0.6; }

/* ---------- input ---------- */
const keys = new Set(); let mouse = null, stick = null, bot = null; const px = (e) => (e.clientX - box0.getBoundingClientRect().left);
box0.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a") || state !== "play") return; if (e.pointerType === "mouse") { mouse = px(e); return; } stick = { id: e.pointerId, x0: px(e), x: px(e) }; mouse = null; try { box0.setPointerCapture(e.pointerId); } catch {} });
box0.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { mouse = px(e); return; } if (!stick || e.pointerId !== stick.id) return; stick.x = px(e); const d = stick.x - stick.x0; if (Math.abs(d) > 58) stick.x0 = stick.x - Math.sign(d) * 58; });
for (const ev of ["pointerup", "pointercancel"]) box0.addEventListener(ev, (e) => { if (stick && e.pointerId === stick.id) stick = null; }); box0.addEventListener("contextmenu", (e) => e.preventDefault());
const DIRS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
addEventListener("keydown", (e) => { if (DIRS[e.code]) { keys.add(e.code); mouse = null; e.preventDefault(); } else if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat && (state === "menu" || (state === "over" && T - overAt > 0.4))) start(); } }); addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => { keys.clear(); stick = null; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
function wish() { if (state === "menu") return Math.sin(T * 1.3) * 0.5 + (mid(P.s + 14) - P.x) * 0.05; if (bot !== null) return bot; if (stick) return clamp((stick.x - stick.x0) / 38, -1, 1); if (keys.size) { let x = 0; for (const k of keys) x += DIRS[k]; return clamp(x, -1, 1) * 0.92; } return mouse === null ? 0 : clamp((mouse - W / 2) / Math.min(W * 0.3, 300), -1, 1); }

/* ---------- sound: every PC you grab plays the next note of Jingle Bells ---------- */
let ac, noise, hiss, rumble; const SONG = [4, 4, 4, 4, 4, 4, 4, 7, 0, 2, 4, 5, 5, 5, 5, 5, 4, 4, 4, 4, 2, 2, 4, 2, 7, 4, 4, 4, 4, 4, 4, 4, 7, 0, 2, 4, 5, 5, 5, 5, 5, 4, 4, 4, 7, 7, 5, 2, 0];
function audio() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const loop = (type, freq) => { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; n.loop = true; f.type = type; f.frequency.value = freq; g.gain.value = 0; n.connect(f).connect(g).connect(ac.destination); n.start(); return { f, g }; }; hiss = loop("bandpass", 2600); rumble = loop("lowpass", 120); } ac.resume(); } catch {} }
function tone(f, len, vol = 0.08, type = "square", f2, w = 0) { if (!ac || ac.state !== "running") return; const t = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t, rand(0, 0.3)); n.stop(t + len); }
const bell = (w = 0) => { const f = 523.25 * Math.pow(2, SONG[jingle++ % SONG.length] / 12); tone(f, 0.7, 0.075, "sine", null, w); tone(f * 2.76, 0.35, 0.03, "sine", null, w); tone(f * 5.4, 0.16, 0.015, "sine", null, w); };

/* ---------- riding ---------- */
const v3 = new THREE.Vector3(), N = new THREE.Vector3(), pos = (x, s, z = 0) => v3.set(x, H(x, s) + z, -s);
function powder(x, s, n, sp, o = {}) { const y = H(x, s); for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(0.3, 1) * sp; snowP.emit({ x: x + rand(-0.3, 0.3), y: y + rand(0, 0.4) + (o.up || 0), z: -s + rand(-0.3, 0.3), vx: Math.cos(a) * v, vy: rand(0.3, 1) * sp * 0.8, vz: Math.sin(a) * v - P.v * 0.4, size: rand(0.25, 0.7), grow: 0.9, life: rand(0.5, 1.1), a: 0.75, g: 5, ...o }); } }
const popV = new THREE.Vector3(); function pop(text, gold, up = 2.6) { popV.set(P.x, H(P.x, P.s) + P.z + up, -P.s).project(camera); const b = document.createElement("b"); b.textContent = text; if (gold) b.className = "gold"; b.style.left = clamp((popV.x * 0.5 + 0.5) * W, 70, W - 70) + "px"; b.style.top = (gold ? HH * 0.27 : clamp((0.5 - popV.y * 0.5) * HH, 90, HH - 80)) + "px"; $("#pops").append(b); setTimeout(() => b.remove(), 1400); }
function addScore(n) { score += n; $("#score").textContent = score; }
function firework(x, y, z) { const c = new THREE.Color().setHSL(Math.random(), 1, 0.55), n = small ? 45 : 85; for (let i = 0; i < n; i++) { const a = rand(0, TAU), b = Math.acos(rand(-1, 1)), v = rand(8, 11); spark.emit({ x, y, z, vx: Math.sin(b) * Math.cos(a) * v, vy: Math.cos(b) * v, vz: Math.sin(b) * Math.sin(a) * v - P.v * 0.5, g: 3, drag: 1.3, life: rand(0.8, 1.5), size: 0.42, r: c.r * 5, gg: c.g * 5, b: c.b * 5 }); } burst(0.22, 0.5, 500); }
function loseBox(i) { const [b] = train.splice(i, 1); flying.push({ c: b.c, x: b.x, y: H(b.x, b.s) + b.z, s: b.s, vx: rand(-7, 7), vy: rand(7, 11), vs: P.v * 0.5 + rand(-2, 4), a: rand(0, 6), w: rand(-9, 9), life: 1.6 }); powder(b.x, b.s, 8, 5); burst(0.3, 0.14, 900); tone(200, 0.16, 0.08, "square", 90); }
function crash(o) { P.down = 0.75; P.inv = 2; shake = 0.7; freeze = 0.07; P.dir = Math.sign(P.x - o.x) || 1; P.th = P.dir * 0.7; P.v = 7.5; burst(0.6, 0.35, 800); tone(170, 0.35, 0.12, "sawtooth", 55); powder(P.x, P.s, 45, 9, { up: 0.5 }); o.wob = 0.7; if (o.k === "tree") for (let i = 0; i < 40; i++) snowP.emit({ x: o.x + rand(-1.4, 1.4), y: H(o.x, o.s) + rand(1.5, 5), z: -o.s + rand(-1.4, 1.4), vx: rand(-2, 2), vy: rand(-1, 2), vz: rand(-3, 1), size: rand(0.3, 0.9), grow: 0.5, life: rand(0.7, 1.4) }); for (let i = Math.ceil(train.length / 3); i--;) loseBox(train.length - 1); }
function sim(real) {
  T += real; shake = Math.max(0, shake - real); if (freeze > 0) { freeze -= real; return; } const dt = state === "dead" ? real * 0.6 : real; cheer = Math.max(0, cheer - dt); trainT = Math.max(0, trainT - dt);
  if (state === "over") { return; } if (state === "play") intro = Math.min(1, intro + real / 2.3);
  if (state === "dead") { endT += real; aval += 17 * dt; P.s += 6 * dt; white = Math.min(1, white + real * 1.15); if (endT > 1.15) return over(); }
  P.inv = Math.max(0, P.inv - dt); P.down = Math.max(0, P.down - dt); const air = P.z > 0 || P.vz > 0, pace = 1 + Math.min(0.42, P.s * 0.00023), top = (state === "menu" ? 13 : 23) * pace, was = P.th;
  if (state !== "dead") {
    const want = P.down > 0 ? P.th * 0.98 : wish(), side = Math.abs(P.x - mid(P.s)) - half(P.s), deep = side > 0, goal = P.down > 0 ? 5 : deep ? 11 : top * (0.42 + 0.58 * Math.cos(P.th)); P.th += clamp((want - P.th) * 9, -4.8, 4.8) * dt * (air ? 0.45 : 1); P.turn = lerp(P.turn, clamp((want - P.th) * 1.6 + P.th * 0.75, -1, 1), 1 - Math.exp(-dt * 8));
    if (!air) P.v = lerp(P.v, goal, 1 - Math.exp(-dt * (goal > P.v ? 1.5 : P.down > 0 || deep ? 3.5 : 1.1))); P.x += Math.sin(P.th) * P.v * dt * 1.12; P.s += Math.cos(P.th) * P.v * dt; if (side > 1.6) P.x -= Math.sign(P.x - mid(P.s)) * (side - 1.6) * dt * 9;
    if (air) { P.vz -= 19 * dt; P.z += P.vz * dt; P.spin += dt * TAU / 1.16 * P.dir; if (P.z <= 0) { P.z = P.vz = P.spin = 0; powder(P.x, P.s, 40, 7); burst(0.4, 0.25, 700); shake = Math.max(shake, 0.28); } }
    else if (state === "play" || state === "menu") { const cut = Math.abs(P.th) * P.v / 15 + Math.abs(P.th - was) / dt * 0.22 + 0.12, sd = Math.sign(P.th) || 1; let n = dt * (small ? 90 : 190) * cut; while (n > Math.random()) { n--; const u = rand(-0.9, 1.1), bx = P.x - Math.sin(P.th) * u, bs = P.s - Math.cos(P.th) * u; snowP.emit({ x: bx, y: H(bx, bs) + 0.05, z: -bs, vx: -sd * rand(1, 7.5) * (0.35 + Math.abs(P.th)) + Math.sin(P.th) * P.v * 0.35, vy: rand(1.2, 5.2) * (0.35 + Math.abs(P.th) * 0.85), vz: -P.v * rand(0.25, 0.55), size: rand(0.12, 0.42), grow: rand(0.4, 1.3), life: rand(0.35, 0.95), a: rand(0.25, 0.6), g: 7 }); } }
    const l = marks[marks.length - 1]; if (!l || Math.hypot(l[0] - P.x, l[1] - P.s) > 0.42) { marks.push([P.x, P.s, P.th, air ? 0 : 1]); if (marks.length > TR) marks.shift(); }
  }
  // the train: every box is dragged by the one in front and swings with its own weight
  let hx = P.x - Math.sin(P.th) * 1.1, hs = P.s - Math.cos(P.th) * 1.1, hz = P.z; const lag = Math.exp(-dt * 4);
  for (let i = 0; i < train.length; i++) { const b = train[i], ox = b.x, os = b.s; b.vx *= lag; b.vs *= lag; b.x += b.vx * dt; b.s += b.vs * dt; const dx = b.x - hx, ds = b.s - hs, d = Math.hypot(dx, ds) || 1, L = 1.18; if (d > L) { b.x = hx + (dx / d) * L; b.s = hs + (ds / d) * L; } b.vx = clamp((b.x - ox) / dt, -45, 45); b.vs = clamp((b.s - os) / dt, -45, 45); b.z = lerp(b.z, hz, 1 - Math.exp(-dt * 12)); b.a = Math.atan2(hx - b.x, hs - b.s); b.cd = Math.max(0, b.cd - dt); hx = b.x; hs = b.s; hz = b.z; }
  for (const f of flying) { f.life -= dt; if (f.home) { const q = 1 - f.life / f.max; f.x = lerp(f.x0, f.home.x, ease(q)); f.y = lerp(f.y0, H(f.home.x, f.home.s) + 9.7, q) + Math.sin(q * Math.PI) * 3; f.s = lerp(f.s0, f.home.s, ease(q)); f.a += dt * 14; if (f.life <= 0) for (let i = 0; i < 12; i++) spark.emit({ x: f.x, y: f.y, z: -f.s, vx: rand(-5, 5), vy: rand(-3, 6), vz: rand(-5, 5), g: 7, life: rand(0.4, 0.8), size: 0.3, r: 5, gg: 3, b: 0.8 }); } else { f.vy -= 19 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.s += f.vs * dt; f.a += f.w * dt; const g = H(f.x, f.s); if (f.y < g && f.vy < 0) { f.y = g; f.vy *= -0.45; f.vx *= 0.7; f.vs *= 0.7; f.w *= 0.6; } } } flying = flying.filter((f) => f.life > 0);
  while (32 + row * ROW < P.s + 175) addRow(); things = things.filter((o) => o.s > P.s - 40);
  if (state === "menu") { aval = P.s - 23; things = things.filter((o) => o.k === "tree" && Math.abs(o.x - mid(o.s)) > 9); if (P.s > 3000) world(); return; } if (state !== "play") return;
  // the avalanche never lets up, but it cannot fall hopelessly far behind either
  if (intro > 0.75) aval += (17 + Math.min(8.6, P.s * 0.0052)) * dt; aval = Math.max(aval, P.s - SEEK); const room = P.s - aval; if (room < 15) shake = Math.max(shake, (15 - room) / 55);
  if (room < 3.2) { state = "dead"; endT = 0; stick = null; shake = 1; burst(0.7, 1.2, 400); tone(150, 0.9, 0.14, "sawtooth", 36); powder(P.x, P.s, 80, 12); while (train.length) loseBox(train.length - 1); return; }
  if (Math.floor(P.s / 7.2) > P.far) { P.far++; addScore(1); }
  for (const o of things) {
    if (o.wob) o.wob = Math.max(0, o.wob - dt); if (o.k === "bot") { o.q += dt; o.x = o.x0 + Math.sin(o.q * 1.7) * o.m; } const dx = P.x - o.x, ds = P.s - o.s;
    if (o.k === "gift") { if (Math.hypot(dx, ds) < 1.95 && P.z < 2.6) { o.got = 1; const t = train[train.length - 1] || P; train.push({ x: t.x, s: t.s - 1, vx: 0, vs: P.v, z: t.z, a: 0, c: o.c, cd: 0.5 }); trainT = 0.35; bell(); const c = new THREE.Color(GIFTS[o.c][1]); for (let i = 0; i < 16; i++) spark.emit({ x: o.x, y: H(o.x, o.s) + 0.8, z: -o.s, vx: rand(-4, 4), vy: rand(1, 6), vz: rand(-3, 3) - P.v * 0.8, g: 9, life: rand(0.3, 0.6), size: 0.26, r: c.r * 5, gg: c.g * 5, b: c.b * 5 }); } }
    else if (o.k === "ramp") { if (!air && Math.abs(dx) < 2.7 && Math.abs(ds) < 1.9 && P.down <= 0) { P.vz = 11; P.z = 0.05; P.dir = P.th < 0 ? 1 : -1; P.v = Math.max(P.v, 20); addScore(5); pop("+5"); cheer = 0; tone(260, 0.45, 0.09, "triangle", 780); burst(0.25, 0.35, 1800); } }
    else if (o.k === "gate") {
      if (!o.on && ds >= 0 && ds < 3) { if (Math.abs(dx) < GATE) { o.on = 1; aval -= 7; cheer = 1.3; tone(392, 0.25, 0.07, "triangle"); tone(784, 0.4, 0.05, "triangle", null, 0.1); for (const q of [-1, 1]) for (let i = 0; i < 36; i++) spark.emit({ x: o.x + q * GATE, y: H(o.x, o.s) + 0.5, z: -o.s, vx: rand(-2, 2) - q * 2, vy: rand(8, 17), vz: rand(-2, 2) - P.v * 0.5, g: 12, life: rand(0.7, 1.3), size: 0.32, r: 6, gg: 3.4, b: 0.8 }); } else o.on = 2; }
      if (o.on === 1 && !o.done) { for (let i = 0; i < train.length; i++) if (train[i].s > o.s - 0.4) { const [b] = train.splice(i--, 1); o.n++; o.pay += o.n * 10; addScore(o.n * 10); bell(); flying.push({ c: b.c, x: b.x, y: H(b.x, b.s), s: b.s, x0: b.x, y0: H(b.x, b.s), s0: b.s, home: o, a: 0, life: 0.6, max: 0.6 }); trainT = 0.35; } if (!train.length || ds > 40) { o.done = 1; if (o.n) { pop(`+${o.pay}`, true); for (let i = 0; i < Math.min(7, 1 + o.n); i++) setTimeout(() => state === "play" && firework(P.x + rand(-16, 16), H(P.x, P.s) + rand(9, 17), -P.s - rand(32, 52)), i * 170); } } }
    } else {
      if (P.z < 1.5 && P.inv <= 0 && Math.hypot(dx, ds) < o.r + 0.48) { crash(o); break; }
      for (let i = 0; i < train.length; i++) { const b = train[i]; if (b.z < 1.2 && !b.cd && Math.hypot(b.x - o.x, b.s - o.s) < o.r + 0.32) { o.wob = 0.5; loseBox(i); for (const q of train) q.cd = Math.max(q.cd, 0.2); break; } }
    }
  }
  things = things.filter((o) => !o.got);
}
function over() {
  // dug in up to his neck, in a clear spot, with the slide settled behind him
  state = "over"; overAt = T; P.x = mid(P.s) + clamp(P.x - mid(P.s), -8, 8); Object.assign(P, { th: 0, z: 0, vz: 0, spin: 0, down: 0, turn: 0, v: 0, inv: 0 }); aval = P.s - 15; things = things.filter((o) => Math.abs(o.s - P.s) > 14); flying = []; marks = []; cam.head = 0; cam.x = undefined;
  const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-shred-best", String(best)); } catch {} } $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide"); $("#cam").classList.remove("on"); $("#score").textContent = ""; }

/* ---------- picture ---------- */
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), F = new THREE.Vector3(), R = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), basis = new THREE.Matrix4(), tgt = new THREE.Vector3(), at = new THREE.Vector3();
function stand(x, s, a, out) { normalAt(x, s, N); F.set(Math.sin(a), 0, -Math.cos(a)).addScaledVector(N, -(Math.sin(a) * N.x - Math.cos(a) * N.z)).normalize(); R.crossVectors(F, N); basis.makeBasis(R, N, at.copy(F).negate()); return out.setFromRotationMatrix(basis); }
const ropeM = new THREE.MeshStandardMaterial({ color: "#2a7bff", emissive: "#1450ff", emissiveIntensity: 1.6, roughness: 0.4 }), rope = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), ropeM, 40); rope.frustumCulled = false; scene.add(rope);
function draw(dt) {
  uT.value = T; terrain.update(P.s); const c = carter, over1 = state === "over" || state === "dead", room = P.s - aval, spd = clamp(P.v / 32, 0, 1);
  // Carter
  stand(P.x, P.s, P.th * 1.15, q1); if (P.z > 0) { q1.slerp(q2.setFromAxisAngle(Y, -P.th), clamp(P.z, 0, 0.6)); q1.multiply(q2.setFromAxisAngle(Y, P.spin)); q1.multiply(q2.setFromEuler(e1.set(Math.sin(P.z) * 0.25, 0, 0.25 * clamp(P.z, 0, 1)))); } else q1.multiply(q2.setFromEuler(e1.set(0, 0, -P.turn * 0.3)));
  if (P.down > 0) { const u = 1 - P.down / 0.75; q1.multiply(q2.setFromEuler(e1.set(-u * TAU, Math.sin(u * 6) * 0.6, 0))); }
  const lift = P.down > 0 ? Math.sin((1 - P.down / 0.75) * Math.PI) * 1.1 : 0; c.root.quaternion.copy(q1); c.root.position.copy(pos(P.x, P.s, P.z + lift + 0.01)); c.root.visible = !(P.inv > 0.1 && P.down <= 0 && state === "play" && Math.sin(T * 42) > 0.45); if (state === "over") c.root.position.y -= 1.22;
  const glance = state === "over" ? 1.2 + Math.sin(T * 1.6) * 0.3 : state === "menu" ? 1.28 + Math.sin(T * 0.8) * 0.12 : cheer > 0 ? -0.95 : room < 15 ? 1.45 + Math.sin(T * 9) * 0.06 : 1.15; c.update(dt, T, { carve: P.turn, air: P.z > 0, down: P.down, speed: spd, look: P.z > 0 ? 0 : glance, cheer: cheer > 0 || state === "over", world: c.root.position });
  under.position.copy(c.root.position).addScaledVector(N, 0.32); under.color.copy(c.hue(T)); under.intensity = over1 ? 0 : 2;
  // props
  for (const o of things) {
    const y = H(o.x, o.s), w = (o.wob || 0) * Math.sin(T * 38) * 0.12;
    if (o.k === "gift") { const up = 0.2 + Math.abs(Math.sin(T * 3 + o.q)) * 0.34; props.gift[o.c].add(m4.compose(v3.set(o.x, y + up, -o.s), q1.setFromAxisAngle(Y, T * 1.7 + o.q), sc.setScalar(1.2))); }
    else if (o.k === "tree") props.tree.add(m4.compose(v3.set(o.x, y - 0.12, -o.s), q1.setFromEuler(e1.set(w, o.a, w)), sc.setScalar(o.z)));
    else if (o.k === "bot") { const d = Math.cos(o.q * 1.7); stand(o.x, o.s, d > 0 ? 1.57 : -1.57, q1); props.bot.add(m4.compose(v3.set(o.x, y, -o.s), q1, one)); if (Math.random() < 0.35 && o.s < P.s + 60) snowP.emit({ x: o.x + Math.sign(d) * 1.2, y: y + 0.3, z: -o.s, vx: Math.sign(d) * rand(1, 4), vy: rand(1, 4), vz: rand(-2, 2), size: 0.3, grow: 0.8, life: 0.7, a: 0.6 }); }
    else { stand(o.x, o.s, o.a || 0, q1); (o.k === "sink" ? props.sink : o.k === "ramp" ? props.ramp : props.gate).add(m4.compose(v3.set(o.x, y - (o.k === "ramp" ? 0.15 : 0), -o.s), o.k === "gate" ? q1.setFromAxisAngle(Y, 0) : q1, one)); }
  }
  let a = v3.set(-0.1, 0.55, 0.9).applyQuaternion(c.root.quaternion).add(c.root.position).clone(), n = 0;
  train.forEach((b, i) => { stand(b.x, b.s, b.a, q1); const p = new THREE.Vector3(b.x, H(b.x, b.s) + b.z + 0.02, -b.s), k = 0.76 * (1 + Math.max(0, trainT - i * 0.03) * 0.8) * clamp((p.distanceTo(camera.position) - 1.9) / 1.6, 0.02, 1); props.gift[b.c].add(m4.compose(p, q1, sc.setScalar(k))); const t = p.clone().addScaledVector(N, 0.34), d = F.subVectors(t, a), l = d.length(); if (n < 40) rope.setMatrixAt(n++, m4.compose(a.clone().add(t).multiplyScalar(0.5), q2.setFromUnitVectors(Y, d.normalize()), sc.set(1, l, 1))); a = t; }); rope.count = n; rope.instanceMatrix.needsUpdate = true;
  for (const f of flying) props.gift[f.c].add(m4.compose(v3.set(f.x, f.y, -f.s), q1.setFromEuler(e1.set(f.home ? 0 : f.a, f.a, 0)), sc.setScalar(f.home ? Math.max(0.05, f.life / f.max) : Math.min(1, f.life * 3))));
  for (const k in props) { const p = props[k]; if (Array.isArray(p) && p[0].flush) p.forEach((q) => q.flush()); else if (p.flush) p.flush(); }
  const g = things.find((o) => o.k === "gate" && o.s > P.s - 6); if (g) { gateL.position.set(g.x, H(g.x, g.s) + 5, -g.s + 1.5); gateL.intensity = 20; }
  // avalanche and its powder
  if (tick % 3 === 0 || aval3.m.visible) aval3.update(aval, T); { let k = small ? 3 : 7; while (k-- > 0) { const x = mid(aval) + rand(-26, 26), s = aval + rand(-3, 3); snowP.emit({ x, y: H(x, s) + rand(0, 6), z: -s, vx: rand(-3, 3), vy: rand(1, 6), vz: -rand(8, 24), size: rand(1.2, 3.4), grow: 3.5, life: rand(0.7, 1.5), a: 0.36, g: 2.5, drag: 0.6 }); } }
  snowP.update(Math.min(dt, 0.05)); spark.update(Math.min(dt, 0.05));
  for (let i = 0; i < TR; i++) { const m = marks[Math.min(i, marks.length - 1)] || [P.x, P.s, 0, 0], w = 0.3, cx = Math.cos(m[2]) * w, cs = -Math.sin(m[2]) * w; for (const q of [0, 1]) { const x = m[0] + (q ? cx : -cx), s = m[1] + (q ? cs : -cs); trailP.set([x, H(x, s) + 0.035, -s], (i * 2 + q) * 3); trailA[i * 2 + q] = m[3] * Math.min(1, i / 60); } } trailG.attributes.position.needsUpdate = trailG.attributes.aA.needsUpdate = true;

  // one orbiting camera does it all: close on his face in the menu, swooping behind him for the ride
  const u = state === "play" || state === "dead" ? ease(intro) : 0, portrait = camera.aspect < 0.8, jump = clamp(P.z / 2.2, 0, 1), menu = { phi: 0.5 + Math.sin(T * 0.25) * 0.16, dist: portrait ? 5 : 4.3, h: 0.55, fwd: 0, lift: portrait ? 1.75 : 1.55, fov: portrait ? 58 : 44 }; if (state === "over") Object.assign(menu, { dist: portrait ? 4.2 : 3.6, h: 0.75, lift: portrait ? 1.1 : 0.85 }); const ride = { phi: Math.PI - jump * 0.5 * P.dir, dist: (portrait ? 7.4 : 6.3) + Math.min(3, train.length * 0.3) - jump * 1.2, h: 2.1 + Math.min(3.2, train.length * 0.4) + jump * 0.9, fwd: 6.5 - jump * 3.5, lift: 1.1, fov: (portrait ? 74 : 58) + spd * 12 };
  if (u > 0.9) ride.dist = Math.min(ride.dist, Math.max(4.2, room - 5.5)); const kk = state === "menu" || u < 1 ? 1 : 1 - Math.exp(-dt * 5); for (const k in menu) cam[k] = lerp(cam[k], lerp(menu[k], ride[k], u), kk); cam.head = lerp(cam.head, P.th * 0.42, 1 - Math.exp(-dt * 5)); if (cam.x === undefined || Math.abs(cam.s - P.s) > 20) { cam.x = P.x; cam.s = P.s; cam.y = H(P.x, P.s); } const follow = 1 - Math.exp(-dt * 14); cam.x = lerp(cam.x, P.x, follow); cam.s = P.s; cam.y = lerp(cam.y, H(P.x, P.s) + P.z * 0.8, 1 - Math.exp(-dt * 11));
  const an = cam.head + cam.phi, cx = cam.x + Math.sin(an) * cam.dist, cs = cam.s + Math.cos(an) * cam.dist, sh = shake * 0.32; camera.position.set(cx, Math.max(H(cx, cs) + cam.h + P.z * 0.5, H(cx, cs) + 0.5), -cs); camera.position.x += rand(-sh, sh); camera.position.y += rand(-sh, sh);
  const lx = cam.x + Math.sin(cam.head) * cam.fwd, ls = cam.s + cam.fwd; tgt.set(lx, lerp(cam.y, H(lx, ls) + P.z * 0.4, cam.fwd / 6.5) + cam.lift, -ls); camera.up.set(Math.sin(cam.head * 0.35 * u), 1, 0).normalize(); camera.lookAt(tgt); camera.fov = cam.fov; camera.updateProjectionMatrix();
  key.position.copy(c.root.position).add(v3.set(Math.sin(an) * 2.4 + 1.2, 2.9, -Math.cos(an) * 2.4)); key.intensity = lerp(7.5, 7, u);
  // shadow camera follows in whole texels so shadows never shimmer
  const texel = 60 / moon.shadow.mapSize.x; v3.set(P.x, H(P.x, P.s + 9), -P.s - 9); q1.setFromUnitVectors(Y, MOON); q2.copy(q1).invert(); v3.applyQuaternion(q2); v3.x = Math.round(v3.x / texel) * texel; v3.z = Math.round(v3.z / texel) * texel; v3.applyQuaternion(q1); moon.target.position.copy(v3); moon.position.copy(v3).addScaledVector(MOON, 80); renderer.shadowMap.needsUpdate = true;
  sky.position.copy(camera.position); flakes.u.uC.value.copy(camera.position); const psz = (f, h) => (h * ratio * 0.5) / Math.tan((f * Math.PI) / 360); flakes.u.uS.value = snowP.u.value = spark.u.value = psz(camera.fov, HH);
  lens.uniforms.uV.value = u * (spd * spd * 0.07 + jump * 0.03); lens.uniforms.uW.value = state === "over" ? Math.max(0, 1 - (T - overAt) * 1.1) * 0.97 : white * white * 0.97; tick++; if (tick % 3 === 0) aurora.render(renderer); const seen = u < 1 || room < 13 || state !== "play"; aval3.m.visible = seen; composer.render(dt);
  // the facecam, straight on to the corner of the screen
  if (state === "play" && intro > 0.8) {
    if (tick % 3 === 1) {
    aval3.m.visible = true;    c.head.getWorldPosition(tgt); at.set(1, 0, 0).applyQuaternion(c.head.getWorldQuaternion(q1)); const ha = Math.atan2(at.x, -at.z) + 0.16, d = 3.1; v3.set(tgt.x + Math.sin(ha) * d, 0, tgt.z - Math.cos(ha) * d); face.position.set(v3.x, Math.max(tgt.y + 0.15, H(v3.x, -v3.z) + 0.7), v3.z); tgt.y += 0.08; face.lookAt(tgt); sky.position.copy(face.position); flakes.m.visible = false; snowP.u.value = spark.u.value = psz(face.fov, pip.h); c.root.visible = true; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(pipT); renderer.render(scene, face); renderer.setRenderTarget(null); flakes.m.visible = true; }
    renderer.setScissorTest(true); const y = HH - pip.y - pip.h; renderer.setScissor(pip.x, y, pip.w, pip.h); renderer.setViewport(pip.x, y, pip.w, pip.h); renderer.render(pipS, pipC); renderer.setScissorTest(false); renderer.setViewport(0, 0, W, HH); $("#cam").classList.toggle("hot", room < 14); $("#cam").style.visibility = "visible";
  } else $("#cam").style.visibility = "hidden";
  $("#danger").style.opacity = state === "play" ? clamp(1 - (room - 4) / 11, 0, 0.75) : 0;
}

/* ---------- loop, with resolution that adapts to the device ---------- */
let last = performance.now(), acc = 0, slow = 0, frames = 0, spent = 0;
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000, dt = clamp(raw, 0, 0.05); last = t; acc += dt; while (acc >= STEP) { sim(STEP); acc -= STEP; } draw(dt);
  if (raw < 0.25 && t > 4000) { frames++; spent += raw; if (frames === 45) { const ms = (spent / 45) * 1000; frames = spent = 0; slow = ms > 22 ? slow + 1 : 0; if (slow >= 2 && ratio > 0.65) { ratio = Math.max(0.65, ratio * 0.85); slow = 0; resize(); } } }
  if (hiss) { hiss.g.gain.setTargetAtTime(state === "play" && P.z <= 0 ? 0.02 + Math.abs(P.th) * 0.06 : 0, ac.currentTime, 0.05); rumble.g.gain.setTargetAtTime(state === "play" ? clamp(1 - (P.s - aval) / 34, 0.06, 1) * 0.6 : 0, ac.currentTime, 0.1); }
}
resize(); world(); draw(1 / 60); requestAnimationFrame(frame); requestAnimationFrame(() => $("#load").classList.add("done"));
