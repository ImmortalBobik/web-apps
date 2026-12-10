// Carter Moto — a dirt-bike trials game. The bike is a real little physics model: a rigid
// frame, two sprung wheels with grip, engine torque that lifts the front, and rider lean.
// Land on your wheels; if Carter's head touches the ground, it's a crash.

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TOUCH = matchMedia("(pointer: coarse)").matches;
let W = 0, H = 0, DPR = 1;
function resize() {
  const r = canvas.getBoundingClientRect();
  DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
}
new ResizeObserver(resize).observe(canvas);
const face = new Image(); face.src = "carter.png";

/* ---------- levels ---------- */
// Each level is a list of pieces that extend the ground from the current point.
function build(spec) {
  let x = 0, y = 0; const pts = [{ x: -400, y: -600 }, { x: -400, y: 0 }, { x: 0, y: 0 }], pits = [];
  const to = (nx, ny) => { x = nx; y = ny; pts.push({ x, y }); };
  const P = {
    F: (len) => to(x + len, y),
    S: (len, dy) => { const x0 = x, y0 = y; for (let i = 1; i <= 16; i++) { const t = i / 16; to(x0 + len * t, y0 + dy * (1 - Math.cos(Math.PI * t)) / 2); } },
    H: (len, h) => { const x0 = x, y0 = y; for (let i = 1; i <= 20; i++) { const t = i / 20; to(x0 + len * t, y0 - h * (1 - Math.cos(2 * Math.PI * t)) / 2); } },
    B: (n, len, h) => { for (let i = 0; i < n; i++) P.H(len, h); },
    R: (len, h) => { const x0 = x, y0 = y; for (let i = 1; i <= 10; i++) { const t = i / 10; to(x0 + len * t, y0 - h * t * t); } to(x + 3, y0); },
    G: (w, dy) => { const y0 = y; to(x + 2, y0 + 700); to(x + w, y0 + 700); pits.push([x - w, x]); to(x + 2, y0 + dy); },
    T: (n, w, h) => { for (let i = 0; i < n; i++) { to(x + (h < 0 ? 16 : 3), y + h); to(x + w, y); } }, // stairs
  };
  for (const [k, ...a] of spec) P[k](...a);
  const finish = x + 120; P.F(900); to(x, -600);
  return { pts, finish, deadY: Math.max(...pts.map((p) => p.y)) - 300, pits };
}
const LEVELS = [
  [["F", 500], ["H", 500, 60], ["F", 200], ["S", 600, -120], ["F", 200], ["S", 500, 160], ["F", 250], ["R", 220, 45], ["F", 500], ["H", 420, 80], ["F", 300]],
  [["F", 400], ["B", 6, 150, 24], ["F", 200], ["S", 420, -190], ["F", 150], ["S", 340, 190], ["H", 440, 85], ["H", 440, 85], ["F", 300], ["R", 240, 65], ["F", 450], ["B", 4, 190, 40], ["F", 300]],
  [["F", 450], ["R", 260, 75], ["G", 230, 60], ["F", 350], ["S", 400, -140], ["F", 120], ["R", 200, 40], ["G", 200, 110], ["F", 400], ["H", 600, 170], ["F", 300]],
  [["F", 400], ["T", 5, 130, -17], ["F", 300], ["T", 5, 120, 26], ["F", 200], ["S", 500, -240], ["F", 200], ["T", 3, 170, -18], ["F", 300], ["S", 400, 280], ["F", 300]],
  [["F", 400], ["S", 580, -260], ["F", 160], ["S", 360, 260], ["F", 100], ["S", 420, -250], ["F", 60], ["R", 180, 50], ["G", 230, 220], ["S", 450, 160], ["B", 3, 200, 55], ["F", 300]],
  [["F", 400], ["R", 240, 70], ["G", 220, 70], ["F", 250], ["T", 4, 120, -16], ["F", 150], ["R", 200, 40], ["G", 190, 140], ["B", 5, 170, 36], ["S", 520, -190], ["F", 100], ["S", 350, 230], ["R", 240, 60], ["G", 250, 50], ["F", 300]],
].map(build);

/* ---------- bike ---------- */
const G = 1050, WR = 20, WM = 2.5, WI = 0.5 * WM * WR * WR, CM = 10, CI = 11000, STEP = 1 / 480;
const ANCHOR = [{ x: -44, y: 22 }, { x: 44, y: 22 }];
let bike, rider, lvl = 0, L = LEVELS[0], state = "menu", time = 0, started = false, crashT = 0, fx = [], cam = { x: 0, y: 0 }, T = 0, done = null;
const input = { gas: 0, brake: 0, back: 0, fwd: 0 };
let save = { best: [], open: 1 };
try { save = { ...save, ...JSON.parse(localStorage.getItem("carter-moto") || "{}") }; } catch {}
const store = () => { try { localStorage.setItem("carter-moto", JSON.stringify(save)); } catch {} };

function reset() {
  bike = { x: 60, y: -62, a: 0, vx: 0, vy: 0, w: 0, lean: 0, wheels: ANCHOR.map((q) => ({ x: 60 + q.x, y: -62 + q.y + 2, vx: 0, vy: 0, om: 0, rot: 0, ground: false })) };
  rider = null; time = 0; started = false; crashT = 0; fx = []; done = null;
  cam.x = bike.x; cam.y = bike.y;
}
const world = (lx, ly) => ({ x: bike.x + lx * Math.cos(bike.a) - ly * Math.sin(bike.a), y: bike.y + lx * Math.sin(bike.a) + ly * Math.cos(bike.a) });
// closest ground point to (x, y) among segments near x
function segsNear(x, r) {
  const p = L.pts, out = []; let lo = 0, hi = p.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (p[m].x < x - r - 4) lo = m + 1; else hi = m; }
  for (let i = Math.max(0, lo - 2); i < p.length - 1 && p[i].x <= x + r + 4; i++) out.push([p[i], p[i + 1]]);
  return out;
}
function nearest(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return { x: a.x + dx * t, y: a.y + dy * t };
}
function hitsGround(x, y, r) { for (const [a, b] of segsNear(x, r)) { const q = nearest(x, y, a, b); if (Math.hypot(x - q.x, y - q.y) < r) return true; } return false; }
function groundY(x) { for (const [a, b] of segsNear(x, 0)) if (x >= a.x && x <= b.x && b.x - a.x > 4) return lerp(a.y, b.y, (x - a.x) / (b.x - a.x)); return null; }

function stepBike(dt) {
  const b = bike, ca = Math.cos(b.a), sa = Math.sin(b.a), ex = { x: ca, y: sa }, ey = { x: -sa, y: ca };
  let fx_ = 0, fy = CM * G, tq = 0;
  const lean = input.fwd - input.back; b.lean = lerp(b.lean, lean, 1 - Math.exp(-dt * 10));
  b.wheels.forEach((wh, i) => {
    const q = ANCHOR[i], rx = q.x * ca - q.y * sa, ry = q.x * sa + q.y * ca, ax = b.x + rx, ay = b.y + ry;
    const avx = b.vx - b.w * ry, avy = b.vy + b.w * rx, dx = wh.x - ax, dy = wh.y - ay, dvx = wh.vx - avx, dvy = wh.vy - avy;
    const lx = dx * ex.x + dy * ex.y, ly = dx * ey.x + dy * ey.y, lvx = dvx * ex.x + dvy * ex.y, lvy = dvx * ey.x + dvy * ey.y;
    let Fx = -6000 * lx - 150 * lvx, Fy = -900 * ly - 85 * lvy;
    if (ly < -13) Fy += -9000 * (ly + 13); // bump stop
    const Fwx = Fx * ex.x + Fy * ey.x, Fwy = Fx * ex.y + Fy * ey.y;
    wh.vx += (Fwx / WM) * dt; wh.vy += (Fwy / WM + G) * dt;
    fx_ -= Fwx; fy -= Fwy; tq -= rx * Fwy - ry * Fwx;
  });
  // engine on the rear wheel; its reaction pulls the front up
  const rear = b.wheels[0];
  if (input.gas && state === "play") { const acc = rear.om < 42 ? 230 : 0; rear.om += acc * dt; tq -= WI * acc * 0.8; }
  if (input.brake && state === "play") for (const wh of b.wheels) wh.om *= Math.exp(-dt * 9);
  // leaning is much stronger with the wheels on the ground, so a wheelie needs gas + lean back
  const onGround = b.wheels.some((wh) => wh.ground);
  tq += CI * (onGround ? 34 : 9) * lean;
  b.vx += (fx_ / CM) * dt; b.vy += (fy / CM) * dt; b.w += (tq / CI) * dt; b.w *= Math.exp(-dt * 0.4);
  b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;
  for (const wh of b.wheels) {
    wh.vx *= 1 - 0.02 * dt; wh.x += wh.vx * dt; wh.y += wh.vy * dt; wh.ground = false;
    for (const [s0, s1] of segsNear(wh.x, WR)) {
      const q = nearest(wh.x, wh.y, s0, s1), dx = wh.x - q.x, dy = wh.y - q.y, d = Math.hypot(dx, dy);
      if (d >= WR || d === 0) continue;
      const nx = dx / d, ny = dy / d; wh.x += nx * (WR - d); wh.y += ny * (WR - d); wh.ground = true;
      const vn = wh.vx * nx + wh.vy * ny; let jn = 0;
      if (vn < 0) { jn = -vn * WM * 1.1; wh.vx -= nx * vn * 1.1; wh.vy -= ny * vn * 1.1; if (vn < -380) dust(q.x, q.y, 8); }
      const tx = -ny, ty = nx, slip = wh.vx * tx + wh.vy * ty - wh.om * WR, meff = 1 / (1 / WM + (WR * WR) / WI);
      const lim = 1.25 * Math.max(jn, WM * G * dt * 0.5), P = clamp(-slip * meff, -lim, lim);
      wh.vx += (P * tx) / WM; wh.vy += (P * ty) / WM; wh.om -= (P * WR) / WI;
      if (wh === rear && input.gas && Math.abs(slip) > 60 && Math.random() < 0.5) fx.push({ k: "dirt", x: q.x, y: q.y - 2, vx: -tx * rand(80, 260) + rand(-40, 40), vy: -rand(80, 240), r: rand(2, 4.5), life: 0.6, max: 0.6 });
    }
    wh.rot += wh.om * dt;
  }
}
function headPos() { return world(-8 + bike.lean * 9, -82 + Math.abs(bike.lean) * 8); }
function crash() {
  if (state !== "play") return;
  state = "crash"; crashT = 0; const h = world(-12, -30);
  rider = { x: h.x, y: h.y, vx: bike.vx * 0.8, vy: bike.vy - 260, a: bike.a, w: rand(-8, -4) };
  dust(h.x, h.y, 14); thud();
}
function sim(dt) {
  T += dt;
  if (state === "play" || state === "crash" || state === "done") {
    stepBike(dt);
    if (state === "play") {
      if (input.gas || input.back || input.fwd) started = true;
      if (started) time += dt;
      const h = headPos();
      if (hitsGround(h.x, h.y, 17) || hitsGround(world(-10, -48).x, world(-10, -48).y, 14) || bike.y > L.deadY + 900) crash();
      if (bike.x > L.finish) finish();
    }
    if (rider) {
      rider.vy += G * dt; rider.x += rider.vx * dt; rider.y += rider.vy * dt; rider.a += rider.w * dt;
      const g = groundY(rider.x); if (g !== null && rider.y > g - 26 && rider.y < g + 40) { rider.y = g - 26; rider.vy *= -0.35; rider.vx *= 0.7; rider.w *= 0.6; }
    }
    if (state === "crash") { crashT += dt; if (crashT > 1.3) restart(); }
  }
}
function finish() {
  state = "done"; input.gas = 0; const t = Math.round(time * 100) / 100, prev = save.best[lvl];
  const first = !prev || t < prev; if (first) save.best[lvl] = t;
  save.open = Math.max(save.open, Math.min(LEVELS.length, lvl + 2)); store();
  const m = medal(lvl, t);
  for (let i = 0; i < 40; i++) fx.push({ k: "conf", x: bike.x + rand(-200, 300), y: bike.y - rand(100, 400), vx: rand(-80, 80), vy: rand(-100, 50), r: rand(3, 6), c: ["#ff5a4e", "#ffb020", "#14b8a6", "#4c6ef5"][i % 4], a: rand(0, 6), life: 2.5, max: 2.5 });
  done = { t, medal: m, first };
  setTimeout(() => { if (state === "done") showDone(); }, 900);
}

/* ---------- medals ---------- */
const PAR = [7.3, 14.3, 7.6, 11.1, 9.2, 13.5]; // gold times in seconds (a tidy full-throttle run)
const MEDALS = [["#ffc83d", 1, "🥇"], ["#c9ced6", 1.25, "🥈"], ["#d08a4c", 1.6, "🥉"]];
function medal(i, t) { for (const [c, k] of MEDALS) if (t <= PAR[i] * k) return c; return null; }
const fmt = (t) => t.toFixed(2);

/* ---------- ui ---------- */
function menu() {
  state = "menu"; reset(); $("#redo").hidden = true; $("#row").hidden = true; $("#levels").hidden = false;
  $("#big").textContent = "Carter Moto"; $("#sub").textContent = TOUCH ? "" : "↑ gas · ↓ brake · ← → lean · R restart";
  const box = $("#levels"); box.innerHTML = "";
  LEVELS.forEach((_, i) => {
    const b = document.createElement("button"); b.textContent = i + 1; b.disabled = i >= save.open; b.setAttribute("aria-label", `Level ${i + 1}`);
    const m = save.best[i] && medal(i, save.best[i]); if (m) { const dot = document.createElement("i"); dot.style.background = m; b.append(dot); }
    b.onclick = () => play(i); box.append(b);
  });
  $("#ui").classList.remove("hide");
}
function play(i) {
  audio(); lvl = i; L = LEVELS[i]; reset(); state = "play";
  $("#ui").classList.add("hide"); $("#redo").hidden = false;
}
function restart() { if (state !== "menu") play(lvl); }
function showDone() {
  $("#big").textContent = fmt(done.t); $("#levels").hidden = true; $("#row").hidden = false; $("#next").hidden = lvl + 1 >= LEVELS.length;
  const icon = (MEDALS.find((m) => m[0] === done.medal) || [])[2] || "";
  $("#sub").textContent = `${icon} ${done.first && save.best[lvl] === done.t ? "new best" : `best ${fmt(save.best[lvl])}`}`.trim();
  $("#ui").classList.remove("hide");
}
$("#again").onclick = () => play(lvl);
$("#next").onclick = () => play(lvl + 1);
$("#list").onclick = menu;
$("#redo").onclick = (e) => { e.currentTarget.blur(); restart(); };

/* ---------- input ---------- */
const KEYS = { ArrowUp: "gas", KeyW: "gas", ArrowDown: "brake", KeyS: "brake", ArrowLeft: "back", KeyA: "back", ArrowRight: "fwd", KeyD: "fwd" };
addEventListener("keydown", (e) => {
  if (e.code === "KeyR" && state !== "menu") { restart(); return; }
  if ((e.code === "Enter" || e.code === "Space") && state === "done" && !e.repeat) { e.preventDefault(); lvl + 1 < LEVELS.length ? play(lvl + 1) : play(lvl); return; }
  const k = KEYS[e.code]; if (k) { e.preventDefault(); input[k] = 1; }
});
addEventListener("keyup", (e) => { const k = KEYS[e.code]; if (k) input[k] = 0; });
addEventListener("blur", () => { for (const k in input) input[k] = 0; });
for (const btn of document.querySelectorAll("#pad button")) {
  const n = btn.dataset.k, off = () => { btn.classList.remove("on"); input[n] = 0; };
  btn.addEventListener("pointerdown", (e) => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch {} btn.classList.add("on"); input[n] = 1; });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) btn.addEventListener(ev, off);
}
$("#pad").addEventListener("contextmenu", (e) => e.preventDefault());

/* ---------- sound ---------- */
let ac, eng, engGain, noise;
function audio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      eng = ac.createOscillator(); eng.type = "sawtooth"; const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 700; engGain = ac.createGain(); engGain.gain.value = 0;
      eng.connect(f).connect(engGain).connect(ac.destination); eng.start();
      noise = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    ac.resume();
  } catch {}
}
function thud() {
  if (!ac || ac.state !== "running") return;
  const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  n.buffer = noise; f.type = "lowpass"; f.frequency.value = 500; g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  n.connect(f).connect(g).connect(ac.destination); n.start(t); n.stop(t + 0.4);
}
function engine() {
  if (!eng) return;
  const r = bike.wheels[0].om, on = state === "play" || state === "done";
  eng.frequency.value = 45 + Math.abs(r) * 3.2 + (input.gas ? 18 : 0);
  engGain.gain.value = lerp(engGain.gain.value, on ? (input.gas ? 0.07 : 0.035) : 0, 0.15);
}

/* ---------- drawing ---------- */
const OUT = "#141416";
function dust(x, y, n) { for (let i = 0; i < n; i++) fx.push({ k: "dust", x: x + rand(-14, 14), y: y - 3, vx: rand(-120, 120), vy: -rand(20, 120), r: rand(4, 9), life: 0.6, max: 0.6 }); }
function ik(ax, ay, bx, by, l1, l2, prefer) {
  const dx = bx - ax, dy = by - ay, d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.01), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / Math.hypot(dx, dy), uy = dy / Math.hypot(dx, dy), mx = ax + ux * a, my = ay + uy * a;
  const j1 = { x: mx - uy * h, y: my + ux * h }, j2 = { x: mx + uy * h, y: my - ux * h };
  return prefer(j1) > prefer(j2) ? j1 : j2;
}
function limb(pts, w, c) {
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [col, ww] of [[OUT, w + 4], [c, w]]) { ctx.strokeStyle = col; ctx.lineWidth = ww; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y); ctx.stroke(); }
}
function boot(p, a = 0) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a); ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-7, -7, 22, 13, 5); ctx.fill(); ctx.fillStyle = "#fbfbfb"; ctx.beginPath(); ctx.roundRect(-5.5, -5.5, 19, 10, 4); ctx.fill(); ctx.fillStyle = "#ff5a4e"; ctx.fillRect(-5.5, 2, 19, 2.5); ctx.restore(); }
function glove(p) { ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(p.x, p.y, 7.5, 0, 7); ctx.fill(); ctx.fillStyle = "#1d1d1f"; ctx.beginPath(); ctx.arc(p.x, p.y, 5.5, 0, 7); ctx.fill(); }
// rider in the bike's frame; lean shifts the body back or forward over the bike
function drawRider(lean, flail) {
  const hip = { x: -14 + lean * 9, y: -22 - Math.abs(lean) * 3 }, ta = 0.25 + lean * 0.55 + (flail ? Math.sin(T * 9) * 0.4 : 0);
  const neck = { x: hip.x + Math.sin(ta) * 36, y: hip.y - Math.cos(ta) * 36 }, sh = { x: hip.x + Math.sin(ta) * 31, y: hip.y - Math.cos(ta) * 31 };
  const peg = flail ? { x: hip.x + 14 + Math.sin(T * 13) * 10, y: hip.y + 36 } : { x: -2, y: 14 }, bar = flail ? { x: sh.x + 26, y: sh.y - 20 + Math.sin(T * 11) * 14 } : { x: 28, y: -34 };
  const knee = ik(hip.x, hip.y, peg.x, peg.y, 25, 25, (j) => j.x - j.y * 0.3), elbow = ik(sh.x, sh.y, bar.x, bar.y, 21, 20, (j) => j.y - j.x * 0.2);
  // far side limbs, slightly offset and darker
  const o = (p) => ({ x: p.x - 4, y: p.y - 2 });
  limb([o(hip), o(knee), o(peg)], 11, "#374151"); boot(o(peg)); limb([o(sh), o(elbow), o(bar)], 8.5, "#d6443a"); glove(o(bar));
  // torso: moto jersey
  const px = Math.cos(ta), py = Math.sin(ta);
  ctx.beginPath(); ctx.moveTo(hip.x - px * 11, hip.y - py * 11 + 4); ctx.lineTo(neck.x - px * 14, neck.y - py * 14 + 5); ctx.quadraticCurveTo(neck.x, neck.y - 4, neck.x + px * 14, neck.y + py * 14 + 5); ctx.lineTo(hip.x + px * 11, hip.y + py * 11 + 4); ctx.quadraticCurveTo(hip.x, hip.y + 9, hip.x - px * 11, hip.y - py * 11 + 4); ctx.closePath();
  ctx.lineWidth = 5; ctx.strokeStyle = OUT; ctx.stroke(); ctx.fillStyle = "#ff5a4e"; ctx.fill();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(hip.x + px * 9 + (neck.x - hip.x) * 0.35, hip.y + py * 9 + (neck.y - hip.y) * 0.35); ctx.lineTo(hip.x + px * 9 + (neck.x - hip.x) * 0.75, hip.y + py * 9 + (neck.y - hip.y) * 0.75); ctx.stroke();
  limb([hip, knee, peg], 12, "#4b5563"); boot(peg);
  const hd = { x: neck.x + Math.sin(ta * 0.5) * 22, y: neck.y - Math.cos(ta * 0.5) * 22 }, R = 20;
  limb([neck, hd], 9, "#8a5a40");
  ctx.save(); ctx.translate(hd.x, hd.y); ctx.rotate(-bike.a * 0.25);
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, 0, R + 4.5, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, R + 2.5, 0, 7); ctx.fill(); ctx.fillStyle = "#8a5a40"; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
  if (face.complete && face.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.clip(); ctx.drawImage(face, 14, 44, 180, 180, -R, -R, R * 2, R * 2); ctx.restore(); }
  ctx.restore();
  limb([sh, elbow, bar], 9, "#ff5a4e"); glove(bar);
}
function wheel(wh) {
  ctx.save(); ctx.translate(wh.x, wh.y); ctx.rotate(wh.rot);
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, 0, WR + 1.5, 0, 7); ctx.fill();
  ctx.fillStyle = "#2b2d33"; for (let i = 0; i < 16; i++) { ctx.rotate(Math.PI / 8); ctx.fillRect(WR - 2, -2.5, 4.5, 5); }
  ctx.fillStyle = "#d7dbe2"; ctx.beginPath(); ctx.arc(0, 0, WR - 6, 0, 7); ctx.fill(); ctx.fillStyle = "#2b2d33"; ctx.beginPath(); ctx.arc(0, 0, WR - 8.5, 0, 7); ctx.fill();
  ctx.strokeStyle = "#9aa0aa"; ctx.lineWidth = 1.5; for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(WR - 8.5, 0); ctx.stroke(); }
  ctx.fillStyle = "#ff5a4e"; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fill();
  ctx.restore();
}
function local(p) { const dx = p.x - bike.x, dy = p.y - bike.y, c = Math.cos(bike.a), s = Math.sin(bike.a); return { x: dx * c + dy * s, y: -dx * s + dy * c }; }
function drawBike() {
  for (const wh of bike.wheels) wheel(wh);
  ctx.save(); ctx.translate(bike.x, bike.y); ctx.rotate(bike.a);
  const rw = local(bike.wheels[0]), fw = local(bike.wheels[1]);
  limb([{ x: -6, y: 8 }, rw], 7, "#9aa0aa");                                   // swingarm
  ctx.lineCap = "round"; ctx.strokeStyle = OUT; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(26, -26); ctx.lineTo(fw.x, fw.y); ctx.stroke();
  ctx.strokeStyle = "#e3e7ee"; ctx.lineWidth = 5; ctx.stroke();                    // fork
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-14, -8, 30, 24, 6); ctx.fill(); ctx.fillStyle = "#3a3d45"; ctx.beginPath(); ctx.roundRect(-12, -6, 26, 20, 5); ctx.fill(); // engine
  ctx.strokeStyle = "#9aa0aa"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(10, 10); ctx.quadraticCurveTo(-10, 22, -40, 4); ctx.stroke(); // exhaust
  // body: rear fender, tank, front plate
  ctx.beginPath(); ctx.moveTo(-58, -24); ctx.lineTo(-30, -18); ctx.lineTo(-6, -20); ctx.quadraticCurveTo(12, -30, 26, -24); ctx.lineTo(18, -6); ctx.lineTo(-24, -4); ctx.closePath();
  ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.strokeStyle = OUT; ctx.stroke(); ctx.fillStyle = "#ff5a4e"; ctx.fill();
  ctx.fillStyle = "#1d1d1f"; ctx.beginPath(); ctx.roundRect(-40, -27, 36, 7, 3.5); ctx.fill(); // seat
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(-2, -20, 18, 9, 3); ctx.fill(); ctx.fillStyle = "#1d1d1f"; ctx.font = "800 8px system-ui"; ctx.textAlign = "center"; ctx.fillText("88", 7, -12.5);
  ctx.beginPath(); ctx.moveTo(28, -24); ctx.lineTo(44, -6); ctx.lineTo(38, -2); ctx.closePath(); ctx.fillStyle = "#ff5a4e"; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.stroke(); // front fender
  ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(22, -36); ctx.lineTo(32, -34); ctx.stroke(); // bars
  if (state !== "crash") drawRider(bike.lean, false);
  ctx.restore();
}
function drawTerrain(z) {
  const x0 = cam.x - W / 2 / z - 50, x1 = cam.x + W / 2 / z + 50, bottom = cam.y + H / z + 200, p = L.pts;
  ctx.beginPath(); let first = true, lastX = 0;
  for (let i = 0; i < p.length; i++) { if (p[i].x < x0 - 400 || p[i].x > x1 + 400) continue; if (first) { ctx.moveTo(p[i].x, bottom); first = false; } ctx.lineTo(p[i].x, Math.min(p[i].y, bottom)); lastX = p[i].x; }
  ctx.lineTo(lastX, bottom); ctx.closePath();
  const g = ctx.createLinearGradient(0, cam.y - 200, 0, bottom); g.addColorStop(0, "#c98a4f"); g.addColorStop(1, "#8b5a34"); ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = "rgba(0,0,0,.07)"; for (let x = Math.floor(x0 / 90) * 90; x < x1; x += 90) for (let y = Math.floor((cam.y - 300) / 70) * 70; y < bottom; y += 70) { ctx.beginPath(); ctx.ellipse(x + ((y * 7) % 50), y, 14, 5, 0, 0, 7); ctx.fill(); } ctx.restore();
  ctx.beginPath(); first = true; for (const q of p) { if (q.x < x0 - 400 || q.x > x1 + 400) continue; ctx[first ? "moveTo" : "lineTo"](q.x, q.y + 3); first = false; }
  ctx.strokeStyle = "#e9b46e"; ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.stroke();
  // finish flag
  const fxp = L.finish, fy = groundY(fxp) ?? 0;
  ctx.fillStyle = OUT; ctx.fillRect(fxp - 3, fy - 170, 6, 170);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { ctx.fillStyle = (i + j) % 2 ? "#fff" : OUT; ctx.fillRect(fxp + 3 + i * 14 + Math.sin(T * 6 + i) * 2, fy - 170 + j * 14, 14, 14); }
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(fxp - 1, fy - 3, 2, 6);
}
function draw(dt) {
  const z = clamp(Math.min(W / (W < 600 ? 520 : 780), H / 560), 0.5, 1.4);
  const b = rider && state === "crash" ? rider : bike;
  cam.x = lerp(cam.x, b.x + clamp(bike.vx * 0.35, -120, 220), 1 - Math.exp(-dt * 4)); cam.y = lerp(cam.y, b.y - (W < 600 ? 10 : 40), 1 - Math.exp(-dt * 4));
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#fdf6ea"); g.addColorStop(1, "#f6d9b6"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffd28a"; ctx.beginPath(); ctx.arc(W * 0.78, H * 0.22, Math.min(W, H) * 0.09, 0, 7); ctx.fill();
  for (const [f, col, amp, base] of [[0.12, "#ecc9a6", 90, 0.62], [0.3, "#e0b48a", 60, 0.74]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 10; x += 10) { const wx = (x - W / 2) / z + cam.x * f; ctx.lineTo(x, H * base - (Math.sin(wx * 0.004) * 0.6 + Math.sin(wx * 0.011 + 1) * 0.4) * amp * z + (cam.y * f * 0.3) * z); }
    ctx.lineTo(W, H); ctx.fill();
  }
  ctx.setTransform(DPR * z, 0, 0, DPR * z, (W / 2 - cam.x * z) * DPR, (H * (W < 600 ? 0.5 : 0.58) - cam.y * z) * DPR);
  drawTerrain(z);
  // shadow-free: dirt + dust behind the bike
  for (const f of fx) if (f.k !== "conf") { const a = clamp(f.life / f.max, 0, 1); ctx.globalAlpha = a * (f.k === "dust" ? 0.5 : 1); ctx.fillStyle = f.k === "dust" ? "#d8b48c" : "#8b5a34"; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (f.k === "dust" ? 1.8 - a : 1), 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  drawBike();
  if (rider && state === "crash") { ctx.save(); ctx.translate(rider.x, rider.y); ctx.rotate(rider.a); drawRider(0, true); ctx.restore(); }
  for (const f of fx) if (f.k === "conf") { ctx.globalAlpha = clamp(f.life, 0, 1); ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a + T * 5); ctx.fillStyle = f.c; ctx.fillRect(-f.r, -f.r / 2, f.r * 2, f.r); ctx.restore(); }
  ctx.globalAlpha = 1;
  // HUD
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== "menu") {
    ctx.textAlign = "right"; ctx.fillStyle = "#1d1d1f"; ctx.font = "800 26px ui-monospace, Menlo, monospace"; ctx.fillText(fmt(time), W - 16, 38);
    ctx.font = "700 12px system-ui"; ctx.fillStyle = "#8a7c69"; ctx.fillText(`${lvl + 1}`, W - 16, 58);
    // progress to the finish
    const k = clamp(bike.x / L.finish, 0, 1), w = Math.min(200, W - 220), x = W / 2 - w / 2;
    ctx.fillStyle = "rgba(29,29,31,.12)"; ctx.beginPath(); ctx.roundRect(x, 26, w, 6, 3); ctx.fill(); ctx.fillStyle = "#ff5a4e"; ctx.beginPath(); ctx.roundRect(x, 26, Math.max(6, w * k), 6, 3); ctx.fill();
  }
}

let last = performance.now(), acc = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; acc += dt;
  while (acc >= STEP) { sim(STEP); acc -= STEP; }
  for (const f of fx) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.k === "conf" ? 120 : f.k === "dust" ? -20 : 700) * dt; }
  fx = fx.filter((f) => f.life > 0);
  engine(); draw(dt); requestAnimationFrame(frame);
}
resize(); reset(); menu();
requestAnimationFrame(frame);
