// Carter Shred — Carter snowboards down a mountain on a keyboard with an avalanche behind him. Every
// gift PC he grabs joins the rope he tows; a longer train pays far more at a gate, but swings wide.
import { POSE, KEYS, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416", pick = (a) => a[Math.floor(Math.random() * a.length)];
let W = 0, H = 0, DPR = 1, Z = 1, VW = 1000, VH = 860;
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / 640, H / 950) || 1; VW = W / Z || 1000; VH = H / Z || 860;
}

/* ---------- tuning ---------- */
const STEP = 1 / 240, ROW = 195, GAP = 48, GATE = 150, SEEK = 900;
const COLORS = [["#ff5a4e", "#ffd45e"], ["#2f9bff", "#ffffff"], ["#22b573", "#ff5a4e"], ["#9b5cf6", "#ffd45e"], ["#ff8fc0", "#ffffff"]];
const hue = (h) => `hsl(${h % 360} 90% 60%)`;

/* ---------- state ---------- */
let state = "menu", T = 0, score = 0, best = 0, things = [], train = [], fx = [], marks = [], gate = null, row = 0, lane = 0, wait = 0, aval = -900, shake = 0, freeze = 0, endT = 0, overAt = 0, tipT = 0, trainT = 0;
try { best = +localStorage.getItem("carter-shred-best") || 0; } catch {}
const P = { x: 0, y: 0, v: 300, th: 0, z: 0, vz: 0, spin: 0, down: 0, inv: 0, far: 0 }, cam = { x: 0, y: 0 };
const carter = { kind: "carter", size: 0.86, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, headScale: 1.18, headRot: 0 };
new ResizeObserver(resize).observe(canvas);

const mid = (y) => Math.sin(y * 0.0009) * 190 + Math.sin(y * 0.0021 + 1) * 70, half = (y) => 430 - Math.min(90, y * 0.0015);
function addRow() {
  const y = 700 + row * ROW, m = mid(y), h = half(y); row++; lane = clamp(lane + rand(-125, 125), m - h + 110, m + h - 110);
  const near = things.slice(-14), free = (x, yy, d) => Math.abs(x - lane) > d && !near.some((o) => Math.hypot(o.x - x, o.y - yy) < 105);
  if (row >= 9 && (row - 9) % 14 === 0) { things.push({ k: "gate", x: lane, y, n: 0, pay: 0, on: 0 }); wait = 2; return; }
  if (Math.random() < (row < 9 ? 0.85 : 0.62)) things.push({ k: "gift", x: lane + rand(-70, 70), y: y + rand(-40, 40), c: pick(COLORS), q: rand(0, 9) });
  if (Math.random() < 0.2) things.push({ k: "gift", x: clamp(lane + pick([-1, 1]) * rand(150, 260), m - h + 60, m + h - 60), y, c: pick(COLORS), q: rand(0, 9) });
  if (row > 5 && wait <= 0 && Math.random() < 0.1) { things.push({ k: "ramp", x: lane, y: y + 60 }); wait = 3; }
  wait--; const n = row < 3 ? 0 : Math.min(4, 1 + Math.floor(rand(0, 1.4 + row * 0.022)));
  for (let i = 0; i < n; i++) for (let t = 0; t < 8; t++) { const x = rand(m - h + 30, m + h - 30), yy = y + rand(-60, 60); if (!free(x, yy, Math.max(82, 135 - row * 0.4))) continue; const q = Math.random(); things.push(row > 20 && q < 0.2 ? { k: "bot", x, x0: x, y: yy, m: rand(50, 110), q: rand(0, 9), r: 27 } : q < 0.42 ? { k: "sink", x, y: yy, r: 30 } : { k: "tree", x, y: yy, r: 20, s: rand(0.9, 1.25), q: rand(0, 9) }); break; }
}
function world() { things = []; train = []; fx = []; marks = []; row = 0; wait = 0; gate = null; Object.assign(P, { x: mid(0), y: 0, v: 300, th: 0, z: 0, vz: 0, spin: 0, down: 0, inv: 0, far: 0 }); lane = P.x; aval = -SEEK; cam.x = P.x; cam.y = P.y; while (700 + row * ROW < 2600) addRow(); }
function start() { audio(); world(); state = "play"; score = 0; endT = freeze = shake = 0; stick = null; $("#ui").classList.add("hide"); }

/* ---------- input: carve left and right ---------- */
const box0 = $("#wrap"), keys = new Set(); let mouse = null, stick = null, bot = null;
const pos = (e) => { const r = canvas.getBoundingClientRect(); return (e.clientX - r.left) / Z; };
box0.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a") || state !== "play") return; if (e.pointerType === "mouse") { mouse = pos(e); return; } stick = { id: e.pointerId, x0: pos(e), x: pos(e) }; mouse = null; try { box0.setPointerCapture(e.pointerId); } catch {} });
box0.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { mouse = pos(e); return; } if (!stick || e.pointerId !== stick.id) return; stick.x = pos(e); const d = stick.x - stick.x0; if (Math.abs(d) > 95) stick.x0 = stick.x - Math.sign(d) * 95; });
for (const ev of ["pointerup", "pointercancel"]) box0.addEventListener(ev, (e) => { if (stick && e.pointerId === stick.id) stick = null; });
box0.addEventListener("contextmenu", (e) => e.preventDefault());
const DIRS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
addEventListener("keydown", (e) => { if (DIRS[e.code]) { keys.add(e.code); mouse = null; e.preventDefault(); } else if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat && (state === "menu" || (state === "over" && T - overAt > 0.4))) start(); } });
addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => { keys.clear(); stick = null; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = "carve · collect PCs · reach the gate";
function wish() {
  if (state === "menu") return Math.sin(T * 1.5) * 0.75; if (bot !== null) return bot;
  if (stick) return clamp((stick.x - stick.x0) / 62, -1, 1) * 1.05;
  if (keys.size) { let x = 0; for (const k of keys) x += DIRS[k]; return clamp(x, -1, 1) * 0.95; }
  return mouse === null ? 0 : clamp((mouse - (P.x - cam.x + VW / 2)) / 230, -1, 1) * 1.05;
}

/* ---------- sound ---------- */
let ac, noise, hiss, rumble;
function audio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = (type, freq) => { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; n.loop = true; f.type = type; f.frequency.value = freq; g.gain.value = 0; n.connect(f).connect(g).connect(ac.destination); n.start(); return { f, g }; }; hiss = loop("bandpass", 2600); rumble = loop("lowpass", 130);
    }
    ac.resume();
  } catch {}
}
function tone(f, len, vol = 0.08, type = "square", f2, wait2 = 0) { if (!ac || ac.state !== "running") return; const t = ac.currentTime + wait2, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t, rand(0, 0.3)); n.stop(t + len); }
const bell = (n, w = 0) => { const f = 523 * Math.pow(2, [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24][Math.min(n, 14)] / 12); tone(f, 0.35, 0.07, "sine", null, w); tone(f * 3, 0.12, 0.025, "sine", null, w); };

/* ---------- the ride ---------- */
const puff = (x, y, n, sp, a = -Math.PI / 2, spread = 1.2, c = "#fff") => { for (let i = 0; i < n; i++) { const b = a + rand(-spread, spread), v = rand(0.3, 1) * sp; fx.push({ k: "dot", x: x + rand(-8, 8), y, vx: Math.cos(b) * v, vy: Math.sin(b) * v, r: rand(5, 14), c, drag: 3, life: rand(0.3, 0.7) }); } };
const pop = (x, y, s, big) => fx.push({ k: "pop", x, y, vx: 0, vy: P.v * 0.8 - 70, s, big, life: big ? 1.1 : 0.7 });
function loseBox(i) {
  const [b] = train.splice(i, 1); fx.push({ k: "box", x: b.x, y: b.y, vx: rand(-260, 260), vy: rand(-60, 160), z: b.z, vz: rand(320, 480), a: 0, va: rand(-12, 12), c: b.c, life: 0.9 }); puff(b.x, b.y, 7, 260); burst(0.3, 0.14, 900); tone(200, 0.16, 0.08, "square", 90);
}
function crash(o) {
  P.down = 0.7; P.inv = 1.9; shake = 0.5; freeze = 0.06; const s = Math.sign(P.x - o.x) || 1; P.th = s * 0.7; P.v = 210; burst(0.5, 0.3, 800); tone(170, 0.35, 0.12, "sawtooth", 55); puff(P.x, P.y, 20, 420); if (o.k !== "sink") o.wob = 0.6; for (let i = Math.ceil(train.length / 3); i--;) loseBox(train.length - 1);
}
function sim(real) {
  T += real; shake = Math.max(0, shake - real); if (freeze > 0) { freeze -= real; return; } const dt = state === "dead" ? real * 0.5 : real;
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.drag) { const q = Math.exp(-dt * p.drag); p.vx *= q; p.vy *= q; } if (p.k === "box") { p.vz -= 1300 * dt; p.z = Math.max(0, p.z + p.vz * dt); p.a += p.va * dt; } } fx = fx.filter((p) => p.life > 0);
  if (state === "over") { aval += 300 * dt; return; }
  if (state === "dead") { endT += real; aval += 620 * dt; P.y += 160 * dt; if (Math.random() < 0.3) puff(P.x + rand(-60, 60), P.y, 1, 300); if (endT > 1.15) over(); }
  P.inv = Math.max(0, P.inv - dt); P.down = Math.max(0, P.down - dt); const air = P.z > 0 || P.vz > 0, pace = 1 + Math.min(0.42, P.y * 0.0000085), top = (state === "menu" ? 330 : 610) * pace, was = P.th;
  if (state !== "dead") {
    // pointing downhill builds speed, carving across the slope scrubs it
    const want = P.down > 0 ? P.th * 0.98 : wish(); P.th += clamp((want - P.th) * 10, -5.2, 5.2) * dt * (air ? 0.45 : 1); const side = Math.abs(P.x - mid(P.y)) - half(P.y), deep = side > 0, goal = P.down > 0 ? 150 : deep ? 300 : top * (0.42 + 0.58 * Math.cos(P.th)); P.deep = deep;
    if (!air) P.v = lerp(P.v, goal, 1 - Math.exp(-dt * (goal > P.v ? 1.5 : P.down > 0 || deep ? 3.5 : 1.1))); P.x += Math.sin(P.th) * P.v * dt * 1.12; P.y += Math.cos(P.th) * P.v * dt; if (side > 60) P.x -= Math.sign(P.x - mid(P.y)) * (side - 60) * dt * 9;
    if (air) { P.vz -= 1150 * dt; P.z += P.vz * dt; P.spin += dt * TAU / 0.98 * (P.th < 0 ? -1 : 1); if (P.z <= 0) { P.z = P.vz = P.spin = 0; puff(P.x, P.y, 14, 380); burst(0.35, 0.2, 700); shake = Math.max(shake, 0.16); } }
    else { const cut = Math.abs(P.th) * P.v / 500 + Math.abs(P.th - was) / dt * 0.25; if (Math.random() < dt * 60 * cut) fx.push({ k: "dot", x: P.x - Math.sin(P.th) * 40, y: P.y - 8, vx: -Math.sign(P.th) * rand(60, 330) + Math.sin(P.th) * 120, vy: rand(-120, 60) + P.v * 0.35, r: rand(5, 13), c: Math.random() < 0.3 ? "#cfe2fb" : "#fff", drag: 3.5, life: rand(0.25, 0.55) }); }
    const l = marks[marks.length - 1]; if (!l || Math.hypot(l[0] - P.x, l[1] - P.y) > 13) { marks.push([P.x, P.y, P.th, air]); if (marks.length > 130) marks.shift(); }
  }
  // the towed train: each box is dragged by the one in front and swings with its own weight
  let hx = P.x - Math.sin(P.th) * 16, hy = P.y - 14, hz = P.z; const lag = Math.exp(-dt * 4);
  for (let i = 0; i < train.length; i++) { const b = train[i]; b.vx *= lag; b.vy *= lag; const ox = b.x, oy = b.y; b.x += b.vx * dt; b.y += b.vy * dt; const dx = b.x - hx, dy = b.y - hy, d = Math.hypot(dx, dy) || 1, L = i ? GAP : GAP + 22; if (d > L) { b.x = hx + (dx / d) * L; b.y = hy + (dy / d) * L; } else if (d < L * 0.6) { b.y = hy + (dy / d) * L * 0.6 - 0.2; } b.vx = clamp((b.x - ox) / dt, -1500, 1500); b.vy = clamp((b.y - oy) / dt, -1500, 1500); b.z = lerp(b.z, hz, 1 - Math.exp(-dt * 16)); b.cd = Math.max(0, b.cd - dt); hx = b.x; hy = b.y; hz = b.z; }
  cam.x = lerp(cam.x, lerp(P.x, mid(P.y + 200), VW > 900 ? 0.6 : 0.12), 1 - Math.exp(-dt * 7)); cam.y = P.y + VH * (state === "menu" ? -0.14 : 0.11);
  while (700 + row * ROW < P.y + 2600) addRow(); things = things.filter((o) => o.y > P.y - 1100);
  if (state !== "play") { if (state === "menu") things = things.filter((o) => o.k === "tree" && Math.abs(o.x - mid(o.y)) > 300); return; }
  // the avalanche never lets up, but it cannot fall hopelessly far behind either
  aval += (445 + Math.min(230, P.y * 0.0052)) * dt; aval = Math.max(aval, P.y - SEEK); const room = P.y - aval; if (room < 330) shake = Math.max(shake, (330 - room) / 1900);
  if (room < 45) { state = "dead"; endT = 0; stick = null; shake = 0.7; burst(0.6, 0.9, 400); tone(150, 0.8, 0.12, "sawtooth", 40); puff(P.x, P.y, 34, 620); while (train.length) loseBox(train.length - 1); return; }
  if (Math.floor(P.y / 200) > P.far) { P.far++; score++; }
  for (const o of things) {
    if (o.wob) o.wob = Math.max(0, o.wob - dt); if (o.k === "bot") { o.q += dt; o.x = o.x0 + Math.sin(o.q * 1.7) * o.m; }
    const dx = P.x - o.x, dy = P.y - o.y;
    if (o.k === "gift") { if (!o.got && Math.hypot(dx, dy) < 62 && P.z < 90) { o.got = 1; const t = train[train.length - 1] || P; train.push({ x: t.x, y: t.y - 20, vx: 0, vy: 0, z: t.z, c: o.c, cd: 0.5 }); trainT = 0.3; bell(train.length - 1); puff(o.x, o.y - 20, 5, 220, 0, 3.1, o.c[1]); } }
    else if (o.k === "ramp") { if (!air && Math.abs(dx) < 82 && Math.abs(dy) < 26 && P.down <= 0) { P.vz = 565; P.z = 1; P.v = Math.max(P.v, 520); score += 5; pop(P.x, P.y - 170, "+5"); tone(260, 0.4, 0.09, "triangle", 780); burst(0.25, 0.3, 1800); } }
    else if (o.k === "gate") {
      if (!o.on && dy >= 0 && dy < 60) { if (Math.abs(dx) < GATE) { o.on = 1; gate = o; aval -= 200; tone(392, 0.2, 0.06, "triangle"); tone(784, 0.3, 0.05, "triangle", null, 0.08); puff(o.x - GATE, o.y, 10, 420, -1.57, 1, "#ffd45e"); puff(o.x + GATE, o.y, 10, 420, -1.57, 1, "#ff5a4e"); } else o.on = 2; }
      if (o.on === 1 && !o.done) { for (let i = 0; i < train.length; i++) if (train[i].y > o.y - 10) { const [b] = train.splice(i--, 1); o.n++; o.pay += o.n * 10; score += o.n * 10; bell(o.n - 1); fx.push({ k: "send", x: b.x, y: b.y, vx: 0, vy: 0, c: b.c, life: 0.5 }); trainT = 0.3; } if (!train.length || dy > 1000) { o.done = 1; if (o.n) { pop(P.x, P.y - 190, `+${o.pay}`, 1); if (o.n > 4) shake = Math.max(shake, 0.25); } } }
    } else {
      if (P.z < 60 && P.inv <= 0 && Math.hypot(dx, dy * 1.25) < o.r + 15) { crash(o); break; }
      for (let i = 0; i < train.length; i++) { const b = train[i]; if (b.z < 45 && !b.cd && Math.hypot(b.x - o.x, (b.y - o.y) * 1.2) < o.r + 9) { if (o.k !== "sink") o.wob = 0.4; loseBox(i); for (const q of train) q.cd = Math.max(q.cd, 0.18); break; } }
    }
  }
  things = things.filter((o) => !o.got); trainT = Math.max(0, trainT - dt);
}
function over() {
  state = "over"; overAt = T; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-shred-best", String(best)); } catch {} }
  $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const box = (x, y, w, h, r, c) => { rr(x - 4, y - 4, w + 8, h + 8, r + 3, OUT); rr(x, y, w, h, r, c); };
const shadow = (x, y, w, a = 0.2) => { ctx.fillStyle = `rgba(70,110,180,${a})`; ctx.beginPath(); ctx.ellipse(x + 8, y + 3, w, w * 0.34, 0, 0, TAU); ctx.fill(); };
function gift(c, s = 1) {
  // a wrapped PC: tower with a window, tied with a ribbon
  ctx.save(); ctx.scale(s, s); box(-18, -44, 36, 44, 6, c[0]); rr(-12, -37, 24, 20, 4, "#20232b"); const h = T * 160; dot(-5, -27, 4.5, hue(h)); dot(6, -27, 4.5, hue(h + 90)); ctx.fillStyle = c[1]; ctx.fillRect(-18, -14, 36, 6); ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; for (const q of [-1, 1]) { ctx.beginPath(); ctx.ellipse(q * 9, -52, 9, 6, q * 0.45, 0, TAU); ctx.fill(); ctx.stroke(); } dot(0, -49, 4.5, c[1]); ctx.restore();
}
function drawTree(o) {
  const sway = Math.sin(T * 40) * (o.wob || 0) * 0.16; ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(sway); ctx.scale(o.s, o.s); box(-8, -22, 16, 24, 3, "#8a5a40"); ctx.lineJoin = "round";
  for (let i = 0; i < 3; i++) { const y = -14 - i * 36, w = 50 - i * 11, t = y - 58; ctx.beginPath(); ctx.moveTo(-w, y); ctx.quadraticCurveTo(0, y + 13, w, y); ctx.lineTo(0, t); ctx.closePath(); ctx.lineWidth = 9; ctx.strokeStyle = OUT; ctx.stroke(); ctx.fillStyle = ["#1c8f66", "#22a375", "#2ab985"][i]; ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(0, t); ctx.lineTo(-w * 0.42, t + 25); ctx.quadraticCurveTo(-w * 0.2, t + 17, 0, t + 27); ctx.quadraticCurveTo(w * 0.2, t + 17, w * 0.42, t + 25); ctx.closePath(); ctx.fill(); }
  if (o.q !== undefined) for (let i = 0; i < 6; i++) { const y = -24 - i * 19, w = 27 - i * 3.6; dot(Math.sin(i * 2.4 + o.q) * w, y, 4.4, hue(o.q * 90 + i * 70 + Math.floor(T * 3) * 70)); } ctx.restore();
}
function drawThing(o) {
  if (o.k === "gift") { ctx.save(); ctx.translate(o.x, o.y - 5 - Math.abs(Math.sin(T * 4 + o.q)) * 11); gift(o.c, 1.12); ctx.restore(); }
  else if (o.k === "tree") drawTree(o);
  else if (o.k === "sink") { ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(-0.07); for (let i = 0; i < 5; i++) box(-34 + i * 15, -52 + Math.abs(i - 2) * 5, 9, 54, 3, "#aab6c8"); box(-39, -22, 78, 24, 5, "#7f8da3"); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(0, 3, 50, 13, 0, Math.PI, 0); ctx.fill(); ctx.restore(); }
  else if (o.k === "bot") { const d = Math.cos(o.q * 1.7) > 0 ? 1 : -1; ctx.save(); ctx.translate(o.x, o.y); ctx.scale(d, 1); ctx.rotate(Math.sin(T * 30) * 0.02); box(-34, -20, 62, 18, 9, "#3a3f4b"); for (let i = 0; i < 4; i++) dot(-25 + i * 15, -11, 5, "#8b94a6"); box(-28, -58, 48, 38, 9, "#ffb020"); rr(-14, -51, 30, 17, 5, "#20232b"); dot(-4, -42, 4, "#ff5a4e"); dot(9, -42, 4, "#ff5a4e"); box(27, -34, 11, 34, 4, "#ff5a4e"); ctx.restore(); if (Math.random() < 0.3) puff(o.x + d * 44, o.y - 8, 1, 180, d > 0 ? 0 : Math.PI, 0.7); }
  else if (o.k === "gate") { const h = 200, on = o.on === 1; for (const s of [-1, 1]) { shadow(o.x + s * GATE, o.y, 26); box(o.x + s * GATE - 9, o.y - h, 18, h, 7, "#fff"); ctx.save(); ctx.beginPath(); ctx.roundRect(o.x + s * GATE - 9, o.y - h, 18, h, 7); ctx.clip(); ctx.strokeStyle = "#ff5a4e"; ctx.lineWidth = 12; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(o.x + s * GATE - 20, o.y - i * 28 + 12); ctx.lineTo(o.x + s * GATE + 20, o.y - i * 28 - 16); ctx.stroke(); } ctx.restore(); } box(o.x - GATE - 20, o.y - h - 42, GATE * 2 + 40, 50, 14, on ? "#22b573" : "#ff5a4e"); for (let i = 0; i < 9; i++) dot(o.x - GATE + i * GATE / 4, o.y - h + 14, 6, hue(i * 60 + Math.floor(T * (on ? 12 : 4)) * 60)); ctx.save(); ctx.translate(o.x, o.y - h - 2); for (let i = -1; i < 2; i++) { ctx.save(); ctx.translate(i * 62, 4); gift(COLORS[i + 1 === 0 ? 1 : i === 0 ? 3 : 4], 0.68); ctx.restore(); } ctx.restore(); }
}
function drawRamp(o) { ctx.lineJoin = "round"; shadow(o.x, o.y + 26, 96); ctx.beginPath(); ctx.moveTo(o.x - 78, o.y - 42); ctx.lineTo(o.x + 78, o.y - 42); ctx.lineTo(o.x + 92, o.y + 4); ctx.lineTo(o.x + 92, o.y + 32); ctx.lineTo(o.x - 92, o.y + 32); ctx.lineTo(o.x - 92, o.y + 4); ctx.closePath(); ctx.lineWidth = 9; ctx.strokeStyle = OUT; ctx.stroke(); ctx.fillStyle = "#1d6fd6"; ctx.fill(); ctx.fillStyle = "#58b0ff"; ctx.beginPath(); ctx.moveTo(o.x - 78, o.y - 42); ctx.lineTo(o.x + 78, o.y - 42); ctx.lineTo(o.x + 92, o.y + 6); ctx.lineTo(o.x - 92, o.y + 6); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 8; ctx.lineCap = "round"; for (let i = 0; i < 2; i++) { const y = o.y - 34 + i * 17 + ((T * 26) % 8); ctx.beginPath(); ctx.moveTo(o.x - 20, y); ctx.lineTo(o.x, y + 11); ctx.lineTo(o.x + 20, y); ctx.stroke(); } }
carter.front = (c, j) => {
  // santa hat, the bobble streaming behind
  const R = 36, x = j.head.x, y = j.head.y, w = Math.sin(T * 13) * 5; c.save(); c.translate(x, y); c.rotate(carter.headRot * 1); c.scale(1.12, 1.12); c.lineJoin = "round"; c.beginPath(); c.moveTo(-R * 0.86, -R * 0.62); c.quadraticCurveTo(-R * 0.5, -R * 1.75, -R * 1.25, -R * 1.72 + w); c.quadraticCurveTo(R * 0.25, -R * 2.05, R * 0.86, -R * 0.62); c.closePath(); c.lineWidth = 7; c.strokeStyle = OUT; c.stroke(); c.fillStyle = "#ff3f3a"; c.fill(); c.fillStyle = OUT; c.beginPath(); c.arc(-R * 1.28, -R * 1.68 + w, 11.5, 0, 7); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(-R * 1.28, -R * 1.68 + w, 8.5, 0, 7); c.fill(); c.fillStyle = OUT; c.beginPath(); c.roundRect(-R * 1.03, -R * 0.92, R * 2.06, 17, 9); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.roundRect(-R * 0.96, -R * 0.86, R * 1.92, 12, 6); c.fill(); c.restore();
};
function drawBoard() {
  // the keyboard he rides, foreshortened by the slope
  const a = P.th * 1.15 + P.spin; ctx.save(); ctx.translate(P.x, P.y - P.z - 3); ctx.scale(1, 0.62); ctx.rotate(-a + Math.PI / 2 - 0.42 * carter.face); box(-68, -23, 136, 46, 12, "#23262e"); for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) rr(-61 + i * 13.7 + (r === 2 && i > 1 && i < 7 ? 0 : 0), -17 + r * 12, 10.5, 9, 2.5, hue(T * 220 + i * 26 + r * 30)); ctx.restore();
}
function drawCarter(dt) {
  const c = carter, k = 1 - Math.exp(-dt * 14), air = P.z > 0, sad = state === "dead" || state === "over"; if (P.th > 0.12) c.face = 1; else if (P.th < -0.12) c.face = -1; const e = Math.abs(P.th), b = Math.sin(T * 21) * 0.04;
  let t = { ...POSE.guard, lean: 0.12 + e * 0.12, head: 0, l0: -0.42 - e * 0.1, k0: -0.55 - b, l1: 0.95, k1: -0.95 - b, s0: 0, s1: 0, a0: 1.35 + b * 3, e0: 0.35, a1: -1.25 - b * 3, e1: -0.25 };
  if (air) Object.assign(t, { l0: 0.15, k0: -1.35, l1: 1.25, k1: -1.5, lean: 0.3, a0: 0.55, e0: 0.35, a1: -2.2, e1: -0.3 }); if (P.down > 0 || sad) Object.assign(t, { ...POSE.panic, a0: 2.4 + Math.sin(T * 25) * 0.4, a1: -2.2, l0: Math.sin(T * 24) * 0.7, l1: -Math.sin(T * 24) * 0.7 });
  for (const n of KEYS) if (n !== "rot") c.rig[n] = lerp(c.rig[n], t[n] ?? 0, k);
  c.rig.rot = P.down > 0 ? (1 - P.down / 0.7) * TAU : air ? P.spin * c.face : clamp(e, 0, 1) * 0.42; c.headRot = -c.rig.rot * (P.down > 0 || air ? 0 : 0.7); c.x = P.x; c.y = P.y - P.z - 7;
  drawFighter(ctx, c, T, { alpha: P.inv > 0.1 && P.down <= 0 && Math.sin(T * 40) > 0.2 ? 0.5 : 1 });
}
function drawGround(vx, vy) {
  ctx.fillStyle = "#e6f1ff"; ctx.fillRect(vx - 60, vy - 60, VW + 120, VH + 120); const y0 = Math.floor((vy - 80) / 40) * 40;
  ctx.fillStyle = "#f7fbff"; ctx.beginPath(); for (let y = y0; y < vy + VH + 120; y += 40) ctx.lineTo(mid(y) - half(y) - 25 + Math.sin(y * 0.02) * 12, y); for (let y = y0 + Math.ceil((VH + 200) / 40) * 40; y >= y0; y -= 40) ctx.lineTo(mid(y) + half(y) + 25 + Math.sin(y * 0.023) * 12, y); ctx.fill();
  ctx.strokeStyle = "#dbe9fb"; ctx.lineWidth = 6; ctx.lineCap = "round"; for (let i = Math.floor(vy / 120); i * 120 < vy + VH; i++) { const r = Math.abs(Math.sin(i * 91.7) * 9999) % 1, x = mid(i * 120) + (r - 0.5) * 700; ctx.beginPath(); ctx.moveTo(x - 34, i * 120); ctx.quadraticCurveTo(x, i * 120 - 13, x + 34, i * 120); ctx.stroke(); }
  for (const s of [-1, 1]) { ctx.strokeStyle = "#c8dcf6"; ctx.lineWidth = 9; ctx.lineJoin = "round"; ctx.beginPath(); marks.forEach((m, i) => { const x = m[0] + s * 10 * Math.cos(m[2]), y = m[1] - s * 6 * Math.sin(m[2]); m[3] || !i ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }); ctx.stroke(); }
}
function drawAval(vx, vy) {
  if (state === "menu" || aval < vy - 190) return; const L = [["#b9d2f2", 34, 0.7, 86], ["#dbe9fb", 12, 1.1, 78], ["#ffffff", -22, 1.6, 74]];
  for (const [c, off, sp, r] of L) for (const o of [5, 0]) { ctx.fillStyle = o ? OUT : c; ctx.beginPath(); ctx.rect(vx - 80, vy - 200, VW + 160, Math.max(0, aval + off - vy + 200 + 4)); for (let i = Math.floor((vx - 120) / 74); i * 74 < vx + VW + 120; i++) { const q = Math.sin(T * 6 * sp + i * 2.1 + off) * 20 + Math.sin(i * 12.9 + off) * 22, x = i * 74, y = aval + off + q, rad = r * (0.72 + 0.28 * Math.sin(T * 5 * sp + i * 1.3)) + o; ctx.moveTo(x + rad, y); ctx.arc(x, y, rad, 0, TAU); } ctx.fill(); }
  if (Math.random() < 0.6 && state === "play") puff(vx + rand(0, VW), aval + 80, 1, 340, Math.PI / 2, 0.9);
}
function draw(dt) {
  const s = shake * 24, vx = cam.x - VW / 2, vy = cam.y - VH / 2; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, rand(-s, s) * DPR, rand(-s, s) * DPR); ctx.translate(-vx, -vy); drawGround(vx, vy);
  const list = [], see = (y) => y > vy - 40 && y < vy + VH + 260; for (const o of things) if (see(o.y)) { if (o.k === "ramp") drawRamp(o); else { if (o.k !== "gate") shadow(o.x, o.y, o.k === "tree" ? 46 : o.k === "gift" ? 24 : 42); list.push([o.y, () => drawThing(o)]); } }
  for (let i = Math.floor((vy - 60) / 88); i * 88 < vy + VH + 240; i++) for (const q of [-1, 1]) for (let j = 0; j < 7; j++) { const y = i * 88 + (j % 2) * 40 + 8, r = Math.abs(Math.sin(i * 17.3 + j * 5.1 + q) * 999) % 1, x = mid(y) + q * (half(y) + 95 + j * 92 + r * 34); if (x > vx - 90 && x < vx + VW + 90) { shadow(x, y, 46, 0.14); list.push([y, () => drawTree({ x, y, s: 1.05 + r * 0.4 })]); } }
  // rope under the train
  if (train.length) { const pts = [[P.x, P.y - P.z - 48], ...train.map((b) => [b.x, b.y - b.z - 16])]; list.push([P.y - 1, () => { ctx.lineJoin = ctx.lineCap = "round"; for (const [w, c] of [[9, OUT], [4.5, "#2f7bff"]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach((p) => ctx.lineTo(p[0], p[1])); ctx.stroke(); } }]); }
  train.forEach((b, i) => { shadow(b.x, b.y, 22 - Math.min(8, b.z * 0.05)); list.push([b.y + 0.5, () => { ctx.save(); ctx.translate(b.x, b.y - b.z); ctx.rotate(clamp(b.vx / 1600, -0.35, 0.35)); gift(b.c, 0.92 + Math.max(0, trainT - i * 0.03) * 0.7); ctx.restore(); }]); });
  shadow(P.x, P.y + 4, 56 - Math.min(26, P.z * 0.18)); list.push([P.y, () => { if (P.down <= 0 && state !== "dead" && state !== "over") drawBoard(); drawCarter(dt); }]); list.sort((a, b) => a[0] - b[0]); for (const l of list) l[1]();
  for (const p of fx) { ctx.globalAlpha = clamp(p.life * 4, 0, 1); if (p.k === "dot") dot(p.x, p.y, p.r * clamp(p.life * 4, 0.25, 1), p.c); else if (p.k === "box") { ctx.save(); ctx.translate(p.x, p.y - p.z - 20); ctx.rotate(p.a); ctx.translate(0, 20); gift(p.c, 0.92); ctx.restore(); } else if (p.k === "send") { const q = 1 - p.life / 0.5; ctx.save(); ctx.translate(lerp(p.x, cam.x, q * q), lerp(p.y, vy + 60, q * q)); gift(p.c, 1 - q * 0.5); ctx.restore(); } }
  ctx.globalAlpha = 1; drawAval(vx, vy);
  ctx.fillStyle = "#fff"; for (let i = 0; i < 46; i++) { const q = 0.5 + (i % 5) * 0.16, x = (((i * 137.5 + Math.sin(T + i) * 26 - vx * q) % (VW + 40)) + VW + 40) % (VW + 40), y = (((i * 211.3 + T * 90 * q - vy * q) % (VH + 40)) + VH + 40) % (VH + 40); ctx.globalAlpha = 0.95; dot(vx + x - 20, vy + y - 20, 2.5 + (i % 4) * 1.3, i % 3 ? "#fff" : "#c8dcf6"); } ctx.globalAlpha = 1;
  for (const p of fx) if (p.k === "pop") { ctx.globalAlpha = clamp(p.life * 3, 0, 1); ctx.font = `900 ${p.big ? 74 : 36}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = p.big ? 14 : 9; ctx.strokeStyle = OUT; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.big ? "#ffd45e" : "#fff"; ctx.fillText(p.s, p.x, p.y); } ctx.globalAlpha = 1;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (state !== "play" && state !== "dead") return;
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50);
  // where the next gate is, when it is off the screen
  const g = things.find((o) => o.k === "gate" && !o.on && o.y > P.y); if (g && state === "play" && g.y - 240 > vy + VH) { const x = clamp((g.x - vx) * Z, 34, W - 34), y = H - 34 + Math.sin(T * 6) * 4, u = clamp(1 - (g.y - P.y) / 2600, 0.45, 1); ctx.globalAlpha = u; ctx.beginPath(); ctx.moveTo(x - 15, y - 12); ctx.lineTo(x + 15, y - 12); ctx.lineTo(x, y + 12); ctx.closePath(); ctx.lineWidth = 7; ctx.stroke(); ctx.fillStyle = "#ff5a4e"; ctx.fill(); ctx.globalAlpha = 1; }
}

let last = performance.now(), accT = 0;
function frame(t) {
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; accT += dt; while (accT >= STEP) { sim(STEP); accT -= STEP; }
  if (hiss) { const on = state === "play" && P.z <= 0; hiss.g.gain.setTargetAtTime(on ? 0.015 + Math.abs(P.th) * 0.05 : 0, ac.currentTime, 0.05); rumble.g.gain.setTargetAtTime(state === "play" ? clamp(1 - (P.y - aval) / 900, 0.05, 1) * 0.5 : 0, ac.currentTime, 0.1); }
  draw(dt); requestAnimationFrame(frame);
}
resize(); world(); requestAnimationFrame(frame);
