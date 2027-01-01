// Carter Wave — Carter holds one end of a long cable, bugs crawl down it. A swipe sends a real travelling
// wave up the cable that throws off every bug it passes. Fans poke in from the sides: never whip into one.
import { POSE, KEYS, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const TAU = Math.PI * 2, OUT = "#141416", STEP = 1 / 240;
let W = 0, H = 0, DPR = 1, Z = 1, VW = 460, VH = 860, FY = 800, HY = 665, L = 520, turn = 1;
/* ---------- tuning ---------- */
const C = 950, LEN = 200, AMP = 125, COOL = 0.46, SIZE = 1.25, FAN_R = 38, FAN_IN = 104, FAN_OUT = 300;
const ARMS = { ...POSE.guard, a0: 1.35, e0: 0.35, a1: 1.15, e1: 0.6, lean: 0.06, l0: -0.35, k0: -0.1, l1: 0.4, k1: -0.15 };
const HAND = joints(ARMS).A0.hand; // where his front hand is, at size 1
function resize() { const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR; Z = Math.min(H / 860, W / 450) || 1; VW = W / Z || 450; VH = H / Z || 860; FY = VH * 0.93; HY = FY + HAND.y * SIZE; L = HY - 145; }

/* ---------- state ---------- */
let state = "menu", T = 0, run = 0, score = 0, best = 0, hearts = 3, waves = [], bugs = [], fans = [], fx = [], cool = 0, nextBug = 0, nextFan = 0, spawned = 0, inv = 0, shake = 0, freeze = 0, flash = 0, endT = 0, overAt = 0, face = 1, hop = 0, think = 0, lastDir = -1;
try { best = +localStorage.getItem("carter-wave-best") || 0; } catch {}
const carter = { kind: "carter", size: SIZE, x: 0, y: 0, face: 1, rig: { ...ARMS }, headScale: 1.15 };
function reset() { run = score = inv = endT = freeze = cool = spawned = hop = think = 0; hearts = 3; waves = []; bugs = []; fans = []; fx = []; nextBug = 0.2; nextFan = 7; face = 1; }
function start() { audio(); reset(); state = "play"; $("#ui").classList.add("hide"); }

/* ---------- the cable: d is the distance from Carter's hand, 0..L ---------- */
const bump = (s) => (s <= 0 || s >= LEN ? 0 : Math.sin((Math.PI * s) / LEN) ** 2);
function off(d) { let x = 0; for (const w of waves) x += w.dir * AMP * bump((T - w.t0) * C - d); return clamp(x, -AMP * 1.2, AMP * 1.2) * clamp((L - d) / 90, 0, 1) + Math.sin(T * 2.4 - d * 0.018) * 7 * Math.sin((Math.PI * d) / L); }
const cableY = (d) => HY - d;

function flick(dir) {
  if (state !== "play" && state !== "menu") return; if (cool > 0) return;
  cool = COOL; face = lastDir = dir; hop = 1; waves.push({ dir, t0: T, n: 0 }); burst(0.25, 0.16, 1400, "bandpass"); tone(180, 0.18, 0.06, "sawtooth", 520);
}

/* ---------- input ---------- */
const box0 = $("#wrap"); let down = null;
box0.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a") || state !== "play") return; down = { x: e.clientX, used: false }; });
addEventListener("pointermove", (e) => { if (!down || state !== "play") return; const m = e.clientX - down.x; if (Math.abs(m) > 26) { flick(Math.sign(m)); down.x = e.clientX; down.used = true; } });
addEventListener("pointerup", (e) => { if (down && !down.used && state === "play") flick(e.clientX < W / 2 ? -1 : 1); down = null; });
addEventListener("pointercancel", () => (down = null));
box0.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("keydown", (e) => { if (/Arrow/.test(e.code)) e.preventDefault(); if (!e.repeat && (e.code === "ArrowLeft" || e.code === "KeyA")) flick(-1); if (!e.repeat && (e.code === "ArrowRight" || e.code === "KeyD")) flick(1); if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat && (state === "menu" || (state === "over" && T - overAt > 0.4))) start(); } });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); }; $("#sub").textContent = "swipe left or right · whip the bugs off";

/* ---------- sound ---------- */
let ac, noise;
function audio() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } ac.resume(); } catch {} }
function tone(f, len, vol = 0.08, type = "square", f2, w = 0) { if (!ac || ac.state !== "running" || state === "menu") return; const n = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + len); g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(0.001, n + len); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running" || state === "menu") return; const n = ac.currentTime, b = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); b.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(0.001, n + len); b.connect(f).connect(g).connect(ac.destination); b.start(n, (freq % 7) / 30); b.stop(n + len); }

/* ---------- play ---------- */
const hard = () => clamp((run - 3) / 50, 0, 1);
function spawnBug() {
  const h = hard(); spawned++; const r = Math.random(), k = spawned > 5 && r < 0.15 ? "tank" : spawned > 3 && r > 0.9 ? "gold" : "bug";
  bugs.push({ k, d: L, v: lerp(125, 188, h) * (k === "gold" ? 1.4 : k === "tank" ? 0.8 : 1), s: rand(0, 9), hp: k === "tank" ? 2 : 1, c: k === "gold" ? "#ffd21f" : k === "tank" ? "#3d7bff" : pick(["#7be04a", "#9a5cff"]), x: 0, hit: null });
  nextBug = (Math.random() < 0.3 ? 0.4 : 1) * lerp(0.98, 0.52, h);
}
// how far a fan has poked in (0..1), `a` seconds after it appeared
const ext = (a, stay) => (a < 0.8 ? 0 : a < 1 ? (a - 0.8) / 0.2 : a < 1 + stay ? 1 : clamp(1 - (a - 1 - stay) / 0.25, 0, 1));
const fanX = (f, a = f.a) => f.side * lerp(FAN_OUT, FAN_IN, ext(a, f.stay));
function spawnFan() {
  const other = fans[0], d = other ? (other.d < 290 ? rand(340, 420) : rand(160, 240)) : rand(170, 400);
  fans.push({ d, side: other ? -other.side : Math.random() < 0.5 ? -1 : 1, a: 0, stay: rand(1.5, 2.4) }); nextFan = lerp(3, 1.1, hard()) + rand(0, 1); tone(880, 0.07, 0.05, "square"); tone(880, 0.07, 0.05, "square", null, 0.14);
}
const pop = (s, x, y, big = 0, c = "#fff") => fx.push({ k: "pop", x, y, vx: 0, vy: -90, s, big, c, life: 0.75 });
const sparks = (x, y, c, n, sp) => { for (let i = 0; i < n && fx.length < 220; i++) { const a = rand(0, TAU), v = rand(sp * 0.3, sp); fx.push({ k: "dot", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 700, r: rand(4, 10), c: i % 3 ? c : "#fff", life: rand(0.25, 0.6) }); } };
function hurt(x, y) { if (state !== "play" || inv > 0) return; hearts--; inv = 1.1; shake = 0.5; flash = 0.4; freeze = 0.1; sparks(x, y, "#ff3b30", 20, 520); burst(0.5, 0.35, 700); tone(230, 0.4, 0.12, "sawtooth", 60); if (hearts <= 0) { state = "dead"; endT = 0; } }
function hitBug(b, w) {
  b.hit = w; const y = cableY(b.d), x = off(b.d); w.n++;
  if (--b.hp > 0) { b.d = Math.min(L - 20, b.d + 70); b.stun = 0.35; sparks(x, y, "#cfd8ff", 12, 420); burst(0.4, 0.12, 3000, "highpass"); tone(300, 0.1, 0.1, "square", 150); freeze = 0.04; return; }
  b.gone = 1; const p = (b.k === "gold" ? 30 : 10) * w.n; if (state === "play") score += p; pop(`+${p}`, x + w.dir * 50, y, w.n > 2 ? 1 : 0, w.n > 2 || b.k === "gold" ? "#fff23d" : "#fff");
  fx.push({ k: "bug", b, x, y, vx: w.dir * rand(520, 820), vy: rand(-620, -250), g: 1500, a: 0, va: w.dir * rand(10, 18), life: 1.2 }); sparks(x, y, b.c, 10, 380);
  freeze = Math.max(freeze, 0.025 + Math.min(w.n, 5) * 0.008); shake = Math.max(shake, 0.06 + w.n * 0.03); burst(0.35, 0.12, 2200, "bandpass"); tone(420 * Math.pow(1.19, w.n), 0.16, 0.09, "square", 420 * Math.pow(1.19, w.n) * 1.5);
}
function sim(dt) {
  T += dt; shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt); if (freeze > 0) { freeze -= dt; for (const w of waves) w.t0 += dt; return; }
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += p.g * dt; if (p.va) p.a += p.va * dt; } fx = fx.filter((p) => p.life > 0);
  if (state === "over") return; cool = Math.max(0, cool - dt); hop = Math.max(0, hop - dt * 3.5); inv = Math.max(0, inv - dt); waves = waves.filter((w) => (T - w.t0) * C - LEN < L);
  if (state === "dead") { endT += dt; for (const b of bugs) { b.d = Math.max(0, b.d - 260 * dt); b.x = off(b.d); } if (endT > 1.2) over(); return; }
  run += dt; if ((nextBug -= dt) <= 0) spawnBug(); if (state === "play" && run > 6 && (nextFan -= dt) <= 0 && fans.length < (run > 24 ? 2 : 1)) spawnFan();
  for (const f of fans) f.a += dt; fans = fans.filter((f) => f.a < 1.3 + f.stay);
  // the crest carries the whip: it throws bugs, and it must not meet a fan
  for (const w of waves) {
    const crest = (T - w.t0) * C - LEN / 2; if (w.dead || crest < 0) continue;
    for (const b of bugs) if (!b.gone && b.hit !== w && crest >= b.d && crest - b.d < 60) hitBug(b, w);
    for (const f of fans) if (ext(f.a, f.stay) > 0 && f.side === w.dir && Math.abs(crest - f.d) < 55 && Math.abs(off(f.d)) + 9 > Math.abs(fanX(f)) - FAN_R) { w.dead = 1; w.zap = f.d; hurt(off(f.d), cableY(f.d)); }
  }
  waves = waves.filter((w) => !w.dead);
  for (const b of bugs) if (!b.gone) { if (b.stun > 0) b.stun -= dt; else b.d -= b.v * dt; b.x = off(b.d); if (b.d < 34 && state !== "dead") { b.gone = 1; if (state === "play") hurt(b.x, cableY(20)); } }
  bugs = bugs.filter((b) => !b.gone);
  if (state === "menu") { const low = bugs.length && Math.min(...bugs.map((b) => b.d)); if (bugs.length > 2 && low < 300) flick(-lastDir); }
}
function over() { state = "over"; overAt = T; bugs = []; fans = []; score = Math.round(score); const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-wave-best", String(best)); } catch {} } $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide"); }

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }, rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }, box = (x, y, w, h, r, c) => { rr(x - 4, y - 4, w + 8, h + 8, r + 3, OUT); rr(x, y, w, h, r, c); };
function heart(x, y, s, c) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, 11); ctx.bezierCurveTo(-20, -3, -9, -17, 0, -5); ctx.bezierCurveTo(9, -17, 20, -3, 0, 11); ctx.fill(); ctx.restore(); }
function text(s, x, y, size, c, line) { ctx.font = `900 ${size}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = size * 0.22; ctx.strokeStyle = line; ctx.strokeText(s, x, y); ctx.fillStyle = c; ctx.fillText(s, x, y); }
function path(pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts) ctx.lineTo(p[0], p[1]); ctx.stroke(); }
function drawBug(b, x, y, r, mood) { // head points down the cable, towards Carter
  ctx.save(); ctx.translate(x, y); const s = Math.sin(T * 18 + b.s) * 5; ctx.strokeStyle = OUT; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = 7;
  for (const z of [-1, 1]) { for (let i = -1; i < 2; i++) path([[z * r * 0.6, i * r * 0.5], [z * (r + 11), i * r * 0.7 + s * z * (i || 1)], [z * (r + 16), i * r * 0.9 + 11 + s * z]]); path([[z * r * 0.35, r], [z * r * 0.75, r + 17 + s * 0.4]]); }
  dot(0, 0, r + 4.5, OUT); dot(0, 0, r, b.c); ctx.lineWidth = 4; path([[0, -r], [0, -r * 0.15]]);
  if (b.k === "tank" && b.hp > 1) { dot(0, -r * 0.2, r * 0.86, OUT); dot(0, -r * 0.2, r * 0.7, "#c9d3e8"); for (const z of [-1, 1]) dot(z * r * 0.4, -r * 0.4, 3.5, OUT); }
  dot(-r * 0.4, -r * 0.5, r * 0.17, "rgba(255,255,255,.65)");
  for (const z of [-1, 1]) { dot(z * r * 0.38, r * 0.42, r * 0.3 + 2.5, OUT); dot(z * r * 0.38, r * 0.42, r * 0.3, "#fff"); dot(z * r * 0.38, r * (mood ? 0.3 : 0.5), r * 0.13, OUT); }
  ctx.restore();
}
function drawFan(f) {
  const x = fanX(f), y = cableY(f.d), s = f.side, on = f.a >= 0.8, edge = (s * VW) / 2;
  if (!on) { const bx = edge - s * 30; if (Math.sin(f.a * 26) > -0.3) { ctx.fillStyle = "#ff2b2b"; ctx.strokeStyle = OUT; ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(bx - 22, y + 18); ctx.lineTo(bx, y - 22); ctx.lineTo(bx + 22, y + 18); ctx.closePath(); ctx.stroke(); ctx.fill(); rr(bx - 3.5, y - 9, 7, 15, 3, "#fff"); dot(bx, y + 11, 4, "#fff"); } ctx.setLineDash([4, 14]); ctx.strokeStyle = "#c4104a"; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(s * FAN_IN, y, FAN_R, 0, TAU); ctx.stroke(); ctx.setLineDash([]); return; }
  const far = edge + s * 60; box(Math.min(x, far), y - 9, Math.abs(far - x), 18, 6, "#8b93a7");
  ctx.save(); ctx.translate(x, y); ctx.rotate(T * 22 * s); ctx.fillStyle = "#e8edf7"; ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? FAN_R - 13 : FAN_R + 3; ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore(); dot(x, y, 15, OUT); dot(x, y, 11, "#ff2b2b");
}
function draw(dt) {
  const s = shake * 22, k = DPR * Z; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = "#ff8fc4"; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(k, 0, 0, k, (W / 2) * DPR + (Math.sin(T * 91) * s) * k, Math.cos(T * 77) * s * k);
  // faint circuit traces and the desk
  ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 10; ctx.lineCap = ctx.lineJoin = "round"; const half = VW / 2 + 40;
  for (let i = 0; i < 5; i++) for (const z of [-1, 1]) { const y = 120 + i * 150 + (z > 0 ? 70 : 0), x = z * (150 + ((i * 47) % 90)); path([[z * half, y], [x + z * 40, y], [x, y + 40], [x, y + 74]]); dot(x, y + 74, 12, "rgba(255,255,255,.25)"); }
  rr(-half, FY - 4, half * 2, VH - FY + 60, 0, OUT); rr(-half, FY + 3, half * 2, VH - FY + 60, 0, "#c2417f");
  // the server the cable comes from
  const top = cableY(L); if (state === "play" || state === "dead") { box(-80, top - 56, 160, 50, 12, "#3a4152"); for (let i = 0; i < 4; i++) { dot(-54 + i * 20, top - 40, 5, Math.sin(T * 6 + i * 2) > 0 ? "#5dff9b" : "#ff5a4e"); rr(-64 + i * 34, top - 25, 24, 9, 4, "#59627a"); } box(-22, top - 12, 44, 20, 6, "#15171c"); }
  for (const f of fans) drawFan(f);
  // Carter, holding the end of the cable
  const dead = state === "dead" || state === "over", hx = off(0), p = dead ? POSE.sad : ARMS, m = 1 - Math.exp(-dt * 20); for (const q of KEYS) carter.rig[q] = lerp(carter.rig[q], p[q] ?? 0, m);
  if (!dead) { carter.rig.lean = 0.06 + hop * 0.3; carter.rig.head = -0.12 - hop * 0.2; }
  turn = lerp(turn, face, 1 - Math.exp(-dt * 28)); carter.face = turn; carter.y = FY; carter.x = (dead ? 0 : hx) - turn * HAND.x * SIZE; const grip = { x: dead ? 0 : hx, y: HY };
  ctx.fillStyle = "rgba(20,20,22,.22)"; ctx.beginPath(); ctx.ellipse(carter.x, FY + 6, 70, 13, 0, 0, TAU); ctx.fill();
  const sq = Math.sin(hop * Math.PI) * 0.07; ctx.save(); ctx.translate(carter.x, FY); ctx.scale(1 + sq, 1 - sq); ctx.translate(-carter.x, -FY); drawFighter(ctx, carter, T, { alpha: inv > 0.1 && state === "play" && Math.sin(T * 40) > 0.2 ? 0.45 : 1 }); ctx.restore();
  // the cable runs from his fist to the server
  const pts = []; for (let i = 0; i <= 70; i++) { const d = (L * i) / 70; pts.push([dead ? off(d) * clamp(d / 80, 0, 1) : off(d), cableY(d)]); }
  ctx.strokeStyle = OUT; ctx.lineWidth = 20; path(pts); ctx.strokeStyle = "#20d6e8"; ctx.lineWidth = 12; path(pts); ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 3; path(pts.map((q) => [q[0] - 2.5, q[1]]));
  for (const w of waves) { const c = (T - w.t0) * C - LEN / 2; if (c > 0 && c < L) { ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 7; const seg = []; for (let d = Math.max(0, c - 75); d <= Math.min(L, c + 25); d += 8) seg.push([off(d), cableY(d)]); if (seg.length > 1) path(seg); } }
  box(grip.x - 13, HY - 12, 26, 30, 6, "#e8edf7"); dot(grip.x, HY + 18, 15, OUT); dot(grip.x, HY + 18, 11, "#8a5a40");
  for (const b of bugs) drawBug(b, b.x, cableY(b.d), b.k === "tank" ? 30 : 25, b.d < 150);
  for (const f of fx) { ctx.globalAlpha = clamp(f.life * 3, 0, 1); if (f.k === "dot") dot(f.x, f.y, f.r * clamp(f.life * 4, 0.2, 1), f.c); else if (f.k === "bug") { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); drawBug(f.b, 0, 0, 25, true); ctx.restore(); } else if (state !== "menu") text(f.s, f.x, f.y, f.big ? 60 : 40, f.c, OUT); } ctx.globalAlpha = 1;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (flash > 0) { ctx.fillStyle = `rgba(255,30,30,${flash * 0.7})`; ctx.fillRect(0, 0, W, H); } if (state !== "play" && state !== "dead") return;
  text(Math.round(score), W / 2, 48, 40, "#fff", OUT); for (let i = 0; i < 3; i++) heart(W - 26 - i * 30, 32, 1, i < hearts ? "#ff2b2b" : "rgba(20,20,22,.22)");
}
new ResizeObserver(resize).observe(canvas);
let last = performance.now(), acc = 0;
function frame(n) { const dt = clamp((n - last) / 1000, 0, 0.05); last = n; acc += dt; while (acc >= STEP) { sim(STEP); acc -= STEP; } draw(dt); requestAnimationFrame(frame); }
resize(); reset(); requestAnimationFrame(frame);

/* ---------- autopilot, for testing and filming ---------- */
// would a whip to this side, sent now, get past every fan?
const safe = (dir) => fans.every((f) => { if (f.side !== dir) return true; for (let e = -0.07; e <= 0.07; e += 0.035) if (ext(f.a + (f.d + LEN / 2) / C + e, f.stay) > 0.3) return false; return true; });
function bot(dt) {
  if (state !== "play") return; const coming = bugs.filter((b) => !waves.some((w) => (T - w.t0) * C - LEN / 2 < b.d)), low = Math.min(999, ...coming.map((b) => b.d));
  const want = cool <= 0 && ((coming.length >= 2 && low < 260) || coming.length >= 4 || low < 170);
  think = want ? think + dt : 0; if (think < 0.13) return;
  const dir = [-lastDir, lastDir].find(safe); if (dir) { think = 0; flick(dir); }
}
if (new URLSearchParams(location.search).has("auto")) window.__auto = { STEP, start, sim, draw, get: () => ({ state, score }), bot };
