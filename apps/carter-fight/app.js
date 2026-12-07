// Carter Fight — a one-on-one brawler against five PC-part robots.
// Punches chain jab > cross > uppercut, kicks break guards, and dodging through an attack at
// the last moment slows the robot down for a free combo.
import { POSE, KEYS, walkPose, drawFighter } from "./fighters.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
let W = 0, H = 0, DPR = 1;
function resize() {
  const r = canvas.getBoundingClientRect();
  DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
}
new ResizeObserver(resize).observe(canvas);

/* ---------- data ---------- */
// up = wind-up, on = active, rec = recovery (seconds); reach is centre to centre
const MOVES = {
  jab: { up: 0.06, on: 0.07, rec: 0.13, reach: 112, dmg: 5, kb: 110, stun: 0.3, step: 130, pose: "jab" },
  cross: { up: 0.07, on: 0.07, rec: 0.16, reach: 118, dmg: 7, kb: 130, stun: 0.34, step: 170, pose: "cross" },
  upper: { up: 0.11, on: 0.1, rec: 0.28, reach: 112, dmg: 13, kb: 300, stun: 0.5, step: 170, pose: "upper", launch: 520 },
  kick: { up: 0.17, on: 0.09, rec: 0.25, reach: 138, dmg: 11, kb: 380, stun: 0.42, step: 90, pose: "kick", breaks: true },
  air: { up: 0.05, on: 0.3, rec: 0.1, reach: 122, dmg: 10, kb: 260, stun: 0.4, step: 0, pose: "air", breaks: true },
  lunge: { up: 0.1, on: 0.2, rec: 0.35, reach: 120, dmg: 12, kb: 330, stun: 0.4, step: 900, pose: "cross" },
  slam: { up: 0.3, on: 0.1, rec: 0.6, reach: 130, dmg: 18, kb: 380, stun: 0.5, step: 0, pose: "slam", shoot: "wave" },
  bolt: { up: 0.2, on: 0.1, rec: 0.45, reach: 0, dmg: 10, kb: 220, stun: 0.35, step: 0, pose: "bolt", shoot: "bolt" },
};
// guts = chance per hit to shrug it off and counter
// tell = extra wind-up that makes the attack readable; cool = pause between attacks
const ROBOTS = [
  { kind: "fan", hp: 80, guts: 0.08, size: 0.95, speed: 120, tell: 0.42, cool: [0.9, 1.5], block: 0, dmg: 1.1, moves: ["jab", "kick"] },
  { kind: "cam", hp: 105, guts: 0.2, size: 0.9, speed: 210, tell: 0.28, cool: [0.6, 1.2], block: 0.1, dmg: 1.7, moves: ["jab", "lunge", "kick"] },
  { kind: "crt", hp: 130, guts: 0.22, size: 1.02, speed: 130, tell: 0.32, cool: [0.7, 1.2], block: 0.55, dmg: 2, moves: ["cross", "kick", "bolt"] },
  { kind: "gpu", hp: 175, guts: 0.3, size: 1.22, speed: 95, tell: 0.4, cool: [0.7, 1.2], block: 0.15, dmg: 2.1, moves: ["cross", "slam", "slam", "kick"] },
  { kind: "bsod", hp: 210, guts: 0.32, size: 1.1, speed: 180, tell: 0.25, cool: [0.45, 0.95], block: 0.35, dmg: 2.1, moves: ["cross", "lunge", "slam", "bolt", "kick"] },
];
const ARENA = 420, GRAV = 1900, STEP = 1 / 120, BUFFER = 0.2;

/* ---------- state ---------- */
let state = "menu", round = 0, clock = 0, T = 0, phaseT = 0, me, foe, shots = [], fx = [], ghosts = [];
let freeze = 0, slow = 0, koSlow = 0, shake = 0, best = 0, ghostT = 0;
const key = { left: false, right: false }, buf = { name: null, t: 0 };
const cam = { x: 0, z: 1 };
try { best = +localStorage.getItem("carter-fight-best") || 0; } catch {}

const fighter = (kind, x, face, hp, size) => ({ kind, x, y: 0, vx: 0, vy: 0, face, hp, max: hp, shown: hp, size, st: "idle", t: 0, mv: null, mt: 0, hit: false, chain: 0, chainT: 0, inv: 0, taken: 0, takenT: 0, walk: 0, moving: 0, flash: 0, stun: 0, cool: 1, rig: { ...POSE.guard } });
function setUp(r) {
  round = r; const d = ROBOTS[r];
  foe = fighter(d.kind, 150, -1, d.hp, d.size); foe.ai = d;
  shots = [];
}
function begin(r, hp = 100) {
  setUp(r);
  if (!me || me.hp <= 0 || hp === 100) me = fighter("carter", -150, 1, 100, 1);
  me.hp = me.shown = hp;
  foe.y = -700; foe.st = "enter";
  state = "play"; phaseT = 0; slow = koSlow = freeze = 0; buf.name = null;
  $("#ui").classList.add("hide");
}
function press(name) {
  if (name === "left" || name === "right") key[name] = true;
  else { buf.name = name; buf.t = BUFFER; }
}
function card(big, sub, btn) { $("#big").textContent = big; $("#sub").textContent = sub; $("#go").textContent = btn; $("#ui").classList.remove("hide"); }
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/* ---------- sound ---------- */
let ac, noise;
function audio() {
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    ac.resume();
  } catch {}
}
function thud(power, freq = 150) {
  if (!ac || ac.state !== "running") return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), n = ac.createBufferSource(), ng = ac.createGain(), f = ac.createBiquadFilter();
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
  g.gain.setValueAtTime(0.35 * power, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  n.buffer = noise; f.type = "lowpass"; f.frequency.value = 1800; ng.gain.setValueAtTime(0.25 * power, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
  o.connect(g).connect(ac.destination); n.connect(f).connect(ng).connect(ac.destination);
  o.start(t); o.stop(t + 0.22); n.start(t); n.stop(t + 0.1);
}

/* ---------- combat ---------- */
const grounded = (f) => f.y >= 0;
const busy = (f) => f.st !== "idle";
function attack(f, name, tell = 0) {
  const m = MOVES[name];
  f.st = "attack"; f.mv = m; f.name = name; f.mt = -tell; f.hit = false; f.shot = false;
}
function burst(x, y, n, colors, power) {
  for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(100, 420) * power; fx.push({ k: "bit", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, r: rand(2, 6), c: colors[i % colors.length], life: rand(0.25, 0.55), max: 0.55 }); }
  fx.push({ k: "star", x, y, r: 34 + 34 * power, a: rand(0, 6), life: 0.16, max: 0.16 });
  fx.push({ k: "ring", x, y, r: 60 + 60 * power, life: 0.28, max: 0.28 });
}
const dust = (x, n) => { for (let i = 0; i < n; i++) fx.push({ k: "dust", x: x + rand(-25, 25), y: -3, vx: rand(-150, 150), vy: -rand(10, 70), r: rand(4, 10), life: 0.45, max: 0.45 }); };

function strike(to, m, dir, mult, x, y) {
  if (to === foe && grounded(to) && !m.breaks && (to.st === "block" || (to.st === "idle" && Math.random() < to.ai.block))) {
    to.st = "block"; to.t = 0.32; to.vx = dir * 160; freeze = 0.03; thud(0.4, 320);
    fx.push({ k: "ring", x, y, r: 60, life: 0.2, max: 0.2 });
    return;
  }
  // robots power through hits while winding up, unless it is an uppercut or time is slowed
  const armor = to === foe && to.st === "attack" && to.mt < to.mv.up + to.mv.on && !m.launch && slow <= 0;
  const dmg = m.dmg * mult * (armor ? 0.5 : 1);
  to.hp = Math.max(0, to.hp - dmg); to.flash = 0.09;
  if (!armor || to.hp <= 0) { to.vx = dir * m.kb / to.size; to.face = -dir; to.mv = null; }
  to.taken++; to.takenT = 1.1;
  const power = clamp(m.dmg / 13, 0.4, 1.3);
  freeze = 0.04 + 0.05 * power; shake = Math.max(shake, 0.12 + 0.14 * power);
  burst(x, y, 6 + Math.round(10 * power), to.kind === "carter" ? ["#ff5a4e", "#fff"] : ["#ffb020", "#fff", "#14b8a6"], power);
  thud(power, to.kind === "carter" ? 120 : 170);
  if (to.hp <= 0) { to.st = "ko"; to.vy = -560; to.vx = dir * 380; to.y = Math.min(to.y, -1); koSlow = 0.9; shake = 0.5; phaseT = 0; slow = 0; return; }
  if (armor) return;
  if (to === foe && !m.launch && grounded(to) && slow <= 0 && Math.random() < to.ai.guts) { to.vx = 0; attack(to, to.ai.moves[0], to.ai.tell); return; }
  if (m.launch || to.taken >= 6 || !grounded(to)) { to.st = "fly"; to.vy = -(m.launch || 380); to.y = Math.min(to.y, -1); to.taken = 0; }
  else { to.st = "hurt"; to.t = m.stun; }
}
function perfectDodge() {
  if (slow > 0 || me.st !== "dodge") return;
  slow = 1.3; me.perfect = true; thud(0.5, 600);
  fx.push({ k: "ring", x: me.x, y: -90, r: 260, life: 0.5, max: 0.5, c: "#4c6ef5" });
}
function tryHit(f, to) {
  const m = f.mv, dir = f.face, d = (to.x - f.x) * dir;
  // slipping just out of range counts as a perfect dodge too
  const slip = to === me && me.st === "dodge" && me.inv > 0 ? 80 : 0;
  if (f.hit || d < -15 - slip || d > m.reach * f.size + slip || Math.abs(to.y - f.y) > 120) return;
  if (to.st === "ko" || to.st === "down" || to.st === "enter") return;
  if (to.inv > 0) { if (to === me) perfectDodge(); return; }
  f.hit = true;
  const hy = { upper: -165, kick: -120, air: -110, slam: -90 }[m.pose] || -135;
  strike(to, m, dir, f === foe ? foe.ai.dmg : 1, to.x - dir * 22, to.y + hy * to.size);
}
function stepFighter(f, o, dt) {
  f.inv = Math.max(0, f.inv - dt); f.flash = Math.max(0, f.flash - dt); f.chainT = Math.max(0, f.chainT - dt);
  f.takenT -= dt; if (f.takenT <= 0) f.taken = 0;
  // gravity
  if (f.y < 0 || f.vy < 0) {
    f.vy += GRAV * dt; f.y += f.vy * dt;
    if (f.y >= 0) {
      f.y = 0; dust(f.x, 6);
      if (f.st === "fly") { f.st = "down"; f.t = 0.55; shake = Math.max(shake, 0.15); thud(0.5, 90); }
      else if (f.st === "enter") { f.st = "idle"; f.cool = 1; shake = 0.3; thud(0.9, 80); dust(f.x, 14); }
      else if (f.st === "ko") { if (f.vy > 260) { f.vy *= -0.35; f.y = -1; shake = Math.max(shake, 0.2); thud(0.6, 80); } }
      else if (f.st === "attack" && f.name === "air") { f.st = "idle"; f.mv = null; }
      if (f.y === 0) f.vy = 0;
    }
  }
  if (f.st === "attack") {
    const m = f.mv, was = f.mt; f.mt += dt;
    if (was < m.up && f.mt >= m.up && m.step && grounded(f)) f.vx = f.face * m.step;
    if (f.mt >= m.up && f.mt < m.up + m.on) {
      if (m.shoot && !f.shot) {
        f.shot = true;
        if (m.shoot === "wave") { shake = 0.35; thud(1, 80); dust(f.x + f.face * 70, 12); for (const s of [-1, 1]) shots.push({ k: "wave", x: f.x + s * 50, y: 0, vx: s * 430, life: 1.5, m }); }
        else shots.push({ k: "bolt", x: f.x + f.face * 80, y: -120, vx: f.face * 480, life: 2, m });
      }
      if (m.reach) tryHit(f, o);
    }
    if (f.st === "attack" && f.mt >= m.up + m.on + m.rec) { f.st = "idle"; f.mv = null; }
  } else if (["hurt", "block", "dodge", "down"].includes(f.st)) {
    f.t -= dt;
    if (f.t <= 0) { if (f.st === "down") f.inv = 0.45; if (f === foe && f.st !== "dodge") f.cool = Math.min(f.cool, f.st === "down" ? 0.05 : 0.25); f.st = "idle"; }
  }
  const drag = f.st === "dodge" ? 0.5 : f.st === "attack" && f.name === "lunge" && f.mt < f.mv.up + f.mv.on ? 2 : grounded(f) ? 9 : 0.4;
  if (f.st !== "idle" || !grounded(f)) f.vx *= Math.exp(-dt * drag);
  f.x = clamp(f.x + f.vx * dt, -ARENA, ARENA);
  f.moving = lerp(f.moving, f.st === "idle" && grounded(f) ? clamp(Math.abs(f.vx) / 110, 0, 1) : 0, 1 - Math.exp(-dt * 14));
  f.walk += f.vx * f.face * dt * 0.042;
}
function control(dt) {
  buf.t -= dt; if (buf.t <= 0) buf.name = null;
  const dir = (key.right ? 1 : 0) - (key.left ? 1 : 0), want = buf.name, to = foe.x >= me.x ? 1 : -1;
  // a move that connected can be cancelled straight into the next one
  const done = me.st === "attack" && me.hit && me.mt > me.mv.up + me.mv.on * 0.5;
  const free = me.st === "idle" || (done && me.name !== "air");
  if (want === "dodge" && grounded(me) && (free || (me.st === "attack" && me.mt > me.mv.up + me.mv.on))) {
    buf.name = null; const d = dir || -to;
    me.st = "dodge"; me.mv = null; me.t = 0.3; me.inv = 0.27; me.vx = d * 620; me.face = d; me.perfect = false; dust(me.x, 5);
  } else if (want && free) {
    if (want === "jump" && grounded(me)) { buf.name = null; me.st = "idle"; me.mv = null; me.vy = -760; me.y = -1; me.vx = dir * 290; dust(me.x, 5); }
    else if (want === "punch" || want === "kick") {
      buf.name = null; me.face = to;
      if (!grounded(me)) attack(me, "air");
      else if (want === "kick") { me.chain = 0; attack(me, "kick"); }
      else { if (me.chainT <= 0) me.chain = 0; attack(me, ["jab", "cross", "upper"][me.chain]); me.chain = (me.chain + 1) % 3; me.chainT = 0.65; }
    }
  }
  if (me.st === "idle") {
    if (grounded(me)) { me.face = to; me.vx = lerp(me.vx, dir * (dir === to ? 290 : 240), 1 - Math.exp(-dt * 18)); }
    else me.vx = lerp(me.vx, dir * 290, 1 - Math.exp(-dt * 4));
  }
}
function think(dt) {
  if (foe.st !== "idle" || !grounded(foe)) return;
  const d = foe.ai, dist = Math.abs(me.x - foe.x); foe.face = me.x >= foe.x ? 1 : -1;
  foe.cool -= dt;
  const ready = foe.cool <= 0;
  if (ready) {
    const near = dist < 125 * foe.size;
    const picks = d.moves.filter((n) => (n === "bolt" ? dist > 170 : n === "lunge" ? dist > 120 && dist < 260 : n === "slam" ? dist < 280 : near));
    if (picks.length) {
      attack(foe, picks[Math.floor(Math.random() * picks.length)], d.tell); foe.vx = 0; foe.cool = rand(...d.cool);
      return;
    }
  }
  const want = ready ? 90 : 190, go = dist > want + 15 ? 1 : dist < want - 40 ? -0.7 : 0;
  foe.vx = lerp(foe.vx, foe.face * go * d.speed, 1 - Math.exp(-dt * 8));
}
function sim(dt) {
  T += dt;
  if (freeze > 0) { freeze -= dt; return; }
  if (state !== "play") return;
  if (koSlow > 0) { koSlow -= dt; dt *= 0.3; }
  if (slow > 0) slow -= dt;
  const fdt = slow > 0 ? dt * 0.25 : dt, over = me.st === "ko" || foe.st === "ko";
  if (!over && foe.st !== "enter") clock += dt;
  if (!over) { control(dt); think(fdt); }
  else if (me.st === "idle") me.vx *= Math.exp(-dt * 10);
  stepFighter(me, foe, dt); stepFighter(foe, me, fdt);
  // bodies push apart unless someone is dodging, airborne or on the floor
  const solid = (f) => grounded(f) && !["dodge", "down", "ko", "fly"].includes(f.st), gap = 66 * (me.size + foe.size) / 2, dx = foe.x - me.x;
  if (solid(me) && solid(foe) && Math.abs(dx) < gap) { const p = (gap - Math.abs(dx)) / 2 * (dx >= 0 ? 1 : -1); me.x = clamp(me.x - p, -ARENA, ARENA); foe.x = clamp(foe.x + p, -ARENA, ARENA); }
  for (const s of shots) {
    s.x += s.vx * fdt; s.life -= fdt;
    const high = s.k === "wave" ? me.y > -45 : me.y > -95;
    if (!over && Math.abs(s.x - me.x) < 32 && high && !["ko", "down", "fly"].includes(me.st)) {
      if (me.inv > 0) perfectDodge();
      else { s.life = 0; strike(me, { ...s.m, dmg: s.k === "wave" ? 11 : s.m.dmg }, Math.sign(s.vx), foe.ai.dmg, me.x, me.y - (s.k === "wave" ? 40 : 120)); }
    }
  }
  shots = shots.filter((s) => s.life > 0 && Math.abs(s.x) < ARENA + 260);
  if (over) {
    phaseT += dt;
    if (me.st === "ko") { if (phaseT > 1.3) { state = "over"; card("K.O.", `${round + 1} / ${ROBOTS.length}`, "↻"); } }
    else if (phaseT > 2) {
      if (round + 1 < ROBOTS.length) { begin(round + 1, Math.min(99.9, me.hp + 30)); }
      else {
        state = "won"; const first = !best || clock < best;
        if (first) { best = clock; try { localStorage.setItem("carter-fight-best", String(best)); } catch {} }
        card(mmss(clock), first ? "new best" : `best ${mmss(best)}`, "↻");
      }
    }
  }
}

/* ---------- animation ---------- */
function poseOf(f) {
  if (f.st === "attack") {
    const m = f.mv;
    return [POSE[m.pose + (f.mt < m.up ? "0" : "1")], f.mt < m.up ? (f.mt < 0 ? 12 : 30) : f.mt < m.up + m.on + m.rec * 0.35 ? 48 : 13];
  }
  if (f.st === "ko") return [f.y < 0 ? POSE.fly : POSE.down, 12];
  if (POSE[f.st]) return [POSE[f.st], f.st === "hurt" ? 34 : 18];
  if (f === me && (state === "won" || (foe.st === "ko" && phaseT > 0.5))) return [POSE.win, 10];
  if (f.y < 0) return [POSE.jump, 16];
  const w = walkPose(f.walk * 1.6, 1), g = POSE.guard, b = Math.sin(T * 5 + (f === me ? 0 : 2)), out = {};
  for (const k of KEYS) out[k] = lerp(g[k], w[k], f.moving);
  out.k0 -= 0.07 * b; out.k1 -= 0.07 * b; out.l0 += 0.035 * b; out.l1 += 0.035 * b; out.a0 += 0.05 * b; out.a1 += 0.05 * b;
  return [out, 22];
}
function animate(dt) {
  if (freeze <= 0) for (const f of [me, foe]) {
    const rate = f === foe && slow > 0 ? 0.3 : koSlow > 0 ? 0.45 : 1, [p, sp] = poseOf(f), k = 1 - Math.exp(-dt * sp * rate);
    for (const n of KEYS) f.rig[n] = lerp(f.rig[n], p[n], k);
    f.shown = lerp(f.shown, f.hp, 1 - Math.exp(-dt * 5));
  }
  ghostT -= dt;
  if ((me.st === "dodge" || (slow > 0 && Math.abs(me.vx) > 80)) && ghostT <= 0) { ghostT = 0.035; ghosts.push({ ...me, rig: { ...me.rig }, life: 0.22 }); }
  for (const g of ghosts) g.life -= dt; ghosts = ghosts.filter((g) => g.life > 0);
  for (const p of fx) { p.life -= dt; if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === "bit") { p.vy += 900 * dt; if (p.y > 0) { p.y = 0; p.vy *= -0.4; } } } }
  fx = fx.filter((p) => p.life > 0); shake = Math.max(0, shake - dt);
  const d = Math.abs(me.x - foe.x), z = clamp(Math.min(W / (d + 250), (H * 0.6) / 270), 0.45, 1.9);
  cam.z = lerp(cam.z, z, 1 - Math.exp(-dt * 5)); cam.x = lerp(cam.x, (me.x + foe.x) / 2, 1 - Math.exp(-dt * 7));
}

/* ---------- drawing ---------- */
function bar(x, y, w, f, flip) {
  const h = 12, part = (v, c) => { const ww = w * clamp(v / f.max, 0, 1); if (ww < 1) return; ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(flip ? x + w - ww : x, y, ww, h, Math.min(6, ww / 2)); ctx.fill(); };
  ctx.fillStyle = "rgba(29,29,31,.14)"; ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill();
  part(f.shown, "#fff"); part(f.hp, f === me ? "#14b8a6" : "#ff5a4e");
}
const tint = document.createElement("canvas"), tctx = tint.getContext("2d");
function drawOne(f) {
  if (f.inv > 0 && f.st === "idle" && Math.sin(T * 60) > 0.2) return;
  drawFighter(ctx, f, T);
  if (f.flash <= 0) return;
  // white hit flash: redraw the fighter off-screen as a silhouette
  const m = ctx.getTransform(); tint.width = canvas.width; tint.height = canvas.height;
  tctx.setTransform(m); drawFighter(tctx, f, T); tctx.setTransform(1, 0, 0, 1, 0, 0);
  tctx.globalCompositeOperation = "source-in"; tctx.fillStyle = "#fff"; tctx.fillRect(0, 0, tint.width, tint.height); tctx.globalCompositeOperation = "source-over";
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.75; ctx.drawImage(tint, 0, 0); ctx.restore();
}
const BACK = ["#e9dfd2", "#efd9cd", "#dfe3d8", "#d8dce8", "#cfd8ee"];
function draw() {
  const z = cam.z, floor = H * (W < 600 ? 0.64 : 0.78), s = shake * 26, wx = (v) => W / 2 + (v - cam.x) * z;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, floor); g.addColorStop(0, "#f7f3ed"); g.addColorStop(1, BACK[round]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // big disc and server racks, slower than the floor for depth
  ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.beginPath(); ctx.arc(W / 2 - cam.x * z * 0.2, floor - 130 * z, 190 * z, 0, 7); ctx.fill();
  for (let i = -5; i <= 5; i++) {
    const x = W / 2 + (i * 210 - cam.x * 0.5) * z, h = (190 + ((i * 37) % 5 + 5) % 5 * 24) * z, w = 92 * z;
    ctx.fillStyle = "rgba(29,29,31,.07)"; ctx.beginPath(); ctx.roundRect(x - w / 2, floor - h, w, h + 5, 8 * z); ctx.fill();
    for (let n = 0; n < 5; n++) { ctx.fillStyle = Math.sin(T * 3 + i * 7 + n * 2.3) > 0.2 ? "rgba(20,184,166,.5)" : "rgba(29,29,31,.1)"; ctx.beginPath(); ctx.arc(x - w * 0.3, floor - h + (22 + n * 24) * z, 3 * z, 0, 7); ctx.fill(); }
  }
  ctx.fillStyle = "#2b2d33"; ctx.fillRect(0, floor, W, H - floor); ctx.fillStyle = "#5b606c"; ctx.fillRect(0, floor, W, 6 * z);
  ctx.strokeStyle = "rgba(255,255,255,.05)"; ctx.lineWidth = 2; for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(wx(i * 80), floor + 6 * z); ctx.lineTo(W / 2 + (i * 80 - cam.x) * z * 2.4, H); ctx.stroke(); }
  if (slow > 0) { ctx.fillStyle = `rgba(76,110,245,${0.2 * Math.min(1, slow * 3)})`; ctx.fillRect(0, 0, W, H); }

  ctx.setTransform(DPR * z, 0, 0, DPR * z, (W / 2 - cam.x * z + rand(-s, s)) * DPR, (floor + 3 * z + rand(-s, s)) * DPR);
  for (const f of [me, foe]) { const k = clamp(1 + f.y / 500, 0.3, 1); ctx.fillStyle = `rgba(0,0,0,${0.35 * k})`; ctx.beginPath(); ctx.ellipse(f.x, 4, 58 * k * f.size, 8 * k, 0, 0, 7); ctx.fill(); }
  for (const q of ghosts) drawFighter(ctx, q, T, { alpha: q.life * 1.3 });
  // whoever is attacking is drawn in front
  for (const f of me.st === "attack" || foe.st === "ko" ? [foe, me] : [me, foe]) drawOne(f);
  if (foe.st === "attack" && foe.mt < 0) { // attack warning
    const y = foe.y - 235 * foe.size; ctx.fillStyle = "#ff3b30"; ctx.beginPath(); ctx.roundRect(foe.x - 5, y - 24, 10, 25, 5); ctx.fill(); ctx.beginPath(); ctx.arc(foe.x, y + 12, 5.5, 0, 7); ctx.fill();
  }
  for (const q of shots) {
    if (q.k === "wave") { const d = Math.sign(q.vx); ctx.fillStyle = "#4c6ef5"; ctx.beginPath(); ctx.moveTo(q.x - d * 55, 0); ctx.quadraticCurveTo(q.x - d * 5, -12, q.x + d * 6, -48 - Math.sin(T * 40) * 5); ctx.quadraticCurveTo(q.x + d * 30, -20, q.x + d * 20, 0); ctx.fill(); ctx.fillStyle = "#c7d2fe"; ctx.beginPath(); ctx.moveTo(q.x - d * 20, 0); ctx.quadraticCurveTo(q.x, -8, q.x + d * 6, -28); ctx.quadraticCurveTo(q.x + d * 16, -12, q.x + d * 11, 0); ctx.fill(); }
    else { ctx.globalAlpha = 0.3; ctx.fillStyle = "#14b8a6"; ctx.beginPath(); ctx.ellipse(q.x - Math.sign(q.vx) * 22, q.y, 42, 13, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = "#14b8a6"; ctx.beginPath(); ctx.arc(q.x, q.y, 18 + Math.sin(T * 40) * 2, 0, 7); ctx.fill(); ctx.fillStyle = "#eafffb"; ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, 7); ctx.fill(); }
  }
  for (const p of fx) {
    const a = clamp(p.life / p.max, 0, 1); ctx.globalAlpha = a;
    if (p.k === "bit" || p.k === "dust") { ctx.fillStyle = p.c || "#b9b1a6"; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (p.k === "dust" ? 1.7 - a : a), 0, 7); ctx.fill(); }
    else if (p.k === "ring") { ctx.strokeStyle = p.c || "#fff"; ctx.lineWidth = 9 * a; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - a * a * 0.8), 0, 7); ctx.stroke(); }
    else { ctx.save(); ctx.globalAlpha = 1; ctx.translate(p.x, p.y); ctx.rotate(p.a); for (const [c, k] of [["#ffb020", 1], ["#fff", 0.62]]) { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < 16; i++) { const r = p.r * k * (i % 2 ? 0.42 : 1) * (0.6 + 0.4 * a); ctx.lineTo(Math.cos((i * Math.PI) / 8) * r, Math.sin((i * Math.PI) / 8) * r); } ctx.fill(); } ctx.restore(); }
  }
  ctx.globalAlpha = 1; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== "menu") {
    const bw = Math.min(360, (W - 60 - 16 - 14) / 2), mid = (60 + W - 16) / 2;
    bar(mid - 7 - bw, 24, bw, me, true); bar(mid + 7, 24, bw, foe, false);
    for (let i = 0; i < ROBOTS.length; i++) { ctx.fillStyle = i < round || state === "won" ? "#14b8a6" : i === round ? "#1d1d1f" : "rgba(29,29,31,.18)"; ctx.beginPath(); ctx.arc(mid + (i - 2) * 16, 52, 4, 0, 7); ctx.fill(); }
  }
}

/* ---------- input and loop ---------- */
const MAP = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "jump", KeyW: "jump", Space: "jump", KeyJ: "punch", KeyX: "punch", KeyK: "kick", KeyC: "kick", KeyL: "dodge", ShiftLeft: "dodge", ShiftRight: "dodge" };
function go() {
  if (state === "play") return;
  audio();
  if (state !== "over") clock = 0; // a rematch keeps the clock running
  begin(state === "over" ? round : 0);
}
addEventListener("keydown", (e) => {
  if (state !== "play") { if ((e.code === "Enter" || e.code === "Space") && !e.repeat) { e.preventDefault(); go(); } else if (MAP[e.code] === "left" || MAP[e.code] === "right") press(MAP[e.code]); return; }
  const n = MAP[e.code]; if (!n || e.ctrlKey || e.metaKey) return;
  e.preventDefault(); if (!e.repeat) press(n);
});
addEventListener("keyup", (e) => { const n = MAP[e.code]; if (n in key) key[n] = false; });
addEventListener("blur", () => { key.left = key.right = false; });
for (const b of document.querySelectorAll("#pad button")) {
  const n = b.dataset.k, off = () => { b.classList.remove("on"); if (n in key) key[n] = false; };
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add("on"); press(n); });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, off);
}
$("#pad").addEventListener("contextmenu", (e) => e.preventDefault());
$("#go").onclick = (e) => { e.currentTarget.blur(); go(); };
if (!matchMedia("(pointer: coarse)").matches) $("#sub").textContent = "A D move · W jump · J punch · K kick · L dodge";

let last = performance.now(), acc = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; acc += dt;
  while (acc >= STEP) { sim(STEP); acc -= STEP; }
  animate(dt); draw();
  requestAnimationFrame(frame);
}
resize(); setUp(0); me = fighter("carter", -110, 1, 100, 1); foe.x = 110;
requestAnimationFrame(frame);
