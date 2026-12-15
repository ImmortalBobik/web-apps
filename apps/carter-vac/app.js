// Carter Vac — Carter cleans a giant PC with a vacuum backpack.
// Hold to suck dust bunnies into the tank, release to fire the lot back out as one dust ball.
// Static sparks must never go in the tank; big dust lumps are too heavy to suck and have to be shot.
import { POSE, KEYS, walkPose, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416";
let W = 0, H = 0, DPR = 1, Z = 1, AW = 1000, AH = 600, FLOOR = 70; // AW/AH: arena in world units, centred on x=0, floor at y=0
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / 560, H / 620) || 1; FLOOR = H > W ? 150 : 70; AW = W / Z; AH = H / Z - FLOOR;
}
new ResizeObserver(resize).observe(canvas);

/* ---------- tuning ---------- */
const STEP = 1 / 120, GRAV = 1700, WALK = 300, RANGE = 400, CONE = 0.56, TANK = 8, GUN = 74, HEARTS = 3;
const TYPES = {
  bunny: { r: 21, hp: 1, suck: true, c: "#a59db5", d: "#7d748f" },
  moth: { r: 18, hp: 1, suck: true, fly: true, c: "#c9b48f", d: "#a08a63" },
  spark: { r: 20, hp: 1, suck: true, fly: true, c: "#ffd23f", d: "#ff9f1c" },
  lump: { r: 46, hp: 4, c: "#857c98", d: "#625a75" },
  king: { r: 88, hp: 22, c: "#6f6685", d: "#4e4663" },
};

/* ---------- state ---------- */
let state = "menu", T = 0, score = 0, best = 0, wave = 0, hearts = HEARTS, ammo = 0, foes = [], balls = [], fx = [], queue = [];
let spawnT = 0, restT = 0, helpT = 0, shake = 0, freeze = 0, flash = 0, banner = 0, endT = 0, kick = 0, gulp = 0, sucking = false, full = false, hue = 190;
try { best = +localStorage.getItem("carter-vac-best") || 0; } catch {}
const carter = { kind: "carter", size: 1, x: 0, y: 0, vx: 0, vy: 0, face: 1, rig: { ...POSE.guard }, walk: 0, safe: 0, ouch: 0 };
const aim = { x: 1, y: 0 };

function foe(kind, x, y) {
  const f = { kind, ...TYPES[kind], x, y, vx: 0, vy: 0, t: rand(0, 6), hop: rand(0.2, 0.9), sq: 0, hurt: 0, caught: 0, seed: rand(0, 9) };
  if (kind === "king") f.hp = f.max = 7 + wave;
  foes.push(f); return f;
}
function nextWave() {
  wave++; banner = 1.6; queue = []; spawnT = 0.7; hue = (190 + (wave - 1) * 47) % 360;
  const add = (k, n) => { for (let i = 0; i < n; i++) queue.splice(Math.floor(rand(0, queue.length + 1)), 0, k); };
  add("bunny", 3 + Math.round(wave * 1.5));
  if (wave >= 2) add("lump", Math.min(5, Math.floor(wave / 2)));
  if (wave >= 3) add("moth", Math.min(9, wave - 1));
  if (wave >= 4) add("spark", Math.min(7, wave - 3));
  if (wave % 5 === 0) queue.unshift("king");
  if (wave > 1) [392, 523, 659].forEach((f, i) => setTimeout(() => tone(f, 0.12, 0.06), i * 80));
}
function start() {
  audio(); state = "play"; score = 0; wave = 0; hearts = HEARTS; ammo = 0; foes = []; balls = []; fx = []; restT = 0; helpT = 0; endT = 0; press.on = false; press.id = null;
  Object.assign(carter, { x: 0, y: 0, vx: 0, vy: 0, safe: 1, ouch: 0 }); $("#ui").classList.add("hide"); nextWave();
}

/* ---------- input: one pointer does everything, A/D or arrows optionally walk ---------- */
const press = { on: false, id: null, x: 200, y: -120, sx: 0, sy: 0 }, key = { l: 0, r: 0 };
const wrap = $("#wrap");
function point(e) { const r = canvas.getBoundingClientRect(); press.sx = e.clientX - r.left; press.sy = e.clientY - r.top; }
wrap.addEventListener("pointermove", (e) => { if (press.id === null || press.id === e.pointerId) point(e); });
wrap.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,a") || state !== "play" || press.id !== null) return;
  press.id = e.pointerId; point(e); press.on = true; try { wrap.setPointerCapture(e.pointerId); } catch {}
});
wrap.addEventListener("pointerup", (e) => { if (e.pointerId !== press.id) return; press.id = null; point(e); if (press.on) { press.on = false; aimAt(); fire(); } });
wrap.addEventListener("pointercancel", (e) => { if (e.pointerId === press.id) { press.id = null; press.on = false; } });
wrap.addEventListener("contextmenu", (e) => e.preventDefault());
const KEYMAP = { ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r" };
addEventListener("keydown", (e) => {
  if ((state === "menu" || state === "over") && (e.code === "Space" || e.code === "Enter") && !e.repeat) { e.preventDefault(); start(); return; }
  if (KEYMAP[e.code]) { key[KEYMAP[e.code]] = 1; e.preventDefault(); }
});
addEventListener("keyup", (e) => { if (KEYMAP[e.code]) key[KEYMAP[e.code]] = 0; });
addEventListener("blur", () => { key.l = key.r = 0; press.on = false; press.id = null; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = "hold to suck · let go to blast";

/* ---------- sound ---------- */
let ac, noise, vac;
function audio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // the vacuum motor: looping noise plus a hum, faded in while sucking
      const n = ac.createBufferSource(), f = ac.createBiquadFilter(), o = ac.createOscillator(), og = ac.createGain(), g = ac.createGain();
      n.buffer = noise; n.loop = true; f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.8; o.type = "sawtooth"; o.frequency.value = 120; og.gain.value = 0.18; g.gain.value = 0;
      n.connect(f).connect(g); o.connect(og).connect(g); g.connect(ac.destination); n.start(); o.start(); vac = { g, f, o };
    }
    ac.resume();
  } catch {}
}
function tone(f, len, vol = 0.08, type = "square", f2) { if (!ac || ac.state !== "running") return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function thud(vol = 0.3, len = 0.25, freq = 600) { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = "lowpass"; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t); n.stop(t + len); }

/* ---------- play ---------- */
const pivot = () => ({ x: carter.x + carter.face * 8, y: carter.y - 90 });
const nozzle = () => { const p = pivot(); return { x: p.x + aim.x * GUN, y: p.y + aim.y * GUN }; };
function aimAt() {
  press.x = (press.sx - W / 2) / Z; press.y = press.sy / Z - AH;
  const p = pivot(), dx = press.x - p.x, dy = press.y - p.y, d = Math.hypot(dx, dy); if (d < 18) return;
  aim.x = dx / d; aim.y = dy / d; if (Math.abs(dx) > 14) carter.face = Math.sign(dx);
}
function puff(x, y, n, c, sp = 220, r = 9) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(0.2, 1) * sp; fx.push({ k: "puff", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, r: rand(0.4, 1) * r, c, life: rand(0.35, 0.8), max: 0.8 }); } }
const pop = (x, y, s, big) => fx.push({ k: "pop", x, y, vx: 0, vy: -90, s, big, life: 0.9 });
function fire() {
  if (state !== "play" || carter.ouch > 0) return;
  if (!ammo) { tone(160, 0.06, 0.04); return; }
  const n = nozzle(), r = 15 + ammo * 3.6;
  balls.push({ x: n.x, y: Math.min(n.y, -r), vx: aim.x * 980, vy: aim.y * 980, r, power: ammo, size: ammo, chain: 0, life: 2.2, a: 0, hit: new Set() });
  // the bigger the shot, the bigger the kick: blasting the floor throws him into the air
  carter.vx -= aim.x * (90 + ammo * 42); if (aim.y > 0.25) carter.vy = Math.min(carter.vy, 0) - aim.y * (220 + ammo * 70);
  kick = 1; shake = Math.max(shake, 0.1 + ammo * 0.03); puff(n.x, n.y, 4 + ammo, "#fff", 260, 10); thud(0.25 + ammo * 0.04, 0.3, 900); tone(260 - ammo * 14, 0.22, 0.1, "sawtooth", 60); ammo = 0;
}
function hurtCarter(dir) {
  if (carter.safe > 0 || state !== "play") return;
  hearts--; carter.safe = 1.7; carter.ouch = 0.45; carter.vx = dir * 420; carter.vy = -380; shake = 0.4; freeze = 0.07; flash = 1; press.on = false; thud(0.5, 0.35); tone(420, 0.3, 0.1, "sawtooth", 90);
  if (hearts <= 0) { state = "dead"; endT = 0; sucking = false; }
}
function damage(f, n, ball, vx = 0) {
  f.hp -= n; f.hurt = 0.18; f.vx += vx * (f.kind === "king" ? 0.25 : 0.4);
  if (f.hp > 0) { thud(0.25, 0.12, 1200); puff(f.x, f.y, 5, f.c, 200); return; }
  f.dead = true;
  const chain = ball ? ++ball.chain : 1, pts = (f.kind === "king" ? 300 : f.kind === "lump" ? 40 : 10) * chain, heavy = f.r > 40;
  score += pts; pop(f.x, f.y - f.r, `${pts}`, chain > 1);
  puff(f.x, f.y, heavy ? 26 : 12, f.c, 180 + f.r * 4, 8 + f.r * 0.15); tone(330 * Math.pow(1.12, Math.min(chain, 12)), 0.12, 0.08, "triangle", 700 + chain * 60);
  freeze = Math.max(freeze, heavy ? 0.06 : 0.025); shake = Math.max(shake, heavy ? 0.35 : 0.12);
  // lumps fall apart into fresh ammo
  const bits = f.kind === "lump" ? 3 : f.kind === "king" ? 7 : 0;
  for (let i = 0; i < bits; i++) { const b = foe("bunny", f.x + rand(-20, 20), f.y - 10); b.vx = rand(-260, 260); b.vy = rand(-600, -300); if (ball) ball.hit.add(b); }
  if (f.kind === "king") hearts = Math.min(HEARTS, hearts + 1);
}
function burst(b) {
  const R = b.r + 34 + b.size * 5; b.life = 0; fx.push({ k: "ring", x: b.x, y: b.y, vx: 0, vy: 0, r: R, life: 0.3 }); puff(b.x, b.y, 8 + b.size * 2, "#a59db5", 160 + R); thud(0.3, 0.2, 700);
  for (const f of [...foes]) if (!f.dead && !b.hit.has(f) && Math.hypot(f.x - b.x, f.y - b.y) < R + f.r * 0.6) damage(f, 1, b, Math.sign(f.x - b.x) * 400);
}
function suckFoe(f, dt) {
  // pulled along the cone, harder the closer it gets; returns true once it's swallowed
  const p = pivot(), n = nozzle(), dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy), off = Math.acos(clamp((dx * aim.x + dy * aim.y) / (d || 1), -1, 1));
  if (d > RANGE + f.r || (off > CONE + f.r / Math.max(d, 1) && Math.hypot(f.x - n.x, f.y - n.y) > 50)) return false;
  const nx = n.x - f.x, ny = n.y - f.y, m = Math.hypot(nx, ny) || 1, pull = lerp(3600, 1500, clamp(d / RANGE, 0, 1)), drag = Math.exp(-dt * 3);
  f.caught = Math.min(1, f.caught + dt * 14);
  f.vx = (f.vx + (nx / m) * pull * dt) * drag; f.vy = (f.vy + ((ny / m) * pull - (f.fly ? 0 : GRAV * 0.7)) * dt) * drag;
  if (m > 34) return false;
  f.dead = true;
  if (f.kind === "spark") { puff(n.x, n.y, 16, "#ffd23f", 420); pop(n.x, n.y - 30, "⚡", true); tone(1400, 0.25, 0.12, "sawtooth", 100); hurtCarter(-carter.face); return true; }
  ammo++; gulp = 1; score += 2; puff(n.x, n.y, 3, f.c, 90, 6); tone(300 + ammo * 55, 0.09, 0.09, "sine", 520 + ammo * 70); if (ammo === TANK) { tone(1050, 0.18, 0.06); sucking = false; }
  return true;
}
function simFoe(f, dt) {
  f.t += dt; f.hurt = Math.max(0, f.hurt - dt); f.sq = lerp(f.sq, 0, 1 - Math.exp(-dt * 9)); f.caught = Math.max(0, f.caught - dt * 6);
  const half = AW / 2 - f.r, to = Math.sign(carter.x - f.x) || 1, live = state === "play", pace = (0.72 + Math.min(0.7, wave * 0.035)) * (AW < 700 ? 0.85 : 1), heavy = f.r > 40;
  if (sucking && f.suck && suckFoe(f, dt)) return;
  if (!f.fly) f.vy += GRAV * dt;
  else if (f.caught < 0.3) {
    // moths circle overhead and swoop; sparks drift in at chest height
    const moth = f.kind === "moth", wantY = moth ? (f.t % 5 > 3.2 ? -80 : -330) : -120 - Math.sin(f.t) * 60, sp = (moth ? 150 : 75) * pace;
    f.vx = lerp(f.vx, live ? to * sp + Math.sin(f.t * 2.3 + f.seed) * 90 : Math.sin(f.t) * 60, 1 - Math.exp(-dt * 2)); f.vy = lerp(f.vy, clamp((wantY - f.y) * 1.6, -260, 260), 1 - Math.exp(-dt * 3));
  }
  f.x += f.vx * dt; f.y += f.vy * dt;
  if (Math.abs(f.x) > half) { f.x = clamp(f.x, -half, half); f.vx *= -0.4; }
  if (f.y > -f.r) {
    if (f.vy > 250) {
      f.sq = Math.min(1, f.vy / 900);
      if (heavy) { shake = Math.max(shake, f.r / 420); thud(0.2, 0.2, 300); puff(f.x, -4, 6, "#c9c2d6", 200); }
      if (f.kind === "king" && live && foes.length < 12) { const b = foe("bunny", f.x, -f.r); b.vx = rand(-380, 380); b.vy = -520; }
    }
    f.y = -f.r; f.vy = 0;
    if (!f.fly) {
      f.vx *= Math.exp(-dt * 10); f.hop -= dt;
      if (f.hop <= 0) { f.hop = heavy ? rand(1.1, 1.6) : rand(0.35, 0.8) / pace; f.vy = -(f.kind === "king" ? 760 : heavy ? 480 : rand(330, 520)); f.vx = live ? to * (f.kind === "king" ? 150 : heavy ? 110 : rand(130, 210)) * pace : rand(-80, 80); f.sq = -0.6; }
    }
  }
  // touching Carter hurts, unless it's already on its way up the nozzle
  if (live && f.caught < 0.35 && Math.abs(f.x - carter.x) < f.r * 0.85 + 20 && f.y + f.r * 0.85 > carter.y - 175 && f.y - f.r * 0.85 < carter.y) hurtCarter(Math.sign(carter.x - f.x) || 1);
}
function simBall(b, dt) {
  b.vy += 320 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; b.a += (b.vx / b.r) * dt;
  const bh = AW / 2 - b.r;
  if (Math.abs(b.x) > bh) { b.x = clamp(b.x, -bh, bh); b.vx *= -0.85; thud(0.12, 0.08); }
  if (b.y > -b.r) { b.y = -b.r; b.vy *= -0.75; b.vx *= 0.97; }
  if (b.y < -AH + b.r) { b.y = -AH + b.r; b.vy = Math.abs(b.vy) * 0.8; }
  if (Math.random() < dt * 40) fx.push({ k: "puff", x: b.x, y: b.y, vx: rand(-20, 20), vy: rand(-20, 20), r: b.r * 0.4, c: "#c9c2d6", life: 0.4, max: 0.8 });
  for (const f of [...foes]) {
    if (f.dead || b.life <= 0 || b.hit.has(f) || Math.hypot(f.x - b.x, f.y - b.y) > f.r + b.r) continue;
    const n = Math.min(b.power, f.hp); b.hit.add(f); b.power -= n; damage(f, n, b, b.vx);
    if (b.power <= 0) burst(b);
  }
  if (b.life <= 0 && b.power > 0) { b.power = 0; burst(b); }
}
function sim(dt) {
  T += dt; shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt * 4); banner = Math.max(0, banner - dt); kick = Math.max(0, kick - dt * 5); gulp = Math.max(0, gulp - dt * 6);
  if (freeze > 0) { freeze -= dt; return; }
  const c = carter; c.safe = Math.max(0, c.safe - dt); c.ouch = Math.max(0, c.ouch - dt);
  if (state === "play" || state === "menu") aimAt();
  sucking = state === "play" && press.on && c.ouch <= 0 && ammo < TANK; full = state === "play" && ammo >= TANK;
  // walking: the keys, or towards a held pointer that's out of reach
  const reach = press.x - c.x, ground = c.y >= 0, go = state !== "play" || c.ouch > 0 ? 0 : key.r || key.l ? key.r - key.l : press.on && Math.abs(reach) > 200 ? Math.sign(reach) : 0;
  c.vx = lerp(c.vx, go * WALK, 1 - Math.exp(-dt * (go ? 10 : ground ? 7 : 1.5))); c.vy += GRAV * dt; c.x += c.vx * dt; c.y += c.vy * dt;
  const half = AW / 2 - 34; if (Math.abs(c.x) > half) { c.x = clamp(c.x, -half, half); c.vx = 0; }
  if (c.y > 0) { if (c.vy > 300) { puff(c.x, -2, 6, "#c9c2d6", 160, 7); thud(0.15, 0.12); } c.y = 0; c.vy = 0; }
  for (const f of [...foes]) if (!f.dead) simFoe(f, dt);
  for (const b of balls) simBall(b, dt);
  balls = balls.filter((b) => b.life > 0); foes = foes.filter((f) => !f.dead);
  if (state === "dead") { endT += dt; if (endT > 1.3) over(); return; }
  if (state !== "play") return;
  // dust falls in from the top of the case
  spawnT -= dt; const cap = clamp(Math.floor(AW / 95) + Math.floor(wave / 3), 5, 14);
  if (queue.length && spawnT <= 0 && foes.length < cap) {
    const k = queue.shift(), r = TYPES[k].r; let x = 0;
    for (let i = 0; i < 12; i++) { x = rand(-AW / 2 + r, AW / 2 - r); if (Math.abs(x - c.x) > 150 + r) break; }
    foe(k, x, -AH - r); spawnT = Math.max(0.25, 1.05 - wave * 0.06);
  }
  if (!queue.length && !foes.length) { restT += dt; if (restT > 0.9) { restT = 0; nextWave(); } } else restT = 0;
  // never leave him with nothing to load
  if (!ammo && !balls.length && foes.length && !foes.some((f) => f.suck && f.kind !== "spark")) { helpT += dt; if (helpT > 1) { helpT = 0; foe("bunny", (c.x > 0 ? -1 : 1) * AW * 0.3, -AH - 20); } } else helpT = 0;
}
function over() {
  state = "over"; const isBest = score > best;
  if (isBest) { best = score; try { localStorage.setItem("carter-vac-best", String(best)); } catch {} }
  $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
const oval = (x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); };
const rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const poly = (pts, c) => { ctx.fillStyle = c; ctx.beginPath(); for (const [x, y] of pts) ctx.lineTo(x, y); ctx.fill(); };
// a fluffy blob: scalloped edge that breathes
function fluff(r, seed, c, d, n = 11) {
  for (const [g, col] of [[3, OUT], [0, c]]) {
    dot(0, 0, r * 0.86 + g, col);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, q = r * (0.8 + 0.06 * Math.sin(T * 5 + seed + i * 2.1)); dot(Math.cos(a) * q, Math.sin(a) * q, r * 0.27 + g, col); }
  }
  ctx.strokeStyle = d; ctx.lineWidth = Math.max(2, r * 0.08); ctx.lineCap = "round";
  for (const [a, q] of [[2.2, 0.62], [0.7, 0.7], [1.5, 0.72]]) { ctx.beginPath(); ctx.arc(0, 0, r * q, a - 0.25, a + 0.25); ctx.stroke(); }
}
function drawSpark(r, c) {
  ctx.save(); ctx.rotate(T * 3);
  for (const [g, col] of [[4, OUT], [0, Math.sin(T * 30) > 0 ? "#fff3b0" : c]]) poly(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU, q = (i % 2 ? r * 0.68 : r * 1.35) + g; return [Math.cos(a) * q, Math.sin(a) * q]; }), col);
  ctx.restore(); ctx.strokeStyle = "#4c6ef5"; ctx.lineWidth = 2.5;
  for (let i = 0; i < 2; i++) { const a = rand(0, TAU); ctx.beginPath(); for (const [o, q] of [[0, 1.3], [0.2, 1.7], [0, 2]]) ctx.lineTo(Math.cos(a + o) * r * q, Math.sin(a + o) * r * q); ctx.stroke(); }
}
function drawFoe(f) {
  ctx.save(); ctx.translate(f.x, f.y);
  const r = f.r, look = Math.sign(carter.x - f.x) || 1, n = nozzle();
  if (f.caught > 0.05) { const a = Math.atan2(n.y - f.y, n.x - f.x), j = 2 * f.caught; ctx.rotate(a); ctx.scale(1 + f.caught * 0.35, 1 - f.caught * 0.25); ctx.rotate(-a); ctx.translate(rand(-j, j), rand(-j, j)); }
  else { const s = f.sq * 0.35 - (f.fly ? 0 : clamp(Math.abs(f.vy) / 2600, 0, 0.2)); ctx.translate(0, r * s); ctx.scale(1 + s, 1 - s); }
  if (f.kind === "spark") drawSpark(r, f.c);
  else {
    for (const s of [-1, 1]) {
      ctx.save();
      if (f.kind === "moth") { ctx.scale(s, 1); ctx.rotate(-0.5 + Math.sin(T * 28) * 0.6); oval(r * 1.35, 0, r * 1.05, r * 0.6, OUT); oval(r * 1.35, 0, r * 1.05 - 3, r * 0.6 - 3, "#f3e6c8"); }
      else { ctx.translate(s * r * 0.42, -r * 0.7); ctx.rotate(s * (0.22 + clamp(f.vy / 1500, -0.5, 0.5)) + Math.sin(f.t * 6 + s) * 0.06); oval(0, -r * 0.5, r * 0.25 + 3, r * 0.65 + 3, OUT); oval(0, -r * 0.5, r * 0.25, r * 0.65, f.c); oval(0, -r * 0.45, r * 0.11, r * 0.42, "#f2b8c6"); }
      ctx.restore();
    }
    fluff(r, f.seed, f.hurt > 0 ? "#fff" : f.c, f.d, r > 40 ? 15 : 10);
  }
  // face: cross when hunting, shocked when it's being sucked in
  const shock = f.caught > 0.3 || f.hurt > 0, ex = shock ? 0 : look * r * 0.14;
  for (const s of [-1, 1]) { const x = ex + s * r * 0.32; dot(x, -r * 0.12, r * (shock ? 0.25 : 0.2), "#fff"); dot(x + (shock ? 0 : look * r * 0.06), -r * 0.1, r * (shock ? 0.08 : 0.12), OUT); }
  if (!shock) { ctx.strokeStyle = OUT; ctx.lineWidth = Math.max(2.5, r * 0.09); ctx.lineCap = "round"; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(ex + s * r * 0.54, -r * 0.46); ctx.lineTo(ex + s * r * 0.16, -r * 0.3); ctx.stroke(); } }
  oval(ex, r * 0.3, r * (shock ? 0.13 : 0.2), r * (shock ? 0.17 : 0.07), OUT);
  if (f.kind === "king") { poly([[-34, -r * 0.84], [-41, -r * 1.36], [-16, -r * 1.13], [0, -r * 1.47], [16, -r * 1.13], [41, -r * 1.36], [34, -r * 0.84]], OUT); poly([[-29, -r * 0.88], [-34, -r * 1.25], [-15, -r * 1.06], [0, -r * 1.36], [15, -r * 1.06], [34, -r * 1.25], [29, -r * 0.88]], "#ffd23f"); }
  ctx.restore();
  if (f.max) { rr(f.x - 70, f.y - r * 2 - 14, 140, 12, 6, OUT); rr(f.x - 67, f.y - r * 2 - 11, 134 * clamp(f.hp / f.max, 0.04, 1), 6, 3, "#ff5a4e"); }
}
// the glass tank on his back fills with the dust he has sucked up
carter.back = (c, j) => {
  ctx.save(); ctx.translate(j.neck.x, j.neck.y); ctx.rotate(carter.rig.lean); ctx.translate(-38 + (full ? Math.sin(T * 60) * 2 : 0), 34); ctx.scale(1 + gulp * 0.09, 1 + gulp * 0.06);
  rr(-23, -40, 46, 84, 16, OUT); rr(-19, -36, 38, 76, 13, "#eaf6fb");
  ctx.save(); ctx.beginPath(); ctx.roundRect(-19, -36, 38, 76, 13); ctx.clip();
  for (let i = 0; i < ammo; i++) { const x = (i % 2 ? 8 : -8) + Math.sin(T * 9 + i) * (sucking ? 2 : 0.5), y = 30 - Math.floor(i / 2) * 18; dot(x, y, 13, "#7d748f"); dot(x, y, 11, "#a59db5"); dot(x - 3, y - 2, 2, OUT); dot(x + 3, y - 2, 2, OUT); }
  rr(-13, -28, 5, 56, 2.5, "rgba(255,255,255,.5)"); ctx.restore();
  rr(-25, -46, 50, 14, 6, OUT); rr(-22, -43, 44, 8, 4, full && Math.sin(T * 20) > 0 ? "#ffd23f" : "#ff5a4e"); rr(-25, 36, 50, 12, 6, OUT); ctx.restore();
};
// the vacuum gun, held at his chest (drawn in Carter's mirrored space)
carter.front = (c, j) => {
  const a = Math.atan2(aim.y, aim.x * carter.face), gx = 8, gy = -90;
  ctx.strokeStyle = OUT; ctx.lineCap = "round"; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(j.neck.x - 34, j.neck.y + 70); ctx.quadraticCurveTo(gx - 20, gy + 78, gx + Math.cos(a) * 4, gy + Math.sin(a) * 4 + 4); ctx.stroke();
  ctx.strokeStyle = "#9aa3b2"; ctx.lineWidth = 7; ctx.setLineDash([3, 8]); ctx.stroke(); ctx.setLineDash([]);
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(a); const b = sucking ? 1 : 0; ctx.translate(-kick * 16 + rand(-b, b), rand(-b, b));
  rr(-16, -14, 50, 28, 9, OUT); rr(-13, -11, 44, 22, 7, "#ff5a4e"); rr(-8, -8, 30, 5, 2.5, "rgba(255,255,255,.4)"); rr(30, -9, 24, 18, 4, OUT); rr(32, -6, 20, 12, 3, "#c5ccd8");
  const fl = 23 + gulp * 7 + kick * 6; poly([[50, -11], [GUN + 4, -fl - 3], [GUN + 4, fl + 3], [50, 11]], OUT); poly([[52, -8], [GUN, -fl], [GUN, fl], [52, 8]], "#3a3d45"); rr(GUN - 5, -fl, 5, fl * 2, 0, "#ffb020");
  ctx.restore();
};
function poseCarter(dt) {
  const c = carter, air = c.y < -4, down = state === "dead" || state === "over";
  let t = down ? POSE.sad : c.ouch > 0 ? POSE.panic : sucking ? { ...POSE.guard, lean: -0.1, l0: -0.35, l1: 0.4 } : POSE.guard;
  if (air) t = { ...t, l0: -0.5, k0: -0.9, l1: 0.8, k1: -1 };
  else if (Math.abs(c.vx) > 30 && c.ouch <= 0 && !down) t = { ...walkPose(c.walk, clamp(Math.abs(c.vx) / 300, 0.3, 1)), lean: 0.12 * Math.sign(c.vx * c.face) };
  const k = 1 - Math.exp(-dt * 16); for (const n of KEYS) c.rig[n] = lerp(c.rig[n], t[n], k);
  c.walk += c.vx * c.face * dt * 0.035;
  if (down) return;
  // both hands on the gun
  const j = joints(c.rig), L = 22 * 1.3, a = Math.atan2(aim.y, aim.x * c.face), cs = Math.cos(a), sn = Math.sin(a);
  for (const [ak, ek, arm, grip] of [["a0", "e0", j.A0, 2], ["a1", "e1", j.A1, 38]]) {
    const q = grip - kick * 16, dx = 8 + cs * q - sn * 10 - arm.sh.x, dy = -90 + sn * q + cs * 10 - arm.sh.y, d = clamp(Math.hypot(dx, dy), 8, 2 * L - 0.5), b = Math.acos(d / (2 * L));
    c.rig[ak] = Math.atan2(dx, dy) - b; c.rig[ek] = 2 * b;
  }
}
function drawRoom() {
  // inside the case: motherboard traces, a big slow fan, RAM with RGB
  const top = -AH, L = -AW / 2, tint = (s, l) => `hsl(${hue} ${s}% ${l}%)`, glow = tint(75, 62);
  ctx.fillStyle = tint(30, 89); ctx.fillRect(L - 40, top - 40, AW + 80, AH + 80);
  ctx.strokeStyle = tint(28, 82); ctx.lineWidth = 5; ctx.lineJoin = "round";
  for (let i = 0; i < 9; i++) { const y = top + 40 + i * 24, x = L + AW * 0.16 - i * 12; ctx.beginPath(); ctx.moveTo(L - 20, y); ctx.lineTo(x, y); ctx.lineTo(x + 50, y + 50); ctx.lineTo(x + 50, 20); ctx.stroke(); }
  const fr = Math.min(AH * 0.3, AW * 0.24), fy = -AH * 0.56; ctx.save(); ctx.translate(0, fy); dot(0, 0, fr + 16, tint(26, 78)); dot(0, 0, fr, tint(30, 85)); ctx.rotate(T * 0.8); ctx.fillStyle = tint(26, 79);
  for (let i = 0; i < 7; i++) { ctx.rotate(TAU / 7); ctx.beginPath(); ctx.moveTo(0, -12); ctx.quadraticCurveTo(fr * 0.5, -fr * 0.42, fr * 0.94, -fr * 0.12); ctx.quadraticCurveTo(fr * 0.6, fr * 0.1, 0, 12); ctx.fill(); }
  dot(0, 0, fr * 0.24, tint(26, 74)); ctx.restore();
  ctx.strokeStyle = glow; ctx.lineWidth = 6; ctx.globalAlpha = 0.55 + Math.sin(T * 2) * 0.2; ctx.beginPath(); ctx.arc(0, fy, fr + 8, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  for (let i = 0; i < 4; i++) { const x = AW / 2 - 46 - i * 34; rr(x, -AH * 0.82, 22, AH * 0.5, 5, tint(18, 74)); ctx.globalAlpha = 0.7; rr(x + 3, -AH * 0.82 + 3, 16, 26, 4, `hsl(${(hue + i * 30 + T * 40) % 360} 80% 65%)`); ctx.globalAlpha = 1; }
  // floor: the power-supply shroud with a light strip
  ctx.fillStyle = "#2b2d36"; ctx.fillRect(L - 40, 0, AW + 80, FLOOR + 60); ctx.fillStyle = glow; ctx.fillRect(L - 40, 0, AW + 80, 6);
  for (let row = 0; row * 26 < FLOOR; row++) for (let x = -Math.ceil(AW / 80) * 40; x < AW / 2; x += 40) rr(x + (row % 2) * 20, 28 + row * 26, 22, 9, 4.5, "rgba(255,255,255,.06)");
}
function drawCone() {
  if (!sucking) return;
  const n = nozzle(), len = RANGE - GUN, s = Math.tan(CONE) * len;
  ctx.save(); ctx.translate(n.x, n.y); ctx.rotate(Math.atan2(aim.y, aim.x));
  const g = ctx.createLinearGradient(0, 0, len, 0); g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(1, "rgba(255,255,255,0)"); poly([[0, -22], [len, -s - 20], [len, s + 20], [0, 22]], g);
  ctx.lineCap = "round"; ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) { const q = 1 - ((T * 1.9 + i * 0.283) % 1), q2 = Math.max(0, q - 0.1), lane = (((i * 0.618) % 1) * 2 - 1) * 0.9, y = (p) => lane * lerp(20, s, p) + Math.sin(p * 7 + i) * 6; ctx.strokeStyle = `rgba(90,100,130,${0.4 * (1 - q)})`; ctx.beginPath(); ctx.moveTo(q * len, y(q)); ctx.lineTo(q2 * len, y(q2)); ctx.stroke(); }
  ctx.restore();
}
function heart(x, y, s, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y + s * 0.9); ctx.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.8, y - s * 1.1, x, y - s * 0.35); ctx.bezierCurveTo(x + s * 0.8, y - s * 1.1, x + s * 1.5, y - s * 0.1, x, y + s * 0.9); ctx.fill(); }
function drawFx() {
  for (const p of fx) {
    if (p.k === "puff") { const k = p.life / p.max; ctx.globalAlpha = clamp(k, 0, 1); dot(p.x, p.y, p.r * (1.5 - k / 2), p.c); }
    else if (p.k === "ring") { const k = p.life / 0.3; ctx.globalAlpha = clamp(k, 0, 1); ctx.strokeStyle = "#fff"; ctx.lineWidth = 24 * k; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.65), 0, TAU); ctx.stroke(); }
    else { ctx.globalAlpha = clamp(p.life * 3, 0, 1); ctx.font = `800 ${p.big ? 40 : 26}px system-ui`; ctx.textAlign = "center"; ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.strokeStyle = "#fff"; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.big ? "#ff5a4e" : "#1d1d1f"; ctx.fillText(p.s, p.x, p.y); }
  }
  ctx.globalAlpha = 1;
}
function draw(dt) {
  const s = shake * 22; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (W / 2 + rand(-s, s)) * DPR, (AH * Z + rand(-s, s)) * DPR);
  drawRoom();
  for (const o of [...foes, carter]) { const r = (o.r || 44) * clamp(1 + (o.y + (o.r || 0)) / 700, 0.3, 1); oval(o.x, 9, r, r * 0.16, "rgba(0,0,0,.25)"); }
  drawCone(); for (const f of foes) if (f.r > 40) drawFoe(f);
  poseCarter(dt); if (!(carter.safe > 0 && state === "play" && Math.sin(T * 40) > 0.4)) drawFighter(ctx, carter, T);
  for (const f of foes) if (f.r <= 40) drawFoe(f);
  for (const b of balls) { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); fluff(b.r, 0, "#b9b1c9", "#7d748f", 12); for (const q of [-1, 1]) dot(q * b.r * 0.25, -b.r * 0.15, b.r * 0.12, OUT); ctx.restore(); }
  drawFx();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (flash > 0) { ctx.fillStyle = `rgba(255,59,48,${flash * 0.3})`; ctx.fillRect(0, 0, W, H); }
  if (state !== "play" && state !== "dead") return;
  ctx.textAlign = "center"; ctx.fillStyle = "#1d1d1f"; ctx.font = "800 34px system-ui"; ctx.fillText(score, W / 2, 44);
  for (let i = 0; i < HEARTS; i++) heart(W - 24 - i * 30, 30, 11, i < hearts ? "#ff3b30" : "rgba(29,29,31,.16)");
  if (banner > 0) { const k = clamp((1.6 - banner) * 5, 0, 1); ctx.globalAlpha = clamp(banner * 3, 0, 1); ctx.font = `900 ${Math.round(110 * (1.6 - 0.6 * k))}px system-ui`; ctx.lineWidth = 14; ctx.lineJoin = "round"; ctx.strokeStyle = "#fff"; ctx.strokeText(wave, W / 2, H * 0.36); ctx.fillStyle = "#ff5a4e"; ctx.fillText(wave, W / 2, H * 0.36); ctx.globalAlpha = 1; }
}

let last = performance.now(), accT = 0;
function frame(t) {
  const dt = clamp((t - last) / 1000, 0, 0.05); last = t; accT += dt;
  while (accT >= STEP) { sim(STEP); accT -= STEP; }
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === "puff") { const q = Math.exp(-dt * 3); p.vx *= q; p.vy *= q; } } fx = fx.filter((p) => p.life > 0);
  if (vac) { vac.g.gain.setTargetAtTime(sucking ? 0.09 : 0, ac.currentTime, 0.05); vac.o.frequency.setTargetAtTime(110 + ammo * 14, ac.currentTime, 0.05); vac.f.frequency.setTargetAtTime(800 + ammo * 130, ac.currentTime, 0.05); }
  draw(dt); requestAnimationFrame(frame);
}
resize(); press.sx = W * 0.8; press.sy = H * 0.7; for (const k of [-0.36, 0.3, 0.4]) foe("bunny", k * AW, -21);
requestAnimationFrame(frame);
