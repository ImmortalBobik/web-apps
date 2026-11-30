// Carter Fling — a minimalist physics puzzle. Drag Carter back on the slingshot, aim, release,
// and knock over towers of PC parts to take out every bug. 3 shots per level; fewer shots = more stars.
// Physics by Matter.js (loaded as a pinned global from cdnjs in index.html).
const { Engine, Bodies, Body, Composite, Events, Vector, Sleeping } = window.Matter;

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const $ = (s) => document.querySelector(s);

let W = 0, H = 0;
function resize() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
  W = r.width; H = r.height;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
new ResizeObserver(resize).observe(canvas);

const COL = {
  bg: "#f4f1ec", bg2: "#ece7df", far: "#e3ddd3", ground: "#1d1d1f", floor: "#e6e0d7", ink: "#1d1d1f",
  accent: "#ff5a4e", accentDark: "#d9443a", case: "#24262b", caseLit: "#34373e", plank: "#a3a8b0", gold: "#e9b949",
  screen: "#3b4250", band: "#ff5a4e", dust: "#cbc3b7",
};
const face = new Image();
face.src = "carter.png";
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, k) => a + (b - a) * k;

const GROUND = 640, ANCHOR = { x: 230, y: 500 }, CR = 28, MAX_PULL = 130, SHOTS = 3;

/* ------------------------------------------------------------------ *
 * Levels — pieces are placed by centre x and bottom height above the ground
 * ------------------------------------------------------------------ */
const pc = (x, y0) => ({ t: "case", x, y0, w: 34, h: 90 });
const plank = (x, y0, w = 170) => ({ t: "plank", x, y0, w, h: 16 });
const mon = (x, y0) => ({ t: "mon", x, y0, w: 48, h: 48 });
const bug = (x, y0) => ({ t: "bug", x, y0, r: 18 });
const LEVELS = [
  [pc(900, 0), pc(1020, 0), plank(960, 90), bug(960, 106)],
  [pc(880, 0), pc(1000, 0), plank(940, 90), pc(890, 106), pc(990, 106), plank(940, 196), bug(940, 212), bug(1090, 0)],
  [mon(1000, 0), mon(1000, 48), mon(1000, 96), plank(1000, 144, 120), bug(1000, 160), mon(1120, 0), bug(1120, 48)],
  [pc(820, 0), pc(900, 0), plank(860, 90, 130), bug(860, 106),
   pc(1220, 0), pc(1300, 0), plank(1260, 90, 130), pc(1232, 106), pc(1288, 106), plank(1260, 196, 130), bug(1260, 212)],
  [pc(900, 0), pc(900, 90), pc(1040, 0), pc(1180, 0), plank(1110, 90, 190), bug(1110, 0), mon(1110, 106), bug(1110, 154)],
  [mon(960, 0), mon(1010, 0), mon(1060, 0), mon(1110, 0), mon(985, 48), mon(1035, 48), mon(1085, 48), mon(1010, 96), mon(1060, 96),
   plank(1035, 144, 110), bug(1035, 160), bug(880, 0), bug(1200, 0)],
];

/* ------------------------------------------------------------------ *
 * Progress
 * ------------------------------------------------------------------ */
let progress = {};
try { progress = JSON.parse(localStorage.getItem("carter-fling") || "{}"); } catch {}
const saveProgress = () => { try { localStorage.setItem("carter-fling", JSON.stringify(progress)); } catch {} };
const unlocked = (i) => i === 0 || progress[i - 1] > 0;

/* ------------------------------------------------------------------ *
 * World
 * ------------------------------------------------------------------ */
let engine, level = 0, carter, bodies, bugs, state, shotsLeft, flyT, stillT, endT, loadT, fx, cam, drag, launchedPos;
function load(i) {
  level = i;
  engine = Engine.create({ enableSleeping: true, positionIterations: 10, velocityIterations: 8 });
  engine.gravity.y = 1;
  const ground = Bodies.rectangle(1500, GROUND + 60, 5000, 120, { isStatic: true, friction: 1, label: "ground" });
  Composite.add(engine.world, ground);
  bodies = []; bugs = []; fx = [];
  for (const p of LEVELS[i]) {
    let b;
    if (p.t === "bug") {
      b = Bodies.circle(p.x, GROUND - p.y0 - p.r, p.r, { density: 0.0012, friction: 0.8, restitution: 0.15, label: "bug" });
      b.plugin = { kind: "bug", alive: true, blink: rand(0, 3), r: p.r };
      bugs.push(b);
    } else {
      b = Bodies.rectangle(p.x, GROUND - p.y0 - p.h / 2, p.w, p.h, { density: p.t === "mon" ? 0.0016 : 0.0012, friction: 0.85, frictionStatic: 1, restitution: 0.05, label: p.t });
      b.plugin = { kind: p.t, w: p.w, h: p.h };
    }
    Body.setVelocity(b, { x: 0, y: 0 });
    bodies.push(b);
  }
  Composite.add(engine.world, bodies);
  Events.on(engine, "collisionStart", onCollide);
  shotsLeft = SHOTS; loadT = 0; endT = 0;
  const maxX = Math.max(...LEVELS[i].map((p) => p.x + (p.w || 40)));
  cam = { x: (ANCHOR.x + maxX) / 2, z: 1, overview: 1.6, levelMax: maxX };
  newCarter();
  $("#end").hidden = true;
  renderLevels();
}
function newCarter() {
  // create as a normal body, then pin it: Matter remembers the real mass so un-pinning on launch works
  carter = Bodies.circle(ANCHOR.x, ANCHOR.y, CR, { density: 0.004, friction: 0.6, restitution: 0.35, frictionAir: 0.004, label: "carter" });
  Body.setStatic(carter, true);
  carter.plugin = { kind: "carter", squash: 0, spawn: 0 };
  Composite.add(engine.world, carter);
  state = "aim"; flyT = 0; stillT = 0; drag = null;
}

function onCollide(ev) {
  for (const pair of ev.pairs) {
    const a = pair.bodyA, b = pair.bodyB;
    const rel = Vector.magnitude(Vector.sub(a.velocity, b.velocity));
    for (const [me, other] of [[a, b], [b, a]]) {
      if (me.plugin?.kind === "bug" && me.plugin.alive && loadT > 1.2) {
        const hard = other.label === "carter" ? 2.2 : 3.4;
        if (rel > hard) killBug(me);
      }
      if (me.label === "carter" && rel > 3.5) {
        me.plugin.squash = Math.min(1, rel / 12);
        dust(me.position.x, me.position.y + CR * 0.6, 6);
      }
    }
  }
}
function killBug(b) {
  b.plugin.alive = false;
  burst(b.position.x, b.position.y, COL.accent, 22);
  ring(b.position.x, b.position.y, COL.accent, 46);
  Composite.remove(engine.world, b);
  bugs = bugs.filter((x) => x !== b);
  bodies = bodies.filter((x) => x !== b);
}

/* ------------------------------------------------------------------ *
 * Input: drag Carter back on the slingshot
 * ------------------------------------------------------------------ */
function toWorld(sx, sy) {
  return { x: cam.x + (sx - W / 2) / cam.z, y: GROUND - (H * 0.86 - sy) / cam.z };
}
canvas.addEventListener("pointerdown", (e) => {
  if (state !== "aim") return;
  const r = canvas.getBoundingClientRect(), p = toWorld(e.clientX - r.left, e.clientY - r.top);
  if (Math.hypot(p.x - carter.position.x, p.y - carter.position.y) < CR * 3) {
    drag = { id: e.pointerId };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    canvas.style.cursor = "grabbing";
  }
});
canvas.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const r = canvas.getBoundingClientRect(), p = toWorld(e.clientX - r.left, e.clientY - r.top);
  let dx = p.x - ANCHOR.x, dy = p.y - ANCHOR.y;
  const d = Math.hypot(dx, dy);
  if (d > MAX_PULL) { dx *= MAX_PULL / d; dy *= MAX_PULL / d; }
  if (ANCHOR.y + dy > GROUND - CR) dy = GROUND - CR - ANCHOR.y;
  Body.setPosition(carter, { x: ANCHOR.x + dx, y: ANCHOR.y + dy });
});
const release = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  drag = null; canvas.style.cursor = "grab";
  const pull = Vector.sub(ANCHOR, carter.position);
  if (Vector.magnitude(pull) < 22) { Body.setPosition(carter, ANCHOR); return; }
  launch(pull);
};
canvas.addEventListener("pointerup", release);
canvas.addEventListener("pointercancel", release);

function launchVelocity(pull) { return Vector.mult(pull, 0.175); }
function launch(pull) {
  Body.setStatic(carter, false);
  Sleeping.set(carter, false);                       // Carter dozes off in the slingshot — wake him up
  Body.setVelocity(carter, launchVelocity(pull));
  Body.setAngularVelocity(carter, -0.12);
  shotsLeft--; state = "fly"; flyT = 0; stillT = 0;
  launchedPos = { ...carter.position };
  ring(ANCHOR.x, ANCHOR.y, "rgba(29,29,31,0.25)", 40);
  for (const b of bodies) if (b.isSleeping) { /* wake when hit — Matter handles this */ }
}

/* ------------------------------------------------------------------ *
 * Game flow
 * ------------------------------------------------------------------ */
function update(dt) {
  loadT += dt;
  Engine.update(engine, 1000 / 60);
  carter.plugin.squash = Math.max(0, carter.plugin.squash - dt * 5);
  carter.plugin.spawn = Math.min(1, carter.plugin.spawn + dt * 4);

  for (const b of [...bugs]) {
    b.plugin.blink += dt;
    if (b.position.y > GROUND + 200 || b.position.x > 3200 || b.position.x < -400) killBug(b);
  }
  for (const b of [...bodies]) if (b.position.y > GROUND + 400) { Composite.remove(engine.world, b); bodies = bodies.filter((x) => x !== b); }

  if (state === "fly") {
    flyT += dt;
    const sp = Vector.magnitude(carter.velocity);
    stillT = sp < 0.45 ? stillT + dt : 0;
    const gone = carter.position.x > cam.levelMax + 450 || carter.position.y > GROUND + 300 || carter.position.x < -300;
    if (stillT > 0.8 || gone || flyT > 9) endShot();
  }
  if (!bugs.length && (state === "fly" || state === "aim" || state === "settle")) { state = "won"; endT = 0; }
  if (state === "settle") { endT += dt; if (endT > 1.6) state = bugs.length ? "lost" : "won"; }
  if (state === "won" || state === "lost") { endT += dt; if (endT > (state === "won" ? 1.1 : 0.2) && $("#end").hidden) showEnd(); }

  // camera: overview at level start, follow Carter in flight, ease back to the slingshot
  const fit = Math.min(H / 720, W / (cam.levelMax - ANCHOR.x + 360));
  const near = Math.min(H / 720, W / 760);
  let tx, tz;
  if (state === "aim" && !drag && loadT < 1.4) { tz = fit; tx = (ANCHOR.x + cam.levelMax) / 2; }
  else if (state === "fly") { tz = Math.max(fit, near * 0.85); tx = Math.max(carter.position.x + 120, ANCHOR.x + (W / 2 - 60) / tz); }
  else if (state === "aim") { tz = fit; tx = (ANCHOR.x + cam.levelMax) / 2; }
  else { tz = fit; tx = (ANCHOR.x + cam.levelMax) / 2; }
  tx = Math.max(tx, ANCHOR.x - 120 + W / 2 / tz);
  cam.z = lerp(cam.z, tz, 1 - Math.exp(-dt * 3));
  cam.x = lerp(cam.x, tx, 1 - Math.exp(-dt * (state === "fly" ? 5 : 2.5)));

  for (const f of fx) {
    f.life -= dt; f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt;
    if (f.kind === "dust") { f.vx *= 0.92; f.vy *= 0.92; f.r += f.grow * dt; }
    if (f.kind === "bit") { f.vy += 900 * dt; f.rot += f.vr * dt; }
  }
  fx = fx.filter((f) => f.life > 0);
}
function endShot() {
  burstPoof(carter.position.x, carter.position.y);
  Composite.remove(engine.world, carter);
  if (!bugs.length) { state = "won"; endT = 0; return; }
  if (shotsLeft > 0) newCarter();
  else { state = "settle"; endT = 0; carter = null; }
}
function showEnd() {
  const won = state === "won";
  const stars = won ? shotsLeft + 1 : 0;
  if (won) { progress[level] = Math.max(progress[level] || 0, stars); saveProgress(); }
  $("#stars").innerHTML = [0, 1, 2].map((i) => `<span class="${i < stars ? "on" : "off"}" style="animation-delay:${i * 0.15}s">★</span>`).join("");
  $("#next").hidden = !won || level >= LEVELS.length - 1;
  $("#end").hidden = false;
  renderLevels();
}

/* ---------- particles ---------- */
function dust(x, y, n) { for (let i = 0; i < n; i++) fx.push({ kind: "dust", x, y, vx: rand(-120, 120), vy: rand(-60, 0), r: rand(4, 8), grow: rand(14, 26), life: rand(0.35, 0.6), max: 0.6 }); }
function burst(x, y, color, n) { for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), v = rand(150, 430); fx.push({ kind: "bit", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, color, r: rand(3, 6), rot: rand(0, 6), vr: rand(-12, 12), life: rand(0.5, 0.9), max: 0.9 }); } }
function ring(x, y, color, r) { fx.push({ kind: "ring", x, y, color, r0: 6, r1: r, life: 0.4, max: 0.4 }); }
function burstPoof(x, y) { dust(x, y, 10); ring(x, y, "rgba(29,29,31,0.3)", 40); }

/* ------------------------------------------------------------------ *
 * Drawing
 * ------------------------------------------------------------------ */
function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, COL.bg); sky.addColorStop(1, COL.bg2);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // distant PC-tower skyline with a little parallax
  ctx.fillStyle = COL.far;
  const gy = H * 0.86;
  for (let i = -2; i < 14; i++) {
    const k = i, r = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1;
    const w = (70 + r * 60) * cam.z, h = (120 + r * 180) * cam.z;
    const x = W / 2 + (i * 260 - cam.x * 0.35) * cam.z;
    ctx.beginPath(); ctx.roundRect(x, gy - h, w, h, 6 * cam.z); ctx.fill();
  }
}
function worldTransform() {
  ctx.translate(W / 2, H * 0.86);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.x, -GROUND);
}
function drawGround() {
  ctx.fillStyle = COL.ground; ctx.fillRect(-2000, GROUND, 7000, 4);
  ctx.fillStyle = COL.floor; ctx.fillRect(-2000, GROUND + 4, 7000, 900);
  ctx.fillStyle = "#d6d0c6";
  for (let x = -2000; x < 5000; x += 70) ctx.fillRect(x, GROUND + 18, 26, 4);
}
function drawBlock(b) {
  const p = b.plugin, w = p.w, h = p.h;
  ctx.save(); ctx.translate(b.position.x, b.position.y); ctx.rotate(b.angle);
  if (p.kind === "case") {
    ctx.fillStyle = COL.case; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 6); ctx.fill();
    ctx.fillStyle = COL.caseLit; ctx.fillRect(-w / 2 + 5, -h / 2 + 6, w - 10, 22);
    ctx.fillStyle = "#3d4048"; for (let i = 0; i < 3; i++) ctx.fillRect(-w / 2 + 7, -h / 2 + 38 + i * 12, w - 14, 4);
    ctx.fillStyle = COL.accent; ctx.beginPath(); ctx.arc(w / 2 - 8, -h / 2 + 34, 2.5, 0, 7); ctx.fill();
  } else if (p.kind === "plank") {
    ctx.fillStyle = "#2f7d4a"; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 3); ctx.fill();
    ctx.fillStyle = COL.ink; for (let x = -w / 2 + 10; x < w / 2 - 18; x += 22) ctx.fillRect(x, -h / 2 + 3, 16, h - 8);
    ctx.fillStyle = COL.gold; ctx.fillRect(-w / 2 + 4, h / 2 - 4, w - 8, 3);
  } else if (p.kind === "mon") {
    ctx.fillStyle = COL.case; ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 6); ctx.fill();
    ctx.fillStyle = COL.screen; ctx.beginPath(); ctx.roundRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 14, 3); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.beginPath(); ctx.moveTo(-w / 2 + 5, -h / 2 + 5); ctx.lineTo(0, -h / 2 + 5); ctx.lineTo(-w / 2 + 5, h / 2 - 14); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawBug(b) {
  const r = b.plugin.r, x = b.position.x, y = b.position.y, t = b.plugin.blink;
  // little legs (stay down)
  ctx.strokeStyle = COL.ink; ctx.lineWidth = 2.5; ctx.lineCap = "round";
  for (let i = -1; i <= 1; i++) { const lx = x + i * 8, wig = Math.sin(t * 6 + i) * 2; ctx.beginPath(); ctx.moveTo(lx, y + r * 0.6); ctx.lineTo(lx + wig - 2, y + r + 2); ctx.stroke(); }
  ctx.save(); ctx.translate(x, y); ctx.rotate(b.angle * 0.3);
  const breathe = 1 + Math.sin(t * 3) * 0.04;
  ctx.scale(breathe, 1 / breathe);
  ctx.fillStyle = COL.accent; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.fillStyle = COL.accentDark; ctx.beginPath(); ctx.ellipse(3, r * 0.35, r * 0.7, r * 0.45, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.45, r * 0.3, r * 0.18, -0.4, 0, 7); ctx.fill();
  // eyes that follow Carter, with occasional blinks
  const target = carter ? carter.position : ANCHOR;
  const ang = Math.atan2(target.y - y, target.x - x), open = (t % 3.2) < 0.12 ? 0.15 : 1;
  for (const s of [-1, 1]) {
    const ex = s * r * 0.36, ey = -r * 0.15;
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(ex, ey, r * 0.27, r * 0.27 * open, 0, 0, 7); ctx.fill();
    if (open > 0.5) { ctx.fillStyle = COL.ink; ctx.beginPath(); ctx.arc(ex + Math.cos(ang) * r * 0.11, ey + Math.sin(ang) * r * 0.11, r * 0.12, 0, 7); ctx.fill(); }
  }
  // worried brows when Carter is flying at them
  if (state === "fly") { ctx.strokeStyle = COL.ink; ctx.lineWidth = 2; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.15, -r * 0.5); ctx.lineTo(s * r * 0.55, -r * 0.62); ctx.stroke(); } }
  ctx.restore();
}
// Y-shaped slingshot. Everything is drawn behind Carter so his face is never covered.
function drawSlingshot(front) {
  if (front) return;
  const ax = ANCHOR.x, ay = ANCHOR.y;
  const fork = { x: ax, y: ay + 46 }, tipB = { x: ax - 24, y: ay - 14 }, tipF = { x: ax + 24, y: ay - 14 };
  const holding = carter && state === "aim";
  const cp = holding ? carter.position : { x: ax, y: ay + 6 };
  const pull = holding ? Math.min(1, Math.hypot(cp.x - ax, cp.y - ay) / MAX_PULL) : 0;
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.strokeStyle = COL.ink; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(ax, GROUND); ctx.lineTo(fork.x, fork.y); ctx.stroke();
  ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(tipB.x, tipB.y); ctx.quadraticCurveTo(ax - 20, fork.y - 6, fork.x, fork.y); ctx.quadraticCurveTo(ax + 20, fork.y - 6, tipF.x, tipF.y); ctx.stroke();
  // rubber bands thin out as they stretch
  ctx.strokeStyle = COL.band; ctx.lineWidth = 7 - pull * 3;
  const back = { x: cp.x - (holding ? CR * 0.75 : 0), y: cp.y };
  ctx.beginPath(); ctx.moveTo(tipB.x, tipB.y); ctx.lineTo(back.x, back.y); ctx.lineTo(tipF.x, tipF.y); ctx.stroke();
  ctx.fillStyle = COL.accentDark; ctx.beginPath(); ctx.roundRect(back.x - 8, back.y - 12, 12, 24, 4); ctx.fill();
}
function drawCarter() {
  if (!carter) return;
  const p = carter.position, sq = carter.plugin.squash, sp = carter.plugin.spawn;
  const v = carter.velocity, sp2 = Vector.magnitude(v);
  ctx.save(); ctx.translate(p.x, p.y);
  // stretch along the direction of travel, squash on impact, pop in when spawned
  const dir = Math.atan2(v.y, v.x), st = Math.min(0.18, sp2 / 90);
  ctx.rotate(dir); ctx.scale((1 + st - sq * 0.2) * sp, (1 - st * 0.7 + sq * 0.25) * sp); ctx.rotate(-dir);
  ctx.rotate(carter.angle);
  ctx.fillStyle = "rgba(0,0,0,0.15)"; ctx.beginPath(); ctx.arc(2, 3, CR + 2, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, CR, 0, Math.PI * 2); ctx.closePath();
  ctx.fillStyle = "#8a5a40"; ctx.fill();
  if (face.complete && face.naturalWidth) { ctx.save(); ctx.clip(); ctx.drawImage(face, 104 - 90, 134 - 90, 180, 180, -CR, -CR, CR * 2, CR * 2); ctx.restore(); }
  ctx.lineWidth = 4; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, CR, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = COL.ink; ctx.beginPath(); ctx.arc(0, 0, CR + 3, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
function drawAim() {
  if (state !== "aim" || !drag) return;
  const pull = Vector.sub(ANCHOR, carter.position);
  if (Vector.magnitude(pull) < 22) return;
  let pos = { ...carter.position }, vel = launchVelocity(pull);
  const g = engine.gravity.y * engine.gravity.scale * (1000 / 60) ** 2;
  ctx.fillStyle = COL.ink;
  for (let i = 0; i < 60; i++) {
    vel = { x: vel.x * (1 - 0.004), y: vel.y * (1 - 0.004) + g };
    pos = { x: pos.x + vel.x, y: pos.y + vel.y };
    if (pos.y > GROUND) break;
    if (i % 3 === 2) { ctx.globalAlpha = Math.max(0.1, 0.6 - i / 110); ctx.beginPath(); ctx.arc(pos.x, pos.y, 4.5 - i / 30, 0, 7); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}
function drawFx() {
  for (const f of fx) {
    const a = Math.max(0, f.life / f.max);
    if (f.kind === "dust") { ctx.globalAlpha = a * 0.55; ctx.fillStyle = COL.dust; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); }
    if (f.kind === "bit") { ctx.globalAlpha = Math.min(1, a * 1.5); ctx.fillStyle = f.color; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.fillRect(-f.r, -f.r * 0.6, f.r * 2, f.r * 1.2); ctx.restore(); }
    if (f.kind === "ring") { const k = 1 - a; ctx.globalAlpha = a; ctx.strokeStyle = f.color; ctx.lineWidth = 4 * a + 0.5; ctx.beginPath(); ctx.arc(f.x, f.y, lerp(f.r0, f.r1, 1 - (1 - k) ** 3), 0, 7); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}
function drawShots() {
  // remaining shots as little Carter faces, bottom-left
  const R = 14;
  for (let i = 0; i < SHOTS; i++) {
    const x = 26 + i * (R * 2 + 8), y = H - 26, live = i < shotsLeft + (state === "aim" ? 0 : 0);
    ctx.globalAlpha = live ? 1 : 0.25;
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.closePath(); ctx.fillStyle = "#8a5a40"; ctx.fill();
    if (face.complete && face.naturalWidth) { ctx.clip(); ctx.drawImage(face, 104 - 90, 134 - 90, 180, 180, x - R, y - R, R * 2, R * 2); }
    ctx.restore();
    ctx.lineWidth = 2.5; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function draw() {
  drawBackground();
  ctx.save();
  worldTransform();
  drawGround();
  drawSlingshot(false);
  for (const b of bodies) if (b.plugin.kind !== "bug") drawBlock(b);
  for (const b of bugs) drawBug(b);
  drawAim();
  drawCarter();
  drawSlingshot(true);
  drawFx();
  ctx.restore();
  drawShots();
}

/* ------------------------------------------------------------------ *
 * UI
 * ------------------------------------------------------------------ */
function renderLevels() {
  $("#levels").innerHTML = LEVELS.map((_, i) =>
    `<button data-l="${i}" class="${progress[i] ? "done" : ""}" aria-current="${i === level}" ${unlocked(i) ? "" : "disabled"}>${i + 1}</button>`).join("");
}
$("#levels").addEventListener("click", (e) => { const b = e.target.closest("button[data-l]"); if (b && !b.disabled) load(+b.dataset.l); });
$("#restart").onclick = () => load(level);
$("#retry").onclick = () => load(level);
$("#next").onclick = () => load(Math.min(LEVELS.length - 1, level + 1));
addEventListener("keydown", (e) => {
  if (e.key === "r" || e.key === "R") load(level);
  if ((e.key === "Enter" || e.key === " ") && !$("#end").hidden) { e.preventDefault(); (state === "won" && level < LEVELS.length - 1 ? $("#next") : $("#retry")).click(); }
});

let last = performance.now(), acc = 0;
function frame(now) {
  const real = Math.min(0.05, (now - last) / 1000); last = now;
  acc += real;
  while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; }
  draw();
  requestAnimationFrame(frame);
}

resize();
const firstOpen = LEVELS.findIndex((_, i) => !progress[i]);
load(firstOpen === -1 ? 0 : firstOpen);
requestAnimationFrame(frame);
