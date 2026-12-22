// Carter Wrecker — Carter drags an old CRT monitor around by its cable. Run in curves to whip it up
// to speed: a fast monitor smashes office machines, and the wreckage flies into the others.
import { POSE, KEYS, walkPose, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416";
let W = 0, H = 0, DPR = 1, Z = 1, AW = 1000, AH = 800; // the office floor is always exactly the screen
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / 640, H / 820) || 1; AW = W / Z || 1000; AH = H / Z || 800;
}

/* ---------- tuning ---------- */
const STEP = 1 / 240, RUN = 450, ROPE = 178, VMAX = 1650, HIT = 330; // the monitor has to go at least HIT to break anything
const FOE = {
  printer: { r: 33, v: 82, hp: 1, c: "#f4f1ea", d: "#cfc9bd" },
  phone: { r: 26, v: 150, hp: 1, c: "#ff5a4e", d: "#c93a30" },
  fax: { r: 34, v: 62, hp: 1, c: "#5aa9ff", d: "#2f78cc" },
  shredder: { r: 41, v: 56, hp: 3, c: "#5c6580", d: "#3f465c" },
  copier: { r: 74, v: 44, hp: 7, c: "#14b8a6", d: "#0d8577" },
};

/* ---------- state ---------- */
let state = "menu", T = 0, score = 0, best = 0, wave = 0, hearts = 3, foes = [], wrecks = [], shots = [], drops = [], queue = [], fx = [], spawnT = 0, restT = 0, shake = 0, freeze = 0, endT = 0, overAt = 0, combo = 0, comboT = 0, flash = 0;
try { best = +localStorage.getItem("carter-wrecker-best") || 0; } catch {}
const P = { x: 500, y: 430, vx: 0, vy: 0, inv: 0, q: 0, h: 0, turn: 0 }, B = { x: 650, y: 430, vx: 0, vy: 0, a: 0, va: 0, r: 40, big: 0, taut: 0, trail: [] };
const carter = { kind: "carter", size: 1, x: 0, y: 0, face: 1, rig: { ...POSE.guard } };
new ResizeObserver(resize).observe(canvas);

function start() {
  audio(); state = "play"; score = wave = combo = comboT = 0; hearts = 3; foes = []; wrecks = []; shots = []; drops = []; queue = []; fx = []; restT = 0.6; endT = 0; freeze = 0; stick = null;
  Object.assign(P, { x: AW / 2, y: AH / 2, vx: 0, vy: 0, inv: 0, turn: 0 }); Object.assign(B, { x: P.x + 130, y: P.y + 40, vx: 0, vy: 0, big: 0, trail: [] }); goal = null; $("#ui").classList.add("hide");
}
function nextWave() {
  wave++; const n = 3 + Math.round(wave * 1.8), boss = wave % 5 === 0;
  for (let i = 0; i < (boss ? n >> 1 : n); i++) { const r = Math.random(); queue.push(wave > 1 && r < 0.24 ? "phone" : wave > 2 && r < 0.42 ? "fax" : wave > 3 && r < 0.56 ? "shredder" : "printer"); }
  if (wave === 2) queue[0] = "phone"; if (wave === 3) queue[0] = "fax"; if (wave === 4) queue[0] = "shredder"; if (boss) queue.unshift("copier");
  spawnT = 0; if (wave > 1) { fx.push({ k: "pop", x: AW / 2, y: AH * 0.3, vx: 0, vy: -30, s: wave, big: 2, c: "#fff", life: 1 }); tone(440, 0.12, 0.06, "triangle"); tone(660, 0.2, 0.06, "triangle", null, 0.1); }
}
function addFoe(k, x, y, wait = 0.8) { const f = FOE[k], hp = k === "copier" ? f.hp + wave : f.hp; foes.push({ k, ...f, hp, max: hp, x, y, vx: 0, vy: 0, wait, t: rand(0, 9), a: 0, hit: 0, cd: 0, stun: 0, shoot: rand(1.2, 2.6) }); }
function edgeSpot(m = 60) {
  for (let i = 0; i < 24; i++) { const x = rand(m, AW - m), y = rand(m + 30, AH - m), e = Math.min(x, AW - x, y, AH - y); if (e < 160 && Math.hypot(x - P.x, y - P.y) > 270) return [x, y]; }
  return [P.x < AW / 2 ? AW - m : m, P.y < AH / 2 ? AH - m : m + 30];
}

/* ---------- input: run ---------- */
const wrap = $("#wrap"), keys = new Set(); let goal = null, stick = null;
const world = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / Z, (e.clientY - r.top) / Z]; };
wrap.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a") || state !== "play") return; const [x, y] = world(e); if (e.pointerType === "mouse") { goal = [x, y]; return; } stick = { id: e.pointerId, x0: x, y0: y, x, y }; goal = null; try { wrap.setPointerCapture(e.pointerId); } catch {} });
wrap.addEventListener("pointermove", (e) => {
  const [x, y] = world(e); if (e.pointerType === "mouse") { goal = [x, y]; return; } if (!stick || e.pointerId !== stick.id) return;
  // a stick that follows the thumb, so turning round is instant
  stick.x = x; stick.y = y; const dx = x - stick.x0, dy = y - stick.y0, d = Math.hypot(dx, dy); if (d > 70) { stick.x0 = x - (dx / d) * 70; stick.y0 = y - (dy / d) * 70; }
});
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => { if (stick && e.pointerId === stick.id) stick = null; });
wrap.addEventListener("contextmenu", (e) => e.preventDefault());
const DIRS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
addEventListener("keydown", (e) => { if (DIRS[e.code]) { keys.add(e.code); goal = null; e.preventDefault(); } else if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat && (state === "menu" || (state === "over" && T - overAt > 0.4))) start(); } });
addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => { keys.clear(); stick = null; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = "run in circles · whip the monitor";
function wish() {
  let x = 0, y = 0;
  if (stick) { x = (stick.x - stick.x0) / 45; y = (stick.y - stick.y0) / 45; }
  else if (keys.size) for (const k of keys) { x += DIRS[k][0]; y += DIRS[k][1]; }
  else if (goal) { x = (goal[0] - P.x) / 75; y = (goal[1] - P.y) / 75; }
  const d = Math.hypot(x, y); return d > 1 ? [x / d, y / d] : d < 0.08 ? [0, 0] : [x, y];
}

/* ---------- sound ---------- */
let ac, noise, whoosh;
function audio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; n.loop = true; f.type = "bandpass"; f.frequency.value = 300; f.Q.value = 1.5; g.gain.value = 0; n.connect(f).connect(g).connect(ac.destination); n.start(); whoosh = { f, g };
    }
    ac.resume();
  } catch {}
}
function tone(f, len, vol = 0.08, type = "square", f2, wait = 0) { if (!ac || ac.state !== "running") return; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t, rand(0, 0.3)); n.stop(t + len); }

/* ---------- smashing ---------- */
const sparks = (x, y, n, cols, sp = 420) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(0.2, 1) * sp; fx.push({ k: "dot", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(3, 8), c: cols[i % cols.length], life: rand(0.3, 0.6), drag: 4 }); } };
const paper = (x, y, n, sp = 380) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(0.3, 1) * sp; fx.push({ k: "paper", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, a: rand(0, TAU), va: rand(-9, 9), t: rand(0, 9), life: rand(0.7, 1.5), drag: 2.6 }); } };
function damage(o, n, dx, dy, sp) {
  // dx,dy is the direction of the blow, sp how fast it came
  o.hp -= n; o.hit = 0.14; o.cd = 0.22; o.stun = 0.35; const heavy = o.k === "copier" ? 0.2 : o.k === "shredder" ? 0.55 : 1; o.vx = dx * sp * 0.55 * heavy; o.vy = dy * sp * 0.55 * heavy;
  if (o.hp > 0) { shake = Math.max(shake, 0.16); freeze = Math.max(freeze, 0.03); burst(0.35, 0.12, 900); tone(190, 0.12, 0.09, "square", 110); sparks(o.x, o.y, 7, ["#fff", o.c]); return; }
  o.dead = 1; combo++; comboT = 1.3; const pts = 10 * combo * (o.k === "copier" ? 10 : o.k === "shredder" ? 2 : 1); score += pts;
  fx.push({ k: "pop", x: o.x, y: o.y - o.r - 16, vx: 0, vy: -90, s: `+${pts}`, big: combo > 2 ? 1 : 0, c: combo > 2 ? "#ff5a4e" : OUT, life: 0.8 });
  const v = clamp(sp * 1.15, 620, 1500); wrecks.push({ o: { ...o, hit: 0 }, x: o.x, y: o.y, vx: dx * v, vy: dy * v, r: o.r, a: 0, va: rand(8, 15) * (Math.random() < 0.5 ? -1 : 1), life: o.k === "copier" ? 1.3 : 0.85 });
  paper(o.x, o.y, o.k === "copier" ? 40 : 9); sparks(o.x, o.y, 9, [o.c, o.d, "#fff"], 500); shake = Math.max(shake, 0.18 + Math.min(combo, 6) * 0.03); freeze = Math.max(freeze, 0.03 + Math.min(combo, 6) * 0.006);
  burst(0.5, 0.22, 1100); burst(0.25, 0.15, 3500, "highpass"); tone(300 * Math.pow(1.122, Math.min(combo, 14)), 0.16, 0.08, "triangle", 620 * Math.pow(1.1, Math.min(combo, 14)));
  const boss = o.k === "copier"; if (boss) { shake = 0.8; freeze = 0.12; fx.push({ k: "ring", x: o.x, y: o.y, vx: 0, vy: 0, r: 260, life: 0.35 }); tone(110, 0.7, 0.16, "sine", 35); }
  if (boss || Math.random() < 0.09) drops.push({ k: boss || (hearts < 3 && Math.random() < 0.3) ? "heart" : "big", x: clamp(o.x, 60, AW - 60), y: clamp(o.y, 100, AH - 70), t: 0 });
}
function hurt() {
  if (P.inv > 0 || state !== "play") return; hearts--; P.inv = 1.5; shake = 0.5; flash = 0.5; combo = 0; burst(0.45, 0.35, 700); tone(220, 0.4, 0.12, "sawtooth", 60); sparks(P.x, P.y, 16, ["#ff5a4e", "#fff"], 500);
  for (const o of foes) { const d = Math.hypot(o.x - P.x, o.y - P.y) || 1; if (d < 240 && o.k !== "copier") { o.vx = ((o.x - P.x) / d) * 700; o.vy = ((o.y - P.y) / d) * 700; o.stun = 0.5; } }
  if (hearts <= 0) { state = "dead"; endT = 0; stick = null; }
}
function swing(dt) {
  // the monitor: a heavy weight on a rope. Running pulls it along, and curves whip it round
  const L = ROPE + (B.big > 0 ? 24 : 0); B.r = lerp(B.r, B.big > 0 ? 64 : 40, 1 - Math.exp(-dt * 8));
  const q = Math.exp(-dt * 0.55); B.vx *= q; B.vy *= q; B.x += B.vx * dt; B.y += B.vy * dt;
  const dx = B.x - P.x, dy = B.y - P.y, d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d; B.taut = lerp(B.taut, d > L * 0.97 ? 1 : 0, 1 - Math.exp(-dt * 20));
  // the cable tugs before it is fully tight, and turning (left or right) drives the spin that way
  if (d > L * 0.5) { const k = (d - L * 0.5) * 16 * dt; B.vx -= nx * k; B.vy -= ny * k; }
  const pv = Math.hypot(P.vx, P.vy), run = pv / RUN; if (pv > 60) { const h = Math.atan2(P.vy, P.vx), w = Math.atan2(Math.sin(h - P.h), Math.cos(h - P.h)) / dt; P.h = h; P.turn = lerp(P.turn, clamp(w / 4, -1, 1), 1 - Math.exp(-dt * 9)); } else P.turn *= Math.exp(-dt * 5);
  const push = P.turn * run * 1150 * dt * clamp(d / (L * 0.5), 0, 1); B.vx += -ny * push; B.vy += nx * push;
  if (d > L) {
    B.x = P.x + nx * L; B.y = P.y + ny * L; const out = (B.vx - P.vx) * nx + (B.vy - P.vy) * ny; if (out > 0) { B.vx -= out * nx; B.vy -= out * ny; }
    // he leans into the spin: running while it goes round keeps adding speed
    const tx = -ny, ty = nx, s = B.vx * tx + B.vy * ty; if (Math.abs(s) > 60) { const k = Math.sign(s) * 420 * run * dt; B.vx += tx * k; B.vy += ty * k; }
  }
  for (const [p, v, hi] of [["x", "vx", AW], ["y", "vy", AH]]) { const lo = B.r * 0.8; if (B[p] < lo || B[p] > hi - lo) { const sp = Math.abs(B[v]); B[p] = clamp(B[p], lo, hi - lo); B[v] *= -0.72; if (sp > 500) { shake = Math.max(shake, 0.12); burst(0.25, 0.1, 500); sparks(B.x, B.y, 5, ["#fff", "#d8cdb8"], 300); } } }
  const sp = Math.hypot(B.vx, B.vy); if (sp > VMAX) { B.vx *= VMAX / sp; B.vy *= VMAX / sp; }
  B.va = lerp(B.va, (B.vx * -dy + B.vy * dx) / (d * d) || 0, 1 - Math.exp(-dt * 6)); B.a += B.va * dt;
}
function sim(real) {
  T += real; shake = Math.max(0, shake - real); flash = Math.max(0, flash - real); if (freeze > 0) { freeze -= real; return; }
  const dt = state === "dead" ? real * 0.35 : real;
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.drag) { const q = Math.exp(-dt * p.drag); p.vx *= q; p.vy *= q; } if (p.va) p.a += p.va * dt; } fx = fx.filter((p) => p.life > 0);
  if (state === "dead") { endT += real; if (endT > 1.1) over(); }
  if (state === "menu") { P.x = AW / 2 + Math.cos(T * 3.3) * 26; P.y = AH * 0.64 + Math.sin(T * 3.3) * 18; P.vx = -Math.sin(T * 3.3) * 150; P.vy = Math.cos(T * 3.3) * 60; swing(dt); trail(); return; }
  if (state !== "play") return;
  const [wx, wy] = wish(), q = 1 - Math.exp(-dt * 13); P.vx = lerp(P.vx, wx * RUN, q); P.vy = lerp(P.vy, wy * RUN, q); P.x = clamp(P.x + P.vx * dt, 34, AW - 34); P.y = clamp(P.y + P.vy * dt, 88, AH - 82);
  P.inv = Math.max(0, P.inv - dt); B.big = Math.max(0, B.big - dt); comboT -= dt; if (comboT <= 0) combo = 0; swing(dt); trail();
  if (!queue.length && !foes.length) { restT -= dt; if (restT <= 0) { nextWave(); restT = 0.8; } }
  spawnT -= dt; if (queue.length && spawnT <= 0 && foes.length < 5 + wave) { const k = queue.shift(); addFoe(k, ...edgeSpot(k === "copier" ? 110 : 60), k === "copier" ? 1.4 : 0.8); spawnT = Math.max(0.25, 0.8 - wave * 0.04); }
  const pace = Math.min(1.75, 0.95 + wave * 0.045), sp = Math.hypot(B.vx, B.vy);
  for (const o of foes) {
    if (o.wait > 0) { o.wait = Math.max(0, o.wait - dt); continue; }
    o.t += dt; o.hit = Math.max(0, o.hit - dt); o.cd = Math.max(0, o.cd - dt); o.stun = Math.max(0, o.stun - dt); const dx = P.x - o.x, dy = P.y - o.y, d = Math.hypot(dx, dy) || 1;
    let go = o.stun ? 0 : o.v * pace, ax = dx / d, ay = dy / d;
    if (o.k === "phone") { const s = Math.sin(o.t * 3.2) * 0.9; [ax, ay] = [ax - ay * s, ay + ax * s]; } // phones weave about
    if (o.k === "fax" || o.k === "copier") {
      if (o.k === "fax") { if (d < 290) go *= -0.7; else if (d < 360) go = 0; }
      o.shoot -= dt; if (o.shoot <= 0) { const n = o.k === "copier" ? 7 : 1, a0 = Math.atan2(dy, dx); o.shoot = o.k === "copier" ? 3.2 : rand(2.3, 3.2); for (let i = 0; i < n; i++) { const a = n > 1 ? a0 + (i / n) * TAU : a0; shots.push({ x: o.x + Math.cos(a) * o.r, y: o.y + Math.sin(a) * o.r, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, life: 6 }); } tone(760, 0.12, 0.05, "square", 340); o.puff = 0.2; }
    }
    o.puff = Math.max(0, (o.puff || 0) - dt); const k = 1 - Math.exp(-dt * (o.stun ? 2.4 : 6)); o.vx = lerp(o.vx, ax * go, k); o.vy = lerp(o.vy, ay * go, k);
    for (const z of foes) if (z !== o && !z.wait) { const ex = o.x - z.x, ey = o.y - z.y, e = Math.hypot(ex, ey) || 1, m = (o.r + z.r) * 0.94; if (e < m) { const w = o.k === "copier" ? 0.01 : 0.12; o.x += (ex / e) * (m - e) * w; o.y += (ey / e) * (m - e) * w; } }
    o.x = clamp(o.x + o.vx * dt, o.r, AW - o.r); o.y = clamp(o.y + o.vy * dt, o.r + 30, AH - o.r);
    // the monitor
    const bx = o.x - B.x, by = o.y - B.y, bd = Math.hypot(bx, by) || 1;
    if (bd < o.r + B.r && !o.cd) {
      if (sp > HIT) { const n = B.big > 0 ? 3 : sp > 1050 ? 3 : sp > 680 ? 2 : 1, mix = 0.55, hx = (B.vx / sp) * mix + (bx / bd) * (1 - mix), hy = (B.vy / sp) * mix + (by / bd) * (1 - mix), h = Math.hypot(hx, hy) || 1; damage(o, n, hx / h, hy / h, sp); if (o.hp > 0) { B.vx *= -0.25; B.vy *= -0.25; } else { B.vx *= 0.93; B.vy *= 0.93; } }
      else { o.vx += (bx / bd) * 90 * dt * 10; o.vy += (by / bd) * 90 * dt * 10; }
    }
    if (!o.dead && d < o.r + 24) hurt();
  }
  // wreckage keeps flying and takes the others with it
  for (const w of wrecks) {
    w.life -= dt; w.x += w.vx * dt; w.y += w.vy * dt; w.a += w.va * dt; const k = Math.exp(-dt * 1.6); w.vx *= k; w.vy *= k; const v = Math.hypot(w.vx, w.vy);
    if (w.x < w.r * 0.6 || w.x > AW - w.r * 0.6) { w.x = clamp(w.x, w.r * 0.6, AW - w.r * 0.6); w.vx *= -0.6; } if (w.y < w.r * 0.6 || w.y > AH - w.r * 0.6) { w.y = clamp(w.y, w.r * 0.6, AH - w.r * 0.6); w.vy *= -0.6; }
    if (v > 300) for (const o of foes) if (!o.dead && !o.wait && !o.cd) { const ex = o.x - w.x, ey = o.y - w.y, e = Math.hypot(ex, ey) || 1; if (e < o.r + w.r * 0.9) { damage(o, 1, (w.vx / v + ex / e) / 2, (w.vy / v + ey / e) / 2, v * 0.9); w.vx *= 0.6; w.vy *= 0.6; } }
  }
  wrecks = wrecks.filter((w) => { if (w.life > 0) return true; sparks(w.x, w.y, 6, [w.o.c, "#fff"], 260); return false; }); foes = foes.filter((o) => !o.dead);
  for (const b of shots) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; if (Math.hypot(b.x - B.x, b.y - B.y) < B.r + 14) { b.life = 0; paper(b.x, b.y, 2, 200); burst(0.1, 0.06, 2500, "highpass"); } else if (Math.hypot(b.x - P.x, b.y - P.y) < 34 && P.inv <= 0) { b.life = 0; hurt(); } }
  shots = shots.filter((b) => b.life > 0 && b.x > -20 && b.x < AW + 20 && b.y > -20 && b.y < AH + 20);
  drops = drops.filter((d) => { d.t += dt; if (Math.hypot(d.x - P.x, d.y - P.y - 30) > 72) return d.t < 9; if (d.k === "heart") hearts = Math.min(3, hearts + 1); else B.big = 8; fx.push({ k: "ring", x: P.x, y: P.y, vx: 0, vy: 0, r: 120, life: 0.35 }); for (let i = 0; i < 4; i++) tone(520 * Math.pow(1.25, i), 0.13, 0.06, "triangle", null, i * 0.06); return false; });
}
function trail() { B.trail.push([B.x, B.y, Math.hypot(B.vx, B.vy)]); if (B.trail.length > 34) B.trail.shift(); }
function over() {
  state = "over"; overAt = T; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-wrecker-best", String(best)); } catch {} }
  $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const box = (x, y, w, h, r, c) => { rr(x - 4, y - 4, w + 8, h + 8, r + 3, OUT); rr(x, y, w, h, r, c); };
const shadow = (x, y, w) => { ctx.fillStyle = "rgba(120,70,0,.2)"; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.3, 0, 0, TAU); ctx.fill(); };
function eyes(x, y, gap, r, lx, ly) { for (const s of [-1, 1]) { const ex = x + s * gap; dot(ex, y, r + 2.5, OUT); dot(ex, y, r, "#fff"); dot(ex + lx * r * 0.4, y + ly * r * 0.4, r * 0.5, OUT); ctx.strokeStyle = OUT; ctx.lineWidth = r * 0.55; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(ex - r * 1.1, y - r * (s < 0 ? 1.5 : 0.7)); ctx.lineTo(ex + r * 1.1, y - r * (s < 0 ? 0.7 : 1.5)); ctx.stroke(); } }
function drawFoe(o, sad) {
  const r = o.r, c = o.hit > 0 ? "#fff" : o.c, d = o.hit > 0 ? "#fff" : o.d, l = Math.atan2(P.y - o.y, P.x - o.x), lx = sad ? 0 : Math.cos(l), ly = sad ? 0 : Math.sin(l), step = Math.sin(o.t * 12) * 5;
  if (!sad) for (const s of [-1, 1]) rr(s * r * 0.5 - 8, r * 0.72 - s * step, 16, 14, 5, OUT);
  if (o.k === "printer") {
    box(-r * 0.62, -r * 1.25, r * 1.24, r * 0.7, 3, "#fff"); ctx.fillStyle = "#c9c3b6"; for (let i = 0; i < 3; i++) ctx.fillRect(-r * 0.42, -r * 1.1 + i * 7, r * (0.84 - i * 0.2), 3);
    box(-r, -r * 0.62, r * 2, r * 1.4, 9, c); rr(-r, r * 0.3, r * 2, r * 0.48, 8, d); eyes(0, -r * 0.1, r * 0.36, r * 0.21, lx, ly); rr(-r * 0.6, r * 0.42, r * 1.2, 8, 3, OUT); dot(r * 0.78, -r * 0.42, 4, "#3ad17a");
  } else if (o.k === "phone") {
    box(-r * 0.9, -r * 0.35, r * 1.8, r * 1.15, 11, c); rr(-r * 0.9, r * 0.35, r * 1.8, r * 0.45, 9, d); const j = Math.sin(o.t * 40) * 3; ctx.save(); ctx.translate(0, -r * 0.72 + j * 0.5); ctx.rotate(j * 0.03); box(-r * 1.15, -7, r * 2.3, 14, 7, c); box(-r * 1.2, -7, 18, 22, 7, c); box(r * 1.2 - 18, -7, 18, 22, 7, c); ctx.restore(); eyes(0, r * 0.12, r * 0.38, r * 0.23, lx, ly);
  } else if (o.k === "fax") {
    const p = 1 + (o.puff || 0) * 0.6; ctx.save(); ctx.scale(p, p); box(-r * 0.95, -r * 0.7, r * 1.9, r * 1.5, 14, c); rr(-r * 0.95, r * 0.3, r * 1.9, r * 0.5, 12, d); dot(lx * 6, -r * 0.1 + ly * 5, r * 0.44, OUT); dot(lx * 6, -r * 0.1 + ly * 5, r * 0.34, "#fff"); dot(lx * 11, -r * 0.1 + ly * 10, r * 0.17, OUT); rr(-r * 0.55, r * 0.48, r * 1.1, 8, 3, OUT); ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(r * 0.6, -r * 0.7); ctx.lineTo(r * 0.8, -r * 1.25); ctx.stroke(); dot(r * 0.8, -r * 1.25, 6, "#ff5a4e"); ctx.restore();
  } else if (o.k === "shredder") {
    box(-r * 0.85, -r * 0.2, r * 1.7, r * 1.05, 7, "#8892ab"); box(-r, -r * 0.95, r * 2, r * 0.95, 10, c); rr(-r, -r * 0.3, r * 2, r * 0.3, 8, d); eyes(0, -r * 0.55, r * 0.4, r * 0.2, lx, ly);
    ctx.fillStyle = OUT; ctx.fillRect(-r * 0.75, r * 0.12, r * 1.5, r * 0.42); ctx.fillStyle = "#fff"; const m = (o.t * 30) % 13; for (let x = -r * 0.75; x < r * 0.7; x += 13) { ctx.beginPath(); ctx.moveTo(x, r * 0.12); ctx.lineTo(x + 12, r * 0.12); ctx.lineTo(x + 6, r * 0.32); ctx.fill(); ctx.beginPath(); ctx.moveTo(x + 6 - m * 0.3, r * 0.54); ctx.lineTo(x + 13 - m * 0.3, r * 0.54); ctx.lineTo(x + 9 - m * 0.3, r * 0.36); ctx.fill(); }
  } else {
    const p = 1 + (o.puff || 0) * 0.4; ctx.save(); ctx.scale(p, p); box(-r * 1.02, -r * 0.92, r * 2.04, r * 0.3, 8, "#eafffb"); box(-r, -r * 0.6, r * 2, r * 1.45, 14, c); rr(-r, r * 0.4, r * 2, r * 0.45, 12, d); ctx.fillStyle = `rgba(255,255,255,${0.5 + Math.sin(o.t * 7) * 0.4})`; ctx.fillRect(-r * 0.9 + ((o.t * 60) % (r * 1.7)), -r * 0.62, 12, 7);
    eyes(0, -r * 0.12, r * 0.36, r * 0.2, lx, ly); ctx.strokeStyle = OUT; ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.beginPath(); for (let i = 0; i < 7; i++) ctx.lineTo((i - 3) * r * 0.17, r * (i % 2 ? 0.26 : 0.4)); ctx.stroke(); ctx.restore();
  }
  if (!sad && o.max > 1 && o.hp < o.max) { const w = r * 1.5; rr(-w / 2 - 3, -r * 1.5 - 3, w + 6, 14, 7, OUT); rr(-w / 2, -r * 1.5, Math.max(6, (w * o.hp) / o.max), 8, 4, "#ff5a4e"); }
}
function drawMonitor() {
  const s = B.r / 40, sp = Math.hypot(B.vx, B.vy), hot = sp > HIT; ctx.save(); ctx.translate(B.x, B.y); ctx.rotate(Math.sin(B.a) * 0.5 + B.va * 0.03); ctx.scale(s, s);
  if (hot) { ctx.globalAlpha = clamp((sp - HIT) / 700, 0.15, 0.7); dot(0, 0, 60, sp > 1050 ? "#ff5a4e" : "#fff"); ctx.globalAlpha = 1; }
  box(-24, 24, 48, 12, 4, "#b0a58f"); box(-42, -36, 84, 64, 12, "#d8cdb8"); rr(-42, 14, 84, 14, 9, "#b0a58f"); rr(-33, -28, 66, 44, 11, OUT); rr(-30, -25, 60, 38, 9, sp > 1050 ? "#5a1512" : "#12402a"); const c = sp > 1050 ? "#ff8a7d" : "#5dff9b"; ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = 5; ctx.lineCap = "round";
  if (hot) { for (const q of [-1, 1]) { ctx.beginPath(); ctx.moveTo(q * 20, -18); ctx.lineTo(q * 7, -11); ctx.stroke(); } ctx.beginPath(); ctx.arc(0, -4, 9, 0.1, Math.PI - 0.1); ctx.fill(); } else { ctx.fillRect(-14, -16, 6, 9); ctx.fillRect(8, -16, 6, 9); ctx.beginPath(); ctx.moveTo(-8, 3); ctx.lineTo(8, 3); ctx.stroke(); }
  ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.beginPath(); ctx.moveTo(-26, -21); ctx.lineTo(-6, -21); ctx.lineTo(-26, 2); ctx.fill(); dot(32, 21, 3, "#3ad17a"); ctx.restore();
}
function drawTrail() {
  const t = B.trail; ctx.lineCap = "round"; for (let i = 1; i < t.length; i++) { const v = t[i][2]; if (v < HIT) continue; const q = i / t.length; ctx.globalAlpha = q * q * clamp((v - HIT) / 500, 0.2, 0.75); ctx.strokeStyle = v > 1050 ? "#ff5a4e" : "#fff"; ctx.lineWidth = B.r * 1.5 * q; ctx.beginPath(); ctx.moveTo(t[i - 1][0], t[i - 1][1]); ctx.lineTo(t[i][0], t[i][1]); ctx.stroke(); } ctx.globalAlpha = 1;
}
function drawFloor() {
  ctx.fillStyle = "#ffd76b"; ctx.fillRect(-60, -60, AW + 120, AH + 120); ctx.fillStyle = "#ffce52"; const s = 104, ox = (AW / 2) % (s * 2), oy = (AH / 2) % (s * 2); for (let y = -s * 2 + oy, j = 0; y < AH + s; y += s, j++) for (let x = -s * 2 + ox + (j % 2) * s; x < AW + s; x += s * 2) rr(x + 3, y + 3, s - 6, s - 6, 12, "#ffce52");
}
function drawCable(h) {
  // slack hangs loose, a fast swing pulls it dead straight
  const dx = B.x - h.x, dy = B.y - h.y, d = Math.hypot(dx, dy) || 1, sag = Math.max(0, ROPE - d) * 0.6 * (1 - B.taut); ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.quadraticCurveTo(h.x + dx / 2, h.y + dy / 2 + sag, B.x - (dx / d) * B.r * 0.8, B.y - (dy / d) * B.r * 0.8); ctx.lineCap = "round"; ctx.strokeStyle = OUT; ctx.lineWidth = 12; ctx.stroke(); ctx.strokeStyle = "#2f7bff"; ctx.lineWidth = 7; ctx.stroke();
}
function poseCarter(dt) {
  const c = carter, v = Math.hypot(P.vx, P.vy), pull = clamp(Math.hypot(B.vx, B.vy) / 1100, 0, 1), side = clamp((B.x - P.x) / ROPE, -1, 1); let t;
  if (state === "dead" || state === "over") t = { ...POSE.sad };
  else {
    if (Math.abs(P.vx) > 50) c.face = Math.sign(P.vx); P.q += v * dt * 0.034; t = v > 40 ? { ...walkPose(P.q, clamp(v / 320, 0.3, 1)) } : { ...POSE.guard, l0: -0.35, k0: -0.2, l1: 0.4, k1: -0.3 };
    t.lean = (v > 40 ? 0.12 : 0.04) - side * c.face * pull * 0.4; t.head = -t.lean * 0.6; t.a0 = 0.5; t.e0 = 1; // leans away from the weight
  }
  const k = 1 - Math.exp(-dt * 18); for (const n of KEYS) if (n !== "a1" && n !== "e1") c.rig[n] = lerp(c.rig[n], t[n] ?? 0, k); c.rig.rot = 0; c.x = P.x;
  // the far arm holds the cable, so it never crosses his face
  let j = joints(c.rig); c.y = P.y - j.hip.y - 8; const sx = P.x + j.A1.sh.x * c.face, sy = c.y + j.A1.sh.y; if (state === "dead" || state === "over") { c.rig.a1 = lerp(c.rig.a1, 0.3, k); c.rig.e1 = lerp(c.rig.e1, 0.1, k); } else { c.rig.a1 = Math.atan2((B.x - sx) * c.face, B.y - sy); c.rig.e1 = 0; }
  j = joints(c.rig); return { x: P.x + j.A1.hand.x * c.face, y: c.y + j.A1.hand.y };
}
function draw(dt) {
  const s = shake * 24; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, rand(-s, s) * DPR, rand(-s, s) * DPR); drawFloor();
  for (const o of foes) if (o.wait > 0) { const q = 1 - o.wait / (o.k === "copier" ? 1.4 : 0.8); ctx.strokeStyle = "#fff"; ctx.lineWidth = 7; ctx.setLineDash([16, 12]); ctx.lineDashOffset = -T * 80; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (0.4 + q * 0.8), 0, TAU); ctx.stroke(); ctx.setLineDash([]); dot(o.x, o.y, o.r * q * 0.6, o.d); }
  for (const o of foes) if (!o.wait) shadow(o.x, o.y + o.r + 4, o.r * 1.05); shadow(P.x, P.y + 74, 46); shadow(B.x, B.y + B.r + 6, B.r); drawTrail();
  for (const d of drops) { const y = d.y + Math.sin(d.t * 5) * 6, al = d.t > 7 && Math.sin(d.t * 20) > 0 ? 0.35 : 1; ctx.globalAlpha = al; dot(d.x, y, 31, OUT); dot(d.x, y, 27, "#fff"); if (d.k === "heart") heart(d.x, y + 2, 1.5, "#ff5a4e"); else { rr(d.x - 16, y - 14, 32, 24, 5, OUT); rr(d.x - 12, y - 10, 24, 16, 3, "#5dff9b"); rr(d.x - 9, y + 11, 18, 5, 2, OUT); } ctx.globalAlpha = 1; }
  const hand = poseCarter(dt), me = () => { drawFighter(ctx, carter, T, { alpha: P.inv > 0.1 && state === "play" && Math.sin(T * 40) > 0.2 ? 0.45 : 1 }); }, behind = B.y < P.y + 10;
  const list = foes.filter((o) => !o.wait).map((o) => [o.y + o.r, () => { ctx.save(); ctx.translate(o.x, o.y - Math.abs(Math.sin(o.t * 6)) * (o.k === "copier" ? 4 : 9)); drawFoe(o); ctx.restore(); }]);
  list.push([P.y + 60, () => { if (behind) drawCable(hand); me(); if (!behind) drawCable(hand); }], [B.y + B.r + (behind ? 0 : 1), drawMonitor]); list.sort((a, b) => a[0] - b[0]); for (const l of list) l[1]();
  for (const w of wrecks) { ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.a); const q = clamp(w.life * 4, 0.2, 1); ctx.scale(q, q); drawFoe(w.o, true); ctx.restore(); }
  for (const b of shots) { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.lineJoin = "round"; ctx.fillStyle = "#fff"; ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-15, -14); ctx.lineTo(-8, 0); ctx.lineTo(-15, 14); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-8, 0); ctx.stroke(); ctx.restore(); }
  for (const p of fx) {
    ctx.globalAlpha = clamp(p.life * 3, 0, 1);
    if (p.k === "dot") dot(p.x, p.y, p.r * clamp(p.life * 4, 0.2, 1), p.c);
    else if (p.k === "paper") { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.scale(1, Math.cos(T * 9 + p.t)); ctx.fillStyle = "#fff"; ctx.fillRect(-9, -12, 18, 24); ctx.fillStyle = "#d5cfc2"; ctx.fillRect(-6, -7, 12, 2); ctx.fillRect(-6, -2, 9, 2); ctx.restore(); }
    else if (p.k === "ring") { const q = 1 - p.life / 0.35; ctx.strokeStyle = "#fff"; ctx.lineWidth = 26 * (1 - q) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.35 + 0.65 * Math.sqrt(clamp(q, 0, 1))), 0, TAU); ctx.stroke(); }
    else if (p.k === "pop") { ctx.font = `900 ${[34, 50, 130][p.big]}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = p.big > 1 ? 18 : 10; ctx.strokeStyle = p.big > 1 ? OUT : "#fff"; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.s, p.x, p.y); }
  }
  ctx.globalAlpha = 1; if (stick && state === "play") { dot(stick.x0, stick.y0, 62, "rgba(255,255,255,.3)"); dot(stick.x, stick.y, 26, "rgba(255,255,255,.75)"); }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (flash > 0) { ctx.fillStyle = `rgba(255,90,78,${flash * 0.5})`; ctx.fillRect(0, 0, W, H); }
  if (state !== "play" && state !== "dead") return;
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50);
  if (combo > 1) { ctx.font = "900 24px system-ui"; ctx.lineWidth = 7; ctx.strokeText(`×${combo}`, W / 2, 80); ctx.fillText(`×${combo}`, W / 2, 80); }
  for (let i = 0; i < 3; i++) heart(W - 26 - i * 30, 32, 1, i < hearts ? "#ff5a4e" : "rgba(20,20,22,.2)");
}
function heart(x, y, s, c) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, 11); ctx.bezierCurveTo(-20, -3, -9, -17, 0, -5); ctx.bezierCurveTo(9, -17, 20, -3, 0, 11); ctx.fill(); ctx.restore(); }

let last = performance.now(), accT = 0;
function frame(t) {
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; accT += dt; while (accT >= STEP) { sim(STEP); accT -= STEP; }
  if (whoosh) { const v = state === "play" ? Math.hypot(B.vx, B.vy) : 0; whoosh.g.gain.setTargetAtTime(clamp((v - 250) / 1200, 0, 1) * 0.12, ac.currentTime, 0.05); whoosh.f.frequency.setTargetAtTime(200 + v * 0.55, ac.currentTime, 0.05); }
  draw(dt); requestAnimationFrame(frame);
}
resize(); requestAnimationFrame(frame);
