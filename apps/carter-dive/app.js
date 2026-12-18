// Carter Dive — Carter free-falls down an endless PC case. Steer him through the gaps in the
// heatsinks, around the spinning fans and sliding RAM, and thread the gold rings to build a combo.
import { POSE, KEYS, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416", HW = 300; // the shaft runs from x=-300 to x=300
let W = 0, H = 0, DPR = 1, Z = 1, VW = 1000, VH = 880;
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / 630, H / 880) || 1; VW = W / Z; VH = H / Z;
}
new ResizeObserver(resize).observe(canvas);

/* ---------- tuning ---------- */
const STEP = 1 / 240, SIDE = 1150, RING = 58, SEEN = 0.3; // Carter sits 30% down the screen
const fallAt = (y) => 520 + Math.min(460, Math.max(0, y) * 0.009);

/* ---------- state ---------- */
let state = "menu", T = 0, time = 0, score = 0, bonus = 0, best = 0, combo = 0, camY = 0, genY = 0, gapC = 0, obs = [], fx = [], shake = 0, endT = 0, target = 0, keyDir = 0;
try { best = +localStorage.getItem("carter-dive-best") || 0; } catch {}
const P = { x: 0, y: 0, vx: 0, vy: 0, rot: 0 };
const carter = { kind: "carter", size: 1.05, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, rot: 0 };

/* ---------- the shaft ---------- */
function grow() {
  // the next row of hardware; closer together, narrower and faster the deeper he goes
  const d = clamp(genY / 45000, 0, 1), sp = rand(470, 580) - d * 90, y = genY + sp, reach = Math.min(420, (sp / fallAt(y)) * SIDE * 0.55);
  let extra = 0; const before = gapC, roll = Math.random(), dir = () => (Math.random() < 0.5 ? -1 : 1);
  if (genY < 2400 || roll < 0.45) { const g = lerp(300, 180, d) + rand(-15, 15); gapC = clamp(gapC + rand(-1, 1) * reach, -HW + g / 2 + 10, HW - g / 2 - 10); obs.push({ k: "fin", y, gl: gapC - g / 2, gr: gapC + g / 2 }); }
  else if (roll < 0.7) obs.push({ k: "ram", y, hl: rand(80, 115), w: rand(0.9, 1.5) * (1 + d * 0.4) * dir(), ph: rand(0, TAU) });
  else if (roll < 0.88) obs.push({ k: "rot", y, x: rand(-60, 60), L: 150, w: rand(1.4, 2.2) * (1 + d * 0.35) * dir(), a: rand(0, TAU) });
  else { const ph = rand(0, TAU), w = rand(0.8, 1.2) * dir(); obs.push({ k: "ram", y, hl: 95, w, ph }, { k: "ram", y: y + 200, hl: 95, w, ph: ph + 1.2 }); extra = 200; }
  // a ring on the way there, on the line from the last gap to the next one
  if (Math.random() < 0.8) obs.push({ k: "ring", y: y - sp * 0.5, x: clamp((before + gapC) / 2 + rand(-70, 70), -HW + 70, HW - 70) });
  genY = y + extra;
}
function tidy() { while (genY < P.y + VH * 1.3) grow(); obs = obs.filter((o) => o.y > camY - 400); }
function start() {
  audio(); state = "play"; score = bonus = combo = 0; time = 0; endT = 0; obs = []; fx = []; P.y = 0; camY = -VH * SEEN; genY = 500; gapC = 0; target = P.x = 0; P.vx = 0; keyDir = 0; tidy(); $("#ui").classList.add("hide");
}

/* ---------- input: steer ---------- */
const wrap = $("#wrap"); let tp = null, tx0 = 0, tt0 = 0;
const toWorld = (cx) => (cx - canvas.getBoundingClientRect().left - W / 2) / Z;
wrap.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,a") || state !== "play") return;
  if (e.pointerType === "mouse") { target = toWorld(e.clientX); return; }
  // touch steers by dragging anywhere, so the finger never covers Carter
  tp = e.pointerId; tx0 = e.clientX; tt0 = P.x; try { wrap.setPointerCapture(tp); } catch {}
});
wrap.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { target = toWorld(e.clientX); keyDir = 0; } else if (e.pointerId === tp) target = tt0 + ((e.clientX - tx0) / Z) * 1.4; });
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => { if (e.pointerId === tp) tp = null; });
wrap.addEventListener("contextmenu", (e) => e.preventDefault());
const KL = ["ArrowLeft", "KeyA"], KR = ["ArrowRight", "KeyD"];
addEventListener("keydown", (e) => {
  if (KL.includes(e.code)) { keyDir = -1; e.preventDefault(); } else if (KR.includes(e.code)) { keyDir = 1; e.preventDefault(); }
  else if (["Space", "Enter"].includes(e.code)) { e.preventDefault(); if (!e.repeat && (state === "menu" || state === "over")) start(); }
});
addEventListener("keyup", (e) => { if ((KL.includes(e.code) && keyDir < 0) || (KR.includes(e.code) && keyDir > 0)) { keyDir = 0; target = P.x + P.vx * 0.06; } });
addEventListener("blur", () => { keyDir = 0; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = "steer · thread the rings";

/* ---------- sound ---------- */
let ac, noise, wind;
function audio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; n.loop = true; f.type = "bandpass"; f.frequency.value = 500; g.gain.value = 0; n.connect(f).connect(g).connect(ac.destination); n.start(); wind = { f, g };
    }
    ac.resume();
  } catch {}
}
function tone(f, len, vol = 0.08, type = "square", f2, wait = 0) { if (!ac || ac.state !== "running") return; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t, rand(0, 0.3)); n.stop(t + len); }

/* ---------- hits ---------- */
const ramX = (o) => Math.sin(time * o.w + o.ph) * (HW - o.hl);
const rotA = (o) => o.a + time * o.w;
function hitRect(c, x0, y0, x1, y1) { const nx = clamp(c.x, x0, x1), ny = clamp(c.y, y0, y1); return (c.x - nx) ** 2 + (c.y - ny) ** 2 < c.r * c.r; }
function hitSeg(c, ax, ay, bx, by, w) { const dx = bx - ax, dy = by - ay, q = clamp(((c.x - ax) * dx + (c.y - ay) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(c.x - ax - dx * q, c.y - ay - dy * q) < c.r + w; }
function body() {
  // head, chest and feet, a little smaller than they look
  const s = Math.sin(P.rot), c = Math.cos(P.rot);
  return [{ x: P.x + s * 80, y: P.y - c * 80, r: 31 }, { x: P.x + s * 36, y: P.y - c * 36, r: 26 }, { x: P.x - s * 40, y: P.y + 44, r: 16 }];
}
function hits(o, c) {
  if (o.k === "fin") return hitRect(c, -HW - 60, o.y - 22, o.gl, o.y + 22) || hitRect(c, o.gr, o.y - 22, HW + 60, o.y + 22);
  if (o.k === "ram") { const x = ramX(o); return hitSeg(c, x - o.hl, o.y, x + o.hl, o.y, 11); }
  if (o.k === "rot") { const a = rotA(o), dx = Math.cos(a) * o.L, dy = Math.sin(a) * o.L; return hitSeg(c, o.x - dx, o.y - dy, o.x + dx, o.y + dy, 15); }
  return false;
}

/* ---------- the fall ---------- */
const pop = (x, y, s, big) => fx.push({ k: "pop", x, y, vx: 0, vy: P.vy * 0.75, s, big, life: 0.7 });
function die(o) {
  if (state !== "play") return; state = "dead"; endT = 0; shake = 0.5; combo = 0; burst(0.5, 0.35, 1600); burst(0.4, 0.5, 400); tone(520, 0.6, 0.12, "sawtooth", 50);
  for (let i = 0; i < 30; i++) fx.push({ k: "dot", x: P.x, y: P.y - 40, vx: rand(-520, 520), vy: rand(-620, 300), r: rand(3, 8), c: i % 2 ? "#ffd23f" : "#7fe3ff", life: rand(0.4, 0.8), g: 1 });
  P.vy = -560; P.vx = rand(-1, 1) * 260 + (o && o.k === "fin" ? (P.x < (o.gl + o.gr) / 2 ? 140 : -140) : 0);
}
function sim(dt) {
  T += dt; shake = Math.max(0, shake - dt);
  if (state === "menu") { P.y += 170 * dt; P.vx = Math.cos(T * 1.1) * 130; P.x = Math.sin(T * 1.1) * 120; P.rot = clamp(P.vx / SIDE, -1, 1) * 0.35; camY = P.y - VH * SEEN; return; }
  if (state === "over") return;
  if (state === "dead") { endT += dt; P.vy += 1700 * dt; P.x += P.vx * dt; P.y += P.vy * dt; camY = lerp(camY, P.y - VH * 0.22, 1 - Math.exp(-dt * 9)); if (endT > 1.2) over(); return; }
  time += dt;
  if (keyDir) target = P.x + keyDir * 280;
  target = clamp(target, -HW + 40, HW - 40);
  const want = clamp((target - P.x) * 11, -SIDE, SIDE); P.vx = lerp(P.vx, want, 1 - Math.exp(-dt * 16));
  P.x = clamp(P.x + P.vx * dt, -HW + 36, HW - 36); P.rot = clamp(P.vx / SIDE, -1, 1) * 0.35;
  const y0 = P.y; P.vy = fallAt(P.y); P.y += P.vy * dt; camY = P.y - VH * SEEN;
  // rings: thread them in a row for a growing combo
  for (const o of obs) if (o.k === "ring" && !o.done && y0 < o.y && P.y >= o.y) {
    o.done = 1;
    if (Math.abs(P.x - o.x) < RING) { o.got = 1; o.gt = 0; combo++; const pts = 5 * Math.min(combo, 10); bonus += pts; pop(o.x, o.y - 150, `+${pts}`, combo >= 3); tone(560 * Math.pow(1.09, Math.min(combo, 12)), 0.14, 0.07, "triangle", 1200 + combo * 70); tone(1400 + combo * 60, 0.09, 0.03, "sine", null, 0.05); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; fx.push({ k: "dot", x: o.x + Math.cos(a) * 60, y: o.y + Math.sin(a) * 20, vx: Math.cos(a) * 260, vy: Math.sin(a) * 90 + P.vy * 0.6, r: rand(3, 6), c: "#ffd23f", life: 0.4 }); } }
    else { if (combo >= 2) tone(300, 0.14, 0.05, "triangle", 180); combo = 0; }
  }
  const b = body();
  for (const o of obs) { if (Math.abs(o.y - P.y) > 240) continue; for (const c of b) if (hits(o, c)) { die(o); return; } }
  if (Math.random() < dt * (16 + P.vy * 0.03)) fx.push({ k: "line", x: rand(-HW + 10, HW - 10), y: P.y + rand(80, VH * 0.7), vx: 0, vy: 0, len: rand(50, 130), life: 0.5 });
  score = Math.max(score, Math.floor(P.y / 50) + bonus); tidy();
}
function over() {
  state = "over"; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-dive-best", String(best)); } catch {} }
  $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const rnd = (n) => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };
function drawShaft(top, bot) {
  const g = ctx.createLinearGradient(0, top, 0, bot); g.addColorStop(0, "#f3efff"); g.addColorStop(1, "#ddd3ff"); ctx.fillStyle = g; ctx.fillRect(-HW, top, HW * 2, bot - top);
  // motherboard traces sliding past slower than the hardware, for depth
  const k = 0.45, th = 300, off = camY * (1 - k), i0 = Math.floor((top - off) / th) - 1;
  ctx.lineCap = ctx.lineJoin = "round";
  for (let i = i0; i * th + off < bot + th; i++) {
    const y = i * th + off;
    for (let q = 0; q < 4; q++) {
      const x = -HW + 40 + rnd(i * 7 + q) * (HW * 2 - 80), y1 = y + rnd(i * 3 + q * 5) * th, s = rnd(i + q * 11) > 0.5 ? 1 : -1, l = 50 + rnd(i * 5 + q) * 90;
      ctx.strokeStyle = "rgba(124,92,230,.16)"; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y1 + l); ctx.lineTo(x + s * 50, y1 + l + 50); ctx.lineTo(x + s * 50, y1 + l + 140); ctx.stroke();
      dot(x, y1, 10, "rgba(124,92,230,.16)"); dot(x + s * 50, y1 + l + 140, 10, "rgba(124,92,230,.16)");
      if (rnd(i * 13 + q + Math.floor(T * 2 + rnd(i + q) * 5)) > 0.55) dot(x, y1, 5, ["#ff5a4e", "#14b8a6", "#4c6ef5", "#ffb020"][q]);
    }
  }
}
function drawWalls(top, bot) {
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -VW / 2 - 20 : HW, w = VW / 2 - HW + 20; ctx.fillStyle = "#2a2d3a"; ctx.fillRect(x0, top - 20, w, bot - top + 40);
    // vents in the side panels, moving with the case
    ctx.fillStyle = "#1d2029"; for (let y = Math.floor(top / 70) * 70; y < bot + 70; y += 70) for (let x = HW + 40; x < VW / 2; x += 70) ctx.beginPath(), ctx.roundRect(s * x - (s < 0 ? 46 : 0), y, 46, 26, 13), ctx.fill();
    // the RGB strip along the edge of the shaft
    rr(s < 0 ? -HW - 16 : HW, top - 20, 16, bot - top + 40, 0, OUT);
    for (let y = Math.floor(top / 40) * 40; y < bot + 40; y += 40) { ctx.fillStyle = `hsl(${(y * 0.25 - T * 120) % 360} 90% 62%)`; ctx.fillRect(s < 0 ? -HW - 11 : HW + 4, y, 7, 41); }
  }
}
function fin(x0, x1, y) {
  rr(x0 - 4, y - 26, x1 - x0 + 8, 52, 12, OUT); rr(x0, y - 22, x1 - x0, 44, 8, "#a3acbe"); ctx.fillStyle = "#7d879a"; for (let x = x0 + 10; x < x1 - 10; x += 16) ctx.fillRect(x, y - 22, 6, 44);
  rr(x0, y - 6, x1 - x0, 12, 6, "#e08a3a"); rr(x0 + 6, y - 4, x1 - x0 - 12, 3, 2, "#ffc27a"); rr(x0 + 8, y - 19, x1 - x0 - 16, 4, 2, "rgba(255,255,255,.55)");
}
function drawObs(o) {
  if (o.k === "fin") { fin(-HW - 40, o.gl, o.y); fin(o.gr, HW + 40, o.y); }
  else if (o.k === "ram") {
    const x = ramX(o), l = o.hl; rr(x - l - 4, o.y - 19, l * 2 + 8, 38, 7, OUT); rr(x - l, o.y - 15, l * 2, 30, 4, "#1f9d55");
    ctx.fillStyle = "#ffd23f"; for (let q = x - l + 8; q < x + l - 8; q += 11) ctx.fillRect(q, o.y + 6, 6, 9);
    for (let q = 0; q < 4; q++) rr(x - l + 14 + q * (l * 2 - 28) / 4, o.y - 11, (l * 2 - 28) / 4 - 8, 14, 3, "#1d1d1f");
    ctx.fillStyle = `hsl(${(T * 140 + o.y) % 360} 90% 65%)`; ctx.fillRect(x - l + 4, o.y - 15, l * 2 - 8, 3);
  } else if (o.k === "rot") {
    const a = rotA(o); ctx.strokeStyle = "rgba(20,184,166,.13)"; ctx.lineWidth = 30; ctx.beginPath(); ctx.arc(o.x, o.y, o.L - 15, 0, TAU); ctx.stroke();
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(a);
    for (const s of [-1, 1]) { ctx.save(); ctx.scale(s, 1); ctx.beginPath(); ctx.moveTo(10, -18); ctx.quadraticCurveTo(o.L * 0.6, -26, o.L + 4, -10); ctx.quadraticCurveTo(o.L + 12, 0, o.L + 4, 16); ctx.lineTo(10, 18); ctx.closePath(); ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = OUT; ctx.stroke(); ctx.fillStyle = "#14b8a6"; ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(18, -12, o.L * 0.75, 5); ctx.restore(); }
    dot(0, 0, 27, OUT); dot(0, 0, 23, "#2f3a44"); dot(0, 0, 9, "#4fd6c7"); ctx.restore();
  }
}
function ring(o, front) {
  let s = 1, al = 1; if (o.got) { s = 1 + o.gt * 2.5; al = 1 - o.gt * 2.5; if (al <= 0) return; } else if (o.done) al = 0.3;
  ctx.save(); ctx.globalAlpha = al; ctx.translate(o.x, o.y); ctx.scale(s, s); const [a0, a1] = front ? [0, Math.PI] : [Math.PI, TAU];
  if (!front && !o.done) { ctx.fillStyle = `rgba(255,210,63,${0.22 + Math.sin(T * 8) * 0.08})`; ctx.beginPath(); ctx.ellipse(0, 0, 64, 21, 0, 0, TAU); ctx.fill(); }
  for (const [w, c] of [[15, OUT], [9, front ? "#ffd23f" : "#e0a810"], [3, "rgba(255,255,255,.7)"]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.ellipse(0, w === 3 ? -2 : 0, 64, 21, 0, a0, a1); ctx.stroke(); }
  ctx.restore();
}
function poseCarter(dt) {
  const c = carter; let t, rot;
  if (state === "dead" || state === "over") { t = { ...POSE.panic, a0: 2.5, e0: 0.3, a1: -2.5, e1: -0.3, l0: -0.7, k0: -0.9, l1: 0.9, k1: -1 }; rot = c.rot + dt * (state === "dead" ? 7 : 0); }
  else {
    // spread-eagle: arms up and out like a Y, legs fluttering in the wind, face clear
    const s = clamp(P.vx / SIDE, -1, 1) * c.face, f = Math.sin(T * 17);
    rot = P.rot; t = { ...POSE.guard, lean: 0.04 + s * 0.1, head: -0.12, a0: 1.9 + f * 0.12 - s * 0.25, e0: 0.4, a1: -1.9 - f * 0.12 - s * 0.25, e1: -0.4, l0: -0.45 + f * 0.14, k0: -0.75, l1: 0.55 - f * 0.14, k1: -0.95 - s * 0.3 };
  }
  if (state === "play" || state === "menu") { if (P.vx > 80) c.face = 1; else if (P.vx < -80) c.face = -1; }
  const k = 1 - Math.exp(-dt * 15); for (const n of KEYS) if (n !== "rot") c.rig[n] = lerp(c.rig[n], t[n], k);
  c.rot = state === "dead" || state === "over" ? rot : lerp(c.rot, rot, 1 - Math.exp(-dt * 14));
  c.rig.rot = c.rot * c.face; // the rig turns inside the mirrored space
  const j = joints(c.rig); c.x = P.x; c.y = P.y - j.hip.y;
}
function draw(dt) {
  const s = shake * 22, top = camY, bot = camY + VH;
  ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (W / 2 + rand(-s, s)) * DPR, (-camY * Z + rand(-s, s)) * DPR);
  drawShaft(top, bot);
  const inV = (o) => o.y > top - 260 && o.y < bot + 260;
  for (const p of fx) if (p.k === "line") { ctx.globalAlpha = p.life * 1.6; ctx.strokeStyle = "#fff"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y + p.len); ctx.stroke(); } ctx.globalAlpha = 1;
  for (const o of obs) if (o.k === "ring" && inV(o)) ring(o, false);
  for (const o of obs) if (o.k !== "ring" && inV(o)) drawObs(o);
  drawWalls(top, bot);
  poseCarter(dt); drawFighter(ctx, carter, T);
  for (const o of obs) if (o.k === "ring" && inV(o)) ring(o, true);
  for (const p of fx) {
    if (p.k === "line") continue; ctx.globalAlpha = clamp(p.life * 3, 0, 1);
    if (p.k === "dot") dot(p.x, p.y, p.r, p.c);
    else if (p.k === "pop") { ctx.font = `900 ${p.big ? 58 : 42}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 11; ctx.strokeStyle = "#fff"; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.big ? "#ff5a4e" : OUT; ctx.fillText(p.s, p.x, p.y); }
  }
  ctx.globalAlpha = 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== "play" && state !== "dead") return;
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50);
  if (combo >= 2) { const q = `×${combo}`; ctx.font = "900 24px system-ui"; ctx.lineWidth = 7; ctx.strokeText(q, W / 2, 82); ctx.fillStyle = "#ffd23f"; ctx.fillText(q, W / 2, 82); }
}

let last = performance.now(), accT = 0;
function frame(t) {
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; accT += dt; while (accT >= STEP) { sim(STEP); accT -= STEP; }
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += 1400 * dt; }
  fx = fx.filter((p) => p.life > 0); for (const o of obs) if (o.got) o.gt += dt;
  if (wind) { const v = state === "play" ? P.vy : state === "menu" ? 0 : 0; wind.g.gain.setTargetAtTime(clamp((v - 300) / 900, 0, 1) * 0.06, ac.currentTime, 0.1); wind.f.frequency.setTargetAtTime(300 + v * 0.6 + Math.abs(P.vx) * 0.3, ac.currentTime, 0.1); }
  draw(dt); requestAnimationFrame(frame);
}
resize(); requestAnimationFrame(frame);
