// Carter Disc — draw a path and Carter throws a razor-sharp CD that follows it, then returns to his
// hand. Robots with shields block it from the front, so the throw has to curl round behind them.
import { POSE, KEYS, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2, OUT = "#141416";
let W = 0, H = 0, DPR = 1, Z = 1, HW = 500, HH = 430; // Carter stands at 0,0; HW and HH are half the floor
function resize() { const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR; Z = Math.min(W / 660, H / 880) || 1; HW = W / Z / 2 || 500; HH = H / Z / 2 || 430; }

/* ---------- tuning ---------- */
const STEP = 1 / 240, INK = 1150, FLY = 1450, REACH = 66;
const FOE = { cam: { r: 30, v: 92, hp: 1, c: "#f4f1ea" }, mouse: { r: 23, v: 178, hp: 1, c: "#5aa9ff" }, tank: { r: 36, v: 70, hp: 1, c: "#7a5cff" }, bomb: { r: 28, v: 74, hp: 1, c: "#ff5a4e" }, boss: { r: 76, v: 38, hp: 9, c: "#d8cdb8" } };

/* ---------- state ---------- */
let state = "menu", T = 0, score = 0, best = 0, wave = 0, hearts = 3, foes = [], fx = [], queue = [], drops = [], spawnT = 0, restT = 0, shake = 0, freeze = 0, flash = 0, inv = 0, endT = 0, overAt = 0, twin = 0, throwT = 0, catchT = 0, face = 1, draw0 = null, discs = [], slow = 1;
try { best = +localStorage.getItem("carter-disc-best") || 0; } catch {}
const carter = { kind: "carter", size: 1, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, headScale: 1.12 };
new ResizeObserver(resize).observe(canvas);
function start() { audio(); state = "play"; score = wave = 0; hearts = 3; foes = []; fx = []; queue = []; drops = []; discs = []; draw0 = null; restT = 0.5; inv = twin = endT = freeze = 0; $("#ui").classList.add("hide"); }
function nextWave() {
  wave++; const boss = wave % 5 === 0, n = Math.round((3 + wave * 2.3) * (boss ? 0.6 : 1)); for (let i = 0; i < n; i++) { const r = Math.random(); queue.push(wave > 1 && r < 0.3 ? "tank" : wave > 2 && r < 0.48 ? "mouse" : wave > 3 && r < 0.6 ? "bomb" : "cam"); }
  if (wave === 2) queue[0] = "tank"; if (wave === 3) queue[0] = "mouse"; if (wave === 4) queue[0] = "bomb"; if (boss) queue.unshift("boss"); spawnT = 0; if (wave > 1) { fx.push({ k: "pop", x: 0, y: -HH * 0.5, vx: 0, vy: -30, s: wave, big: 2, c: "#fff", life: 1 }); tone(440, 0.12, 0.06, "triangle"); tone(660, 0.2, 0.06, "triangle", null, 0.1); }
}
function addFoe(k, x, y) { const f = FOE[k], hp = f.hp + (k === "boss" ? wave - 5 : 0); if (x === undefined) { const a = rand(0, HW * 2 + HH * 2), q = f.r + 20; [x, y] = Math.random() < HH / (HW + HH) ? [(Math.random() < 0.5 ? -1 : 1) * (HW + q), rand(-HH * 0.8, HH)] : [rand(-HW, HW), (Math.random() < 0.5 ? -1 : 1) * (HH + q)]; } foes.push({ k, ...f, hp, max: hp, x, y, vx: 0, vy: 0, t: rand(0, 9), hit: 0, cd: 0, block: 0 }); }

/* ---------- input: draw the throw ---------- */
const box0 = $("#wrap"), pos = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / Z - HW, (e.clientY - r.top) / Z - HH]; };
function begin(x, y, id = 1) { if (state !== "play" || draw0) return; draw0 = { id, p: [[0, 0]], len: 0, t: 0, full: false }; extend(x, y); }
function extend(x, y) { const d = draw0; if (!d || d.full) return; const l = d.p[d.p.length - 1]; let dx = x - l[0], dy = y - l[1], q = Math.hypot(dx, dy); if (q < 7) return; const k = Math.min(1, (INK - d.len) / q); d.len += q * k; d.p.push([l[0] + dx * k, l[1] + dy * k]); if (k < 1) d.full = true; }
function release() { const d = draw0; draw0 = null; if (!d || state !== "play" || d.len < 60 || discs.some((o) => !o.ghost)) return; launch(smooth(d.p), false); if (twin > 0) launch(smooth(d.p.map((p) => [-p[0], -p[1]])), true); throwT = 0.32; const q = d.p[Math.min(d.p.length - 1, 4)]; face = q[0] < 0 ? -1 : 1; burst(0.3, 0.2, 2400, "bandpass"); tone(300, 0.2, 0.06, "triangle", 900); }
box0.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a")) return; begin(...pos(e), e.pointerId); try { box0.setPointerCapture(e.pointerId); } catch {} });
box0.addEventListener("pointermove", (e) => { if (draw0 && draw0.id === e.pointerId) for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) extend(...pos(q)); });
box0.addEventListener("pointerup", (e) => { if (draw0 && draw0.id === e.pointerId) release(); }); box0.addEventListener("pointercancel", (e) => { if (draw0 && draw0.id === e.pointerId) draw0 = null; }); box0.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("keydown", (e) => { if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat && (state === "menu" || (state === "over" && T - overAt > 0.4))) start(); } }); addEventListener("blur", () => { draw0 = null; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); }; $("#sub").textContent = "draw a path · the disc follows it";
function smooth(p) { for (let n = 0; n < 2; n++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } o.push(p[p.length - 1]); p = o; } return p; }
const launch = (p, ghost) => discs.push({ p, i: 0, x: 0, y: 0, vx: 0, vy: 0, a: 0, back: false, n: 0, pay: 0, trail: [], ghost, t: 0 });

/* ---------- sound ---------- */
let ac, noise, hum;
function audio() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const o = ac.createOscillator(), g = ac.createGain(); o.type = "triangle"; o.frequency.value = 420; g.gain.value = 0; o.connect(g).connect(ac.destination); o.start(); hum = { o, g }; } ac.resume(); } catch {} }
function tone(f, len, vol = 0.08, type = "square", f2, w = 0) { if (!ac || ac.state !== "running") return; const t = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t, rand(0, 0.3)); n.stop(t + len); }

/* ---------- the fight ---------- */
const sparks = (x, y, n, cols, sp = 420) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(0.2, 1) * sp; fx.push({ k: "dot", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(3, 8), c: cols[i % cols.length], life: rand(0.3, 0.6), drag: 4 }); } };
function kill(o, vx, vy, disc) {
  // the disc cuts it clean in half and the halves slide apart
  o.dead = 1; const s = Math.hypot(vx, vy) || 1, a = Math.atan2(vy, vx); for (const q of [-1, 1]) fx.push({ k: "half", o: { ...o, hit: 0 }, x: o.x, y: o.y, vx: (vx / s) * 210 - Math.sin(a) * q * 190, vy: (vy / s) * 210 + Math.cos(a) * q * 190, a: 0, va: q * rand(2, 5), cut: a, q, drag: 2.4, life: 0.75 });
  let pts = 10; if (disc) { disc.n++; pts = 10 * disc.n * (o.k === "boss" ? 5 : 1); disc.pay += pts; } score += pts; const n = disc ? disc.n : 1; fx.push({ k: "pop", x: o.x, y: o.y - o.r - 14, vx: 0, vy: -80, s: `+${pts}`, big: n > 3 ? 1 : 0, c: n > 3 ? "#ff5a4e" : OUT, life: 0.75 }); sparks(o.x, o.y, 9, [o.c, "#fff", OUT], 480); shake = Math.max(shake, 0.12 + Math.min(n, 7) * 0.03); freeze = Math.max(freeze, 0.022 + Math.min(n, 7) * 0.006); burst(0.4, 0.14, 1600); tone(330 * Math.pow(1.122, Math.min(n, 15)), 0.16, 0.08, "triangle", 660 * Math.pow(1.122, Math.min(n, 15)));
  if (o.k === "boss") { shake = 0.8; freeze = 0.14; fx.push({ k: "ring", x: o.x, y: o.y, vx: 0, vy: 0, r: 280, life: 0.35 }); drops.push({ k: "heart", x: o.x, y: o.y, t: 0 }); } else if (Math.random() < 0.055) drops.push({ k: hearts < 3 && Math.random() < 0.4 ? "heart" : "twin", x: o.x, y: o.y, t: 0 });
}
function explode(o, disc) {
  o.dead = 1; shake = 0.55; freeze = 0.06; fx.push({ k: "boom", x: o.x, y: o.y, vx: 0, vy: 0, r: 175, life: 0.4 }); sparks(o.x, o.y, 22, ["#ff5a4e", "#ffd45e", "#fff"], 760); burst(0.7, 0.45, 520); tone(120, 0.45, 0.16, "sine", 35); if (disc) { disc.n++; score += 10 * disc.n; }
  for (const z of foes) if (!z.dead && z !== o) { const dx = z.x - o.x, dy = z.y - o.y, d = Math.hypot(dx, dy); if (d < 160 + z.r) { if (z.k === "bomb") explode(z, disc); else { z.hp -= 3; z.hit = 0.14; if (z.hp <= 0) kill(z, dx, dy, disc); } } } if (Math.hypot(o.x, o.y) < 165) hurt();
}
function hurt() { if (inv > 0 || state !== "play") return; hearts--; inv = 1.4; shake = 0.55; flash = 0.5; freeze = 0.07; burst(0.45, 0.35, 700); tone(220, 0.4, 0.12, "sawtooth", 60); sparks(0, 0, 16, ["#ff5a4e", "#fff"], 500); fx.push({ k: "ring", x: 0, y: 0, vx: 0, vy: 0, r: 280, life: 0.35 }); for (const o of foes) { const d = Math.hypot(o.x, o.y) || 1; if (d < 290 && o.k !== "boss") { o.vx = (o.x / d) * 780; o.vy = (o.y / d) * 780; } } if (hearts <= 0) { state = "dead"; endT = 0; draw0 = null; } }
function flyDisc(d, dt) {
  d.t += dt; d.a += dt * 26; let left = (d.back ? FLY * 0.95 : FLY) * dt; const ox = d.x, oy = d.y;
  if (!d.back) { while (left > 0 && d.i < d.p.length - 1) { const n = d.p[d.i + 1], q = Math.hypot(n[0] - d.x, n[1] - d.y); if (q <= left) { d.x = n[0]; d.y = n[1]; d.i++; left -= q; } else { d.x += ((n[0] - d.x) / q) * left; d.y += ((n[1] - d.y) / q) * left; left = 0; } } if (d.i >= d.p.length - 1) { d.back = true; d.h = Math.atan2(d.y - oy || d.vy, d.x - ox || d.vx); } }
  else { const w = Math.atan2(-d.y, -d.x); d.turn = (d.turn || 9) + dt * 26; d.h += clamp(wrap(w - d.h), -d.turn * dt, d.turn * dt); d.x += Math.cos(d.h) * left; d.y += Math.sin(d.h) * left; }
  d.vx = (d.x - ox) / dt; d.vy = (d.y - oy) / dt; d.trail.push([d.x, d.y]); if (d.trail.length > 70) d.trail.shift(); const sp = Math.hypot(d.vx, d.vy) || 1;
  if (state === "play") for (const o of foes) if (!o.dead && o.cd <= 0 && Math.hypot(o.x - d.x, o.y - d.y) < o.r + 24) {
    const q = Math.hypot(o.x, o.y) || 1, front = (d.vx * -o.x + d.vy * -o.y) / (sp * q);
    if (o.k === "tank" && front < -0.55) { o.block = 0.3; o.cd = 0.25; d.back = true; d.h = Math.atan2(-d.vy, -d.vx) + rand(-0.5, 0.5); d.turn = 7; o.vx += (o.x / q) * 40; o.vy += (o.y / q) * 40; shake = Math.max(shake, 0.2); burst(0.3, 0.12, 4200, "highpass"); tone(1500, 0.18, 0.08, "square", 700); sparks((o.x + d.x) / 2, (o.y + d.y) / 2, 10, ["#fff", "#ffd45e"], 520); break; }
    if (o.k === "bomb") { explode(o, d); continue; } o.hp--; o.cd = 0.13; o.hit = 0.12; if (o.hp <= 0) kill(o, d.vx, d.vy, d); else { score += 5; o.vx += (d.vx / sp) * 60; o.vy += (d.vy / sp) * 60; shake = Math.max(shake, 0.14); burst(0.3, 0.1, 2000); tone(200 + (o.max - o.hp) * 45, 0.1, 0.08, "square"); sparks(d.x, d.y, 6, ["#fff", o.c]); }
  }
  for (const p of drops) if (!p.got && Math.hypot(p.x - d.x, p.y - d.y) < 60) { p.got = 1; if (p.k === "heart") hearts = Math.min(3, hearts + 1); else twin = 10; fx.push({ k: "ring", x: p.x, y: p.y, vx: 0, vy: 0, r: 120, life: 0.35 }); for (let i = 0; i < 4; i++) tone(520 * Math.pow(1.25, i), 0.13, 0.06, "triangle", null, i * 0.06); }
  if (d.back && Math.hypot(d.x, d.y) < 40) { d.done = 1; if (!d.ghost) { catchT = 0.2; tone(700, 0.07, 0.05, "square"); } if (d.n > 2) fx.push({ k: "pop", x: 0, y: -150, vx: 0, vy: -50, s: `×${d.n}`, big: 1, c: "#ffd45e", life: 0.9 }); }
}
function sim(real) {
  T += real; shake = Math.max(0, shake - real); flash = Math.max(0, flash - real); if (freeze > 0) { freeze -= real; return; }
  // time crawls while he lines up a throw, but not for ever
  if (draw0) draw0.t += real; slow = lerp(slow, draw0 && draw0.t < 1.3 ? 0.28 : 1, 1 - Math.exp(-real * 14)); const dt = real * (state === "dead" ? 0.4 : slow), hold = real * Math.max(slow, 0.55);
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.drag) { const q = Math.exp(-dt * p.drag); p.vx *= q; p.vy *= q; } if (p.va) p.a += p.va * dt; } fx = fx.filter((p) => p.life > 0); throwT = Math.max(0, throwT - dt); catchT = Math.max(0, catchT - dt);
  if (state === "menu" && !discs.length) { const p = [], s = Math.random() < 0.5 ? 1 : -1, w = Math.min(HW * 0.72, 330); for (let i = 0; i <= 44; i++) { const a = (i / 44) * TAU; p.push([Math.sin(a) * w * s, Math.sin(a * 2) * 120 + 40 * Math.sin(a / 2)]); } launch(p, false); throwT = 0.32; face = s; }
  for (const d of discs) flyDisc(d, state === "menu" ? dt * 0.55 : hold); discs = discs.filter((d) => !d.done); if (state === "dead") { endT += real; if (endT > 1.1) over(); } if (state !== "play") return;
  inv = Math.max(0, inv - dt); twin = Math.max(0, twin - dt); if (!queue.length && foes.length <= Math.min(4, wave >> 1)) { restT -= dt; if (restT <= 0) { nextWave(); restT = 0.7; } }
  spawnT -= dt; if (queue.length && spawnT <= 0 && foes.length < 7 + wave * 1.5) { addFoe(queue.shift()); spawnT = Math.max(0.16, 0.8 - wave * 0.06); } const pace = Math.min(2.1, 0.92 + wave * 0.07);
  for (const o of foes) {
    o.t += dt; o.hit = Math.max(0, o.hit - dt); o.cd = Math.max(0, o.cd - hold); o.block = Math.max(0, o.block - dt); const d = Math.hypot(o.x, o.y) || 1; let ax = -o.x / d, ay = -o.y / d; if (o.k === "mouse") { const s = Math.sin(o.t * 2.6) * 1.25; [ax, ay] = [ax - ay * s, ay + ax * s]; }
    const k = 1 - Math.exp(-dt * 5), v = o.v * pace; o.vx = lerp(o.vx, ax * v, k); o.vy = lerp(o.vy, ay * v, k); for (const z of foes) if (z !== o) { const ex = o.x - z.x, ey = o.y - z.y, e = Math.hypot(ex, ey) || 1, m = (o.r + z.r) * 0.95; if (e < m) { const w = o.k === "boss" ? 0.01 : 0.1; o.x += (ex / e) * (m - e) * w; o.y += (ey / e) * (m - e) * w; } } o.x += o.vx * dt; o.y += o.vy * dt;
    if (!o.dead && d < REACH + o.r * 0.5) { if (o.k === "bomb") explode(o); else if (inv <= 0) { hurt(); if (o.k !== "boss") { o.dead = 1; sparks(o.x, o.y, 10, [o.c, OUT]); } } }
  }
  foes = foes.filter((o) => !o.dead); drops = drops.filter((p) => (p.t += dt) < 9 && !p.got);
}
function over() { state = "over"; overAt = T; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-disc-best", String(best)); } catch {} } $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide"); }

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }, rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }, box = (x, y, w, h, r, c) => { rr(x - 4, y - 4, w + 8, h + 8, r + 3, OUT); rr(x, y, w, h, r, c); }, shadow = (x, y, w) => { ctx.fillStyle = "rgba(140,50,20,.18)"; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.3, 0, 0, TAU); ctx.fill(); };
const eyes = (x, y, g, r, lx, ly, c = "#fff") => { ctx.strokeStyle = OUT; ctx.lineCap = "round"; for (const s of [-1, 1]) { dot(x + s * g, y, r + 2, OUT); dot(x + s * g, y, r, c); dot(x + s * g + lx * r * 0.4, y + ly * r * 0.4, r * 0.48, OUT); ctx.lineWidth = r * 0.5; ctx.beginPath(); ctx.moveTo(x + s * (g + r * 1.1), y - r * 1.6); ctx.lineTo(x + s * (g - r * 1.1), y - r * 0.75); ctx.stroke(); } };
function drawFoe(o, still) {
  const r = o.r, c = o.hit > 0 ? "#fff" : o.c, d = Math.hypot(o.x, o.y) || 1, lx = still ? 0 : -o.x / d, ly = still ? 0 : -o.y / d, s = Math.sin(o.t * 11) * 5;
  if (o.k === "cam") { for (const q of [-1, 1]) rr(q * 13 - 7, r * 0.65 - q * s, 14, 17, 5, OUT); dot(0, 0, r + 4, OUT); dot(0, 0, r, c); dot(lx * 5, ly * 5, r * 0.66, OUT); dot(lx * 8, ly * 8, r * 0.4, "#ff5a4e"); dot(lx * 10 - 3, ly * 10 - 4, 4, "#fff"); rr(-9, -r - 13, 18, 10, 4, OUT); dot(0, -r - 8, 3, "#5dff9b"); }
  else if (o.k === "mouse") { const a = still ? 0 : Math.atan2(o.vy, o.vx); ctx.save(); ctx.rotate(a); ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.quadraticCurveTo(-r - 18, s * 3, -r - 34, -s * 2); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3 + 4, r + 4, 0, 0, TAU); ctx.fillStyle = OUT; ctx.fill(); ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3, r, 0, 0, TAU); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(r * 1.28, 0); ctx.lineTo(3, 0); ctx.moveTo(3, -r); ctx.lineTo(3, r); ctx.stroke(); rr(9, -4, 13, 8, 4, "#fff"); for (const q of [-1, 1]) { dot(-2, q * 10, 6.5, "#fff"); dot(0, q * 10, 3.4, OUT); } ctx.restore(); }
  else if (o.k === "tank") {
    for (const q of [-1, 1]) rr(q * 15 - 8, r * 0.8 - q * s, 16, 16, 5, OUT); box(-r * 0.78, -r * 1.05, r * 1.56, r * 2, 9, c); rr(-r * 0.78, r * 0.55, r * 1.56, r * 0.4, 8, "#5a3fd6"); eyes(0, -r * 0.35, 11, 8, lx, ly); for (let i = 0; i < 3; i++) ctx.fillRect(-14, r * 0.12 + i * 7, 28, 3);
    // the shield is a steel side panel, always held toward Carter
    const a = Math.atan2(ly, lx), k = o.block > 0 ? 10 : 0; ctx.save(); ctx.rotate(still ? 0 : a); ctx.translate(r + 9 - k, 0); box(-6, -r * 1.12, 13, r * 2.24, 6, o.block > 0 ? "#fff" : "#c3ccd9"); rr(-3, -r * 0.92, 4, r * 1.84, 2, "#eef2f7"); ctx.restore();
  } else if (o.k === "bomb") { const p = 1 + Math.sin(o.t * 9) * 0.06, hot = Math.sin(o.t * 9) > 0; ctx.save(); ctx.scale(p, p); dot(0, 0, 44, "rgba(255,60,50,.18)"); box(-9, -r * 1.25, 18, 12, 3, "#8b94a6"); box(-r * 0.8, -r, r * 1.6, r * 2.05, 12, c); rr(-r * 0.8, -r, r * 1.6, 13, 8, OUT); eyes(0, 0, 9.5, 6.5, lx, ly); ctx.fillStyle = hot ? "#ffd45e" : "#fff"; ctx.beginPath(); ctx.moveTo(4, 10); ctx.lineTo(-7, 20); ctx.lineTo(-1, 20); ctx.lineTo(-4, 28); ctx.lineTo(7, 17); ctx.lineTo(1, 17); ctx.fill(); ctx.restore(); }
  else { for (const q of [-1, 1]) rr(q * 36 - 14, r * 0.8 - q * s, 28, 22, 8, OUT); box(-r * 1.02, -r * 0.92, r * 2.04, r * 1.75, 18, c); rr(-r * 1.02, r * 0.5, r * 2.04, r * 0.33, 12, "#b0a58f"); rr(-r * 0.82, -r * 0.74, r * 1.64, r * 1.16, 16, OUT); rr(-r * 0.76, -r * 0.68, r * 1.52, r * 1.04, 13, "#4a1512"); eyes(0, -r * 0.24, 25, 14, lx, ly, "#ff8a7d"); ctx.strokeStyle = "#ff8a7d"; ctx.lineWidth = 6; ctx.lineJoin = "round"; ctx.beginPath(); for (let i = 0; i < 7; i++) ctx.lineTo((i - 3) * 11, r * (i % 2 ? 0.1 : 0.21)); ctx.stroke(); if (!still) { const w = r * 1.5; rr(-w / 2 - 3, -r * 1.25 - 3, w + 6, 15, 7, OUT); rr(-w / 2, -r * 1.25, Math.max(8, (w * o.hp) / o.max), 9, 4, "#ff5a4e"); } }
}
let shine; function disc(x, y, a, r = 27) {
  if (!shine) { shine = ctx.createConicGradient(0, 0, 0); ["#ff8fb0", "#ffd45e", "#a8ff9e", "#7ee8ff", "#a99bff", "#ffffff", "#ff8fb0", "#ffd45e", "#7ee8ff", "#ffffff", "#ff8fb0"].forEach((c, i) => shine.addColorStop(i / 10, c)); }
  ctx.save(); ctx.translate(x, y); ctx.scale(r / 27, r / 27); ctx.rotate(a); dot(0, 0, 31, OUT); ctx.fillStyle = shine; ctx.beginPath(); ctx.arc(0, 0, 27, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 21, 0, TAU); ctx.moveTo(16, 0); ctx.arc(0, 0, 16, 0, TAU); ctx.stroke(); dot(0, 0, 10, "#fff"); dot(0, 0, 5.5, OUT); ctx.restore();
}
carter.front = (c, j) => { if (!discs.some((d) => !d.ghost) && state !== "dead" && state !== "over") { const h = j.A0.hand; disc(h.x + 6, h.y - 10, T * 2, 25); } };
function heart(x, y, s, c) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, 11); ctx.bezierCurveTo(-20, -3, -9, -17, 0, -5); ctx.bezierCurveTo(9, -17, 20, -3, 0, 11); ctx.fill(); ctx.restore(); }
function drawCarter(dt) {
  const c = carter, b = Math.sin(T * 5) * 0.04; if (draw0 && draw0.p.length > 2) face = draw0.p[Math.min(4, draw0.p.length - 1)][0] < 0 ? -1 : 1; c.face = face; let t = { ...POSE.guard, l0: -0.35, k0: -0.2, l1: 0.42, k1: -0.32, lean: 0.08 + b, a0: 0.75 + b, e0: 1.35, a1: -0.5 - b, e1: 0.9 };
  if (state === "dead" || state === "over") t = { ...POSE.sad }; else if (draw0) Object.assign(t, { lean: -0.28, a0: -1.5, e0: -0.35, a1: 1.45, e1: 0.15, l0: -0.6, k0: -0.45, l1: 0.6, k1: -0.2, head: 0.2 }); else if (throwT > 0) Object.assign(t, { lean: 0.42, a0: 1.75, e0: 0.05, a1: -1.2, e1: -0.2, l0: -0.75, k0: -0.1, l1: 0.75, k1: -0.75, head: -0.2 }); else if (catchT > 0) Object.assign(t, { a0: 1.9, e0: 0.5, lean: -0.08 }); else if (discs.length) Object.assign(t, { a0: 1.35, e0: 0.8 });
  const k = 1 - Math.exp(-dt * (throwT > 0 ? 34 : 16)); for (const n of KEYS) c.rig[n] = lerp(c.rig[n], t[n] ?? 0, k); c.x = 0; c.y = 78; drawFighter(ctx, c, T, { alpha: inv > 0.1 && state === "play" && Math.sin(T * 40) > 0.2 ? 0.5 : 1 });
}
function draw(dt) {
  const s = shake * 24; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (W / 2 + rand(-s, s)) * DPR, (H / 2 + rand(-s, s)) * DPR); ctx.fillStyle = "#ffc7ae"; ctx.fillRect(-HW - 60, -HH - 60, HW * 2 + 120, HH * 2 + 120);
  ctx.lineWidth = 46; for (let i = 0; i < 9; i++) { ctx.strokeStyle = i % 2 ? "#ffbea2" : "#ffcfb9"; ctx.beginPath(); ctx.arc(0, 0, 170 + i * 92, 0, TAU); ctx.stroke(); }
  for (const o of foes) shadow(o.x, o.y + o.r + 9, o.r * 1.05); shadow(0, 82, 54);
  for (const p of drops) { const y = p.y + Math.sin(p.t * 5) * 6; ctx.globalAlpha = p.t > 7 && Math.sin(p.t * 20) > 0 ? 0.35 : 1; dot(p.x, y, 33, OUT); dot(p.x, y, 29, "#fff"); if (p.k === "heart") heart(p.x, y + 2, 1.6, "#ff5a4e"); else { disc(p.x - 8, y - 5, T * 3, 13); disc(p.x + 9, y + 6, -T * 3, 13); } ctx.globalAlpha = 1; }
  if (draw0 && draw0.p.length > 1) { const p = smooth(draw0.p), e = p[p.length - 1]; ctx.lineCap = ctx.lineJoin = "round"; for (const [w, c, dash] of [[15, "rgba(20,20,22,.9)", []], [9, "#fff", []], [9, "#ff5a4e", [16, 18]]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(dash); ctx.lineDashOffset = -T * 90; ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.stroke(); } ctx.setLineDash([]); const q = 1 - draw0.len / INK; dot(e[0], e[1], 19, OUT); dot(e[0], e[1], 15, "#fff"); ctx.fillStyle = "#ff5a4e"; ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.arc(e[0], e[1], 15, -Math.PI / 2, -Math.PI / 2 + TAU * q); ctx.fill(); }
  for (const d of discs) { ctx.lineCap = "round"; const t = d.trail; for (let i = 1; i < t.length; i++) { const q = i / t.length; ctx.globalAlpha = q * q * 0.85; ctx.strokeStyle = `hsl(${(i * 9 + T * 400) % 360} 100% 72%)`; ctx.lineWidth = 40 * q; ctx.beginPath(); ctx.moveTo(t[i - 1][0], t[i - 1][1]); ctx.lineTo(t[i][0], t[i][1]); ctx.stroke(); } ctx.globalAlpha = 1; }
  const list = foes.map((o) => [o.y + o.r, () => { ctx.save(); ctx.translate(o.x, o.y - (o.k === "mouse" ? 0 : Math.abs(Math.sin(o.t * 5.5)) * 7)); drawFoe(o); ctx.restore(); }]); list.push([72, () => drawCarter(dt)]); list.sort((a, b) => a[0] - b[0]); for (const l of list) l[1]();
  for (const p of fx) if (p.k === "half") { ctx.save(); ctx.globalAlpha = clamp(p.life * 4, 0, 1); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.rotate(p.cut); ctx.beginPath(); ctx.rect(-200, p.q < 0 ? -200 : 0, 400, 200); ctx.clip(); ctx.rotate(-p.cut); drawFoe(p.o, true); ctx.restore(); }
  for (const d of discs) disc(d.x, d.y, d.a);
  for (const p of fx) { ctx.globalAlpha = clamp(p.life * 3, 0, 1); if (p.k === "dot") dot(p.x, p.y, p.r * clamp(p.life * 4, 0.2, 1), p.c); else if (p.k === "boom") { const q = 1 - p.life / 0.4, e = Math.sqrt(q); dot(p.x, p.y, p.r * (0.3 + 0.7 * e), q < 0.3 ? "#fff" : "#ffd45e"); ctx.globalAlpha = 1 - q; ctx.strokeStyle = "#ff5a4e"; ctx.lineWidth = 34 * (1 - q) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.35 + 0.65 * e), 0, TAU); ctx.stroke(); } else if (p.k === "ring") { const q = clamp(1 - p.life / 0.35, 0, 1); ctx.strokeStyle = "#fff"; ctx.lineWidth = 26 * (1 - q) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.35 + 0.65 * Math.sqrt(q)), 0, TAU); ctx.stroke(); } else if (p.k === "pop") { ctx.font = `900 ${[34, 52, 130][p.big]}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; const dark = p.c === OUT; ctx.lineWidth = p.big > 1 ? 18 : 10; ctx.strokeStyle = dark || p.c === "#ff5a4e" ? "#fff" : OUT; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.s, p.x, p.y); } }
  ctx.globalAlpha = 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (flash > 0) { ctx.fillStyle = `rgba(255,60,50,${flash * 0.55})`; ctx.fillRect(0, 0, W, H); } if (state !== "play" && state !== "dead") return;
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50); for (let i = 0; i < 3; i++) heart(W - 26 - i * 30, 32, 1, i < hearts ? "#ff5a4e" : "rgba(20,20,22,.2)");
}
let last = performance.now(), acc = 0;
function frame(t) { const dt = clamp((t - last) / 1000, 0, 0.05); last = t; acc += dt; while (acc >= STEP) { sim(STEP); acc -= STEP; } if (hum) { const d = state === "play" && discs[0]; hum.g.gain.setTargetAtTime(d ? 0.022 : 0, ac.currentTime, 0.03); hum.o.frequency.setTargetAtTime(d ? 420 + Math.sin(T * 60) * 60 + d.n * 40 : 300, ac.currentTime, 0.02); } draw(dt); requestAnimationFrame(frame); }
resize(); requestAnimationFrame(frame);
