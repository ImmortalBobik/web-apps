// Carter Juggle — keep a growing pile of PC parts in the air by heading them. Where a part hits
// his head decides where it flies. Swollen batteries must never touch him; gold chips pay out
// after three headers. Three parts on the floor and the stream is over.
import { POSE, KEYS, walkPose, drawFighter, joints, U } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416", WW = 720, WH = 1000, FLOOR = 900, S = 1.55; // S = Carter's size
let SIDE = 360, W = 0, H = 0, DPR = 1, Z = 1, VW = WW, VH = WH, OY = 0;
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  // narrow phones get a narrower studio, so Carter stays big
  Z = Math.min(W / 560, H / WH) || 1; VW = W / Z; SIDE = Math.min(360, VW / 2); VH = H / Z; OY = VH - WH; // extra height goes above, so parts fly higher on phones
}
new ResizeObserver(resize).observe(canvas);

/* ---------- tuning ---------- */
const STEP = 1 / 240, RUN = 950, HR = 27 * U * S + 10;
const KIND = {
  ram: { r: 36, g: 900, up: 1100, pts: 1 },
  fan: { r: 40, g: 520, up: 760, pts: 1 },
  gpu: { r: 46, g: 1200, up: 1250, pts: 2 },
  bomb: { r: 36, g: 680 },
  gold: { r: 30, g: 850, up: 1050 },
};

/* ---------- state ---------- */
let state = "menu", T = 0, time = 0, score = 0, best = 0, hearts = 3, parts = [], pend = [], fx = [], shake = 0, endT = 0, target = 0, keyDir = 0, nextSpawn = 0, nextBomb = 0, nextGold = 0, hurtT = 0;
try { best = +localStorage.getItem("carter-juggle-best") || 0; } catch {}
const C = { x: 0, vx: 0, q: 0, nod: 0 };
const carter = { kind: "carter", size: S, x: 0, y: FLOOR, face: 1, rig: { ...POSE.guard } };
// the hitbox is his head in the standing pose, so it never depends on the frame rate
const HJ = joints({ ...POSE.guard, lean: 0.06, head: -0.4 }).head;
const head = () => ({ x: C.x + HJ.x * S * carter.face, y: FLOOR + HJ.y * S });
const live = () => parts.filter((p) => p.k !== "bomb" && p.k !== "gold").length;
const want = () => Math.min(5, 1 + Math.floor(time / 18));

function start() {
  audio(); state = "play"; score = 0; time = 0; hearts = 3; parts = []; pend = []; fx = []; endT = 0; hurtT = 0; C.x = target = 0; C.vx = 0; keyDir = 0;
  nextSpawn = 0; nextBomb = 18; nextGold = rand(20, 26); pend.push({ k: "ram", x: 0, t: 0.5 }); $("#ui").classList.add("hide");
}
function pick() { const r = Math.random(); return time < 10 ? "ram" : r < 0.45 ? "ram" : r < 0.75 ? "fan" : "gpu"; }
function spawn(k, x) { const d = KIND[k]; parts.push({ k, x, y: -OY - d.r - 10, vx: 0, vy: k === "bomb" ? 120 : 60, a: rand(0, TAU), va: rand(-2, 2), r: d.r, cd: 0, n: 0, life: 0 }); tone(300, 0.12, 0.04, "triangle", 500); }

/* ---------- input: steer ---------- */
const wrap = $("#wrap"); let tp = null, tx0 = 0, tt0 = 0;
const toWorld = (cx) => (cx - canvas.getBoundingClientRect().left - W / 2) / Z;
wrap.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,a") || state !== "play") return;
  if (e.pointerType === "mouse") { target = toWorld(e.clientX); return; }
  // touch steers by dragging anywhere, so the finger never covers the action
  tp = e.pointerId; tx0 = e.clientX; tt0 = C.x; try { wrap.setPointerCapture(tp); } catch {}
});
wrap.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { target = toWorld(e.clientX); keyDir = 0; } else if (e.pointerId === tp) target = tt0 + ((e.clientX - tx0) / Z) * 1.5; });
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => { if (e.pointerId === tp) tp = null; });
wrap.addEventListener("contextmenu", (e) => e.preventDefault());
const KL = ["ArrowLeft", "KeyA"], KR = ["ArrowRight", "KeyD"];
addEventListener("keydown", (e) => {
  if (KL.includes(e.code)) { keyDir = -1; e.preventDefault(); } else if (KR.includes(e.code)) { keyDir = 1; e.preventDefault(); }
  else if (["Space", "Enter"].includes(e.code)) { e.preventDefault(); if (!e.repeat && (state === "menu" || state === "over")) start(); }
});
addEventListener("keyup", (e) => { if ((KL.includes(e.code) && keyDir < 0) || (KR.includes(e.code) && keyDir > 0)) { keyDir = 0; target = C.x + C.vx * 0.05; } });
addEventListener("blur", () => { keyDir = 0; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = "head everything · dodge the batteries";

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

/* ---------- play ---------- */
const pop = (x, y, s, c = OUT, big) => fx.push({ k: "pop", x, y, vx: 0, vy: -140, s, c, big, life: 0.8 });
const sparks = (x, y, n, cols, sp = 420) => { for (let i = 0; i < n; i++) fx.push({ k: "dot", x, y, vx: rand(-sp, sp), vy: rand(-sp * 1.4, sp * 0.3), r: rand(3, 8), c: cols[i % cols.length], life: rand(0.4, 0.8), g: 1 }); };
function hurt(x, y) {
  hearts--; hurtT = 0.6; shake = 0.4; burst(0.45, 0.4, 700); tone(180, 0.45, 0.1, "sawtooth", 60);
  if (hearts <= 0 && state === "play") { state = "dead"; endT = 0; }
}
function header(p, h, nx, ny) {
  const d = KIND[p.k], air = live();
  p.x = h.x + nx * (HR + p.r); p.y = h.y + ny * (HR + p.r); p.cd = 0.15;
  // where it hits his head decides where it goes
  const off = clamp(nx * 1.3, -0.95, 0.95); p.vy = -d.up * rand(0.94, 1.02); p.vx = off * 520 + C.vx * 0.25; p.va = off * 12 + rand(-2, 2);
  C.nod = 1; shake = Math.max(shake, 0.06);
  if (p.k === "gold") {
    p.n++; tone(1300 + p.n * 300, 0.12, 0.06, "sine", 2400); sparks(p.x, p.y, 6, ["#ffd23f", "#fff"], 220);
    if (p.n >= 3) { score += 25; pop(p.x, p.y - 70, "+25", "#e0a810", true); for (let i = 0; i < 5; i++) tone(1200 + i * 220, 0.15, 0.05, "triangle", null, i * 0.06); sparks(p.x, p.y, 22, ["#ffd23f", "#fff", "#ffb020"], 520); p.dead = 1; }
    return;
  }
  const pts = d.pts * air; score += pts; pop(p.x, p.y - 70, `+${pts}`, air >= 3 ? "#ff5a4e" : OUT, air >= 3);
  tone({ ram: 520, fan: 700, gpu: 330 }[p.k] * (1 + air * 0.06), 0.1, 0.07, "triangle", { ram: 900, fan: 1300, gpu: 520 }[p.k]); burst(0.12, 0.05, 1800, "highpass");
  for (let i = 0; i < 5; i++) fx.push({ k: "dot", x: h.x + nx * HR, y: h.y + ny * HR, vx: nx * rand(100, 300) + rand(-100, 100), vy: ny * rand(100, 300) - 60, r: rand(2, 5), c: "#fff", life: 0.3 });
}
function sim(dt) {
  T += dt; shake = Math.max(0, shake - dt); hurtT = Math.max(0, hurtT - dt); C.nod = Math.max(0, C.nod - dt * 4);
  if (state === "menu") { C.vx = Math.cos(T * 0.9) * 160; C.x = Math.sin(T * 0.9) * 180; return; }
  if (state === "over") return;
  if (state === "dead") { endT += dt; C.vx *= Math.exp(-dt * 8); if (endT > 1.1) over(); }
  if (state === "play") {
    time += dt;
    if (keyDir) target = C.x + keyDir * 260;
    target = clamp(target, -SIDE + 60, SIDE - 60);
    const wv = clamp((target - C.x) * 11, -RUN, RUN); C.vx = lerp(C.vx, wv, 1 - Math.exp(-dt * 18));
    // the stream grows: a new part every so often, batteries to dodge, a gold chip to cash in
    if (live() + pend.filter((q) => q.k !== "bomb" && q.k !== "gold").length < want() && time > nextSpawn) { pend.push({ k: pick(), x: rand(-SIDE + 90, SIDE - 90), t: time + 0.9 }); nextSpawn = time + 2.2; }
    if (time > nextBomb) { pend.push({ k: "bomb", x: clamp(C.x + rand(-140, 140), -SIDE + 70, SIDE - 70), t: time + 0.9 }); nextBomb = time + Math.max(3.5, rand(7, 10) - time * 0.03); }
    if (time > nextGold) { pend.push({ k: "gold", x: rand(-SIDE + 90, SIDE - 90), t: time + 0.9 }); nextGold = time + rand(22, 30); }
    pend = pend.filter((q) => { if (time >= q.t) { spawn(q.k, q.x); return false; } return true; });
  }
  C.x = clamp(C.x + C.vx * dt, -SIDE + 60, SIDE - 60);
  if (state === "play" || state === "menu") { if (C.vx > 60) carter.face = 1; else if (C.vx < -60) carter.face = -1; }
  const h = head();
  for (const p of parts) {
    const d = KIND[p.k]; p.life += dt; p.cd = Math.max(0, p.cd - dt);
    p.vy += d.g * dt; if (p.k === "fan") p.vx += Math.sin(p.life * 3) * 120 * dt; // fans flutter
    p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
    if (p.x < -SIDE + p.r) { p.x = -SIDE + p.r; p.vx = Math.abs(p.vx) * 0.8; } else if (p.x > SIDE - p.r) { p.x = SIDE - p.r; p.vx = -Math.abs(p.vx) * 0.8; }
    if (state === "play" && !p.cd) {
      const dx = p.x - h.x, dy = p.y - h.y, dist = Math.hypot(dx, dy) || 1, nx = dx / dist, ny = dy / dist;
      if (dist < HR + p.r) {
        if (p.k === "bomb") { p.dead = 1; shake = 0.6; burst(0.6, 0.6, 500); sparks(p.x, p.y, 30, ["#ff5a4e", "#ffd23f", OUT], 600); fx.push({ k: "ring", x: p.x, y: p.y, vx: 0, vy: 0, r: 170, life: 0.35 }); hurt(); continue; }
        if (ny < 0.35) header(p, h, nx, ny);
        else { p.x = h.x + nx * (HR + p.r); p.vx = nx * 420; p.cd = 0.1; } // a glancing knock off the side of his head
      }
    }
    if (p.y > FLOOR - p.r * 0.6) {
      p.dead = 1;
      if (p.k === "bomb") { burst(0.25, 0.25, 600); sparks(p.x, FLOOR - 10, 12, ["#ff5a4e", "#ffd23f"], 300); }
      else if (p.k === "gold") { tone(400, 0.2, 0.05, "triangle", 200); sparks(p.x, FLOOR - 10, 8, ["#ffd23f"], 250); }
      else if (state === "play") { sparks(p.x, FLOOR - 10, 24, ["#ff5a4e", "#9aa3b5", OUT, "#14b8a6"], 450); fx.push({ k: "x", x: p.x, y: FLOOR - 60, vx: 0, vy: -40, life: 0.9 }); nextSpawn = time + 1.6; hurt(); }
    }
  }
  // parts knock into each other
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = parts[i], b = parts[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r;
    if (d > 0 && d < m) { const nx = dx / d, ny = dy / d, push = (m - d) / 2; a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push; const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rel < 0) { a.vx += rel * nx * 0.9; a.vy += rel * ny * 0.9; b.vx -= rel * nx * 0.9; b.vy -= rel * ny * 0.9; tone(900, 0.04, 0.03, "square"); } }
  }
  parts = parts.filter((p) => !p.dead);
}
function over() {
  state = "over"; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-juggle-best", String(best)); } catch {} }
  $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const box = (x, y, w, h, r, c) => { rr(x - 4, y - 4, w + 8, h + 8, r + 3, OUT); rr(x, y, w, h, r, c); };
function drawRoom(top) {
  const L = -VW / 2, g = ctx.createLinearGradient(0, top, 0, FLOOR); g.addColorStop(0, "#ffdcc2"); g.addColorStop(1, "#fff0e3"); ctx.fillStyle = g; ctx.fillRect(L, top, VW, FLOOR - top);
  // Carter's studio: acoustic panels, a shelf of boxed parts and an RGB strip along the wall
  for (let i = -3; i <= 3; i++) { const x = i * 190 - 70; rr(x, 210, 140, 260, 16, "rgba(220,140,110,.22)"); for (let q = 0; q < 4; q++) rr(x + 14, 226 + q * 62, 112, 46, 10, "rgba(220,140,110,.18)"); }
  rr(L, 560, VW, 14, 0, "#e9b79a"); for (let i = -6; i <= 6; i++) { const x = i * 120 + 20, h = 40 + ((i * 37) % 3 + 3) % 3 * 18; rr(x, 560 - h, 80, h, 6, ["#f4c7ae", "#f0b99c", "#f7d3bf"][((i % 3) + 3) % 3]); }
  for (let x = Math.floor(L / 30) * 30; x < -L; x += 30) { ctx.fillStyle = `hsl(${(x * 0.6 + T * 80) % 360} 90% 66%)`; ctx.fillRect(x, 160, 31, 7); }
  rr(L, FLOOR, VW, 400, 0, OUT); rr(L, FLOOR + 6, VW, 400, 0, "#c98b62"); ctx.fillStyle = "rgba(0,0,0,.08)"; for (let x = Math.floor(L / 140) * 140; x < -L; x += 140) ctx.fillRect(x, FLOOR + 6, 4, 400);
  // shadows under falling parts, so you can see where they will land
  for (const p of parts) { const k = clamp(1 - (FLOOR - p.y) / 900, 0.15, 1); ctx.fillStyle = p.k === "bomb" ? `rgba(255,90,78,${0.45 * k})` : `rgba(0,0,0,${0.22 * k})`; ctx.beginPath(); ctx.ellipse(p.x, FLOOR + 3, p.r * (0.6 + k * 0.6), 8, 0, 0, TAU); ctx.fill(); }
  ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(C.x, FLOOR + 3, 70, 10, 0, 0, TAU); ctx.fill();
  // the studio walls the parts bounce off
  for (const sx of [-1, 1]) { const x0 = sx < 0 ? L - 10 : SIDE, w = -L - SIDE + 10; if (w <= 0) continue; rr(x0, top - 20, w, FLOOR - top + 420, 0, "#3a2f3a"); rr(sx < 0 ? -SIDE - 10 : SIDE, top - 20, 10, FLOOR - top + 420, 0, OUT); for (let y = Math.floor(top / 90) * 90; y < FLOOR; y += 90) rr(sx < 0 ? -SIDE - 50 : SIDE + 20, y + 20, 30, 50, 8, "#4a3d4a"); }
}
function drawPart(p) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
  if (p.k === "ram") {
    box(-48, -15, 96, 30, 4, "#1f9d55"); ctx.fillStyle = "#ffd23f"; for (let x = -42; x < 40; x += 9) ctx.fillRect(x, 6, 5, 9);
    for (let i = 0; i < 4; i++) rr(-40 + i * 21, -10, 16, 13, 2, "#1d1d1f"); ctx.fillStyle = `hsl(${(T * 150 + p.x) % 360} 90% 65%)`; ctx.fillRect(-46, -15, 92, 4);
  } else if (p.k === "fan") {
    box(-40, -40, 80, 80, 12, "#2f3a44"); dot(0, 0, 34, "#17323a"); ctx.save(); ctx.rotate(T * 16); ctx.fillStyle = "#4fd6c7"; for (let i = 0; i < 7; i++) { ctx.rotate(TAU / 7); ctx.beginPath(); ctx.ellipse(18, 0, 14, 6, 0.5, 0, TAU); ctx.fill(); } ctx.restore(); dot(0, 0, 9, "#10262c");
    for (const [x, y] of [[-30, -30], [30, -30], [-30, 30], [30, 30]]) dot(x, y, 4, "#8c94a0");
  } else if (p.k === "gpu") {
    box(-58, -24, 116, 48, 8, "#2b2d33"); for (const s of [-1, 1]) { dot(s * 28, 0, 20, "#17181c"); ctx.save(); ctx.translate(s * 28, 0); ctx.rotate(T * 14 * s); ctx.fillStyle = "#6b7280"; for (let i = 0; i < 6; i++) { ctx.rotate(TAU / 6); ctx.beginPath(); ctx.ellipse(10, 0, 8, 4, 0.5, 0, TAU); ctx.fill(); } ctx.restore(); dot(s * 28, 0, 5, "#4c6ef5"); }
    ctx.fillStyle = `hsl(${(T * 90) % 360} 85% 60%)`; ctx.fillRect(-54, -24, 108, 4); rr(-50, 24, 70, 8, 2, "#e0a810");
  } else if (p.k === "bomb") {
    // a swollen battery: puffed up, blinking, never touch it
    const s = 1 + Math.sin(T * 14) * 0.05; ctx.scale(s, s); box(-30, -38, 60, 76, 22, "#ff5a4e"); rr(-12, -46, 24, 10, 3, OUT); rr(-22, -28, 44, 22, 8, "rgba(255,255,255,.3)");
    ctx.fillStyle = Math.sin(T * 12) > 0 ? "#ffd23f" : "#fff"; ctx.beginPath(); ctx.moveTo(4, -22); ctx.lineTo(-12, 4); ctx.lineTo(0, 4); ctx.lineTo(-6, 26); ctx.lineTo(12, -4); ctx.lineTo(0, -4); ctx.closePath(); ctx.fill();
  } else {
    ctx.rotate(-p.a + Math.sin(T * 5) * 0.2); ctx.fillStyle = OUT; for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) { ctx.fillRect(i * 9 - 2, s * 30 - 3, 4, 6); ctx.fillRect(s * 30 - 3, i * 9 - 2, 6, 4); }
    box(-25, -25, 50, 50, 8, "#ffd23f"); rr(-15, -15, 30, 30, 5, "#fff0c2");
    ctx.fillStyle = "#b07a00"; ctx.font = "900 22px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(3 - p.n, 0, 1); ctx.textBaseline = "alphabetic";
  }
  ctx.restore();
}
function poseCarter(dt) {
  const c = carter, sp = Math.abs(C.vx); let t;
  if (state === "over" || state === "dead") t = { ...POSE.sad };
  else if (hurtT > 0) t = { ...POSE.panic, head: 0.2 };
  else {
    C.q += C.vx * dt * 0.013 * c.face; const w = walkPose(C.q, clamp(sp / 500, 0, 1));
    t = sp > 40 ? { ...w, lean: 0.12 } : { ...POSE.guard };
    // look up at the parts, and snap the head forward on a header
    t.head = -0.4 + C.nod * 0.55; t.lean = 0.06 + C.nod * 0.12; t.a0 = 0.9 + Math.sin(T * 3) * 0.08; t.e0 = 0.6; t.a1 = -0.7; t.e1 = 0.5;
  }
  const k = 1 - Math.exp(-dt * 16); for (const n of KEYS) c.rig[n] = lerp(c.rig[n], t[n] ?? 0, k);
  c.x = C.x; c.y = FLOOR - C.nod * 10;
}
function draw(dt) {
  const s = shake * 20, top = -OY;
  ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (W / 2 + rand(-s, s) * Z) * DPR, (OY * Z + rand(-s, s) * Z) * DPR);
  drawRoom(top);
  // drop warnings at the top of the screen
  for (const q of pend) { const k = 1 - (q.t - time) / 0.9, c = q.k === "bomb" ? "#ff5a4e" : q.k === "gold" ? "#e0a810" : OUT; ctx.globalAlpha = 0.4 + Math.abs(Math.sin(T * 12)) * 0.6; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(q.x - 20, top + 14); ctx.lineTo(q.x + 20, top + 14); ctx.lineTo(q.x, top + 14 + 24 * (0.5 + k * 0.5)); ctx.fill(); ctx.globalAlpha = 1; }
  poseCarter(dt); drawFighter(ctx, carter, T);
  for (const p of parts) { if (p.y < top - p.r) { ctx.fillStyle = p.k === "bomb" ? "#ff5a4e" : OUT; ctx.beginPath(); ctx.moveTo(p.x - 14, top + 30); ctx.lineTo(p.x + 14, top + 30); ctx.lineTo(p.x, top + 10); ctx.fill(); } else drawPart(p); }
  for (const p of fx) {
    ctx.globalAlpha = clamp(p.life * 3, 0, 1);
    if (p.k === "dot") dot(p.x, p.y, p.r, p.c);
    else if (p.k === "ring") { ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 18 * (p.life / 0.35); ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.1 - p.life / 0.35), 0, TAU); ctx.stroke(); }
    else if (p.k === "x") { ctx.strokeStyle = "#ff5a4e"; ctx.lineWidth = 14; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(p.x - 24, p.y - 24); ctx.lineTo(p.x + 24, p.y + 24); ctx.moveTo(p.x + 24, p.y - 24); ctx.lineTo(p.x - 24, p.y + 24); ctx.stroke(); }
    else if (p.k === "pop") { ctx.font = `900 ${p.big ? 56 : 40}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 11; ctx.strokeStyle = "#fff"; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.s, p.x, p.y); }
  }
  ctx.globalAlpha = 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (hurtT > 0) { ctx.fillStyle = `rgba(255,90,78,${hurtT * 0.35})`; ctx.fillRect(0, 0, W, H); }
  if (state !== "play" && state !== "dead") return;
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50);
  for (let i = 0; i < 3; i++) { const x = W - 26 - i * 30, y = 30, on = i < hearts; ctx.fillStyle = on ? "#ff5a4e" : "rgba(20,20,22,.2)"; ctx.beginPath(); ctx.moveTo(x, y + 9); ctx.bezierCurveTo(x - 16, y - 2, x - 8, y - 14, x, y - 5); ctx.bezierCurveTo(x + 8, y - 14, x + 16, y - 2, x, y + 9); ctx.fill(); }
}

let last = performance.now(), accT = 0;
function frame(t) {
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; accT += dt; while (accT >= STEP) { sim(STEP); accT -= STEP; }
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += 1300 * dt; } fx = fx.filter((p) => p.life > 0);
  draw(dt); requestAnimationFrame(frame);
}
resize(); requestAnimationFrame(frame);
