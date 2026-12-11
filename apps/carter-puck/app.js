// Carter Puck — air hockey. Your striker follows the mouse or your finger (with a top speed,
// so swings have to be timed); the puck takes the striker's speed. First to 7.
const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TOUCH = matchMedia("(pointer: coarse)").matches;
let W = 0, H = 0, DPR = 1, Z = 1;
function resize() {
  const r = canvas.getBoundingClientRect();
  DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / (TW + 40), H / (TH + 70));
}
new ResizeObserver(resize).observe(canvas);
const face = new Image(); face.src = "carter.png";

/* ---------- table (origin at the centre, you defend the bottom goal) ---------- */
const TW = 440, TH = 760, GOAL = 170, PR = 21, MR = 38, STEP = 1 / 600, TO = 7, MAXV = 2300;
const ROBOTS = [
  { kind: "fan", color: "#14b8a6", speed: 720, react: 0.2, err: 55, push: 0.45 },
  { kind: "cam", color: "#ffb020", speed: 1000, react: 0.15, err: 42, push: 0.6 },
  { kind: "gpu", color: "#4c6ef5", speed: 1280, react: 0.11, err: 30, push: 0.75 },
  { kind: "bsod", color: "#1857d6", speed: 1600, react: 0.075, err: 20, push: 0.9 },
];
let state = "menu", mode = 1, level = 0, T = 0, puck, me, foe, score = [0, 0], pop = [0, 0], fx = [], trail = [], pause = 0, slow = 0, shake = 0, flash = 0, lastGoal = 0;
try { level = clamp(+localStorage.getItem("carter-puck-level") || 0, 0, ROBOTS.length - 1); } catch {}

const striker = (side, look) => ({ side, x: 0, y: side * (TH / 2 - 90), vx: 0, vy: 0, tx: 0, ty: side * (TH / 2 - 90), look, squash: 0, rt: 0, ai: null });
function setUp() {
  me = striker(1, { kind: "carter", color: "#ff5a4e" });
  const d = ROBOTS[level];
  foe = striker(-1, mode === 2 ? { kind: "carter", color: "#14b8a6" } : { kind: d.kind, color: d.color });
  foe.ai = mode === 2 ? null : d;
  score = [0, 0]; serve(1);
}
function serve(side) {
  puck = { x: 0, y: side * 120, vx: 0, vy: 0 }; trail = []; pause = 0.5;
  for (const s of [me, foe]) { s.x = 0; s.y = s.side * (TH / 2 - 90); s.tx = s.x; s.ty = s.y; s.vx = s.vy = 0; }
}

/* ---------- sound ---------- */
let ac;
function audio() { try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {} }
function clack(v, f = 900) {
  if (!ac || ac.state !== "running") return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), vol = clamp(v / 2400, 0.03, 0.3);
  o.type = "triangle"; o.frequency.setValueAtTime(f + v * 0.15, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.06);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.09);
}
function horn(up) {
  if (!ac || ac.state !== "running") return;
  const t = ac.currentTime;
  for (const [i, f] of (up ? [523, 659, 784] : [392, 330]).entries()) { const o = ac.createOscillator(), g = ac.createGain(); o.type = "square"; o.frequency.value = f; g.gain.setValueAtTime(0, t + i * 0.1); g.gain.linearRampToValueAtTime(0.06, t + i * 0.1 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.1 + 0.25); o.connect(g).connect(ac.destination); o.start(t + i * 0.1); o.stop(t + i * 0.1 + 0.3); }
}

/* ---------- physics ---------- */
function moveStriker(s, dt) {
  const max = s.ai ? s.ai.speed : 3400, dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy);
  const sp = Math.min(max, d / dt, d * 22 + (s.ai ? 0 : 400));
  const nvx = d > 0.01 ? (dx / d) * sp : 0, nvy = d > 0.01 ? (dy / d) * sp : 0;
  s.vx = nvx; s.vy = nvy; s.x += nvx * dt; s.y += nvy * dt;
  // own half only
  s.x = clamp(s.x, -TW / 2 + MR, TW / 2 - MR);
  s.y = s.side > 0 ? clamp(s.y, MR, TH / 2 - MR) : clamp(s.y, -TH / 2 + MR, -MR);
}
function hitPuck(s) {
  const dx = puck.x - s.x, dy = puck.y - s.y, d = Math.hypot(dx, dy), m = PR + MR;
  if (d >= m || d === 0) return;
  const nx = dx / d, ny = dy / d; puck.x = s.x + nx * m; puck.y = s.y + ny * m;
  const rv = (puck.vx - s.vx) * nx + (puck.vy - s.vy) * ny;
  if (rv < 0) {
    puck.vx -= 1.9 * rv * nx; puck.vy -= 1.9 * rv * ny;
    const sp = Math.hypot(puck.vx, puck.vy); if (sp > MAXV) { puck.vx *= MAXV / sp; puck.vy *= MAXV / sp; }
    s.squash = Math.min(1, -rv / 1600); clack(-rv, 700);
    if (-rv > 700) spark(puck.x - nx * PR, puck.y - ny * PR, s.look.color, Math.min(14, -rv / 120));
  }
}
function walls() {
  const xr = TW / 2 - PR, yr = TH / 2 - PR;
  if (Math.abs(puck.x) > xr) { puck.x = Math.sign(puck.x) * xr; puck.vx *= -0.92; clack(Math.abs(puck.vx), 400); }
  const inMouth = Math.abs(puck.x) < GOAL / 2 - PR * 0.3;
  if (!inMouth && Math.abs(puck.y) > yr) { puck.y = Math.sign(puck.y) * yr; puck.vy *= -0.92; clack(Math.abs(puck.vy), 400); }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { // goal posts
    const px = (sx * GOAL) / 2, py = (sy * TH) / 2, dx = puck.x - px, dy = puck.y - py, d = Math.hypot(dx, dy);
    if (d < PR + 3 && d > 0) { const nx = dx / d, ny = dy / d, v = puck.vx * nx + puck.vy * ny; puck.x = px + nx * (PR + 3); puck.y = py + ny * (PR + 3); if (v < 0) { puck.vx -= 1.85 * v * nx; puck.vy -= 1.85 * v * ny; } }
  }
}
function goal(top) {
  // top = the puck went into the robot's (top) goal, so you score
  const i = top ? 0 : 1; score[i]++; pop[i] = 1; flash = 1; shake = 0.4; slow = 0.6; lastGoal = top ? 1 : -1;
  horn(top || mode === 2); for (let k = 0; k < 26; k++) spark(puck.x, top ? -TH / 2 : TH / 2, top ? me.look.color : foe.look.color, 1, 500);
  pause = 1.2; puck.vx *= 0.3; puck.vy *= 0.3;
}
function sim(dt) {
  T += dt;
  if (state !== "play") return;
  if (slow > 0) { slow -= dt; dt *= 0.35; }
  if (foe.ai) think(foe, foe.ai, dt);
  moveStriker(me, dt); moveStriker(foe, dt);
  if (pause > 0) {
    pause -= dt;
    if (pause <= 0 && lastGoal) {
      if (Math.max(...score) >= TO) return end();
      serve(lastGoal > 0 ? -1 : 1); lastGoal = 0;
    }
    if (lastGoal) { puck.x += puck.vx * dt; puck.y += puck.vy * dt; return; }
  }
  puck.vx *= Math.exp(-dt * 0.22); puck.vy *= Math.exp(-dt * 0.22);
  puck.x += puck.vx * dt; puck.y += puck.vy * dt;
  hitPuck(me); hitPuck(foe); walls();
  // a striker pinning the puck against a wall gets pushed back instead
  for (const s of [me, foe]) { const dx = s.x - puck.x, dy = s.y - puck.y, d = Math.hypot(dx, dy); if (d < PR + MR - 0.5 && d > 0) { s.x = puck.x + (dx / d) * (PR + MR); s.y = puck.y + (dy / d) * (PR + MR); } }
  // a dead puck on the centre line gets a nudge
  if (Math.abs(puck.y) < PR && Math.hypot(puck.vx, puck.vy) < 15) puck.vy += (puck.y >= 0 ? 1 : -1) * 40 * dt;
  if (puck.y < -TH / 2 - PR) goal(true); else if (puck.y > TH / 2 + PR) goal(false);
}
function end() {
  const won = score[0] > score[1];
  state = "over"; document.querySelector("#wrap").classList.remove("playing");
  if (mode === 2) return card(won ? "▼ wins" : "▲ wins", `${score[0]} : ${score[1]}`);
  if (won && level + 1 < ROBOTS.length) { level++; save(); card(`${score[0]} : ${score[1]}`, "next robot", "▶"); return; }
  if (won) { level = 0; save(); card("🏆", `${score[0]} : ${score[1]}`); return; }
  card(`${score[0]} : ${score[1]}`, "", "↻");
}
const save = () => { try { localStorage.setItem("carter-puck-level", String(level)); } catch {} };

/* ---------- robot ---------- */
// where the puck will cross a given height, folding wall bounces back in
function crossX(y) {
  if (Math.abs(puck.vy) < 1 || (y - puck.y) / puck.vy < 0) return puck.x;
  const t = (y - puck.y) / puck.vy, w = TW - 2 * PR; let x = puck.x + puck.vx * t + w / 2;
  x = ((x % (2 * w)) + 2 * w) % (2 * w); if (x > w) x = 2 * w - x; return x - w / 2;
}
function think(s, d, dt) {
  s.rt -= dt; if (s.rt > 0) return; s.rt = d.react * rand(0.7, 1.3);
  const home = -TH / 2 + 85, err = rand(-d.err, d.err), P = puck;
  const mine = P.y < -PR * 0.5, slowish = P.vy < 320 || P.y < -TH / 4;
  if (pause > 0 && lastGoal) { s.tx = 0; s.ty = home; return; }
  if (mine && slowish && Math.random() < d.push + 0.3) {
    if (P.y < s.y + 10) { s.tx = P.x + (P.x > 0 ? -1 : 1) * (MR + PR + 10); s.ty = P.y - MR - 20; return; } // get behind it
    const aimX = rand(-GOAL / 2 + 30, GOAL / 2 - 30) * (Math.random() < 0.3 ? 3 : 1), dx = aimX - P.x, dy = TH / 2 - P.y, l = Math.hypot(dx, dy);
    s.tx = P.x + (dx / l) * 60 + err * 0.4; s.ty = P.y + (dy / l) * 60;
  } else {
    const x = P.vy < 0 ? crossX(home) : P.x * 0.5;
    s.tx = clamp(x * 0.8 + err, -GOAL / 2 - 10, GOAL / 2 + 10); s.ty = home + (P.vy < 0 ? 0 : 30);
  }
}

/* ---------- input ---------- */
const touches = new Map();
const toWorld = (cx, cy) => ({ x: (cx - W / 2) / Z, y: (cy - H / 2) / Z });
function aimAt(s, p, lift) { s.tx = p.x; s.ty = p.y + lift * -s.side; }
const wrap = $("#wrap");
wrap.addEventListener("pointermove", (e) => {
  if (state !== "play") return;
  const p = toWorld(e.clientX, e.clientY);
  if (e.pointerType === "mouse") return aimAt(me, p, 0);
  const s = touches.get(e.pointerId); if (s) aimAt(s, p, 34);
});
wrap.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,a") || state !== "play" || e.pointerType === "mouse") return;
  const p = toWorld(e.clientX, e.clientY), s = mode === 2 && p.y < 0 ? foe : me;
  touches.set(e.pointerId, s); aimAt(s, p, 34); try { wrap.setPointerCapture(e.pointerId); } catch {}
});
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => touches.delete(e.pointerId));
function card(big, sub, btn = "↻") { $("#big").textContent = big; $("#sub").textContent = sub; $("#go").textContent = btn; $("#two").hidden = !TOUCH; $("#ui").classList.remove("hide"); }
function go(m) {
  audio(); mode = m; setUp(); state = "play"; touches.clear();
  $("#ui").classList.add("hide"); wrap.classList.add("playing");
}
$("#go").onclick = (e) => { e.currentTarget.blur(); go(1); };
$("#two").onclick = (e) => { e.currentTarget.blur(); go(2); };
addEventListener("keydown", (e) => { if ((e.code === "Enter" || e.code === "Space") && state !== "play" && !e.repeat) { e.preventDefault(); go(1); } });
$("#two").hidden = !TOUCH;
$("#sub").textContent = TOUCH ? "drag your striker · first to 7" : "move the mouse · first to 7";

/* ---------- drawing ---------- */
const OUT = "#141416";
function spark(x, y, c, n, sp = 320) { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(60, sp); fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(1.5, 4.5), c, life: rand(0.25, 0.6), max: 0.6 }); } }
function head(kind, R, t) {
  const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  if (kind === "carter") {
    dot(0, 0, R, "#8a5a40");
    if (face.complete && face.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.clip(); ctx.drawImage(face, 14, 44, 180, 180, -R, -R, R * 2, R * 2); ctx.restore(); }
  } else if (kind === "fan") {
    dot(0, 0, R, "#2f3a44"); ctx.save(); ctx.rotate(t * 12); ctx.fillStyle = "#4fd6c7"; for (let i = 0; i < 7; i++) { ctx.rotate(Math.PI * 2 / 7); ctx.beginPath(); ctx.ellipse(R * 0.5, 0, R * 0.38, R * 0.15, 0.5, 0, 7); ctx.fill(); } ctx.restore(); dot(0, 0, R * 0.3, "#10262c");
  } else if (kind === "cam") {
    dot(0, 0, R, "#f4efe6"); dot(0, 0, R * 0.66, "#1d1d1f"); dot(0, 0, R * 0.42, "#ffb020"); dot(Math.sin(t * 2) * 3, 0, R * 0.2, "#1d1d1f"); dot(-R * 0.18, -R * 0.2, R * 0.1, "#fff");
  } else if (kind === "gpu") {
    dot(0, 0, R, "#2b2d33"); for (const s of [-1, 1]) { dot(s * R * 0.42, 0, R * 0.38, "#17181c"); ctx.save(); ctx.translate(s * R * 0.42, 0); ctx.rotate(t * 10 * s); ctx.fillStyle = "#6b7280"; for (let i = 0; i < 5; i++) { ctx.rotate(Math.PI * 2 / 5); ctx.fillRect(0, -2, R * 0.33, 4); } ctx.restore(); dot(s * R * 0.42, 0, R * 0.1, "#4c6ef5"); }
  } else {
    dot(0, 0, R, "#1857d6"); ctx.fillStyle = "#fff"; ctx.font = `800 ${R * 0.9}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(":(", 0, 2); ctx.textBaseline = "alphabetic";
  }
}
function drawStriker(s) {
  const k = s.squash, flip = s.side < 0 && mode === 2 ? Math.PI : 0;
  ctx.save(); ctx.translate(s.x, s.y);
  ctx.fillStyle = "rgba(20,20,40,.18)"; ctx.beginPath(); ctx.ellipse(4, 7, MR + 2, MR, 0, 0, 7); ctx.fill();
  ctx.scale(1 + k * 0.12, 1 - k * 0.08);
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, 0, MR + 3, 0, 7); ctx.fill();
  ctx.fillStyle = s.look.color; ctx.beginPath(); ctx.arc(0, 0, MR, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.arc(-MR * 0.25, -MR * 0.3, MR * 0.55, Math.PI * 1.05, Math.PI * 1.6); ctx.lineTo(-MR * 0.1, -MR * 0.1); ctx.fill();
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, 0, MR * 0.72 + 2.5, 0, 7); ctx.fill();
  ctx.rotate(flip); head(s.look.kind, MR * 0.72, T);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, MR * 0.72, 0, 7); ctx.stroke();
  ctx.restore();
}
function draw(dt) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = "#e9edf3"; ctx.fillRect(0, 0, W, H);
  const s = shake * 16; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (W / 2 + rand(-s, s)) * DPR, (H / 2 + rand(-s, s)) * DPR);
  // rim
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-TW / 2 - 16, -TH / 2 - 16, TW + 32, TH + 32, 40); ctx.fill();
  ctx.fillStyle = "#3a3d45"; ctx.beginPath(); ctx.roundRect(-TW / 2 - 12, -TH / 2 - 12, TW + 24, TH + 24, 36); ctx.fill();
  // surface with air holes
  ctx.fillStyle = "#f8fafc"; ctx.beginPath(); ctx.roundRect(-TW / 2, -TH / 2, TW, TH, 26); ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = "rgba(29,29,31,.06)"; for (let x = -TW / 2 + 20; x < TW / 2; x += 28) for (let y = -TH / 2 + 20; y < TH / 2; y += 28) ctx.fillRect(x, y, 2.5, 2.5);
  ctx.globalAlpha = 0.09; ctx.fillStyle = foe.look.color; ctx.fillRect(-TW / 2, -TH / 2, TW, TH / 2); ctx.fillStyle = me.look.color; ctx.fillRect(-TW / 2, 0, TW, TH / 2); ctx.globalAlpha = 1;
  if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.6})`; ctx.fillRect(-TW / 2, -TH / 2, TW, TH); }
  // markings
  ctx.strokeStyle = "rgba(255,90,78,.5)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-TW / 2, 0); ctx.lineTo(TW / 2, 0); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 62, 0, 7); ctx.stroke();
  ctx.strokeStyle = "rgba(76,110,245,.35)"; for (const sy of [-1, 1]) { ctx.beginPath(); ctx.arc(0, (sy * TH) / 2, GOAL / 2 + 30, 0, 7); ctx.stroke(); }
  // big quiet score numbers on each half
  if (state !== "menu") for (const [i, sy] of [[0, 1], [1, -1]]) {
    ctx.save(); ctx.translate(0, sy * TH * 0.25); if (sy < 0 && mode === 2) ctx.rotate(Math.PI);
    ctx.fillStyle = `rgba(29,29,31,${0.08 + pop[i] * 0.3})`; ctx.font = `800 ${120 * (1 + pop[i] * 0.3)}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(score[i], 0, 0); ctx.restore();
  }
  ctx.restore();
  // goals
  for (const sy of [-1, 1]) {
    const c = sy < 0 ? foe.look.color : me.look.color;
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-GOAL / 2, (sy * TH) / 2 - (sy < 0 ? 16 : 0), GOAL, 16, 6); ctx.fill();
    ctx.fillStyle = c; ctx.globalAlpha = 0.6 + Math.sin(T * 4) * 0.2; ctx.fillRect(-GOAL / 2 + 8, (sy * TH) / 2 - (sy < 0 ? 4 : 0) + (sy < 0 ? -8 : 4), GOAL - 16, 4); ctx.globalAlpha = 1;
  }
  // puck trail + puck
  trail.forEach((q, i) => { const k = i / trail.length; ctx.globalAlpha = k * 0.25; ctx.fillStyle = q.hot ? "#ff5a4e" : "#1d1d1f"; ctx.beginPath(); ctx.arc(q.x, q.y, PR * (0.4 + 0.6 * k), 0, 7); ctx.fill(); });
  ctx.globalAlpha = 1;
  {
    ctx.fillStyle = "rgba(20,20,40,.2)"; ctx.beginPath(); ctx.ellipse(puck.x + 3, puck.y + 5, PR, PR * 0.9, 0, 0, 7); ctx.fill();
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(puck.x, puck.y, PR, 0, 7); ctx.fill();
    ctx.strokeStyle = Math.hypot(puck.vx, puck.vy) > 1300 ? "#ff5a4e" : "#4b5563"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(puck.x, puck.y, PR * 0.6, 0, 7); ctx.stroke();
  }
  for (const st of [foe, me]) drawStriker(st);
  for (const f of fx) { ctx.globalAlpha = clamp(f.life / f.max, 0, 1); ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  // ladder dots
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== "menu" && mode === 1) for (let i = 0; i < ROBOTS.length; i++) { ctx.fillStyle = i < level ? "#14b8a6" : i === level ? "#1d1d1f" : "rgba(29,29,31,.2)"; ctx.beginPath(); ctx.arc(W - 20 - (ROBOTS.length - 1 - i) * 14, 24, 4.5, 0, 7); ctx.fill(); }
}

let last = performance.now(), acc = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; acc += dt;
  while (acc >= STEP) { sim(STEP); acc -= STEP; }
  trail.push({ x: puck.x, y: puck.y, hot: Math.hypot(puck.vx, puck.vy) > 1300 }); if (trail.length > 12) trail.shift();
  for (const f of fx) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.94; f.vy *= 0.94; }
  fx = fx.filter((f) => f.life > 0);
  for (const s of [me, foe]) s.squash = Math.max(0, s.squash - dt * 5);
  pop = pop.map((v) => Math.max(0, v - dt * 1.5)); flash = Math.max(0, flash - dt * 2); shake = Math.max(0, shake - dt);
  draw(dt); requestAnimationFrame(frame);
}
resize(); setUp(); pause = 0;
requestAnimationFrame(frame);
