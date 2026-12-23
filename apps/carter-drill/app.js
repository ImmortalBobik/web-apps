// Carter Drill — Carter hangs on to a giant power drill and burrows through floating blobs of thermal
// paste. Steering is the only control: build speed inside, burst out, fly the gap, dive into the next.
import { POSE, KEYS, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416", wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), pick = (a) => a[Math.floor(Math.random() * a.length)];
let W = 0, H = 0, DPR = 1, Z = 1, VW = 1000, VH = 820;
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / 680, H / 860) || 1; VW = W / Z || 1000; VH = H / Z || 820;
}

/* ---------- tuning ---------- */
const STEP = 1 / 240, SEA = 900, G = 900, DIG = 640, TURN = 5.2, BURST = 1.24, HOLD = 4.6, MELT = 2.2;
const PASTE = [["#4fe0b5", "#27b48b", "#8ff2d5"], ["#ff9ecb", "#e0699f", "#ffc9e2"], ["#7cc7ff", "#4797dc", "#b5e0ff"], ["#ffd45e", "#e0a92a", "#ffe79c"]];

/* ---------- state ---------- */
let state = "menu", T = 0, score = 0, best = 0, hearts = 3, isles = [], chips = [], bugs = [], caps = [], worms = [], hearts2 = [], fx = [], made = 0, reached = 0, shake = 0, freeze = 0, endT = 0, overAt = 0, combo = 0, comboT = 0, flash = 0;
try { best = +localStorage.getItem("carter-drill-best") || 0; } catch {}
const P = { x: 0, y: 0, vx: 0, vy: 0, a: 0, turn: 0, inn: null, inv: 0, spin: 0, burst: 0, trail: [] }, cam = { x: 0, y: 500 };
const carter = { kind: "carter", size: 0.92, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, headScale: 1.16 };
new ResizeObserver(resize).observe(canvas);

function makeIsle(x0, cy, kind, n) {
  const cs = [], tight = Math.max(0.74, 1 - n * 0.012);
  if (kind === "ring") for (let i = 0; i < 11; i++) cs.push({ x: 245 + Math.cos((i / 11) * TAU) * 165, y: Math.sin((i / 11) * TAU) * 165, r: 94 });
  else if (kind === "wave") { const s = Math.random() < 0.5 ? 1 : -1; for (let i = 0; i < 8; i++) cs.push({ x: 90 + i * 82, y: s * Math.sin(i * 0.95) * 78, r: 112 * tight }); }
  else { const k = kind === "start" ? 6 : 3 + Math.floor(rand(0, 3)); for (let i = 0; i < k; i++) cs.push({ x: 120 + i * 92, y: rand(-45, 45), r: (kind === "start" ? 150 : rand(112, 158)) * tight }); }
  let lo = 1e9, hi = -1e9; for (const c of cs) { lo = Math.min(lo, c.x - c.r); hi = Math.max(hi, c.x + c.r); }
  for (const c of cs) { c.x += x0 - lo; c.y += cy; c.q = rand(0, TAU); }
  return { cs, x0, x1: x0 + hi - lo, cx: x0 + (hi - lo) / 2, cy, t: -1, k: 1, w: 0, kind, n, c: PASTE[Math.floor(n / 7) % PASTE.length], cuts: [] };
}
function addIsle() {
  const p = isles[isles.length - 1], n = made++;
  if (!p) { isles.push(makeIsle(-330, 560, "start", 0)); return; }
  const gap = Math.min(370, 125 + n * 10) + rand(-25, 45), cy = clamp(p.cy + rand(-170, 170), 350, 660), r = Math.random(), kind = n > 3 && r < 0.2 ? "ring" : n > 2 && r < 0.48 ? "wave" : "blob";
  const s = makeIsle(p.x1 + gap, cy, kind, n), mx = p.x1 + gap / 2, top = Math.min(p.cy, cy); isles.push(s);
  // what waits in the gap
  const g = Math.random();
  if (n > 5 && g < 0.27) worms.push({ x: mx, dir: Math.random() < 0.5 ? 1 : -1, t: rand(-1.2, 0), top: top - 60, segs: [] });
  else if (n > 1 && g < 0.72) { const m = n > 7 && Math.random() < 0.4 ? 2 : 1; for (let i = 0; i < m; i++) bugs.push({ x: mx + (i - (m - 1) / 2) * 120, y: top - rand(70, 160), q: rand(0, TAU), r: 30 }); }
  else for (let i = 0; i < 5; i++) { const q = i / 4; chips.push({ x: lerp(p.x1 - 10, s.x0 + 10, q), y: lerp(p.cy, cy, q) - Math.sin(q * Math.PI) * 130 - 40, q: i }); }
  if (kind === "ring") { if (Math.random() < 0.6) bugs.push({ x: s.cx, y: cy, q: 0, r: 30 }); else for (let i = 0; i < 5; i++) chips.push({ x: s.cx + Math.cos((i / 5) * TAU) * 38, y: cy + Math.sin((i / 5) * TAU) * 38, q: i }); }
  else for (let i = 0; i < s.cs.length; i += kind === "wave" ? 2 : 1) if (Math.random() < 0.55) chips.push({ x: s.cs[i].x, y: s.cs[i].y + rand(-35, 35), q: i });
  if (n > 4 && n % 8 === 0) hearts2.push({ x: mx, y: top - 130, q: 0 });
  if (n > 3) for (let i = 0; i < (n > 12 ? 2 : 1); i++) if (Math.random() < Math.min(0.85, 0.2 + n * 0.03)) { const c = pick(s.cs), m = n > 8 && Math.random() < 0.5 ? 70 : 0; caps.push({ ox: c.x, oy: c.y + rand(-60, 60), x: c.x, y: c.y, m, q: rand(0, TAU), r: 32 }); }
  chips = chips.filter((c) => !caps.some((k) => Math.hypot(k.ox - c.x, k.oy - c.y) < 90));
}
function world() { isles = []; chips = []; bugs = []; caps = []; worms = []; hearts2 = []; fx = []; made = reached = 0; Object.assign(P, { x: 0, y: 560, vx: 420, vy: 60, a: 0.1, turn: 0, inn: null, inv: 0, trail: [] }); addIsle(); }
function start() {
  audio(); world(); for (let i = 0; i < 4; i++) addIsle(); state = "play"; score = combo = comboT = 0; hearts = 3; endT = freeze = 0; stick = null; cam.x = P.x; $("#ui").classList.add("hide");
}

/* ---------- input: steer ---------- */
const box0 = $("#wrap"), keys = new Set(); let mouse = null, stick = null, botAim = null;
const pos = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / Z, (e.clientY - r.top) / Z]; };
box0.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a") || state !== "play") return; const [x, y] = pos(e); if (e.pointerType === "mouse") { mouse = [x, y]; return; } stick = { id: e.pointerId, x0: x, y0: y, x, y }; mouse = null; try { box0.setPointerCapture(e.pointerId); } catch {} });
box0.addEventListener("pointermove", (e) => {
  const [x, y] = pos(e); if (e.pointerType === "mouse") { mouse = [x, y]; return; } if (!stick || e.pointerId !== stick.id) return;
  stick.x = x; stick.y = y; const dx = x - stick.x0, dy = y - stick.y0, d = Math.hypot(dx, dy); if (d > 70) { stick.x0 = x - (dx / d) * 70; stick.y0 = y - (dy / d) * 70; }
});
for (const ev of ["pointerup", "pointercancel"]) box0.addEventListener(ev, (e) => { if (stick && e.pointerId === stick.id) stick = null; });
box0.addEventListener("contextmenu", (e) => e.preventDefault());
const DIRS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
addEventListener("keydown", (e) => { if (DIRS[e.code]) { keys.add(e.code); mouse = null; e.preventDefault(); } else if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat && (state === "menu" || (state === "over" && T - overAt > 0.4))) start(); } });
addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => { keys.clear(); stick = null; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = "steer the drill · don't touch the coolant";
const view = () => [cam.x - VW * 0.5, cam.y - VH * 0.5];
function wish() {
  // the direction he should drill in, or null to keep going straight
  if (state === "menu") { const c = isles[0], a = Math.atan2(P.y - c.cy, (P.x - c.cx) * 0.55); return a + 1.75; }
  if (botAim !== null) return botAim; let x = 0, y = 0;
  if (stick) { x = stick.x - stick.x0; y = stick.y - stick.y0; if (Math.hypot(x, y) < 10) return null; }
  else if (keys.size) for (const k of keys) { x += DIRS[k][0]; y += DIRS[k][1]; }
  else if (mouse) { const [vx, vy] = view(); x = mouse[0] + vx - P.x; y = mouse[1] + vy - P.y; if (Math.hypot(x, y) < 24) return null; }
  return x || y ? Math.atan2(y, x) : null;
}

/* ---------- sound ---------- */
let ac, noise, motor;
function audio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = "sawtooth"; o.frequency.value = 70; f.type = "lowpass"; f.frequency.value = 500; g.gain.value = 0; o.connect(f).connect(g).connect(ac.destination); o.start(); motor = { o, f, g };
    }
    ac.resume();
  } catch {}
}
function tone(f, len, vol = 0.08, type = "square", f2, wait = 0) { if (!ac || ac.state !== "running") return; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t, rand(0, 0.3)); n.stop(t + len); }

/* ---------- the run ---------- */
const splat = (x, y, a, n, cols, sp, spread = 0.9) => { for (let i = 0; i < n; i++) { const b = a + rand(-spread, spread), v = rand(0.25, 1) * sp; fx.push({ k: "dot", x: x + rand(-14, 14), y: y + rand(-14, 14), vx: Math.cos(b) * v, vy: Math.sin(b) * v, g: 1100, r: rand(4, 13), c: cols[i % cols.length], life: rand(0.4, 0.9) }); } };
const pop = (x, y, s, big) => fx.push({ k: "pop", x, y, vx: 0, vy: -80, s, big, life: 0.8 });
const inside = (s, x, y) => s.k > 0.05 && s.cs.some((c) => Math.hypot(c.x - x, c.y - y) < c.r * s.k + 10);
function gain(n, x, y) { combo++; comboT = 2; const v = n * Math.min(combo, 20); score += v; pop(x, y - 40, `+${v}`, combo > 4 ? 1 : 0); tone(420 * Math.pow(1.0595, Math.min(combo, 24)), 0.14, 0.07, "triangle", 640 * Math.pow(1.0595, Math.min(combo, 24))); }
function hurt(x, y) {
  if (P.inv > 0 || state !== "play") return false; hearts--; P.inv = 1.6; shake = 0.55; flash = 0.5; combo = 0; freeze = 0.06; burst(0.5, 0.4, 700); tone(220, 0.4, 0.12, "sawtooth", 60); splat(x, y, -Math.PI / 2, 14, ["#ff5a4e", "#fff"], 600, 3);
  if (hearts <= 0) { state = "dead"; endT = 0; stick = null; } return true;
}
function nextIsle() { return isles.find((s) => s.x0 > P.x + 60 && s.k > 0.5) || isles[isles.length - 1]; }
function sim(real) {
  T += real; shake = Math.max(0, shake - real); flash = Math.max(0, flash - real); if (freeze > 0) { freeze -= real; return; }
  const dt = state === "dead" ? real * 0.45 : state === "play" ? real * Math.min(1.1, 0.78 + reached * 0.011) : real * 0.8; // everything speeds up the further he gets
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += p.g * dt; } fx = fx.filter((p) => p.life > 0 && p.y < SEA + 60);
  if (state === "dead") { endT += real; if (endT > 1.1) over(); }
  if (state === "over") return;
  P.inv = Math.max(0, P.inv - dt); P.burst = Math.max(0, P.burst - dt); comboT -= dt; if (comboT <= 0) combo = 0;
  const want = state === "dead" ? null : wish(), was = P.inn, now = state === "dead" ? null : isles.find((s) => inside(s, P.x, P.y)) || null; let sp = Math.hypot(P.vx, P.vy);
  if (now) {
    // drilling: he goes where the drill points
    if (!was) { P.a = Math.atan2(P.vy, P.vx); now.w = 1; splat(P.x, P.y, P.a + Math.PI, 12, now.c, sp * 0.8); burst(0.35, 0.2, 700); tone(160, 0.14, 0.09, "sine", 70); shake = Math.max(shake, 0.1); }
    if (now.t < 0) { now.t = 0; if (now.n > reached) { reached = now.n; score += 10; } }
    const da = want === null ? 0 : wrap(want - P.a), rate = clamp(da * 11, -TURN, TURN) * (sp > 700 ? 1.5 : 1); P.a = wrap(P.a + rate * dt); P.turn = lerp(P.turn, rate / TURN, 1 - Math.exp(-dt * 9));
    sp = lerp(sp, DIG, 1 - Math.exp(-dt * (sp > DIG ? 9 : 3.2))); P.vx = Math.cos(P.a) * sp; P.vy = Math.sin(P.a) * sp; const c = now.cuts, l = c[c.length - 1]; if (!l || Math.hypot(l[0] - P.x, l[1] - P.y) > 12) c.push([P.x, P.y, !was || !l]); if (c.length > 260) c.shift();
    if (Math.random() < dt * 34) { const b = P.a + Math.PI; fx.push({ k: "dot", x: P.x + Math.cos(P.a) * 95, y: P.y + Math.sin(P.a) * 95, vx: Math.cos(b + rand(-1, 1)) * 320, vy: Math.sin(b + rand(-1, 1)) * 320, g: 300, r: rand(4, 9), c: now.c[Math.random() < 0.5 ? 1 : 2], life: 0.35, back: 1 }); }
  } else {
    if (was) { const b = P.vy < 60 ? BURST : 0.8; P.vx *= b; P.vy *= b; was.w = 1; P.burst = 0.35; splat(P.x, P.y, P.a, 16, was.c, sp * 1.1, 0.7); burst(0.3, 0.25, 1400); tone(240, 0.22, 0.08, "triangle", 520); }
    // flying: gravity, with a little lean from the steering
    P.vy += G * dt; if (want !== null) { P.vx += Math.cos(want) * 430 * dt; P.vy += Math.sin(want) * (Math.sin(want) < 0 ? 520 : 380) * dt; } P.vx = clamp(P.vx, -700, 850); P.vy = clamp(P.vy, -1100, 860);
    const da = wrap(Math.atan2(P.vy, P.vx) - P.a), step = da * (1 - Math.exp(-dt * 11)); P.a = wrap(P.a + step); P.turn = lerp(P.turn, clamp(step / dt / 6, -1, 1), 1 - Math.exp(-dt * 9));
  }
  P.inn = now; P.x += P.vx * dt; P.y += P.vy * dt; P.spin += dt * (now ? 26 : 13);
  for (const s of isles) { s.w = Math.max(0, s.w - dt * 1.4); if (s.t >= 0 && state === "play") { s.t += dt; if (s.t > HOLD) { s.k = 1 - (s.t - HOLD) / MELT; if (Math.random() < dt * 16) { const c = pick(s.cs); fx.push({ k: "dot", x: c.x + rand(-1, 1) * c.r * 0.7, y: c.y + c.r * s.k * 0.7, vx: 0, vy: 60, g: 900, r: rand(5, 12), c: s.c[0], life: 1.2 }); } } } }
  if (state === "menu") { cam.x = isles[0].cx; cam.y = isles[0].cy - VH * 0.13; return; }
  const lead = clamp(P.vx * 0.22, -60, 150) + VW * 0.1; cam.x = lerp(cam.x, P.x + lead, 1 - Math.exp(-dt * 5)); cam.y = lerp(cam.y, Math.min(P.y + P.vy * 0.08, SEA + 110 - VH / 2), 1 - Math.exp(-dt * 6));
  if (state !== "play") return;
  while (isles[isles.length - 1].x0 < P.x + 2600) addIsle();
  const far = P.x - 1500; isles = isles.filter((s) => s.k > 0.05 && s.x1 > far); for (const l of [chips, bugs, caps, worms]) for (let i = l.length; i--;) if (l[i].x < far) l.splice(i, 1);
  // boiling coolant: ouch, straight back up toward the next blob
  if (P.y > SEA - 14 && P.vy > 0) {
    splat(P.x, SEA, -Math.PI / 2, 24, ["#ff5a4e", "#ff9a4e", "#ffd45e"], 900, 0.6); P.inv = 0; if (hurt(P.x, P.y) && hearts > 0) { const s = nextIsle(), c = s.cs[Math.min(1, s.cs.length - 1)], t = 1.55; P.vy = clamp((c.y - 40 - P.y) / t - (G * t) / 2, -1100, -700); P.vx = clamp((c.x - P.x) / t, -500, 780); } else { P.vx *= 0.3; P.vy = -560; }
  }
  const dx = Math.cos(P.a), dy = Math.sin(P.a), hx = P.x + dx * 40, hy = P.y + dy * 40, near = (o, r) => Math.hypot(o.x - hx, o.y - hy) < r || Math.hypot(o.x - P.x - dx * 105, o.y - P.y - dy * 105) < r * 0.75;
  chips = chips.filter((c) => { if (!near(c, 72)) return true; gain(1, c.x, c.y); for (let i = 0; i < 4; i++) fx.push({ k: "dot", x: c.x, y: c.y, vx: rand(-200, 200), vy: rand(-200, 200), r: 5, c: "#ffd45e", life: 0.3 }); return false; });
  hearts2 = hearts2.filter((h) => { if (!near(h, 80)) return h.x > far; if (hearts < 3) hearts++; else gain(10, h.x, h.y); fx.push({ k: "ring", x: h.x, y: h.y, vx: 0, vy: 0, r: 120, life: 0.35 }); for (let i = 0; i < 4; i++) tone(520 * Math.pow(1.25, i), 0.13, 0.06, "triangle", null, i * 0.06); return false; });
  bugs = bugs.filter((b) => {
    b.q += dt; if (!near(b, b.r + 40)) return true; gain(5, b.x, b.y); splat(b.x, b.y, P.a, 16, ["#8b5cf6", "#5b34c4", "#fff"], 700, 1.4); shake = Math.max(shake, 0.2); freeze = 0.045; burst(0.45, 0.2, 1200);
    if (!now) { P.vy = Math.min(P.vy, -440); P.vx = Math.max(P.vx, 420); P.burst = 0.35; } return false; // a bug is also a springboard
  });
  caps = caps.filter((c) => { c.q += dt * 1.6; c.x = c.ox + Math.cos(c.q) * c.m; c.y = c.oy + Math.sin(c.q) * c.m; if (Math.hypot(c.x - hx, c.y - hy) > c.r + 32 || !hurt(c.x, c.y)) return true; fx.push({ k: "ring", x: c.x, y: c.y, vx: 0, vy: 0, r: 150, life: 0.35 }); splat(c.x, c.y, 0, 18, ["#ff5a4e", "#ffd45e", "#fff"], 700, 3.1); return false; });
  // the computer worm leaps out of the coolant: drill its body, keep clear of its teeth
  worms = worms.filter((w) => {
    w.t += dt; const D = 1.9, R = 3.1; if (w.t > R) w.t = 0; const at = (t) => { const q = t / D; return q < 0 || q > 1 ? null : { x: w.x + w.dir * (q - 0.5) * 230, y: SEA + 60 - Math.sin(q * Math.PI) * (SEA + 60 - w.top) }; };
    w.warn = w.t < 0 ? 0 : clamp((w.t - (R - 0.7)) / 0.7, 0, 1); w.segs = []; for (let i = 0; i < 9; i++) { const s = at(w.t - i * 0.055); if (s) w.segs.push({ ...s, i }); }
    for (const s of w.segs) { const d = Math.hypot(s.x - hx, s.y - hy); if (s.i === 0) { if (d < 62 && hurt(s.x, s.y)) return true; } else if (d < 60 && P.inv <= 0) { gain(15, s.x, s.y); for (const z of w.segs) splat(z.x, z.y, rand(0, TAU), 6, ["#b8e04a", "#7fae1f", "#fff"], 520, 2); shake = 0.4; freeze = 0.08; burst(0.5, 0.35, 900); P.vy = Math.min(P.vy, -480); P.burst = 0.35; return false; } }
    return true;
  });
}
function over() {
  state = "over"; overAt = T; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-drill-best", String(best)); } catch {} }
  $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
function blobPath(s, grow, ox = 0, oy = 0, mul = 1) { ctx.beginPath(); for (const c of s.cs) { const r = Math.max(1, (c.r + Math.sin(T * 2.2 + c.q) * 3 + Math.sin(T * 24 + c.q * 3) * 7 * s.w) * s.k * mul + grow); ctx.moveTo(c.x + ox + r, c.y + oy); ctx.arc(c.x + ox, c.y + oy, r, 0, TAU); } }
function drawIsle(s) {
  const j = s.t > HOLD - 1 && s.k > 0 ? Math.sin(T * 50) * 2.5 : 0; ctx.save(); ctx.translate(j, 0);
  ctx.fillStyle = OUT; blobPath(s, 6); ctx.fill(); ctx.fillStyle = s.c[1]; blobPath(s, 0); ctx.fill(); ctx.save(); blobPath(s, 0); ctx.clip();
  ctx.fillStyle = s.c[0]; blobPath(s, 0, -4, -13, 0.97); ctx.fill();
  // the tunnel he has dug
  if (s.cuts.length) { ctx.lineCap = ctx.lineJoin = "round"; for (const [w, c] of [[92, s.c[1]], [68, "rgba(20,20,40,.2)"]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (const p of s.cuts) p[2] ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]); ctx.stroke(); } }
  ctx.fillStyle = s.c[2]; for (const c of s.cs) { ctx.beginPath(); ctx.ellipse(c.x - c.r * 0.35, c.y - c.r * 0.62 * s.k, c.r * 0.24 * s.k, c.r * 0.09 * s.k, -0.45, 0, TAU); ctx.fill(); }
  ctx.restore(); ctx.restore();
}
function drawBack(vx, vy) {
  ctx.fillStyle = "#c9b6ff"; ctx.fillRect(-60, -60, VW + 120, VH + 120);
  // giant PC parts drifting by, far away
  for (const [k, c, w, h] of [[0.18, "#bfa9fb", 520, 1], [0.36, "#b39af5", 640, 0]]) { const o = vx * k, i0 = Math.floor(o / w) - 1; for (let i = i0; i * w < o + VW + w; i++) { const x = i * w - o, r = Math.abs(Math.sin(i * 12.9 + k * 99) * 43758.5) % 1, y = VH * (h ? 0.3 : 0.52) + r * 170 - vy * k * 0.3; if (r < 0.34) { rr(x, y, 230, 900, 26, c); ctx.fillStyle = "#c9b6ff"; for (let q = 0; q < 9; q++) ctx.fillRect(x + 26, y + 40 + q * 62, 178, 22); } else if (r < 0.67) { rr(x, y + 60, 330, 900, 22, c); for (let q = 0; q < 5; q++) rr(x + 22 + q * 62, y, 38, 120, 8, c); } else { rr(x, y, 290, 900, 30, c); dot(x + 145, y + 145, 108, "#c9b6ff"); ctx.save(); ctx.translate(x + 145, y + 145); ctx.rotate(T * 0.6 + i); ctx.fillStyle = c; for (let q = 0; q < 6; q++) { ctx.rotate(TAU / 6); ctx.beginPath(); ctx.ellipse(56, 0, 44, 18, 0.5, 0, TAU); ctx.fill(); } ctx.restore(); } } }
}
function drawSea(vx, front) {
  const y = (x, o) => SEA + Math.sin(x * 0.012 + T * 2 + o) * 9 + Math.sin(x * 0.031 - T * 3 + o) * 5; const path = (o, d) => { ctx.beginPath(); ctx.moveTo(vx - 80, SEA + 900); for (let x = vx - 80; x < vx + VW + 100; x += 18) ctx.lineTo(x, y(x, o) + d); ctx.lineTo(vx + VW + 100, SEA + 900); ctx.closePath(); };
  if (!front) { ctx.fillStyle = "#ffb04e"; path(2, -14); ctx.fill(); return; }
  ctx.fillStyle = "#ff5a4e"; path(0, 6); ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = OUT; ctx.stroke(); ctx.fillStyle = "#ff7d5c"; path(0, 40); ctx.fill();
  for (let i = Math.floor(vx / 130); i * 130 < vx + VW + 60; i++) { const q = (T * 0.7 + Math.abs(Math.sin(i * 7.7))) % 1, x = i * 130 + Math.sin(i * 3) * 40; ctx.globalAlpha = 1 - q; dot(x, SEA + 90 - q * 78, 6 + q * 9, "#ffd45e"); ctx.globalAlpha = 1; }
}
function drawBug(b) {
  const f = Math.sin(b.q * 34) * 0.5, y = b.y + Math.sin(b.q * 3) * 8; ctx.save(); ctx.translate(b.x, y); for (const s of [-1, 1]) { ctx.save(); ctx.scale(s, 1); ctx.rotate(-0.5 + f); ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(34, -14, 24, 12, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
  dot(0, 0, 31, OUT); dot(0, 0, 27, "#8b5cf6"); ctx.fillStyle = "#5b34c4"; ctx.beginPath(); ctx.arc(0, 0, 27, 0.35, Math.PI - 0.35); ctx.fill(); const a = Math.atan2(P.y - y, P.x - b.x); for (const s of [-1, 1]) { dot(s * 10, -5, 9, "#fff"); dot(s * 10 + Math.cos(a) * 3, -5 + Math.sin(a) * 3, 4.5, OUT); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(s * 3, -13); ctx.lineTo(s * 18, -19); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * 8, -28); ctx.lineTo(s * 15, -42); ctx.stroke(); dot(s * 15, -42, 5, OUT); } ctx.restore();
}
function drawCap(c) {
  // a swollen capacitor about to blow
  const p = 1 + Math.sin(c.q * 7) * 0.06; ctx.save(); ctx.translate(c.x, c.y); ctx.scale(p, p); dot(0, 0, 46, `rgba(255,60,50,${0.2 + Math.sin(c.q * 7) * 0.1})`); ctx.strokeStyle = OUT; ctx.lineWidth = 5; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 9, 26); ctx.lineTo(s * 9, 46); ctx.stroke(); }
  rr(-28, -34, 56, 66, 16, OUT); rr(-24, -30, 48, 58, 13, "#ff5a4e"); rr(-24, 12, 48, 16, 8, "#c93a30"); rr(-24, -30, 48, 14, 7, "#e9e4dc"); ctx.lineWidth = 4; ctx.lineCap = "round"; for (const s of [-1, 1]) { dot(s * 10, 0, 5, OUT); ctx.beginPath(); ctx.moveTo(s * 4, -7); ctx.lineTo(s * 16, -12); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(-9, 15); ctx.lineTo(-3, 11); ctx.lineTo(3, 15); ctx.lineTo(9, 11); ctx.stroke(); ctx.restore();
}
function drawWorm(w) {
  if (w.warn) for (let i = 0; i < 4; i++) { const q = (T * 3 + i / 4) % 1; dot(w.x - w.dir * 115 + (i - 1.5) * 22, SEA - q * 46, 12 * (1 - q) * w.warn, "#b8e04a"); }
  for (const s of [...w.segs].reverse()) { const r = 36 - s.i * 1.9; dot(s.x, s.y, r + 5, OUT); dot(s.x, s.y, r, s.i % 2 ? "#a3cf33" : "#b8e04a"); if (s.i) continue; const n = w.segs[1] || { x: s.x, y: s.y + 1 }, a = Math.atan2(s.y - n.y, s.x - n.x); ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(a); dot(4, 0, 44, OUT); dot(4, 0, 39, "#ff5a4e"); dot(16, 0, 23, OUT); ctx.fillStyle = "#fff"; for (let i = 0; i < 8; i++) { ctx.save(); ctx.translate(16, 0); ctx.rotate((i / 8) * TAU + T * 3); ctx.beginPath(); ctx.moveTo(24, -7); ctx.lineTo(9, 0); ctx.lineTo(24, 7); ctx.fill(); ctx.restore(); } for (const q of [-1, 1]) { dot(-16, q * 22, 11, OUT); dot(-16, q * 22, 8, "#fff"); dot(-13, q * 21, 4, OUT); } ctx.restore(); }
}
function drill(c, j) {
  // drawn pointing "up" along his body, from the hand that holds it
  const { x, y } = j.A0.hand, b = (X, Y, w, h, r, col) => { c.fillStyle = OUT; c.beginPath(); c.roundRect(X - 4, Y - 4, w + 8, h + 8, r + 3); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(X, Y, w, h, r); c.fill(); };
  c.save(); c.translate(x + 2, y + (P.inn ? Math.sin(T * 130) * 1.6 : 0)); b(-6, -10, 46, 20, 8, "#2b2d33"); b(34, -20, 20, 40, 7, "#ffb020"); b(-21, -42, 42, 62, 13, "#ffb020"); c.fillStyle = "#d98a00"; c.fillRect(-21, -4, 42, 9); b(-15, -58, 30, 15, 5, "#5a5f6b");
  // the bit: a big steel cone with a running spiral
  const L = 104, w = 35; c.translate(0, -62); c.lineJoin = "round"; c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(0, 14, w, 0); c.lineTo(3, -L); c.quadraticCurveTo(0, -L - 5, -3, -L); c.closePath(); c.lineWidth = 9; c.strokeStyle = OUT; c.stroke(); c.fillStyle = "#dfe5ee"; c.fill(); c.save(); c.clip(); c.strokeStyle = "#8d97a8"; c.lineWidth = 8; const o = (P.spin * 9) % 26; for (let q = -2; q < 6; q++) { const Y = -q * 26 - o + 20; c.beginPath(); c.moveTo(-w - 4, Y); c.quadraticCurveTo(0, Y + 16, w + 4, Y - 14); c.stroke(); } c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.moveTo(-w * 0.62, 0); c.lineTo(-w * 0.3, 0); c.lineTo(-1, -L); c.fill(); c.restore(); c.restore();
}
carter.front = drill;
function drawCarter(dt) {
  const c = carter, sad = state === "dead" || state === "over"; if (Math.abs(Math.cos(P.a)) > 0.18) c.face = Math.cos(P.a) > 0 ? 1 : -1; const mir = c.face > 0 ? P.a : wrap(Math.PI - P.a), f = Math.sin(T * (P.inn ? 26 : 15)), s = P.turn * c.face, k = 1 - Math.exp(-dt * 16);
  // superman grip: both arms on the drill, legs streaming behind and swinging out of the turns
  const t = { lean: 0.05 - s * 0.14, head: -0.12, l0: 0.05 + s * 0.6 + f * 0.17, k0: -0.3 - f * 0.12, l1: 0.1 + s * 0.6 - f * 0.17, k1: -0.35 + f * 0.12, s0: 0.7, s1: 0.7, a0: 2.05, e0: 0.35, a1: 2.15, e1: 0.2 };
  if (sad) Object.assign(t, { l0: Math.sin(T * 18) * 0.9, l1: -Math.sin(T * 18) * 0.9 }); for (const n of KEYS) if (n !== "rot") c.rig[n] = lerp(c.rig[n], t[n] ?? 0, k);
  c.rig.rot = mir + Math.PI / 2; c.headRot = -c.rig.rot + clamp(mir, -0.9, 0.9) * 0.35; const j = joints(c.rig); c.x = P.x - Math.cos(P.a) * 34; c.y = P.y - Math.sin(P.a) * 34 - j.hip.y * c.size;
  if (P.burst > 0) { ctx.strokeStyle = "#fff"; ctx.lineCap = "round"; for (let i = -1; i < 2; i++) { ctx.globalAlpha = P.burst * 2.2; ctx.lineWidth = 9 - Math.abs(i) * 3; const X = P.x - Math.cos(P.a) * 130 - Math.sin(P.a) * i * 32, Y = P.y - Math.sin(P.a) * 130 + Math.cos(P.a) * i * 32; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - Math.cos(P.a) * (110 - Math.abs(i) * 40), Y - Math.sin(P.a) * (110 - Math.abs(i) * 40)); ctx.stroke(); } ctx.globalAlpha = 1; }
  drawFighter(ctx, c, T, { alpha: P.inv > 0.1 && state === "play" && Math.sin(T * 40) > 0.2 ? 0.5 : 1 });
}
function heart(x, y, s, c) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, 11); ctx.bezierCurveTo(-20, -3, -9, -17, 0, -5); ctx.bezierCurveTo(9, -17, 20, -3, 0, 11); ctx.fill(); ctx.restore(); }
function draw(dt) {
  const s = shake * 24, [vx, vy] = view(), on = (o, m = 80) => o.x > vx - m && o.x < vx + VW + m; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, rand(-s, s) * DPR, rand(-s, s) * DPR); drawBack(vx, vy); ctx.translate(-vx, -vy); drawSea(vx, false);
  for (const i of isles) if (i.x1 > vx - 40 && i.x0 < vx + VW + 40) drawIsle(i);
  for (const c of chips) if (on(c)) { const y = c.y + Math.sin(T * 4 + c.q) * 4; rr(c.x - 17, y - 17, 34, 34, 8, OUT); rr(c.x - 13, y - 13, 26, 26, 5, "#ffd45e"); rr(c.x - 6, y - 6, 12, 12, 3, "#fff3c4"); }
  for (const h of hearts2) if (on(h)) { const y = h.y + Math.sin(T * 5) * 6; dot(h.x, y, 33, OUT); dot(h.x, y, 29, "#fff"); heart(h.x, y + 2, 1.6, "#ff5a4e"); }
  for (const w of worms) if (on(w, 260)) drawWorm(w); for (const c of caps) if (on(c)) drawCap(c); for (const b of bugs) if (on(b)) drawBug(b);
  const bits = (back) => { for (const p of fx) if (p.k === "dot" && !!p.back === back) { ctx.globalAlpha = clamp(p.life * 4, 0, 1); dot(p.x, p.y, p.r * clamp(p.life * 4, 0.2, 1), p.c); } ctx.globalAlpha = 1; };
  bits(true); drawCarter(dt); bits(false);
  for (const p of fx) if (p.k === "ring") { ctx.globalAlpha = clamp(p.life * 4, 0, 1); { const q = 1 - p.life / 0.35; ctx.strokeStyle = "#fff"; ctx.lineWidth = 26 * (1 - q) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.35 + 0.65 * Math.sqrt(clamp(q, 0, 1))), 0, TAU); ctx.stroke(); } }
  ctx.globalAlpha = 1; drawSea(vx, true);
  for (const p of fx) if (p.k === "pop") { ctx.globalAlpha = clamp(p.life * 3, 0, 1); ctx.font = `900 ${p.big ? 46 : 34}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 9; ctx.strokeStyle = OUT; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.big ? "#ffd45e" : "#fff"; ctx.fillText(p.s, p.x, p.y); } ctx.globalAlpha = 1;
  ctx.setTransform(DPR * Z, 0, 0, DPR * Z, 0, 0); if (stick && state === "play") { dot(stick.x0, stick.y0, 62, "rgba(255,255,255,.3)"); dot(stick.x, stick.y, 26, "rgba(255,255,255,.75)"); }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (flash > 0) { ctx.fillStyle = `rgba(255,90,78,${flash * 0.5})`; ctx.fillRect(0, 0, W, H); }
  if (state !== "play" && state !== "dead") return;
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50);
  if (combo > 1) { ctx.font = "900 24px system-ui"; ctx.lineWidth = 7; ctx.strokeText(`×${combo}`, W / 2, 80); ctx.fillText(`×${combo}`, W / 2, 80); }
  for (let i = 0; i < 3; i++) heart(W - 26 - i * 30, 32, 1, i < hearts ? "#ff5a4e" : "rgba(20,20,22,.2)");
}

let last = performance.now(), accT = 0;
function frame(t) {
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; accT += dt; while (accT >= STEP) { sim(STEP); accT -= STEP; }
  if (motor) { const on = state === "play"; motor.g.gain.setTargetAtTime(on ? (P.inn ? 0.055 : 0.02) : 0, ac.currentTime, 0.04); motor.o.frequency.setTargetAtTime(P.inn ? 85 + Math.abs(P.turn) * 25 : 150, ac.currentTime, 0.06); motor.f.frequency.setTargetAtTime(P.inn ? 420 : 900, ac.currentTime, 0.05); }
  draw(dt); requestAnimationFrame(frame);
}
resize(); world(); requestAnimationFrame(frame);
