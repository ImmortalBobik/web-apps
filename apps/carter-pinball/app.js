import { POSE, KEYS as POSE_KEYS, drawFighter } from "./rig.js";

// Carter Pinball — a compact pinball table. Flippers, slingshots, three pop bumpers (Carter is
// the big one), drop targets and top rollover lanes. Hit Carter enough times for multiball.
// Carter is everywhere: the ball, every bumper, targets, lane lights, and two fans by the table.
const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a), lerp = (a, b, k) => a + (b - a) * k;
const TOUCH = matchMedia("(pointer: coarse)").matches;
const TW = 490, TH = 870, BR = 11, G = 1150, STEP = 1 / 960, MAXV = 2600, MANIA = 12;
let W = 0, H = 0, DPR = 1, Z = 1, OX = 0, OY = 0;
function resize() {
  const r = canvas.getBoundingClientRect();
  DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / (TW + 20), (H - 70) / (TH + 10)); OX = (W - TW * Z) / 2; OY = 62 + (H - 62 - TH * Z) / 2;
}
new ResizeObserver(resize).observe(canvas);
const face = new Image(); face.src = "carter.png";

/* ---------- table geometry (x right, y down) ---------- */
const segs = [];
const line = (pts, o = {}) => { for (let i = 0; i < pts.length - 1; i++) segs.push({ a: pts[i], b: pts[i + 1], e: 0.5, ...o }); };
const P = (x, y) => ({ x, y });
const arc = []; for (let i = 0; i <= 40; i++) { const t = Math.PI + (i / 40) * Math.PI; arc.push(P(245 + 225 * Math.cos(t), 240 + 225 * Math.sin(t))); }
line([P(20, 620), P(20, 240)]); line(arc); line([P(470, 240), P(470, 850)]);       // outer wall + plunger lane
line([P(440, 300), P(440, 836)]); line([P(440, 836), P(470, 836)], { e: 0.1 });     // plunger lane inner wall + plunger
line([P(440, 300), P(440, 620), P(352, 740)]); line([P(20, 620), P(128, 740)]);    // lower guides
const slings = [[P(72, 578), P(72, 626), P(118, 658)], [P(398, 578), P(398, 620), P(358, 650)]]; // leave an inlane under each
for (const [a, b, c] of slings) {
  // the kicking face points toward the middle of the table; only that side kicks
  const dx = c.x - a.x, dy = c.y - a.y, l = Math.hypot(dx, dy); let out = { x: -dy / l, y: dx / l }; if (out.x * (245 - a.x) < 0) out = { x: -out.x, y: -out.y };
  line([a, b, c]); segs.push({ a, b: c, e: 0.5, kick: 520, sling: true, out });
}
for (const x of [175, 225, 275, 325]) line([P(x, 92), P(x, 132)]);                // rollover lane posts
const lanes = [200, 250, 300].map((x) => ({ x, lit: false, flash: 0 }));
const targets = [400, 440, 480].map((y) => ({ seg: { a: P(36, y), b: P(36, y + 28), e: 0.3, target: true }, down: false, flash: 0 }));
const bumpers = [
  { x: 245, y: 330, r: 44, kick: 640, carter: true, pts: 250 },
  { x: 160, y: 232, r: 30, kick: 560, color: "#14b8a6", pts: 100, mini: true },
  { x: 330, y: 232, r: 30, kick: 560, color: "#ffb020", pts: 100, mini: true },
];
const flippers = [
  { px: 140, py: 752, len: 82, rest: 0.52, up: -0.46, a: 0.52, w: 0, key: "left" },
  { px: 340, py: 752, len: 82, rest: Math.PI - 0.52, up: Math.PI + 0.46, a: Math.PI - 0.52, w: 0, key: "right" },
];

/* ---------- state ---------- */
let mood = { kind: "idle", t: 0 }, saveUsed = false, state = "menu", balls = [], score = 0, left = 3, mult = 1, carterHits = 0, save = 0, charge = 0, best = 0, T = 0, fx = [], texts = [], shake = 0, tilt = 0;
const held = { left: false, right: false, launch: false };
try { best = +localStorage.getItem("carter-pinball-best") || 0; } catch {}
const newBall = () => ({ x: 455, y: 824, vx: 0, vy: 0, inLane: true });
function start() {
  audio(); score = 0; left = 3; mult = 1; carterHits = 0; balls = [newBall()]; save = 0; saveUsed = false; fx = []; texts = [];
  for (const t of targets) t.down = false; for (const l of lanes) l.lit = false;
  state = "play"; $("#ui").classList.add("hide");
}
function add(pts, x, y) { const p = pts * mult; score += p; if (x !== undefined) texts.push({ s: `+${p}`, x, y, life: 0.7 }); }

/* ---------- sound ---------- */
let ac;
function audio() { try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {} }
function beep(f, len = 0.08, vol = 0.12, type = "square", f2) {
  if (!ac || ac.state !== "running") return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}

/* ---------- physics ---------- */
function closest(p, a, b) { const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1); return { x: a.x + dx * t, y: a.y + dy * t }; }
function bounce(ball, q, rad, e, vx = 0, vy = 0) {
  const dx = ball.x - q.x, dy = ball.y - q.y, d = Math.hypot(dx, dy);
  if (d >= rad || d === 0) return null;
  const nx = dx / d, ny = dy / d; ball.x = q.x + nx * rad; ball.y = q.y + ny * rad;
  const rv = (ball.vx - vx) * nx + (ball.vy - vy) * ny;
  if (rv < 0) { ball.vx -= (1 + e) * rv * nx; ball.vy -= (1 + e) * rv * ny; }
  return { nx, ny, rv };
}
function tipOf(f) { return { x: f.px + Math.cos(f.a) * f.len, y: f.py + Math.sin(f.a) * f.len }; }
function stepFlippers(dt) {
  for (const f of flippers) {
    const target = held[f.key] && state === "play" ? f.up : f.rest, old = f.a, dir = Math.sign(target - f.a), sp = 30;
    f.a = Math.abs(target - f.a) < sp * dt ? target : f.a + dir * sp * dt; f.w = (f.a - old) / dt;
  }
}
function stepBall(b, dt) {
  if (b.inLane && b.vy >= 0 && b.y >= 815 && b.x > 440) { b.vx = 0; b.vy = 0; b.x = 455; b.y = 824; if (held.launch) charge = Math.min(1, charge + dt / 0.9); return; }
  b.vy += G * dt; const sp = Math.hypot(b.vx, b.vy); if (sp > MAXV) { b.vx *= MAXV / sp; b.vy *= MAXV / sp; }
  b.x += b.vx * dt; b.y += b.vy * dt; b.rot = (b.rot || 0) + (b.vx * dt) / BR;
  if (b.x < 440) b.inLane = false; else if (b.y > 780) b.inLane = true; // rolled back down the launch lane
  for (const s of segs) {
    const h = bounce(b, closest(b, s.a, s.b), BR + 2, s.e);
    if (h && s.kick && h.rv < -60 && h.nx * s.out.x + h.ny * s.out.y > 0.6) { b.vx += h.nx * s.kick; b.vy += h.ny * s.kick; add(10, b.x, b.y); hit(b.x, b.y, "#ff5a4e"); beep(300, 0.06, 0.15, "square", 120); s.flash = 1; }
  }
  for (const t of targets) if (!t.down) {
    const h = bounce(b, closest(b, t.seg.a, t.seg.b), BR + 4, 0.3);
    if (h && h.rv < -80) { t.down = true; t.flash = 1; add(500, 60, t.seg.a.y + 14); beep(520, 0.1, 0.12, "triangle"); hit(36, t.seg.a.y + 14, "#4c6ef5");
      if (targets.every((q) => q.down)) { mult = Math.min(5, mult + 1); cheer(1.2); add(5000); banner(`×${mult}`); setTimeout(() => { for (const q of targets) q.down = false; }, 900); } }
  }
  for (const u of bumpers) {
    const h = bounce(b, u, u.r + BR, 0.3);
    if (h) {
      const k = u.kick; b.vx += h.nx * k * 0.5; b.vy += h.ny * k * 0.5; const s = Math.hypot(b.vx, b.vy); if (s < k) { b.vx = (b.vx / s) * k; b.vy = (b.vy / s) * k; }
      u.flash = 1; cheer(u.carter ? 0.7 : 0.4); add(u.pts * (u.carter && balls.length > 1 ? 4 : 1), u.x, u.y - u.r - 10); hit(b.x, b.y, u.carter ? "#ff5a4e" : u.color); beep(u.carter ? 180 : 420, 0.09, 0.16, "square", u.carter ? 90 : 220);
      if (u.carter && balls.length === 1 && ++carterHits >= MANIA) { carterHits = 0; multiball(); }
    }
  }
  for (const f of flippers) {
    const t = tipOf(f), q = closest(b, { x: f.px, y: f.py }, t), r = Math.hypot(q.x - f.px, q.y - f.py) / f.len;
    const vx = -f.w * (q.y - f.py), vy = f.w * (q.x - f.px), h = bounce(b, q, BR + lerp(10, 6, r), 0.25, vx, vy);
    if (h && Math.abs(f.w) > 5 && h.rv < -200) beep(160, 0.05, 0.08, "triangle");
  }
  for (const l of lanes) if (b.vy < 0 && b.y < 112 && b.y > 100 && Math.abs(b.x - l.x) < 18 && !l.lit) {
    l.lit = true; l.flash = 1; add(200, l.x, 80); beep(880, 0.08, 0.1, "sine");
    if (lanes.every((q) => q.lit)) { mult = Math.min(5, mult + 1); add(2000); banner(`×${mult}`); setTimeout(() => lanes.forEach((q) => (q.lit = false)), 700); }
  }
  if (b.y > TH + 30) b.gone = true;
}
function cheer(t, kind = "win") { if (mood.kind !== "sad" || kind === "sad" || mood.t <= 0) mood = { kind, t: Math.max(mood.kind === kind ? mood.t : 0, t) }; }
function multiball() {
  cheer(2.5);
  banner("MULTIBALL"); beep(523, 0.15, 0.12); setTimeout(() => beep(784, 0.25, 0.12), 150);
  for (let i = 0; i < 2; i++) balls.push({ x: 245 + (i ? 60 : -60), y: 150, vx: (i ? 1 : -1) * 200, vy: 100 });
  save = 6;
}
function launch() {
  for (const b of balls) if (b.inLane && b.y >= 815 && b.x > 440) { b.vy = -(1750 + 950 * charge); b.y -= 2; if (!saveUsed) save = Math.max(save, 7); /* one ball save per ball */ beep(200, 0.25, 0.12, "sawtooth", 600); }
  charge = 0;
}
function sim(dt) {
  T += dt; if (state !== "play") return;
  save = Math.max(0, save - dt);
  stepFlippers(dt);
  for (const b of balls) stepBall(b, dt);
  // balls bounce off each other in multiball
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
    const a = balls[i], c = balls[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
    if (d < BR * 2 && d > 0) { const nx = dx / d, ny = dy / d, o = (BR * 2 - d) / 2; a.x -= nx * o; a.y -= ny * o; c.x += nx * o; c.y += ny * o; const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny; if (rv < 0) { a.vx += rv * nx; a.vy += rv * ny; c.vx -= rv * nx; c.vy -= rv * ny; } }
  }
  if (balls.some((b) => b.gone)) {
    const lost = balls.filter((b) => b.gone).length; balls = balls.filter((b) => !b.gone);
    if (!balls.length) {
      if (save > 0) { saveUsed = true; save = 0; balls = [newBall()]; banner("SAVED"); beep(660, 0.2, 0.1, "sine"); }
      else { left--; shake = 0.4; cheer(1.6, "sad"); beep(200, 0.5, 0.15, "sawtooth", 60); if (left <= 0) return over(); saveUsed = false; balls = [newBall()]; mult = 1; banner(`${left}`); }
    } else if (lost) beep(300, 0.2, 0.08, "sawtooth", 120);
  }
}
function over() {
  state = "over"; const isBest = score > best;
  if (isBest) { best = score; try { localStorage.setItem("carter-pinball-best", String(best)); } catch {} }
  $("#big").textContent = score.toLocaleString(); $("#sub").textContent = isBest ? "new best" : `best ${best.toLocaleString()}`; $("#go").textContent = "↻";
  $("#ui").classList.remove("hide");
}

/* ---------- input ---------- */
const KEYS = { ArrowLeft: "left", KeyZ: "left", KeyA: "left", ShiftLeft: "left", ArrowRight: "right", Slash: "right", KeyM: "right", KeyL: "right", ShiftRight: "right", Space: "launch", ArrowDown: "launch", Enter: "launch" };
addEventListener("keydown", (e) => {
  const k = KEYS[e.code]; if (!k) return; e.preventDefault(); if (e.repeat) return;
  if (state !== "play") { if (k === "launch") start(); return; }
  if (k === "launch") held.launch = true; else { held[k] = true; beep(120, 0.04, 0.05, "triangle"); }
});
addEventListener("keyup", (e) => { const k = KEYS[e.code]; if (!k) return; held[k] = false; if (k === "launch") launch(); });
addEventListener("blur", () => { held.left = held.right = held.launch = false; });
const touchSide = new Map(), wrap = $("#wrap");
wrap.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,a") || state !== "play" || e.pointerType === "mouse" && e.button !== 0) return;
  const side = e.clientX < W / 2 ? "left" : "right"; touchSide.set(e.pointerId, side); held[side] = true;
  if (side === "right" && balls.some((b) => b.inLane && b.y > 800)) held.launch = true;
  try { wrap.setPointerCapture(e.pointerId); } catch {}
});
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => {
  const side = touchSide.get(e.pointerId); if (!side) return; touchSide.delete(e.pointerId);
  if (![...touchSide.values()].includes(side)) held[side] = false;
  if (side === "right" && held.launch) { held.launch = false; launch(); }
});
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = TOUCH ? "tap left / right to flip · hold right to launch" : "← → flippers · hold space to launch";

/* ---------- drawing ---------- */
const OUT = "#0e0f14";
function hit(x, y, c) { for (let i = 0; i < 8; i++) { const a = rand(0, 6.28), v = rand(80, 300); fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, life: 0.35 }); } shake = Math.max(shake, 0.06); }
function banner(s) { texts.push({ s, x: TW / 2, y: TH * 0.5, life: 1.4, big: true }); }
// Carter's face in a circle, optionally ringed and spun
function carter(x, y, r, { ring = null, alpha = 1, rot = 0, ringW = 3 } = {}) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(rot);
  if (ring) { ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, 0, r + ringW + 2, 0, 7); ctx.fill(); ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(0, 0, r + ringW, 0, 7); ctx.fill(); }
  ctx.fillStyle = "#8a5a40"; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  if (face.complete && face.naturalWidth) { ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.clip(); ctx.drawImage(face, 14, 44, 180, 180, -r, -r, r * 2, r * 2); }
  ctx.restore();
}
// two Carters cheering (or sulking) beside the table when the screen is wide enough
const fans = [0, 1].map((i) => ({ kind: "carter", size: 1, x: 0, y: 0, face: i ? -1 : 1, rig: { ...POSE.guard }, sad: false }));
function drawFans(dt) {
  const room = OX; if (room < 150) return;
  const sc = Math.min(room / 190, (H * 0.5) / 240, 1.6), k = 1 - Math.exp(-dt * 10);
  fans.forEach((f, i) => {
    const target = mood.t > 0 ? POSE[mood.kind] : POSE.guard; for (const n of POSE_KEYS) f.rig[n] = lerp(f.rig[n], target[n], k);
    f.sad = mood.t > 0 && mood.kind === "sad";
    const hop = mood.t > 0 && mood.kind === "win" ? Math.abs(Math.sin(T * 10 + i)) * 26 : Math.sin(T * 2.4 + i) * 2;
    ctx.save(); ctx.setTransform(DPR * sc, 0, 0, DPR * sc, (i ? W - room / 2 : room / 2) * DPR, (H - 24) * DPR);
    ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(0, 4, 50, 8, 0, 0, 7); ctx.fill();
    drawFighter(ctx, { ...f, y: -Math.max(0, hop) }, T); ctx.restore();
  });
}
function draw(dt) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = "#1f2230"; ctx.fillRect(0, 0, W, H);
  // HUD
  ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.font = "800 30px system-ui"; ctx.fillText(score.toLocaleString(), W / 2, 40);
  ctx.font = "700 12px system-ui"; ctx.fillStyle = "#b9c0d0"; ctx.fillText(mult > 1 ? `×${mult}` : best ? `best ${best.toLocaleString()}` : "", W / 2, 56);
  for (let i = 0; i < 3; i++) carter(W - 24 - i * 26, 30, 10, { ring: "#fff", ringW: 1.5, alpha: i < left && state !== "menu" ? 1 : 0.2 });
  drawFans(dt);
  const s = shake * 10; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (OX + rand(-s, s) * Z) * DPR, (OY + rand(-s, s) * Z) * DPR);
  // cabinet and playfield
  ctx.fillStyle = "#11131b"; ctx.beginPath(); ctx.moveTo(4, 870); ctx.lineTo(4, 240); ctx.arc(245, 240, 241, Math.PI, 0); ctx.lineTo(486, 870); ctx.fill();
  const g = ctx.createLinearGradient(0, 0, 0, TH); g.addColorStop(0, "#fff7ea"); g.addColorStop(1, "#f2e7f7");
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(20, 870); ctx.lineTo(20, 240); ctx.arc(245, 240, 225, Math.PI, 0); ctx.lineTo(470, 870); ctx.fill();
  // inserts and art
  ctx.fillStyle = "rgba(255,90,78,.07)"; ctx.beginPath(); ctx.arc(245, 330, 120, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(76,110,245,.07)"; ctx.beginPath(); ctx.moveTo(150, 560); ctx.lineTo(330, 560); ctx.lineTo(240, 700); ctx.fill();
  carter(240, 606, 44, { alpha: 0.3 });
  for (let i = 0; i < 5; i++) { const on = i < Math.min(carterHits, MANIA) / (MANIA / 5); ctx.fillStyle = on ? "#ff5a4e" : "rgba(255,90,78,.18)"; ctx.beginPath(); ctx.moveTo(245 - 16, 460 + i * 22); ctx.lineTo(245 + 16, 460 + i * 22); ctx.lineTo(245, 474 + i * 22); ctx.fill(); }
  for (let i = 0; i < 5; i++) { ctx.fillStyle = i < mult ? "#ffb020" : "rgba(255,176,32,.2)"; ctx.beginPath(); ctx.arc(205 + i * 20, 600, 6, 0, 7); ctx.fill(); }
  // plunger lane and spring
  ctx.fillStyle = "#e8dccd"; ctx.fillRect(441, 300, 28, 536);
  const pull = charge * 26; ctx.fillStyle = "#9aa0aa"; for (let i = 0; i < 6; i++) ctx.fillRect(446, 838 + pull * 0.2 + i * (4 + pull / 8), 18, 2);
  ctx.fillStyle = "#ff5a4e"; ctx.fillRect(443, 836 + pull, 24, 8);
  if (charge > 0) { ctx.fillStyle = "#ff5a4e"; ctx.fillRect(476, 836 - charge * 120, 6, charge * 120); }
  // walls
  ctx.lineCap = ctx.lineJoin = "round";
  for (const sg of segs) { if (sg.sling) continue; ctx.strokeStyle = OUT; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(sg.a.x, sg.a.y); ctx.lineTo(sg.b.x, sg.b.y); ctx.stroke(); }
  for (const [a, b, c] of slings) {
    ctx.fillStyle = "#fff"; ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.closePath(); ctx.fill(); ctx.stroke();
    const sg = segs.find((q) => q.sling && q.a === a), f = sg.flash || 0; sg.flash = Math.max(0, f - dt * 5);
    carter((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3 + 2, 9, { ring: "#fff", ringW: 1.5 });
    ctx.strokeStyle = f > 0 ? "#ffb020" : "#ff5a4e"; ctx.lineWidth = 6 + f * 4; ctx.beginPath(); ctx.moveTo(a.x + (c.x - a.x) * 0.1, a.y + (c.y - a.y) * 0.1); ctx.lineTo(a.x + (c.x - a.x) * 0.9, a.y + (c.y - a.y) * 0.9); ctx.stroke();
  }
  // rollover lights
  for (const l of lanes) { l.flash = Math.max(0, l.flash - dt * 3); carter(l.x, 145, 9 + l.flash * 4, { ring: l.lit ? "#14b8a6" : "#d8d2c8", ringW: 2.5, alpha: l.lit ? 1 : 0.45 }); }
  // drop targets
  for (const t of targets) { t.flash = Math.max(0, t.flash - dt * 3); const { a } = t.seg; ctx.fillStyle = t.down ? "rgba(76,110,245,.2)" : "#4c6ef5"; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(a.x - 5, a.y, t.down ? 4 : 12, 28, 3); ctx.fill(); if (!t.down) { ctx.stroke(); carter(a.x + 13, a.y + 14, 8, { ring: "#4c6ef5", ringW: 2 }); } }
  // bumpers
  for (const u of bumpers) {
    u.flash = Math.max(0, (u.flash || 0) - dt * 5); const k = 1 + u.flash * 0.12;
    ctx.save(); ctx.translate(u.x, u.y); ctx.scale(k, k);
    ctx.rotate(Math.sin(T * 40) * 0.12 * u.flash);
    const ring = u.flash > 0 ? "#fff6d6" : u.carter ? "#ff5a4e" : u.color;
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, 0, u.r + 7, 0, 7); ctx.fill(); ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(0, 0, u.r + 4, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, u.r - 1, 0, 7); ctx.fill();
    carter(0, 0, u.r - 4);
    ctx.restore();
  }
  // flippers
  for (const f of flippers) {
    const t = tipOf(f), nx = -(t.y - f.py) / f.len, ny = (t.x - f.px) / f.len;
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(f.px, f.py, 13, 0, 7); ctx.arc(t.x, t.y, 9, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(f.px + nx * 13, f.py + ny * 13); ctx.lineTo(t.x + nx * 9, t.y + ny * 9); ctx.lineTo(t.x - nx * 9, t.y - ny * 9); ctx.lineTo(f.px - nx * 13, f.py - ny * 13); ctx.fill();
    ctx.fillStyle = "#ff5a4e"; ctx.beginPath(); ctx.moveTo(f.px + nx * 9, f.py + ny * 9); ctx.lineTo(t.x + nx * 5, t.y + ny * 5); ctx.lineTo(t.x - nx * 5, t.y - ny * 5); ctx.lineTo(f.px - nx * 9, f.py - ny * 9); ctx.fill();
    carter(f.px, f.py, 9, { ring: "#fff", ringW: 1.5 });
  }
  if (save > 0 && state === "play") { ctx.fillStyle = `rgba(20,184,166,${0.4 + 0.4 * Math.sin(T * 10)})`; ctx.beginPath(); ctx.arc(240, 815, 8, 0, 7); ctx.fill(); }
  // balls
  for (const b of balls) {
    ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.arc(b.x + 3, b.y + 4, BR, 0, 7); ctx.fill();
    carter(b.x, b.y, BR - 1.5, { ring: "#c9ced6", ringW: 1.5, rot: b.rot || 0 });
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.arc(b.x - 3.5, b.y - 4, 2.6, 0, 7); ctx.fill();
  }
  for (const p of fx) { ctx.globalAlpha = clamp(p.life / 0.35, 0, 1); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const t of texts) { ctx.globalAlpha = clamp(t.life * 2, 0, 1); ctx.textAlign = "center"; ctx.fillStyle = t.big ? "#1d1d1f" : "#ff5a4e"; ctx.font = `800 ${t.big ? 54 : 16}px system-ui`; ctx.fillText(t.s, t.x, t.y - (t.big ? 0 : (0.7 - t.life) * 40)); }
  ctx.globalAlpha = 1;
}

let last = performance.now(), acc = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; acc += dt;
  while (acc >= STEP) { sim(STEP); acc -= STEP; }
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; } fx = fx.filter((p) => p.life > 0);
  mood.t -= dt; for (const q of texts) q.life -= dt; texts = texts.filter((q) => q.life > 0);
  shake = Math.max(0, shake - dt);
  draw(dt); requestAnimationFrame(frame);
}
resize(); balls = [newBall()];
requestAnimationFrame(frame);
