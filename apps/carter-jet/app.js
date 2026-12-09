// Carter Jet — jetpack arena shooter. Fly with limited fuel (land to refill), aim the blaster,
// survive waves of drones. Every fifth wave is a boss; beating one upgrades the blaster.
import { POSE, KEYS, walkPose, drawFighter, joints, U } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const TOUCH = matchMedia("(pointer: coarse)").matches;

/* ---------- arena: fitted to the screen, so phones get a tall arena ---------- */
let W = 0, H = 0, DPR = 1, Z = 1, AW = 640, AH = 640, FLOOR = 600, plats = [];
function resize() {
  const r = canvas.getBoundingClientRect();
  DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W, H) / (W < 600 ? 450 : 580); AW = W / Z; AH = H / Z; FLOOR = AH - (TOUCH ? 150 : 40);
  const w = Math.min(190, AW * 0.3);
  plats = [{ x: AW * 0.22 - w / 2, y: FLOOR - 175, w }, { x: AW * 0.78 - w / 2, y: FLOOR - 175, w }, { x: AW / 2 - w / 2, y: FLOOR - 340, w }];
  if (FLOOR > 780) plats.push({ x: AW * 0.22 - w / 2, y: FLOOR - 510, w }, { x: AW * 0.78 - w / 2, y: FLOOR - 510, w });
  if (p) { p.x = clamp(p.x, 30, AW - 30); p.y = Math.min(p.y, FLOOR); }
}
new ResizeObserver(resize).observe(canvas);

/* ---------- state ---------- */
const GRAV = 1500, THRUST = 2950, SPEED = 380, STEP = 1 / 120;
let state = "menu", T = 0, p = null, foes = [], shots = [], hostile = [], beams = [], gifts = [], fx = [];
let wave = 0, queue = [], spawnT = 0, rest = 0, score = 0, combo = 1, comboT = 0, best = 0, freeze = 0, slow = 0, shake = 0, gun = 0, deadT = 0, bossRef = null, banner = 0;
try { best = +localStorage.getItem("carter-jet-best") || 0; } catch {}

function newPlayer() {
  return {
    kind: "carter", size: 1, x: AW / 2, y: FLOOR, vx: 0, vy: 0, face: 1, fuel: 1, hp: 5, inv: 0, ground: true, jet: false, drop: 0,
    fireT: 0, flash: 0, walk: 0, moving: 0, aimA: 1.4, hurtT: 0, st: "idle", rig: { ...POSE.guard },
    back: drawPack, front: drawGun,
  };
}
function start() {
  audio(); p = newPlayer(); foes = []; shots = []; hostile = []; beams = []; gifts = []; fx = [];
  wave = 0; queue = []; rest = 0.6; score = 0; combo = 1; gun = 0; deadT = 0; bossRef = null; slow = 0;
  state = "play"; $("#ui").classList.add("hide");
}

/* ---------- input ---------- */
const key = { left: 0, right: 0, up: 0, down: 0, fire: 0 }, mouse = { x: 0, y: 0, used: false, down: false };
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const KEYMAP = { KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", KeyW: "up", ArrowUp: "up", Space: "up", KeyS: "down", ArrowDown: "down", KeyJ: "fire" };
addEventListener("keydown", (e) => {
  if (state !== "play" && (e.code === "Enter" || e.code === "Space") && !e.repeat) { e.preventDefault(); start(); return; }
  const k = KEYMAP[e.code]; if (k) { e.preventDefault(); key[k] = 1; }
});
addEventListener("keyup", (e) => { const k = KEYMAP[e.code]; if (k) key[k] = 0; });
addEventListener("blur", () => { for (const k in key) key[k] = 0; mouse.down = false; stick.id = null; });
const wrap = $("#wrap");
wrap.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse") { mouse.x = e.clientX; mouse.y = e.clientY; mouse.used = true; }
  if (e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; }
});
wrap.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,a")) return;
  if (e.pointerType === "mouse") { mouse.down = e.button === 0; mouse.x = e.clientX; mouse.y = e.clientY; mouse.used = true; return; }
  if (stick.id === null && e.clientX < W * 0.65) { stick.id = e.pointerId; stick.ox = stick.x = e.clientX; stick.oy = stick.y = e.clientY; try { wrap.setPointerCapture(e.pointerId); } catch {} }
});
const lift = (e) => { if (e.pointerType === "mouse") mouse.down = false; if (e.pointerId === stick.id) stick.id = null; };
wrap.addEventListener("pointerup", lift); wrap.addEventListener("pointercancel", lift);
wrap.addEventListener("contextmenu", (e) => e.preventDefault());
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = TOUCH ? "thumb to fly · aims and shoots by itself" : "WASD fly · mouse aim · click to shoot · land to refuel";
function controls() {
  let x = key.right - key.left, up = key.up, down = key.down;
  if (stick.id !== null) {
    const dx = (stick.x - stick.ox) / 55, dy = (stick.y - stick.oy) / 55;
    x = Math.abs(dx) > 0.2 ? clamp(dx, -1, 1) : 0; up = dy < -0.35; down = dy > 0.7;
  }
  return { x, up, down };
}

/* ---------- sound ---------- */
let ac, noise, hiss;
function audio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = ac.createBufferSource(), f = ac.createBiquadFilter(); hiss = ac.createGain();
      n.buffer = noise; n.loop = true; f.type = "bandpass"; f.frequency.value = 900; hiss.gain.value = 0; n.connect(f).connect(hiss).connect(ac.destination); n.start();
    }
    ac.resume();
  } catch {}
}
function tone(f0, f1, len, vol, type = "square") {
  if (!ac || ac.state !== "running") return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}
function boom(vol = 0.4, len = 0.35) {
  if (!ac || ac.state !== "running") return;
  const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  n.buffer = noise; f.type = "lowpass"; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(120, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t); n.stop(t + len);
}

/* ---------- enemies ---------- */
const KINDS = {
  bug: { r: 19, hp: 2, pts: 100 }, drone: { r: 25, hp: 4, pts: 150 }, bomber: { r: 27, hp: 5, pts: 200 },
  laser: { r: 23, hp: 6, pts: 250 }, brute: { r: 40, hp: 14, pts: 300 }, boss: { r: 74, hp: 130, pts: 3000 },
};
const pace = () => 1 + wave * 0.045;
function spawn(k, x, y) {
  const d = KINDS[k], side = Math.random() < 0.5 ? -1 : 1;
  const e = { k, r: d.r, hp: d.hp, max: d.hp, pts: d.pts, t: 0, cd: rand(1, 2), flash: 0, vx: 0, vy: 0, phase: rand(0, 6), charge: 0 };
  if (x === undefined) {
    if (k === "laser") { e.x = side < 0 ? 34 : AW - 34; e.y = -40; e.side = side; }
    else if (k === "bomber") { e.x = side < 0 ? -40 : AW + 40; e.y = rand(70, 140); e.vx = -side * 130 * pace(); }
    else if (k === "boss") { e.x = AW / 2; e.y = -120; e.hp = e.max = 130 + Math.floor(wave / 5 - 1) * 60; e.cd = 2; }
    else if (Math.random() < 0.6) { e.x = side < 0 ? -40 : AW + 40; e.y = rand(60, FLOOR * 0.6); }
    else { e.x = rand(60, AW - 60); e.y = -40; }
  } else { e.x = x; e.y = y; e.vx = rand(-200, 200); e.vy = rand(-260, -60); }
  e.goal = { x: rand(70, AW - 70), y: rand(70, FLOOR * 0.45) };
  foes.push(e); return e;
}
function planWave() {
  // clearing a wave mends one heart
  if (wave && p.hp < 5) { p.hp++; fx.push({ k: "txt", x: p.x, y: p.y - 150, s: "+♥", life: 1, max: 1 }); }
  wave++; banner = 1.6;
  if (wave % 5 === 0) { queue = ["boss"]; return; }
  const menu = [["bug", 1, 1], ["drone", 2, 2], ["bomber", 2, 3], ["laser", 3, 4], ["brute", 4, 6]].filter((m) => wave >= m[2]);
  let budget = 3 + wave * 2; queue = [];
  while (budget > 0) { const m = pick(menu); queue.push(m[0]); budget -= m[1]; }
}
function aimAt(e, speed, spread = 0, n = 1) {
  const a = Math.atan2(p.y - 70 - e.y, p.x - e.x);
  for (let i = 0; i < n; i++) { const q = a + (i - (n - 1) / 2) * spread; hostile.push({ k: "orb", x: e.x, y: e.y, vx: Math.cos(q) * speed, vy: Math.sin(q) * speed, r: 9 }); }
  tone(520, 260, 0.12, 0.08, "sawtooth");
}
function beam(y, from, x0, charge = 0.9) { beams.push({ y, from, x0, t: 0, charge, dur: 0.4 }); tone(200, 600, charge, 0.05, "sine"); }
function think(e, dt) {
  const px = p.x, py = p.y - 70, dx = px - e.x, dy = py - e.y, d = Math.hypot(dx, dy) || 1, sp = pace();
  e.t += dt; e.cd -= dt;
  if (e.k === "bug" || e.k === "brute") {
    const max = (e.k === "bug" ? 150 : 80) * sp, wob = Math.sin(e.t * 5 + e.phase) * 90;
    e.vx = lerp(e.vx, (dx / d) * max - (dy / d) * wob, 1 - Math.exp(-dt * 2.6)); e.vy = lerp(e.vy, (dy / d) * max + (dx / d) * wob, 1 - Math.exp(-dt * 2.6));
  } else if (e.k === "drone") {
    if (e.t > 3 || Math.hypot(e.goal.x - e.x, e.goal.y - e.y) < 20) { e.t = 0; e.goal = { x: rand(70, AW - 70), y: rand(70, FLOOR * 0.5) }; }
    e.vx = lerp(e.vx, (e.goal.x - e.x) * 1.6, 1 - Math.exp(-dt * 3)); e.vy = lerp(e.vy, (e.goal.y - e.y) * 1.6, 1 - Math.exp(-dt * 3));
    if (e.cd <= 0 && !e.charge) e.charge = 0.65;
    if (e.charge) { e.charge -= dt; if (e.charge <= 0) { e.charge = 0; e.cd = rand(1.9, 2.8) / sp; aimAt(e, 250 * Math.min(1.6, sp), 0.24, wave >= 7 ? 3 : 1); } }
  } else if (e.k === "bomber") {
    if ((e.x < 40 && e.vx < 0) || (e.x > AW - 40 && e.vx > 0)) e.vx = -e.vx; e.vy = (100 - e.y) * 2;
    if (e.cd <= 0 && e.x > 20 && e.x < AW - 20) { e.cd = rand(1.2, 1.8) / sp; hostile.push({ k: "bomb", x: e.x, y: e.y + 20, vx: e.vx * 0.3, vy: 40, r: 11 }); tone(300, 120, 0.2, 0.05, "triangle"); }
  } else if (e.k === "laser") {
    e.vx = 0; e.vy = e.charge ? 0 : clamp((py - e.y) * 2.5, -160 * sp, 160 * sp);
    if (e.cd <= 0 && !e.charge && e.y > 40) { e.charge = 1; beam(e.y, e.side < 0 ? "left" : "right", e.x, 0.95 / Math.min(1.4, sp)); }
    if (e.charge) { e.charge -= dt / (0.95 / Math.min(1.4, sp) + 0.4); if (e.charge <= 0) { e.charge = 0; e.cd = rand(2, 3) / sp; } }
  } else if (e.k === "boss") {
    const angry = e.hp < e.max / 2 ? 1.35 : 1;
    e.vx = lerp(e.vx, (AW / 2 + Math.sin(e.t * 0.6) * (AW / 2 - 110) - e.x) * 2, 1 - Math.exp(-dt * 2)); e.vy = (120 + Math.sin(e.t * 1.3) * 25 - e.y) * 2.5;
    if (e.cd <= 0) {
      e.cd = 2.3 / angry; const move = pick(["fan", "fan", "summon", "lasers", "rain"]);
      if (move === "fan") { e.charge = 0.5; e.next = "fan"; }
      else if (move === "summon") { for (let i = 0; i < 2 + (angry > 1); i++) spawn("bug", e.x + rand(-60, 60), e.y + 40); tone(200, 400, 0.3, 0.08, "sawtooth"); }
      else if (move === "lasers") { const a = rand(FLOOR * 0.35, FLOOR - 40); beam(a, "both", 0, 1.1); if (angry > 1) beam(a > FLOOR * 0.6 ? a - 200 : a + 200, "both", 0, 1.3); }
      else for (let i = 0; i < 5; i++) hostile.push({ k: "bomb", x: (AW / 6) * (i + 1) + rand(-30, 30), y: e.y + 40, vx: 0, vy: rand(-60, 60), r: 11 });
    }
    if (e.charge) { e.charge -= dt; if (e.charge <= 0) { e.charge = 0; aimAt(e, 235, 0.21, angry > 1 ? 9 : 7); } }
  }
  e.x += e.vx * dt; e.y += e.vy * dt;
  if (e.k !== "bomber" && e.k !== "laser") { e.x = clamp(e.x, -60, AW + 60); e.y = clamp(e.y, -60, FLOOR - e.r); }
  if (e.k === "laser") e.y = Math.max(e.y, e.k === "laser" && e.t < 1 ? Math.min(e.y, 60) : 40);
}

/* ---------- player ---------- */
const parts = () => [[p.x, p.y - 62, 24], [p.x + p.face * 6, p.y - 112, 27]];
const touches = (x, y, r) => parts().some(([a, b, c]) => Math.hypot(x - a, y - b) < r + c);
function hurt() {
  if (p.inv > 0 || state !== "play") return;
  p.hp--; p.inv = 1.3; p.hurtT = 0.35; p.vy = Math.min(p.vy, -250); shake = 0.4; freeze = 0.08; combo = 1;
  tone(220, 70, 0.3, 0.2, "sawtooth"); burst(p.x, p.y - 80, ["#ff5a4e", "#fff"], 12);
  if (p.hp <= 0) { state = "dying"; deadT = 0; p.vy = -420; boom(0.6, 0.8); burst(p.x - p.face * 20, p.y - 80, ["#ffb020", "#ff5a4e", "#555"], 30); }
}
function aimPoint() {
  if (mouse.used && !TOUCH) return { x: mouse.x / Z, y: mouse.y / Z, auto: false };
  let best = null, bd = 1e9;
  for (const e of foes) { if (e.x < 0 || e.x > AW || e.y < 0) continue; const d = Math.hypot(e.x - p.x, e.y - p.y + 80) - (e.k === "boss" ? 200 : 0); if (d < bd) { bd = d; best = e; } }
  return best ? { x: best.x + best.vx * 0.12, y: best.y + best.vy * 0.12, auto: true } : { x: p.x + p.face * 200, y: p.y - 95, auto: true, none: true };
}
function movePlayer(dt) {
  const c = controls();
  p.inv = Math.max(0, p.inv - dt); p.hurtT = Math.max(0, p.hurtT - dt); p.flash = Math.max(0, p.flash - dt); p.drop -= dt;
  p.vx = lerp(p.vx, c.x * SPEED, 1 - Math.exp(-dt * (p.ground ? 14 : 6)));
  p.jet = c.up && p.fuel > 0;
  if (p.jet) { p.vy -= THRUST * dt; p.fuel = Math.max(0, p.fuel - dt * 0.55); p.ground = false; if (Math.random() < dt * 40) fx.push({ k: "smoke", x: p.x - p.face * 18, y: p.y - 40, vx: rand(-30, 30), vy: rand(120, 220), r: rand(6, 11), life: 0.5, max: 0.5 }); }
  else p.fuel = Math.min(1, p.fuel + dt * (p.ground ? 1.3 : 0.12));
  if (c.down && p.ground && p.y < FLOOR) { p.drop = 0.25; p.ground = false; }
  p.vy = clamp(p.vy + GRAV * dt, -560, 950);
  const oy = p.y; p.x = clamp(p.x + p.vx * dt, 26, AW - 26); p.y += p.vy * dt;
  if (p.y < 150) { p.y = 150; p.vy = Math.max(p.vy, 0); }
  p.ground = false;
  if (p.y >= FLOOR) { if (p.vy > 500) burst(p.x, FLOOR, ["#c9ced6"], 6); p.y = FLOOR; p.vy = 0; p.ground = true; }
  else if (p.vy >= 0 && p.drop <= 0) for (const q of plats) if (p.x > q.x - 6 && p.x < q.x + q.w + 6 && oy <= q.y + 1 && p.y >= q.y) { p.y = q.y; p.vy = 0; p.ground = true; }
  // aim, face and shoot
  const aim = aimPoint(), sx = p.x, sy = p.y - 88, ax = aim.x - sx, ay = aim.y - sy;
  if (Math.abs(ax) > 12) p.face = ax > 0 ? 1 : -1;
  p.aimA = Math.atan2(ax * p.face, ay);
  p.fireT -= dt;
  const firing = TOUCH ? !aim.none : (mouse.down || key.fire);
  if (firing && p.fireT <= 0) {
    p.fireT = [0.12, 0.1, 0.085, 0.075][Math.min(gun, 3)];
    const j = joints(p.rig), h = j.A0.hand, dir = { x: p.face * Math.sin(p.aimA), y: Math.cos(p.aimA) };
    const mx = p.x + p.face * h.x + dir.x * 26 * U, my = p.y + h.y + dir.y * 26 * U, n = gun >= 2 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(dir.y, dir.x) + rand(-0.035, 0.035) + (n > 1 ? (i - 0.5) * 0.09 : 0);
      shots.push({ x: mx, y: my, vx: Math.cos(a) * 980, vy: Math.sin(a) * 980, life: 1.2 });
    }
    p.flash = 0.05; p.vx -= dir.x * 30; tone(900, 300, 0.06, 0.035);
  }
}

/* ---------- effects ---------- */
function burst(x, y, colors, n, pow = 1) {
  for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(80, 380) * pow; fx.push({ k: "bit", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(2, 6) * pow, c: colors[i % colors.length], life: rand(0.3, 0.7), max: 0.7 }); }
}
function explode(e) {
  const big = e.k === "boss" ? 2.2 : e.k === "brute" ? 1.5 : 1;
  burst(e.x, e.y, ["#ffb020", "#ff5a4e", "#fff", "#3a3d45"], Math.round(18 * big), big);
  for (let i = 0; i < 5 * big; i++) fx.push({ k: "smoke", x: e.x + rand(-15, 15) * big, y: e.y + rand(-15, 15) * big, vx: rand(-60, 60), vy: rand(-80, 0), r: rand(10, 20) * big, life: 0.7, max: 0.7 });
  fx.push({ k: "ring", x: e.x, y: e.y, r: 70 * big, life: 0.35, max: 0.35 });
  shake = Math.max(shake, 0.12 * big); boom(0.25 * big, 0.3 * big);
}
function kill(e) {
  e.dead = true; explode(e);
  const got = Math.round(e.pts * combo); score += got; fx.push({ k: "txt", x: e.x, y: e.y - 20, s: `+${got}`, life: 0.8, max: 0.8 });
  combo = Math.min(8, combo + (comboT > 0 ? 1 : 0)); comboT = 2;
  if (e.k === "brute") for (let i = 0; i < 3; i++) spawn("bug", e.x + rand(-20, 20), e.y + rand(-20, 20));
  if (e.k === "boss") { slow = 1.2; freeze = 0.15; gun++; hostile = []; beams = []; for (const f of foes) if (!f.dead) { f.dead = true; explode(f); } fx.push({ k: "txt", x: AW / 2, y: FLOOR * 0.4, s: "⚡ blaster up", life: 2, max: 2, big: 1 }); }
  if (p.hp < 5 && Math.random() < (e.k === "boss" ? 1 : 0.07)) gifts.push({ x: e.x, y: e.y, vy: -150, t: 9 });
}

/* ---------- simulation ---------- */
function sim(dt) {
  T += dt;
  if (freeze > 0) { freeze -= dt; return; }
  if (slow > 0) { slow -= dt; dt *= 0.3; }
  if (state === "dying") {
    deadT += dt; p.vy += GRAV * dt; p.y = Math.min(FLOOR, p.y + p.vy * dt); p.x += p.vx * dt * 0.5;
    if (deadT > 1.6) over();
  }
  if (state !== "play" && state !== "dying") return;
  if (state === "play") movePlayer(dt);
  comboT -= dt; if (comboT <= 0) combo = 1;
  banner = Math.max(0, banner - dt);
  // waves
  if (state === "play") {
    if (!queue.length && !foes.length) { rest -= dt; if (rest <= 0) { planWave(); rest = 1.6; spawnT = 0.6; } }
    spawnT -= dt;
    const cap = 3 + Math.floor(wave / 2);
    if (queue.length && spawnT <= 0 && foes.filter((e) => e.k !== "boss").length < cap) { const e = spawn(queue.shift()); if (e.k === "boss") bossRef = e; spawnT = Math.max(0.35, 1.1 - wave * 0.05); }
  }
  for (const e of foes) {
    think(e, dt); e.flash = Math.max(0, e.flash - dt);
    if (state === "play" && e.k !== "laser" && touches(e.x, e.y, e.r * 0.85)) { hurt(); if (e.k === "bug") { e.hp = 0; kill(e); } }
  }
  // player shots
  for (const s of shots) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    if (s.x < -20 || s.x > AW + 20 || s.y < -20 || s.y > FLOOR) s.life = 0;
    for (const e of foes) if (!e.dead && s.life > 0 && Math.hypot(s.x - e.x, s.y - e.y) < e.r + 5) {
      s.life = 0; e.hp--; e.flash = 0.06; e.vx += s.vx * 0.04; e.vy += s.vy * 0.04;
      burst(s.x, s.y, ["#5eead4", "#fff"], 4, 0.6);
      if (e.hp <= 0) kill(e);
    }
  }
  shots = shots.filter((s) => s.life > 0); foes = foes.filter((e) => !e.dead);
  if (bossRef && bossRef.dead) bossRef = null;
  // enemy fire
  for (const h of hostile) {
    if (h.k === "bomb") h.vy += 900 * dt;
    h.x += h.vx * dt; h.y += h.vy * dt;
    let pop = h.y > FLOOR - h.r;
    if (h.k === "bomb") for (const q of plats) if (h.vy > 0 && h.x > q.x && h.x < q.x + q.w && Math.abs(h.y - q.y) < 10) pop = true;
    if (state === "play" && touches(h.x, h.y, h.r)) { hurt(); pop = true; }
    if (pop) {
      h.dead = true;
      if (h.k === "bomb") { fx.push({ k: "ring", x: h.x, y: h.y, r: 75, life: 0.3, max: 0.3 }); burst(h.x, h.y, ["#ffb020", "#ff5a4e", "#fff"], 12); boom(0.2, 0.25); if (state === "play" && touches(h.x, h.y, 62)) hurt(); }
    }
    if (h.x < -40 || h.x > AW + 40 || h.y < -80) h.dead = true;
  }
  hostile = hostile.filter((h) => !h.dead);
  for (const b of beams) {
    b.t += dt;
    if (b.t > b.charge && b.t < b.charge + b.dur) {
      if (!b.fired) { b.fired = true; shake = Math.max(shake, 0.15); tone(140, 60, 0.4, 0.15, "sawtooth"); }
      if (state === "play" && parts().some(([, y, r]) => Math.abs(y - b.y) < r + 12)) hurt();
    }
  }
  beams = beams.filter((b) => b.t < b.charge + b.dur);
  for (const g of gifts) {
    g.vy = Math.min(g.vy + 400 * dt, 90); g.y = Math.min(g.y + g.vy * dt, FLOOR - 18); g.t -= dt;
    if (state === "play" && touches(g.x, g.y, 20)) { g.t = 0; p.hp = Math.min(5, p.hp + 1); tone(600, 1200, 0.2, 0.1, "sine"); burst(g.x, g.y, ["#ff5a4e", "#fff"], 10); }
  }
  gifts = gifts.filter((g) => g.t > 0);
}
function over() {
  state = "over"; const s = Math.round(score), isBest = s > best;
  if (isBest) { best = s; try { localStorage.setItem("carter-jet-best", String(best)); } catch {} }
  $("#big").textContent = s.toLocaleString(); $("#sub").textContent = `wave ${wave} · ${isBest ? "new best" : `best ${best.toLocaleString()}`}`; $("#go").textContent = "↻";
  $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
function drawPack(c, j) {
  const bx = (j.hip.x + j.neck.x) / 2 - 17 * U, by = (j.hip.y + j.neck.y) / 2 - 2, u = U;
  for (const [ox, sh] of [[-7, "#c5ccd8"], [5, "#e3e7ee"]]) {
    c.fillStyle = "#141416"; c.beginPath(); c.roundRect(bx + ox * u - 9.5 * u, by - 24 * u, 19 * u, 46 * u, 9 * u); c.fill();
    c.fillStyle = sh; c.beginPath(); c.roundRect(bx + ox * u - 7.5 * u, by - 22 * u, 15 * u, 42 * u, 7.5 * u); c.fill();
    c.fillStyle = "#ff5a4e"; c.fillRect(bx + ox * u - 7.5 * u, by - 12 * u, 15 * u, 4 * u);
  }
  // fuel window
  const f = p ? p.fuel : 1, low = f < 0.25 && Math.sin(T * 20) > 0;
  c.fillStyle = "#1d1d1f"; c.beginPath(); c.roundRect(bx + 1 * u, by - 4 * u, 8 * u, 22 * u, 3 * u); c.fill();
  c.fillStyle = low ? "#ff5a4e" : "#14b8a6"; const fh = 18 * u * f; c.beginPath(); c.roundRect(bx + 2.5 * u, by + 16 * u - fh, 5 * u, fh, 2 * u); c.fill();
  for (const ox of [-7, 5]) {
    c.fillStyle = "#3a3d45"; c.beginPath(); c.moveTo(bx + ox * u - 6 * u, by + 21 * u); c.lineTo(bx + ox * u + 6 * u, by + 21 * u); c.lineTo(bx + ox * u + 8 * u, by + 29 * u); c.lineTo(bx + ox * u - 8 * u, by + 29 * u); c.fill();
    if (p && p.jet && state === "play") {
      const L = (36 + Math.sin(T * 60 + ox) * 9) * u;
      for (const [col, w, l] of [["#ff5a4e", 8, 1], ["#ffb020", 5.5, 0.75], ["#fff6d6", 3, 0.45]]) { c.fillStyle = col; c.beginPath(); c.moveTo(bx + ox * u - w * u, by + 28 * u); c.quadraticCurveTo(bx + ox * u, by + 28 * u + L * l * 1.3, bx + ox * u, by + 28 * u + L * l); c.quadraticCurveTo(bx + ox * u, by + 28 * u + L * l * 1.3, bx + ox * u + w * u, by + 28 * u); c.fill(); }
    }
  }
}
function drawGun(c, j) {
  const h = j.A0.hand, a = p ? p.aimA : 1.4, u = U;
  c.save(); c.translate(h.x, h.y); c.rotate(Math.atan2(Math.cos(a), Math.sin(a)));
  c.fillStyle = "#141416"; c.beginPath(); c.roundRect(-8 * u, -7 * u, 36 * u, 13 * u, 4 * u); c.fill(); c.fillRect(-2 * u, 0, 8 * u, 13 * u);
  c.fillStyle = "#e3e7ee"; c.beginPath(); c.roundRect(-6 * u, -5 * u, 32 * u, 9 * u, 3 * u); c.fill();
  c.fillStyle = "#14b8a6"; c.fillRect(4 * u, -3 * u, 14 * u, 3 * u);
  if (p && p.flash > 0) { c.fillStyle = "#fff6d6"; c.beginPath(); c.arc(32 * u, -0.5 * u, 11 * u, 0, 7); c.fill(); c.fillStyle = "#5eead4"; c.beginPath(); c.arc(32 * u, -0.5 * u, 6 * u, 0, 7); c.fill(); }
  c.restore();
}
const OUT = "#141416";
function disc(x, y, r, col) { ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(x, y, r + 2.5, 0, 7); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
function eye(x, y, r, look, col = "#fff") { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(x + look.x * r * 0.35, y + look.y * r * 0.35, r * 0.55, 0, 7); ctx.fill(); }
function rotor(x, y, w, t) { const s = Math.abs(Math.sin(t * 30)); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x, y); ctx.stroke(); ctx.fillStyle = "rgba(20,20,22,.55)"; ctx.beginPath(); ctx.ellipse(x, y, w * (0.25 + 0.75 * s), 3.5, 0, 0, 7); ctx.fill(); }
function drawFoe(e) {
  const look = { x: clamp((p.x - e.x) / 300, -1, 1), y: clamp((p.y - 80 - e.y) / 300, -1, 1) }, r = e.r;
  ctx.save(); ctx.translate(e.x, e.y + Math.sin(T * 4 + e.phase) * 3);
  if (e.k === "bug" || e.k === "brute") {
    const flap = Math.sin(T * 40 + e.phase) * 0.5;
    ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
    for (const s of [-1, 1]) { ctx.save(); ctx.rotate(s * (0.5 + flap)); ctx.beginPath(); ctx.ellipse(s * r * 0.9, -r * 0.6, r * 0.75, r * 0.38, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); }
    disc(0, 0, r, e.k === "bug" ? "#7bd389" : "#3f8f5a");
    if (e.k === "brute") { ctx.fillStyle = OUT; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.4, -r * 0.8); ctx.lineTo(s * r * 0.75, -r * 1.35); ctx.lineTo(s * r * 0.75, -r * 0.6); ctx.fill(); } }
    eye(-r * 0.32, -r * 0.1, r * 0.3, look); eye(r * 0.32, -r * 0.1, r * 0.3, look);
    ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.lineCap = "round"; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.6, -r * 0.5); ctx.lineTo(s * r * 0.1, -r * 0.32); ctx.stroke(); }
  } else if (e.k === "drone") {
    rotor(-r * 0.6, -r - 6, r * 0.8, T + e.phase); rotor(r * 0.6, -r - 6, r * 0.8, T + e.phase + 1);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-r - 2.5, -r * 0.75 - 2.5, r * 2 + 5, r * 1.5 + 5, r * 0.6); ctx.fill();
    ctx.fillStyle = "#c5ccd8"; ctx.beginPath(); ctx.roundRect(-r, -r * 0.75, r * 2, r * 1.5, r * 0.55); ctx.fill();
    const glow = e.charge ? 1 - e.charge / 0.65 : 0;
    disc(look.x * 4, look.y * 3, r * 0.48, "#1d1d1f"); ctx.fillStyle = `rgb(255,${90 - glow * 60},${78 - glow * 60})`; ctx.beginPath(); ctx.arc(look.x * 6, look.y * 5, r * (0.22 + glow * 0.18), 0, 7); ctx.fill();
    if (glow) { ctx.globalAlpha = glow * 0.5; ctx.fillStyle = "#ff5a4e"; ctx.beginPath(); ctx.arc(look.x * 6, look.y * 5, r * (0.5 + glow * 0.6), 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  } else if (e.k === "bomber") {
    rotor(0, -r - 8, r * 1.1, T + e.phase);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-r * 1.2 - 2.5, -r * 0.8 - 2.5, r * 2.4 + 5, r * 1.5 + 5, 8); ctx.fill();
    ctx.fillStyle = "#ffb020"; ctx.beginPath(); ctx.roundRect(-r * 1.2, -r * 0.8, r * 2.4, r * 1.5, 7); ctx.fill();
    ctx.fillStyle = "#1d1d1f"; ctx.fillRect(-r * 0.5, r * 0.5, r, r * 0.25); eye(-r * 0.45, -r * 0.2, r * 0.26, look); eye(r * 0.45, -r * 0.2, r * 0.26, look);
  } else if (e.k === "laser") {
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-r * 0.8 - 2.5, -r - 2.5, r * 1.6 + 5, r * 2 + 5, r * 0.7); ctx.fill();
    ctx.fillStyle = "#8b5cf6"; ctx.beginPath(); ctx.roundRect(-r * 0.8, -r, r * 1.6, r * 2, r * 0.65); ctx.fill();
    disc(e.side * -r * 0.75, 0, r * 0.38, "#1d1d1f"); ctx.fillStyle = e.charge ? "#ff5a4e" : "#c4b5fd"; ctx.beginPath(); ctx.arc(e.side * -r * 0.75, 0, r * 0.2 * (1 + (e.charge ? Math.sin(T * 40) * 0.4 : 0)), 0, 7); ctx.fill();
    eye(0, -r * 0.45, r * 0.24, look);
  } else if (e.k === "boss") {
    for (const s of [-1, 1]) rotor(s * r * 0.8, -r * 0.9, r * 0.7, T + s);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-r * 1.3 - 3, -r * 0.8 - 3, r * 2.6 + 6, r * 1.6 + 6, 12); ctx.fill();
    const mad = e.hp < e.max / 2; ctx.fillStyle = e.charge ? "#d6384a" : mad ? "#5b2bd6" : "#1857d6"; ctx.beginPath(); ctx.roundRect(-r * 1.2, -r * 0.7, r * 2.4, r * 1.4, 8); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = `800 ${r * 0.95}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(mad ? ">:(" : ":(", 0, -r * 0.05); ctx.textBaseline = "alphabetic";
  }
  if (e.flash > 0) { ctx.globalAlpha = 0.7; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, r + 3, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  ctx.restore();
}
function heart(x, y, s, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y + s * 0.35); ctx.bezierCurveTo(x - s * 1.1, y - s * 0.45, x - s * 0.45, y - s * 1.05, x, y - s * 0.45); ctx.bezierCurveTo(x + s * 0.45, y - s * 1.05, x + s * 1.1, y - s * 0.45, x, y + s * 0.35); ctx.fill(); }
function poseOf() {
  if (state === "dying" || state === "over") return [POSE.dead, 10];
  if (p.hurtT > 0) return [POSE.hurt, 25];
  if (!p.ground) return [p.jet ? POSE.thrust : POSE.fall, 12];
  const w = walkPose(p.walk, 1), g = POSE.guard, o = {}; for (const k of KEYS) o[k] = lerp(g[k], w[k], p.moving); return [o, 20];
}
function animate(dt) {
  if (p && freeze <= 0) {
    const [q, sp] = poseOf(), k = 1 - Math.exp(-dt * sp);
    for (const n of KEYS) p.rig[n] = lerp(p.rig[n], q[n], k);
    if (state === "play") { p.rig.a0 = p.aimA; p.rig.e0 = 0.08; p.rig.a1 = p.aimA - 0.12; p.rig.e1 = 0.35; }
    p.moving = lerp(p.moving, p.ground ? clamp(Math.abs(p.vx) / 220, 0, 1) : 0, 1 - Math.exp(-dt * 14)); p.walk += p.vx * p.face * dt * 0.045;
  }
  for (const f of fx) { f.life -= dt; if (f.vx !== undefined) { f.x += f.vx * dt; f.y += f.vy * dt; if (f.k === "bit") f.vy += 700 * dt; else f.vy *= Math.exp(-dt * 2); } }
  fx = fx.filter((f) => f.life > 0); shake = Math.max(0, shake - dt);
  if (hiss) hiss.gain.value = lerp(hiss.gain.value, p && p.jet && state === "play" ? 0.05 : 0, 0.2);
}
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#f6f8fb"); g.addColorStop(1, "#dfe5ee"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const s = shake * 22; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, rand(-s, s) * DPR, rand(-s, s) * DPR);
  // backdrop: soft sun, server towers, faint grid
  ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.beginPath(); ctx.arc(AW / 2, FLOOR * 0.55, Math.min(AW, FLOOR) * 0.33, 0, 7); ctx.fill();
  for (let i = 0; i < 9; i++) { const x = (i / 8) * AW, h = FLOOR * (0.25 + ((i * 37) % 7) / 18), w = 60; ctx.fillStyle = "rgba(29,29,31,.05)"; ctx.beginPath(); ctx.roundRect(x - w / 2, FLOOR - h, w, h, 8); ctx.fill(); for (let n = 0; n < 6; n++) { ctx.fillStyle = Math.sin(T * 2 + i * 3 + n) > 0.3 ? "rgba(20,184,166,.35)" : "rgba(29,29,31,.07)"; ctx.fillRect(x - w / 2 + 10, FLOOR - h + 16 + n * 22, 10, 4); } }
  ctx.fillStyle = "#2b2d33"; ctx.fillRect(-50, FLOOR, AW + 100, AH - FLOOR + 50); ctx.fillStyle = "#5b606c"; ctx.fillRect(-50, FLOOR, AW + 100, 5);
  for (const q of plats) { ctx.fillStyle = "#2b2d33"; ctx.beginPath(); ctx.roundRect(q.x, q.y, q.w, 16, 8); ctx.fill(); ctx.fillStyle = "#14b8a6"; ctx.beginPath(); ctx.roundRect(q.x + 6, q.y + 1, q.w - 12, 3, 2); ctx.fill(); }
  // laser warnings and beams
  for (const b of beams) {
    const on = b.t > b.charge, x0 = b.from === "right" ? 0 : b.from === "left" ? b.x0 : 0, x1 = b.from === "right" ? b.x0 : AW;
    if (!on) { const k = b.t / b.charge; ctx.strokeStyle = `rgba(255,59,48,${0.25 + 0.5 * k})`; ctx.lineWidth = 2 + (Math.sin(T * 40) > 0 ? 1 : 0); ctx.setLineDash([12, 10]); ctx.beginPath(); ctx.moveTo(x0, b.y); ctx.lineTo(x1, b.y); ctx.stroke(); ctx.setLineDash([]); }
    else { const k = 1 - (b.t - b.charge) / b.dur; ctx.fillStyle = `rgba(255,59,48,${0.5 * k + 0.2})`; ctx.fillRect(x0, b.y - 16, x1 - x0, 32); ctx.fillStyle = "#fff"; ctx.fillRect(x0, b.y - 6 * k - 2, x1 - x0, 12 * k + 4); }
  }
  for (const g2 of gifts) { const bob = Math.sin(T * 5) * 3; disc(g2.x, g2.y + bob, 18, "#fff"); heart(g2.x, g2.y + bob + 2, 12, "#ff5a4e"); }
  for (const e of foes) drawFoe(e);
  if (p) {
    if (p.inv <= 0 || Math.sin(T * 50) > 0 || state !== "play") {
      const k = clamp(1 - (FLOOR - p.y) / 500, 0.2, 1); ctx.fillStyle = `rgba(0,0,0,${0.25 * k})`; ctx.beginPath(); ctx.ellipse(p.x, FLOOR + 3, 40 * k, 6 * k, 0, 0, 7); ctx.fill();
      drawFighter(ctx, p, T);
    }
  }
  for (const s2 of shots) { ctx.strokeStyle = "rgba(94,234,212,.5)"; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(s2.x, s2.y); ctx.lineTo(s2.x - s2.vx * 0.025, s2.y - s2.vy * 0.025); ctx.stroke(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.stroke(); }
  for (const h of hostile) {
    if (h.k === "orb") { ctx.fillStyle = "rgba(255,59,48,.3)"; ctx.beginPath(); ctx.arc(h.x, h.y, h.r * 1.9, 0, 7); ctx.fill(); disc(h.x, h.y, h.r, "#ff5a4e"); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(h.x, h.y, h.r * 0.45, 0, 7); ctx.fill(); }
    else { disc(h.x, h.y, h.r, "#1d1d1f"); ctx.fillStyle = Math.sin(T * 25) > 0 ? "#ff5a4e" : "#ffb020"; ctx.beginPath(); ctx.arc(h.x, h.y - h.r - 3, 4, 0, 7); ctx.fill(); }
  }
  for (const f of fx) {
    const a = clamp(f.life / f.max, 0, 1); ctx.globalAlpha = a;
    if (f.k === "bit") { ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); }
    else if (f.k === "smoke") { ctx.fillStyle = "#9aa0aa"; ctx.globalAlpha = a * 0.45; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1.8 - a), 0, 7); ctx.fill(); }
    else if (f.k === "ring") { ctx.strokeStyle = "#ffb020"; ctx.lineWidth = 8 * a; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 - a * a * 0.75), 0, 7); ctx.stroke(); }
    else { ctx.fillStyle = "#1d1d1f"; ctx.textAlign = "center"; ctx.font = `800 ${f.big ? 34 : 20}px system-ui`; ctx.fillText(f.s, f.x, f.y - (1 - a) * 30); }
  }
  ctx.globalAlpha = 1;
  // HUD (screen space)
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== "menu" && p) {
    for (let i = 0; i < 5; i++) heart(66 + i * 26, 30, 11, i < p.hp ? "#ff5a4e" : "rgba(29,29,31,.15)");
    ctx.textAlign = "right"; ctx.fillStyle = "#1d1d1f"; ctx.font = "800 24px system-ui"; ctx.fillText(Math.round(score).toLocaleString(), W - 16, 36);
    if (combo > 1) { ctx.font = "800 14px system-ui"; ctx.fillStyle = "#ff5a4e"; ctx.fillText(`×${combo}`, W - 16, 56); }
    ctx.textAlign = "center"; ctx.fillStyle = "rgba(29,29,31,.5)"; ctx.font = "800 13px system-ui"; ctx.fillText(`WAVE ${wave}`, W / 2, 30);
    if (banner > 0 && wave) { ctx.globalAlpha = Math.min(1, banner * 2); ctx.fillStyle = "#1d1d1f"; ctx.font = `800 ${Math.min(90, W * 0.2)}px system-ui`; ctx.fillText(wave % 5 === 0 ? "BOSS" : wave, W / 2, H * 0.3); ctx.globalAlpha = 1; }
    if (bossRef) { const w = Math.min(320, W - 140); ctx.fillStyle = "rgba(29,29,31,.15)"; ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 42, w, 8, 4); ctx.fill(); ctx.fillStyle = "#1857d6"; ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 42, (w * bossRef.hp) / bossRef.max, 8, 4); ctx.fill(); }
    if (stick.id !== null) { ctx.strokeStyle = "rgba(29,29,31,.25)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(stick.ox, stick.oy, 55, 0, 7); ctx.stroke(); const dx = clamp(stick.x - stick.ox, -55, 55), dy = clamp(stick.y - stick.oy, -55, 55); ctx.fillStyle = "rgba(29,29,31,.3)"; ctx.beginPath(); ctx.arc(stick.ox + dx, stick.oy + dy, 24, 0, 7); ctx.fill(); }
    else if (TOUCH && state === "play" && wave <= 1) { ctx.fillStyle = "rgba(29,29,31,.12)"; ctx.beginPath(); ctx.arc(W * 0.22, H - 80, 55, 0, 7); ctx.fill(); }
  }
}

let last = performance.now(), acc = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; acc += dt;
  while (acc >= STEP) { sim(STEP); acc -= STEP; }
  animate(dt); draw(); requestAnimationFrame(frame);
}
resize(); p = newPlayer();
requestAnimationFrame(frame);
