// Carter Jump — a minimalist platformer. Run, jump (hold for higher), wall-slide and wall-jump
// through five short levels. Stomp bugs, avoid spikes, grab chips, reach the glowing monitor.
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

const T = 40; // tile size (world units)
const TOUCH = matchMedia("(pointer: coarse)").matches;
const COL = {
  bg: "#f4f1ec", bg2: "#ece7df", far: "#e3ddd3", tile: "#24262b", tileTop: "#3a3d45", ink: "#1d1d1f", outline: "#141416",
  accent: "#ff5a4e", accentDark: "#d9443a", chip: "#14b8a6",
  skin: "#8a5a40", skinLit: "#a0694b", skinDark: "#6a4330", tee: "#222326", teeLit: "#34363b", pants: "#4b5563", pantsDark: "#374151", shoe: "#fbfbfb", sole: "#ff5a4e",
};
const face = new Image();
face.src = "carter.png";
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ------------------------------------------------------------------ *
 * Levels: # wall · ^ spikes · C chip · B bug · S start · E exit
 * ------------------------------------------------------------------ */
const LEVELS = [
  [
    "",
    "",
    "",
    "",
    "",
    "",
    ".....................CCC",
    "....................#####",
    ".............CC",
    "............####",
    ".S...C.C..................B........C......E.",
    "##########...########################...######",
  ],
  [
    "",
    "",
    "",
    "",
    "",
    "",
    "......................C",
    ".....................###",
    "...............C..........C",
    "..............###.......####.....C",
    ".S.....^^^...............^^^...####.......E.",
    "##############################################",
  ],
  [
    "################",
    "#..............#",
    "#..E....C......#",
    "#######...######",
    "#.....#...#....#",
    "#.....#.C.#....#",
    "#.....#...#....#",
    "#.....#...#....#",
    "#.....#.C.#....#",
    "#.....#...#....#",
    "#.....#...#....#",
    "#.C...........C#",
    "#.S............#",
    "################",
  ],
  [
    "",
    "",
    "",
    "",
    "",
    "",
    "..........................C",
    ".........................###",
    "..............C.....................C",
    ".............####..................###",
    ".S......B..............B....^^^.B......E.",
    "##########################################",
  ],
  [
    "",
    ".................................C.......E",
    "..............................#####...#####",
    "..............................#",
    "..............................#",
    ".........C.................C..#",
    "........###...............###.#",
    "..........................#...#",
    "....C.............C.......#...#",
    "...###....B.....#####.....#...#",
    "..........###.............#...#",
    ".S...............^^^......#...#",
    "#####...#############.....#...#^^^^^^^^^^^^^^^^",
    "################################################",
  ],
];

/* ------------------------------------------------------------------ *
 * Carter's rig (shared style with Carter Run): blended poses
 * ------------------------------------------------------------------ */
const KEYS = ["hipY", "lean", "l0", "l1", "k0", "k1", "f0", "f1", "a0", "a1", "e0", "e1", "head"];
const pose = () => Object.fromEntries(KEYS.map((k) => [k, 0]));
function runPose(p) {
  const o = pose();
  for (const i of [0, 1]) {
    const q = p + i * Math.PI, s = Math.sin(q), c = Math.cos(q);
    o["l" + i] = 0.85 * s; o["k" + i] = -(0.12 + 1.45 * Math.pow(Math.max(0, c), 1.3)); o["f" + i] = c > 0 ? 0.35 : -0.15 * s;
    o["a" + i] = -0.9 * s; o["e" + i] = 1.3 - 0.4 * s;
  }
  o.hipY = -45 + 3 * Math.cos(2 * p); o.lean = 0.18; o.head = 0.05 * Math.sin(2 * p) - 0.07;
  return o;
}
const P = {
  idle: (t) => Object.assign(pose(), { hipY: -46 + Math.sin(t * 2.2) * 0.8, lean: 0.03, l0: 0.08, l1: -0.06, k0: -0.06, k1: -0.04, f0: -0.08, f1: 0.06, a0: 0.1 + Math.sin(t * 2.2) * 0.03, a1: -0.08, e0: 0.35, e1: 0.25, head: Math.sin(t * 0.9) * 0.05 }),
  rise: () => Object.assign(pose(), { hipY: -44, lean: 0.12, l0: 1.0, l1: -0.3, k0: -1.7, k1: -0.45, f0: 0.5, f1: 0.3, a0: 1.45, a1: -0.95, e0: 1.0, e1: 1.1, head: -0.12 }),
  fall: (t) => Object.assign(pose(), { hipY: -45, lean: 0.1, l0: 0.5, l1: 0.05, k0: -0.55, k1: -0.95, f0: 0.15, f1: 0.25, a0: 1.3 + Math.sin(t * 9) * 0.25, a1: -1.2 + Math.sin(t * 9 + 1) * 0.25, e0: 0.6, e1: 0.8, head: 0.08 }),
  land: () => Object.assign(pose(), { hipY: -34, lean: 0.3, l0: 0.55, l1: -0.25, k0: -1.15, k1: -0.85, f0: -0.55, f1: 0.2, a0: 0.7, a1: -0.6, e0: 1.0, e1: 0.9, head: -0.1 }),
  wall: () => Object.assign(pose(), { hipY: -44, lean: -0.12, l0: 0.7, l1: 0.2, k0: -1.3, k1: -0.7, f0: 0.4, f1: 0.2, a0: 2.7, a1: 2.3, e0: 0.25, e1: 0.4, head: -0.2 }),
};
function seg(x1, y1, x2, y2, w, color, lit) {
  ctx.lineCap = "round";
  ctx.strokeStyle = COL.outline; ctx.lineWidth = w + 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  if (lit) { ctx.strokeStyle = lit; ctx.lineWidth = w * 0.32; const nx = -(y2 - y1), ny = x2 - x1, l = Math.hypot(nx, ny) || 1, o = w * 0.22; ctx.beginPath(); ctx.moveTo(x1 - (nx / l) * o, y1 - (ny / l) * o); ctx.lineTo(x2 - (nx / l) * o, y2 - (ny / l) * o); ctx.stroke(); }
}
const at = (x, y, a, l) => ({ x: x + Math.sin(a) * l, y: y + Math.cos(a) * l });
function leg(hx, hy, th, kn, ft, cols, u) {
  const L = 24 * u, k = at(hx, hy, th, L), a = at(k.x, k.y, th + kn, L);
  seg(hx, hy, k.x, k.y, 12.5 * u, cols[0], cols[1]); seg(k.x, k.y, a.x, a.y, 11 * u, cols[0], cols[1]);
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(-(th + kn) + ft);
  ctx.fillStyle = COL.outline; ctx.beginPath(); ctx.roundRect(-6.5 * u, -5.5 * u, 22 * u, 11.5 * u, 5.5 * u); ctx.fill();
  ctx.fillStyle = cols[2]; ctx.beginPath(); ctx.roundRect(-5 * u, -4 * u, 19 * u, 8.5 * u, 4.2 * u); ctx.fill();
  ctx.fillStyle = COL.sole; ctx.fillRect(-4.5 * u, 2.6 * u, 18 * u, 1.9 * u);
  ctx.restore();
}
function arm(sx, sy, sh, el, cols, u) {
  const A = 17 * u, e = at(sx, sy, sh, A), h = at(e.x, e.y, sh + el, A - u);
  seg(sx, sy, e.x, e.y, 9.5 * u, cols[0], cols[1]); seg(e.x, e.y, h.x, h.y, 8.5 * u, cols[0], cols[1]);
  const m = at(sx, sy, sh, A * 0.48); seg(sx, sy, m.x, m.y, 12.5 * u, COL.tee, COL.teeLit);
  ctx.fillStyle = COL.outline; ctx.beginPath(); ctx.arc(h.x, h.y, 5.8 * u, 0, 7); ctx.fill();
  ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.arc(h.x, h.y, 4.4 * u, 0, 7); ctx.fill();
}
function drawCarter(r, x, footY, facing, squash, rot, alpha = 1) {
  const u = 0.82;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, footY); ctx.rotate(rot); ctx.scale(facing * (1 + squash * 0.7), 1 - squash);
  const hipY = r.hipY * u, Tt = 34 * u;
  const shX = Math.sin(r.lean) * Tt, shY = hipY - Math.cos(r.lean) * Tt;
  arm(shX, shY + 4 * u, r.a1, r.e1, [COL.skinDark, null], u);
  leg(0, hipY, r.l1, r.k1, r.f1, [COL.pantsDark, null, "#d6d6d6"], u);
  const px = Math.cos(r.lean), py = Math.sin(r.lean), hw = 11.5 * u, sw = 13.5 * u;
  ctx.beginPath();
  ctx.moveTo(-px * hw, hipY - py * hw + 2 * u); ctx.lineTo(shX - px * sw, shY - py * sw + 3 * u);
  ctx.quadraticCurveTo(shX, shY - 2 * u, shX + px * sw, shY + py * sw + 3 * u); ctx.lineTo(px * hw, hipY + py * hw + 2 * u);
  ctx.quadraticCurveTo(0, hipY + 6 * u, -px * hw, hipY - py * hw + 2 * u); ctx.closePath();
  ctx.lineWidth = 3; ctx.strokeStyle = COL.outline; ctx.lineJoin = "round"; ctx.stroke(); ctx.fillStyle = COL.tee; ctx.fill();
  leg(0, hipY, r.l0, r.k0, r.f0, [COL.pants, "rgba(255,255,255,0.12)", COL.shoe], u);
  const hx = shX + Math.sin(r.lean + r.head) * 23 * u, hy = shY - Math.cos(r.lean + r.head) * 23 * u, R = 25 * u;
  seg(shX, shY, hx, hy + R * 0.6, 9 * u, COL.skin, null);
  ctx.save(); ctx.translate(hx, hy); ctx.scale(facing, 1);         // keep the photo un-mirrored
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.closePath(); ctx.fillStyle = COL.skin; ctx.fill();
  if (face.complete && face.naturalWidth) { ctx.save(); ctx.clip(); ctx.drawImage(face, 104 - 90, 134 - 90, 180, 180, -R, -R, R * 2, R * 2); ctx.restore(); }
  ctx.lineWidth = 3.5; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.strokeStyle = COL.outline; ctx.beginPath(); ctx.arc(0, 0, R + 2.4, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  arm(shX, shY + 4 * u, r.a0, r.e0, [COL.skin, COL.skinLit], u);
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * State
 * ------------------------------------------------------------------ */
let progress = {};
try { progress = JSON.parse(localStorage.getItem("carter-jump") || "{}"); } catch {}
const save = () => { try { localStorage.setItem("carter-jump", JSON.stringify(progress)); } catch {} };
const unlocked = (i) => i === 0 || progress[i - 1] != null;

let state = "menu", level = 0, map, cols, rows, pl, rig, bugs, chips, exit, start, fx, cam, time, levelT, deaths, winT, chipTotal, t;
function load(i) {
  level = i;
  const L = LEVELS[i];
  rows = L.length; cols = Math.max(...L.map((r) => r.length));
  map = L.map((r) => r.padEnd(cols, ".").split(""));
  bugs = []; chips = []; fx = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const c = map[y][x], cx = x * T + T / 2, by = (y + 1) * T;
    if (c === "S") { start = { x: cx, y: by }; map[y][x] = "."; }
    if (c === "E") { exit = { x: cx, y: by }; map[y][x] = "."; }
    if (c === "C") { chips.push({ x: cx, y: by - T / 2, t: rand(0, 6) }); map[y][x] = "."; }
    if (c === "B") { bugs.push({ x: cx, y: by, vx: -55, t: rand(0, 6), dead: false, squash: 0 }); map[y][x] = "."; }
  }
  chipTotal = chips.length;
  levelT = 0; deaths = 0; winT = 0; time = 0;
  spawn();
  cam = { x: pl.x, y: pl.y - 80 };
  renderLevels();
}
function spawn() {
  pl = { x: start.x, y: start.y, vx: 0, vy: 0, w: 26, h: 66, ground: false, coyote: 0, buffer: 0, wall: 0, wallLock: 0, facing: 1, phase: 0, land: 0, squash: 0, dead: false, deadT: 0, rot: 0, dustT: 0 };
  rig = P.idle(0);
}
const solid = (tx, ty) => tx < 0 || tx >= cols || (ty >= 0 && ty < rows && map[ty][tx] === "#");
const spikeAt = (tx, ty) => ty >= 0 && ty < rows && tx >= 0 && tx < cols && map[ty][tx] === "^";

/* ------------------------------------------------------------------ *
 * Input
 * ------------------------------------------------------------------ */
const input = { left: false, right: false, jump: false };
let jumpPressed = false;
const keyMap = { arrowleft: "left", a: "left", arrowright: "right", d: "right", arrowup: "jump", w: "jump", " ": "jump", z: "jump" };
addEventListener("keydown", (e) => {
  const k = keyMap[e.key.toLowerCase()];
  if (k) { e.preventDefault(); if (k === "jump" && !input.jump) jumpPressed = true; input[k] = true; }
  if (e.key === "Enter" && state === "menu") begin();
  if (e.key.toLowerCase() === "r" && state === "play") die(true);
});
addEventListener("keyup", (e) => { const k = keyMap[e.key.toLowerCase()]; if (k) input[k] = false; });
addEventListener("blur", () => { input.left = input.right = input.jump = false; });
for (const b of document.querySelectorAll(".pad button")) {
  const k = b.dataset.k;
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); if (k === "jump" && !input.jump) jumpPressed = true; input[k] = true; b.classList.add("on"); try { b.setPointerCapture(e.pointerId); } catch {} });
  const off = () => { input[k] = false; b.classList.remove("on"); };
  b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off);
}
$("#go").onclick = () => begin();
function begin() { state = "play"; $("#ui").classList.add("hide"); }

/* ------------------------------------------------------------------ *
 * Update
 * ------------------------------------------------------------------ */
function update(dt) {
  time += dt;
  for (const c of chips) c.t += dt;
  if (state !== "play") { animateRig(dt); updateFx(dt); return; }
  if (winT > 0) { winT += dt; animateRig(dt); updateFx(dt); if (winT > 1.3) nextLevel(); return; }
  levelT += dt;
  if (pl.dead) {
    pl.deadT += dt; pl.vy += 1800 * dt; pl.y += pl.vy * dt; pl.rot += dt * 8;
    animateRig(dt); updateFx(dt);
    if (pl.deadT > 0.9) { deaths++; spawn(); }
    return;
  }

  // horizontal control
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const accel = pl.ground ? 2600 : 1500, maxV = 270;
  if (pl.wallLock > 0) pl.wallLock -= dt;
  else if (dir) { pl.vx = clamp(pl.vx + dir * accel * dt, -maxV, maxV); pl.facing = dir; }
  else pl.vx *= Math.exp(-dt * (pl.ground ? 16 : 3));

  // jumping: coyote time, jump buffer, variable height, wall jumps
  pl.coyote = pl.ground ? 0.1 : Math.max(0, pl.coyote - dt);
  pl.buffer = jumpPressed ? 0.12 : Math.max(0, pl.buffer - dt);
  jumpPressed = false;
  if (pl.buffer > 0 && pl.coyote > 0) { pl.vy = -640; pl.coyote = 0; pl.buffer = 0; pl.squash = -0.16; dust(pl.x, pl.y, 6); }
  else if (pl.buffer > 0 && pl.wall && !pl.ground) {
    pl.vy = -600; pl.vx = -pl.wall * 300; pl.facing = -pl.wall; pl.wallLock = 0.16; pl.buffer = 0;
    dust(pl.x + pl.wall * pl.w / 2, pl.y - 30, 6);
  }
  if (!input.jump && pl.vy < -260) pl.vy = -260;

  pl.vy += 1800 * dt;
  if (pl.wall && pl.vy > 110 && !pl.ground) { pl.vy = 110; pl.dustT -= dt; if (pl.dustT <= 0) { pl.dustT = 0.06; dust(pl.x + pl.wall * pl.w / 2, pl.y - 50, 1); } }
  pl.vy = Math.min(pl.vy, 900);

  // move & collide per axis
  const wasGround = pl.ground;
  pl.x += pl.vx * dt;
  collideX();
  pl.y += pl.vy * dt;
  pl.ground = false;
  collideY();
  if (pl.ground && !wasGround && pl.vy >= 0) { pl.land = 1; pl.squash = 0.18; dust(pl.x, pl.y, 8); }
  // wall contact (for slides / jumps)
  pl.wall = 0;
  if (!pl.ground) {
    const ty0 = Math.floor((pl.y - pl.h + 6) / T), ty1 = Math.floor((pl.y - 6) / T);
    for (const s of [-1, 1]) {
      const tx = Math.floor((pl.x + s * (pl.w / 2 + 2)) / T);
      for (let ty = ty0; ty <= ty1; ty++) if (solid(tx, ty) && tx >= 0 && tx < cols && (dir === s || pl.wall === s)) pl.wall = s;
    }
  }

  // hazards
  const x0 = Math.floor((pl.x - pl.w / 2 + 3) / T), x1 = Math.floor((pl.x + pl.w / 2 - 3) / T);
  const y0 = Math.floor((pl.y - pl.h) / T), y1 = Math.floor((pl.y - 1) / T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (spikeAt(tx, ty) && pl.y > ty * T + T * 0.55) return die();
  if (pl.y > rows * T + 200) return die();

  // bugs
  for (const b of bugs) {
    b.t += dt;
    if (b.dead) { b.squash = Math.min(1, b.squash + dt * 6); continue; }
    const ahead = Math.floor((b.x + Math.sign(b.vx) * 18) / T), foot = Math.floor(b.y / T), mid = Math.floor((b.y - 10) / T);
    if (solid(ahead, mid) || !solid(ahead, foot) || spikeAt(ahead, mid)) b.vx *= -1;
    b.x += b.vx * dt;
    if (Math.abs(b.x - pl.x) < 30 && pl.y > b.y - 26 && pl.y - pl.h < b.y) {
      if (pl.vy > 50 && pl.y < b.y - 10) { b.dead = true; pl.vy = -520; burst(b.x, b.y - 12, COL.accent, 16); ring(b.x, b.y - 12, COL.accent, 36); }
      else return die();
    }
  }
  // chips & exit
  for (const c of chips) if (!c.got && Math.abs(c.x - pl.x) < 24 && c.y > pl.y - pl.h - 10 && c.y < pl.y + 6) { c.got = true; sparkle(c.x, c.y); ring(c.x, c.y, COL.chip, 22); }
  chips = chips.filter((c) => !c.got);
  if (Math.abs(exit.x - pl.x) < 26 && Math.abs(exit.y - pl.y) < 30) win();

  // running animation & dust
  if (pl.ground) pl.phase += dt * Math.abs(pl.vx) / 34;
  if (pl.ground && Math.abs(pl.vx) > 120) { pl.dustT -= dt; if (pl.dustT <= 0) { pl.dustT = 0.14; dust(pl.x - pl.facing * 10, pl.y, 1); } }
  animateRig(dt);
  updateFx(dt);
}
function collideX() {
  const y0 = Math.floor((pl.y - pl.h + 1) / T), y1 = Math.floor((pl.y - 1) / T);
  if (pl.vx > 0) { const tx = Math.floor((pl.x + pl.w / 2) / T); for (let ty = y0; ty <= y1; ty++) if (solid(tx, ty)) { pl.x = tx * T - pl.w / 2 - 0.01; pl.vx = 0; break; } }
  if (pl.vx < 0) { const tx = Math.floor((pl.x - pl.w / 2) / T); for (let ty = y0; ty <= y1; ty++) if (solid(tx, ty)) { pl.x = (tx + 1) * T + pl.w / 2 + 0.01; pl.vx = 0; break; } }
}
function collideY() {
  const x0 = Math.floor((pl.x - pl.w / 2 + 1) / T), x1 = Math.floor((pl.x + pl.w / 2 - 1) / T);
  if (pl.vy >= 0) { const ty = Math.floor(pl.y / T); for (let tx = x0; tx <= x1; tx++) if (solid(tx, ty) && ty >= 0) { pl.y = ty * T; pl.vy = 0; pl.ground = true; break; } }
  else { const ty = Math.floor((pl.y - pl.h) / T); for (let tx = x0; tx <= x1; tx++) if (solid(tx, ty) && ty >= 0) { pl.y = (ty + 1) * T + pl.h; pl.vy = 0; break; } }
}
function animateRig(dt) {
  let target;
  if (pl.dead) target = P.fall(time);
  else if (winT > 0) target = P.idle(time);
  else if (state !== "play") target = P.idle(time);
  else if (pl.wall && !pl.ground) target = P.wall();
  else if (!pl.ground) target = pl.vy < 60 ? P.rise() : P.fall(time);
  else if (Math.abs(pl.vx) > 30) { target = runPose(pl.phase); const k = Math.min(1, Math.abs(pl.vx) / 200); for (const key of KEYS) target[key] = lerp(P.idle(time)[key], target[key], k); }
  else target = P.idle(time);
  if (pl.land > 0 && pl.ground) { const l = P.land(); for (const key of KEYS) target[key] = lerp(target[key], l[key], pl.land); }
  const k = 1 - Math.exp(-dt * (pl.ground ? 22 : 14));
  for (const key of KEYS) rig[key] = lerp(rig[key], target[key], k);
  pl.land = Math.max(0, pl.land - dt * 5);
  pl.squash *= Math.exp(-dt * 12);
}
function die(silent) {
  if (pl.dead) return;
  pl.dead = true; pl.deadT = 0; pl.vy = -520;
  if (!silent) { burst(pl.x, pl.y - 40, COL.ink, 18); ring(pl.x, pl.y - 40, COL.accent, 44); shake = 0.3; }
}
function win() {
  winT = 0.0001;
  const got = chipTotal - chips.length;
  const prev = progress[level];
  const rec = { time: +levelT.toFixed(2), chips: got, total: chipTotal };
  if (!prev || rec.time < prev.time || rec.chips > prev.chips) progress[level] = { time: Math.min(rec.time, prev?.time ?? Infinity), chips: Math.max(rec.chips, prev?.chips ?? 0), total: chipTotal };
  save();
  for (let i = 0; i < 4; i++) setTimeout(() => burst(exit.x + rand(-30, 30), exit.y - 50 + rand(-20, 20), [COL.chip, COL.accent, "#ffb020"][i % 3], 14), i * 120);
  renderLevels();
}
function nextLevel() {
  if (level < LEVELS.length - 1) load(level + 1);
  else {
    state = "menu";
    $("#big").textContent = "🏆"; $("#sub").textContent = "all levels cleared"; $("#go").textContent = "↻";
    $("#ui").classList.remove("hide");
    load(0);
  }
}

/* ---------- effects ---------- */
let shake = 0;
function dust(x, y, n) { for (let i = 0; i < n; i++) fx.push({ k: "dust", x: x + rand(-6, 6), y: y - rand(0, 4), vx: rand(-90, 90), vy: -rand(10, 60), r: rand(3, 6), g: rand(10, 22), life: rand(0.3, 0.55), max: 0.55 }); }
function burst(x, y, color, n) { for (let i = 0; i < n; i++) { const a = rand(0, 7), v = rand(140, 400); fx.push({ k: "bit", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 150, color, r: rand(2, 4.5), rot: rand(0, 6), vr: rand(-12, 12), life: rand(0.45, 0.85), max: 0.85 }); } }
function sparkle(x, y) { for (let i = 0; i < 10; i++) { const a = (i / 10) * 7; fx.push({ k: "star", x, y, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, color: COL.chip, r: 2.4, life: 0.38, max: 0.38 }); } }
function ring(x, y, color, r) { fx.push({ k: "ring", x, y, color, r0: 4, r1: r, life: 0.35, max: 0.35 }); }
function updateFx(dt) {
  for (const f of fx) {
    f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.k === "dust") { f.vx *= 0.92; f.vy *= 0.92; f.r += f.g * dt; }
    if (f.k === "bit") { f.vy += 900 * dt; f.rot += f.vr * dt; }
    if (f.k === "star") { f.vx *= 0.9; f.vy *= 0.9; }
  }
  fx = fx.filter((f) => f.life > 0);
  shake = Math.max(0, shake - dt);
}

/* ------------------------------------------------------------------ *
 * Drawing
 * ------------------------------------------------------------------ */
function draw(dt) {
  const z = Math.min(H / (11 * T), W / (9 * T)) * 0.98;
  // camera follows with look-ahead, clamped to the level
  const tx = pl.x + pl.vx * 0.25, ty = pl.y - 90;
  cam.x = lerp(cam.x, tx, 1 - Math.exp(-dt * 6)); cam.y = lerp(cam.y, ty, 1 - Math.exp(-dt * 5));
  const halfW = W / 2 / z, halfH = H / 2 / z;
  const cx = cols * T < halfW * 2 ? (cols * T) / 2 : clamp(cam.x, halfW, cols * T - halfW);
  // on touch screens keep the action above the on-screen buttons
  const padLift = TOUCH ? 130 / z : 0;
  const cy = rows * T < halfH * 2 - padLift ? (rows * T) / 2 + (halfH * 2 - rows * T) * (TOUCH ? 0.2 : -0.3) : clamp(cam.y + padLift * 0.5, halfH, rows * T - halfH + padLift);

  const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, COL.bg); sky.addColorStop(1, COL.bg2);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // distant skyline parallax
  ctx.fillStyle = COL.far;
  for (let i = -2; i < 20; i++) {
    const r = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, w = (60 + r * 70) * z, h = (120 + r * 200) * z;
    const x = W / 2 + (i * 200 - cx * 0.3) * z;
    ctx.beginPath(); ctx.roundRect(x, H * 0.9 - h + (cy - rows * T / 2) * -0.15 * z, w, h + 400, 6); ctx.fill();
  }
  ctx.save();
  if (shake > 0) ctx.translate(rand(-8, 8) * shake, rand(-8, 8) * shake);
  ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-cx, -cy);

  // tiles
  const vx0 = Math.max(0, Math.floor((cx - halfW) / T) - 1), vx1 = Math.min(cols - 1, Math.ceil((cx + halfW) / T) + 1);
  const vy0 = Math.max(0, Math.floor((cy - halfH) / T) - 1), vy1 = Math.min(rows - 1, Math.ceil((cy + halfH) / T) + 1);
  for (let y = vy0; y <= vy1; y++) for (let x = vx0; x <= vx1; x++) {
    const c = map[y][x], px = x * T, py = y * T;
    if (c === "#") {
      ctx.fillStyle = COL.tile; ctx.fillRect(px, py, T + 0.5, T + 0.5);
      if (y === 0 || map[y - 1][x] !== "#") { ctx.fillStyle = COL.tileTop; ctx.fillRect(px, py, T + 0.5, 5); }
    } else if (c === "^") {
      ctx.fillStyle = COL.accent;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(px + i * (T / 3), py + T); ctx.lineTo(px + i * (T / 3) + T / 6, py + T * 0.45); ctx.lineTo(px + (i + 1) * (T / 3), py + T); ctx.fill(); }
    }
  }
  // exit: a glowing monitor
  const gl = 0.5 + Math.sin(time * 3) * 0.2;
  ctx.fillStyle = `rgba(20,184,166,${0.18 * gl})`; ctx.beginPath(); ctx.arc(exit.x, exit.y - 36, 46, 0, 7); ctx.fill();
  ctx.fillStyle = COL.ink; ctx.fillRect(exit.x - 4, exit.y - 16, 8, 16); ctx.fillRect(exit.x - 14, exit.y - 4, 28, 4);
  ctx.beginPath(); ctx.roundRect(exit.x - 28, exit.y - 62, 56, 46, 6); ctx.fill();
  ctx.fillStyle = COL.chip; ctx.globalAlpha = 0.6 + gl * 0.4; ctx.beginPath(); ctx.roundRect(exit.x - 23, exit.y - 57, 46, 36, 3); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = "#fff"; ctx.font = "800 22px system-ui"; ctx.textAlign = "center"; ctx.fillText("→", exit.x, exit.y - 31);
  // chips
  for (const c of chips) {
    const y = c.y + Math.sin(c.t * 3) * 3, s = Math.cos(c.t * 4);
    ctx.fillStyle = "rgba(20,184,166,0.15)"; ctx.beginPath(); ctx.arc(c.x, y, 12, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(c.x, y); ctx.scale(Math.max(0.18, Math.abs(s)), 1);
    ctx.fillStyle = COL.chip; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, 0); ctx.lineTo(0, 9); ctx.lineTo(-7, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // bugs
  for (const b of bugs) {
    const sq = b.squash, hop = b.dead ? 0 : Math.abs(Math.sin(b.t * 9)) * 3, w = 34 * (1 + sq * 0.5), h = 22 * (1 - sq * 0.78), y = b.y - h - hop, f = Math.sign(b.vx);
    if (b.dead && sq >= 1 && b.t > 2) continue;
    ctx.strokeStyle = COL.ink; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    if (!b.dead) for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const lx = b.x + (i - 1) * 9, st = Math.sin(b.t * 18 + i * 2 + (s > 0 ? Math.PI : 0)) * 5; ctx.beginPath(); ctx.moveTo(lx, y + h * 0.6); ctx.lineTo(lx + st, b.y); ctx.stroke(); }
    ctx.fillStyle = COL.accent; ctx.beginPath(); ctx.ellipse(b.x, y + h / 2, w / 2, h / 2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = COL.accentDark; ctx.beginPath(); ctx.ellipse(b.x - f * 3, y + h * 0.62, w * 0.36, h * 0.3, 0, 0, 7); ctx.fill();
    if (!b.dead) for (const s of [-1, 1]) {
      const ex = b.x + f * 9 + s * 5, ey = y + h * 0.35;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex, ey, 4.4, 0, 7); ctx.fill();
      ctx.fillStyle = COL.ink; ctx.beginPath(); ctx.arc(ex + f * 1.6, ey + 0.5, 2.1, 0, 7); ctx.fill();
    }
  }
  // Carter
  if (!pl.dead) { ctx.fillStyle = "rgba(0,0,0,0.12)"; ctx.beginPath(); ctx.ellipse(pl.x, groundBelow(), 18, 4, 0, 0, 7); ctx.fill(); }
  const fade = pl.dead ? Math.max(0, 1 - pl.deadT / 0.9) : 1;
  drawCarter(rig, pl.x, pl.y, pl.facing, pl.squash, pl.dead ? pl.rot : 0, fade);
  // particles
  for (const f of fx) {
    const a = Math.max(0, f.life / f.max);
    if (f.k === "dust") { ctx.globalAlpha = a * 0.55; ctx.fillStyle = "#cbc3b7"; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); }
    if (f.k === "bit") { ctx.globalAlpha = Math.min(1, a * 1.5); ctx.fillStyle = f.color; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.fillRect(-f.r, -f.r * 0.6, f.r * 2, f.r * 1.2); ctx.restore(); }
    if (f.k === "star") { ctx.globalAlpha = a; ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * a + 0.5, 0, 7); ctx.fill(); }
    if (f.k === "ring") { const kk = 1 - a; ctx.globalAlpha = a; ctx.strokeStyle = f.color; ctx.lineWidth = 3 * a + 0.5; ctx.beginPath(); ctx.arc(f.x, f.y, lerp(f.r0, f.r1, 1 - (1 - kk) ** 3), 0, 7); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // HUD
  if (state === "play") {
    const hy = W < 520 ? 74 : 34;                     // below the level dots on narrow screens
    ctx.textAlign = "center"; ctx.fillStyle = COL.ink; ctx.font = "800 22px system-ui, sans-serif";
    ctx.fillText(`${level + 1}`, W / 2, hy);
    ctx.font = "700 13px system-ui, sans-serif"; ctx.fillStyle = COL.chip;
    ctx.fillText(`◆ ${chipTotal - chips.length}/${chipTotal}`, W / 2, hy + 20);
    if (winT > 0) { ctx.globalAlpha = Math.min(1, winT * 3); ctx.fillStyle = COL.ink; ctx.font = "800 54px system-ui"; ctx.fillText("✓", W / 2, H * 0.4); ctx.font = "700 15px system-ui"; ctx.fillStyle = "#8a857c"; ctx.fillText(`${levelT.toFixed(1)}s`, W / 2, H * 0.4 + 26); ctx.globalAlpha = 1; }
  }
}
function groundBelow() {
  const tx = Math.floor(pl.x / T);
  for (let ty = Math.floor(pl.y / T); ty < rows; ty++) if (solid(tx, ty)) return ty * T;
  return pl.y;
}

function renderLevels() {
  $("#levels").innerHTML = LEVELS.map((_, i) => `<button data-l="${i}" class="${progress[i] ? "done" : ""}" aria-current="${i === level}" ${unlocked(i) ? "" : "disabled"} title="${progress[i] ? progress[i].time + "s · ◆ " + progress[i].chips + "/" + progress[i].total : ""}">${i + 1}</button>`).join("");
}
$("#levels").addEventListener("click", (e) => { const b = e.target.closest("button[data-l]"); if (b && !b.disabled) { load(+b.dataset.l); begin(); } });

let last = performance.now(), acc = 0;
function frame(now) {
  const real = Math.min(0.05, (now - last) / 1000); last = now;
  acc += real;
  while (acc >= 1 / 120) { update(1 / 120); acc -= 1 / 120; }
  draw(real);
  requestAnimationFrame(frame);
}
resize();
load(0);
requestAnimationFrame(frame);
