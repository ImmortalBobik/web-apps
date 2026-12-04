// Carter Golf — nine holes of minimalist mini golf. Drag back from anywhere to aim and set
// power, let go to putt. Bank off walls, avoid sand (slow) and water (+1 stroke), time the
// spinning blades, and sink it in as few strokes as you can. Carter is the ball.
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

const COL = { bg: "#f4f1ec", felt: "#a9d49c", felt2: "#9fcb92", wall: "#1d1d1f", sand: "#f1deb2", water: "#7cc4f0", water2: "#a5d8ff", cup: "#1d1d1f", flag: "#ff5a4e", ink: "#1d1d1f", chip: "#14b8a6", bumper: "#ff5a4e" };
const face = new Image();
face.src = "carter.png";
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, k) => a + (b - a) * k;
const BR = 18, CUP = 24, MAXV = 1150;

/* ------------------------------------------------------------------ *
 * Holes — outline polygon, solid blocks, round bumpers, sand, water, spinning blades
 * ------------------------------------------------------------------ */
const rect = (x, y, w, h) => ({ x, y, w, h });
const box = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
const HOLES = [
  { par: 2, outline: box(280, 640), tee: [140, 560], cup: [140, 90] },
  { par: 3, outline: [[0, 0], [260, 0], [260, 420], [560, 420], [560, 680], [0, 680]], tee: [480, 560], cup: [130, 90] },
  { par: 3, outline: box(320, 720), blocks: [rect(0, 290, 190, 34), rect(130, 450, 190, 34)], tee: [160, 650], cup: [160, 80] },
  { par: 3, outline: box(360, 700), sand: [rect(50, 250, 260, 150)], blocks: [rect(0, 520, 110, 28), rect(250, 520, 110, 28)], tee: [180, 630], cup: [180, 90] },
  { par: 3, outline: box(360, 720), water: [rect(0, 330, 250, 110)], tee: [180, 650], cup: [90, 100] },
  { par: 3, outline: box(340, 720), blades: [{ x: 170, y: 360, len: 250, speed: 1.4 }], tee: [170, 650], cup: [170, 80] },
  { par: 4, outline: box(380, 760), blocks: [rect(0, 220, 260, 26), rect(120, 480, 260, 26)], tee: [300, 690], cup: [80, 90] },
  { par: 3, outline: box(360, 720), bumpers: [[100, 290, 26], [260, 290, 26], [180, 410, 30], [90, 540, 22], [270, 540, 22]], tee: [180, 660], cup: [180, 90] },
  { par: 4, outline: box(380, 780), water: [rect(100, 380, 280, 90)], sand: [rect(200, 560, 180, 110)], blades: [{ x: 190, y: 210, len: 210, speed: -1.7 }], tee: [300, 720], cup: [190, 70] },
];

/* ------------------------------------------------------------------ *
 * State
 * ------------------------------------------------------------------ */
let best = null;
try { best = +localStorage.getItem("carter-golf-best") || null; } catch {}
let hole, H_, segs, ball, state, strokes, card, aim, fx, sinkT, msg, time, lastPos, cam;

function loadHole(i) {
  hole = i; H_ = HOLES[i];
  segs = [];
  const o = H_.outline;
  for (let k = 0; k < o.length; k++) segs.push([o[k], o[(k + 1) % o.length]]);
  for (const b of H_.blocks || []) { const p = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]; for (let k = 0; k < 4; k++) segs.push([p[k], p[(k + 1) % 4]]); }
  ball = { x: H_.tee[0], y: H_.tee[1], vx: 0, vy: 0, rot: 0, scale: 1 };
  lastPos = { x: ball.x, y: ball.y };
  strokes = 0; state = "aim"; sinkT = 0; aim = null; fx = []; msg = null;
  const xs = o.map((p) => p[0]), ys = o.map((p) => p[1]);
  cam = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
function newRound() { card = []; time = 0; $("#card").hidden = true; loadHole(0); }

/* ------------------------------------------------------------------ *
 * Input: drag back anywhere, release to putt
 * ------------------------------------------------------------------ */
function view() {
  const pad = 56, top = 70;
  const z = Math.min((W - pad * 2) / (cam.x1 - cam.x0), (H - pad - top) / (cam.y1 - cam.y0));
  const ox = (W - (cam.x1 - cam.x0) * z) / 2 - cam.x0 * z, oy = top + (H - top - pad - (cam.y1 - cam.y0) * z) / 2 - cam.y0 * z;
  return { z, ox, oy };
}
canvas.addEventListener("pointerdown", (e) => {
  if (state !== "aim") return;
  aim = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, id: e.pointerId };
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});
canvas.addEventListener("pointermove", (e) => { if (aim && e.pointerId === aim.id) { aim.x = e.clientX; aim.y = e.clientY; } });
const release = (e) => {
  if (!aim || e.pointerId !== aim.id) return;
  const p = power();
  aim = null;
  if (p.k < 0.06) return;
  ball.vx = p.dx * p.k * MAXV; ball.vy = p.dy * p.k * MAXV;
  lastPos = { x: ball.x, y: ball.y };
  strokes++; state = "roll";
  ring(ball.x, ball.y, "rgba(29,29,31,0.25)", 26);
};
canvas.addEventListener("pointerup", release);
canvas.addEventListener("pointercancel", release);
function power() {
  const dx = aim.x0 - aim.x, dy = aim.y0 - aim.y, d = Math.hypot(dx, dy);
  const full = Math.min(W, H) * 0.32;
  return { dx: dx / (d || 1), dy: dy / (d || 1), k: Math.min(1, d / full) };
}
$("#restart").onclick = newRound;
$("#again").onclick = newRound;
addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "r") newRound(); });

/* ------------------------------------------------------------------ *
 * Physics
 * ------------------------------------------------------------------ */
const inRect = (r, x, y) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
function bladeSegs(t) {
  return (H_.blades || []).map((b) => {
    const a = t * b.speed, dx = Math.cos(a) * b.len / 2, dy = Math.sin(a) * b.len / 2;
    return { a: [b.x - dx, b.y - dy], b: [b.x + dx, b.y + dy], c: b };
  });
}
function collideSeg(a, b, bounce, sx = 0, sy = 0) {
  const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey;
  let t = ((ball.x - a[0]) * ex + (ball.y - a[1]) * ey) / l2;
  t = Math.max(0, Math.min(1, t));
  const px = a[0] + ex * t, py = a[1] + ey * t, dx = ball.x - px, dy = ball.y - py, d = Math.hypot(dx, dy);
  if (d >= BR || d === 0) return false;
  const nx = dx / d, ny = dy / d;
  ball.x = px + nx * BR; ball.y = py + ny * BR;
  const rvx = ball.vx - sx, rvy = ball.vy - sy, vn = rvx * nx + rvy * ny;
  if (vn < 0) { ball.vx -= (1 + bounce) * vn * nx; ball.vy -= (1 + bounce) * vn * ny; if (-vn > 120) thud(px, py, -vn); }
  return true;
}
function step(dt) {
  time += dt;
  for (const f of fx) { f.life -= dt; f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt; if (f.k === "drop") f.vy += 600 * dt; }
  fx = fx.filter((f) => f.life > 0);
  if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }

  if (state === "sink") {
    sinkT += dt;
    ball.x = lerp(ball.x, H_.cup[0], 1 - Math.exp(-dt * 12)); ball.y = lerp(ball.y, H_.cup[1], 1 - Math.exp(-dt * 12));
    ball.scale = Math.max(0, 1 - sinkT * 2.5);
    if (sinkT > 1.4) nextHole();
    return;
  }
  if (state === "splash") { sinkT += dt; if (sinkT > 0.9) { ball.x = lastPos.x; ball.y = lastPos.y; ball.vx = ball.vy = 0; ball.scale = 1; state = "aim"; capCheck(); } return; }
  if (state !== "roll") return;

  const sp = Math.hypot(ball.vx, ball.vy);
  const inSand = (H_.sand || []).some((r) => inRect(r, ball.x, ball.y));
  const decel = inSand ? 900 : 120;
  const k = sp > 0 ? Math.max(0, sp - decel * dt) / sp : 0;
  ball.vx *= k * Math.exp(-dt * 0.4); ball.vy *= k * Math.exp(-dt * 0.4);
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  ball.rot += (Math.hypot(ball.vx, ball.vy) * dt) / BR * Math.sign(ball.vx || 1);

  for (const s of segs) collideSeg(s[0], s[1], 0.72);
  for (const b of bladeSegs(time)) {
    // surface velocity of the spinning blade at the contact point pushes the ball
    const cx = b.c.x, cy = b.c.y, w = b.c.speed;
    const svx = -(ball.y - cy) * w, svy = (ball.x - cx) * w;
    collideSeg(b.a, b.b, 0.6, svx, svy);
  }
  for (const [bx, by, br] of H_.bumpers || []) {
    const dx = ball.x - bx, dy = ball.y - by, d = Math.hypot(dx, dy);
    if (d < br + BR && d > 0) {
      const nx = dx / d, ny = dy / d; ball.x = bx + nx * (br + BR); ball.y = by + ny * (br + BR);
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) { ball.vx -= 2.15 * vn * nx; ball.vy -= 2.15 * vn * ny; ring(bx, by, COL.bumper, br + 14); }
    }
  }
  if ((H_.water || []).some((r) => inRect(r, ball.x, ball.y))) {
    state = "splash"; sinkT = 0; strokes++; ball.scale = 0;
    for (let i = 0; i < 16; i++) { const a = rand(0, 7), v = rand(60, 200); fx.push({ k: "drop", x: ball.x, y: ball.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, r: rand(2, 4), life: 0.6, max: 0.6 }); }
    ring(ball.x, ball.y, "#fff", 34); msg = { text: "+1", t: 1 };
    return;
  }
  // the cup: slow enough drops in, too fast lips out
  const dc = Math.hypot(ball.x - H_.cup[0], ball.y - H_.cup[1]), spd = Math.hypot(ball.vx, ball.vy);
  if (dc < CUP - 4) {
    if (spd < 560) { state = "sink"; sinkT = 0; ring(H_.cup[0], H_.cup[1], COL.chip, 40); celebrate(); return; }
    const a = rand(-0.35, 0.35), c = Math.cos(a), s = Math.sin(a);
    [ball.vx, ball.vy] = [(ball.vx * c - ball.vy * s) * 0.8, (ball.vx * s + ball.vy * c) * 0.8];
  }
  if (spd < 9) { ball.vx = ball.vy = 0; state = "aim"; capCheck(); }
}
// a hole ends automatically at par + 5 so nobody gets stuck
function capCheck() {
  const cap = H_.par + 5;
  if (strokes >= cap) { strokes = cap; state = "sink"; sinkT = 0.4; ball.scale = 0; msg = { text: "max strokes", t: 1.2, good: false }; }
}
function nextHole() {
  card.push(strokes);
  if (hole < HOLES.length - 1) { loadHole(hole + 1); return; }
  state = "done";
  const total = card.reduce((a, b) => a + b, 0), par = HOLES.reduce((a, h) => a + h.par, 0), diff = total - par;
  const isBest = !best || total < best;
  if (isBest) { best = total; try { localStorage.setItem("carter-golf-best", best); } catch {} }
  $("#total").textContent = total;
  $("#vs").textContent = `${diff === 0 ? "even par" : (diff > 0 ? "+" : "") + diff + " vs par " + par}${isBest ? " · new best" : best ? " · best " + best : ""}`;
  $("#holes").innerHTML = card.map((s, i) => `<span class="${s < HOLES[i].par ? "under" : s > HOLES[i].par ? "over" : ""}" title="Hole ${i + 1}, par ${HOLES[i].par}">${s}</span>`).join("");
  $("#card").hidden = false;
}
const NAMES = { "-3": "Albatross!", "-2": "Eagle!", "-1": "Birdie!", 0: "Par", 1: "Bogey", 2: "Double bogey" };
function celebrate() {
  const d = strokes - H_.par;
  msg = { text: strokes === 1 ? "Hole in one!" : NAMES[d] ?? `+${d}`, t: 1.5, good: d <= 0 };
  if (d <= 0) for (let i = 0; i < 26; i++) { const a = rand(0, 7), v = rand(80, 260); fx.push({ k: "conf", x: H_.cup[0], y: H_.cup[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(2, 4), color: [COL.chip, COL.flag, "#ffb020"][i % 3], life: 0.9, max: 0.9 }); }
}
function ring(x, y, color, r) { fx.push({ k: "ring", x, y, color, r0: 4, r1: r, life: 0.35, max: 0.35 }); }
function thud(x, y, v) { fx.push({ k: "ring", x, y, color: "rgba(29,29,31,0.3)", r0: 2, r1: Math.min(22, v / 30), life: 0.25, max: 0.25 }); }

/* ------------------------------------------------------------------ *
 * Drawing
 * ------------------------------------------------------------------ */
function draw() {
  ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H);
  const { z, ox, oy } = view();
  ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z);
  const o = H_.outline;
  const path = () => { ctx.beginPath(); o.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
  // course felt with mowing stripes
  ctx.save(); path(); ctx.clip();
  ctx.fillStyle = COL.felt; ctx.fillRect(cam.x0, cam.y0, cam.x1 - cam.x0, cam.y1 - cam.y0);
  ctx.fillStyle = COL.felt2; for (let y = cam.y0; y < cam.y1; y += 80) ctx.fillRect(cam.x0, y, cam.x1 - cam.x0, 40);
  for (const r of H_.sand || []) { ctx.fillStyle = COL.sand; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 28); ctx.fill(); }
  for (const r of H_.water || []) {
    ctx.fillStyle = COL.water; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 20); ctx.fill();
    ctx.strokeStyle = COL.water2; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const y = r.y + 25 + i * 28, off = Math.sin(time * 2 + i) * 10; ctx.beginPath(); ctx.moveTo(r.x + 30 + off, y); ctx.lineTo(r.x + r.w * 0.5 + off, y); ctx.stroke(); }
  }
  ctx.restore();
  // walls
  path(); ctx.lineWidth = 10; ctx.strokeStyle = COL.wall; ctx.lineJoin = "round"; ctx.stroke();
  for (const b of H_.blocks || []) { ctx.fillStyle = COL.wall; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 6); ctx.fill(); }
  for (const [bx, by, br] of H_.bumpers || []) {
    ctx.fillStyle = COL.bumper; ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.beginPath(); ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.35, 0, 7); ctx.fill();
  }
  // cup + flag
  const [cx, cy] = H_.cup;
  ctx.fillStyle = "rgba(0,0,0,0.12)"; ctx.beginPath(); ctx.arc(cx, cy + 2, CUP + 3, 0, 7); ctx.fill();
  ctx.fillStyle = COL.cup; ctx.beginPath(); ctx.arc(cx, cy, CUP, 0, 7); ctx.fill();
  const wave = Math.sin(time * 4) * 4;
  ctx.strokeStyle = COL.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + 2, cy); ctx.lineTo(cx + 2, cy - 64); ctx.stroke();
  ctx.fillStyle = COL.flag; ctx.beginPath(); ctx.moveTo(cx + 3, cy - 64); ctx.quadraticCurveTo(cx + 22, cy - 60 + wave, cx + 36, cy - 54 + wave); ctx.lineTo(cx + 3, cy - 44); ctx.closePath(); ctx.fill();
  // spinning blades (PC fan arms)
  for (const b of bladeSegs(time)) {
    ctx.strokeStyle = COL.ink; ctx.lineWidth = 12; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(...b.a); ctx.lineTo(...b.b); ctx.stroke();
    ctx.fillStyle = COL.flag; ctx.beginPath(); ctx.arc(b.c.x, b.c.y, 9, 0, 7); ctx.fill();
  }
  // aim guide: dotted line + power ring, pointing where the ball will go
  if (aim && state === "aim") {
    const p = power(), len = 40 + p.k * 220;
    ctx.fillStyle = p.k > 0.85 ? COL.flag : COL.ink;
    for (let d = BR + 10; d < len; d += 14) { ctx.globalAlpha = 1 - d / (len + 40); ctx.beginPath(); ctx.arc(ball.x + p.dx * d, ball.y + p.dy * d, 3.2, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = p.k > 0.85 ? COL.flag : COL.ink; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ball.x, ball.y, BR + 8, -Math.PI / 2, -Math.PI / 2 + p.k * Math.PI * 2); ctx.stroke();
  }
  // the ball: Carter
  if (ball.scale > 0) {
    ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.beginPath(); ctx.ellipse(ball.x + 3, ball.y + 4, BR * ball.scale, BR * 0.8 * ball.scale, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(ball.x, ball.y); ctx.scale(ball.scale, ball.scale); ctx.rotate(ball.rot);
    ctx.beginPath(); ctx.arc(0, 0, BR, 0, 7); ctx.closePath(); ctx.fillStyle = "#8a5a40"; ctx.fill();
    if (face.complete && face.naturalWidth) { ctx.save(); ctx.clip(); ctx.drawImage(face, 104 - 90, 134 - 90, 180, 180, -BR, -BR, BR * 2, BR * 2); ctx.restore(); }
    ctx.lineWidth = 3; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, BR, 0, 7); ctx.stroke();
    ctx.restore();
  }
  for (const f of fx) {
    const a = Math.max(0, f.life / f.max);
    ctx.globalAlpha = a;
    if (f.k === "ring") { const kk = 1 - a; ctx.strokeStyle = f.color; ctx.lineWidth = 3 * a + 0.5; ctx.beginPath(); ctx.arc(f.x, f.y, lerp(f.r0, f.r1, 1 - (1 - kk) ** 3), 0, 7); ctx.stroke(); }
    if (f.k === "drop") { ctx.fillStyle = COL.water2; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); }
    if (f.k === "conf") { ctx.fillStyle = f.color; ctx.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2); }
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // HUD: hole · par, strokes
  ctx.textAlign = "center"; ctx.fillStyle = "#8a857c"; ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillText(`HOLE ${hole + 1}/9 · PAR ${H_.par}`, W / 2, 26);
  ctx.fillStyle = COL.ink; ctx.font = "800 30px system-ui, sans-serif"; ctx.fillText(strokes, W / 2, 58);
  if (msg) {
    ctx.globalAlpha = Math.min(1, msg.t * 2); ctx.fillStyle = msg.good === false ? COL.ink : msg.text === "+1" ? COL.flag : COL.chip;
    ctx.font = "800 34px system-ui"; ctx.fillText(msg.text, W / 2, H * 0.45); ctx.globalAlpha = 1;
  }
  if (hole === 0 && strokes === 0 && !aim) { ctx.fillStyle = "#8a857c"; ctx.font = "600 13px system-ui"; ctx.fillText("drag back anywhere, let go to putt", W / 2, H - 22); }
}

let last = performance.now(), acc = 0;
function frame(now) {
  const real = Math.min(0.05, (now - last) / 1000); last = now;
  acc += real;
  while (acc >= 1 / 240) { step(1 / 240); acc -= 1 / 240; }
  draw();
  requestAnimationFrame(frame);
}
resize();
newRound();
requestAnimationFrame(frame);
