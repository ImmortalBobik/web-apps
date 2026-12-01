// Carter Drift — minimalist top-down racer. Drift around the circuit, set a best lap,
// then race the ghost of that lap. Arrow keys / WASD; on phones hold left/right to steer
// (the gas is automatic), hold both sides to brake.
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

const COL = { grass: "#dfe8d3", grass2: "#d5e0c7", road: "#3a3d44", edge: "#2d3036", line: "#f1f3f5", curbA: "#ff5a4e", curbB: "#ffffff", car: "#ff5a4e", carDark: "#d9443a", ink: "#1d1d1f", ghost: "#4c6ef5", skid: "rgba(30,30,34,0.16)", smoke: "#f1f3f5", tree: "#b5c9a0", tree2: "#9fb88a" };
const face = new Image();
face.src = "carter.png";
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, k) => a + (b - a) * k;
const ROAD = 64; // half width

/* ------------------------------------------------------------------ *
 * Track: a closed Catmull-Rom spline through control points
 * ------------------------------------------------------------------ */
const CTRL = [[0, 0], [600, -40], [980, 120], [1060, 460], [820, 640], [520, 560], [380, 760], [560, 1020], [380, 1220], [-80, 1180], [-360, 900], [-260, 560], [-420, 300], [-300, 40]];
const TRACK = [];
(function build() {
  const n = CTRL.length, per = 40;
  for (let i = 0; i < n; i++) {
    const p0 = CTRL[(i - 1 + n) % n], p1 = CTRL[i], p2 = CTRL[(i + 1) % n], p3 = CTRL[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      TRACK.push({ x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  for (let i = 0; i < TRACK.length; i++) {
    const a = TRACK[(i - 1 + TRACK.length) % TRACK.length], b = TRACK[(i + 1) % TRACK.length];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    TRACK[i].tx = (b.x - a.x) / l; TRACK[i].ty = (b.y - a.y) / l;
  }
})();
const N = TRACK.length;
const CHECKS = 8; // checkpoints evenly around the lap

// trees scattered off the road
const TREES = [];
for (let i = 0; i < 160; i++) {
  const x = rand(-800, 1500), y = rand(-500, 1650);
  let near = Infinity;
  for (let k = 0; k < N; k += 4) near = Math.min(near, Math.hypot(TRACK[k].x - x, TRACK[k].y - y));
  if (near > ROAD + 70) TREES.push({ x, y, r: rand(16, 30) });
}

function nearest(x, y, hint) {
  let best = hint, bd = Infinity;
  for (let k = -40; k <= 40; k++) {
    const i = (hint + k + N) % N, d = (TRACK[i].x - x) ** 2 + (TRACK[i].y - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return { i: best, d: Math.sqrt(bd) };
}

/* ------------------------------------------------------------------ *
 * State
 * ------------------------------------------------------------------ */
let best = null, bestGhost = null;
try { const s = JSON.parse(localStorage.getItem("carter-drift") || "null"); if (s) { best = s.best; bestGhost = s.ghost; } } catch {}

let state = "ready", car, skids, smoke, lap, lapT, lastLap, nextCheck, countdown, rec, ghostT, flash, cam, totalT;
function reset() {
  const s = TRACK[0];
  car = { x: s.x - s.tx * 30, y: s.y - s.ty * 30, a: Math.atan2(s.ty, s.tx), vx: 0, vy: 0, steer: 0, hint: 0, drift: 0, off: false };
  skids = []; smoke = []; lap = 0; lapT = 0; lastLap = null; nextCheck = 1; rec = []; ghostT = 0; flash = 0; totalT = 0;
  cam = { x: car.x, y: car.y, z: 1 };
}

/* ------------------------------------------------------------------ *
 * Input
 * ------------------------------------------------------------------ */
const keys = {};
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  keys[k] = true;
  if (state === "ready" || state === "over") start();
});
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
const touches = new Map();
canvas.addEventListener("pointerdown", (e) => { touches.set(e.pointerId, e.clientX); if (state !== "race" && state !== "count") start(); });
canvas.addEventListener("pointermove", (e) => { if (touches.has(e.pointerId)) touches.set(e.pointerId, e.clientX); });
const up = (e) => touches.delete(e.pointerId);
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
addEventListener("blur", () => { for (const k in keys) keys[k] = false; touches.clear(); });

function controls() {
  let left = keys.arrowleft || keys.a, right = keys.arrowright || keys.d, gas = keys.arrowup || keys.w, brake = keys.arrowdown || keys.s || keys[" "];
  if (touches.size) {
    let l = 0, r = 0;
    for (const x of touches.values()) (x < innerWidth / 2 ? l++ : r++);
    if (l && r) brake = true; else { left = left || l > 0; right = right || r > 0; }
    gas = !brake;
  }
  return { steer: (right ? 1 : 0) - (left ? 1 : 0), gas: !!gas, brake: !!brake };
}

function start() {
  reset();
  state = "count"; countdown = 3;
  $("#ui").classList.add("hide");
}

/* ------------------------------------------------------------------ *
 * Physics
 * ------------------------------------------------------------------ */
function update(dt) {
  if (state === "count") { countdown -= dt; if (countdown <= 0) { state = "race"; flash = 0.4; } }
  const c = controls();
  const racing = state === "race";
  const fx = Math.cos(car.a), fy = Math.sin(car.a);
  let fwd = car.vx * fx + car.vy * fy, lat = -car.vx * fy + car.vy * fx;
  const speed = Math.hypot(car.vx, car.vy);

  // steering: tighter at low speed, smoothed
  car.steer = lerp(car.steer, racing ? c.steer : 0, 1 - Math.exp(-dt * 10));
  const turn = car.steer * Math.min(1, speed / 120) * (2.6 - Math.min(1.1, speed / 600)) * (fwd >= 0 ? 1 : -1);
  car.a += turn * dt;

  // throttle / brake / reverse
  if (racing && c.gas) fwd += 520 * dt;
  if (racing && c.brake) fwd -= (fwd > 0 ? 900 : 300) * dt;
  fwd *= Math.exp(-dt * (car.off ? 2.2 : 0.35));
  fwd = Math.max(-160, Math.min(car.off ? 260 : 640, fwd));

  // grip: sideways velocity bleeds off — less grip at speed with hard steering = drift
  const drifting = Math.abs(car.steer) > 0.5 && speed > 330 && (c.brake || Math.abs(lat) > 60);
  const grip = car.off ? 6 : drifting ? 2.2 : 9;
  lat *= Math.exp(-dt * grip);
  car.drift = lerp(car.drift, Math.min(1, Math.abs(lat) / 140), 1 - Math.exp(-dt * 8));

  car.vx = fwd * fx - lat * fy; car.vy = fwd * fy + lat * fx;
  car.x += car.vx * dt; car.y += car.vy * dt;

  // track position, off-road, checkpoints & laps
  const near = nearest(car.x, car.y, car.hint);
  car.hint = near.i; car.off = near.d > ROAD;
  if (near.d > ROAD + 160) { // way off: nudge back toward the track
    const t = TRACK[near.i]; car.x = lerp(car.x, t.x, dt * 2); car.y = lerp(car.y, t.y, dt * 2);
  }
  if (racing) {
    lapT += dt; totalT += dt;
    const seg = Math.floor((near.i / N) * CHECKS);
    if (seg === nextCheck % CHECKS && nextCheck < CHECKS) nextCheck++;
    if (nextCheck >= CHECKS && seg === 0 && near.i < N / CHECKS / 2) finishLap();
    // record for the ghost (30 Hz)
    if (!rec.length || lapT - rec[rec.length - 1][0] >= 1 / 30) rec.push([lapT, Math.round(car.x), Math.round(car.y), +car.a.toFixed(3)]);
  }

  // skid marks + smoke from the rear wheels while sliding
  if (car.drift > 0.35 || (c.brake && speed > 250)) {
    for (const s of [-1, 1]) {
      const wx = car.x - fx * 18 - fy * s * 12, wy = car.y - fy * 18 + fx * s * 12;
      skids.push({ x: wx, y: wy, a: car.a, life: 6 });
      if (Math.random() < 0.5) smoke.push({ x: wx, y: wy, vx: rand(-30, 30) - car.vx * 0.1, vy: rand(-30, 30) - car.vy * 0.1, r: rand(5, 9), life: rand(0.5, 0.9), max: 0.9 });
    }
  }
  if (car.off && speed > 120 && Math.random() < 0.4) smoke.push({ x: car.x - fx * 20, y: car.y - fy * 20, vx: rand(-20, 20), vy: rand(-20, 20), r: rand(4, 7), life: 0.5, max: 0.5, dirt: true });
  if (skids.length > 1600) skids.splice(0, skids.length - 1600);
  for (const s of skids) s.life -= dt;
  skids = skids.filter((s) => s.life > 0);
  for (const p of smoke) { p.x += p.vx * dt; p.y += p.vy * dt; p.r += 18 * dt; p.life -= dt; }
  smoke = smoke.filter((p) => p.life > 0);

  // camera: look ahead in the direction of travel, zoom out with speed
  const look = 0.35;
  cam.x = lerp(cam.x, car.x + car.vx * look, 1 - Math.exp(-dt * 4));
  cam.y = lerp(cam.y, car.y + car.vy * look, 1 - Math.exp(-dt * 4));
  const baseZ = Math.min(1.15, Math.max(0.7, Math.min(W, H) / 640));
  cam.z = lerp(cam.z, baseZ * (1 - Math.min(0.22, speed / 2600)), 1 - Math.exp(-dt * 2));
  flash = Math.max(0, flash - dt);
}
function finishLap() {
  lastLap = lapT;
  const isBest = !best || lapT < best;
  if (isBest) {
    best = lapT; bestGhost = rec;
    try { localStorage.setItem("carter-drift", JSON.stringify({ best, ghost: bestGhost })); } catch {}
  }
  lap++; lapT = 0; nextCheck = 1; rec = []; flash = isBest ? 0.6 : 0.3;
  lapMsg = { text: fmt(lastLap), sub: isBest ? "best lap" : `+${(lastLap - best).toFixed(2)}`, t: 2.2, best: isBest };
}
let lapMsg = null;
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;

/* ------------------------------------------------------------------ *
 * Drawing
 * ------------------------------------------------------------------ */
function trackPath() {
  ctx.beginPath(); ctx.moveTo(TRACK[0].x, TRACK[0].y);
  for (let i = 1; i < N; i++) ctx.lineTo(TRACK[i].x, TRACK[i].y);
  ctx.closePath();
}
function drawTrack() {
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  trackPath(); ctx.strokeStyle = COL.grass2; ctx.lineWidth = ROAD * 2 + 70; ctx.stroke();
  trackPath(); ctx.strokeStyle = COL.curbA; ctx.lineWidth = ROAD * 2 + 16; ctx.stroke();
  trackPath(); ctx.strokeStyle = COL.curbB; ctx.setLineDash([18, 18]); ctx.lineWidth = ROAD * 2 + 16; ctx.stroke(); ctx.setLineDash([]);
  trackPath(); ctx.strokeStyle = COL.road; ctx.lineWidth = ROAD * 2; ctx.stroke();
  trackPath(); ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.setLineDash([26, 30]); ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
  // checkered start/finish
  const s = TRACK[0], nx = -s.ty, ny = s.tx;
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(ny, nx));
  for (let i = -8; i < 8; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? "#fff" : COL.ink; ctx.fillRect(i * 8, j * 8 - 8, 8, 8); }
  ctx.restore();
}
function drawCar(x, y, a, alpha, ghost) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(a);
  const L = 50, Wd = 28;
  if (!ghost) { ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.beginPath(); ctx.roundRect(-L / 2 + 3, -Wd / 2 + 4, L, Wd, 9); ctx.fill(); }
  // wheels (front ones turn with steering)
  ctx.fillStyle = COL.ink;
  for (const [wx, s, front] of [[13, -1, true], [13, 1, true], [-14, -1, false], [-14, 1, false]]) {
    ctx.save(); ctx.translate(wx, s * (Wd / 2 - 1)); if (front && !ghost) ctx.rotate(car.steer * 0.45);
    ctx.beginPath(); ctx.roundRect(-6, -3.5, 12, 7, 2); ctx.fill(); ctx.restore();
  }
  ctx.fillStyle = ghost ? COL.ghost : COL.car; ctx.beginPath(); ctx.roundRect(-L / 2, -Wd / 2, L, Wd, 9); ctx.fill();
  ctx.fillStyle = ghost ? "#3b5bdb" : COL.carDark; ctx.beginPath(); ctx.roundRect(-L / 2 + 4, -Wd / 2 + 3, 9, Wd - 6, 3); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.beginPath(); ctx.roundRect(L / 2 - 12, -Wd / 2 + 4, 6, Wd - 8, 2); ctx.fill();
  if (!ghost) {
    // Carter in the driver's seat — his face stays upright so you can always see him
    ctx.rotate(-a);
    const R = 13;
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.closePath(); ctx.fillStyle = "#8a5a40"; ctx.fill();
    if (face.complete && face.naturalWidth) { ctx.clip(); ctx.drawImage(face, 104 - 90, 134 - 90, 180, 180, -R, -R, R * 2, R * 2); }
    ctx.restore();
    ctx.lineWidth = 2.5; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}
function ghostAt(t) {
  if (!bestGhost || bestGhost.length < 2) return null;
  let lo = 0, hi = bestGhost.length - 1;
  if (t >= bestGhost[hi][0]) return null;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (bestGhost[m][0] <= t) lo = m; else hi = m; }
  const A = bestGhost[lo], B = bestGhost[hi], k = (t - A[0]) / (B[0] - A[0] || 1);
  let da = B[3] - A[3]; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
  return { x: lerp(A[1], B[1], k), y: lerp(A[2], B[2], k), a: A[3] + da * k };
}
function draw() {
  ctx.fillStyle = COL.grass; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
  drawTrack();
  ctx.fillStyle = COL.skid;
  for (const s of skids) { ctx.globalAlpha = Math.min(1, s.life / 2); ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a); ctx.fillRect(-3, -2.5, 6, 5); ctx.restore(); }
  ctx.globalAlpha = 1;
  if (state === "race") { const g = ghostAt(lapT); if (g) drawCar(g.x, g.y, g.a, 0.35, true); }
  for (const p of smoke) { ctx.globalAlpha = (p.life / p.max) * 0.5; ctx.fillStyle = p.dirt ? "#c2b59b" : COL.smoke; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  drawCar(car.x, car.y, car.a, 1, false);
  for (const t of TREES) {
    ctx.fillStyle = "rgba(0,0,0,0.12)"; ctx.beginPath(); ctx.arc(t.x + 5, t.y + 6, t.r, 0, 7); ctx.fill();
    ctx.fillStyle = COL.tree2; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fill();
    ctx.fillStyle = COL.tree; ctx.beginPath(); ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.62, 0, 7); ctx.fill();
  }
  ctx.restore();
  drawHud();
}
function drawHud() {
  ctx.textAlign = "center"; ctx.fillStyle = COL.ink;
  if (state === "race") {
    ctx.font = "800 30px system-ui, sans-serif"; ctx.fillText(fmt(lapT), W / 2, 50);
    ctx.font = "600 13px system-ui, sans-serif"; ctx.fillStyle = "#5f6b55";
    ctx.fillText(`${best ? "best " + fmt(best) : "set a lap"}${lap ? "  ·  lap " + (lap + 1) : ""}`, W / 2, 72);
  }
  if (state === "count") {
    const n = Math.ceil(countdown), k = countdown % 1;
    ctx.font = `800 ${Math.round(90 * (0.8 + k * 0.4))}px system-ui, sans-serif`; ctx.globalAlpha = Math.min(1, k * 2 + 0.2);
    ctx.fillText(n, W / 2, H * 0.42); ctx.globalAlpha = 1;
  }
  if (flash > 0 && state === "race" && !lapMsg) { ctx.font = "800 64px system-ui"; ctx.globalAlpha = flash / 0.4; ctx.fillStyle = COL.car; ctx.fillText("GO", W / 2, H * 0.42); ctx.globalAlpha = 1; }
  if (lapMsg) {
    lapMsg.t -= 1 / 60;
    ctx.globalAlpha = Math.min(1, lapMsg.t);
    ctx.fillStyle = lapMsg.best ? COL.car : COL.ink; ctx.font = "800 44px system-ui"; ctx.fillText(lapMsg.text, W / 2, H * 0.36);
    ctx.font = "700 15px system-ui"; ctx.fillStyle = "#5f6b55"; ctx.fillText(lapMsg.sub, W / 2, H * 0.36 + 26);
    ctx.globalAlpha = 1;
    if (lapMsg.t <= 0) lapMsg = null;
  }
}

let last = performance.now(), acc = 0;
function frame(now) {
  const real = Math.min(0.05, (now - last) / 1000); last = now;
  acc += real;
  while (acc >= 1 / 120) { if (state === "count" || state === "race") update(1 / 120); acc -= 1 / 120; }
  draw();
  requestAnimationFrame(frame);
}

resize();
reset();
requestAnimationFrame(frame);
