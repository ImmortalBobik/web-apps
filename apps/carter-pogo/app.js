// Carter Pogo — Carter bounces across rooftops of PC parts on a pogo stick. Hold left or right to
// lean (and spin in the air). The way he leans is the way he bounces. Land too tilted and he's off.
// Full flips pay a bonus and a bigger bounce. Don't fall into the gaps.
import { POSE, KEYS, drawFighter } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416", norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let W = 0, H = 0, DPR = 1, Z = 1, VW = 1200, VH = 900;
function resize() { const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR; Z = Math.min(W / 540, H / 900) || 1; VW = W / Z; VH = H / Z; }
new ResizeObserver(resize).observe(canvas);

/* ---------- tuning ---------- */
const STEP = 1 / 240, G = 2200, BOUNCE = 1180, SPIN = 7.2, TIP = 0.8, SQUASH = 0.14, LAVA = 1000, PEG = 84;

/* ---------- state ---------- */
let state = "menu", T = 0, time = 0, score = 0, bonus = 0, best = 0, plats = [], genX = 0, fx = [], shake = 0, endT = 0, camX = 0, camY = 0, dir = 0, streak = 0;
try { best = +localStorage.getItem("carter-pogo-best") || 0; } catch {}
const P = { x: 0, y: 700, vx: 0, vy: 0, th: 0, w: 0, spin: 0, sq: 0, on: null, pad: 1 };
const carter = { kind: "carter", size: 1.12, x: 0, y: -PEG, face: 1, rig: { ...POSE.guard }, front: handle };

/* ---------- the rooftops ---------- */
function grow() {
  const d = clamp(genX / 20000, 0, 1), last = plats[plats.length - 1], gap = genX < 2500 ? rand(30, 90) : rand(40, 95 + d * 170), w = rand(190, 320) - d * 70;
  const r = Math.random(), k = r < 0.14 ? "fan" : r < 0.42 ? "tower" : r < 0.7 ? "monitor" : "keys";
  const y = clamp(last.y + rand(-120, 170), 430, 820);
  plats.push({ x: genX + gap, w: k === "fan" ? 120 : k === "keys" ? w + 50 : w, y, k, hue: rand(0, 360), t: 0 }); genX = genX + gap + plats[plats.length - 1].w;
}
function reset() { plats = [{ x: -400, w: 760, y: 720, k: "tower", hue: 200, t: 0 }]; genX = 360; }
function tidy() { while (genX < P.x + VW * 1.4) grow(); while (plats.length && plats[0].x + plats[0].w < camX - VW) plats.shift(); }
const platAt = (x, e = 0) => plats.find((p) => x >= p.x - e && x <= p.x + p.w + e);
function start() {
  audio(); state = "play"; score = bonus = 0; time = 0; endT = 0; streak = 0; fx = []; reset(); Object.assign(P, { x: 140, y: 720, vx: 0, vy: 0, th: 0, w: 0, spin: 0, sq: 0.25, on: plats[0], pad: 1 }); camX = P.x; tidy(); $("#ui").classList.add("hide");
}

/* ---------- input: hold a side to lean that way ---------- */
const wrap = $("#wrap"), held = new Map(), keys = new Set();
function readDir() { let d = 0; for (const v of held.values()) d = v; for (const k of keys) d = ["ArrowLeft", "KeyA"].includes(k) ? -1 : 1; dir = d; }
wrap.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a") || state !== "play") return; held.delete(e.pointerId); held.set(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1); try { wrap.setPointerCapture(e.pointerId); } catch {} readDir(); });
wrap.addEventListener("pointermove", (e) => { if (held.has(e.pointerId)) { held.set(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1); readDir(); } });
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => { held.delete(e.pointerId); readDir(); });
wrap.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("keydown", (e) => {
  if (["ArrowLeft", "KeyA", "ArrowRight", "KeyD"].includes(e.code)) { e.preventDefault(); keys.delete(e.code); keys.add(e.code); readDir(); }
  else if ((e.code === "Space" || e.code === "Enter") && !e.repeat) { e.preventDefault(); if (state === "menu" || state === "over") start(); }
});
addEventListener("keyup", (e) => { keys.delete(e.code); readDir(); });
addEventListener("blur", () => { keys.clear(); held.clear(); readDir(); });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = "hold left / right to lean · flip for bonus";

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

/* ---------- bouncing ---------- */
const pop = (x, y, s, c = OUT, big) => fx.push({ k: "pop", x, y, vx: 0, vy: -120, s, c, big, life: 0.9 });
const dust = (x, y, n, c = "#fff", sp = 260) => { for (let i = 0; i < n; i++) fx.push({ k: "dot", x, y, vx: rand(-sp, sp), vy: rand(-sp * 0.9, -20), r: rand(3, 7), c, life: rand(0.25, 0.5), g: 1 }); };
function crash(how) {
  if (state !== "play") return; state = "dead"; endT = 0; shake = 0.45; P.on = null; P.how = how;
  if (how === "tip") { P.vy = -480; P.vx = Math.sin(P.th) * 380; P.w = Math.sign(P.th || 1) * 6; burst(0.45, 0.3, 900); tone(320, 0.4, 0.1, "sawtooth", 80); dust(P.x, P.y, 14, "#ffd23f", 380); }
  else { burst(0.5, 0.5, 2400, "highpass"); tone(900, 0.6, 0.1, "sawtooth", 60); for (let i = 0; i < 26; i++) fx.push({ k: "dot", x: P.x, y: LAVA, vx: rand(-380, 380), vy: rand(-700, -150), r: rand(3, 8), c: i % 2 ? "#4cc9f0" : "#ffd23f", life: 0.6, g: 1 }); P.vy = -620; }
}
function land(p) {
  const tilt = norm(P.th);
  if (Math.abs(tilt) > TIP) { P.y = p.y; crash("tip"); return; }
  P.on = p; P.y = p.y; P.sq = SQUASH; P.th = tilt; P.pad = p.k === "fan" ? 1.3 : 1;
  const flips = Math.floor((Math.abs(P.spin) + 1) / TAU);
  if (flips > 0) { streak++; const pts = 10 * flips * Math.min(streak, 5); bonus += pts; P.pad *= 1.1; pop(P.x, P.y - 300, flips > 1 ? `${flips}× flip +${pts}` : `flip +${pts}`, "#ff5a4e", true); for (let i = 0; i < 4; i++) tone(520 * Math.pow(1.19, i + Math.min(streak, 5)), 0.14, 0.06, "triangle", null, i * 0.05); fx.push({ k: "ring", x: P.x, y: P.y, vx: 0, vy: 0, r: 130, life: 0.3 }); }
  else if (Math.abs(tilt) > 0.3) streak = 0;
  P.spin = 0; P.vy = 0; p.t = 0.3; if (p.k === "fan") tone(300, 0.25, 0.07, "triangle", 900);
  burst(0.18, 0.08, 400); tone(150 + Math.abs(tilt) * 200, 0.12, 0.08, "sine", 90); dust(P.x, P.y, 6, "rgba(255,255,255,.9)", 200);
}
function launch() {
  // the bounce goes exactly the way he leans
  const B = BOUNCE * P.pad; P.vx = clamp(Math.sin(P.th) * B * 0.92, -760, 820); P.vy = -Math.cos(P.th) * B; P.on = null; P.spin = 0;
  tone(260, 0.16, 0.06, "triangle", 620 * P.pad); for (let i = 0; i < 4; i++) fx.push({ k: "dot", x: P.x, y: P.y, vx: rand(-120, 120), vy: rand(-60, 0), r: rand(2, 4), c: "#fff", life: 0.3 });
}
function sim(dt) {
  T += dt; shake = Math.max(0, shake - dt); for (const p of plats) p.t = Math.max(0, p.t - dt);
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += 1500 * dt; } fx = fx.filter((p) => p.life > 0);
  if (state === "menu") { const ph = (T * 1.25) % 1, h = 4 * ph * (1 - ph); P.x = 0; P.y = 720 - h * 230; P.th = Math.sin(T * 1.25 * Math.PI) * 0.08; P.sq = ph < 0.08 ? 0.08 - ph : 0; camX = P.x + 120; camY = 720 - VH * 0.72; return; }
  if (state === "over") return;
  if (state === "dead") { endT += dt; P.vy += G * dt; P.x += P.vx * dt; P.y += P.vy * dt; P.th += P.w * dt; if (P.y > LAVA + 200) P.vy = Math.min(P.vy, 80); if (endT > 1.2) over(); return; }
  time += dt;
  // lean / spin: hold to turn, let go and the spin dies away
  P.w = lerp(P.w, dir * (P.on ? 3.6 : SPIN), 1 - Math.exp(-dt * (dir ? (P.on ? 10 : 9) : 7))); P.th += P.w * dt; if (!P.on) P.spin += P.w * dt;
  if (P.on) { P.th = clamp(P.th, -TIP + 0.05, TIP - 0.05); P.sq -= dt; if (P.sq <= 0) launch(); }
  else {
    const y0 = P.y; P.vy += G * dt; P.x += P.vx * dt; P.y += P.vy * dt;
    const p = platAt(P.x, 16), q = platAt(P.x);
    if (p && P.vy > 0 && y0 <= p.y && P.y >= p.y) land(p);
    else if (q && P.y > q.y + 6) { const p = q, l = P.x - p.x < p.x + p.w - P.x; P.x = l ? p.x - 2 : p.x + p.w + 2; P.vx = (l ? -1 : 1) * Math.max(80, Math.abs(P.vx) * 0.3); shake = 0.15; tone(200, 0.08, 0.06); }
    if (P.y > LAVA) crash("lava");
  }
  score = Math.max(score, Math.floor(Math.max(0, P.x) / 60) + bonus); tidy();
}
function over() {
  state = "over"; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-pogo-best", String(best)); } catch {} }
  $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const box = (x, y, w, h, r, c) => { rr(x - 4, y - 4, w + 8, h + 8, r + 3, OUT); rr(x, y, w, h, r, c); };
const rnd = (n) => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };
function drawSky(L, top, bot) {
  const g = ctx.createLinearGradient(0, top, 0, bot); g.addColorStop(0, "#ffd2b8"); g.addColorStop(0.6, "#ffe9d6"); g.addColorStop(1, "#fff4ea"); ctx.fillStyle = g; ctx.fillRect(L, top, VW, bot - top);
  dot(L + VW * 0.78 - (camX * 0.02) % 40, top + 170, 90, "rgba(255,255,255,.55)");
  // far-off towers of PC cases, slower than the ones he bounces on
  for (const [k, w, c, h0] of [[0.2, 170, "#f7c5ad", 330], [0.45, 230, "#f0b39a", 230]]) { const off = camX * (1 - k), i0 = Math.floor((L - off) / w) - 1; for (let i = i0; i * w + off < L + VW; i++) { const x = i * w + off, y = top + h0 + rnd(i + k * 7) * 200 + (camY - top) * 0; rr(x, y, w * 0.78, bot - y + 400, 12, c); ctx.fillStyle = "rgba(255,255,255,.25)"; for (let q = 0; q < 5; q++) ctx.fillRect(x + 16, y + 24 + q * 46, w * 0.78 - 32, 14); } }
}
function drawPlat(p, bot) {
  const { x, w, y } = p, q = p.t > 0 ? Math.sin((p.t / 0.3) * Math.PI) * 6 : 0, Y = y + q, b = Math.max(bot, LAVA) + 60;
  if (p.k === "tower") {
    box(x, Y, w, b - Y, 14, "#2a2d3a"); rr(x + 10, Y + 10, w - 20, 10, 5, `hsl(${(p.hue + T * 60) % 360} 90% 62%)`);
    for (let i = 0; i < Math.floor((w - 20) / 70); i++) { const cx = x + 45 + i * 70; dot(cx, Y + 70, 28, "#1d2029"); ctx.save(); ctx.translate(cx, Y + 70); ctx.rotate(T * 8 + i); ctx.fillStyle = `hsl(${(p.hue + i * 40) % 360} 85% 62%)`; for (let k = 0; k < 5; k++) { ctx.rotate(TAU / 5); ctx.beginPath(); ctx.ellipse(12, 0, 11, 5, 0.5, 0, TAU); ctx.fill(); } ctx.restore(); }
    ctx.fillStyle = "#1d2029"; for (let yy = Y + 120; yy < b; yy += 44) ctx.fillRect(x + 16, yy, w - 32, 12);
  } else if (p.k === "monitor") {
    rr(x + w / 2 - 22, Y + 120, 44, b - Y, 0, OUT); rr(x + w / 2 - 16, Y + 120, 32, b - Y, 0, "#5c6580");
    box(x, Y, w, 130, 12, "#1d1d1f"); const g = ctx.createLinearGradient(0, Y + 10, 0, Y + 120); g.addColorStop(0, `hsl(${p.hue} 80% 70%)`); g.addColorStop(1, `hsl(${(p.hue + 60) % 360} 80% 58%)`); rr(x + 10, Y + 10, w - 20, 110, 6, g);
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.moveTo(x + 20, Y + 18); ctx.lineTo(x + 60, Y + 18); ctx.lineTo(x + 20, Y + 80); ctx.fill();
  } else if (p.k === "keys") {
    rr(x + 20, Y + 40, w - 40, b - Y, 0, "#3a4054"); box(x, Y, w, 44, 10, "#e9edf3");
    for (let r = 0; r < 2; r++) for (let kx = x + 10 + r * 9; kx < x + w - 30; kx += 28) rr(kx, Y + 6 + r * 18, 22, 14, 3, (Math.floor(kx / 28) + r) % 7 === 0 ? `hsl(${(p.hue + T * 80) % 360} 85% 65%)` : "#c7ced8");
    ctx.fillStyle = "#2a2d3a"; for (let yy = Y + 80; yy < b; yy += 50) ctx.fillRect(x + 34, yy, w - 68, 14);
  } else {
    // a big case fan facing up: springs him much higher
    rr(x + 25, Y + 30, w - 50, b - Y, 0, "#2f3a44"); box(x, Y, w, 34, 10, "#14b8a6"); ctx.save(); ctx.translate(x + w / 2, Y + 17); ctx.scale(1, 0.25); dot(0, 0, w * 0.42, "#10262c"); ctx.rotate(T * 16); ctx.fillStyle = "#4fd6c7"; for (let k = 0; k < 5; k++) { ctx.rotate(TAU / 5); ctx.beginPath(); ctx.ellipse(w * 0.21, 0, w * 0.18, w * 0.08, 0.4, 0, TAU); ctx.fill(); } ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 5; ctx.lineCap = "round"; for (let i = 0; i < 3; i++) { const k = (T * 1.6 + i / 3) % 1; ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.moveTo(x + 30 + i * 30, Y - 20 - k * 120); ctx.lineTo(x + 30 + i * 30, Y - 50 - k * 120); ctx.stroke(); } ctx.globalAlpha = 1;
  }
}
function drawLava(L, bot) {
  if (bot < LAVA) return; ctx.fillStyle = "#1857d6"; ctx.fillRect(L, LAVA, VW, bot - LAVA + 40);
  ctx.strokeStyle = "#4cc9f0"; ctx.lineWidth = 6; ctx.beginPath(); const k = Math.floor(T * 16); for (let x = Math.floor(L / 30) * 30, i = 0; x < L + VW + 30; x += 30, i++) ctx.lineTo(x, LAVA - 4 - rnd(i + k + Math.floor(x / 30)) * 18); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.25)"; for (let x = Math.floor(L / 90) * 90; x < L + VW; x += 90) ctx.fillRect(x + ((T * 40) % 90), LAVA + 30, 40, 6);
}
function drawPogo(sq) {
  // the stick, from the tip (0,0) up to the handlebar; the spring squashes on landing
  const s = 1 - sq * 3.2, top = -PEG - 8, coilT = -28 - 30 * s;
  ctx.lineCap = "round"; ctx.strokeStyle = OUT; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, coilT + 6); ctx.stroke(); ctx.strokeStyle = "#9aa3b5"; ctx.lineWidth = 6; ctx.stroke(); dot(0, -2, 9, OUT); dot(0, -2, 6, "#2a2d3a");
  ctx.strokeStyle = OUT; ctx.lineWidth = 9; ctx.beginPath(); for (let i = 0; i <= 8; i++) ctx.lineTo(i % 2 ? 12 : -12, -12 - (i / 8) * (coilT * -1 - 12)); ctx.stroke(); ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 5; ctx.stroke();
  rr(-9, top - 12, 18, coilT - top + 14, 5, OUT); rr(-5, top - 8, 10, coilT - top + 8, 3, "#ff5a4e"); rr(-24, top - 4, 48, 12, 6, OUT); rr(-20, top - 1, 40, 6, 3, "#dfe6ee");
}
// the upper stick and handlebar, in Carter's own space so his hands sit on the grips
function handle(c, j) { c.fillStyle = OUT; c.beginPath(); c.roundRect(2, -88, 13, 94, 5); c.fill(); c.fillStyle = "#ff5a4e"; c.beginPath(); c.roundRect(5, -85, 7, 88, 3); c.fill(); c.fillStyle = OUT; c.beginPath(); c.roundRect(0, -100, 46, 20, 9); c.fill(); c.fillStyle = "#2a2d3a"; c.beginPath(); c.roundRect(3, -97, 40, 14, 7); c.fill(); }
function poseCarter(dt) {
  const c = carter, sq = state === "play" || state === "menu" ? clamp(P.sq / SQUASH, 0, 1) : 0, air = !P.on && state === "play" && P.vy < 0 ? 1 : 0; let t;
  if (state === "dead" || state === "over") t = { ...POSE.panic, a0: 2.4, e0: 0.3, a1: -2.4, e1: -0.3 };
  else {
    // knees take the landing, then spring straight; hands stay on the bar
    const bend = 0.35 + sq * 0.6 - air * 0.2, tuck = Math.abs(P.w) > 3 ? 0.5 : 0;
    t = { ...POSE.guard, lean: 0.08 + bend * 0.25 + tuck * 0.2, head: -0.1, l0: bend + tuck * 0.6, k0: -bend * 2 - tuck, l1: bend * 0.7 + tuck * 0.6, k1: -bend * 1.8 - tuck, s0: 0, s1: 0, a0: 0.3, e0: 1.9, a1: 0.45, e1: 1.75 };
  }
  const k = 1 - Math.exp(-dt * 20); for (const n of KEYS) if (n !== "rot") c.rig[n] = lerp(c.rig[n], t[n] ?? 0, k);
  c.rig.rot = 0; c.face = P.vx < -40 ? -1 : P.vx > 40 ? 1 : c.face;
}
// the camera keeps the rooftops in view, even at the top of a bounce
function draw(dt) {
  if (state === "play" || state === "dead") { camX = lerp(camX, P.x + VW * 0.12, 1 - Math.exp(-dt * 5)); const g = (platAt(P.x + P.vx * 0.4) || platAt(P.x) || { y: Math.min(P.y, 820) }).y, ty = Math.min(g - VH * 0.74, P.y - 360); camY = lerp(camY, Math.min(ty, LAVA + 120 - VH), 1 - Math.exp(-dt * 3)); }
  const s = shake * 22, L = camX - VW / 2, top = camY, bot = camY + VH; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (-L * Z + rand(-s, s)) * DPR, (-top * Z + rand(-s, s)) * DPR);
  drawSky(L, top, bot); for (const p of plats) if (p.x < L + VW + 50 && p.x + p.w > L - 50) drawPlat(p, bot); drawLava(L, bot);
  poseCarter(dt); const sq = state === "play" || state === "menu" ? clamp(P.sq / SQUASH, 0, 1) : 0;
  ctx.save(); ctx.translate(P.x, P.y); ctx.rotate(P.th);
  drawPogo(sq); carter.x = 0; carter.y = -PEG - 4 + sq * 26; drawFighter(ctx, carter, T);
  ctx.restore();
  for (const p of fx) {
    ctx.globalAlpha = clamp(p.life * 3, 0, 1);
    if (p.k === "dot") dot(p.x, p.y, p.r, p.c);
    else if (p.k === "ring") { ctx.strokeStyle = "#fff"; ctx.lineWidth = 16 * (p.life / 0.3); ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * (1.1 - p.life / 0.3), p.r * 0.3 * (1.1 - p.life / 0.3), 0, 0, TAU); ctx.stroke(); }
    else if (p.k === "pop") { ctx.font = `900 ${p.big ? 50 : 38}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 11; ctx.strokeStyle = "#fff"; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.s, p.x, p.y); }
  }
  ctx.globalAlpha = 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== "play" && state !== "dead") return;
  // how far he is leaning, against the limit
  if (state === "play" && Math.abs(norm(P.th)) > TIP * 0.7 && !P.on) { ctx.fillStyle = `rgba(255,90,78,${Math.abs(norm(P.th)) > TIP ? 0.16 : 0.08})`; ctx.fillRect(0, 0, W, H); }
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50);
  if (time < 4 && state === "play") { ctx.globalAlpha = clamp(4 - time, 0, 1) * 0.5; ctx.fillStyle = OUT; for (const sx of [-1, 1]) { const x = sx < 0 ? 46 : W - 46, y = H - 60; ctx.beginPath(); ctx.moveTo(x + sx * 18, y - 22); ctx.lineTo(x - sx * 16, y); ctx.lineTo(x + sx * 18, y + 22); ctx.fill(); } ctx.globalAlpha = 1; }
}

let last = performance.now(), accT = 0;
function frame(t) { const dt = clamp((t - last) / 1000, 0, 0.05); last = t; accT += dt; while (accT >= STEP) { sim(STEP); accT -= STEP; } draw(dt); requestAnimationFrame(frame); }
resize(); reset(); requestAnimationFrame(frame);
