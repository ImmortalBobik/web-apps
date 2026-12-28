// Carter Laser — rogue optical mice fire lasers at Carter. He holds a PC's glass side panel like a
// mirror: a beam that hits it bounces off at a true mirror angle and burns whatever it sweeps across.
// A mouse shrugs off its own colour, so its beam has to be turned on the others.
import { POSE, KEYS, drawFighter } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2, OUT = "#141416", BG = "#2d2b5c";
let W = 0, H = 0, DPR = 1, Z = 1, HW = 500, HH = 430; // Carter stands at 0,0; HW and HH are half the floor
function resize() { const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR; Z = Math.min(W / 700, H / 900) || 1; HW = W / Z / 2 || 500; HH = H / Z / 2 || 430; }

/* ---------- tuning ---------- */
const STEP = 1 / 240, PR = 92, PH = 142, FAR = 2200; // the panel: distance from Carter, half its width
const FOE = { mouse: { r: 34, hp: 0.3, v: 0 }, bug: { r: 25, hp: 0.035, v: 66, c: "#7dff8a" }, dart: { r: 20, hp: 0.02, v: 128, c: "#ffd45e" }, tank: { r: 36, hp: 0.42, v: 44, c: "#b9c3d6" }, bomb: { r: 28, hp: 0.05, v: 50, c: "#ff5a4e" }, boss: { r: 74, hp: 3, v: 0, c: "#f4f1ea" } };
const LASER = ["#ff4d6a", "#3ddcff", "#ffb52e", "#c77dff", "#4dff9d"];

/* ---------- state ---------- */
let state = "menu", T = 0, age = 0, score = 0, best = 0, hearts = 3, foes = [], fx = [], drops = [], beams = [], shake = 0, freeze = 0, flash = 0, inv = 0, endT = 0, overAt = 0, aim = -1, want = -1, bugT = 0, mouseT = 0, fireT = 0, bossT = 45, dropT = 14, hue = 0, face = 1, kick = 0, turn = 0;
try { best = +localStorage.getItem("carter-laser-best") || 0; } catch {}
const carter = { kind: "carter", size: 1.14, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, headScale: 1.12 };
new ResizeObserver(resize).observe(canvas);
function reset() { score = age = 0; hearts = 3; foes = []; fx = []; drops = []; beams = []; bugT = 0.8; mouseT = 0; fireT = 0.5; bossT = 45; dropT = 9; inv = endT = freeze = 0; }
function start() { audio(); reset(); state = "play"; $("#ui").classList.add("hide"); }

/* ---------- input: point the panel ---------- */
const box0 = $("#wrap"), point = (e) => { const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / Z - HW, y = (e.clientY - r.top) / Z - HH; if (state === "play" && Math.hypot(x, y) > 14) want = Math.atan2(y, x); };
box0.addEventListener("pointerdown", (e) => { if (!e.target.closest("button,a")) point(e); }); addEventListener("pointermove", point); box0.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("keydown", (e) => { if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat && (state === "menu" || (state === "over" && T - overAt > 0.4))) start(); } const d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code]; if (d) { turn = d; e.preventDefault(); } });
addEventListener("keyup", (e) => { const d = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code]; if (d === turn) turn = 0; }); addEventListener("blur", () => { turn = 0; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); }; $("#sub").textContent = "turn the glass · bounce the lasers";

/* ---------- sound ---------- */
let ac, noise, hum;
function audio() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = "sawtooth"; o.frequency.value = 110; f.type = "lowpass"; f.frequency.value = 900; g.gain.value = 0; o.connect(f).connect(g).connect(ac.destination); o.start(); hum = { o, g }; } ac.resume(); } catch {} }
function tone(f, len, vol = 0.08, type = "square", f2, w = 0) { if (!ac || ac.state !== "running" || state === "menu") return; const t = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running" || state === "menu") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t, rand(0, 0.3)); n.stop(t + len); }

/* ---------- light ---------- */
// follow one laser: from the mouse to the panel, off the panel, and through a prism if one is in the way
function trace(o, a = aim) {
  const nx = Math.cos(a), ny = Math.sin(a), d = Math.hypot(o.x, o.y) || 1, dx = -o.x / d, dy = -o.y / d, dn = dx * nx + dy * ny, sx = o.x + dx * o.r, sy = o.y + dy * o.r;
  if (dn < -0.05) {
    const t = (PR - (sx * nx + sy * ny)) / dn, hx = sx + dx * t, hy = sy + dy * t, side = hx * -ny + hy * nx;
    if (t > 0 && Math.abs(side) < PH) {
      const rx = dx - 2 * dn * nx, ry = dy - 2 * dn * ny, segs = [[sx, sy, hx, hy, 0]]; let len = FAR, prism = null;
      for (const p of drops) if (p.k === "prism") { const q = (p.x - hx) * rx + (p.y - hy) * ry; if (q > 0 && q < len && Math.abs((p.x - hx) * ry - (p.y - hy) * rx) < 36) { len = q; prism = p; } }
      segs.push([hx, hy, hx + rx * len, hy + ry * len, 1]);
      if (prism) { const w = Math.atan2(ry, rx); for (let i = -3; i <= 3; i++) segs.push([prism.x, prism.y, prism.x + Math.cos(w + i * 0.2) * FAR, prism.y + Math.sin(w + i * 0.2) * FAR, 2, i + 3]); }
      return { segs, ok: true, hx, hy, prism, w: Math.atan2(ry, rx) };
    }
  }
  return { segs: [[sx, sy, dx * 34, dy * 34, 0]], ok: false, hx: 0, hy: 0 };
}
const near = (s, o) => { const dx = s[2] - s[0], dy = s[3] - s[1], q = clamp(((o.x - s[0]) * dx + (o.y - s[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(s[0] + dx * q - o.x, s[1] + dy * q - o.y); };
// the player of the title screen: tries a fan of angles and picks the one that burns the most
function autoAim() { const o = beams[0]?.o || foes.find((z) => z.mode === "charge"); if (!o) return; const s = Math.atan2(o.y, o.x); let top = -1; for (let i = -16; i <= 16; i++) { const a = s + i * 0.05, t = trace(o, a); if (!t.ok) continue; let v = 0.4 - Math.abs(wrap(a - want)) * 0.2; for (const z of foes) if (z !== o && Math.abs(z.x) < HW && Math.abs(z.y) < HH && t.segs.some((g) => g[4] && near(g, z) < z.r)) v += z.k === "mouse" ? 0.8 : 1; if (v > top) { top = v; want = a; } } }

/* ---------- the fight ---------- */
const sparks = (x, y, n, cols, sp = 420) => { for (let i = 0; i < n && fx.length < 260; i++) { const a = rand(0, TAU), v = rand(0.2, 1) * sp; fx.push({ k: "dot", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(3, 8), c: cols[i % cols.length], life: rand(0.3, 0.6), drag: 4 }); } };
function addFoe(k) {
  const f = FOE[k], q = f.r + 24, o = { k, ...f, max: f.hp, vx: 0, vy: 0, t: rand(0, 9), hit: 0, own: 0, mode: "in" };
  if (k === "mouse" || k === "boss") { const used = foes.filter((z) => z.lc).map((z) => z.lc); o.lc = LASER.find((c) => !used.includes(c)) || LASER[0]; let a = rand(0, TAU); for (let i = 0; i < 12 && foes.some((z) => z.lc && Math.abs(wrap(z.a - a)) < 0.75); i++) a = rand(0, TAU); o.a = a; o.dir = Math.random() < 0.5 ? -1 : 1; o.far = 1.5; if (k === "boss") { o.hp = o.max = f.hp + Math.floor(age / 45) - 1; o.a = Math.random() < 0.5 ? 0.2 : Math.PI - 0.2; } place(o); }
  else [o.x, o.y] = Math.random() < HH / (HW + HH) ? [(Math.random() < 0.5 ? -1 : 1) * (HW + q), rand(-HH, HH)] : [rand(-HW, HW), (Math.random() < 0.5 ? -1 : 1) * (HH + q)];
  foes.push(o); return o;
}
const place = (o) => { const m = o.r + 18; o.x = Math.cos(o.a) * Math.min(HW - m, 560) * o.far; o.y = Math.sin(o.a) * (HH - m - 14) * o.far; };
function kill(o, w, b) {
  o.dead = 1; for (const q of [-1, 1]) fx.push({ k: "half", o: { ...o, hit: 0 }, x: o.x, y: o.y, vx: Math.cos(w) * 120 - Math.sin(w) * q * 190, vy: Math.sin(w) * 120 + Math.cos(w) * q * 190, a: 0, va: q * rand(2, 5), cut: w, q, drag: 2.4, life: 0.7, c: b ? b.o.lc : "#fff" });
  const n = b ? ++b.n : 1, pts = 10 * Math.min(n, 10) * (o.k === "boss" ? 10 : o.k === "mouse" ? 3 : 1); score += pts; fx.push({ k: "pop", x: o.x, y: o.y - o.r - 14, vx: 0, vy: -80, s: `+${pts}`, big: n > 3 ? 1 : 0, c: n > 3 ? "#ffd45e" : "#fff", life: 0.75 }); sparks(o.x, o.y, 9, [o.lc || o.c, "#fff"], 480); shake = Math.max(shake, 0.1 + Math.min(n, 7) * 0.025); freeze = Math.max(freeze, o.lc ? 0.05 : 0.014); burst(0.35, 0.14, 1600); const f = 330 * Math.pow(1.122, Math.min(n, 15)); tone(f, 0.16, 0.08, "triangle", f * 2);
  if (o.k === "boss") { shake = 0.8; freeze = 0.14; fx.push({ k: "ring", x: o.x, y: o.y, vx: 0, vy: 0, r: 320, life: 0.35 }); drops.push({ k: "heart", x: o.x * 0.8, y: o.y * 0.8, t: 0 }); } if (o.k === "mouse") fx.push({ k: "ring", x: o.x, y: o.y, vx: 0, vy: 0, r: 130, life: 0.35 });
}
function explode(o, b) {
  o.dead = 1; shake = 0.5; freeze = 0.05; fx.push({ k: "boom", x: o.x, y: o.y, vx: 0, vy: 0, r: 180, life: 0.4 }); sparks(o.x, o.y, 20, ["#ff5a4e", "#ffd45e", "#fff"], 760); burst(0.7, 0.45, 520); tone(120, 0.45, 0.16, "sine", 35); if (b) score += 10 * Math.min(++b.n, 10);
  for (const z of foes) if (!z.dead && z !== o && Math.hypot(z.x - o.x, z.y - o.y) < 165 + z.r) { if (z.k === "bomb") explode(z, b); else { z.hp -= 0.6; z.hit = 0.14; if (z.hp <= 0) kill(z, Math.atan2(z.y - o.y, z.x - o.x), b); } } if (Math.hypot(o.x, o.y) < 150) hurt();
}
function hurt() { if (inv > 0 || state !== "play") return; hearts--; inv = 1.5; shake = 0.55; flash = 0.5; freeze = 0.07; burst(0.45, 0.35, 700); tone(220, 0.4, 0.12, "sawtooth", 60); sparks(0, 0, 16, ["#ff5a4e", "#fff"], 500); fx.push({ k: "ring", x: 0, y: 0, vx: 0, vy: 0, r: 300, life: 0.35 }); for (const o of foes) { const d = Math.hypot(o.x, o.y) || 1; if (d < 230 && !o.lc) { o.dead = 1; sparks(o.x, o.y, 6, [o.c, "#fff"]); } else if (d < 420 && !o.lc) { o.vx = (o.x / d) * 800; o.vy = (o.y / d) * 800; } } if (hearts <= 0) { state = "dead"; endT = 0; } }
function shine(dt) {
  for (const b of beams) {
    b.t += dt; const o = b.o; if (o.dead || b.t > b.len) { b.done = 1; if (!o.dead) { o.mode = "roam"; o.rest = rand(0.5, 1.2); } if (b.n > 3) fx.push({ k: "pop", x: 0, y: -150, vx: 0, vy: -50, s: `×${b.n}`, big: 1, c: b.o.lc, life: 0.9 }); continue; }
    const t = (b.path = trace(o)); if (!t.ok) { b.miss = (b.miss || 0) + dt; if (b.miss > 0.26 && state === "play" && inv <= 0) { hurt(); b.t = Math.max(b.t, b.len - 0.08); } } else { b.miss = 0; kick = 1; if (Math.random() < dt * 60) { const w = t.w + rand(-0.9, 0.9), v = rand(150, 480); fx.push({ k: "dot", x: t.hx, y: t.hy, vx: Math.cos(w) * v, vy: Math.sin(w) * v, r: rand(2, 5), c: Math.random() < 0.5 ? "#fff" : o.lc, life: rand(0.15, 0.4), drag: 3 }); } }
    for (const z of foes) if (!z.dead) { const g = t.segs.find((s) => near(s, z) < z.r + 7); if (!g) continue; if (z === o) { if (g[4]) z.own = 0.12; continue; } if (Math.abs(z.x) > HW + 10 || Math.abs(z.y) > HH + 10) continue; z.hp -= dt; z.hit = 0.05; z.burn = 1; const w = Math.atan2(g[3] - g[1], g[2] - g[0]); if (Math.random() < dt * 50) sparks(z.x, z.y, 1, ["#fff", o.lc], 420); if (z.hp <= 0) { if (z.k === "bomb") explode(z, b); else kill(z, w, b); } }
    for (const p of drops) if (p.k === "heart" && !p.got && t.segs.some((s) => s[4] && near(s, p) < 42)) { p.got = 1; hearts = Math.min(3, hearts + 1); fx.push({ k: "ring", x: p.x, y: p.y, vx: 0, vy: 0, r: 120, life: 0.35 }); for (let i = 0; i < 4; i++) tone(520 * Math.pow(1.25, i), 0.13, 0.06, "triangle", null, i * 0.06); }
    if (t.prism && !t.prism.lit) { t.prism.lit = 1; t.prism.t = Math.max(t.prism.t, 7); for (let i = 0; i < 5; i++) tone(600 * Math.pow(1.19, i), 0.16, 0.05, "triangle", null, i * 0.045); }
  }
  beams = beams.filter((b) => !b.done);
}
function spawn(dt) {
  const hard = age / 60, mice = foes.filter((o) => o.lc), boss = mice.find((o) => o.k === "boss"), room = Math.min(5, 2 + Math.floor(age / 28)), cap = age < 30 ? 1 : age < 85 ? 2 : 3;
  mouseT -= dt; if (mice.length < room && mouseT <= 0) { addFoe("mouse"); mouseT = mice.length < 2 ? 0.3 : 1.6; }
  bossT -= dt; if (bossT <= 0 && !boss) { addFoe("boss"); bossT = 45; tone(90, 0.7, 0.14, "sawtooth", 55); }
  bugT -= dt; if (bugT <= 0 && foes.length < 34) { const r = Math.random(); addFoe(age > 14 && r < 0.14 ? "bomb" : age > 22 && r < 0.32 ? "tank" : age > 9 && r < 0.52 ? "dart" : "bug"); bugT = Math.max(0.24, 1.6 / (1 + hard * 1.1)) * rand(0.7, 1.3); }
  dropT -= dt; if (dropT <= 0) { const a = rand(0, TAU); drops.push({ k: hearts < 3 && Math.random() < 0.5 ? "heart" : "prism", x: Math.cos(a) * Math.min(HW * 0.62, 330), y: Math.sin(a) * HH * 0.55, t: 0 }); dropT = rand(10, 14); }
  // a new laser may only start where one panel can still cover all of them
  fireT -= dt; const live = foes.filter((o) => o.mode === "charge" || o.mode === "fire"); if (fireT <= 0 && live.length < cap) { const ready = mice.filter((o) => o.mode === "roam" && o.rest <= 0 && live.every((z) => Math.abs(wrap(Math.atan2(z.y, z.x) - Math.atan2(o.y, o.x))) < 1.15)); if (ready.length) { const o = ready[Math.floor(Math.random() * ready.length)]; o.mode = "charge"; o.ch = 0; o.need = Math.max(0.65, 1.35 - hard * 0.28); tone(300, o.need, 0.035, "sawtooth", 1300); fireT = live.length ? 0.6 : 0.3; } }
}
function sim(real) {
  T += real; shake = Math.max(0, shake - real); flash = Math.max(0, flash - real); if (freeze > 0) { freeze -= real; return; } const dt = real * (state === "dead" ? 0.35 : 1); hue += dt * 140; kick = Math.max(0, kick - dt * 8);
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.drag) { const q = Math.exp(-dt * p.drag); p.vx *= q; p.vy *= q; } if (p.va) p.a += p.va * dt; } fx = fx.filter((p) => p.life > 0);
  if (state === "dead") { endT += real; if (endT > 1.1) over(); } if (state === "over") return; if (state === "menu") { age = Math.min(age + dt, 21); autoAim(); }
  if (state !== "dead") { if (state === "play") age += dt; if (turn) want = wrap(want + turn * dt * 4.2); aim += wrap(want - aim) * (1 - Math.exp(-dt * (state === "menu" ? 9 : 24))); inv = Math.max(0, inv - dt); spawn(dt); shine(dt); }
  const pace = Math.min(1.9, 0.9 + age / 150), nx = Math.cos(aim), ny = Math.sin(aim);
  for (const o of foes) {
    o.t += dt; o.hit = Math.max(0, o.hit - dt); o.own = Math.max(0, o.own - dt); const d = Math.hypot(o.x, o.y) || 1;
    if (o.lc) {
      o.far = lerp(o.far, 1, 1 - Math.exp(-dt * 3)); if (o.mode === "in" && o.far < 1.04) { o.mode = "roam"; o.rest = rand(0, 0.5); } if (o.mode === "roam") o.rest -= dt; let sp = { in: 0, roam: 0.42, charge: 0.05, fire: 0.13 }[o.mode] * (o.k === "boss" ? 0.6 : 1); if (o.burn) { sp *= 0.3; o.burn = 0; } o.a += o.dir * sp * dt; for (const z of foes) if (z !== o && z.lc) { const q = wrap(o.a - z.a); if (Math.abs(q) < 0.55) { o.dir = q < 0 ? -1 : 1; if (o.mode === "roam") o.a += o.dir * dt * 0.4; } } place(o);
      if (o.mode === "charge" && (o.ch += dt) >= o.need) { o.mode = "fire"; beams.push({ o, t: 0, n: 0, len: (o.k === "boss" ? 3 : 2.3) + Math.min(0.6, age / 120), path: trace(o) }); shake = Math.max(shake, 0.14); burst(0.25, 0.2, 3000, "bandpass"); tone(900, 0.25, 0.07, "sawtooth", 180); }
      continue;
    }
    let ax = -o.x / d, ay = -o.y / d; if (o.k === "dart") { const s = Math.sin(o.t * 2.6) * 1.1; [ax, ay] = [ax - ay * s, ay + ax * s]; } const k = 1 - Math.exp(-dt * 5), v = o.v * pace * (o.burn ? 0.35 : 1); o.burn = 0; o.vx = lerp(o.vx, ax * v, k); o.vy = lerp(o.vy, ay * v, k);
    for (const z of foes) if (z !== o && !z.lc) { const ex = o.x - z.x, ey = o.y - z.y, e = Math.hypot(ex, ey) || 1, m = (o.r + z.r) * 0.95; if (e < m) { o.x += (ex / e) * (m - e) * 0.1; o.y += (ey / e) * (m - e) * 0.1; } } o.x += o.vx * dt; o.y += o.vy * dt;
    // the glass itself only shoves things back
    const f = o.x * nx + o.y * ny, s = o.x * -ny + o.y * nx; if (f > PR - 34 && f < PR + o.r + 8 && Math.abs(s) < PH + o.r * 0.4 && state !== "dead") { const u = o.k === "tank" ? 170 : 330; if (o.vx * nx + o.vy * ny < 60) { tone(180, 0.07, 0.05, "square", 120); kick = 1; } o.x += nx * (PR + o.r + 8 - f); o.y += ny * (PR + o.r + 8 - f); o.vx = nx * u; o.vy = ny * u; }
    if (!o.dead && d < 56 + o.r * 0.5 && state === "play") { if (o.k === "bomb") explode(o); else if (inv <= 0) { hurt(); o.dead = 1; sparks(o.x, o.y, 10, [o.c, OUT]); } } if (state === "menu" && d < 90) o.dead = 1;
  }
  foes = foes.filter((o) => !o.dead); drops = drops.filter((p) => (p.t += dt) < 11 && !p.got);
}
function over() { state = "over"; overAt = T; beams = []; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-laser-best", String(best)); } catch {} } $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide"); }

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }, rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }, box = (x, y, w, h, r, c) => { rr(x - 4, y - 4, w + 8, h + 8, r + 3, OUT); rr(x, y, w, h, r, c); }, shadow = (x, y, w) => { ctx.fillStyle = "rgba(10,8,40,.35)"; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.3, 0, 0, TAU); ctx.fill(); };
const eyes = (x, y, g, r, lx, ly, c = "#fff") => { ctx.strokeStyle = OUT; ctx.lineCap = "round"; for (const s of [-1, 1]) { dot(x + s * g, y, r + 2, OUT); dot(x + s * g, y, r, c); dot(x + s * g + lx * r * 0.4, y + ly * r * 0.4, r * 0.48, OUT); ctx.lineWidth = r * 0.5; ctx.beginPath(); ctx.moveTo(x + s * (g + r * 1.1), y - r * 1.6); ctx.lineTo(x + s * (g - r * 1.1), y - r * 0.75); ctx.stroke(); } };
function glow(x, y, r, c, a = 1) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, "transparent"); ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha *= a; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); }
function drawFoe(o, still) {
  const r = o.r, c = o.hit > 0 ? "#fff" : o.c, d = Math.hypot(o.x, o.y) || 1, lx = -o.x / d, ly = -o.y / d, s = Math.sin(o.t * 11) * 5;
  if (o.k === "mouse") {
    // seen from above, nose and laser pointed at Carter
    const q = o.mode === "charge" ? o.ch / o.need : o.mode === "fire" ? 1 : 0, j = q ? rand(-2, 2) * q : 0; ctx.save(); ctx.rotate(Math.atan2(ly, lx)); ctx.translate(j - (o.mode === "fire" ? 5 : 0), j); ctx.strokeStyle = OUT; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.bezierCurveTo(-r - 24, s * 4, -r - 40, -s * 4, -r - 72, s * 2); ctx.stroke();
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.32 + 4, r * 0.95 + 4, 0, 0, TAU); ctx.fill(); ctx.fillStyle = o.hit > 0 ? "#fff" : "#f0eefc"; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.32, r * 0.95, 0, 0, TAU); ctx.fill(); ctx.fillStyle = o.lc; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.32, r * 0.95, 0, Math.PI / 2 + 0.35, Math.PI * 1.5 - 0.35); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(r * 1.3, 0); ctx.lineTo(4, 0); ctx.stroke(); for (const z of [-1, 1]) { dot(4, z * 14, 10, OUT); dot(4, z * 14, 8, "#fff"); dot(7, z * 14, 4, OUT); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(14, z * 4); ctx.lineTo(8, z * 25); ctx.stroke(); } dot(r * 1.2, 0, 11, OUT); dot(r * 1.2, 0, 8, o.lc); dot(r * 1.2, 0, 3 + q * 4, "#fff"); if (q) glow(r * 1.2, 0, 30 + q * 50, o.lc, 0.4 + q * 0.6); ctx.restore();
  } else if (o.k === "bug") { ctx.save(); ctx.rotate(still ? 0 : Math.sin(o.t * 6) * 0.2); for (let i = 0; i < 8; i++) { ctx.rotate(TAU / 8); rr(-4, r - 4, 8, 15, 4, OUT); dot(0, r + 11, 7, OUT); dot(0, r + 11, 4.5, c); } ctx.restore(); dot(0, 0, r + 4, OUT); dot(0, 0, r, c); dot(-8, r * 0.55, 4, "#4fd65e"); dot(11, r * 0.4, 3, "#4fd65e"); eyes(0, -2, 9.5, 7.5, lx, ly); }
  else if (o.k === "dart") { // a USB stick, plug first
    ctx.save(); ctx.rotate(Math.atan2(o.vy, o.vx) + s * 0.03); box(r * 0.7, -8, 16, 16, 2, "#d6deea"); rr(r * 0.7 + 7, -5, 5, 3, 1, OUT); rr(r * 0.7 + 7, 2, 5, 3, 1, OUT); box(-r * 1.2, -r * 0.65, r * 1.95, r * 1.3, 8, c); for (const z of [-1, 1]) { dot(1, z * 6, 5.4, "#fff"); dot(3, z * 6, 2.8, OUT); } ctx.restore(); }
  else if (o.k === "tank") { for (const q of [-1, 1]) rr(q * 16 - 8, r * 0.8 - q * s, 16, 16, 5, OUT); box(-r, -r, r * 2, r * 1.95, 6, c); ctx.fillStyle = OUT; for (let i = 0; i < 5; i++) ctx.fillRect(-r + 7 + i * 13.5, r * 0.32, 5, r * 0.52); const q = 1 - o.hp / o.max; rr(-r, -r, r * 2, 9, 4, q > 0 ? "#ff8a4e" : "#dfe6f2"); eyes(0, -r * 0.2, 13, 9, lx, ly); }
  else if (o.k === "bomb") { const p = 1 + Math.sin(o.t * 9) * 0.06; ctx.save(); ctx.scale(p, p); glow(0, 0, 62, "#ff5a4e", 0.5); box(-9, -r * 1.25, 18, 12, 3, "#8b94a6"); box(-r * 0.8, -r, r * 1.6, r * 2.05, 12, c); rr(-r * 0.8, -r, r * 1.6, 13, 8, OUT); eyes(0, 0, 9.5, 6.5, lx, ly); ctx.fillStyle = Math.sin(o.t * 9) > 0 ? "#ffd45e" : "#fff"; ctx.beginPath(); ctx.moveTo(4, 10); ctx.lineTo(-7, 20); ctx.lineTo(-1, 20); ctx.lineTo(-4, 28); ctx.lineTo(7, 17); ctx.lineTo(1, 17); ctx.fill(); ctx.restore(); }
  else { const q = o.mode === "charge" ? o.ch / o.need : o.mode === "fire" ? 1 : 0; box(-r * 0.4, r * 0.8, r * 0.8, 20, 6, "#8b94a6"); dot(0, 0, r + 5, OUT); dot(0, 0, r, c); dot(lx * 8, ly * 8, r * 0.74, OUT); dot(lx * 12, ly * 12, r * 0.56, o.lc); dot(lx * 16, ly * 16, r * (0.3 + q * 0.12), q ? "#fff" : OUT); dot(lx * 12 - 14, ly * 12 - 16, 8, "#fff"); if (q) glow(lx * 14, ly * 14, 90 + q * 60, o.lc, q); ctx.strokeStyle = OUT; ctx.lineWidth = 10; ctx.lineCap = "round"; for (const z of [-1, 1]) { ctx.beginPath(); ctx.moveTo(z * r * 0.8, -r * 0.85); ctx.lineTo(z * r * 0.18, -r * 0.55); ctx.stroke(); } }
  if (!still && o.own > 0) { ctx.strokeStyle = o.lc; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, r * 1.55, 0, TAU); ctx.stroke(); ctx.globalAlpha = 0.25; dot(0, 0, r * 1.55, o.lc); ctx.globalAlpha = 1; }
  if (!still && o.lc && (o.k === "boss" || o.hp < o.max)) { const w = r * 1.6, y = o.y < 0 ? r * 1.4 + 8 : -r * 1.4 - 12; rr(-w / 2 - 3, y - 3, w + 6, 13, 6, OUT); rr(-w / 2, y, Math.max(6, (w * o.hp) / o.max), 7, 3, o.lc); }
}
function ray(s, c, w) { ctx.lineCap = "round"; for (const [m, col, a] of [[4.6, c, 0.16], [2.5, c, 0.32], [1.25, c, 1], [0.5, "#fff", 1]]) { ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = w * m; ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); ctx.stroke(); } ctx.globalAlpha = 1; }
function panel(sad) {
  ctx.save(); if (sad) { ctx.translate(-92, 84); ctx.rotate(-0.12); ctx.scale(0.62, 0.62); ctx.rotate(-Math.PI / 2); } else { ctx.rotate(aim); ctx.translate(PR - kick * 3, 0); }
  rr(-9, -PH - 5, 24, PH * 2 + 10, 8, OUT); const g = ctx.createLinearGradient(0, -PH, 0, PH); g.addColorStop(0, "#9fe8ff"); g.addColorStop(0.45, "#eafcff"); g.addColorStop(0.55, "#8bdcf7"); g.addColorStop(1, "#c4f3ff"); rr(-4, -PH, 14, PH * 2, 4, g); for (let i = 0; i < 16; i++) { ctx.fillStyle = `hsl(${hue + i * 22} 100% 66%)`; ctx.fillRect(-7, -PH + (i * PH) / 8, 5, PH / 8 + 0.5); } for (const q of [-1, 1]) { dot(3, q * (PH - 10), 6, OUT); dot(3, q * (PH - 10), 3.5, "#fff"); }
  if (sad) { ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(10, -30); ctx.lineTo(2, -12); ctx.lineTo(8, 4); ctx.lineTo(-4, 22); ctx.stroke(); } ctx.restore(); if (!sad) glow(Math.cos(aim) * PR, Math.sin(aim) * PR, 150, "#5fd0ff", 0.16 + kick * 0.2);
}
function heart(x, y, s, c) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, 11); ctx.bezierCurveTo(-20, -3, -9, -17, 0, -5); ctx.bezierCurveTo(9, -17, 20, -3, 0, 11); ctx.fill(); ctx.restore(); }
function drawCarter(dt) {
  const c = carter, down = state === "dead" || state === "over", cx = Math.cos(aim), sy = Math.sin(aim); if (!down && Math.abs(cx) > 0.15) face = cx < 0 ? -1 : 1; c.face = face;
  const reach = Math.atan2(cx * face, sy * 1 + 0.35), push = kick * 0.08; let t = { ...POSE.guard, lean: 0.16 * cx * face + push - Math.max(0, -sy) * 0.12, head: -0.1 - Math.max(0, -sy) * 0.15 + Math.max(0, sy) * 0.2, l0: -0.55, k0: -0.15 - push, l1: 0.6, k1: -0.45, a0: reach - 0.14, e0: 0.25, a1: reach + 0.2, e1: -0.2 }; if (down) t = { ...POSE.sad };
  const k = 1 - Math.exp(-dt * 26); for (const n of KEYS) c.rig[n] = lerp(c.rig[n], t[n] ?? 0, k); c.sad = down; c.x = kick ? rand(-1, 1) * kick : 0; c.y = 118; drawFighter(ctx, c, T, { alpha: inv > 0.1 && state === "play" && Math.sin(T * 40) > 0.2 ? 0.5 : 1 });
}
function draw(dt) {
  const s = shake * 24; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (W / 2 + rand(-s, s)) * DPR, (H / 2 + rand(-s, s)) * DPR); ctx.fillStyle = BG; ctx.fillRect(-HW - 60, -HH - 60, HW * 2 + 120, HH * 2 + 120);
  ctx.lineWidth = 46; for (let i = 0; i < 9; i++) { ctx.strokeStyle = i % 2 ? "#312f64" : "#37346e"; ctx.beginPath(); ctx.arc(0, 0, 170 + i * 92, 0, TAU); ctx.stroke(); } glow(0, 40, 260, "#5a55c0", 0.4);
  for (const o of foes) shadow(o.x, o.y + o.r + 9, o.r * 1.05); shadow(0, 122, 68);
  for (const p of drops) { const y = p.y + Math.sin(p.t * 5) * 6; ctx.save(); ctx.translate(p.x, y); if (p.t > 9 && Math.sin(p.t * 20) > 0) ctx.globalAlpha = 0.35; glow(0, 0, 90, "#fff", 0.35); if (p.k === "heart") { dot(0, 0, 33, OUT); dot(0, 0, 29, "#fff"); heart(0, 2, 1.6, "#ff5a4e"); } else { ctx.rotate(Math.sin(p.t * 1.6) * 0.25); ctx.lineJoin = "round"; const g = ctx.createLinearGradient(-34, 0, 34, 0); ["#ff8fb0", "#ffd45e", "#a8ff9e", "#7ee8ff", "#a99bff"].forEach((c, i) => g.addColorStop(i / 4, c)); ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(37, 26); ctx.lineTo(-37, 26); ctx.closePath(); ctx.strokeStyle = OUT; ctx.lineWidth = 12; ctx.stroke(); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -36); ctx.lineTo(8, 22); ctx.stroke(); } ctx.restore(); }
  // where a charging laser is about to go, bounce included
  for (const o of foes) if (o.mode === "charge" && state !== "over") { const q = o.ch / o.need, t = trace(o); ctx.setLineDash([4, 14]); ctx.lineCap = "round"; ctx.lineDashOffset = -T * 160; ctx.strokeStyle = o.lc; for (const g of t.segs) { ctx.globalAlpha = (g[4] ? 0.55 : 0.85) * (0.35 + q * 0.65); ctx.lineWidth = g[4] ? 5 : 6; ctx.beginPath(); ctx.moveTo(g[0], g[1]); ctx.lineTo(g[2], g[3]); ctx.stroke(); } ctx.setLineDash([]); ctx.globalAlpha = 1; }
  const list = foes.map((o) => [o.y + o.r, () => { ctx.save(); ctx.translate(o.x, o.y - (o.k === "bug" || o.k === "tank" ? Math.abs(Math.sin(o.t * 5.5)) * 7 : 0)); drawFoe(o); ctx.restore(); }]); const down = state === "dead" || state === "over"; list.push([90, () => { if (down || Math.sin(aim) < 0) panel(down); drawCarter(dt); if (!down && Math.sin(aim) >= 0) panel(false); }]); list.sort((a, b) => a[0] - b[0]); for (const l of list) l[1]();
  for (const b of beams) { const e = Math.min(1, b.t * 14, (b.len - b.t) * 10), w = 13 * Math.max(0.1, e) * (1 + Math.sin(T * 70) * 0.1) * (b.o.k === "boss" ? 1.6 : 1); for (const g of b.path.segs) ray(g, g[4] === 2 ? `hsl(${g[5] * 48} 100% 65%)` : b.o.lc, g[4] === 2 ? w * 0.75 : w); if (b.path.ok) { glow(b.path.hx, b.path.hy, 120, b.o.lc, 0.9); dot(b.path.hx, b.path.hy, w * 0.9, "#fff"); } }
  for (const p of fx) if (p.k === "half") { ctx.save(); ctx.globalAlpha = clamp(p.life * 4, 0, 1); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.rotate(p.cut); ctx.save(); ctx.beginPath(); ctx.rect(-200, p.q < 0 ? -200 : 0, 400, 200); ctx.clip(); ctx.rotate(-p.cut); drawFoe(p.o, true); ctx.restore(); rr(-p.o.r, -3, p.o.r * 2, 6, 3, p.life > 0.35 ? "#fff" : p.c); ctx.restore(); }
  for (const p of fx) { ctx.globalAlpha = clamp(p.life * 3, 0, 1); if (p.k === "dot") dot(p.x, p.y, p.r * clamp(p.life * 4, 0.2, 1), p.c); else if (p.k === "boom") { const q = 1 - p.life / 0.4, e = Math.sqrt(q); dot(p.x, p.y, p.r * (0.3 + 0.7 * e), q < 0.3 ? "#fff" : "#ffd45e"); ctx.globalAlpha = 1 - q; ctx.strokeStyle = "#ff5a4e"; ctx.lineWidth = 34 * (1 - q) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.35 + 0.65 * e), 0, TAU); ctx.stroke(); } else if (p.k === "ring") { const q = clamp(1 - p.life / 0.35, 0, 1); ctx.strokeStyle = "#fff"; ctx.lineWidth = 26 * (1 - q) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.35 + 0.65 * Math.sqrt(q)), 0, TAU); ctx.stroke(); } else if (p.k === "pop" && state !== "menu") { ctx.font = `900 ${[34, 54][p.big]}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 10; ctx.strokeStyle = OUT; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.s, p.x, p.y); } }
  ctx.globalAlpha = 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (flash > 0) { ctx.fillStyle = `rgba(255,60,50,${flash * 0.55})`; ctx.fillRect(0, 0, W, H); } if (state !== "play" && state !== "dead") return;
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50); for (let i = 0; i < 3; i++) heart(W - 26 - i * 30, 32, 1, i < hearts ? "#ff5a4e" : "rgba(255,255,255,.2)");
}
let last = performance.now(), acc = 0;
function frame(t) { const dt = clamp((t - last) / 1000, 0, 0.05); last = t; acc += dt; while (acc >= STEP) { sim(STEP); acc -= STEP; } if (hum) { const n = state === "play" ? beams.length : 0; hum.g.gain.setTargetAtTime(n ? 0.035 : 0, ac.currentTime, 0.03); hum.o.frequency.setTargetAtTime(100 + n * 25 + (beams[0]?.n || 0) * 14, ac.currentTime, 0.03); } draw(dt); requestAnimationFrame(frame); }
resize(); reset(); requestAnimationFrame(frame);
