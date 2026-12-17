// Carter Swing — hold to fire an ethernet cable at the ceiling and swing, let go to fly.
// Go fast enough and he smashes through the hanging monitors; too slow and the giant blue
// screen of death behind him catches up.
import { POSE, KEYS, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416", HALL = 900, FLOOR = 935; // the hall is 900 units tall, ceiling near y=0
let W = 0, H = 0, DPR = 1, Z = 1, VW = 1200, OY = 0;
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(H / HALL, W / 760) || 1; VW = W / Z; OY = (H / Z - HALL) * 0.4;
}
new ResizeObserver(resize).observe(canvas);

/* ---------- tuning ---------- */
const STEP = 1 / 240, GRAV = 1500, REEL = 55, PUMP = 300, VMAX = 1250, SMASH = 640, R = 30, REACH = 900;

/* ---------- state ---------- */
let state = "menu", T = 0, score = 0, bonus = 0, best = 0, time = 0, hold = false, rope = null, wall = -900, camX = 0, genX = 0, fx = [], shake = 0, freeze = 0, endT = 0, flip = 0, streak = 0, miss = 0, died = "";
let blocks = [], glass = [], chips = [], fans = [], coils = [];
try { best = +localStorage.getItem("carter-swing-best") || 0; } catch {}
const P = { x: 0, y: 400, vx: 0, vy: 0 };
const carter = { kind: "carter", size: 1, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, rot: 0 };

/* ---------- the hall ---------- */
const ceil = (x) => { for (const b of blocks) if (x >= b.x && x < b.x + b.w) return b.y; return -Infinity; };
function reset() {
  blocks = [{ x: -1600, w: 2500, y: 50 }]; glass = []; chips = []; fans = []; coils = []; genX = 900; fx = []; rope = null;
}
function grow() {
  // build the next stretch of hall; it gets gappier and busier the further he gets
  const d = clamp(genX / 22000, 0, 1), last = blocks[blocks.length - 1], gap = genX > 2600 && Math.random() < 0.28 + d * 0.45 ? rand(130, 240 + d * 260) : 0;
  if (gap > 200 && Math.random() < 0.65) fans.push({ x: genX + gap / 2 + rand(60, 160), w: 190 });
  const x = genX + gap, w = rand(420, 780 - d * 220), y = clamp(last.y + rand(-130, 130), 20, 210); blocks.push({ x, w, y, hue: rand(0, 360) });
  const mid = x + w / 2, roll = Math.random();
  if (genX > 1700 && roll < 0.42) glass.push({ x: x + w * rand(0.4, 0.8), y0: y, y1: y + rand(330, 430), hue: rand(0, 360), hit: 0 });
  else if (genX > 4000 && roll < 0.42 + 0.12 + d * 0.25) coils.push({ x: mid + rand(-100, 100), y: rand(380, 640), a: rand(0, 6), amp: rand(30, 110) });
  const cy = rand(380, 560), n = 5, bow = rand(-90, 120); for (let i = 0; i < n; i++) chips.push({ x: mid - 130 + i * 65, y: cy + bow * Math.sin((i / (n - 1)) * Math.PI) });
  if (Math.random() < 0.16) fans.push({ x: mid, w: 190 });
  genX = x + w;
}
function tidy() {
  while (genX < P.x + VW + 1500) grow();
  const cut = Math.min(P.x, camX) - VW - 500; for (const [l, e] of [[blocks, "w"], [fans, "w"], [glass], [chips], [coils]]) while (l.length && l[0].x + (e ? l[0].w : 0) < cut) l.shift();
}
function start() {
  audio(); state = "play"; score = bonus = 0; time = 0; endT = 0; flip = 0; streak = 0; hold = false; reset(); Object.assign(P, { x: 0, y: 300, vx: 620, vy: -160 }); camX = P.x; wall = -950; tidy(); $("#ui").classList.add("hide");
}

/* ---------- input: one button ---------- */
const wrap = $("#wrap"); let pid = null;
const down = () => { if (state === "play") hold = true; }, up = () => { if (hold) { hold = false; letGo(); } };
addEventListener("keydown", (e) => {
  if (!["Space", "Enter", "ArrowUp", "KeyW"].includes(e.code)) return; e.preventDefault(); if (e.repeat) return;
  if (state === "menu" || state === "over") start(); else down();
});
addEventListener("keyup", (e) => { if (["Space", "Enter", "ArrowUp", "KeyW"].includes(e.code)) up(); });
wrap.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a")) return; pid = e.pointerId; try { wrap.setPointerCapture(pid); } catch {} down(); });
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => { if (e.pointerId === pid) { pid = null; up(); } });
wrap.addEventListener("contextmenu", (e) => e.preventDefault()); addEventListener("blur", up);
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = "hold to swing · let go to fly";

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

/* ---------- swinging ---------- */
function aim() {
  // look up and ahead for something to hold on to, best angle first
  for (const deg of [42, 34, 50, 25, 58, 14, 2, 64]) {
    const s = Math.sin((deg * Math.PI) / 180), c = Math.cos((deg * Math.PI) / 180);
    for (let d = 90; d < REACH; d += 12) { const x = P.x + s * d, y = P.y - c * d, cy = ceil(x); if (y <= cy) { if (cy - y < 60) return { x, y: cy }; break; } if (y < -60) break; }
  }
  return null;
}
function grab() {
  const a = aim(); if (!a) { miss += 1; return; }
  const dx = P.x - a.x, dy = P.y - a.y, L = Math.hypot(dx, dy); rope = { ...a, L, t: 0 };
  // turn all his speed into swing, so grabbing on never kills the momentum
  let tx = dy / L, ty = -dx / L; if (tx < 0) { tx = -tx; ty = -ty; } const v = Math.max(Math.hypot(P.vx, P.vy) * 0.985, 380); P.vx = tx * v; P.vy = ty * v;
  flip = 0; burst(0.18, 0.09, 2500, "highpass"); tone(900, 0.07, 0.05, "triangle", 1700); for (let i = 0; i < 6; i++) fx.push({ k: "dot", x: a.x, y: a.y, vx: rand(-160, 160), vy: rand(20, 200), r: rand(2, 5), c: "#ffd23f", life: 0.4 });
}
function letGo() {
  if (!rope || state !== "play") { rope = null; return; }
  const ang = Math.atan2(P.x - rope.x, P.y - rope.y); rope = null;
  // letting go on the way up gives a kick and a somersault
  if (ang > 0.45 && ang < 1.2 && P.vy < 0) { P.vx *= 1.09; P.vy = P.vy * 1.09 - 50; flip = 1; streak++; bonus += 5 * Math.min(streak, 5); pop(P.x, P.y - 110, `+${5 * Math.min(streak, 5)}`, streak > 2); tone(420 * Math.pow(1.12, Math.min(streak, 8)), 0.16, 0.07, "triangle", 900 + streak * 60); ring(P.x, P.y, 90); }
  else { streak = 0; tone(300, 0.08, 0.04, "triangle", 220); }
}
const pop = (x, y, s, big) => fx.push({ k: "pop", x, y, vx: P.vx * 0.6, vy: -80, s, big, life: 0.8 });
const ring = (x, y, r) => fx.push({ k: "ring", x, y, vx: 0, vy: 0, r, life: 0.3 });
function die(how) {
  if (state !== "play") return; state = "dead"; died = how; endT = 0; rope = null; hold = false; shake = 0.5; burst(0.5, 0.5, how === "wall" ? 1800 : 500); tone(how === "wall" ? 200 : 420, 0.7, 0.12, "sawtooth", 45);
}
const wallSpeed = () => Math.min(390 + Math.max(0, P.x) * 0.018, 1120); // just under his top speed (VMAX)
function sim(dt) {
  T += dt; shake = Math.max(0, shake - dt); if (freeze > 0) { freeze -= dt; return; } flip = Math.max(0, flip - dt * 1.7);
  if (state === "menu") { const a = Math.sin(T * 1.5) * 0.35, L = 420; rope = { x: 0, y: 50, L, t: 9 }; P.x = Math.sin(a) * L; P.y = 50 + Math.cos(a) * L; P.vx = Math.cos(a) * Math.cos(T * 1.5) * 220; P.vy = 0; return; }
  if (state === "over") return;
  if (state === "dead") { endT += dt; if (died === "wall") { P.vx *= Math.exp(-dt * 5); P.vy *= Math.exp(-dt * 5); wall += 260 * dt; } else P.vy += GRAV * dt; P.x += P.vx * dt; P.y += P.vy * dt; if (P.y > FLOOR - 24) { P.y = FLOOR - 24; P.vy *= -0.35; P.vx *= 0.6; } if (endT > 1.1) over(); return; }
  time += dt; if (hold && !rope) grab();
  P.vy += GRAV * dt;
  if (rope) {
    rope.t += dt; rope.L = Math.max(150, rope.L - REEL * dt); const dx = P.x - rope.x, dy = P.y - rope.y, d = Math.hypot(dx, dy) || 1; let tx = dy / d, ty = -dx / d; if (P.vx * tx + P.vy * ty > 0 && dy > 0) { P.vx += tx * PUMP * dt; P.vy += ty * PUMP * dt; }
    P.x += P.vx * dt; P.y += P.vy * dt;
    const ex = P.x - rope.x, ey = P.y - rope.y, e = Math.hypot(ex, ey) || 1; if (e > rope.L) { const nx = ex / e, ny = ey / e, out = P.vx * nx + P.vy * ny; P.x = rope.x + nx * rope.L; P.y = rope.y + ny * rope.L; if (out > 0) { P.vx -= out * nx; P.vy -= out * ny; } }
  } else { P.x += P.vx * dt; P.y += P.vy * dt; }
  const v = Math.hypot(P.vx, P.vy); if (v > VMAX) { P.vx *= VMAX / v; P.vy *= VMAX / v; }
  // the ceiling
  const cy = ceil(P.x + 10); if (P.y - R - 40 < cy) { if (cy - (P.y - R - 40) < 60) { P.y = cy + R + 40; P.vy = Math.abs(P.vy) * 0.25; } else { P.vx = -Math.abs(P.vx) * 0.25; P.x -= 8; rope = null; shake = Math.max(shake, 0.15); burst(0.25, 0.15, 500); } }
  // monitors: smash through at speed, bounce off when slow
  for (const g of glass) {
    if (g.hit || Math.abs(P.x - g.x) > R + 12 || P.y - 60 > g.y1 || P.y < g.y0) continue;
    if (v >= SMASH) {
      g.hit = 1; bonus += 25; pop(g.x + 60, P.y - 120, "+25", true); freeze = 0.05; shake = 0.35; burst(0.45, 0.45, 3200, "highpass"); burst(0.4, 0.2, 500); for (let i = 0; i < 5; i++) tone(rand(1800, 4200), 0.12, 0.03, "sine", null, i * 0.035);
      for (let i = 0; i < 34; i++) { const y = rand(g.y0, g.y1), near = 1 - Math.min(1, Math.abs(y - P.y) / 300); fx.push({ k: "shard", x: g.x, y, vx: P.vx * rand(0.2, 0.9) * (0.3 + near), vy: rand(-380, 220), s: rand(8, 24), a: rand(0, 6), va: rand(-12, 12), c: i % 3 ? `hsl(${g.hue} 80% ${rand(60, 85)}%)` : OUT, life: rand(0.7, 1.3) }); } P.vx *= 0.95;
    } else { P.vx = -220; P.x = g.x - R - 14; rope = null; streak = 0; g.wob = 1; shake = 0.15; burst(0.3, 0.15, 900); tone(160, 0.15, 0.08); }
  }
  for (const g of glass) g.wob = Math.max(0, (g.wob || 0) - dt * 2);
  for (const f of fans) if (Math.abs(P.x - f.x) < f.w / 2 + 20 && P.y > 420) { P.vy -= (P.vy > 0 ? 7500 : 3600) * dt; if (P.vy < -850) P.vy = -850; P.vx = Math.max(P.vx, 420); f.on = 1; if (Math.random() < dt * 60) fx.push({ k: "dot", x: f.x + rand(-80, 80), y: 880, vx: 0, vy: -rand(700, 1000), r: 3, c: "#fff", life: 0.5 }); }
  for (const c of coils) { c.a += dt * 1.6; c.cy = c.y + Math.sin(c.a) * c.amp; if (!c.hit && Math.hypot(P.x - c.x, P.y - 20 - c.cy) < 62) { c.hit = 1; rope = null; hold = false; streak = 0; P.vx *= 0.45; P.vy = -420; shake = 0.35; tone(1500, 0.3, 0.1, "sawtooth", 90); for (let i = 0; i < 16; i++) fx.push({ k: "dot", x: c.x, y: c.cy, vx: rand(-450, 450), vy: rand(-450, 450), r: rand(3, 7), c: i % 2 ? "#ffd23f" : "#ff5a4e", life: 0.5 }); } }
  chips = chips.filter((c) => { const d = Math.hypot(P.x - c.x, P.y - 30 - c.y); if (d < 62) { bonus += 3; tone(880 + (c.x % 5) * 70, 0.08, 0.05, "sine", 1500); for (let i = 0; i < 4; i++) fx.push({ k: "dot", x: c.x, y: c.y, vx: rand(-150, 150) + P.vx * 0.4, vy: rand(-200, 60), r: rand(2, 5), c: "#ffb020", life: 0.35 }); return false; } if (d < 130) { c.x += (P.x - c.x) * dt * 9; c.y += (P.y - 30 - c.y) * dt * 9; } return true; });
  if (v > SMASH && Math.random() < dt * 45) fx.push({ k: "wind", x: P.x - rand(20, 60), y: P.y + rand(-90, 60), vx: P.vx * 0.2, vy: P.vy * 0.2, dx: P.vx / v, dy: P.vy / v, life: 0.25 });
  // the blue screen never stops, speeds up with every metre, and never falls too far behind
  wall = Math.max(wall + wallSpeed() * dt, P.x - 820);
  score = Math.max(score, Math.floor(P.x / 50) + bonus); tidy();
  if (P.x < wall + 20) die("wall"); else if (P.y > HALL - 10) { for (let i = 0; i < 26; i++) fx.push({ k: "dot", x: P.x, y: FLOOR, vx: rand(-420, 420), vy: rand(-700, -100), r: rand(3, 8), c: i % 2 ? "#ffd23f" : "#7fe3ff", life: 0.6 }); die("fall"); P.vy = -520; P.vx *= 0.4; }
}
function over() {
  state = "over"; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-swing-best", String(best)); } catch {} }
  $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const rnd = (n) => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };
function drawHall(L, top, bot) {
  const g = ctx.createLinearGradient(0, top, 0, bot); g.addColorStop(0, "#ffd9c4"); g.addColorStop(1, "#fff1e2"); ctx.fillStyle = g; ctx.fillRect(L, top, VW, bot - top);
  // two rows of server racks sliding past at their own pace
  for (const [k, w, c, y, led] of [[0.25, 190, "#fbcdb6", 250, 0.35], [0.5, 260, "#f3b79d", 400, 0.7]]) {
    const off = camX * (1 - k), i0 = Math.floor((L - off) / w) - 1; for (let i = i0; i * w + off < L + VW; i++) {
      const x = i * w + off, h = y - rnd(i + k) * 110; rr(x, h, w * 0.8, bot - h, 14, c); ctx.fillStyle = "rgba(160,80,50,.1)"; for (let q = 0; q < 12; q++) ctx.fillRect(x + 14, h + 22 + q * 44, w * 0.8 - 28, 26);
      ctx.globalAlpha = led; for (let q = 0; q < 12; q++) for (let z = 0; z < 3; z++) if (rnd(i * 31 + q * 7 + z + Math.floor(T * 2 + rnd(i + q) * 9)) > 0.4) { ctx.fillStyle = ["#ff5a4e", "#14b8a6", "#4c6ef5"][z]; ctx.fillRect(x + 24 + z * 16, h + 31 + q * 44, 8, 8); } ctx.globalAlpha = 1;
    }
  }
}
// the floor is live: touch it and it's over
function drawFloor(L, bot) {
  if (bot < FLOOR) return; ctx.fillStyle = OUT; ctx.fillRect(L, FLOOR, VW, bot - FLOOR + 40); ctx.fillStyle = "#262a38"; ctx.fillRect(L, FLOOR + 12, VW, bot - FLOOR + 40);
  ctx.save(); ctx.beginPath(); ctx.rect(L, FLOOR + 12, VW, 22); ctx.clip(); ctx.fillStyle = "#ffd23f"; for (let x = Math.floor(L / 50) * 50; x < L + VW + 50; x += 50) { ctx.beginPath(); ctx.moveTo(x, FLOOR + 34); ctx.lineTo(x + 25, FLOOR + 34); ctx.lineTo(x + 45, FLOOR + 12); ctx.lineTo(x + 20, FLOOR + 12); ctx.fill(); } ctx.restore();
  ctx.strokeStyle = "#4cc9f0"; ctx.lineWidth = 4; ctx.beginPath(); const k = Math.floor(T * 18); for (let x = Math.floor(L / 30) * 30, i = 0; x < L + VW + 30; x += 30, i++) ctx.lineTo(x, FLOOR - 2 - rnd(i + k) * 16); ctx.stroke();
}
function drawCeil(L, top) {
  for (const b of blocks) { if (b.x > L + VW || b.x + b.w < L) continue; rr(b.x, top - 40, b.w, b.y - top + 40, 16, OUT); rr(b.x + 5, top - 40, b.w - 10, b.y - top + 35, 12, "#3a4054"); const hue = ((b.hue || 190) + T * 30) % 360; rr(b.x + 14, b.y - 16, b.w - 28, 6, 3, `hsl(${hue} 90% 65%)`); for (let x = b.x + 30; x < b.x + b.w - 50; x += 62) { rr(x, b.y - 46, 44, 18, 4, "#262a38"); for (let i = 0; i < 4; i++) rr(x + 4 + i * 10, b.y - 41, 6, 8, 1.5, "#5c6580"); } }
}
function drawFan(f, bot) {
  const y = 850; rr(f.x - f.w / 2 - 8, y - 10, f.w + 16, bot - y + 40, 14, OUT); rr(f.x - f.w / 2, y - 3, f.w, bot - y + 30, 10, "#3a4054"); ctx.save(); ctx.translate(f.x, y + 14); ctx.scale(1, 0.22); dot(0, 0, f.w * 0.44, "#1d2130"); ctx.rotate(T * 16); ctx.fillStyle = "#4fd6c7"; for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); ctx.beginPath(); ctx.ellipse(f.w * 0.23, 0, f.w * 0.2, f.w * 0.09, 0.4, 0, TAU); ctx.fill(); } ctx.restore();
  const g = ctx.createLinearGradient(0, 420, 0, y); g.addColorStop(0, "rgba(79,214,199,0)"); g.addColorStop(1, "rgba(79,214,199,.4)"); ctx.fillStyle = g; ctx.fillRect(f.x - f.w / 2, 420, f.w, y - 420); ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 5; ctx.lineCap = "round"; for (let i = 0; i < 4; i++) { const q = (T * 1.4 + i * 0.27) % 1, yy = y - 30 - q * 380, x = f.x + (i - 1.5) * 42; ctx.globalAlpha = 1 - q; ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x, yy + 44); ctx.stroke(); } ctx.globalAlpha = 1;
}
function drawGlass(g) {
  const h = g.y1 - g.y0, fast = Math.hypot(P.vx, P.vy) >= SMASH; ctx.save(); ctx.translate(g.x, g.y0 - 8);
  if (!g.hit) { ctx.rotate(Math.sin(T * 30) * 0.03 * (g.wob || 0)); ctx.fillStyle = OUT; ctx.fillRect(-5, 0, 10, 60); ctx.transform(1, 0.22, 0, 1, 0, 0); rr(-34, 46, 68, h - 46, 12, OUT); const s = ctx.createLinearGradient(0, 50, 0, h); s.addColorStop(0, `hsl(${g.hue} 85% 72%)`); s.addColorStop(1, `hsl(${(g.hue + 50) % 360} 85% 62%)`); rr(-27, 53, 54, h - 60, 7, s); ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.beginPath(); ctx.moveTo(-20, 62); ctx.lineTo(4, 62); ctx.lineTo(-20, 130); ctx.fill(); if (fast) { ctx.strokeStyle = "#fff"; ctx.globalAlpha = 0.6 + Math.sin(T * 24) * 0.4; ctx.lineWidth = 6; ctx.beginPath(); ctx.roundRect(-38, 42, 76, h - 38, 14); ctx.stroke(); } }
  else { ctx.fillStyle = OUT; ctx.fillRect(-5, 0, 10, 50); ctx.beginPath(); ctx.moveTo(-32, 46); ctx.lineTo(32, 56); ctx.lineTo(20, 82); ctx.lineTo(6, 62); ctx.lineTo(-10, 94); ctx.lineTo(-30, 70); ctx.fill(); }
  ctx.restore();
}
function drawWall(L, top, bot) {
  if (wall < L - 60) return; const x = wall; ctx.save();
  ctx.fillStyle = "#1857d6"; ctx.fillRect(Math.min(L, x) - 60, top - 40, x - Math.min(L, x) + 60, bot - top + 80);
  // glitchy pixel edge
  for (let y = top - 20, i = 0; y < bot; y += 36, i++) { const w = 20 + rnd(i + Math.floor(T * 14) * 3.7) * 80; ctx.fillStyle = "#1857d6"; ctx.fillRect(x - 1, y, w, 37); if (rnd(i * 3 + Math.floor(T * 10)) > 0.6) { ctx.fillStyle = "#7fb0ff"; ctx.fillRect(x + w, y + 6, 22, 14); } if (rnd(i * 5 + Math.floor(T * 8)) > 0.8) { ctx.fillStyle = "#fff"; ctx.fillRect(x + w * 0.4, y + 10, 16, 8); } }
  ctx.fillStyle = "#fff"; ctx.font = "800 300px system-ui"; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(":(", x - 60 + Math.sin(T * 40) * 2, 440); ctx.textBaseline = "alphabetic"; ctx.restore();
}
function poseCarter(dt) {
  const c = carter, v = Math.hypot(P.vx, P.vy); let t, rot;
  if (state === "dead" || state === "over") { t = { ...POSE.panic, a0: 2.4, e0: 0.3, a1: -2.4, e1: -0.3, l0: -0.6, k0: -0.8, l1: 0.9, k1: -0.9 }; rot = c.rot + dt * 5 * (state === "dead" ? clamp(Math.abs(P.vy) / 250, 0, 1) : 0); }
  else if (rope) {
    // hang from the cable with the legs trailing behind the swing
    const a = Math.atan2(P.x - rope.x, P.y - rope.y), s = clamp(P.vx / 700, -1, 1); rot = -a * 0.75; t = { ...POSE.guard, lean: 0.05, head: 0.1, l0: 0.35 * s + 0.25, k0: -0.5 - 0.5 * Math.abs(s), l1: 0.9 * s, k1: -0.4, a0: -0.5 - 0.4 * s, e0: 0.5, a1: c.rig.a1, e1: 0 };
  } else if (flip > 0) { const q = 1 - flip; rot = TAU * (q * q * (3 - 2 * q)); t = { ...POSE.guard, lean: 0.5, head: 0.3, l0: 1.5, k0: -2, l1: 1.7, k1: -2, a0: 0.9, e0: 1.1, a1: 1.1, e1: 1 }; }
  else { const k = clamp(P.vy / 900, -1, 1); rot = 0.35 + k * 0.3; t = { ...POSE.guard, lean: 0.2, head: -0.3, l0: -0.7, k0: -0.5, l1: 0.5, k1: -1.1, a0: 1.6 + Math.sin(T * 13) * 0.2, e0: 0.2, a1: -1.9 + Math.sin(T * 13) * 0.2, e1: -0.3 }; }
  const k = 1 - Math.exp(-dt * 15); for (const n of KEYS) c.rig[n] = lerp(c.rig[n], t[n], k);
  if (flip > 0 || state === "dead" || state === "over") c.rot = rot; else { c.rot = Math.atan2(Math.sin(c.rot), Math.cos(c.rot)); c.rot = lerp(c.rot, rot, 1 - Math.exp(-dt * 12)); }
  c.rig.rot = c.rot; let j = joints(c.rig); c.x = P.x; c.y = P.y - j.hip.y + 10;
  if (!rope) return null;
  // the far arm holds the cable, so it goes up behind his head and his face stays clear
  const cs = Math.cos(c.rot), sn = Math.sin(c.rot), sx = j.A1.sh.x, sy = j.A1.sh.y - j.hip.y, wx = P.x + sx * cs - sy * sn, wy = P.y + 10 + sx * sn + sy * cs, dx = rope.x - wx, dy = rope.y - wy, lx = dx * cs + dy * sn, ly = -dx * sn + dy * cs;
  c.rig.a1 = Math.atan2(lx, ly); c.rig.e1 = 0; j = joints(c.rig); const hx = j.A1.hand.x, hy = j.A1.hand.y - j.hip.y; return { x: P.x + hx * cs - hy * sn, y: P.y + 10 + hx * sn + hy * cs };
}
function drawRope(h) {
  if (!h || !rope) return; const k = clamp(rope.t / 0.06, 0.1, 1), ex = lerp(h.x, rope.x, k), ey = lerp(h.y, rope.y, k), dx = ex - h.x, dy = ey - h.y, d = Math.hypot(dx, dy) || 1, amp = 26 * Math.exp(-rope.t * 7);
  ctx.beginPath(); for (let i = 0; i <= 18; i++) { const q = i / 18, w = Math.sin(q * 16 - rope.t * 40) * amp * Math.sin(q * Math.PI); ctx.lineTo(h.x + dx * q - (dy / d) * w, h.y + dy * q + (dx / d) * w); } ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = OUT; ctx.lineWidth = 12; ctx.stroke(); ctx.strokeStyle = "#2f7bff"; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.atan2(dy, dx)); rr(-14, -12, 30, 24, 4, OUT); rr(-10, -8, 22, 16, 2, "#eef4ff"); for (const q of [-5, 0, 5]) rr(2, q - 1, 9, 2, 1, "#ffb020"); ctx.restore();
}
function draw(dt) {
  const s = shake * 24, lead = VW * 0.5 - Math.min(VW * 0.3, 330); if (state === "menu") camX = 0; else camX = lerp(camX, P.x + lead * clamp(P.vx / 500, 0.5, 1) + 0, 1 - Math.exp(-dt * 7));
  const L = camX - VW / 2, top = -OY, bot = H / Z - OY; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (-L * Z + rand(-s, s)) * DPR, (OY * Z + rand(-s, s)) * DPR);
  drawHall(L, top, bot); const inV = (o, m = 250) => o.x > L - m && o.x < L + VW + m;
  drawFloor(L, bot); for (const f of fans) if (inV(f)) drawFan(f, bot); drawCeil(L, top); for (const g of glass) if (inV(g)) drawGlass(g);
  for (const c of chips) if (inV(c)) { const q = Math.abs(Math.cos(T * 3 + c.x * 0.01)) * 0.75 + 0.25; ctx.save(); ctx.translate(c.x, c.y + Math.sin(T * 4 + c.x) * 4); ctx.scale(q, 1); for (const y of [-8, 0, 8]) rr(-22, y - 2, 44, 4, 2, OUT); rr(-17, -17, 34, 34, 7, OUT); rr(-13, -13, 26, 26, 5, "#ffb020"); rr(-7, -7, 14, 14, 3, "#fff0c2"); ctx.restore(); }
  for (const c of coils) if (inV(c)) { const y = c.cy ?? c.y; ctx.globalAlpha = c.hit ? 0.35 : 1; ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(c.x, Math.max(0, ceil(c.x) === -Infinity ? top : ceil(c.x))); ctx.lineTo(c.x, y); ctx.stroke(); ctx.save(); ctx.translate(c.x, y); ctx.rotate(T * 4); for (const [g, col] of [[5, OUT], [0, Math.sin(T * 26) > 0 ? "#ff5a4e" : "#ff8a3d"]]) { ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, q = (i % 2 ? 25 : 42) + g; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.fill(); } dot(0, 0, 13, "#ffd23f"); ctx.restore(); ctx.globalAlpha = 1; }
  // where the cable would land, so you can judge the next grab
  if (state === "play" && !rope) { const a = aim(); if (a) { ctx.strokeStyle = "#2f7bff"; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(a.x, a.y, 15 + Math.sin(T * 14) * 3, 0, TAU); ctx.stroke(); dot(a.x, a.y, 5, "#2f7bff"); } }
  drawWall(L, top, bot); const hand = poseCarter(dt); drawRope(hand);
  for (const p of fx) if (p.k === "wind") { ctx.globalAlpha = p.life * 3; ctx.strokeStyle = "#fff"; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.dx * 90, p.y - p.dy * 90); ctx.stroke(); } ctx.globalAlpha = 1;
  drawFighter(ctx, carter, T);
  if (state !== "play" && died === "wall" && state !== "menu") { ctx.fillStyle = "#1857d6"; for (let i = 0; i < 14; i++) { const q = rnd(i + Math.floor(T * 12)); if (q < clamp(endT, 0, 0.8)) ctx.fillRect(P.x - 70 + rnd(i * 9) * 120, P.y - 130 + (i % 7) * 34, 46, 24); } }
  for (const p of fx) {
    ctx.globalAlpha = clamp(p.life * 3, 0, 1);
    if (p.k === "dot") dot(p.x, p.y, p.r, p.c);
    else if (p.k === "shard") { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.beginPath(); ctx.moveTo(-p.s, -p.s * 0.4); ctx.lineTo(p.s, 0); ctx.lineTo(-p.s * 0.3, p.s * 0.8); ctx.fill(); ctx.restore(); }
    else if (p.k === "ring") { ctx.strokeStyle = "#fff"; ctx.lineWidth = 14 * (p.life / 0.3); ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.1 - p.life / 0.3), 0, TAU); ctx.stroke(); }
    else if (p.k === "pop") { ctx.font = `900 ${p.big ? 58 : 40}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 11; ctx.strokeStyle = "#fff"; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.big ? "#ff5a4e" : OUT; ctx.fillText(p.s, p.x, p.y); }
  }
  ctx.globalAlpha = 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== "play" && state !== "dead") return;
  // blue glow on the left edge as the crash gets close
  const near = clamp(1 - (P.x - wall) / 900, 0, 1); if (near > 0) { const g = ctx.createLinearGradient(0, 0, 130, 0); g.addColorStop(0, `rgba(24,87,214,${near * 0.75})`); g.addColorStop(1, "rgba(24,87,214,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 130, H); }
  ctx.font = "900 40px system-ui"; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50);
}

let last = performance.now(), accT = 0;
function frame(t) {
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; accT += dt; while (accT >= STEP) { sim(STEP); accT -= STEP; }
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === "shard") { p.vy += 1300 * dt; p.a += p.va * dt; } } fx = fx.filter((p) => p.life > 0);
  if (wind) { const v = state === "play" ? Math.hypot(P.vx, P.vy) : 0; wind.g.gain.setTargetAtTime(clamp((v - 300) / 900, 0, 1) * 0.07, ac.currentTime, 0.1); wind.f.frequency.setTargetAtTime(300 + v * 0.7, ac.currentTime, 0.1); }
  draw(dt); requestAnimationFrame(frame);
}
resize(); reset(); tidy(); requestAnimationFrame(frame);
