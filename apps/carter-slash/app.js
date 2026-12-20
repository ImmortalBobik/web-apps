// Carter Slash — hold to slow time and aim, let go and Carter dashes through every virus in the way
// with a giant screwdriver. Each extra virus in one dash is worth more than the last.
import { POSE, KEYS, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416", norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let W = 0, H = 0, DPR = 1, Z = 1, AW = 1000, AH = 800; // the arena is always exactly the screen
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / 600, H / 780) || 1; AW = W / Z || 1000; AH = H / Z || 800;
  if (state === "menu") { P.x = AW / 2; P.y = AH * 0.62; }
}

/* ---------- tuning ---------- */
const STEP = 1 / 240, DASH = 2500, FAR = 520, NEAR = 90, REACH = 40, SLOW = 0.16, FOCUS = 1.7;
const FOE = {
  bug: { r: 32, v: 88, c: "#ff5a4e", d: "#c93a30" },
  spit: { r: 32, v: 66, c: "#9b5de5", d: "#7139b5" },
  guard: { r: 37, v: 62, c: "#4c6ef5", d: "#3450c4" },
  bomb: { r: 33, v: 76, c: "#ffb020", d: "#cf8300" },
  big: { r: 56, v: 50, c: "#ef476f", d: "#b92c50" },
};

/* ---------- state ---------- */
let state = "menu", T = 0, score = 0, best = 0, wave = 0, hearts = 3, foes = [], shots = [], queue = [], fx = [], spawnT = 0, restT = 0, shake = 0, freeze = 0, endT = 0, focus = 1, slow = 1, chain = 0, flash = 0;
try { best = +localStorage.getItem("carter-slash-best") || 0; } catch {}
const P = { x: 500, y: 480, inv: 0, dash: null, cd: 0 }, aim = { on: false, x: 1, y: 0 };
const carter = { kind: "carter", size: 1, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, rot: 0, blade: -0.6, front: driver };
new ResizeObserver(resize).observe(canvas);

function start() {
  audio(); state = "play"; score = wave = 0; hearts = 3; foes = []; shots = []; queue = []; fx = []; restT = 0.5; endT = 0; focus = 1; slow = 1; chain = 0; freeze = 0; aim.on = false;
  Object.assign(P, { x: AW / 2, y: AH / 2, inv: 0, dash: null, cd: 0 }); $("#ui").classList.add("hide");
}
function nextWave() {
  wave++; const n = 3 + Math.round(wave * 1.9);
  for (let i = 0; i < n; i++) { const r = Math.random(); queue.push(wave > 1 && r < 0.18 ? "spit" : wave > 2 && r < 0.34 ? "guard" : wave > 1 && r > 0.84 ? "bomb" : wave > 4 && r > 0.75 ? "big" : "bug"); }
  if (wave === 2) queue[1] = "bomb"; if (wave === 3) queue[1] = "guard"; if (wave === 5) queue[1] = "big";
  spawnT = 0; if (wave > 1) { fx.push({ k: "pop", x: AW / 2, y: AH * 0.3, vx: 0, vy: -30, s: wave, big: 2, c: "#fff", life: 1 }); tone(440, 0.12, 0.06, "triangle"); tone(660, 0.2, 0.06, "triangle", null, 0.1); }
  if (wave > 1 && wave % 4 === 1 && hearts < 3) { hearts++; fx.push({ k: "pop", x: P.x, y: P.y - 110, vx: 0, vy: -70, s: "♥", big: 1, c: "#ff5a4e", life: 1 }); }
}
function addFoe(k, x, y, wait = 0.8) { foes.push({ k, ...FOE[k], x, y, vx: 0, vy: 0, wait, t: rand(0, 9), a: Math.atan2(P.y - y, P.x - x), hp: k === "big" ? 2 : 1, shoot: rand(1.5, 3), fuse: 0, hit: 0, stun: 0 }); }
function edgeSpot() {
  for (let i = 0; i < 20; i++) { const x = rand(50, AW - 50), y = rand(80, AH - 60), e = Math.min(x, AW - x, y, AH - y); if (e < 150 && Math.hypot(x - P.x, y - P.y) > 260) return [x, y]; }
  return [P.x < AW / 2 ? AW - 60 : 60, P.y < AH / 2 ? AH - 70 : 90];
}

/* ---------- input: hold to aim, let go to dash ---------- */
const wrap = $("#wrap"), keys = new Set(); let pid = null, touch = false, sx = 0, sy = 0;
const world = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / Z, (e.clientY - r.top) / Z]; };
function point(e) {
  const [x, y] = world(e);
  // a mouse aims at the pointer; a finger pulls the aim from wherever it landed, and a plain tap goes to the tap
  if (touch && Math.hypot(x - sx, y - sy) > 16) { aim.x = (x - sx) * 2.4; aim.y = (y - sy) * 2.4; } else { aim.x = x - P.x; aim.y = y - P.y; }
}
wrap.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a") || state !== "play" || pid !== null) return; pid = e.pointerId; touch = e.pointerType !== "mouse"; [sx, sy] = world(e); try { wrap.setPointerCapture(pid); } catch {} point(e); aim.on = true; });
wrap.addEventListener("pointermove", (e) => { if (e.pointerId === pid) point(e); });
wrap.addEventListener("pointerup", (e) => { if (e.pointerId === pid) { point(e); pid = null; release(); } });
wrap.addEventListener("pointercancel", (e) => { if (e.pointerId === pid) { pid = null; aim.on = false; } });
wrap.addEventListener("contextmenu", (e) => e.preventDefault());
const DIRS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
addEventListener("keydown", (e) => {
  if (DIRS[e.code]) { keys.add(e.code); e.preventDefault(); }
  else if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (e.repeat) return; if (state === "menu" || (state === "over" && T - overAt > 0.4)) start(); else if (state === "play") { aim.on = true; aim.x = carter.face * 320; aim.y = 0; } }
});
addEventListener("keyup", (e) => { keys.delete(e.code); if (e.code === "Space" || e.code === "Enter") release(); });
addEventListener("blur", () => { keys.clear(); aim.on = false; pid = null; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = "hold to aim · let go to slash";
function release() { if (aim.on && state === "play") dashTo(aim.x, aim.y); aim.on = false; }
function landing(dx, dy) { const d = Math.hypot(dx, dy) || 1, L = clamp(d, NEAR, FAR); return [clamp(P.x + (dx / d) * L, 40, AW - 40), clamp(P.y + (dy / d) * L, 90, AH - 85)]; }
function dashTo(dx, dy) {
  if (state !== "play" || P.dash || P.cd > 0) return;
  const [x, y] = landing(dx, dy), d = Math.hypot(x - P.x, y - P.y); if (d < 12) return;
  P.dash = { x0: P.x, y0: P.y, dx: (x - P.x) / d, dy: (y - P.y) / d, left: d, trail: { k: "trail", x: P.x, y: P.y, x1: P.x, y1: P.y, vx: 0, vy: 0, life: 0.35, n: 0 } };
  fx.push(P.dash.trail); chain = 0; if (Math.abs(dx) > 8) carter.face = Math.sign(dx); burst(0.28, 0.16, 2600, "bandpass"); tone(300, 0.12, 0.05, "triangle", 900);
}

/* ---------- sound ---------- */
let ac, noise;
function audio() {
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    ac.resume();
  } catch {}
}
function tone(f, len, vol = 0.08, type = "square", f2, wait = 0) { if (!ac || ac.state !== "running") return; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t, rand(0, 0.3)); n.stop(t + len); }

/* ---------- fighting ---------- */
const sparks = (x, y, n, cols, sp = 420) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(0.2, 1) * sp; fx.push({ k: "dot", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(3, 8), c: cols[i % cols.length], life: rand(0.3, 0.65), drag: 1 }); } };
function kill(o, ang) {
  if (o.dead) return; o.dead = 1; chain++; const pts = chain * 10; score += pts; focus = Math.min(1, focus + 0.16);
  fx.push({ k: "pop", x: o.x, y: o.y - o.r - 14, vx: 0, vy: -90, s: `+${pts}`, big: chain > 2 ? 1 : 0, c: chain > 2 ? "#ff5a4e" : OUT, life: 0.8 });
  for (const s of [-1, 1]) fx.push({ k: "half", o: { ...o, hit: 0 }, ang, s, x: o.x, y: o.y, vx: Math.cos(ang) * 130 - Math.sin(ang) * s * 190, vy: Math.sin(ang) * 130 + Math.cos(ang) * s * 190, a: 0, va: s * rand(2, 5), life: 0.6, drag: 1 });
  sparks(o.x, o.y, 9, [o.c, o.d, "#fff"], 460); shake = Math.max(shake, 0.12 + chain * 0.03); freeze = Math.max(freeze, 0.022 + Math.min(chain, 6) * 0.009);
  tone(420 * Math.pow(1.122, Math.min(chain, 14)), 0.15, 0.08, "triangle", 900 * Math.pow(1.08, Math.min(chain, 14))); burst(0.25, 0.1, 3200, "highpass");
}
function slash(o, d) {
  const ang = Math.atan2(d.dy, d.dx); o.cut = d; // one cut per dash
  if (o.k === "guard" && Math.abs(norm(Math.atan2(d.y0 - o.y, d.x0 - o.x) - o.a)) < 0.95) {
    // straight into the shield: he bounces off and has to come round the back
    P.dash = null; P.cd = 0.12; P.inv = 0.45; o.stun = 0.7; o.hit = 0.25; P.x = o.x - d.dx * (o.r + 70); P.y = o.y - d.dy * (o.r + 70); P.kx = -d.dx * 420; P.ky = -d.dy * 420;
    shake = 0.22; tone(1500, 0.25, 0.07, "square", 1100); burst(0.35, 0.12, 4000, "highpass"); sparks(o.x - d.dx * o.r, o.y - d.dy * o.r, 12, ["#fff", "#ffd23f"], 520); return;
  }
  if (o.k === "bomb") { if (!o.fuse) { o.fuse = 0.42; o.hit = 0.2; tone(700, 0.4, 0.05, "square", 1900); } return; }
  if (--o.hp > 0) { o.hit = 0.25; o.r = 46; o.vx = d.dx * 260; o.vy = d.dy * 260; shake = 0.15; freeze = 0.04; tone(240, 0.12, 0.09, "square", 160); sparks(o.x, o.y, 8, [o.c, "#fff"]); return; }
  kill(o, ang);
  if (o.k === "big") for (const s of [-1, 1]) { addFoe("bug", o.x - d.dy * s * 50, o.y + d.dx * s * 50, 0); const b = foes[foes.length - 1]; b.vx = -d.dy * s * 420; b.vy = d.dx * s * 420; b.stun = 0.5; b.cut = d; }
}
function boom(o) {
  kill(o, rand(0, TAU)); const R = 165; fx.push({ k: "ring", x: o.x, y: o.y, vx: 0, vy: 0, r: R, life: 0.35 }); shake = 0.45; burst(0.6, 0.5, 600); tone(130, 0.4, 0.14, "sine", 40); sparks(o.x, o.y, 20, ["#ffd23f", "#ff5a4e", "#fff"], 760);
  for (const q of foes) if (!q.dead && !q.wait && Math.hypot(q.x - o.x, q.y - o.y) < R + q.r * 0.5) { if (q.k === "bomb") q.fuse = q.fuse || 0.14; else kill(q, Math.atan2(q.y - o.y, q.x - o.x)); }
  if (Math.hypot(P.x - o.x, P.y - o.y) < R - 35) hurt();
}
function hurt() {
  if (P.inv > 0 || P.dash || state !== "play") return; hearts--; P.inv = 1.5; shake = 0.5; flash = 0.5; burst(0.45, 0.35, 700); tone(220, 0.4, 0.12, "sawtooth", 60); sparks(P.x, P.y, 16, ["#ff5a4e", "#fff"], 500);
  for (const o of foes) { const d = Math.hypot(o.x - P.x, o.y - P.y) || 1; if (d < 230) { o.vx += ((o.x - P.x) / d) * 620; o.vy += ((o.y - P.y) / d) * 620; o.stun = 0.5; } }
  if (hearts <= 0) { state = "dead"; endT = 0; aim.on = false; }
}
function sim(real) {
  T += real; shake = Math.max(0, shake - real); flash = Math.max(0, flash - real); if (freeze > 0) { freeze -= real; return; }
  if (state === "play" && aim.on && keys.size) { let x = 0, y = 0; for (const k of keys) { x += DIRS[k][0]; y += DIRS[k][1]; } if (x || y) { const d = Math.hypot(x, y), q = 1 - Math.exp(-real * 14); aim.x = lerp(aim.x, (x / d) * 340, q); aim.y = lerp(aim.y, (y / d) * 340, q); } }
  // holding slows the world down for as long as his focus lasts
  const slowing = state === "play" && aim.on && !P.dash && focus > 0; if (slowing) focus = Math.max(0, focus - real / FOCUS); else if (!aim.on) focus = Math.min(1, focus + real * 0.32);
  slow = lerp(slow, slowing ? SLOW : state === "dead" ? 0.3 : 1, 1 - Math.exp(-real * 22)); const dt = real * slow;
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.drag) { const q = Math.exp(-dt * 3.5); p.vx *= q; p.vy *= q; } if (p.va) p.a += p.va * dt; } fx = fx.filter((p) => p.life > 0);
  if (state === "dead") { endT += real; if (endT > 1.1) over(); }
  if (state !== "play") return;
  P.inv = Math.max(0, P.inv - dt); P.cd = Math.max(0, P.cd - real); if (P.kx || P.ky) { P.x += P.kx * dt; P.y += P.ky * dt; const q = Math.exp(-dt * 9); P.kx *= q; P.ky *= q; }
  if (P.dash) {
    const d = P.dash, s = Math.min(d.left, DASH * real), x0 = P.x, y0 = P.y; P.x += d.dx * s; P.y += d.dy * s; d.left -= s; d.trail.x1 = P.x; d.trail.y1 = P.y; d.trail.life = 0.35;
    for (const o of foes) { if (o.dead || o.wait || o.cut === d) continue; const q = clamp((o.x - x0) * d.dx + (o.y - y0) * d.dy, 0, s); if (Math.hypot(o.x - x0 - d.dx * q, o.y - y0 - d.dy * q) < o.r + REACH) { slash(o, d); if (!P.dash) break; } }
    shots = shots.filter((b) => { if (Math.hypot(b.x - P.x, b.y - P.y) > 62) return true; sparks(b.x, b.y, 4, ["#d9b8ff", "#fff"], 250); return false; });
    if (P.dash && d.left <= 0) { P.dash = null; P.cd = 0.07; P.inv = Math.max(P.inv, 0.16); if (chain >= 3) { fx.push({ k: "ring", x: P.x, y: P.y, vx: 0, vy: 0, r: 110, life: 0.3 }); } }
  }
  P.x = clamp(P.x, 40, AW - 40); P.y = clamp(P.y, 90, AH - 85);
  // waves
  if (!queue.length && !foes.length) { restT -= dt; if (restT <= 0) { nextWave(); restT = 0.7; } }
  spawnT -= dt; if (queue.length && spawnT <= 0 && foes.length < 5 + wave) { addFoe(queue.shift(), ...edgeSpot()); spawnT = Math.max(0.22, 0.75 - wave * 0.04); }
  const pace = Math.min(1.7, 0.94 + wave * 0.045);
  for (const o of foes) {
    if (o.wait > 0) { o.wait = Math.max(0, o.wait - dt); continue; }
    o.t += dt; o.hit = Math.max(0, o.hit - dt); o.stun = Math.max(0, o.stun - dt); const dx = P.x - o.x, dy = P.y - o.y, d = Math.hypot(dx, dy) || 1, to = Math.atan2(dy, dx);
    if (o.fuse) { o.fuse -= dt; if (o.fuse <= 0) { boom(o); continue; } }
    o.a += clamp(norm(to - o.a), -1, 1) * (o.k === "guard" ? 1.5 : 7) * dt;
    let go = o.stun || o.fuse ? 0 : o.v * pace; if (o.k === "spit") { if (d < 270) go *= -0.7; else if (d < 330) go = 0; o.shoot -= dt; if (o.shoot <= 0) { o.shoot = rand(2.4, 3.4); shots.push({ x: o.x, y: o.y, vx: (dx / d) * 215, vy: (dy / d) * 215, life: 6 }); tone(620, 0.12, 0.05, "square", 260); o.hit = 0.1; } }
    const q = 1 - Math.exp(-dt * 5); o.vx = lerp(o.vx, (dx / d) * go, q); o.vy = lerp(o.vy, (dy / d) * go, q);
    for (const z of foes) if (z !== o && !z.wait) { const ex = o.x - z.x, ey = o.y - z.y, e = Math.hypot(ex, ey) || 1, m = (o.r + z.r) * 0.92; if (e < m) { o.x += (ex / e) * (m - e) * 0.12; o.y += (ey / e) * (m - e) * 0.12; } }
    o.x = clamp(o.x + o.vx * dt, o.r, AW - o.r); o.y = clamp(o.y + o.vy * dt, o.r + 40, AH - o.r);
    if (d < o.r + 24 && !o.fuse) hurt();
  }
  for (const b of shots) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; if (Math.hypot(b.x - P.x, b.y - P.y) < 34 && !P.dash && P.inv <= 0) { b.life = 0; hurt(); } }
  shots = shots.filter((b) => b.life > 0 && b.x > -20 && b.x < AW + 20 && b.y > -20 && b.y < AH + 20); foes = foes.filter((o) => !o.dead);
}
let overAt = 0;
function over() {
  state = "over"; overAt = T; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-slash-best", String(best)); } catch {} }
  $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const rnd = (n) => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };
const shadow = (x, y, w) => { ctx.fillStyle = "rgba(10,70,55,.2)"; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.3, 0, 0, TAU); ctx.fill(); };
// Carter's screwdriver, drawn under his near hand so he really grips it
function driver(c, j) {
  c.save(); c.translate(j.A0.hand.x, j.A0.hand.y); c.rotate(carter.blade); c.lineJoin = "round";
  const bar = (x, y, w, h, r, col) => { c.fillStyle = OUT; c.beginPath(); c.roundRect(x - 3, y - 3, w + 6, h + 6, r + 2); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  bar(18, -6, 92, 12, 2, "#dfe6ee"); c.fillStyle = "#fff"; c.fillRect(20, -4, 88, 3);
  c.fillStyle = OUT; c.beginPath(); c.moveTo(106, -14); c.lineTo(140, -9); c.lineTo(140, 9); c.lineTo(106, 14); c.fill(); c.fillStyle = "#b9c4d2"; c.beginPath(); c.moveTo(109, -10); c.lineTo(136, -6); c.lineTo(136, 6); c.lineTo(109, 10); c.fill();
  bar(-30, -12, 50, 24, 9, "#ff5a4e"); c.fillStyle = "#ffd23f"; c.fillRect(-20, -12, 6, 24); c.fillRect(-6, -12, 6, 24); c.restore();
}
function drawFoe(o) {
  // always drawn around 0,0 so a dead one can be drawn as two halves
  const r = o.r, look = { x: Math.cos(o.a), y: Math.sin(o.a) }, w = Math.sin(o.t * 9) * 3, body = o.hit > 0 ? "#fff" : o.c;
  ctx.strokeStyle = OUT; ctx.lineWidth = 6; ctx.lineCap = "round";
  if (o.k === "big" || o.k === "spit") for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + o.t * 0.5, q = r + 10 + Math.sin(o.t * 6 + i * 2) * 3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8); ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); ctx.stroke(); dot(Math.cos(a) * q, Math.sin(a) * q, 7, OUT); dot(Math.cos(a) * q, Math.sin(a) * q, 4, body); }
  else for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { const k = Math.sin(o.t * 14 + i * 2 + s) * 5; ctx.beginPath(); ctx.moveTo(s * r * 0.7, i * 10 + 6); ctx.lineTo(s * (r + 8), i * 13 + k); ctx.lineTo(s * (r + 13), i * 15 + 13 + k); ctx.stroke(); }
  dot(0, 0, r + 4, OUT); ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip(); ctx.fillStyle = o.hit > 0 ? "#fff" : o.d; ctx.fillRect(-r, -r, r * 2, r * 2); dot(-r * 0.1, -r * 0.18, r * 0.98, body); dot(-r * 0.4, -r * 0.5, r * 0.2, "rgba(255,255,255,.45)"); ctx.restore();
  if (o.k === "bomb") { ctx.strokeStyle = OUT; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(4, -r - 16, 15, -r - 15); ctx.stroke(); dot(15, -r - 15, o.fuse ? 12 + Math.sin(o.t * 60) * 4 : 5 + Math.sin(o.t * 12) * 2, o.fuse ? "#fff" : "#ff5a4e"); }
  const ex = look.x * r * 0.22, ey = look.y * r * 0.2 - r * 0.06;
  if (o.k === "spit") { dot(ex, ey, r * 0.46, OUT); dot(ex, ey, r * 0.38, "#fff"); dot(ex + look.x * 5, ey + look.y * 5, r * 0.19, OUT); }
  else for (const s of [-1, 1]) { const x = ex + s * r * 0.34; dot(x, ey, r * 0.25, "#fff"); dot(x + look.x * r * 0.09, ey + look.y * r * 0.09, r * 0.13, OUT); ctx.strokeStyle = OUT; ctx.lineWidth = r * 0.13; ctx.beginPath(); ctx.moveTo(x - r * 0.24, ey - r * (s < 0 ? 0.36 : 0.16)); ctx.lineTo(x + r * 0.24, ey - r * (s < 0 ? 0.16 : 0.36)); ctx.stroke(); }
  if (o.k !== "spit") { ctx.strokeStyle = OUT; ctx.lineWidth = r * 0.1; ctx.beginPath(); for (let i = 0; i < 5; i++) ctx.lineTo(ex + (i - 2) * r * 0.16, ey + r * 0.5 + (i % 2 ? -4 : 2) + w * 0.3); ctx.stroke(); }
  if (o.k === "guard") { ctx.save(); ctx.rotate(o.a); for (const [c, q] of [[OUT, 17], [o.hit > 0 ? "#fff" : "#ffd23f", 10]]) { ctx.strokeStyle = c; ctx.lineWidth = q; ctx.beginPath(); ctx.arc(0, 0, r + 15, -0.95, 0.95); ctx.stroke(); } ctx.restore(); }
}
function drawBoard() {
  ctx.fillStyle = "#bfeede"; ctx.fillRect(-60, -60, AW + 120, AH + 120); ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = "#a5dfcb"; ctx.lineWidth = 9;
  for (let i = 0; i < 16; i++) { const x = rnd(i) * AW, y = rnd(i + 40) * AH, s = i % 2 ? 1 : -1, l = 80 + rnd(i + 9) * 150; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * l, y); ctx.lineTo(x + s * (l + 60), y + 60); ctx.lineTo(x + s * (l + 60), y + 60 + l); ctx.stroke(); dot(x, y, 14, "#a5dfcb"); dot(x, y, 6, "#bfeede"); dot(x + s * (l + 60), y + 60 + l, 14, "#a5dfcb"); dot(x + s * (l + 60), y + 60 + l, 6, "#bfeede"); }
  const cx = AW / 2, cy = AH / 2 + 40; for (let i = -4; i <= 4; i++) { rr(cx + i * 28 - 5, cy - 152, 10, 304, 3, "#a5dfcb"); rr(cx - 152, cy + i * 28 - 5, 304, 10, 3, "#a5dfcb"); } rr(cx - 134, cy - 134, 268, 268, 20, "#a5dfcb"); rr(cx - 118, cy - 118, 236, 236, 14, "#b3e7d5");
}
function poseCarter(dt) {
  const c = carter, d = P.dash; let t, rot = 0, blade;
  if (state === "dead" || state === "over") { t = { ...POSE.sad }; blade = 1.2; }
  else if (d) { t = { ...POSE.guard, lean: 0.75, head: -0.35, l0: -0.9, k0: -0.3, l1: 1.1, k1: -1.2, a0: 1.5, e0: 0.1, a1: -1.4, e1: -0.3 }; rot = Math.atan2(d.dy, Math.abs(d.dx) + 0.35) * 0.55; blade = Math.atan2(d.dy, Math.abs(d.dx)) - rot; }
  else if (aim.on) { t = { ...POSE.guard, lean: 0.4, head: -0.2, l0: -0.75, k0: -0.35, l1: 0.95, k1: -1.1, a0: -0.9, e0: -0.5, a1: 1.3, e1: 0.5 }; blade = Math.PI - 0.5; if (Math.abs(aim.x) > 12) c.face = Math.sign(aim.x); }
  else { const b = Math.sin(T * 5) * 0.06; t = { ...POSE.guard, lean: 0.1 + b * 0.5, l0: -0.35, k0: -0.2 - b, l1: 0.4, k1: -0.35 - b, a0: 0.75 + b, e0: 0.75, a1: -0.5 - b, e1: 0.7 }; blade = -0.75 + b; }
  const k = 1 - Math.exp(-dt * (d ? 60 : 18)); for (const n of KEYS) c.rig[n] = lerp(c.rig[n], t[n] ?? 0, k);
  c.rot = lerp(c.rot, rot, k); c.blade += norm(blade - c.blade) * k; c.rig.rot = c.rot; const j = joints(c.rig); c.x = P.x; c.y = P.y - j.hip.y - 6;
}
function drawTrail(p) {
  const dx = p.x1 - p.x, dy = p.y1 - p.y, d = Math.hypot(dx, dy); if (d < 4) return; const nx = -dy / d, ny = dx / d, q = clamp(p.life / 0.35, 0, 1);
  for (const [w, c] of [[46, "rgba(255,90,78,.45)"], [30, "#ff5a4e"], [15, "#fff"]]) { const h = w * q; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(p.x + dx * 0.6 + nx * h, p.y + dy * 0.6 + ny * h, p.x1 + (dx / d) * 30 * q, p.y1 + (dy / d) * 30 * q); ctx.quadraticCurveTo(p.x + dx * 0.6 - nx * h, p.y + dy * 0.6 - ny * h, p.x, p.y); ctx.fill(); }
}
function draw(dt) {
  const s = shake * 24; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, rand(-s, s) * DPR, rand(-s, s) * DPR); drawBoard();
  const focusing = clamp((1 - slow) / (1 - SLOW), 0, 1); if (state === "play" && focusing > 0.02) { ctx.fillStyle = `rgba(16,60,90,${focusing * 0.32})`; ctx.fillRect(-60, -60, AW + 120, AH + 120); }
  for (const o of foes) if (o.wait > 0) { const q = 1 - o.wait / 0.8, r = o.r * (0.4 + q * 0.8); ctx.strokeStyle = o.c; ctx.lineWidth = 7; ctx.setLineDash([16, 12]); ctx.lineDashOffset = -T * 80; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]); dot(o.x, o.y, o.r * q * 0.6, o.c); }
  for (const o of foes) if (!o.wait) shadow(o.x, o.y + o.r + 8, o.r); shadow(P.x, P.y + 74, 46);
  // where the dash would go, and everything it would cut
  if (state === "play" && aim.on && !P.dash) {
    const [x, y] = landing(aim.x, aim.y), dx = x - P.x, dy = y - P.y, d = Math.hypot(dx, dy) || 1; ctx.lineCap = "round"; ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = REACH * 1.6; ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(x, y); ctx.stroke();
    ctx.strokeStyle = "#ff5a4e"; ctx.lineWidth = 7; ctx.setLineDash([2, 18]); ctx.lineDashOffset = -T * 120; ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]); dot(x, y, 15, "#fff"); dot(x, y, 9, "#ff5a4e");
    for (const o of foes) if (!o.wait) { const q = clamp((o.x - P.x) * dx / d + (o.y - P.y) * dy / d, 0, d); if (Math.hypot(o.x - P.x - (dx / d) * q, o.y - P.y - (dy / d) * q) < o.r + REACH) dot(o.x, o.y, o.r + 13, "#fff"); }
  }
  for (const p of fx) if (p.k === "trail") drawTrail(p);
  poseCarter(dt); const me = () => { if (P.inv > 0.2 && !P.dash && state === "play" && Math.sin(T * 40) > 0.2) ctx.globalAlpha = 0.45; drawFighter(ctx, carter, T, { alpha: ctx.globalAlpha }); ctx.globalAlpha = 1; };
  const list = foes.filter((o) => !o.wait).map((o) => [o.y + o.r, () => { ctx.save(); ctx.translate(o.x, o.y + Math.sin(o.t * 5) * 3); drawFoe(o); ctx.restore(); }]); list.push([P.y + (P.dash ? 999 : 60), me]); list.sort((a, b) => a[0] - b[0]); for (const l of list) l[1]();
  for (const b of shots) { dot(b.x, b.y, 15 + Math.sin(T * 20) * 2, "rgba(155,93,229,.35)"); dot(b.x, b.y, 11, OUT); dot(b.x, b.y, 8, "#c79bff"); dot(b.x - 2, b.y - 3, 3, "#fff"); }
  for (const p of fx) {
    ctx.globalAlpha = clamp(p.life * 3, 0, 1);
    if (p.k === "dot") dot(p.x, p.y, p.r * clamp(p.life * 4, 0.2, 1), p.c);
    else if (p.k === "half") { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a + p.ang); ctx.beginPath(); ctx.rect(-200, p.s > 0 ? 0 : -200, 400, 200); ctx.clip(); ctx.rotate(-p.ang); drawFoe(p.o); ctx.restore(); }
    else if (p.k === "ring") { const q = 1 - p.life / 0.35; ctx.strokeStyle = "#fff"; ctx.lineWidth = 26 * (1 - q) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.35 + 0.65 * Math.sqrt(clamp(q, 0, 1))), 0, TAU); ctx.stroke(); }
    else if (p.k === "pop") { ctx.font = `900 ${[34, 50, 130][p.big]}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = p.big > 1 ? 18 : 10; ctx.strokeStyle = p.big > 1 ? OUT : "#fff"; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.s, p.x, p.y); }
  }
  ctx.globalAlpha = 1;
  // what is left of his focus, as a ring at his feet
  if (state === "play" && (focus < 0.99 || aim.on)) { ctx.lineCap = "round"; for (const [w, c, q] of [[12, OUT, 1], [7, "#fff", focus]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.ellipse(P.x, P.y + 76, 50, 15, 0, 0.5, 0.5 + Math.max(0.01, q) * (Math.PI - 1)); ctx.stroke(); } }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (flash > 0) { ctx.fillStyle = `rgba(255,90,78,${flash * 0.5})`; ctx.fillRect(0, 0, W, H); }
  if (state !== "play" && state !== "dead") return;
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50);
  for (let i = 0; i < 3; i++) { const x = W - 26 - i * 30, y = 32; ctx.fillStyle = i < hearts ? "#ff5a4e" : "rgba(20,20,22,.2)"; ctx.beginPath(); ctx.moveTo(x, y + 11); ctx.bezierCurveTo(x - 20, y - 3, x - 9, y - 17, x, y - 5); ctx.bezierCurveTo(x + 9, y - 17, x + 20, y - 3, x, y + 11); ctx.fill(); }
}

let last = performance.now(), accT = 0;
function frame(t) {
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; accT += dt; while (accT >= STEP) { sim(STEP); accT -= STEP; }
  draw(dt); requestAnimationFrame(frame);
}
resize(); requestAnimationFrame(frame);
