// Carter Lasso — computer mice are loose on Carter's desk mat. He runs trailing an ethernet
// cable; cross your own cable and everything inside the loop is caught. Bigger hauls are worth
// far more, and every catch charges the battery that is always running down.
import { POSE, KEYS, walkPose, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416", TOUCH = matchMedia("(pointer: coarse)").matches;
let W = 0, H = 0, DPR = 1, Z = 1, AW = 800, AH = 600; // world size; origin at the top left
const mat = { x: 24, y: 96, w: 700, h: 500 };
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / 560, H / 660) || 1; AW = W / Z; AH = H / Z; Object.assign(mat, { x: 20, y: 96, w: AW - 40, h: AH - 120 });
}
new ResizeObserver(resize).observe(canvas);

/* ---------- tuning ---------- */
const STEP = 1 / 120, SPEED = 385, GAP = 8, MAXN = 120, MIN_AREA = 2200;
const KIND = {
  mouse: { r: 22, sp: 85 }, gold: { r: 22, sp: 170, life: 11 },
  vac: { r: 36, sp: 70, danger: true }, snip: { r: 25, sp: 120 }, bomb: { r: 25, sp: 26, life: 14 },
};
const SKINS = ["#ffffff", "#ff8fa3", "#8fb8ff", "#ffd166", "#b79cff", "#7ddfc3"];

/* ---------- state ---------- */
let state = "menu", T = 0, time = 0, score = 0, best = 0, power = 100, shown = 100, foes = [], trail = [], scraps = [], cinches = [], fx = [];
let spawnT = 0, goldT = 9, shake = 0, freeze = 0, flash = 0, endT = 0, pull = 0, lowT = 0;
try { best = +localStorage.getItem("carter-lasso-best") || 0; } catch {}
const carter = { kind: "carter", size: 0.78, x: 400, y: 400, vx: 0, vy: 0, face: 1, rig: { ...POSE.guard }, walk: 0, safe: 0, ouch: 0 };

function foe(kind, x, y) {
  const f = { kind, ...KIND[kind], x, y, a: rand(0, TAU), t: rand(0, 9), vx: 0, vy: 0, skin: SKINS[Math.floor(rand(0, SKINS.length))], mode: "roam", modeT: rand(1, 2), seed: rand(0, 99), age: 0, left: KIND[kind].life || Infinity };
  foes.push(f); return f;
}
function spawn(kind) {
  // run in from an edge, away from Carter
  const r = KIND[kind].r; let x = 0, y = 0;
  for (let i = 0; i < 10; i++) {
    const e = Math.floor(rand(0, 4)); x = e < 2 ? (e ? mat.x + mat.w - r : mat.x + r) : rand(mat.x + r, mat.x + mat.w - r); y = e < 2 ? rand(mat.y + r, mat.y + mat.h - r) : e === 2 ? mat.y + r : mat.y + mat.h - r;
    if (Math.hypot(x - carter.x, y - carter.y) > 260) break;
  }
  const f = foe(kind, x, y); f.a = Math.atan2(mat.y + mat.h / 2 - y, mat.x + mat.w / 2 - x) + rand(-0.6, 0.6); return f;
}
function start() {
  audio(); state = "play"; time = 0; score = 0; power = shown = 100; foes = []; trail = []; scraps = []; cinches = []; fx = []; spawnT = 0.5; goldT = 9; endT = 0; pull = 0; stick.on = false;
  Object.assign(carter, { x: mat.x + mat.w / 2, y: mat.y + mat.h * 0.6, vx: 0, vy: 0, safe: 1, ouch: 0 }); $("#ui").classList.add("hide"); for (let i = 0; i < 4; i++) spawn("mouse");
}

/* ---------- input: keys, a mouse to follow, or a floating thumb stick ---------- */
const key = { u: 0, d: 0, l: 0, r: 0 }, cur = { on: false, x: 0, y: 0 }, stick = { on: false, id: null, x0: 0, y0: 0, dx: 0, dy: 0 }, wrap = $("#wrap");
const KEYMAP = { ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r", ArrowUp: "u", KeyW: "u", ArrowDown: "d", KeyS: "d" };
addEventListener("keydown", (e) => {
  if ((state === "menu" || state === "over") && (e.code === "Space" || e.code === "Enter") && !e.repeat) { e.preventDefault(); start(); return; }
  if (KEYMAP[e.code]) { key[KEYMAP[e.code]] = 1; cur.on = false; e.preventDefault(); }
});
addEventListener("keyup", (e) => { if (KEYMAP[e.code]) key[KEYMAP[e.code]] = 0; });
addEventListener("blur", () => { key.u = key.d = key.l = key.r = 0; stick.on = false; stick.id = null; cur.on = false; });
wrap.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,a") || state !== "play" || e.pointerType === "mouse" || stick.id !== null) return;
  Object.assign(stick, { on: true, id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 }); try { wrap.setPointerCapture(e.pointerId); } catch {}
});
wrap.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse") { const r = canvas.getBoundingClientRect(); cur.on = true; cur.x = (e.clientX - r.left) / Z; cur.y = (e.clientY - r.top) / Z; return; }
  if (e.pointerId !== stick.id) return;
  // the stick base trails the thumb, so turning round is instant
  let dx = e.clientX - stick.x0, dy = e.clientY - stick.y0; const d = Math.hypot(dx, dy), R = 38;
  if (d > R) { stick.x0 += dx * (1 - R / d); stick.y0 += dy * (1 - R / d); dx *= R / d; dy *= R / d; }
  stick.dx = dx / R; stick.dy = dy / R;
});
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => { if (e.pointerId === stick.id) { stick.on = false; stick.id = null; stick.dx = stick.dy = 0; } });
wrap.addEventListener("contextmenu", (e) => e.preventDefault());
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = TOUCH ? "drag to run · loop your cable around the mice" : "mouse or arrows to run · loop your cable around the mice";
function wish() {
  let x = key.r - key.l, y = key.d - key.u;
  if (!x && !y) {
    if (stick.on) { x = stick.dx; y = stick.dy; if (Math.hypot(x, y) < 0.2) x = y = 0; }
    else if (cur.on) { x = cur.x - carter.x; y = cur.y - (carter.y - 30); const d = Math.hypot(x, y); if (d < 14) return [0, 0]; const k = Math.min(1, d / 60) / d; return [x * k, y * k]; }
  }
  const d = Math.hypot(x, y); return d ? [x / d, y / d] : [0, 0];
}

/* ---------- sound ---------- */
let ac, noise;
function audio() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } ac.resume(); } catch {} }
function tone(f, len, vol = 0.08, type = "square", f2, wait = 0) { if (!ac || ac.state !== "running") return; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function thud(vol = 0.3, len = 0.25, freq = 600) { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = "lowpass"; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t); n.stop(t + len); }

/* ---------- the cable ---------- */
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s / 2); };
function inside(p, x, y) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; }
function crosses(a, b, c, d) { const o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; }
function lay() {
  const p = { x: carter.x, y: carter.y }, l = trail[trail.length - 1];
  if (l && Math.hypot(p.x - l.x, p.y - l.y) < GAP) return;
  trail.push(p); if (trail.length > MAXN) trail.shift();
  if (!l) return;
  // oldest crossing first, so you always get the biggest loop you drew
  for (let i = 0; i < trail.length - 16; i++) {
    if (!crosses(l, p, trail[i], trail[i + 1]) && Math.hypot(p.x - trail[i].x, p.y - trail[i].y) > 18) continue;
    const poly = trail.slice(i); if (area(poly) < MIN_AREA) continue;
    close(poly); trail = []; return;
  }
}
function close(poly) {
  const c = { x: 0, y: 0 }; for (const p of poly) { c.x += p.x / poly.length; c.y += p.y / poly.length; }
  const got = foes.filter((f) => !f.got && inside(poly, f.x, f.y)), bomb = got.some((f) => f.kind === "bomb"), n = got.length;
  cinches.push({ poly, c, t: 0, n, bomb }); pull = 1;
  if (!n) { tone(300, 0.1, 0.04, "sine", 200); return; }
  got.forEach((f) => { f.got = 0.001; f.gx = f.x; f.gy = f.y; f.c = c; });
  if (bomb) { hurt(22, 0, 0); shake = 0.6; thud(0.6, 0.6, 400); for (let i = 0; i < 40; i++) fx.push({ k: "puff", x: c.x, y: c.y, vx: rand(-420, 420), vy: rand(-420, 420), r: rand(6, 18), c: ["#ff5a4e", "#ffb020", "#55555e"][i % 3], life: rand(0.4, 0.9) }); return; }
  const pts = got.reduce((s, f) => s + (f.kind === "gold" ? 30 : f.kind === "vac" ? 20 : 10), 0) * n;
  score += pts; power = Math.min(100, power + got.reduce((s, f) => s + (f.kind === "gold" ? 18 : 8), 0) + (n - 1) * 4);
  fx.push({ k: "pop", x: c.x, y: c.y - 30, vx: 0, vy: -70, s: `${pts}`, big: Math.min(n, 6), life: 1 });
  freeze = 0.03 + Math.min(n, 5) * 0.012; shake = Math.max(shake, 0.08 + n * 0.05); thud(0.25, 0.2, 1500); tone(1800, 0.12, 0.05, "sawtooth", 300);
  for (let i = 0; i < Math.min(n + 1, 8); i++) tone(440 * Math.pow(2, [0, 4, 7, 12, 16, 19, 24, 28][i] / 12), 0.14, 0.07, "triangle", null, i * 0.06);
}
function dropCable(upto = trail.length) { if (upto > 2) scraps.push({ pts: trail.slice(0, upto), t: 0.5 }); trail = trail.slice(upto); }
function hurt(cost, dx, dy) {
  power -= cost; carter.ouch = 0.45; carter.safe = 1.5; carter.vx = dx * 520; carter.vy = dy * 520; flash = 1; shake = Math.max(shake, 0.4); dropCable(); thud(0.5, 0.3); tone(380, 0.3, 0.1, "sawtooth", 80);
}

/* ---------- play ---------- */
function simFoe(f, dt) {
  f.t += dt; f.age += dt;
  if (f.got) { f.got += dt; const k = Math.min(1, f.got / 0.32), e = k * k; f.x = lerp(f.gx, f.c.x, e); f.y = lerp(f.gy, f.c.y, e); if (k >= 1) { f.dead = true; for (let i = 0; i < 9; i++) fx.push({ k: "conf", x: f.x, y: f.y, vx: rand(-260, 260), vy: rand(-340, -40), c: i % 2 ? f.skin : "#22d3ee", a: rand(0, 6), life: rand(0.5, 1) }); } return; }
  const dx = carter.x - f.x, dy = carter.y - f.y, d = Math.hypot(dx, dy) || 1, live = state === "play"; let sp = f.sp * (1 + Math.min(0.6, time / 220)), want = null;
  if (f.kind === "mouse" || f.kind === "gold") {
    f.a += Math.sin(f.t * 1.7 + f.seed) * 1.5 * dt;
    if (live && d < 95) { want = Math.atan2(-dy, -dx); sp *= 1.5; } // scared of Carter up close
  } else if (f.kind === "vac") {
    f.modeT -= dt;
    if (f.mode === "roam") { if (live) want = Math.atan2(dy, dx); if (f.modeT <= 0 && live) { f.mode = "aim"; f.modeT = 0.75; tone(220, 0.5, 0.05, "sawtooth", 520); } }
    else if (f.mode === "aim") { sp = 0; want = f.modeT > 0.2 ? Math.atan2(dy, dx) : null; if (f.modeT <= 0) { f.mode = "dash"; f.modeT = 1.1; thud(0.25, 0.3, 900); } }
    else { sp = 560; if (f.modeT <= 0) { f.mode = "roam"; f.modeT = rand(1.8, 3); } }
  } else if (f.kind === "snip") {
    let bi = -1, bd = 1e9; for (let i = 0; i < trail.length - 8; i += 3) { const q = Math.hypot(trail[i].x - f.x, trail[i].y - f.y); if (q < bd) { bd = q; bi = i; } }
    if (bi >= 0 && bd < 420) want = Math.atan2(trail[bi].y - f.y, trail[bi].x - f.x); else f.a += Math.sin(f.t + f.seed) * dt;
    if (bi >= 0 && bd < 22) { fx.push({ k: "ring", x: trail[bi].x, y: trail[bi].y, vx: 0, vy: 0, r: 40, life: 0.25 }); dropCable(bi + 1); tone(1500, 0.06, 0.08, "square", 900); tone(1100, 0.06, 0.08, "square", 600, 0.07); f.rest = 1.6; }
    f.rest = Math.max(0, (f.rest || 0) - dt); if (f.rest > 0) sp = 0;
  } else f.a += Math.sin(f.t * 0.8 + f.seed) * dt;
  if (want !== null) { const q = Math.atan2(Math.sin(want - f.a), Math.cos(want - f.a)); f.a += clamp(q, -1, 1) * Math.min(1, dt * (f.mode === "aim" ? 12 : 7)); }
  const k = 1 - Math.exp(-dt * 8); f.vx = lerp(f.vx, Math.cos(f.a) * sp, k); f.vy = lerp(f.vy, Math.sin(f.a) * sp, k); f.x += f.vx * dt; f.y += f.vy * dt;
  // bounce off the edge of the mat
  const x0 = mat.x + f.r, x1 = mat.x + mat.w - f.r, y0 = mat.y + f.r, y1 = mat.y + mat.h - f.r; let hit = false;
  if (f.x < x0 || f.x > x1) { f.x = clamp(f.x, x0, x1); f.a = Math.PI - f.a; f.vx *= -1; hit = true; } if (f.y < y0 || f.y > y1) { f.y = clamp(f.y, y0, y1); f.a = -f.a; f.vy *= -1; hit = true; }
  if (hit && f.mode === "dash") { f.mode = "roam"; f.modeT = rand(1.8, 3); f.vx *= 0.3; f.vy *= 0.3; shake = Math.max(shake, 0.12); thud(0.25, 0.15); }
  if (f.age > f.left) { f.dead = true; fx.push({ k: "ring", x: f.x, y: f.y, vx: 0, vy: 0, r: 40, life: 0.25 }); }
  if (f.danger && live && carter.safe <= 0 && f.age > 0.8 && d < f.r + 14) { hurt(12, dx / d, dy / d); f.mode = "roam"; f.modeT = 2; f.vx *= -0.5; f.vy *= -0.5; f.a += Math.PI; }
}
function sim(dt) {
  T += dt; shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt * 4); pull = Math.max(0, pull - dt * 2.6);
  if (freeze > 0) { freeze -= dt; return; }
  const c = carter; c.safe = Math.max(0, c.safe - dt); c.ouch = Math.max(0, c.ouch - dt);
  for (const q of cinches) q.t += dt; cinches = cinches.filter((q) => q.t < 0.34);
  for (const s of scraps) s.t -= dt; scraps = scraps.filter((s) => s.t > 0);
  for (const f of foes) simFoe(f, dt); foes = foes.filter((f) => !f.dead);
  if (state === "dead") { c.vx *= Math.exp(-dt * 6); c.vy *= Math.exp(-dt * 6); endT += dt; if (endT > 1.3) over(); return; }
  if (state !== "play") return;
  const [wx, wy] = c.ouch > 0 ? [0, 0] : wish(), k = 1 - Math.exp(-dt * (c.ouch > 0 ? 4 : 13));
  c.vx = lerp(c.vx, wx * SPEED, k); c.vy = lerp(c.vy, wy * SPEED, k); c.x = clamp(c.x + c.vx * dt, mat.x + 16, mat.x + mat.w - 16); c.y = clamp(c.y + c.vy * dt, mat.y + 14, mat.y + mat.h - 8);
  if (Math.abs(c.vx) > 40) c.face = Math.sign(c.vx);
  if (c.ouch <= 0) lay();
  // the battery never stops draining, and drains faster the longer you last
  time += dt; power -= (2.3 + time * 0.018) * dt; shown = lerp(shown, power, 1 - Math.exp(-dt * 8));
  if (power < 25 && (lowT -= dt) <= 0) { lowT = 0.8; tone(880, 0.07, 0.04); }
  if (power <= 0) { power = shown = 0; state = "dead"; endT = 0; dropCable(); tone(440, 0.7, 0.1, "sawtooth", 55); return; }
  const n = (q) => foes.filter((f) => f.kind === q).length; spawnT -= dt; goldT -= dt;
  if (spawnT <= 0) {
    spawnT = 0.5; const room = clamp((mat.w * mat.h) / 420000, 0.8, 1.5);
    if (n("mouse") < Math.min(5 + time / 30, 9) * room) spawn("mouse");
    if (time > 10 && n("vac") < Math.min(1 + Math.floor(time / 45), 4)) { if (Math.random() < 0.25) spawn("vac"); }
    if (time > 24 && n("snip") < Math.min(1 + Math.floor(time / 80), 2) && Math.random() < 0.12) spawn("snip");
    if (time > 36 && n("bomb") < Math.min(1 + Math.floor(time / 60), 4) && Math.random() < 0.2) spawn("bomb");
  }
  if (goldT <= 0) { goldT = rand(13, 18); spawn("gold"); tone(1320, 0.1, 0.05, "sine"); tone(1760, 0.14, 0.05, "sine", null, 0.1); }
}
function over() {
  state = "over"; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-lasso-best", String(best)); } catch {} }
  $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const oval = (x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); };
const rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const rgb = (o = 0) => `hsl(${(T * 70 + o) % 360} 90% 60%)`;
function path(p, shut) {
  ctx.beginPath(); if (!p.length) return; ctx.moveTo(p[0].x, p[0].y);
  for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2);
  const l = p[p.length - 1]; ctx.lineTo(l.x, l.y); if (shut) ctx.closePath();
}
function cable(p, shut, c = "#2f7bff") { ctx.lineCap = ctx.lineJoin = "round"; path(p, shut); ctx.strokeStyle = OUT; ctx.lineWidth = 12; ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 2; ctx.stroke(); }
function drawDesk() {
  ctx.fillStyle = "#3b4152"; ctx.fillRect(-40, -40, AW + 80, AH + 80);
  // the bottom row of a giant keyboard peeks in along the top
  const kw = 76; for (let x = -20, i = 0; x < AW; x += kw + 8, i++) { rr(x, -46, kw, 104, 12, OUT); rr(x + 4, -46, kw - 8, 92, 10, "#565d72"); rr(x + 12, -46, kw - 24, 78, 8, "#666e85"); ctx.globalAlpha = 0.5; rr(x + 6, 61, kw - 12, 5, 2.5, rgb(i * 28)); ctx.globalAlpha = 1; }
  const m = mat; rr(m.x - 8, m.y - 2, m.w + 16, m.h + 18, 26, "rgba(0,0,0,.35)");
  const g = ctx.createLinearGradient(m.x, m.y, m.x + m.w, m.y + m.h); for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, rgb(i * 60)); rr(m.x - 6, m.y - 6, m.w + 12, m.h + 12, 24, OUT); rr(m.x - 3, m.y - 3, m.w + 6, m.h + 6, 22, g); rr(m.x + 3, m.y + 3, m.w - 6, m.h - 6, 17, "#d9efe6");
  // mat print: a big play button and a fine weave
  ctx.save(); ctx.beginPath(); ctx.roundRect(m.x + 3, m.y + 3, m.w - 6, m.h - 6, 17); ctx.clip(); ctx.strokeStyle = "rgba(20,90,80,.06)"; ctx.lineWidth = 3; ctx.beginPath(); for (let x = -AH; x < AW; x += 34) { ctx.moveTo(x, 0); ctx.lineTo(x + AH, AH); } ctx.stroke();
  const cx = m.x + m.w / 2, cy = m.y + m.h / 2, s = Math.min(m.w, m.h) * 0.2; rr(cx - s * 1.45, cy - s, s * 2.9, s * 2, s * 0.5, "rgba(20,90,80,.09)"); ctx.fillStyle = "#d9efe6"; ctx.beginPath(); ctx.moveTo(cx - s * 0.36, cy - s * 0.5); ctx.lineTo(cx + s * 0.54, cy); ctx.lineTo(cx - s * 0.36, cy + s * 0.5); ctx.fill(); ctx.restore();
}
function eyes(r, x, gap, size, shock, angry) {
  for (const s of [-1, 1]) { dot(x, s * gap, size, "#fff"); ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke(); dot(x + size * 0.3, s * gap, size * (shock ? 0.3 : 0.55), OUT); if (angry) { ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x + size * 1.1, s * (gap - size)); ctx.lineTo(x + size * 0.3, s * (gap + size * 1.1)); ctx.stroke(); } }
}
function drawFoe(f) {
  const r = f.r; ctx.save(); ctx.translate(f.x, f.y);
  if (f.got) { const k = clamp(1 - f.got / 0.4, 0.2, 1); ctx.scale(k, k); ctx.translate(rand(-4, 4), rand(-4, 4)); }
  else if (f.left - f.age < 2 && Math.sin(T * 24) > 0.2) ctx.globalAlpha = 0.45;
  oval(2, 9, r * 1.15, r * 0.85, "rgba(20,60,55,.22)"); const shock = !!f.got || (f.kind === "mouse" && Math.hypot(f.x - carter.x, f.y - carter.y) < 95);
  if (f.kind === "bomb") {
    // a swollen battery pack: never loop this one
    const p = 1 + Math.sin(T * 9) * 0.07; ctx.scale(p, 2 - p); rr(-21, -28, 42, 50, 12, OUT); rr(-18, -25, 36, 44, 10, Math.sin(T * 9) > 0 ? "#ff5a4e" : "#e2382c"); rr(-9, -35, 18, 9, 3, OUT); rr(-6, -32, 12, 6, 2, "#c5ccd8"); ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.moveTo(0, -19); ctx.lineTo(15, 8); ctx.lineTo(-15, 8); ctx.fill(); rr(-2, -10, 4, 10, 2, OUT); dot(0, 4, 2.3, OUT);
  } else {
    ctx.rotate(f.a);
    if (f.kind === "vac") {
      const hot = f.mode !== "roam"; if (f.mode === "aim") ctx.translate(rand(-3, 3), rand(-3, 3));
      dot(0, 0, r + 3, OUT); dot(0, 0, r, hot ? "#ff5a4e" : "#4a4f5e"); ctx.strokeStyle = "#c5ccd8"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, 0, r - 3, -1.1, 1.1); ctx.stroke(); dot(-8, 0, 13, OUT); dot(-8, 0, 10, hot ? "#ffd23f" : "#6b7285"); eyes(r, 15, 11, 7, shock, true);
      ctx.strokeStyle = OUT; ctx.lineWidth = 3; for (const s of [-1, 1]) { ctx.save(); ctx.translate(r * 0.6, s * r * 0.82); ctx.rotate(T * 14 * s); for (let i = 0; i < 3; i++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(11, 0); ctx.stroke(); } ctx.restore(); }
    } else if (f.kind === "snip") {
      const o = f.rest > 0 ? 0.08 : 0.28 + Math.sin(T * 16) * 0.24; for (const s of [-1, 1]) { ctx.save(); ctx.translate(14, 0); ctx.rotate(s * o); ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(-4, -s * 5 - 4); ctx.lineTo(42, -s * 1); ctx.lineTo(-4, s * 9 + 2); ctx.fill(); ctx.fillStyle = "#e3e9f2"; ctx.beginPath(); ctx.moveTo(0, -s * 2); ctx.lineTo(36, 0); ctx.lineTo(0, s * 6); ctx.fill(); ctx.restore(); }
      dot(0, 0, r + 1, OUT); dot(0, 0, r - 2, "#ff9f1c"); dot(-6, 0, 8, "#c46f00"); eyes(r, 9, 9, 6.5, shock, true);
    } else {
      // a computer mouse: cable tail, two buttons, a glowing wheel
      const gold = f.kind === "gold", sk = gold ? rgb(0) : f.skin, wag = Math.sin(f.t * 14); ctx.strokeStyle = OUT; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.bezierCurveTo(-r - 14, wag * 12, -r - 24, -wag * 14, -r - 38, wag * 9); ctx.stroke(); ctx.strokeStyle = gold ? "#fff" : "#7b8296"; ctx.lineWidth = 2.5; ctx.stroke();
      for (const s of [-1, 1]) for (const q of [-9, 8]) dot(q + wag * s * 4, s * r * 0.75, 5.5, OUT);
      oval(0, 0, r * 1.28 + 3, r * 0.84 + 3, OUT); oval(0, 0, r * 1.28, r * 0.84, sk); oval(-r * 0.35, -r * 0.1, r * 0.55, r * 0.45, "rgba(255,255,255,.3)"); ctx.strokeStyle = "rgba(20,20,22,.55)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -r * 0.82); ctx.quadraticCurveTo(-6, 0, 0, r * 0.82); ctx.moveTo(-2, 0); ctx.lineTo(r * 1.25, 0); ctx.stroke();
      rr(2, -3.5, 11, 7, 3.5, OUT); rr(4, -2, 7, 4, 2, rgb(f.seed * 9)); eyes(r, r * 0.82, r * 0.42, 5.8, shock, false);
    }
  }
  ctx.restore();
}
function poseCarter(dt) {
  const c = carter, sp = Math.hypot(c.vx, c.vy), down = state === "dead" || state === "over"; let t = down ? POSE.sad : c.ouch > 0 ? POSE.panic : POSE.guard;
  if (!down && c.ouch <= 0 && sp > 40) t = { ...walkPose(c.walk, clamp(sp / 300, 0.3, 1.05)), lean: 0.12 + 0.2 * (Math.abs(c.vx) / SPEED) };
  // far arm spins the plug end overhead (behind his head, so his face stays clear); after a loop he yanks it tight
  if (!down && c.ouch <= 0) t = pull > 0.35 ? { ...t, lean: -0.25, a0: 0.7, e0: 0.5, a1: 0.9, e1: 0.4 } : { ...t, a1: 3.0 + Math.sin(T * 11) * 0.2, e1: 0.15 + Math.cos(T * 11) * 0.25 };
  const k = 1 - Math.exp(-dt * 16); for (const n of KEYS) c.rig[n] = lerp(c.rig[n], t[n], k); c.walk += sp * dt * 0.04;
}
// the spinning loop in his raised hand
carter.back = (g, j) => {
  if (state === "dead" || state === "over" || carter.ouch > 0 || pull > 0.35) return;
  const h = j.A1.hand; ctx.save(); ctx.translate(h.x + Math.cos(T * 11) * 10, h.y - 26); ctx.rotate(Math.sin(T * 11) * 0.12); for (const [c, w] of [[OUT, 8], ["#2f7bff", 4.5]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.ellipse(0, 0, 60, 16, 0, 0, TAU); ctx.stroke(); } const a = T * 11; dot(Math.cos(a) * 60, Math.sin(a) * 16, 6, OUT); dot(Math.cos(a) * 60, Math.sin(a) * 16, 3.5, "#fff"); ctx.restore();
};
function drawTrail() {
  for (const s of scraps) { ctx.globalAlpha = s.t * 2; cable(s.pts, false, "#7f8aa3"); ctx.globalAlpha = 1; }
  for (const q of cinches) { const k = q.t / 0.34, e = 1 - k * k * 0.9, p = q.poly.map((v) => ({ x: lerp(q.c.x, v.x, e), y: lerp(q.c.y, v.y, e) })); path(p, true); ctx.globalAlpha = 0.55 * (1 - k); ctx.fillStyle = q.bomb ? "#ff5a4e" : q.n ? "#22d3ee" : "#fff"; ctx.fill(); ctx.globalAlpha = 1; cable(p, true, q.n ? (Math.sin(T * 70) > 0 ? "#fff" : "#22d3ee") : "#7f8aa3"); }
  if (trail.length < 2) return;
  cable([...trail, { x: carter.x, y: carter.y }], false);
  for (let i = trail.length - 1 - Math.floor((T * 40) % 14); i > 0; i -= 14) dot(trail[i].x, trail[i].y, 3.4, "#b8f3ff"); // data running down the wire
  const a = trail[0], b = trail[Math.min(2, trail.length - 1)]; ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(Math.atan2(a.y - b.y, a.x - b.x)); rr(-4, -10, 26, 20, 4, OUT); rr(-1, -7, 20, 14, 2, "#eef4ff"); for (const q of [-4, 0, 4]) rr(9, q - 1, 9, 2, 1, "#ffb020"); ctx.restore();
}
function draw(dt) {
  const s = shake * 20; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, rand(-s, s) * DPR, rand(-s, s) * DPR); drawDesk(); drawTrail();
  for (const f of foes) if (f.mode === "aim") { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); ctx.globalAlpha = 0.25 + 0.2 * Math.sin(T * 30); rr(0, -f.r * 0.7, 520, f.r * 1.4, 14, "#ff5a4e"); ctx.restore(); }
  oval(carter.x, carter.y + 2, 38, 10, "rgba(20,60,55,.25)"); poseCarter(dt);
  const list = [...foes, carter].sort((a, b) => a.y - b.y); for (const o of list) if (o === carter) { if (!(carter.safe > 0 && carter.ouch <= 0 && state === "play" && time > 1 && Math.sin(T * 40) > 0.4)) drawFighter(ctx, carter, T); } else drawFoe(o);
  for (const p of fx) {
    ctx.globalAlpha = clamp(p.life * 2.5, 0, 1);
    if (p.k === "puff") dot(p.x, p.y, p.r, p.c);
    else if (p.k === "conf") { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a + T * 8); ctx.fillStyle = p.c; ctx.fillRect(-6, -3, 12, 6); ctx.restore(); }
    else if (p.k === "ring") { ctx.strokeStyle = "#fff"; ctx.lineWidth = 8 * (p.life / 0.25); ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - p.life / 0.35), 0, TAU); ctx.stroke(); }
    else { const k = Math.min(1, (1 - p.life) * 9), z = (28 + p.big * 8) * (1.5 - 0.5 * k); ctx.font = `900 ${z}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 9; ctx.strokeStyle = "#fff"; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.big > 1 ? "#ff5a4e" : OUT; ctx.fillText(p.s, p.x, p.y); }
  }
  ctx.globalAlpha = 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (stick.on) { ctx.globalAlpha = 0.25; dot(stick.x0, stick.y0, 46, "#fff"); ctx.globalAlpha = 0.6; dot(stick.x0 + stick.dx * 30, stick.y0 + stick.dy * 30, 20, "#fff"); ctx.globalAlpha = 1; }
  if (flash > 0) { ctx.fillStyle = `rgba(255,59,48,${flash * 0.3})`; ctx.fillRect(0, 0, W, H); }
  if (state === "menu" || state === "over") return;
  // HUD: one big battery, with the score inside
  const bw = Math.min(260, W - 150), x = W / 2 - bw / 2, p = clamp(shown / 100, 0, 1), low = power < 25 && Math.sin(T * 16) > 0; rr(x + bw + 3, 23, 8, 18, 3, "#fff"); rr(x - 4, 8, bw + 8, 48, 13, "#fff"); rr(x, 12, bw, 40, 10, "#2a2e3a"); if (p > 0.02) rr(x + 4, 16, (bw - 8) * p, 32, 7, low ? "#fff" : p < 0.25 ? "#ff3b30" : p < 0.5 ? "#ffb020" : "#34c77b");
  ctx.font = "900 26px system-ui"; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = "#2a2e3a"; ctx.strokeText(score, W / 2, 41); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 41);
}

let last = performance.now(), accT = 0;
function frame(t) {
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; accT += dt; while (accT >= STEP) { sim(STEP); accT -= STEP; }
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === "conf") p.vy += 900 * dt; else if (p.k === "puff") { const q = Math.exp(-dt * 4); p.vx *= q; p.vy *= q; } } fx = fx.filter((p) => p.life > 0);
  draw(dt); requestAnimationFrame(frame);
}
resize(); Object.assign(carter, { x: mat.x + mat.w / 2, y: mat.y + mat.h * 0.8 }); for (let i = 0; i < 5; i++) foe("mouse", rand(mat.x + 40, mat.x + mat.w - 40), rand(mat.y + mat.h * 0.5, mat.y + mat.h - 40));
requestAnimationFrame(frame);
