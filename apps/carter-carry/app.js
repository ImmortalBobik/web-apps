// Carter Carry — Carter pushes a hand truck stacked with PC-part boxes to his studio doors.
// He walks on his own; the stack is an inverted pendulum and you tilt the hand truck to keep
// it up. Bumps, cables, the studio cat and desk fans knock it about. Every door adds a box and pace.
import { POSE, KEYS, walkPose, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TOUCH = matchMedia("(pointer: coarse)").matches;
let W = 0, H = 0, DPR = 1;
function resize() { const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR; }
new ResizeObserver(resize).observe(canvas);

/* ---------- tuning ---------- */
const GP = 300, PUSH = 0.25, DAMP = 1.3, CTRL = 3.4, DEC = 560, TIP = 1.05, GAP = 1150, BOX_H = 46, BOX_W = 74, STEP = 1 / 240;
const KINDS = [
  { c: "#ff5a4e", t: "GPU" }, { c: "#4c6ef5", t: "CPU" }, { c: "#14b8a6", t: "RAM" }, { c: "#ffb020", t: "PSU" },
  { c: "#8b5cf6", t: "SSD" }, { c: "#2b2d33", t: "CASE", w: 1.15, h: 1.25 }, { c: "#e3e7ee", t: "FAN", ink: "#1d1d1f" },
];

/* ---------- state ---------- */
let gustT = 1, state = "menu", T = 0, x = 0, v = 0, acc = 0, th = 0, w = 0, boxes = [], delivered = 0, best = 0, nextDoor = GAP, things = [], fx = [], flying = [], shake = 0, mood = { kind: "idle", t: 0 }, camX = 0, hop = 0, panic = 0, endT = 0;
try { best = +localStorage.getItem("carter-carry-best") || 0; } catch {}
const carter = { kind: "carter", size: 1, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, sad: false, walk: 0 };

function pickBox(i) { const k = KINDS[(i * 3 + Math.floor(rand(0, 7))) % KINDS.length]; return { ...k, w: (k.w || 1) * BOX_W * rand(0.85, 1), h: (k.h || 1) * BOX_H * rand(0.85, 1), off: rand(-6, 6) }; }
const stackLen = () => 40 + boxes.reduce((a, b) => a + b.h, 0) * 0.55;
function plan(from) {
  // obstacles between this door and the next
  const n = Math.min(4, 1 + Math.floor(delivered / 2)), kinds = ["bump", "cable", "cat", "fan"].slice(0, 1 + Math.min(3, delivered));
  for (let i = 0; i < n; i++) {
    const k = kinds[Math.floor(Math.random() * kinds.length)], px = from + 260 + ((GAP - 420) * (i + rand(0.1, 0.9))) / n;
    if (k === "cat") things.push({ k, x: px, dir: Math.random() < 0.5 ? -1 : 1, t: rand(0, 6), hit: false });
    else if (k === "fan") things.push({ k, x: px, w: 220, dir: Math.random() < 0.5 ? -1 : 1 });
    else things.push({ k, x: px, hit: false });
  }
}
function start() {
  audio(); state = "play"; x = 0; v = 0; acc = 0; th = 0; w = 0; delivered = 0; nextDoor = GAP; things = []; fx = []; flying = []; endT = 0; mood = { kind: "idle", t: 0 };
  boxes = [0, 1, 2].map(pickBox); plan(0); camX = 0; v = 120;
  $("#ui").classList.add("hide");
}

/* ---------- input ---------- */
const key = { left: 0, right: 0 }, sides = new Map();
addEventListener("keydown", (e) => {
  if (state !== "play" && (e.code === "Space" || e.code === "Enter") && !e.repeat) { e.preventDefault(); start(); return; }
  if (e.code === "ArrowRight" || e.code === "KeyD") { key.right = 1; e.preventDefault(); }
  if (e.code === "ArrowLeft" || e.code === "KeyA") { key.left = 1; e.preventDefault(); }
});
addEventListener("keyup", (e) => { if (e.code === "ArrowRight" || e.code === "KeyD") key.right = 0; if (e.code === "ArrowLeft" || e.code === "KeyA") key.left = 0; });
addEventListener("blur", () => { key.left = key.right = 0; sides.clear(); });
const wrap = $("#wrap");
wrap.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a") || state !== "play") return; sides.set(e.pointerId, e.clientX < W / 2 ? "left" : "right"); try { wrap.setPointerCapture(e.pointerId); } catch {} });
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => sides.delete(e.pointerId));
const held = (s) => key[s] || [...sides.values()].includes(s);
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = TOUCH ? "hold left / right to tilt · keep the stack up" : "← → tilt the stack · keep it up";

/* ---------- sound ---------- */
let ac, noise;
function audio() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } ac.resume(); } catch {} }
function tone(f, len, vol = 0.08, type = "square", f2) { if (!ac || ac.state !== "running") return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function thud(vol = 0.3, len = 0.25) { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = "lowpass"; f.frequency.value = 600; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t); n.stop(t + len); }

/* ---------- physics ---------- */
function topple() {
  state = "dropped"; endT = 0; mood = { kind: "sad", t: 99 }; shake = 0.5; thud(0.5, 0.6);
  // send every box flying from where it sat on the stack
  let h = 0; const u = { x: Math.sin(th), y: -Math.cos(th) }, p = { x: Math.cos(th), y: Math.sin(th) };
  for (const b of boxes) {
    const cy = h + b.h / 2, bx = x + p.x * (b.w / 2 + 6) + u.x * (cy + 18), by = -14 + p.y * (b.w / 2 + 6) + u.y * (cy + 18);
    flying.push({ ...b, x: bx, y: by, vx: v * 0.6 + w * cy * Math.cos(th) + rand(-80, 80), vy: w * cy * Math.sin(th) - rand(50, 250), a: th, av: w + rand(-3, 3) });
    h += b.h;
  }
  boxes = [];
}
function sim(dt) {
  T += dt; mood.t -= dt; shake = Math.max(0, shake - dt); hop = Math.max(0, hop - dt * 4);
  for (const f of flying) { f.vy += 1500 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.av * dt; if (f.y > -f.h / 2) { f.y = -f.h / 2; if (f.vy > 120) thud(0.15, 0.1); f.vy *= -0.3; f.vx *= 0.7; f.av *= 0.5; f.a = lerp(f.a, Math.round(f.a / (Math.PI / 2)) * (Math.PI / 2), 0.2); } }
  if (state === "dropped") { v *= Math.exp(-dt * 4); x += v * dt; endT += dt; if (endT > 1.8) over(); return; }
  if (state !== "play") return;
  // Carter's pushing
  const tilt = held("right") - held("left"), v0 = v, cruise = Math.min(340, 170 + delivered * 18);
  v += clamp(cruise - v, -DEC * dt * 0.4, DEC * dt * 0.4);
  acc = (v - v0) / dt; x += v * dt;
  // the stack: an inverted pendulum riding on the hand truck
  const L = stackLen();
  let tq = (GP / L) * Math.sin(th) - ((PUSH * acc) / L) * Math.cos(th) - DAMP * w + tilt * CTRL * Math.sqrt(3 / boxes.length) + Math.sin(T * 1.3) * 0.12 * (1 + delivered * 0.1);
  // random wobbles that get stronger the further he gets (a taller stack is also slower to steer)
  gustT -= dt; if (gustT <= 0) { gustT = rand(0.8, 2) / (1 + delivered * 0.05); w += (Math.random() < 0.5 ? -1 : 1) * rand(0.25, 0.45) * (1 + delivered * 0.12); }
  for (const o of things) {
    if (o.k === "fan" && Math.abs(x - o.x) < o.w / 2) { tq += o.dir * 1.1; if (Math.random() < dt * 30) fx.push({ k: "wind", x: o.x - o.dir * 120 + rand(-30, 30), y: rand(-320, -60), vx: o.dir * rand(250, 400), vy: 0, life: 0.5 }); }
    if ((o.k === "bump" || o.k === "cable") && !o.hit && x > o.x) { o.hit = true; const kick = (o.k === "bump" ? 0.0028 : 0.0016) * Math.abs(v); w -= kick * Math.sign(v || 1); hop = 1; thud(0.2 + Math.abs(v) / 2000, 0.12); }
    if (o.k === "cat" && !o.hit && Math.abs(x + 4 - o.cx) < 30) { o.hit = true; w += rand(-1, 1) > 0 ? 0.9 : -0.9; v *= 0.5; tone(900, 0.25, 0.08, "sine", 600); hop = 1; }
  }
  w += tq * dt; th += w * dt;
  panic = lerp(panic, Math.abs(th) > 0.55 ? 1 : 0, 1 - Math.exp(-dt * 8));
  if (Math.abs(th) > TIP) return topple();
  // the doors
  if (x > nextDoor) {
    delivered++; mood = { kind: "win", t: 0.8 }; [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.12, 0.07), i * 70));
    for (let i = 0; i < 22; i++) fx.push({ k: "conf", x: nextDoor + rand(-40, 40), y: rand(-330, -200), vx: rand(-200, 200), vy: rand(-250, 0), c: KINDS[i % 5].c, life: 1.2, a: rand(0, 6) });
    if (boxes.length < 8) boxes.push(pickBox(delivered + 3));
    things = things.filter((o) => o.x > x - 600); plan(nextDoor); nextDoor += GAP;
  }
  for (const o of things) if (o.k === "cat") { o.t += dt; o.cx = o.x + Math.sin(o.t * 0.9) * 90; o.dir = Math.cos(o.t * 0.9) > 0 ? 1 : -1; }
}
function over() {
  state = "over"; const isBest = delivered > best;
  if (isBest) { best = delivered; try { localStorage.setItem("carter-carry-best", String(best)); } catch {} }
  $("#big").textContent = `${delivered} 📦`; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const OUT = "#141416";
function drawBox(b, cx, cy, a) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-b.w / 2 - 3, -b.h / 2 - 3, b.w + 6, b.h + 6, 6); ctx.fill();
  ctx.fillStyle = "#d9b98a"; ctx.beginPath(); ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 4); ctx.fill();
  ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2 + b.h * 0.28, b.w, b.h * 0.44);
  ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, 5);
  ctx.fillStyle = b.ink || "#fff"; ctx.font = `800 ${Math.round(b.h * 0.3)}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(b.t, 0, 1); ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(-3, -b.h / 2, 6, b.h * 0.28);
  ctx.restore();
}
// the hand truck and its stack, pivoting on the wheel axle
function drawTruck() {
  const bx = x, by = -14, u = { x: Math.sin(th), y: -Math.cos(th) }, p = { x: Math.cos(th), y: Math.sin(th) };
  ctx.strokeStyle = OUT; ctx.lineCap = "round"; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + u.x * 128, by + u.y * 128); ctx.lineTo(bx + u.x * 136 - p.x * 18, by + u.y * 136 - p.y * 18); ctx.stroke();
  ctx.strokeStyle = "#ff5a4e"; ctx.lineWidth = 5; ctx.stroke();
  ctx.strokeStyle = OUT; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(bx - p.x * 2, by - p.y * 2); ctx.lineTo(bx + p.x * (BOX_W + 14), by + p.y * (BOX_W + 14)); ctx.stroke();
  let h = 0;
  for (const b of boxes) { const cy = h + b.h / 2; drawBox(b, bx + p.x * (b.w / 2 + 6 + b.off * 0.3) + u.x * (cy + 4), by + p.y * (b.w / 2 + 6 + b.off * 0.3) + u.y * (cy + 4), th); h += b.h; }
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(bx, by, 15, 0, 7); ctx.fill(); ctx.fillStyle = "#9aa0aa"; ctx.beginPath(); ctx.arc(bx, by, 9, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(bx, by); ctx.rotate(x / 15); ctx.fillStyle = OUT; ctx.fillRect(-1.5, -9, 3, 18); ctx.restore();
  return { x: bx + u.x * 136 - p.x * 18, y: by + u.y * 136 - p.y * 18 };
}
function poseCarter(grip, dt) {
  const base = state === "play" ? (panic > 0.5 ? POSE.panic : POSE.push) : mood.kind === "sad" ? POSE.sad : POSE.guard;
  let target = base;
  if (mood.t > 0 && mood.kind === "win") target = POSE.win;
  if (state === "play" && Math.abs(v) > 20) { const wp = walkPose(carter.walk, clamp(Math.abs(v) / 300, 0.3, 1)); target = { ...wp, lean: base.lean, head: base.head }; }
  const k = 1 - Math.exp(-dt * 14); for (const n of KEYS) carter.rig[n] = lerp(carter.rig[n], target[n], k);
  carter.walk += v * dt * 0.035;
  // hands on the handle (unless cheering or it's all on the floor)
  if (state === "play" && !(mood.t > 0 && mood.kind === "win")) {
    const j = joints(carter.rig), L = 22 * 1.3;
    for (const [a, e, arm] of [["a0", "e0", j.A0], ["a1", "e1", j.A1]]) {
      const sx = arm.sh.x, sy = arm.sh.y, hx = (grip.x - carter.x) / carter.size - (a === "a1" ? 6 : 0), hy = (grip.y - carter.y) / carter.size;
      const dx = hx - sx, dy = hy - sy, d = clamp(Math.hypot(dx, dy), 1, 2 * L - 0.5), ang = Math.atan2(dx, dy), bend = Math.acos(clamp(d / (2 * L), -1, 1));
      carter.rig[a] = ang + bend; carter.rig[e] = -2 * bend;
    }
  }
  carter.sad = mood.kind === "sad" && mood.t > 0;
}
function drawThing(o) {
  if (o.k === "bump") { ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(o.x, 0, 40, 11, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = "#ffb020"; ctx.beginPath(); ctx.ellipse(o.x, 0, 36, 8, 0, Math.PI, 0); ctx.fill(); for (let i = -2; i <= 2; i++) { ctx.fillStyle = OUT; ctx.fillRect(o.x + i * 14 - 3, -7, 6, 6); } }
  else if (o.k === "cable") { ctx.strokeStyle = OUT; ctx.lineWidth = 9; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(o.x - 60, -3); ctx.bezierCurveTo(o.x - 20, -16, o.x + 20, 6, o.x + 60, -4); ctx.stroke(); ctx.strokeStyle = "#4c6ef5"; ctx.lineWidth = 5; ctx.stroke(); }
  else if (o.k === "fan") {
    const fx_ = o.x - o.dir * 150; ctx.fillStyle = OUT; ctx.fillRect(fx_ - 4, -80, 8, 80); ctx.beginPath(); ctx.ellipse(fx_, -2, 26, 6, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(fx_, -100, 32, 0, 7); ctx.fill(); ctx.fillStyle = "#e3e7ee"; ctx.beginPath(); ctx.arc(fx_, -100, 27, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(fx_, -100); ctx.scale(0.35, 1); ctx.rotate(T * 25); ctx.fillStyle = "#9aa0aa"; for (let i = 0; i < 3; i++) { ctx.rotate((Math.PI * 2) / 3); ctx.beginPath(); ctx.ellipse(12, 0, 12, 6, 0, 0, 7); ctx.fill(); } ctx.restore();
  } else if (o.k === "cat") {
    const cx = o.cx ?? o.x, d = o.dir, bob = Math.abs(Math.sin(o.t * 8)) * 3;
    ctx.save(); ctx.translate(cx, -bob); ctx.scale(d, 1);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(0, -22, 30, 17, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(26, -38, 15, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(17, -48); ctx.lineTo(20, -62); ctx.lineTo(28, -51); ctx.fill(); ctx.beginPath(); ctx.moveTo(30, -51); ctx.lineTo(37, -62); ctx.lineTo(38, -46); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = OUT; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(-28, -26); ctx.quadraticCurveTo(-48, -40 + Math.sin(o.t * 4) * 8, -44, -58); ctx.stroke();
    for (const lx of [-16, 14]) { ctx.beginPath(); ctx.moveTo(lx, -10); ctx.lineTo(lx + Math.sin(o.t * 10 + lx) * 6, 0); ctx.stroke(); }
    ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.arc(31, -40, 3, 0, 7); ctx.fill();
    ctx.restore();
  }
}
function drawDoor(dx) {
  ctx.fillStyle = OUT; ctx.fillRect(dx - 60, -300, 120, 300); ctx.fillStyle = "#2b2d33"; ctx.fillRect(dx - 52, -292, 104, 292);
  ctx.fillStyle = "#14b8a6"; ctx.fillRect(dx + 30, -150, 8, 18);
  // the studio sign: red play button, Carter's channel
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(dx - 44, -360, 88, 52, 12); ctx.fill(); ctx.fillStyle = "#ff3b30"; ctx.beginPath(); ctx.roundRect(dx - 40, -356, 80, 44, 10); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(dx - 9, -345); ctx.lineTo(dx + 13, -334); ctx.lineTo(dx - 9, -323); ctx.fill();
  ctx.fillStyle = "rgba(255,59,48,.12)"; ctx.beginPath(); ctx.ellipse(dx, 0, 90, 14, 0, 0, 7); ctx.fill();
}
function draw(dt) {
  const z = Math.min(H / 600, W / 760, 1.6), floorY = H * (TOUCH ? 0.72 : 0.8);
  camX = lerp(camX, x + 120 + v * 0.3, 1 - Math.exp(-dt * 4));
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = "#efe6d8"; ctx.fillRect(0, 0, W, H);
  const s = shake * 14; ctx.setTransform(DPR * z, 0, 0, DPR * z, (W / 2 - camX * z + rand(-s, s)) * DPR, (floorY + rand(-s, s)) * DPR);
  const left = camX - W / 2 / z - 100, right = camX + W / 2 / z + 100;
  // hallway wall: skirting, wall lamps, posters of PC parts
  ctx.fillStyle = "#e5d7c3"; ctx.fillRect(left, -520, right - left, 520);
  for (let px = Math.floor(left / 380) * 380; px < right; px += 380) {
    ctx.fillStyle = "rgba(255,240,200,.55)"; ctx.beginPath(); ctx.moveTo(px + 60, -440); ctx.lineTo(px + 20, -330); ctx.lineTo(px + 100, -330); ctx.fill();
    ctx.fillStyle = OUT; ctx.fillRect(px + 48, -450, 24, 14);
    const k = KINDS[Math.abs(Math.floor(px / 380)) % KINDS.length]; ctx.fillStyle = OUT; ctx.fillRect(px + 190, -300, 100, 130); ctx.fillStyle = k.c; ctx.fillRect(px + 196, -294, 88, 118);
    ctx.fillStyle = k.ink || "#fff"; ctx.font = "800 24px system-ui"; ctx.textAlign = "center"; ctx.fillText(k.t, px + 240, -228);
  }
  ctx.fillStyle = "#c9b79c"; ctx.fillRect(left, -34, right - left, 34); ctx.fillStyle = "#8a7356"; ctx.fillRect(left, 0, right - left, 500);
  ctx.fillStyle = "rgba(0,0,0,.08)"; for (let px = Math.floor(left / 90) * 90; px < right; px += 90) ctx.fillRect(px, 0, 3, 500);
  for (let d = GAP * Math.max(1, Math.floor(left / GAP)); d < right + 200; d += GAP) drawDoor(d);
  for (const o of things) if (o.x > left - 200 && o.x < right + 200) drawThing(o);
  // Carter behind the hand truck
  ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(x - 20, 4, 110, 10, 0, 0, 7); ctx.fill();
  const grip = gripPos();
  carter.x = x - 62; carter.y = -hop * 8; poseCarter(grip, dt);
  // Carter is drawn in front of the stack so his face never hides behind the boxes
  drawTruck();
  drawFighter(ctx, carter, T);
  for (const f of flying) drawBox(f, f.x, f.y, f.a);
  for (const p of fx) {
    ctx.globalAlpha = clamp(p.life * 2, 0, 1);
    if (p.k === "wind") { ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.08, p.y); ctx.stroke(); }
    else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a + T * 6); ctx.fillStyle = p.c; ctx.fillRect(-5, -2.5, 10, 5); ctx.restore(); }
  }
  ctx.globalAlpha = 1;
  // HUD
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== "menu") {
    ctx.textAlign = "center"; ctx.fillStyle = "#1d1d1f"; ctx.font = "800 32px system-ui"; ctx.fillText(`${delivered}`, W / 2, 42);
    // progress to the next studio door
    const bw = Math.min(220, W - 160), k = clamp(1 - (nextDoor - x) / GAP, 0, 1);
    ctx.fillStyle = "rgba(29,29,31,.12)"; ctx.beginPath(); ctx.roundRect(W / 2 - bw / 2, 54, bw, 8, 4); ctx.fill();
    ctx.fillStyle = "#ff3b30"; ctx.beginPath(); ctx.roundRect(W / 2 - bw / 2, 54, Math.max(8, bw * k), 8, 4); ctx.fill();
    // tilt gauge so you can read the wobble at a glance
    const g = clamp(th / TIP, -1, 1); ctx.fillStyle = "rgba(29,29,31,.12)"; ctx.beginPath(); ctx.roundRect(W / 2 - 50, 70, 100, 6, 3); ctx.fill();
    ctx.fillStyle = Math.abs(g) > 0.55 ? "#ff3b30" : "#1d1d1f"; ctx.beginPath(); ctx.arc(W / 2 + g * 50, 73, 6, 0, 7); ctx.fill();
  }
}
// where the hand-truck handle is, for Carter's hands
function gripPos() { const u = { x: Math.sin(th), y: -Math.cos(th) }, p = { x: Math.cos(th), y: Math.sin(th) }; return { x: x + u.x * 136 - p.x * 18, y: -14 + u.y * 136 - p.y * 18 }; }

let last = performance.now(), accT = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; accT += dt;
  while (accT >= STEP) { sim(STEP); accT -= STEP; }
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === "conf") p.vy += 500 * dt; } fx = fx.filter((p) => p.life > 0);
  draw(dt); requestAnimationFrame(frame);
}
resize(); boxes = [0, 1, 2].map(pickBox);
requestAnimationFrame(frame);
