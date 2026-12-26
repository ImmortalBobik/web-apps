// Carter Ball — Carter runs on top of a giant trackball. It has real momentum, crushes every bug
// smaller than itself, and swells with each one until he slams it down and starts small again.
import { POSE, KEYS, drawFighter } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416", BG = "#8fd8c8";
let W = 0, H = 0, DPR = 1, Z = 1, HW = 500, HH = 430, PW = 460, PH = 330; // PW and PH are half the mousepad
function resize() { const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR; Z = Math.min(W / 640, H / 940) || 1; HW = W / Z / 2 || 500; HH = H / Z / 2 || 430; PW = Math.min(HW - 40, 590); PH = Math.min(HH - 125, 470); }

/* ---------- tuning ---------- */
const STEP = 1 / 240, R0 = 36, R1 = 86, PUSH = 1500, DRAG = 1.15, OY = 55; // OY: the pad sits a little low, leaving room for Carter's head
const KIND = { bug: { r: 19, v: 95, grow: 1.7, pts: 10, c: "#7ddc5a" }, ram: { r: 25, v: 70, grow: 2.6, pts: 30, c: "#ff5a4e" }, big: { r: 44, v: 58, grow: 4, pts: 50, c: "#9a6bff" }, pin: { r: 20, v: 0, grow: 0, pts: 20, c: "#ffc93c" } };
const BIG_AT = 54;

/* ---------- state ---------- */
let state = "menu", T = 0, time = 0, score = 0, best = 0, hearts = 3, foes = [], fx = [], splats = [], spawnT = 0, shake = 0, freeze = 0, flash = 0, inv = 0, overAt = 0, endT = 0, combo = 0, comboT = 0, slams = 0, shrink = 1, pad = { on: false, id: 0, x: 0, y: 0, tx: 0, ty: 0, touch: false }, keys = new Set(), forced = null, seen = {};
try { best = +localStorage.getItem("carter-ball-best") || 0; } catch {}
const B = { x: 0, y: 0, vx: 0, vy: 0, R: R0, show: R0, z: 0, fall: 0, slam: 0, sq: 0, run: 0 };
const dots = Array.from({ length: 46 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 46, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r, 0.1 + ((i * 7) % 5) * 0.018]; });
const carter = { kind: "carter", size: 0.86, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, headScale: 1.2 };
new ResizeObserver(resize).observe(canvas);
function place() { Object.assign(B, { x: 0, y: 0, vx: 0, vy: 0, R: R0, z: 0, fall: 0, slam: 0, sq: 0 }); }
function start() { audio(); state = "play"; time = score = combo = comboT = slams = endT = freeze = 0; hearts = 3; shrink = 1; foes = []; fx = []; splats = []; seen = {}; spawnT = 0.3; inv = 1; place(); B.show = R0; pad.on = false; $("#ui").classList.add("hide"); }
function spawn(k, x, y) {
  const f = KIND[k]; if (x === undefined) { if (k === "pin") { do { x = rand(-0.8, 0.8) * PW * shrink; y = rand(-0.8, 0.8) * PH * shrink; } while (Math.hypot(x - B.x, y - B.y) < 170); } else { const w = PW * shrink - 30, h = PH * shrink - 30; do { [x, y] = Math.random() < h / (w + h) ? [Math.random() < 0.5 ? -w : w, rand(-h, h)] : [rand(-w, w), Math.random() < 0.5 ? -h : h]; } while (Math.hypot(x - B.x, y - B.y) < 190); } }
  foes.push({ k, ...f, x, y, vx: 0, vy: 0, a: Math.atan2(-y, -x), t: rand(0, 9), born: 0, tx: 0, ty: 0, think: 0, dash: 0, wind: 0, cool: rand(0.6, 1.4), cd: 0, z: k === "pin" ? 700 : 0 });
}

/* ---------- input: push toward the pointer, or drag anywhere on a phone ---------- */
const box0 = $("#wrap"), at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / Z - HW, (e.clientY - r.top) / Z - HH - OY]; };
box0.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a")) return; const [x, y] = at(e); if (e.pointerType === "mouse") Object.assign(pad, { on: true, touch: false, tx: x, ty: y }); else if (!pad.on || !pad.touch) Object.assign(pad, { on: true, touch: true, id: e.pointerId, x, y, tx: x, ty: y }); });
box0.addEventListener("pointermove", (e) => { const [x, y] = at(e); if (e.pointerType === "mouse") Object.assign(pad, { on: true, touch: false, tx: x, ty: y }); else if (pad.on && pad.id === e.pointerId) { pad.tx = x; pad.ty = y; const dx = x - pad.x, dy = y - pad.y, d = Math.hypot(dx, dy); if (d > 90) { pad.x = x - (dx / d) * 90; pad.y = y - (dy / d) * 90; } } });
const lift = (e) => { if (pad.touch && pad.id === e.pointerId) pad.on = false; }; box0.addEventListener("pointerup", lift); box0.addEventListener("pointercancel", lift); box0.addEventListener("contextmenu", (e) => e.preventDefault());
const DIR = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
addEventListener("keydown", (e) => { if (DIR[e.code]) { keys.add(e.code); e.preventDefault(); } if ((e.code === "Space" || e.code === "Enter") && !e.repeat && (state === "menu" || (state === "over" && T - overAt > 0.4))) { e.preventDefault(); start(); } }); addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => { keys.clear(); pad.on = false; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); }; $("#sub").textContent = "roll · squash · stay on the pad";
function steer() {
  if (forced) return forced; let x = 0, y = 0; for (const k of keys) { x += DIR[k][0]; y += DIR[k][1]; } if (x || y) { const d = Math.hypot(x, y); return [x / d, y / d]; }
  if (!pad.on) return [0, 0]; x = pad.tx - (pad.touch ? pad.x : B.x); y = pad.ty - (pad.touch ? pad.y : B.y); const d = Math.hypot(x, y), full = pad.touch ? 55 : 130; return d < 8 ? [0, 0] : [(x / d) * Math.min(1, d / full), (y / d) * Math.min(1, d / full)];
}

/* ---------- sound ---------- */
let ac, noise, rumble;
function audio() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; n.loop = true; f.frequency.value = 120; g.gain.value = 0; n.connect(f).connect(g).connect(ac.destination); n.start(); rumble = { f, g }; } ac.resume(); } catch {} }
function tone(f, len, vol = 0.08, type = "square", f2, w = 0) { if (!ac || ac.state !== "running") return; const t = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t, rand(0, 0.3)); n.stop(t + len); }

/* ---------- the pad ---------- */
const off = (x, y, m = 0) => { const w = PW * shrink + m, h = PH * shrink + m, c = 70, ax = Math.abs(x), ay = Math.abs(y); return ax > w || ay > h || (ax > w - c && ay > h - c && Math.hypot(ax - w + c, ay - h + c) > c); };
const spray = (x, y, n, cols, sp = 380) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(0.25, 1) * sp; fx.push({ k: "dot", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, z: 8, vz: rand(80, 330), r: rand(4, 9), c: cols[i % cols.length], life: rand(0.35, 0.7) }); } };
const pop = (x, y, s, c = "#fff", big = 0) => fx.push({ k: "pop", x, y, vx: 0, vy: -75, s, c, big, life: 0.85 });
function squash(o, viaSlam) {
  o.dead = 1; combo++; comboT = 1.7; const pts = o.pts * Math.min(combo, 20); score += pts; pop(o.x, o.y - 62, `+${pts}`, combo > 6 ? "#ffd45e" : "#fff", combo > 6 && !viaSlam ? 1 : 0);
  splats.push({ x: o.x, y: o.y, r: o.r * 1.5, c: o.c, t: 0, a: rand(0, TAU), n: Array.from({ length: 9 }, () => rand(0.65, 1.25)) }); if (splats.length > 60) splats.shift(); spray(o.x, o.y, o.k === "big" ? 18 : 9, [o.c, "#fff", o.c]);
  if (!viaSlam) { B.R = Math.min(R1, B.R + o.grow); B.sq = 0.16; } shake = Math.max(shake, o.k === "big" ? 0.3 : 0.1); freeze = Math.max(freeze, o.k === "big" ? 0.05 : 0.018); burst(0.4, 0.13, o.k === "big" ? 700 : 1500); tone(260 * Math.pow(1.0595, Math.min(combo, 24)), 0.12, 0.08, "triangle", 520 * Math.pow(1.0595, Math.min(combo, 24)));
}
function bonk(o, power, dx, dy) { const d = Math.hypot(dx, dy) || 1; B.vx = B.vx * 0.25 + (dx / d) * power; B.vy = B.vy * 0.25 + (dy / d) * power; o.cd = 0.45; shake = Math.max(shake, 0.3); freeze = 0.045; B.sq = 0.2; burst(0.45, 0.16, 500); tone(150, 0.2, 0.12, "sine", 70); spray(o.x + (dx / d) * o.r, o.y + (dy / d) * o.r, 7, ["#fff", "#ffd45e"], 460); }
function slam() {
  slams++; shake = 0.75; freeze = 0.08; flash = 0.25; B.sq = 0.35; fx.push({ k: "ring", x: B.x, y: B.y, r: 430, life: 0.5, vx: 0, vy: 0 }); burst(0.8, 0.5, 420); tone(95, 0.6, 0.22, "sine", 32); spray(B.x, B.y, 26, ["#ff4f45", "#fff", "#ffd45e"], 900); inv = Math.max(inv, 1);
  for (const o of foes) if (Math.hypot(o.x - B.x, (o.y - B.y) * 1.15) < 390 && o.z < 60) squash(o, true); score += 200; pop(0, -PH * shrink - 5, "SLAM", "#ffd45e", 2); if (slams % 2 === 0 && hearts < 3) { hearts++; for (let i = 0; i < 3; i++) tone(520 * Math.pow(1.25, i), 0.14, 0.06, "triangle", null, 0.2 + i * 0.07); }
}
function sim(real) {
  T += real; shake = Math.max(0, shake - real); flash = Math.max(0, flash - real); if (freeze > 0) { freeze -= real; return; } const dt = real;
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === "dot") { p.z += p.vz * dt; p.vz -= 900 * dt; if (p.z < 0) { p.z = 0; p.vz *= -0.4; p.vx *= 0.6; p.vy *= 0.6; } } } fx = fx.filter((p) => p.life > 0); for (const s of splats) s.t += dt; splats = splats.filter((s) => s.t < 9); B.sq = Math.max(0, B.sq - dt); B.show = lerp(B.show, B.R, 1 - Math.exp(-dt * 12));
  if (state === "over") return; let [ax, ay] = steer();
  if (state === "menu") { const a = T * 0.9; ax = clamp((Math.sin(a) * Math.min(PW * 0.6, 300) - B.x) / 60, -1, 1); ay = clamp((Math.sin(a * 2) * 90 + 90 - B.y) / 60, -1, 1); }
  // falling off: the pad is gone, only gravity left
  if (B.fall > 0) { B.fall += dt; B.vx *= Math.exp(-dt * 6); B.vy *= Math.exp(-dt * 6); B.x += B.vx * dt; B.y += B.vy * dt; if (B.fall > 1.05) { if (hearts > 0) { place(); inv = 2; B.drop = 1; for (const o of foes) { const d = Math.hypot(o.x, o.y) || 1; if (d < 170 && o.k !== "pin") { o.x += (o.x / d) * (170 - d); o.y += (o.y / d) * (170 - d); } } foes = foes.filter((o) => o.k !== "pin" || Math.hypot(o.x, o.y) > 130); } else over(); } }
  else {
    const heavy = Math.pow(R0 / B.R, 0.45), air = B.slam > 0 ? 0.25 : 1; B.vx += ax * PUSH * heavy * air * dt; B.vy += ay * PUSH * heavy * air * dt; const q = Math.exp(-dt * DRAG * heavy); B.vx *= q; B.vy *= q; const v = Math.hypot(B.vx, B.vy), top = 760; if (v > top) { B.vx *= top / v; B.vy *= top / v; } B.x += B.vx * dt; B.y += B.vy * dt; roll(B.vx * dt, B.vy * dt); B.run += v * dt;
    if (B.drop > 0) B.drop = Math.max(0, B.drop - dt * 2.6);
    if (B.slam > 0) { B.slam += dt; const k = B.slam / 0.75; B.z = Math.sin(Math.min(1, k) * Math.PI) * 210; if (k >= 1) { B.slam = 0; B.z = 0; B.R = R0; slam(); } } else if (B.R >= R1 && state === "play") { B.slam = 0.001; tone(200, 0.6, 0.1, "sawtooth", 900); }
    if (off(B.x, B.y) && B.z < 5) { if (state === "menu") place(); else { B.fall = 0.001; hearts--; combo = 0; shake = 0.35; flash = 0.35; if (hearts <= 0) endT = 0.001; tone(620, 0.8, 0.11, "triangle", 70); const d = Math.hypot(B.vx, B.vy) || 1; if (d < 170) { B.vx *= 170 / d; B.vy *= 170 / d; } else if (d > 260) { B.vx *= 260 / d; B.vy *= 260 / d; } } }
  }
  if (state !== "play") return; time += dt; inv = Math.max(0, inv - dt); comboT -= dt; if (comboT <= 0) combo = 0; shrink = Math.max(0.7, 1 - Math.max(0, time - 20) * 0.0028);
  spawnT -= dt; if (spawnT <= 0) { const small = foes.filter((o) => o.k === "bug").length, n = (k) => foes.filter((o) => o.k === k).length, r = Math.random(); let k = "bug"; if (time > 9 && n("ram") < 1 + time / 28 && (r < 0.3 || !seen.ram)) k = "ram"; else if (time > 20 && n("big") < 1 + time / 40 && (r < 0.5 || !seen.big)) k = "big"; else if (time > 32 && n("pin") < 1 + time / 30 && (r < 0.68 || !seen.pin)) k = "pin"; seen[k] = 1; if (k !== "bug" || small < 7 + time / 15) spawn(k); spawnT = Math.max(0.24, 0.62 - time * 0.004); }
  const pace = Math.min(1.7, 1 + time * 0.006), alive = B.fall === 0;
  for (const o of foes) {
    o.t += dt; o.born += dt; o.cd = Math.max(0, o.cd - dt); const dx = B.x - o.x, dy = B.y - o.y, d = Math.hypot(dx, dy) || 1; let tx = 0, ty = 0, sp = o.v * pace;
    if (o.k === "pin") { if (o.z > 0) { if (o.born > 0.9) { o.z -= 1900 * dt; if (o.z <= 0) { o.z = 0; shake = Math.max(shake, 0.12); burst(0.3, 0.1, 900); } } } else if (o.born > 11) o.dead = 1; }
    else if (o.k === "ram") { if (o.dash > 0) { o.dash -= dt; tx = Math.cos(o.a); ty = Math.sin(o.a); sp = 640; o.vx = tx * sp; o.vy = ty * sp; if (o.dash <= 0) { o.cool = rand(0.9, 1.7); } } else if (o.wind > 0) { o.wind -= dt; sp = 0; if (o.wind > 0.18) o.a = Math.atan2(dy + B.vy * 0.18, dx + B.vx * 0.18); if (o.wind <= 0) { o.dash = 0.62; burst(0.2, 0.2, 2600, "bandpass"); } } else { o.cool -= dt; tx = dx / d; ty = dy / d; o.a = Math.atan2(dy, dx); if (d < 200) { tx *= -0.6; ty *= -0.6; } if (o.cool <= 0 && alive) { o.wind = 0.7; tone(880, 0.09, 0.05, "square"); tone(880, 0.09, 0.05, "square", null, 0.16); } } }
    else if (o.k === "big") { const scared = B.R >= BIG_AT; tx = (dx / d) * (scared ? -0.8 : 1); ty = (dy / d) * (scared ? -0.8 : 1); }
    else { o.think -= dt; if (o.think <= 0) { o.think = rand(0.6, 1.6); o.tx = rand(-0.85, 0.85) * PW * shrink; o.ty = rand(-0.85, 0.85) * PH * shrink; } const ex = o.tx - o.x, ey = o.ty - o.y, e = Math.hypot(ex, ey) || 1; tx = ex / e; ty = ey / e; if (d < 140 && alive) { tx = lerp(tx, -dx / d, 0.75); ty = lerp(ty, -dy / d, 0.75); sp *= 1.35; } }
    if (o.k !== "pin") { const w = PW * shrink - o.r, h = PH * shrink - o.r; if (o.dash <= 0) { const k = 1 - Math.exp(-dt * 7); o.vx = lerp(o.vx, tx * sp, k); o.vy = lerp(o.vy, ty * sp, k); if (o.cd <= 0) { o.x = clamp(o.x, -w, w); o.y = clamp(o.y, -h, h); } } o.x += o.vx * dt; o.y += o.vy * dt; if (o.k !== "ram") if (Math.hypot(o.vx, o.vy) > 12) o.a = Math.atan2(o.vy, o.vx);
      // anything shoved or charging over the edge is gone, and it counts
      if (off(o.x, o.y, 6)) { o.dead = 1; fx.push({ k: "drop", o: { ...o }, x: o.x, y: o.y, vx: o.vx * 0.6, vy: o.vy * 0.6, life: 0.7 }); if (o.k !== "bug") { score += o.pts; pop(clamp(o.x, -PW + 40, PW - 40), clamp(o.y, -PH + 40, PH - 40) - 30, `+${o.pts}`); tone(500, 0.35, 0.05, "triangle", 120); } } }
    if (o.dead || !alive || B.slam > 0 || o.z > 30) continue; const hit = B.R * 0.82 + o.r; if (d > hit) continue;
    if (o.k === "bug") squash(o); else if (o.k === "pin") { if (inv <= 0) { o.dead = 1; bonk(o, 430, dx, dy); combo = 0; flash = 0.3; if (B.R > R0 + 8) { pop(B.x, B.y - 170, "pop!", "#ff5a4e", 1); spray(B.x, B.y - B.R, 18, ["#ff4f45", "#fff"], 620); burst(0.5, 0.2, 3000, "highpass"); } B.R = R0; } }
    else if (o.k === "ram") { const front = (Math.cos(o.a) * dx + Math.sin(o.a) * dy) / d; if (o.dash > 0 && front > 0.35) { if (inv <= 0 && o.cd <= 0) { bonk(o, 640 * Math.pow(R0 / B.R, 0.35), Math.cos(o.a) * 2 + dx / d, Math.sin(o.a) * 2 + dy / d); o.dash = 0; o.cool = 1.4; o.vx *= -0.4; o.vy *= -0.4; } } else squash(o); }
    else if (B.R >= BIG_AT) squash(o); else if (o.cd <= 0) { const v = Math.hypot(B.vx, B.vy); bonk(o, 430, dx, dy); o.vx = (-dx / d) * (200 + v * 0.75); o.vy = (-dy / d) * (200 + v * 0.75); }
  }
  for (const o of foes) if (o.k !== "pin") for (const z of foes) if (z !== o && z.k !== "pin") { const ex = o.x - z.x, ey = o.y - z.y, e = Math.hypot(ex, ey) || 1, m = (o.r + z.r) * 0.9; if (e < m) { o.x += (ex / e) * (m - e) * 0.06; o.y += (ey / e) * (m - e) * 0.06; } }
  foes = foes.filter((o) => !o.dead);
}
function roll(dx, dy) { const d = Math.hypot(dx, dy); if (d < 1e-5) return; const a = d / B.R, c = Math.cos(a), s = Math.sin(a), ux = dx / d, uy = dy / d; for (const p of dots) { const f = p[0] * ux + p[1] * uy, z = p[2], nf = f * c + z * s, nz = z * c - f * s; p[0] += ux * (nf - f); p[1] += uy * (nf - f); p[2] = nz; } }
function over() { state = "over"; overAt = T; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-ball-best", String(best)); } catch {} } $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide"); }

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill(); }, oval = (x, y, a, b, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, a, b, 0, 0, TAU); ctx.fill(); }, rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
function drawFoe(o) {
  const r = o.r, up = Math.min(1, o.born * 4);
  if (o.k === "pin") { if (o.z > 0) { const q = clamp(o.born / 0.9, 0, 1); ctx.strokeStyle = "#ff5a4e"; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(0, 0, 14 + 44 * (1 - q), (14 + 44 * (1 - q)) * 0.7, 0, 0, TAU); ctx.stroke(); oval(0, 0, 12 * q, 8 * q, "rgba(20,20,22,.35)"); if (o.born <= 0.9) return; } else oval(0, 2, 26, 11, "rgba(20,20,22,.2)"); ctx.save(); ctx.translate(0, -o.z); if (o.born > 9.5 && Math.sin(o.t * 25) > 0) ctx.globalAlpha = 0.35; oval(0, 0, 29, 15, OUT); oval(0, -2, 25, 11, o.c); ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(0, -58); ctx.lineTo(10, -4); ctx.fill(); ctx.fillStyle = "#e8edf4"; ctx.beginPath(); ctx.moveTo(-5, -6); ctx.lineTo(0, -46); ctx.lineTo(5, -6); ctx.fill(); ctx.restore(); return; }
  const scared = o.k === "big" && B.R >= BIG_AT, wind = o.wind > 0, sh = scared || wind ? Math.sin(T * 70) * 2.5 : 0; oval(0, r * 0.45, r * 1.15, r * 0.7, "rgba(20,20,22,.17)"); ctx.save(); ctx.scale(up, up);
  if (wind) { const l = 90 + 260 * (1 - o.wind / 0.7); ctx.save(); ctx.rotate(o.a); ctx.globalAlpha = 0.5; ctx.strokeStyle = "#ff5a4e"; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.setLineDash([2, 22]); ctx.lineDashOffset = -T * 160; ctx.beginPath(); ctx.moveTo(r + 24, 0); ctx.lineTo(l, 0); ctx.stroke(); ctx.setLineDash([]); ctx.restore(); ctx.globalAlpha = 1; }
  ctx.translate(sh, 0); ctx.rotate(o.a); ctx.strokeStyle = OUT; ctx.lineCap = "round"; ctx.lineWidth = r * 0.24; const st = wind ? 0 : o.t * (o.dash > 0 ? 50 : 24); for (const s of [-1, 1]) for (let i = -1; i < 2; i++) { const sw = Math.sin(st + i * 2 + s) * r * 0.24; ctx.beginPath(); ctx.moveTo(i * r * 0.5, s * r * 0.5); ctx.lineTo(i * r * 0.62 + sw, s * r * 1.32); ctx.stroke(); }
  const c = scared ? "#d9c8ff" : wind && Math.sin(T * 45) > 0 ? "#fff" : o.c, e = r * 0.16 + 2; ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15 + 4, r * 0.88 + 4, 0, 0, TAU); ctx.fill();
  if (o.k === "ram") { rr(r * 0.85, -r * 0.52, r * 0.95, r * 1.04, 3, OUT); rr(r * 0.95, -r * 0.4, r * 0.75, r * 0.8, 2, "#dfe6ee"); rr(r * 1.25, -r * 0.27, r * 0.24, r * 0.16, 1, OUT); rr(r * 1.25, r * 0.1, r * 0.24, r * 0.16, 1, OUT); }
  ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.88, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = Math.max(3, r * 0.11); ctx.beginPath(); ctx.moveTo(-r * 1.1, 0); ctx.lineTo(r * 0.3, 0); ctx.moveTo(r * 0.32, -r * 0.8); ctx.quadraticCurveTo(r * 0.12, 0, r * 0.32, r * 0.8); ctx.stroke();
  if (o.k === "big") for (const s of [-1, 1]) { dot(-r * 0.35, s * r * 0.42, r * 0.17, "rgba(20,20,22,.3)"); dot(-r * 0.78, s * r * 0.24, r * 0.1, "rgba(20,20,22,.3)"); }
  for (const s of [-1, 1]) { dot(r * 0.68, s * r * 0.36, r * 0.29 + 2, OUT); dot(r * 0.68, s * r * 0.36, r * 0.29, "#fff"); dot(r * (scared ? 0.6 : 0.78), s * r * 0.36, e * 0.8, OUT); if (o.k !== "bug" && !scared) { ctx.lineWidth = r * 0.14; ctx.beginPath(); ctx.moveTo(r * 0.98, s * r * 0.14); ctx.lineTo(r * 0.52, s * r * 0.74); ctx.stroke(); } } ctx.restore();
}
function drawHero(dt) {
  const f = B.fall, k = f > 0 ? Math.max(0.02, 1 - f * f * 0.95) : 1, drop = B.drop ? B.drop * B.drop * 700 : 0, R = B.show * (B.slam > 0 ? 1 + Math.sin(T * 60) * 0.02 : 1), q = B.sq > 0 ? Math.sin((B.sq / 0.2) * Math.PI) * 0.1 : 0, near = f === 0 && off(B.x, B.y, -46), v = Math.hypot(B.vx, B.vy);
  if (f === 0) oval(B.x, B.y + 6, R * (0.95 - B.z / 700), R * (0.5 - B.z / 1300), "rgba(20,20,22,.24)");
  ctx.save(); ctx.translate(B.x, B.y - B.z - drop + (f > 0 ? f * f * 150 : 0)); ctx.scale(k, k); if (inv > 0.1 && state === "play" && Math.sin(T * 38) > 0.3) ctx.globalAlpha = 0.55;
  const lean = clamp(B.vx / 900, -0.3, 0.3); ctx.save(); ctx.translate(0, -R * 0.8); ctx.scale(1 + q, 1 - q);
  // the trackball: real rolling dots on a sphere
  dot(0, 0, R + 5, OUT); const g = ctx.createRadialGradient(-R * 0.35, -R * 0.45, R * 0.1, 0, 0, R * 1.05), hot = B.R > R1 - 12 && Math.sin(T * 26) > 0; g.addColorStop(0, hot ? "#fff1b8" : "#ff8a7d"); g.addColorStop(0.45, hot ? "#ffc93c" : "#ff4f45"); g.addColorStop(1, hot ? "#e8862a" : "#b8232c"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill(); ctx.save(); ctx.clip(); ctx.fillStyle = "rgba(40,6,12,.78)";
  for (const p of dots) { if (p[2] <= 0.02) continue; const px = p[0] * R, py = p[1] * R, a = Math.atan2(py, px); ctx.beginPath(); ctx.ellipse(px, py, p[3] * R * Math.max(0.12, p[2]), p[3] * R, a, 0, TAU); ctx.fill(); } ctx.restore(); ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.beginPath(); ctx.ellipse(-R * 0.42, -R * 0.5, R * 0.2, R * 0.11, -0.7, 0, TAU); ctx.fill(); ctx.restore();
  // Carter runs against the roll, and flails when the edge is close
  const c = carter; if (Math.abs(B.vx) > 60) c.face = B.vx < 0 ? -1 : 1; const ph = B.run / 26, s = Math.sin(ph), amp = clamp(v / 340, 0.12, 1), t = { ...POSE.guard, lean: 0.08 + Math.abs(lean) * 0.7, l0: s * 0.95 * amp, k0: -0.25 - Math.max(0, -Math.cos(ph)) * 1.1 * amp, l1: -s * 0.95 * amp, k1: -0.25 - Math.max(0, Math.cos(ph)) * 1.1 * amp, a0: -s * 1.1 * amp + 0.2, e0: 1.1, a1: s * 1.1 * amp + 0.2, e1: 1.1 };
  if (f > 0 || state === "over") Object.assign(t, { a0: 2.7 + Math.sin(T * 30) * 0.4, e0: 0.2, a1: -2.7 + Math.cos(T * 30) * 0.4, e1: -0.2, l0: 0.7, l1: -0.6, lean: -0.2 }); else if (B.slam > 0) Object.assign(t, { a0: 2.7, e0: 0.2, a1: -2.7, e1: -0.2, l0: 0.9, k0: -1.4, l1: -0.4, k1: -1.4 }); else if (near) Object.assign(t, { a0: 1.7 + Math.sin(T * 26) * 0.9, e0: 0.2, a1: -1.7 + Math.cos(T * 26) * 0.9, e1: -0.2, lean: Math.sin(T * 17) * 0.25 });
  const kk = 1 - Math.exp(-dt * 26); for (const n of KEYS) c.rig[n] = lerp(c.rig[n], t[n] ?? 0, kk); c.x = 0; c.y = -R * 1.76 - Math.abs(s) * 5 * amp + q * R * 1.8; drawFighter(ctx, c, T, { alpha: ctx.globalAlpha }); ctx.restore();
}
let menuY = 95, panX = 0, panY = 0; function draw(dt) {
  const over1 = B.fall > 0 && state === "play", pk = 1 - Math.exp(-dt * 9), ex = HW - 115; panX = lerp(panX, over1 ? B.x - clamp(B.x, -ex, ex) : 0, pk); panY = lerp(panY, over1 ? B.y - clamp(B.y, -HH + 200, HH - 230) : 0, pk);
  menuY = lerp(menuY, state === "menu" || state === "over" ? 95 : 0, 1 - Math.exp(-dt * 7));
  const s = shake * 26; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (W / 2 - panX * Z + rand(-s, s)) * DPR, (H / 2 + (OY + menuY - panY) * Z + rand(-s, s)) * DPR); ctx.fillStyle = BG; ctx.fillRect(-HW - 260, -HH - 360, HW * 2 + 520, HH * 2 + 720); const w = PW * shrink, h = PH * shrink, behind = B.fall > 0 && B.y < -h + 5;
  if (behind) drawHero(dt); rr(-w - 5, -h - 5, w * 2 + 10, h * 2 + 45, 75, OUT); rr(-w, -h + 24, w * 2, h * 2 + 11, 70, "#e07b52"); rr(-w, -h, w * 2, h * 2, 70, "#fff3dc"); const near = B.fall === 0 && state === "play" && off(B.x, B.y, -75); ctx.strokeStyle = near && Math.sin(T * 24) > 0 ? "#ff5a4e" : "#f3c98f"; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.setLineDash([16, 15]); ctx.beginPath(); ctx.roundRect(-w + 17, -h + 17, w * 2 - 34, h * 2 - 34, 55); ctx.stroke(); ctx.setLineDash([]);
  for (const p of splats) { ctx.globalAlpha = clamp((9 - p.t) / 4, 0, 1) * 0.5; ctx.fillStyle = p.c; const e = Math.min(1, p.t * 12) * p.r; ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = p.a + (i / 9) * TAU; ctx.lineTo(p.x + Math.cos(a) * e * p.n[i], p.y + Math.sin(a) * e * p.n[i] * 0.72); } ctx.closePath(); ctx.fill(); } ctx.globalAlpha = 1;
  for (const p of fx) if (p.k === "ring") { const q = 1 - p.life / 0.5; ctx.strokeStyle = "#ff4f45"; ctx.globalAlpha = 1 - q; ctx.lineWidth = 60 * (1 - q) + 2; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * Math.sqrt(q), p.r * Math.sqrt(q) * 0.87, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; } else if (p.k === "drop") { const q = p.life / 0.7; ctx.save(); ctx.translate(p.x, p.y + (1 - q) * 60); ctx.scale(q, q); drawFoe(p.o); ctx.restore(); }
  const list = foes.map((o) => [o.y, () => { ctx.save(); ctx.translate(o.x, o.y); drawFoe(o); ctx.restore(); }]); if (!behind && state !== "over") list.push([B.y + 4, () => drawHero(dt)]); if (state === "over") list.push([120, () => { const c = carter, k = 1 - Math.exp(-dt * 14), up = Math.min(1, (T - overAt) * 4); for (const n of KEYS) c.rig[n] = lerp(c.rig[n], POSE.sad[n] ?? 0, k); oval(0, 122, 46, 15, "rgba(20,20,22,.2)"); ctx.save(); ctx.translate(0, 120 - (1 - up) * 260); ctx.scale(1.35, 1.35); c.x = c.y = 0; drawFighter(ctx, c, T, { alpha: 1 }); ctx.restore(); }]); list.sort((a, b) => a[0] - b[0]); for (const l of list) l[1]();
  for (const p of fx) { ctx.globalAlpha = clamp(p.life * 3, 0, 1); if (p.k === "dot") dot(p.x, p.y - p.z, p.r * clamp(p.life * 4, 0.2, 1), p.c); else if (p.k === "pop") { ctx.font = `900 ${[32, 50, 100][p.big]}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = p.big > 1 ? 18 : 10; ctx.strokeStyle = OUT; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.s, p.x, p.y); } } ctx.globalAlpha = 1;
  if (pad.on && pad.touch && state === "play") { dot(pad.x, pad.y, 62, "rgba(20,20,22,.1)"); const dx = pad.tx - pad.x, dy = pad.ty - pad.y, d = Math.max(1, Math.hypot(dx, dy) / 55); dot(pad.x + dx / d, pad.y + dy / d, 26, "rgba(20,20,22,.22)"); }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (flash > 0) { ctx.fillStyle = `rgba(255,${B.fall > 0 ? 70 : 240},${B.fall > 0 ? 60 : 220},${flash * 0.8})`; ctx.fillRect(0, 0, W, H); } if (state !== "play") return;
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50); const g = clamp((B.show - R0) / (R1 - R0), 0, 1); rr(W / 2 - 63, 63, 126, 14, 7, OUT); rr(W / 2 - 60, 66, Math.max(8, 120 * g), 8, 4, "#ff5a4e");
  for (let i = 0; i < 3; i++) { ctx.save(); ctx.translate(W - 26 - i * 30, 32); ctx.fillStyle = i < hearts ? "#ff5a4e" : "rgba(20,20,22,.2)"; ctx.beginPath(); ctx.moveTo(0, 11); ctx.bezierCurveTo(-20, -3, -9, -17, 0, -5); ctx.bezierCurveTo(9, -17, 20, -3, 0, 11); ctx.fill(); ctx.restore(); }
}
let last = performance.now(), acc = 0;
function frame(t) { const dt = clamp((t - last) / 1000, 0, 0.05); last = t; acc += dt; while (acc >= STEP) { sim(STEP); acc -= STEP; } if (rumble) { const v = state === "play" && B.fall === 0 && B.z < 5 ? Math.hypot(B.vx, B.vy) : 0; rumble.g.gain.setTargetAtTime(Math.min(0.22, v / 2600), ac.currentTime, 0.05); rumble.f.frequency.setTargetAtTime(90 + v * 0.35, ac.currentTime, 0.05); } draw(dt); requestAnimationFrame(frame); }
resize(); requestAnimationFrame(frame);
