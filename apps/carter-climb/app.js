// Carter Climb — an endless vertical jumper. Carter bounces automatically; you steer.
// Moving and crumbling RAM sticks, springs that launch him into a flip, bugs to stomp.
// The screen wraps left/right. Fall below the screen and the run is over.
const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const $ = (s) => document.querySelector(s);

let W = 0, H = 0, Z = 1;
const WW = 400; // play-column width in world units
function resize() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
  W = r.width; H = r.height;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  Z = Math.min(W / WW, H / 640);
}
new ResizeObserver(resize).observe(canvas);

const COL = {
  bg: "#f4f1ec", bg2: "#ece7df", side: "#e4ded4", ink: "#1d1d1f", outline: "#141416", accent: "#ff5a4e", accentDark: "#d9443a",
  ram: "#2f7d4a", ramMove: "#3b5bdb", ramBreak: "#9ca3af", gold: "#e9b949", chip: "#14b8a6",
  skin: "#8a5a40", skinLit: "#a0694b", skinDark: "#6a4330", tee: "#222326", teeLit: "#34363b", pants: "#4b5563", pantsDark: "#374151", shoe: "#fbfbfb", sole: "#ff5a4e",
};
const face = new Image();
face.src = "carter.png";
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- Carter's rig (same style as Carter Run / Carter Jump) ---------- */
const KEYS = ["hipY", "lean", "l0", "l1", "k0", "k1", "f0", "f1", "a0", "a1", "e0", "e1", "head"];
const pose = () => Object.fromEntries(KEYS.map((k) => [k, 0]));
const P = {
  idle: (t) => Object.assign(pose(), { hipY: -46 + Math.sin(t * 2.2) * 0.8, lean: 0.03, l0: 0.08, l1: -0.06, k0: -0.06, k1: -0.04, f0: -0.08, f1: 0.06, a0: 0.1, a1: -0.08, e0: 0.35, e1: 0.25, head: Math.sin(t * 0.9) * 0.05 }),
  rise: () => Object.assign(pose(), { hipY: -44, lean: 0.05, l0: 0.9, l1: -0.25, k0: -1.6, k1: -0.4, f0: 0.5, f1: 0.3, a0: 2.6, a1: 2.3, e0: 0.3, e1: 0.4, head: -0.15 }),
  fall: (t) => Object.assign(pose(), { hipY: -45, lean: 0.05, l0: 0.45, l1: -0.1, k0: -0.5, k1: -0.8, f0: 0.15, f1: 0.25, a0: 1.5 + Math.sin(t * 9) * 0.3, a1: -1.3 + Math.sin(t * 9 + 1) * 0.3, e0: 0.6, e1: 0.8, head: 0.1 }),
  tuck: () => Object.assign(pose(), { hipY: -40, lean: 0.35, l0: 1.6, l1: 1.4, k0: -2.3, k1: -2.2, f0: 0.4, f1: 0.4, a0: 0.9, a1: 0.7, e0: 0.9, e1: 1.0, head: 0.3 }),
  land: () => Object.assign(pose(), { hipY: -32, lean: 0.25, l0: 0.6, l1: -0.4, k0: -1.3, k1: -0.9, f0: -0.5, f1: 0.3, a0: 0.8, a1: -0.8, e0: 1.0, e1: 0.9, head: -0.1 }),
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
function drawCarter(r, x, footY, facing, squash, rot) {
  const u = 0.8;
  ctx.save(); ctx.translate(x, footY);
  if (rot) { ctx.translate(0, -40); ctx.rotate(rot); ctx.translate(0, 40); }
  ctx.scale(facing * (1 + squash * 0.7), 1 - squash);
  const hipY = r.hipY * u, Tt = 34 * u, shX = Math.sin(r.lean) * Tt, shY = hipY - Math.cos(r.lean) * Tt;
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
  ctx.save(); ctx.translate(hx, hy); ctx.scale(facing, 1);
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.closePath(); ctx.fillStyle = COL.skin; ctx.fill();
  if (face.complete && face.naturalWidth) { ctx.save(); ctx.clip(); ctx.drawImage(face, 104 - 90, 134 - 90, 180, 180, -R, -R, R * 2, R * 2); ctx.restore(); }
  ctx.lineWidth = 3.5; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.strokeStyle = COL.outline; ctx.beginPath(); ctx.arc(0, 0, R + 2.4, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  arm(shX, shY + 4 * u, r.a0, r.e0, [COL.skin, COL.skinLit], u);
  ctx.restore();
}

/* ---------- state ---------- */
let best = 0;
try { best = +localStorage.getItem("carter-climb-best") || 0; } catch {}
let state = "menu", pl, rig, plats, bugs, fx, camY, topY, score, time, shake;
const BOUNCE = -820, SPRING = -1380, G = 1500;

function reset() {
  pl = { x: WW / 2, y: 0, vx: 0, vy: BOUNCE, facing: 1, squash: 0, land: 0, flip: 0, dead: false, deadT: 0 };
  rig = P.idle(0);
  plats = [{ x: WW / 2, y: 40, w: 90, type: "normal", vx: 0 }];
  bugs = []; fx = []; camY = 110 - viewH(); topY = 40; score = 0; time = 0; shake = 0;
  fill();
}
function fill() {
  // keep generating upward; difficulty grows with height
  while (topY > camY - 900) {
    const h = -topY, gap = rand(70, 70 + Math.min(120, h / 50));
    topY -= gap;
    const r = Math.random(), lvl = Math.min(1, h / 8000);
    const type = r < 0.12 + lvl * 0.25 ? "move" : r < 0.2 + lvl * 0.3 ? "break" : "normal";
    const p = { x: rand(45, WW - 45), y: topY, w: Math.max(56, 84 - lvl * 24), type, vx: type === "move" ? rand(50, 90 + lvl * 80) * (Math.random() < 0.5 ? -1 : 1) : 0 };
    if (type !== "break" && Math.random() < 0.08) p.spring = rand(-p.w / 3, p.w / 3);
    // a break platform alone would be a dead end: always pair it with a solid one nearby
    if (type === "break") plats.push({ x: (p.x + WW / 2) % WW, y: topY - rand(20, 40), w: 70, type: "normal", vx: 0 });
    plats.push(p);
    if (h > 1200 && Math.random() < 0.06 + lvl * 0.06) bugs.push({ x: rand(40, WW - 40), y: topY - rand(60, 120), vx: rand(40, 80) * (Math.random() < 0.5 ? -1 : 1), t: rand(0, 6), dead: false, squash: 0 });
  }
  plats = plats.filter((p) => p.y < camY + 900);
  bugs = bugs.filter((b) => b.y < camY + 900);
}

/* ---------- input ---------- */
const keys = {};
let finger = null;
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (["arrowleft", "arrowright", "a", "d", " "].includes(k)) e.preventDefault();
  keys[k] = true;
  if ((k === "enter" || k === " ") && state !== "play") start();
});
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener("pointerdown", (e) => { finger = { x0: e.clientX, x: e.clientX, id: e.pointerId, px: pl ? pl.x : WW / 2 }; });
canvas.addEventListener("pointermove", (e) => { if (finger && e.pointerId === finger.id) finger.x = e.clientX; });
const up = (e) => { if (finger && e.pointerId === finger.id) finger = null; };
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
$("#go").onclick = start;
function start() { reset(); state = "play"; $("#ui").classList.add("hide"); }

/* ---------- update ---------- */
function update(dt) {
  time += dt;
  if (state !== "play") { animate(dt); updateFx(dt); return; }
  if (pl.dead) {
    pl.deadT += dt; pl.vy += G * dt; pl.y += pl.vy * dt;
    animate(dt); updateFx(dt);
    if (pl.deadT > 0.8) over();
    return;
  }
  // steering: keys, or drag relative to where the finger went down
  let target = 0;
  if (keys.arrowleft || keys.a) target -= 1;
  if (keys.arrowright || keys.d) target += 1;
  if (finger) target = clamp((finger.x - finger.x0) / 60, -1, 1);
  pl.vx = lerp(pl.vx, target * 330, 1 - Math.exp(-dt * 10));
  if (Math.abs(pl.vx) > 20) pl.facing = Math.sign(pl.vx);
  pl.x += pl.vx * dt;
  if (pl.x < 0) pl.x += WW; if (pl.x > WW) pl.x -= WW;

  const prevY = pl.y;
  pl.vy += G * dt;
  pl.y += pl.vy * dt;

  // land on platforms only while falling, when the feet cross the top surface
  if (pl.vy > 0) for (const p of plats) {
    if (p.broken) continue;
    const dx = Math.abs(((pl.x - p.x + WW * 1.5) % WW) - WW / 2);
    if (dx < p.w / 2 + 6 && prevY <= p.y && pl.y >= p.y) {
      pl.y = p.y;
      const onSpring = p.spring != null && Math.abs(((pl.x - (p.x + p.spring) + WW * 1.5) % WW) - WW / 2) < 16;
      pl.vy = onSpring ? SPRING : BOUNCE;
      pl.squash = onSpring ? 0.3 : 0.22; pl.land = 1;
      if (onSpring) { pl.flip = 1; p.sprung = 0.25; ring(p.x + p.spring, p.y, COL.accent, 30); }
      dust(pl.x, p.y, 6);
      if (p.type === "break") { p.broken = true; p.vy = 0; burst(p.x, p.y, COL.ramBreak, 10); }
      break;
    }
  }
  for (const p of plats) {
    if (p.type === "move" && !p.broken) { p.x += p.vx * dt; if (p.x < p.w / 2 || p.x > WW - p.w / 2) p.vx *= -1; }
    if (p.broken) { p.vy += G * dt; p.y += p.vy * dt; p.rot = (p.rot || 0) + dt * 2; }
    if (p.sprung) p.sprung = Math.max(0, p.sprung - dt);
  }
  // bugs: stomp from above, otherwise game over
  for (const b of bugs) {
    b.t += dt;
    if (b.dead) { b.squash = Math.min(1, b.squash + dt * 5); b.y += 300 * dt; continue; }
    b.x += b.vx * dt; if (b.x < 20 || b.x > WW - 20) b.vx *= -1;
    b.y += Math.sin(b.t * 2) * 12 * dt;
    if (Math.abs(b.x - pl.x) < 28 && pl.y > b.y - 14 && pl.y - 70 < b.y + 10) {
      if (pl.vy > 0 && prevY < b.y - 4) { b.dead = true; pl.vy = BOUNCE * 1.1; pl.flip = 0; burst(b.x, b.y, COL.accent, 16); ring(b.x, b.y, COL.accent, 34); shake = 0.15; }
      else { die(); return; }
    }
  }

  // camera only goes up; score = height climbed
  camY = Math.min(camY, pl.y - viewH() * 0.55);
  score = Math.max(score, Math.floor(-pl.y / 10));
  fill();
  if (pl.y > camY + viewH() + 40) die(true);

  pl.flip = Math.max(0, pl.flip - dt / 0.6);
  animate(dt);
  updateFx(dt);
}
const viewH = () => H / Z;
function animate(dt) {
  let t;
  if (state !== "play") t = P.idle(time);
  else if (pl.flip > 0.12) t = P.tuck();
  else t = pl.vy < 0 ? P.rise() : P.fall(time);
  if (pl.land > 0) { const l = P.land(); for (const k of KEYS) t[k] = lerp(t[k], l[k], pl.land); }
  const k = 1 - Math.exp(-dt * 16);
  for (const key of KEYS) rig[key] = lerp(rig[key], t[key], k);
  pl.land = Math.max(0, pl.land - dt * 7);
  pl.squash *= Math.exp(-dt * 12);
}
function die(fell) {
  if (pl.dead) return;
  pl.dead = true; pl.deadT = 0; pl.vy = fell ? 400 : -500; shake = 0.35;
  if (!fell) burst(pl.x, pl.y - 40, COL.ink, 18);
}
function over() {
  state = "over";
  const isBest = score > best;
  if (isBest) { best = score; try { localStorage.setItem("carter-climb-best", best); } catch {} }
  $("#big").textContent = score;
  $("#sub").textContent = isBest ? "new best" : `best ${best}`;
  $("#go").textContent = "↻";
  $("#ui").classList.remove("hide");
}

/* ---------- effects ---------- */
function dust(x, y, n) { for (let i = 0; i < n; i++) fx.push({ k: "dust", x: x + rand(-8, 8), y, vx: rand(-90, 90), vy: rand(-30, 10), r: rand(3, 6), g: rand(10, 20), life: rand(0.3, 0.5), max: 0.5 }); }
function burst(x, y, color, n) { for (let i = 0; i < n; i++) { const a = rand(0, 7), v = rand(120, 360); fx.push({ k: "bit", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, color, r: rand(2, 4.5), rot: rand(0, 6), vr: rand(-12, 12), life: rand(0.45, 0.8), max: 0.8 }); } }
function ring(x, y, color, r) { fx.push({ k: "ring", x, y, color, r0: 4, r1: r, life: 0.35, max: 0.35 }); }
function updateFx(dt) {
  for (const f of fx) {
    f.life -= dt; f.x += f.vx * dt || 0; f.y += f.vy * dt || 0;
    if (f.k === "dust") { f.vx *= 0.92; f.vy *= 0.92; f.r += f.g * dt; }
    if (f.k === "bit") { f.vy += 900 * dt; f.rot += f.vr * dt; }
  }
  fx = fx.filter((f) => f.life > 0);
  shake = Math.max(0, shake - dt);
}

/* ---------- drawing ---------- */
function drawPlat(p) {
  ctx.save(); ctx.translate(p.x, p.y); if (p.rot) ctx.rotate(p.rot);
  const w = p.w, h = 12, col = p.type === "move" ? COL.ramMove : p.type === "break" ? COL.ramBreak : COL.ram;
  ctx.fillStyle = "rgba(0,0,0,0.08)"; ctx.beginPath(); ctx.roundRect(-w / 2 + 2, 3, w, h, 3); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(-w / 2, 0, w, h, 3); ctx.fill();
  ctx.fillStyle = COL.ink; for (let x = -w / 2 + 6; x < w / 2 - 12; x += 15) ctx.fillRect(x, 2.5, 10, h - 6);
  ctx.fillStyle = COL.gold; ctx.fillRect(-w / 2 + 3, h - 3, w - 6, 2);
  if (p.type === "break") { ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(2, 6); ctx.lineTo(-2, h); ctx.stroke(); }
  if (p.spring != null) {
    const s = p.spring, c = p.sprung ? 1 - p.sprung * 2 : 1, top = -14 - c * 8;
    ctx.strokeStyle = COL.ink; ctx.lineWidth = 2.5;
    ctx.beginPath(); for (let i = 0; i <= 4; i++) ctx.lineTo(s + (i % 2 ? 6 : -6), (top * i) / 4); ctx.stroke();
    ctx.fillStyle = COL.accent; ctx.beginPath(); ctx.roundRect(s - 11, top - 5, 22, 6, 3); ctx.fill();
  }
  ctx.restore();
}
function drawBug(b) {
  ctx.save(); ctx.translate(b.x, b.y);
  const sq = b.squash, flap = Math.sin(b.t * 40);
  ctx.fillStyle = "rgba(120,130,150,0.28)";
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 8, -12, 11, 3 + 5 * Math.abs(flap), s * 0.5, 0, 7); ctx.fill(); }
  ctx.scale(1 + sq * 0.5, 1 - sq * 0.7);
  ctx.fillStyle = COL.accent; ctx.beginPath(); ctx.ellipse(0, 0, 17, 12, 0, 0, 7); ctx.fill();
  ctx.fillStyle = COL.accentDark; ctx.beginPath(); ctx.ellipse(2, 4, 11, 6, 0, 0, 7); ctx.fill();
  if (!b.dead) for (const s of [-1, 1]) {
    const ex = s * 6, ey = -3, dx = clamp((pl.x - b.x) / 200, -1, 1) * 1.6, dy = clamp((pl.y - 40 - b.y) / 200, -1, 1) * 1.6;
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex, ey, 4.4, 0, 7); ctx.fill();
    ctx.fillStyle = COL.ink; ctx.beginPath(); ctx.arc(ex + dx, ey + dy, 2.1, 0, 7); ctx.fill();
  }
  ctx.restore();
}
function draw() {
  ctx.fillStyle = COL.bg2; ctx.fillRect(0, 0, W, H);
  const colW = WW * Z, ox = (W - colW) / 2;
  ctx.save();
  if (shake > 0) ctx.translate(rand(-7, 7) * shake, rand(-7, 7) * shake);
  ctx.translate(ox, 0); ctx.scale(Z, Z); ctx.translate(0, -camY);
  // play column with a soft parallax of distant towers
  ctx.fillStyle = COL.bg; ctx.fillRect(0, camY, WW, viewH());
  ctx.fillStyle = "rgba(29,29,31,0.04)";
  const par = camY * 0.4;
  for (let i = 0; i < 8; i++) { const y = Math.floor((camY - par) / 260) * 260 + i * 260 + par; const x = (i * 137) % WW; ctx.beginPath(); ctx.roundRect(x - 30, y, 60, 180, 8); ctx.fill(); }
  for (const p of plats) drawPlat(p);
  for (const b of bugs) if (!(b.dead && b.squash >= 1 && b.y > camY + viewH())) drawBug(b);
  if (pl) {
    // draw a second copy when wrapping across the edge so he never pops
    const rot = pl.flip > 0 ? -(1 - pl.flip) * Math.PI * 2 : pl.dead ? pl.deadT * 6 : 0;
    for (const off of [0, pl.x < 40 ? WW : pl.x > WW - 40 ? -WW : null]) if (off != null) drawCarter(rig, pl.x + off, pl.y, pl.facing, pl.squash, rot);
  }
  for (const f of fx) {
    const a = Math.max(0, f.life / f.max);
    if (f.k === "dust") { ctx.globalAlpha = a * 0.55; ctx.fillStyle = "#cbc3b7"; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); }
    if (f.k === "bit") { ctx.globalAlpha = Math.min(1, a * 1.5); ctx.fillStyle = f.color; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.fillRect(-f.r, -f.r * 0.6, f.r * 2, f.r * 1.2); ctx.restore(); }
    if (f.k === "ring") { const kk = 1 - a; ctx.globalAlpha = a; ctx.strokeStyle = f.color; ctx.lineWidth = 3 * a + 0.5; ctx.beginPath(); ctx.arc(f.x, f.y, lerp(f.r0, f.r1, 1 - (1 - kk) ** 3), 0, 7); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // side walls of the column on wide screens
  if (ox > 2) { ctx.fillStyle = COL.side; ctx.fillRect(0, 0, ox, H); ctx.fillRect(W - ox, 0, ox, H); }
  if (state === "play") {
    ctx.textAlign = "center"; ctx.fillStyle = COL.ink; ctx.font = "800 34px system-ui, sans-serif";
    ctx.fillText(score, W / 2, 56);
  }
}

let last = performance.now(), acc = 0;
function frame(now) {
  const real = Math.min(0.05, (now - last) / 1000); last = now;
  acc += real;
  while (acc >= 1 / 120) { update(1 / 120); acc -= 1 / 120; }
  draw();
  requestAnimationFrame(frame);
}
resize();
reset();
requestAnimationFrame(frame);
