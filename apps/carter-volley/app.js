// Carter Volley — one-on-one beach volleyball. Up to three touches a side: bump the ball up,
// jump and spike it. The higher you meet the ball, the harder it goes down.
import { POSE, KEYS, walkPose, drawFighter } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
let W = 0, H = 0, DPR = 1;
function resize() {
  const r = canvas.getBoundingClientRect();
  DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
}
new ResizeObserver(resize).observe(canvas);

/* ---------- court (x = 0 at the net, y = 0 on the sand, up is negative) ---------- */
const HALF = 350, NET = 215, R = 27, BG = 820, PG = 1800, JUMP = 830, RUN = 400, STEP = 1 / 240, HIGH = 325;
// err = how far off they read the ball, react = seconds before they move, atk = how often they spike
const ROBOTS = [
  { kind: "fan", size: 0.95, speed: 240, err: 122, react: 0.45, atk: 0.2, block: 0, dive: 0 },
  { kind: "cam", size: 0.9, speed: 290, err: 108, react: 0.34, atk: 0.55, block: 0.15, dive: 0.3 },
  { kind: "gpu", size: 1.15, speed: 340, err: 72, react: 0.26, atk: 0.8, block: 0.55, dive: 0.2 },
  { kind: "bsod", size: 1.05, speed: 375, err: 67, react: 0.2, atk: 0.92, block: 0.6, dive: 0.7 },
];
const TO = 5;

let state = "menu", mode = 1, level = 0, T = 0, pause = 0, freeze = 0, shake = 0, server = -1, rally = 0;
let a, b, ball, fx = [], trail = [], score = [0, 0], pop = [0, 0];
try { level = clamp(+localStorage.getItem("carter-volley-level") || 0, 0, ROBOTS.length - 1); } catch {}

const player = (kind, side, size = 1) => ({ kind, side, size, x: side * 200, y: 0, vx: 0, vy: 0, face: -side, st: "idle", t: 0, swung: false, walk: 0, moving: 0, sad: false, inp: { dir: 0, jump: 0, hit: 0 }, ai: null, mind: { off: 0, wait: 0, spike: false, block: false, dive: false, seen: -1, goal: side * 200 }, rig: { ...POSE.guard } });
function setUp() {
  a = player("carter", -1);
  const d = ROBOTS[level];
  b = mode === 2 ? player("cam", 1) : player(d.kind, 1, d.size);
  b.ai = mode === 2 ? null : d;
  score = [0, 0]; server = -1; newBall();
}
function newBall() {
  ball = { x: server * 190, y: -470, vx: 0, vy: 0, rot: 0, spin: 0, live: false, fire: 0, touches: 0, side: server, last: null, lock: 0, id: (ball ? ball.id : 0) + 1 };
  pause = 0.8; rally = 0; trail = [];
}

/* ---------- sound ---------- */
let ac, noise;
function audio() {
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    ac.resume();
  } catch {}
}
function sound(freq, vol, len = 0.14, hiss = 0) {
  if (!ac || ac.state !== "running") return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.4, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
  if (hiss) { const n = ac.createBufferSource(), ng = ac.createGain(); n.buffer = noise; ng.gain.setValueAtTime(hiss, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.1); n.connect(ng).connect(ac.destination); n.start(t); n.stop(t + 0.12); }
}

/* ---------- hitting ---------- */
const grounded = (p) => p.y >= 0;
// where the hands meet the ball
const hand = (p) => p.st === "dive" ? { x: p.x + p.face * 70, y: -35, r: 82 } : grounded(p) ? { x: p.x - p.side * 34, y: -115, r: 88 } : { x: p.x - p.side * 42, y: p.y - 205 * p.size, r: 88 };
// standing players can also take a ball that is dropping right onto their head
const inReach = (p, m = 0) => { const h = hand(p), dx = Math.abs(ball.x - h.x), dy = ball.y - h.y; return p.st !== "dive" && grounded(p) ? dx < 84 - m && ball.y > -272 + m : Math.hypot(dx, dy) < h.r - m; };
function touch(p) {
  ball.touches = ball.last === p ? ball.touches + 1 : 1;
  ball.last = p; ball.side = p.side; ball.lock = 0.22; ball.id++; rally++;
  if (ball.touches > 3) { point(-p.side); return false; }
  return true;
}
const overNet = (vx, vy) => { const t = -ball.x / vx; return t < 0 || ball.y + vy * t + 0.5 * BG * t * t < -(NET + R + 6); };
function loft(tx, apex) {
  // smallest arc to tx that clears the net when it has to
  for (let h = Math.max(apex, -ball.y + 40); ; h += 25) {
    const vy = -Math.sqrt(2 * BG * (h + ball.y)), t = (-vy + Math.sqrt(2 * BG * (h - R))) / BG, vx = (tx - ball.x) / t;
    if (tx * ball.x > 0 || overNet(vx, vy) || h > 900) { ball.vx = vx; ball.vy = vy; return; }
  }
}
function connect(p) {
  const fwd = -p.side, aim = p.inp.dir * fwd, air = !grounded(p), high = -ball.y >= HIGH;
  p.swung = true; p.st = air ? "spike" : p.st === "dive" ? "dive" : "bump"; if (p.st !== "dive") p.t = 0.22;
  if (!touch(p)) return;
  if (air) {
    // forward = deep, neutral = middle, back = short drop just behind the net
    const tx = fwd * (aim > 0 ? 305 : aim < 0 ? 85 : 200);
    for (let t = aim < 0 ? 0.75 : high ? 0.31 - Math.min(0.07, rally * 0.003) : 0.46; ; t += 0.03) { // long rallies heat up
      const vx = (tx - ball.x) / t, vy = (-R - ball.y - 0.5 * BG * t * t) / t;
      if (overNet(vx, vy) || t > 1.6) { ball.vx = vx; ball.vy = vy; ball.fire = high && aim >= 0 && t < 0.5 ? 1 : 0; break; }
    }
    freeze = ball.fire ? 0.07 : 0.03; shake = ball.fire ? 0.28 : 0.1; sound(ball.fire ? 260 : 330, 0.4, 0.18, ball.fire ? 0.35 : 0.12);
    spark(ball.x, ball.y, ball.fire ? 18 : 8, ball.fire);
  } else {
    // a burning spike is hard to control: the pass flies off somewhere
    if (ball.fire) loft(p.side * rand(-60, 320), rand(260, 430));
    else if (aim > 0 && p.st !== "dive" || ball.touches === 3) loft(fwd * rand(170, 270), 350); // send it over
    else loft(p.side * (aim < 0 ? 200 : 105), p.st === "dive" ? 470 : 450);              // set it up for a spike
    ball.fire = 0; sound(420, 0.22, 0.12, 0.05); spark(ball.x, ball.y, 5, 0);
  }
  ball.spin = ball.vx * 0.012;
}
function spark(x, y, n, hot) {
  for (let i = 0; i < n; i++) { const q = rand(0, 6.28), v = rand(80, hot ? 480 : 230); fx.push({ k: "bit", x, y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, r: rand(2, 6), c: hot ? ["#ff5a4e", "#ffb020", "#fff"][i % 3] : "#fff", life: 0.4, max: 0.4 }); }
  fx.push({ k: "ring", x, y, r: hot ? 110 : 60, life: 0.25, max: 0.25 });
}
function sand(x, n, pow = 1) { for (let i = 0; i < n; i++) fx.push({ k: "bit", x: x + rand(-16, 16), y: -3, vx: rand(-170, 170) * pow, vy: -rand(40, 260) * pow, r: rand(2, 6), c: i % 2 ? "#e2c48d" : "#f7e3b5", life: 0.6, max: 0.6 }); }

function point(side) {
  if (!ball.live) return;
  ball.live = false; const i = side < 0 ? 0 : 1; score[i]++; pop[i] = 1; server = side; pause = 1.5;
  const win = side < 0 ? a : b, lose = side < 0 ? b : a;
  win.cheer = true; lose.sad = true; sound(side < 0 || mode === 2 ? 880 : 300, 0.16, 0.35);
}
function nextRally() {
  a.cheer = b.cheer = a.sad = b.sad = false;
  if (Math.max(...score) < TO) { newBall(); return; }
  const won = score[0] > score[1];
  if (mode === 2) { state = "over"; card(won ? "P1" : "P2", `${score[0]} : ${score[1]}`); (won ? a : b).cheer = true; return; }
  if (!won) { state = "over"; b.cheer = a.sad = true; card(`${score[0]} : ${score[1]}`, ""); return; }
  if (level + 1 < ROBOTS.length) { level++; save(); const x = a.x; setUp(); a.x = x; b.y = -650; return; }
  level = 0; save(); state = "won"; a.cheer = true; card("🏆", "");
}
const save = () => { try { localStorage.setItem("carter-volley-level", String(level)); } catch {} };
function card(big, sub) { $("#big").textContent = big; $("#sub").textContent = sub; $("#go").textContent = "↻"; $("#ui").classList.remove("hide"); }
function go(m) {
  if (state === "play") return;
  audio(); mode = m; setUp(); state = "play"; $("#ui").classList.add("hide");
}

/* ---------- players ---------- */
function movePlayer(p, dt) {
  const i = p.inp, sp = (p.ai ? p.ai.speed : RUN); i.jump -= dt; i.hit -= dt; p.t -= dt;
  if (p.st !== "idle" && p.t <= 0) { if (p.st === "dive") { p.st = "up"; p.t = 0.28; } else p.st = "idle"; }
  const free = p.st !== "dive" && p.st !== "up";
  if (free) p.vx = lerp(p.vx, i.dir * sp, 1 - Math.exp(-dt * (grounded(p) ? 16 : 5))); else p.vx *= Math.exp(-dt * (p.st === "dive" ? 2.2 : 14));
  if (i.jump > 0 && grounded(p) && free) { i.jump = 0; p.vy = -JUMP; p.y = -0.1; p.st = "idle"; sand(p.x, 6); }
  if (i.hit > 0 && free && p.st === "idle" && ball.live) {
    i.hit = 0; p.swung = false;
    const far = (ball.x - p.x) * i.dir > 105 && ball.x * p.side > -20 && -ball.y < 330 && ball.vy > 0;
    if (grounded(p) && i.dir && far) { p.st = "dive"; p.t = 0.42; p.face = i.dir; p.vx = i.dir * 720; sand(p.x, 8); }
    else { p.st = "swing"; p.t = 0.2; }
  }
  if (p.y < 0 || p.vy < 0) { p.vy += PG * dt; p.y += p.vy * dt; if (p.y >= 0) { p.y = 0; p.vy = 0; sand(p.x, 7); if (p.st !== "dive") p.st = "idle"; } }
  const lo = p.side < 0 ? -HALF + 30 : 42, hi = p.side < 0 ? -42 : HALF - 30; p.x = clamp(p.x + p.vx * dt, lo, hi);
  if (free) p.face = grounded(p) && p.vx * p.side > 130 ? p.side : -p.side;
  p.moving = lerp(p.moving, grounded(p) && free ? clamp(Math.abs(p.vx) / 200, 0, 1) : 0, 1 - Math.exp(-dt * 16));
  p.walk += Math.abs(p.vx) * dt * 0.034;
  // contact
  if (!ball.live || ball.x * p.side < -24) return;
  if ((p.st === "swing" || p.st === "dive") && !p.swung) {
    if (inReach(p)) { connect(p); return; }
  }
  if (ball.lock > 0 && ball.last === p) return;
  // the ball also bounces off heads and raised blocking hands
  const spots = p.st === "dive" ? [] : [[p.x, p.y - 180 * p.size, 42 * p.size, 0]];
  if (!grounded(p) && p.st === "idle" && ball.vx * p.side > 250) spots.push([p.x - p.side * 22, p.y - 232 * p.size, 36, 1]);
  for (const [sx, sy, sr, blocking] of spots) {
    const dx = ball.x - sx, dy = ball.y - sy, d = Math.hypot(dx, dy) || 1; if (d > sr + R) continue;
    if (ball.vx * dx + ball.vy * dy > 0) continue;
    if (!touch(p)) return;
    if (blocking) { ball.vx = -p.side * Math.max(260, Math.abs(ball.vx) * 0.55); ball.vy = Math.min(ball.vy, -60); ball.touches = 0; shake = 0.2; spark(ball.x, ball.y, 12, 1); sound(200, 0.35, 0.15, 0.25); }
    else { ball.vx = (dx / d) * 170 - p.side * 50; ball.vy = -560; sound(380, 0.2); spark(ball.x, ball.y, 4, 0); }
    ball.fire = 0; return;
  }
}
// when and where the ball comes down through a given height
function fall(h) {
  const c = ball.y + h, q = ball.vy * ball.vy - 2 * BG * c; if (q < 0) return null;
  const t = (-ball.vy + Math.sqrt(q)) / BG; if (t < 0) return null;
  let x = ball.x + ball.vx * t; const w = HALF - R; if (x > w) x = w - (x - w) * 0.7; if (x < -w) x = -w + (-w - x) * 0.7;
  return { t, x };
}
function think(p, d, dt) {
  const m = p.mind, i = p.inp, o = p === a ? b : a, s = p.side; i.dir = 0;
  if (!ball.live) return;
  if (m.seen !== ball.id) { m.seen = ball.id; m.wait = ball.last === p ? 0.05 : d.react; m.off = rand(-d.err, d.err) * (ball.last === p ? 0.4 : ball.fire ? 2 : 1); m.spike = Math.random() < d.atk; m.block = Math.random() < d.block; m.dive = Math.random() < d.dive; m.aim = [1, 1, 0, 0, -1][Math.floor(Math.random() * 5)]; }
  m.wait -= dt;
  const land = fall(115), mine = land ? land.x * s > 0 : ball.x * s > 0, touched = ball.last === p ? ball.touches : 0;
  let aim = null;
  if (m.wait <= 0) {
    m.goal = s * 205;
    if (mine) {
      const up = fall(HIGH + 15), ready = inReach(p, 10);
      if (touched > 0 && m.spike && (up || !grounded(p)) && Math.abs(land ? land.x : ball.x) < 240) {
        if (up) { m.goal = up.x + s * 42 + m.off * 0.6; if (grounded(p) && up.t < 0.36 && Math.abs(p.x - m.goal) < 45) i.jump = 0.05; }
        else m.goal = p.x;
        if (!grounded(p) && ready && p.st === "idle") { i.hit = 0.02; aim = -s * m.aim; }
      } else if (land) {
        m.goal = land.x + s * 34 + m.off;
        if (ready && ball.vy > 0 && p.st === "idle") { i.hit = 0.02; aim = touched ? -s : 0; }
        else if (m.dive && grounded(p) && land.t < 0.3 && Math.abs(land.x - p.x) > 125) { i.hit = 0.02; aim = Math.sign(land.x - p.x); }
      }
    } else if (m.block && Math.abs(ball.x) < 190 && ball.last === o && o.y < -40) { m.goal = s * 50; if (Math.abs(p.x - m.goal) < 60) i.jump = 0.05; }
    else if (m.block && ball.last === o && ball.touches >= 1 && Math.abs(land ? land.x : 999) < 170) m.goal = s * 70;
  }
  i.dir = aim !== null ? aim : Math.abs(m.goal - p.x) < 10 ? 0 : clamp((m.goal - p.x) / 40, -1, 1);
}

function sim(dt) {
  T += dt; if (freeze > 0) { freeze -= dt; return; }
  if (state !== "play") return;
  if (pause > 0) { pause -= dt; if (pause <= 0) { if (a.cheer || b.cheer) { nextRally(); if (state !== "play") return; } else { ball.live = true; ball.id++; sound(1200, 0.08, 0.12); } } }
  if (b.ai) think(b, b.ai, dt); if (a.ai) think(a, a.ai, dt);
  movePlayer(a, dt); movePlayer(b, dt);
  const served = ball.live || a.cheer || b.cheer; if (!served) { ball.y = -470 + Math.sin(T * 4) * 6; return; }
  ball.lock -= dt; ball.vy += BG * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.rot += ball.spin * dt;
  if (Math.abs(ball.x) > HALF - R) { const s = Math.sign(ball.x); ball.x = s * (HALF - R); if (ball.vx * s > 0) { ball.vx *= -0.7; sound(300, 0.08); } }
  // net: a post with a rounded top
  const top = -NET;
  if (ball.y > top) { if (Math.abs(ball.x) < R + 5) { const s = ball.x === 0 ? -Math.sign(ball.vx) || 1 : Math.sign(ball.x); ball.x = s * (R + 5); if (ball.vx * s < 0) { ball.vx *= -0.35; sound(180, 0.12); } } }
  else { const dx = ball.x || 0.5, dy = ball.y - top, d = Math.hypot(dx, dy), m = R + 5; if (d < m) { const nx = dx / d, ny = dy / d, v = ball.vx * nx + ball.vy * ny; ball.x = nx * m; ball.y = top + ny * m; if (v < 0) { ball.vx -= 1.6 * v * nx; ball.vy -= 1.6 * v * ny; ball.vx += Math.sign(nx) * 25; sound(220, 0.15); } } }
  if (ball.live && ball.x * ball.side < -R) { ball.side = -ball.side; ball.touches = 0; ball.last = ball.last && ball.last.side === ball.side ? null : ball.last; }
  if (ball.y > -R) {
    ball.y = -R;
    if (ball.live) { sand(ball.x, ball.fire ? 30 : 14, ball.fire ? 1.6 : 1); if (ball.fire) shake = 0.35; sound(110, 0.35, 0.2, 0.2); point(ball.x < 0 ? 1 : -1); }
    ball.fire = 0; ball.vy *= -0.4; ball.vx *= 0.7; ball.spin *= 0.6;
  }
}

/* ---------- animation ---------- */
function poseOf(p) {
  if (p.cheer && grounded(p)) return [POSE.win, 12];
  if (p.sad && grounded(p) && p.st !== "dive") return [POSE.sad, 8];
  if (p.st === "dive") return [POSE.dive, 20];
  if (!grounded(p)) return p.st === "spike" || (p.st === "swing" && p.t < 0.1) ? [POSE.spike, 45] : [ball.x * p.side > 0 || p.st === "swing" ? POSE.cock : POSE.reach, 16];
  if (p.st === "bump" || p.st === "swing") return [POSE.bump, 32];
  const w = walkPose(p.walk, 1), g = POSE.guard, o = {}, s = Math.sin(T * 5 + p.side);
  for (const k of KEYS) o[k] = lerp(g[k], w[k], p.moving);
  o.k0 -= 0.06 * s; o.k1 -= 0.06 * s; o.l0 += 0.03 * s; o.l1 += 0.03 * s;
  return [o, 22];
}
function animate(dt) {
  if (freeze <= 0) for (const p of [a, b]) { const [q, sp] = poseOf(p), k = 1 - Math.exp(-dt * sp); for (const n of KEYS) p.rig[n] = lerp(p.rig[n], q[n], k); }
  for (const p of [a, b]) p.hop = p.cheer && grounded(p) ? Math.abs(Math.sin(T * 9)) * 34 : 0;
  if (ball.live) trail.push({ x: ball.x, y: ball.y, f: ball.fire }); if (trail.length > 14 || (!ball.live && trail.length)) trail.shift();
  for (const p of fx) { p.life -= dt; if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; if (p.y > 0) { p.y = 0; p.vx *= 0.8; } } }
  fx = fx.filter((p) => p.life > 0); shake = Math.max(0, shake - dt); pop = pop.map((v) => Math.max(0, v - dt * 2));
}

/* ---------- drawing ---------- */
function drawBall() {
  ctx.save(); ctx.translate(ball.x, ball.y); ctx.rotate(ball.rot);
  ctx.fillStyle = "#141416"; ctx.beginPath(); ctx.arc(0, 0, R + 2.5, 0, 7); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill(); ctx.save(); ctx.clip();
  for (let i = 0; i < 3; i++) { ctx.rotate((Math.PI * 2) / 3); ctx.fillStyle = ["#ffb020", "#4c6ef5", "#ff5a4e"][i]; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(R * 0.7, -R * 0.2, R * 1.1, -R); ctx.lineTo(R * 1.3, R * 0.1); ctx.quadraticCurveTo(R * 0.7, R * 0.25, 0, 0); ctx.fill(); ctx.strokeStyle = "rgba(20,20,22,.5)"; ctx.lineWidth = 1.5; ctx.stroke(); }
  ctx.restore(); ctx.restore();
}
function draw() {
  const phone = W < 600, z = Math.min(W / (HALF * 2 + 24), (H * 0.8) / 560), floor = H * (phone ? 0.66 : 0.84), s = shake * 24;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, floor); g.addColorStop(0, "#bfe6f2"); g.addColorStop(1, "#fdf3dd"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const sea = floor - 85 * z;
  ctx.fillStyle = "#ffd98a"; ctx.beginPath(); ctx.arc(W * 0.76, sea - 10 * z, 95 * z, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#62c3cf"; ctx.fillRect(0, sea, W, floor - sea);
  ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3 * z;
  for (let r = 0; r < 3; r++) { ctx.beginPath(); for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, sea + (16 + r * 22) * z + Math.sin(x * 0.03 / z + T * (1 + r * 0.4) + r * 2) * 3 * z); ctx.stroke(); }
  // palms frame the court
  for (const side of [-1, 1]) {
    const px = W / 2 + side * Math.min(W / 2 - 6, (HALF + 70) * z), h = 330 * z, tx = px - side * 34 * z, sway = Math.sin(T * 1.2 + side) * 0.05;
    ctx.strokeStyle = "#b98a5a"; ctx.lineWidth = 15 * z; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(px, floor); ctx.quadraticCurveTo(px + side * 14 * z, floor - h * 0.5, tx, floor - h); ctx.stroke();
    ctx.fillStyle = "#3fa776"; for (let i = 0; i < 7; i++) { ctx.save(); ctx.translate(tx, floor - h); ctx.rotate(-Math.PI + (i * Math.PI) / 6 + sway); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(50 * z, -26 * z, 98 * z, 12 * z); ctx.quadraticCurveTo(48 * z, 2 * z, 0, 0); ctx.fill(); ctx.restore(); }
  }
  ctx.fillStyle = "#f3dba6"; ctx.fillRect(0, floor - 4 * z, W, H); ctx.fillStyle = "#e6c88d"; for (let i = 0; i < 46; i++) { const x = ((i * 197) % 1000) / 1000 * W, y = floor + 22 * z + ((i * 89) % 100) / 100 * (H - floor); ctx.beginPath(); ctx.ellipse(x, y, 10 * z, 2.5 * z, 0, 0, 7); ctx.fill(); }
  // score, big and quiet, behind the action
  if (state !== "menu") {
    ctx.textAlign = "center"; const y = phone ? 120 : Math.max(84, floor - 470 * z);
    for (const i of [0, 1]) { ctx.fillStyle = i ? "#33404a" : "#e2483d"; ctx.font = `800 ${(phone ? 62 : 72) * (1 + pop[i] * 0.5)}px system-ui`; if (state === "play") ctx.fillText(score[i], W / 2 + (i ? 1 : -1) * Math.min(90, W * 0.18), y); }
    if (mode === 1) for (let i = 0; i < ROBOTS.length; i++) { ctx.fillStyle = i < level || state === "won" ? "#14b8a6" : i === level ? "#1d1d1f" : "rgba(29,29,31,.2)"; ctx.beginPath(); ctx.arc(W / 2 + (i - 1.5) * 16, 28, 4.5, 0, 7); ctx.fill(); }
  }
  ctx.setTransform(DPR * z, 0, 0, DPR * z, (W / 2 + rand(-s, s)) * DPR, (floor + 6 * z + rand(-s, s)) * DPR);
  // court line and landing marker
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-HALF, 10); ctx.lineTo(HALF, 10); ctx.stroke();
  const l = ball.live && fall(R);
  if (l) { const k = clamp(1 - l.t / 1.6, 0.15, 1); ctx.strokeStyle = ball.fire ? "#ff5a4e" : `rgba(29,29,31,${0.25 + k * 0.5})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(l.x, 6, 46 - 20 * k, 9 - 3 * k, 0, 0, 7); ctx.stroke(); }
  for (const p of [a, b]) { const k = clamp(1 + p.y / 400, 0.4, 1); ctx.fillStyle = `rgba(120,85,30,${0.35 * k})`; ctx.beginPath(); ctx.ellipse(p.x, 6, 55 * k * p.size, 8 * k, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = "rgba(120,85,30,.3)"; ctx.beginPath(); ctx.ellipse(ball.x, 6, 24, 5, 0, 0, 7); ctx.fill();
  // net
  ctx.strokeStyle = "#141416"; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -NET); ctx.stroke(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = "#ff5a4e"; for (let y = 30; y < NET; y += 36) { ctx.beginPath(); ctx.moveTo(0, -y); ctx.lineTo(0, -y - 12); ctx.stroke(); }
  for (const p of [b, a]) drawFighter(ctx, p.hop ? { ...p, y: p.y - p.hop } : p, T);
  trail.forEach((q, i) => { const k = i / trail.length; ctx.globalAlpha = k * (q.f ? 0.7 : 0.25); ctx.fillStyle = q.f ? (i % 2 ? "#ffb020" : "#ff5a4e") : "#fff"; ctx.beginPath(); ctx.arc(q.x, q.y, R * (0.3 + k * 0.65), 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
  drawBall();
  if (ball.live && ball.last && ball.touches) for (let i = 0; i < 3; i++) { ctx.fillStyle = i < ball.touches ? "#1d1d1f" : "rgba(29,29,31,.18)"; ctx.beginPath(); ctx.arc(ball.x + (i - 1) * 13, ball.y - R - 15, 4, 0, 7); ctx.fill(); }
  for (const p of fx) { const k = clamp(p.life / p.max, 0, 1); ctx.globalAlpha = k; if (p.k === "bit") { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); } else { ctx.strokeStyle = "#fff"; ctx.lineWidth = 8 * k; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.7), 0, 7); ctx.stroke(); } }
  ctx.globalAlpha = 1;
}

/* ---------- input and loop ---------- */
const held = [{ left: 0, right: 0 }, { left: 0, right: 0 }];
const MAP = { KeyA: [0, "left"], KeyD: [0, "right"], KeyW: [0, "jump"], Space: [0, "hit"], ArrowLeft: [1, "left"], ArrowRight: [1, "right"], ArrowUp: [1, "jump"], Enter: [1, "hit"], ArrowDown: [1, "hit"] };
function press(n, what, on) {
  if (what === "left" || what === "right") { held[n][what] = on ? 1 : 0; steer(); }
  else if (on && state === "play") (n && mode === 2 ? b : a).inp[what] = 0.13;
}
function steer() {
  const d = held.map((h) => h.right - h.left);
  if (mode === 2) { a.inp.dir = d[0]; b.inp.dir = d[1]; } else if (!a.ai) a.inp.dir = clamp(d[0] + d[1], -1, 1);
}
addEventListener("keydown", (e) => {
  const m = MAP[e.code]; if (!m || e.ctrlKey || e.metaKey) return;
  if (state !== "play" && (e.code === "Space" || e.code === "Enter")) { if (e.target.closest && e.target.closest("button,a")) return; e.preventDefault(); if (!e.repeat) go(mode); return; }
  e.preventDefault(); if (!e.repeat) press(...m, true);
});
addEventListener("keyup", (e) => { const m = MAP[e.code]; if (m) press(...m, false); });
addEventListener("blur", () => { for (const h of held) h.left = h.right = 0; steer(); });
for (const btn of document.querySelectorAll("#pad button")) {
  const n = btn.dataset.k, off = () => { btn.classList.remove("on"); press(0, n, false); };
  btn.addEventListener("pointerdown", (e) => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch {} btn.classList.add("on"); press(0, n, true); });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) btn.addEventListener(ev, off);
}
$("#pad").addEventListener("contextmenu", (e) => e.preventDefault());
$("#go").onclick = (e) => { e.currentTarget.blur(); go(1); };
$("#two").onclick = (e) => { e.currentTarget.blur(); go(2); };
if (!matchMedia("(pointer: coarse)").matches && innerWidth > 600) $("#sub").textContent = "A D move · W jump · Space hit    |    P2: ← → ↑ Enter";

let last = performance.now(), acc = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; acc += dt;
  if (state === "play") steer();
  while (acc >= STEP) { sim(STEP); acc -= STEP; }
  animate(dt); draw(); requestAnimationFrame(frame);
}
resize(); setUp(); ball.x = 0; ball.y = -NET - 120;
requestAnimationFrame(frame);
