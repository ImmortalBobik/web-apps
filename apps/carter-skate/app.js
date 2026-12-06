// Carter Skate — side-view skateboarding across endless rooftops. Hold to crouch, release to
// ollie, hold in the air to backflip; the board has to meet the ground level to land. Grind
// rails, clear gaps, hop the PC towers. One input, lots of feel.
const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const $ = (s) => document.querySelector(s);

let W = 0, H = 0, DPR = 1;
function resize() {
  const r = canvas.getBoundingClientRect();
  DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
  canvas.width = W * DPR; canvas.height = H * DPR;
}
new ResizeObserver(resize).observe(canvas);

const COL = {
  sky0: "#f6efe6", sky1: "#f2d9c4", sun: "#ffb27a", far: "#e7d2c3", mid: "#d9bfae",
  ground: "#2b2d33", groundTop: "#5b606c", edge: "#8d93a0", ink: "#1d1d1f", outline: "#141416",
  skin: "#8a5a40", skinLit: "#a0694b", skinDark: "#6a4330", tee: "#222326", teeLit: "#34363b",
  pants: "#4b5563", pantsDark: "#374151", shoe: "#fbfbfb", sole: "#ff5a4e", deck: "#ff5a4e", rail: "#c9ced6",
};
const face = new Image();
face.src = "carter.png";
const lerp = (a, b, k) => a + (b - a) * k;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

/* ------------------------------------------------------------------ *
 * Terrain: a polyline of rooftops. A point flagged `lip` launches a grounded rider;
 * a point flagged `pit` means the span to the next point is a gap.
 * ------------------------------------------------------------------ */
const G = 1500, U = 1.5;
let pts, rails, crates, gx, gy;
function P(x, y, f) { pts.push({ x, y, ...f }); gx = x; gy = y; }
const flat = (len) => P(gx + len, gy);
function slope(len, drop) { const x0 = gx, y0 = gy; for (let i = 1; i <= 10; i++) { const t = i / 10; P(x0 + len * t, y0 + (drop * (1 - Math.cos(Math.PI * t))) / 2); } }
function kicker(len, h) { const x0 = gx, y0 = gy; for (let i = 1; i <= 7; i++) { const t = i / 7; P(x0 + len * t, y0 - h * t * t); } pts[pts.length - 1].lip = true; }
function gap(w, dy) { const l = pts[pts.length - 1]; l.pit = true; l.lip = true; P(gx + w, gy + dy); }

function piece() {
  const d = Math.min(1, gx / 30000), r = Math.random();
  if (r < 0.2) { flat(rand(180, 260)); kicker(150, rand(48, 60)); gap(rand(150, 230) + d * 120, rand(170, 320)); slope(rand(260, 340), rand(80, 140)); flat(rand(220, 300)); }
  else if (r < 0.37) { flat(rand(240, 340)); gap(rand(110, 180) + d * 90, rand(-10, 90)); flat(rand(300, 380)); }
  else if (r < 0.53) { const x0 = gx; flat(rand(700, 820)); const a = x0 + rand(170, 230); rails.push({ x0: a, x1: a + rand(240, 380) + d * 120, y: gy - 38 }); }
  else if (r < 0.69) { const x0 = gx, n = Math.random() < 0.35 + d * 0.45 ? 2 : 1; flat(n === 2 ? 760 : 540); for (let i = 0; i < n; i++) crates.push({ x: x0 + 220 + i * rand(250, 310), w: 40, h: rand(42, 54), y: gy }); }
  else if (r < 0.85) { slope(rand(450, 700), rand(170, 330)); flat(rand(180, 260)); }
  else { flat(rand(160, 220)); kicker(140, 52); P(gx + 3, gy + 52 + rand(200, 340)); slope(280, 100); flat(280); }
}
function newWorld() {
  pts = []; rails = []; crates = []; gx = 0; gy = 0;
  P(-1200, 0); P(900, 0); slope(500, 140); flat(300);
}
function segI(x) { let lo = 0, hi = pts.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (pts[m].x <= x) lo = m; else hi = m - 1; } return lo; }
function ground(x) {
  const i = segI(x), a = pts[i], b = pts[i + 1];
  const t = clamp((x - a.x) / (b.x - a.x), 0, 1);
  return { i, y: a.y + (b.y - a.y) * t, ang: Math.atan2(b.y - a.y, b.x - a.x), pit: !!a.pit, rim: Math.max(a.y, b.y) };
}

/* ------------------------------------------------------------------ *
 * Game state
 * ------------------------------------------------------------------ */
let state = "menu", pl, score, trick, fx, camX = 0, camY = 0, holding = false, crash, best = 0, shake = 0;
try { best = +localStorage.getItem("carter-skate-best") || 0; } catch {}

function reset() {
  newWorld();
  pl = { x: 0, y: 0, vx: 0, vy: 0, ang: 0, av: 0, mode: "ground", rail: null, airRot: 0, airT: 0, charge: 0, land: 0, grindT: 0 };
  score = 0; trick = 0; fx = []; crash = null; holding = false;
  camX = -W * 0.28 / zoom(); camY = -viewH() * 0.6;
}
function start() {
  reset(); pl.vx = 430; state = "play";
  $("#ui").classList.add("hide");
}
const zoom = () => clamp(Math.min(W / 820, H / 540), 0.6, 1.2);
const viewH = () => H / zoom();

/* ---------- input ---------- */
function press() { if (state !== "play" || holding) return; holding = true; }
function release() {
  if (!holding) return; holding = false;
  if (state !== "play" || crash) return;
  if (pl.mode === "ground" || pl.mode === "rail") {
    const base = pl.mode === "ground" ? pl.vx * Math.tan(pl.ang) : 0;
    pl.vy = Math.min(base, 0) - (400 + 280 * pl.charge);
    if (pl.mode === "rail") endGrind();
    pl.mode = "air"; pl.airRot = 0; pl.airT = 0; pl.y -= 1;
    puff(pl.x, pl.y, 5);
  }
  pl.charge = 0;
}
const isKey = (e) => e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW";
addEventListener("keydown", (e) => {
  if (isKey(e)) { e.preventDefault(); if (state !== "play") { if (!e.repeat && state !== "crashing") start(); } else if (!e.repeat) press(); }
});
addEventListener("keyup", (e) => { if (isKey(e)) release(); });
$("#wrap").addEventListener("pointerdown", (e) => { if (e.target.closest("button,a")) return; press(); });
addEventListener("pointerup", release);
addEventListener("pointercancel", release);
addEventListener("blur", release);
$("#go").onclick = start;

/* ---------- physics ---------- */
function award(pts, text, x, y) {
  trick += pts;
  fx.push({ k: "txt", x, y: y - 150, text, life: 1.1, max: 1.1 });
}
function endGrind() {
  if (pl.grindT > 0.15) { const p = Math.round(pl.grindT * 500 / 10) * 10; award(p, `+${p}`, pl.x, pl.y); }
  pl.grindT = 0; pl.rail = null;
}
function land(g, diff) {
  const flips = Math.round(-pl.airRot / (2 * Math.PI));
  pl.mode = "ground"; pl.y = g.y; pl.ang = g.ang; pl.av = 0; pl.vy = 0;
  pl.land = Math.min(1, pl.airT * 1.4);
  puff(pl.x, pl.y, 6 + Math.round(pl.land * 8));
  if (flips >= 1) {
    const clean = Math.abs(diff) < 0.16;
    const p = [0, 1000, 3000, 6000, 10000][Math.min(flips, 4)] * (clean ? 1.5 : 1);
    award(p, `${"↺".repeat(flips)} +${p.toLocaleString()}`, pl.x, pl.y);
    ring(pl.x, pl.y - 60, clean ? "#14b8a6" : "#ffb020");
    shake = 0.15;
  } else if (pl.airT > 1.1) award(250, "+250", pl.x, pl.y);
}
function doCrash(kind) {
  if (crash) return;
  state = "crashing";
  crash = {
    t: 0, kind,
    body: { x: pl.x, y: pl.y, vx: pl.vx * 0.75, vy: Math.min(pl.vy, 0) - 260, ang: pl.ang, av: rand(-9, -5) },
    board: { x: pl.x, y: pl.y, vx: pl.vx * 1.05, vy: -320, ang: pl.ang, av: rand(10, 16) },
  };
  shake = 0.35; holding = false;
  puff(pl.x, pl.y, 14);
}
function obstacles() {
  for (const c of crates) if (pl.x + 22 > c.x && pl.x - 22 < c.x + c.w && pl.y > c.y - c.h + 4 && pl.y < c.y + 10) return doCrash("crate");
  if (pl.mode !== "rail") for (const r of rails) if (pl.x + 20 > r.x0 && pl.x - 20 < r.x1 && pl.y > r.y + 5 && pl.y < r.y + 60) return doCrash("rail");
}
function step(dt) {
  const base = 430 + Math.min(190, pl.x / 140);
  if (pl.mode === "ground") {
    const g0 = ground(pl.x);
    if (holding) pl.charge = Math.min(1, pl.charge + dt / 0.3);
    pl.vx += 1100 * Math.sin(g0.ang) * dt + (base - pl.vx) * 0.4 * dt;
    pl.vx = clamp(pl.vx, 260, 900);
    const nx = pl.x + pl.vx * dt, g1 = ground(nx);
    let launch = g1.pit;
    for (let k = g0.i + 1; k <= g1.i; k++) if (pts[k].lip) launch = true;
    pl.x = nx;
    if (launch) { pl.mode = "air"; pl.vy = pl.vx * Math.tan(g0.ang); pl.airRot = 0; pl.airT = 0; pl.y += pl.vy * dt; }
    else { pl.y = g1.y; pl.ang = lerp(pl.ang, g1.ang, 1 - Math.exp(-dt * 30)); pl.vy = pl.vx * Math.tan(g1.ang); }
    if (pl.vx > 560 && Math.random() < dt * 30) fx.push({ k: "dust", x: pl.x - 20, y: pl.y - 2, vx: -rand(20, 80), vy: -rand(10, 60), r: rand(2, 5), life: 0.4, max: 0.4 });
  } else if (pl.mode === "rail") {
    if (holding) pl.charge = Math.min(1, pl.charge + dt / 0.3);
    pl.x += pl.vx * dt; pl.y = pl.rail.y; pl.ang = lerp(pl.ang, 0, 1 - Math.exp(-dt * 20)); pl.grindT += dt;
    if (Math.random() < dt * 60) fx.push({ k: "spark", x: pl.x + rand(-18, 18), y: pl.y, vx: -rand(60, 260), vy: -rand(40, 220), life: 0.35, max: 0.35 });
    if (pl.x > pl.rail.x1) { endGrind(); pl.mode = "air"; pl.vy = 0; pl.airRot = 0; pl.airT = 0; }
  } else {
    const py = pl.y;
    pl.vy += G * dt; pl.x += pl.vx * dt; pl.y += pl.vy * dt; pl.airT += dt;
    if (holding) pl.av = lerp(pl.av, -9, 1 - Math.exp(-dt * 14));
    else {
      pl.av *= Math.exp(-dt * 10);
      const target = clamp(Math.atan2(pl.vy, pl.vx), -0.6, 0.6) * 0.6, d = wrap(target - pl.ang);
      if (Math.abs(d) < 1.3) pl.ang += d * (1 - Math.exp(-dt * 3));
    }
    pl.ang += pl.av * dt; pl.airRot += pl.av * dt;
    for (const r of rails) {
      if (pl.vy > 0 && pl.x > r.x0 && pl.x < r.x1 && py <= r.y + 1 && pl.y >= r.y && Math.abs(wrap(pl.ang)) < 0.6) {
        land({ y: r.y, ang: 0 }, wrap(pl.ang)); pl.mode = "rail"; pl.rail = r; pl.grindT = 0; return;
      }
    }
    const g = ground(pl.x);
    if (g.pit) { if (pl.y > g.rim + 40) return doCrash("fall"); }
    else if (pl.y >= g.y) {
      if (pl.y - g.y > 30) return doCrash("wall");
      const diff = wrap(pl.ang - g.ang);
      if (Math.abs(diff) < 0.6) land(g, diff); else { pl.y = g.y; return doCrash("bail"); }
    }
  }
  obstacles();
}
function stepCrash(dt) {
  crash.t += dt;
  for (const b of [crash.body, crash.board]) {
    b.vy += G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.ang += b.av * dt;
    const g = ground(b.x);
    if (!g.pit && b.y > g.y && b.y - g.y < 60) { b.y = g.y; if (b.vy > 0) b.vy *= -0.35; b.vx *= 0.8; b.av *= 0.6; }
  }
  if (crash.t > 1.4 && state === "crashing") gameOver();
}
function gameOver() {
  state = "over";
  const s = Math.round(score);
  const isBest = s > best;
  if (isBest) { best = s; try { localStorage.setItem("carter-skate-best", String(best)); } catch {} }
  $("#big").textContent = s.toLocaleString();
  $("#sub").textContent = isBest ? "new best" : `best ${best.toLocaleString()}`;
  $("#go").textContent = "↻";
  $("#ui").classList.remove("hide");
}

/* ---------- effects ---------- */
function puff(x, y, n) { for (let i = 0; i < n; i++) fx.push({ k: "dust", x: x + rand(-24, 24), y: y - 2, vx: rand(-120, 120), vy: -rand(20, 120), r: rand(3, 7), life: 0.5, max: 0.5 }); }
function ring(x, y, color) { fx.push({ k: "ring", x, y, color, life: 0.45, max: 0.45 }); }

/* ------------------------------------------------------------------ *
 * Carter on a skateboard (rider frame: origin at the board's contact point, facing right)
 * ------------------------------------------------------------------ */
const POSES = {
  ride: { hipX: -1, hipY: -44, lean: 0.22, a0: 1.25, e0: 0.5, a1: -1.35, e1: -0.4, head: -0.05 },
  crouch: { hipX: -2, hipY: -32, lean: 0.55, a0: 0.75, e0: 0.9, a1: -0.75, e1: -0.6, head: -0.25 },
  air: { hipX: 0, hipY: -40, lean: 0.18, a0: 2.1, e0: 0.5, a1: -2.1, e1: -0.5, head: 0 },
  spin: { hipX: 1, hipY: -29, lean: 0.6, a0: 0.45, e0: 1.9, a1: 0.25, e1: 1.5, head: -0.3 },
  grind: { hipX: -2, hipY: -41, lean: 0.04, a0: 1.7, e0: 0.15, a1: -1.7, e1: -0.15, head: 0.05 },
};
const PK = Object.keys(POSES.ride);
let rig = { ...POSES.ride };
function limb(x1, y1, x2, y2, w, color, lit) {
  ctx.lineCap = "round";
  ctx.strokeStyle = COL.outline; ctx.lineWidth = w + 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  if (lit) { ctx.strokeStyle = lit; ctx.lineWidth = w * 0.32; const nx = -(y2 - y1), ny = x2 - x1, l = Math.hypot(nx, ny) || 1, o = w * 0.22; ctx.beginPath(); ctx.moveTo(x1 - (nx / l) * o, y1 - (ny / l) * o); ctx.lineTo(x2 - (nx / l) * o, y2 - (ny / l) * o); ctx.stroke(); }
}
const at = (x, y, a, l) => ({ x: x + Math.sin(a) * l, y: y + Math.cos(a) * l });
function legIK(hx, hy, fx_, fy, cols, u) {
  const L = 24 * u, dx = fx_ - hx, dy = fy - hy, d = Math.hypot(dx, dy) || 1, dd = Math.min(d, 2 * L - 0.5);
  const a = dd / 2, h = Math.sqrt(Math.max(0, L * L - a * a));
  let px = -dy / d, py = dx / d; if (px < 0) { px = -px; py = -py; }
  const kx = hx + (dx / d) * a + px * h, ky = hy + (dy / d) * a + py * h, ex = hx + (dx / d) * dd, ey = hy + (dy / d) * dd;
  limb(hx, hy, kx, ky, 12.5 * u, cols[0], cols[1]); limb(kx, ky, ex, ey, 11 * u, cols[0], cols[1]);
  ctx.fillStyle = COL.outline; ctx.beginPath(); ctx.roundRect(ex - 9.5 * u, ey - 5 * u, 22 * u, 10.5 * u, 5 * u); ctx.fill();
  ctx.fillStyle = cols[2]; ctx.beginPath(); ctx.roundRect(ex - 8 * u, ey - 3.6 * u, 19 * u, 7.6 * u, 3.8 * u); ctx.fill();
  ctx.fillStyle = COL.sole; ctx.fillRect(ex - 7.5 * u, ey + 2.2 * u, 18 * u, 1.8 * u);
}
function arm(sx, sy, sh, el, cols, u) {
  const A = 17 * u, e = at(sx, sy, sh, A), h = at(e.x, e.y, sh + el, A - u);
  limb(sx, sy, e.x, e.y, 9.5 * u, cols[0], cols[1]); limb(e.x, e.y, h.x, h.y, 8.5 * u, cols[0], cols[1]);
  const m = at(sx, sy, sh, A * 0.48); limb(sx, sy, m.x, m.y, 12.5 * u, COL.tee, COL.teeLit);
  ctx.fillStyle = COL.outline; ctx.beginPath(); ctx.arc(h.x, h.y, 5.8 * u, 0, 7); ctx.fill();
  ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.arc(h.x, h.y, 4.4 * u, 0, 7); ctx.fill();
}
function drawBoard(u) {
  for (const wx of [-19, 19]) {
    ctx.fillStyle = "#9aa0aa"; ctx.fillRect((wx - 4) * u, -9 * u, 8 * u, 3 * u);
    ctx.fillStyle = COL.outline; ctx.beginPath(); ctx.arc(wx * u, -4.3 * u, 5 * u, 0, 7); ctx.fill();
    ctx.fillStyle = "#f3f3f3"; ctx.beginPath(); ctx.arc(wx * u, -4.3 * u, 3.4 * u, 0, 7); ctx.fill();
  }
  const deck = () => { ctx.beginPath(); ctx.moveTo(-32 * u, -15 * u); ctx.quadraticCurveTo(-29 * u, -10.5 * u, -23 * u, -10.5 * u); ctx.lineTo(23 * u, -10.5 * u); ctx.quadraticCurveTo(29 * u, -10.5 * u, 32 * u, -15 * u); };
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  deck(); ctx.strokeStyle = COL.outline; ctx.lineWidth = 6 * u; ctx.stroke();
  deck(); ctx.strokeStyle = COL.deck; ctx.lineWidth = 3.2 * u; ctx.stroke();
}
function drawRider(r, u) {
  const hx = r.hipX * u, hy = r.hipY * u, T = 32 * u;
  const sx = hx + Math.sin(r.lean) * T, sy = hy - Math.cos(r.lean) * T;
  arm(sx, sy + 4 * u, r.a1, r.e1, [COL.skinDark, null], u);
  legIK(hx - 3 * u, hy, -14 * u, -15 * u, [COL.pantsDark, null, "#d6d6d6"], u);
  const px = Math.cos(r.lean), py = Math.sin(r.lean), hw = 11.5 * u, sw = 13.5 * u;
  ctx.beginPath();
  ctx.moveTo(hx - px * hw, hy - py * hw + 2 * u); ctx.lineTo(sx - px * sw, sy - py * sw + 3 * u);
  ctx.quadraticCurveTo(sx, sy - 2 * u, sx + px * sw, sy + py * sw + 3 * u); ctx.lineTo(hx + px * hw, hy + py * hw + 2 * u);
  ctx.quadraticCurveTo(hx, hy + 6 * u, hx - px * hw, hy - py * hw + 2 * u); ctx.closePath();
  ctx.lineWidth = 3; ctx.strokeStyle = COL.outline; ctx.lineJoin = "round"; ctx.stroke(); ctx.fillStyle = COL.tee; ctx.fill();
  legIK(hx + 3 * u, hy, 13 * u, -15 * u, [COL.pants, "rgba(255,255,255,0.12)", COL.shoe], u);
  const na = r.lean + r.head, hdx = sx + Math.sin(na) * 23 * u, hdy = sy - Math.cos(na) * 23 * u, R = 24 * u;
  limb(sx, sy, hdx, hdy + R * 0.6, 9 * u, COL.skin, null);
  ctx.save(); ctx.translate(hdx, hdy);
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.closePath(); ctx.fillStyle = COL.skin; ctx.fill();
  if (face.complete && face.naturalWidth) { ctx.save(); ctx.clip(); ctx.rotate(-0.0); ctx.drawImage(face, 104 - 90, 134 - 90, 180, 180, -R, -R, R * 2, R * 2); ctx.restore(); }
  ctx.lineWidth = 3.5; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  arm(sx, sy + 4 * u, r.a0, r.e0, [COL.skin, COL.skinLit], u);
}

/* ------------------------------------------------------------------ *
 * Drawing
 * ------------------------------------------------------------------ */
function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
function skyline(f, color, baseY, hMin, hMax, wBase, seed) {
  ctx.fillStyle = color;
  const off = camX * zoom() * f, w = wBase;
  const i0 = Math.floor(off / w) - 1;
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let i = i0; i < i0 + W / w + 3; i++) {
    const x = i * w - off, h = lerp(hMin, hMax, hash(i + seed)), ww = w * (0.7 + hash(i * 3 + seed) * 0.3);
    ctx.lineTo(x, H); ctx.lineTo(x, baseY - h); ctx.lineTo(x + ww, baseY - h); ctx.lineTo(x + ww, H);
  }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}
function draw(dt) {
  const z = zoom(), vw = W / z, vh = H / z;
  // camera
  const fx_ = crash ? crash.body.x : pl ? pl.x : 0, fy = crash ? crash.body.y : pl ? pl.y : 0;
  camX = lerp(camX, fx_ - vw * 0.28, 1 - Math.exp(-dt * 12));
  camY = lerp(camY, fy - vh * 0.6, 1 - Math.exp(-dt * 4));
  if (pl && pl.mode !== "air" && !crash) camY = Math.min(camY, fy - vh * 0.42);
  // background (screen space)
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, COL.sky0); sky.addColorStop(1, COL.sky1);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = COL.sun; ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.arc(W * 0.78, H * 0.28, Math.min(W, H) * 0.11, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  skyline(0.12, COL.far, H * 0.78, H * 0.15, H * 0.42, 90, 1);
  skyline(0.3, COL.mid, H * 0.92, H * 0.1, H * 0.34, 130, 7);
  // world
  const sk = shake > 0 ? shake * 14 : 0;
  ctx.setTransform(DPR * z, 0, 0, DPR * z, (-camX * z + rand(-sk, sk)) * DPR, (-camY * z + rand(-sk, sk)) * DPR);
  const x0 = camX - 60, x1 = camX + vw + 60, bottom = camY + vh + 80;
  const i0 = segI(x0), i1 = Math.min(pts.length - 1, segI(x1) + 1);
  // rooftops, broken at gaps
  let run = [];
  const flush = () => {
    if (run.length < 2) { run = []; return; }
    ctx.beginPath(); ctx.moveTo(run[0].x, bottom);
    for (const p of run) ctx.lineTo(p.x, p.y);
    ctx.lineTo(run[run.length - 1].x, bottom); ctx.closePath();
    ctx.fillStyle = COL.ground; ctx.fill();
    ctx.beginPath(); for (let k = 0; k < run.length; k++) ctx[k ? "lineTo" : "moveTo"](run[k].x, run[k].y + 5);
    ctx.strokeStyle = COL.groundTop; ctx.lineWidth = 10; ctx.lineJoin = "round"; ctx.stroke();
    ctx.beginPath(); for (let k = 0; k < run.length; k++) ctx[k ? "lineTo" : "moveTo"](run[k].x, run[k].y + 1);
    ctx.strokeStyle = COL.edge; ctx.lineWidth = 2; ctx.stroke();
    // windows on the building faces
    ctx.fillStyle = "rgba(255,210,150,0.12)";
    for (let k = 0; k < run.length - 1; k++) {
      const a = run[k], b = run[k + 1];
      for (let wx = Math.ceil(a.x / 70) * 70; wx < b.x - 20; wx += 70) { const top = Math.max(a.y, b.y) + 50; for (let wy = top; wy < bottom; wy += 80) if (hash(wx * 0.37 + wy * 0.11) > 0.45) ctx.fillRect(wx, wy, 26, 34); }
    }
    run = [];
  };
  for (let i = i0; i <= i1; i++) { run.push(pts[i]); if (pts[i].pit) flush(); }
  flush();
  // rails
  for (const r of rails) {
    if (r.x1 < x0 || r.x0 > x1) continue;
    ctx.strokeStyle = COL.outline; ctx.lineWidth = 6;
    for (let px = r.x0 + 12; px < r.x1; px += 110) { ctx.beginPath(); ctx.moveTo(px, r.y); ctx.lineTo(px, r.y + 38); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(r.x1 - 12, r.y); ctx.lineTo(r.x1 - 12, r.y + 38); ctx.stroke();
    ctx.lineCap = "round"; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(r.x0, r.y); ctx.lineTo(r.x1, r.y); ctx.stroke();
    ctx.strokeStyle = COL.rail; ctx.lineWidth = 5.5; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(r.x0, r.y - 1.4); ctx.lineTo(r.x1, r.y - 1.4); ctx.stroke();
  }
  // PC towers
  for (const c of crates) {
    if (c.x > x1 || c.x + c.w < x0) continue;
    ctx.fillStyle = COL.outline; ctx.beginPath(); ctx.roundRect(c.x - 2, c.y - c.h - 2, c.w + 4, c.h + 4, 6); ctx.fill();
    ctx.fillStyle = "#3a3d45"; ctx.beginPath(); ctx.roundRect(c.x, c.y - c.h, c.w, c.h, 5); ctx.fill();
    ctx.fillStyle = "#4c6ef5"; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.arc(c.x + c.w / 2, c.y - c.h * 0.62, c.w * 0.26, 0, 7); ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = "#a5b4fc"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(c.x + c.w / 2, c.y - c.h * 0.62, c.w * 0.15, 0, 7); ctx.stroke();
    ctx.fillStyle = "#14b8a6"; ctx.fillRect(c.x + 6, c.y - 10, c.w - 12, 3);
  }
  // Carter
  if (pl) {
    let target = POSES.ride;
    if (crash) target = { hipX: 0, hipY: -44, lean: Math.sin(crash.t * 14) * 0.3, a0: 2.6 + Math.sin(crash.t * 20) * 0.6, e0: 0.4, a1: -2.6 + Math.cos(crash.t * 18) * 0.6, e1: -0.4, head: 0.3 };
    else if (state !== "play") target = POSES.ride;
    else if (pl.mode === "rail") target = holding ? POSES.crouch : POSES.grind;
    else if (pl.mode === "ground") target = holding ? POSES.crouch : POSES.ride;
    else target = holding ? POSES.spin : POSES.air;
    const k = 1 - Math.exp(-dt * 16);
    for (const key of PK) rig[key] = lerp(rig[key], target[key], k);
    const bob = pl.mode === "ground" && !crash ? Math.sin(performance.now() / 160) * 0.8 + pl.land * 9 : 0;
    const pose = { ...rig, hipY: rig.hipY + bob };
    if (pl.land > 0) pl.land = Math.max(0, pl.land - dt * 4);
    if (crash) {
      const b = crash.board;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.ang); drawBoard(U); ctx.restore();
      const c = crash.body;
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.ang); drawRider(pose, U); ctx.restore();
    } else {
      // shadow on the ground below
      const g = ground(pl.x);
      if (!g.pit && pl.mode === "air") { const hgt = g.y - pl.y; ctx.fillStyle = `rgba(0,0,0,${clamp(0.25 - hgt / 1600, 0.04, 0.25)})`; ctx.beginPath(); ctx.ellipse(pl.x, g.y + 2, 34 * clamp(1 - hgt / 900, 0.4, 1), 5, 0, 0, 7); ctx.fill(); }
      ctx.save(); ctx.translate(pl.x, pl.y); ctx.rotate(pl.ang); drawBoard(U); drawRider(pose, U); ctx.restore();
    }
  }
  // particles
  for (const f of fx) {
    const a = Math.max(0, f.life / f.max); ctx.globalAlpha = a;
    if (f.k === "dust") { ctx.fillStyle = "#c9bfb3"; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1.6 - a * 0.6), 0, 7); ctx.fill(); }
    else if (f.k === "spark") { ctx.strokeStyle = "#ffb020"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03); ctx.stroke(); }
    else if (f.k === "ring") { ctx.strokeStyle = f.color; ctx.lineWidth = 6 * a + 1; ctx.beginPath(); ctx.arc(f.x, f.y, 30 + (1 - a) ** 0.5 * 90, 0, 7); ctx.stroke(); }
    else if (f.k === "txt") { ctx.fillStyle = COL.ink; ctx.textAlign = "center"; ctx.font = `800 ${Math.round(30 / Math.max(z, 0.7))}px system-ui`; ctx.fillText(f.text, f.x, f.y - (1 - a) * 50); }
  }
  ctx.globalAlpha = 1;
  // HUD
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state === "play" || state === "crashing") {
    ctx.textAlign = "right"; ctx.fillStyle = COL.ink; ctx.font = "800 24px system-ui";
    ctx.fillText(Math.round(score).toLocaleString(), W - 16, 36);
    if (best) { ctx.font = "600 12px system-ui"; ctx.fillStyle = "#8a857c"; ctx.fillText(`best ${best.toLocaleString()}`, W - 16, 54); }
    if (holding && pl.mode !== "air" && !crash) { // ollie charge
      const cx = W / 2, cy = H - 34; ctx.fillStyle = "rgba(29,29,31,0.12)"; ctx.beginPath(); ctx.roundRect(cx - 40, cy, 80, 6, 3); ctx.fill();
      ctx.fillStyle = COL.deck; ctx.beginPath(); ctx.roundRect(cx - 40, cy, 80 * pl.charge, 6, 3); ctx.fill();
    }
  }
}

let last = performance.now(), acc = 0;
const STEP = 1 / 240;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (state === "play") {
    acc += dt;
    while (acc >= STEP && state === "play") { step(STEP); acc -= STEP; }
    score = trick + Math.max(0, pl.x) / 12;
    while (gx < camX + W / zoom() * 2 + 1000) piece();
  } else acc = 0;
  if (crash) stepCrash(dt);
  if (state === "play" && pts.length > 400) { // forget old rooftops
    const cut = segI(camX - 2000);
    if (cut > 50) { pts.splice(0, cut); rails = rails.filter((r) => r.x1 > camX - 2000); crates = crates.filter((c) => c.x > camX - 2000); }
  }
  for (const f of fx) { f.life -= dt; f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt; if (f.k === "dust" || f.k === "spark") f.vy += 400 * dt; }
  fx = fx.filter((f) => f.life > 0);
  shake = Math.max(0, shake - dt);
  draw(dt);
  requestAnimationFrame(frame);
}
resize();
reset();
requestAnimationFrame(frame);
