// Carter Speedbuild — Carter at his bench, building PCs in quick micro-tasks. One button
// (tap / space / click) for most tasks, left/right for catching parts. Every task gets
// faster as you go; four burnt PCs and the stream is over.
const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TOUCH = matchMedia("(pointer: coarse)").matches;
const VW = 600, VH = 820;
let W = 0, H = 0, DPR = 1, Z = 1, OX = 0, OY = 0;
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / VW, H / VH); OX = (W - VW * Z) / 2; OY = (H - VH * Z) / 2;
}
new ResizeObserver(resize).observe(canvas);
const face = new Image(); face.src = "carter.png";

/* ---------- state ---------- */
let state = "menu", T = 0, score = 0, lives = 4, best = 0, speed = 1, game = null, phase = "intro", phaseT = 0, last = -1, fx = [], mood = { kind: "idle", t: 0 }, shake = 0, smoke = 0;
try { best = +localStorage.getItem("carter-speedbuild-best") || 0; } catch {}
const input = { down: false, pressed: false, left: 0, right: 0 };
const pressNow = () => { const p = input.pressed; input.pressed = false; return p; };

/* ---------- sound ---------- */
let ac;
function audio() { try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {} }
function tone(f, len, vol = 0.1, type = "square", f2) { if (!ac || ac.state !== "running") return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
const jingle = (ok) => ok ? [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.14, 0.08), i * 70)) : [300, 200].forEach((f, i) => setTimeout(() => tone(f, 0.22, 0.09, "sawtooth"), i * 120));

/* ---------- the micro-tasks ---------- */
// Each task says where Carter's hands go, how it plays, and when it is won or lost.
const REST_L = { x: 215, y: 470 }, REST_R = { x: 385, y: 470 };
const TASKS = [
  { // squeeze thermal paste onto the CPU: hold, let go at the ring
    verb: "SQUEEZE", time: 4.5,
    init(g) { g.R = rand(34, 58); g.r = 0; g.tol = 8 / Math.sqrt(speed); g.held = false; },
    update(g, dt) {
      if (g.done) return;
      if (input.down) { g.held = true; g.r += 34 * speed * dt; if (g.r > g.R + g.tol * 1.8) finish(g, false); }
      else if (g.held) finish(g, Math.abs(g.r - g.R) <= g.tol);
    },
    hands(g) { const s = input.down && !g.done ? Math.sin(T * 30) * 2 : 0; return [REST_L, { x: 318 + s, y: 498 }]; },
    draw(g) {
      cpu(300, 620);
      ctx.setLineDash([6, 6]); ctx.strokeStyle = "#14b8a6"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(300, 620, g.R, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      if (g.r > 0) { ctx.fillStyle = "#c9ced6"; ctx.beginPath(); for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, rr = g.r * (1 + Math.sin(a * 5 + 1) * 0.06); ctx.lineTo(300 + Math.cos(a) * rr, 620 + Math.sin(a) * rr); } ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.beginPath(); ctx.arc(300 - g.r * 0.3, 620 - g.r * 0.3, g.r * 0.25, 0, 7); ctx.fill(); }
      // the paste tube in Carter's hand
      ctx.save(); ctx.translate(300, 540); const sq = input.down && !g.done ? 0.8 : 1;
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-14 * sq - 2, -60, 28 * sq + 4, 56, 6); ctx.fill(); ctx.fillStyle = "#e3e7ee"; ctx.beginPath(); ctx.roundRect(-14 * sq, -58, 28 * sq, 52, 5); ctx.fill();
      ctx.fillStyle = "#ff5a4e"; ctx.fillRect(-14 * sq, -40, 28 * sq, 8); ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(6, -6); ctx.lineTo(2, 22); ctx.lineTo(-2, 22); ctx.fill();
      if (input.down && !g.done) { ctx.fillStyle = "#c9ced6"; ctx.fillRect(-2, 22, 4, 620 - 540 - 22 - g.r * 0.2); }
      ctx.restore();
    },
  },
  { // drop a RAM stick into its slot: it slides in Carter's hands, tap when it lines up
    verb: "SLOT", time: 4,
    init(g) { g.slot = rand(190, 410); g.p = rand(0, 6); g.x = 300; g.y = 540; g.drop = 0; },
    update(g, dt) {
      if (g.drop) { g.drop += dt; g.y = lerp(540, 615, Math.min(1, g.drop / 0.18)); if (g.drop >= 0.2) { if (!g.good) sparks(g.x, 615, "#ffb020"); finish(g, g.good); } return; }
      g.p += 2.3 * speed * dt; g.x = 300 + Math.sin(g.p) * 150;
      if (pressNow()) { g.drop = 0.001; tone(420, 0.06, 0.08); g.good = Math.abs(g.x - g.slot) < 15; }
    },
    hands(g) { return [{ x: g.x - 78, y: g.y - 4 }, { x: g.x + 78, y: g.y - 4 }]; },
    draw(g) {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(g.slot - 84, 606, 168, 22, 4); ctx.fill(); ctx.fillStyle = "#3a3d45"; ctx.fillRect(g.slot - 80, 610, 160, 14);
      ctx.fillStyle = "#14b8a6"; ctx.fillRect(g.slot - 4, 604, 8, 26);
      ctx.save(); ctx.translate(g.x, g.y);
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-82, -36, 164, 44, 4); ctx.fill(); ctx.fillStyle = "#1f6f4a"; ctx.fillRect(-79, -33, 158, 38);
      for (let i = 0; i < 8; i++) { ctx.fillStyle = "#14161c"; ctx.fillRect(-72 + i * 18, -26, 13, 18); }
      ctx.fillStyle = "#ffcf3f"; ctx.fillRect(-79, 2, 158, 4); ctx.fillStyle = "#f1ece4"; ctx.fillRect(-4, 0, 8, 9);
      ctx.restore();
    },
  },
  { // screw the graphics card down: mash
    verb: "SCREW", time: 4.2,
    init(g) { g.need = 12; g.n = 0; g.spin = 0; g.screws = [200, 300, 400]; },
    update(g, dt) {
      if (g.done) return;
      if (pressNow()) { g.n++; g.spin += 1.2; tone(900 + (g.n % 4) * 90, 0.04, 0.05, "triangle"); if (g.n % 4 === 0) sparks(g.screws[g.n / 4 - 1], 580, "#c9ced6"); if (g.n >= g.need) finish(g, true); }
    },
    hands(g) { const i = Math.min(2, Math.floor(g.n / 4)); return [{ x: 150, y: 600 }, { x: g.screws[i] + Math.cos(g.spin) * 4, y: 500 }]; },
    draw(g) {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(140, 556, 330, 96, 10); ctx.fill(); ctx.fillStyle = "#2b2d33"; ctx.beginPath(); ctx.roundRect(144, 560, 322, 88, 8); ctx.fill();
      for (const x of [240, 360]) { ctx.fillStyle = "#17181c"; ctx.beginPath(); ctx.arc(x, 618, 26, 0, 7); ctx.fill(); ctx.save(); ctx.translate(x, 618); ctx.rotate(T * 3); ctx.fillStyle = "#6b7280"; for (let k = 0; k < 6; k++) { ctx.rotate(Math.PI / 3); ctx.fillRect(0, -3, 22, 6); } ctx.restore(); }
      g.screws.forEach((x, i) => { const turns = clamp(g.n - i * 4, 0, 4); ctx.fillStyle = turns >= 4 ? "#14b8a6" : "#c9ced6"; ctx.beginPath(); ctx.arc(x, 580, 9, 0, 7); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke(); ctx.save(); ctx.translate(x, 580); ctx.rotate(turns * 0.8); ctx.fillStyle = OUT; ctx.fillRect(-6, -1.5, 12, 3); ctx.restore(); });
      const i = Math.min(2, Math.floor(g.n / 4)), sx = g.screws[i];
      ctx.save(); ctx.translate(sx, 540); ctx.fillStyle = "#9aa0aa"; ctx.fillRect(-2.5, 0, 5, 34); ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-9, -36, 18, 38, 6); ctx.fill(); ctx.fillStyle = "#ffb020"; ctx.beginPath(); ctx.roundRect(-7, -34, 14, 34, 5); ctx.fill(); ctx.restore();
      ctx.fillStyle = "rgba(29,29,31,.15)"; ctx.fillRect(200, 680, 200, 8); ctx.fillStyle = "#14b8a6"; ctx.fillRect(200, 680, 200 * (g.n / g.need), 8);
    },
  },
  { // plug the cable in: Carter's hand sways, the plug keeps its swing when dropped
    verb: "PLUG", time: 4.5,
    init(g) { g.port = rand(200, 400); g.p = rand(0, 6); g.hx = 300; g.drop = null; },
    update(g, dt) {
      g.p += 1.9 * speed * dt; const nx = 300 + Math.sin(g.p) * 150, vx = (nx - g.hx) / dt; g.hx = nx;
      if (!g.drop && pressNow()) { g.drop = { x: nx, y: 590, vx, vy: 0 }; tone(300, 0.08, 0.06); }
      if (g.drop && !g.done) {
        const d = g.drop; d.vy += 1500 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
        if (d.y >= 690) { d.y = 690; const ok = Math.abs(d.x - g.port) < 20; if (!ok) sparks(d.x, 690, "#ffb020"); finish(g, ok); }
      }
    },
    hands(g) { return [REST_L, { x: g.hx, y: 515 }]; },
    draw(g) {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(g.port - 24, 692, 48, 26, 5); ctx.fill(); ctx.fillStyle = "#4c6ef5"; ctx.fillRect(g.port - 16, 698, 32, 12);
      const p = g.drop || { x: g.hx, y: 590 };
      ctx.strokeStyle = OUT; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(g.hx, 520); ctx.quadraticCurveTo((g.hx + p.x) / 2, Math.max(520, p.y) + 40, p.x, p.y - 22); ctx.stroke();
      ctx.strokeStyle = "#4c6ef5"; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(p.x - 16, p.y - 26, 32, 28, 5); ctx.fill(); ctx.fillStyle = "#e3e7ee"; ctx.beginPath(); ctx.roundRect(p.x - 13, p.y - 23, 26, 22, 4); ctx.fill(); ctx.fillStyle = "#9aa0aa"; ctx.fillRect(p.x - 9, p.y - 1, 18, 8);
    },
  },
  { // catch the parts in the box, dodge the coffee
    verb: "CATCH", time: 4.6, move: true,
    init(g) {
      g.bx = 300; g.got = 0; g.items = [[0.15, "gpu"], [1.0, "cpu"], [1.65, "coffee"], [1.9, "ram"]].map(([t, k]) => ({ t: t / speed, k, x: rand(140, 460), y: -60, on: false, sway: rand(0, 6) }));
      // keep the coffee well clear of the RAM that drops right after it, so every round can be won
      const ram = g.items[3], cof = g.items[2]; while (Math.abs(cof.x - ram.x) < 150) cof.x = rand(140, 460);
    },
    update(g, dt) {
      if (g.done) return;
      const dir = input.right - input.left; g.bx = clamp(g.bx + dir * 560 * Math.sqrt(speed) * dt, 140, 460);
      for (const it of g.items) {
        if (g.t >= it.t && !it.on && !it.gone) it.on = true;
        if (!it.on) continue;
        it.y += 300 * speed * dt; it.x += Math.sin(T * 3 + it.sway) * 40 * dt;
        if (it.y > 520 && it.y < 560 && Math.abs(it.x - g.bx) < 70) {
          it.on = false; it.gone = true;
          if (it.k === "coffee") { sparks(it.x, 530, "#7c4a2d"); finish(g, false); return; }
          g.got++; tone(700 + g.got * 120, 0.08, 0.07); if (g.got === 3) finish(g, true);
        } else if (it.y > 760) { it.on = false; it.gone = true; if (it.k !== "coffee") { finish(g, false); return; } }
      }
    },
    hands(g) { return [{ x: g.bx - 82, y: 540 }, { x: g.bx + 82, y: 540 }]; },
    draw(g) {
      for (const it of g.items) if (it.on) part(it.k, it.x, it.y);
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(g.bx - 78, 528, 156, 70, 8); ctx.fill(); ctx.fillStyle = "#d9b98a"; ctx.beginPath(); ctx.roundRect(g.bx - 74, 532, 148, 62, 6); ctx.fill();
      ctx.fillStyle = "#c19a63"; ctx.fillRect(g.bx - 74, 532, 148, 10);
      for (let i = 0; i < 3; i++) { ctx.fillStyle = i < g.got ? "#14b8a6" : "rgba(29,29,31,.2)"; ctx.beginPath(); ctx.arc(g.bx - 20 + i * 20, 572, 6, 0, 7); ctx.fill(); }
    },
  },
  { // set the RGB to the colour on the sticky note
    verb: "MATCH", time: 4,
    init(g) { g.target = rand(0, 360); g.h0 = (g.target + 120 + rand(0, 120)) % 360; g.hue = g.h0; },
    update(g, dt) {
      if (g.done) return;
      g.hue = (g.h0 + g.t * 120 * speed) % 360;
      if (pressNow()) { const d = Math.abs(((g.hue - g.target + 540) % 360) - 180); finish(g, d < 24); }
    },
    hands(g) { return [REST_L, { x: 420, y: 560 + (input.down ? 4 : 0) }]; },
    draw(g) {
      // the case glass with an RGB strip
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(150, 560, 220, 170, 12); ctx.fill(); ctx.fillStyle = "#1f2230"; ctx.beginPath(); ctx.roundRect(156, 566, 208, 158, 9); ctx.fill();
      const col = `hsl(${g.hue} 90% 58%)`;
      ctx.shadowColor = col; ctx.shadowBlur = 24; ctx.fillStyle = col; ctx.fillRect(170, 580, 180, 10); ctx.fillRect(170, 700, 180, 10); ctx.fillRect(170, 580, 10, 130); ctx.fillRect(340, 580, 10, 130); ctx.shadowBlur = 0;
      ctx.fillStyle = "#2b2d33"; ctx.beginPath(); ctx.arc(260, 645, 36, 0, 7); ctx.fill(); ctx.save(); ctx.translate(260, 645); ctx.rotate(T * 8); ctx.fillStyle = col; for (let k = 0; k < 7; k++) { ctx.rotate((Math.PI * 2) / 7); ctx.beginPath(); ctx.ellipse(16, 0, 14, 6, 0.5, 0, 7); ctx.fill(); } ctx.restore();
      // sticky note with the colour to hit, and the remote in Carter's hand
      ctx.save(); ctx.translate(450, 640); ctx.rotate(0.08); ctx.fillStyle = "#ffe066"; ctx.fillRect(-40, -40, 80, 80); ctx.fillStyle = `hsl(${g.target} 90% 58%)`; ctx.beginPath(); ctx.arc(0, 4, 24, 0, 7); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(404, 560, 36, 64, 8); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(422, 580, 7, 0, 7); ctx.fill();
    },
  },
];

/* ---------- flow ---------- */
function finish(g, ok) { if (g.done) return; g.done = true; g.ok = ok; g.end = 0; }
function nextTask() {
  let i; do { i = Math.floor(Math.random() * TASKS.length); } while (i === last); last = i;
  const t = TASKS[i]; game = { task: t, t: 0, done: false, ok: false, dur: Math.max(2.4, t.time / Math.sqrt(speed)) }; t.init(game);
  phase = "intro"; phaseT = 0; input.pressed = false; tone(660, 0.08, 0.06);
}
function start() { audio(); score = 0; lives = 4; speed = 1; smoke = 0; mood = { kind: "idle", t: 0 }; state = "play"; $("#ui").classList.add("hide"); nextTask(); }
function sim(dt) {
  T += dt; mood.t -= dt; shake = Math.max(0, shake - dt); smoke = Math.max(0, smoke - dt);
  if (state !== "play" || !game) return;
  phaseT += dt;
  if (phase === "intro") { input.pressed = false; if (phaseT > 0.75) { phase = "go"; phaseT = 0; } return; }
  if (phase === "go") {
    game.t += dt; game.task.update(game, dt);
    if (!game.done && game.t >= game.dur) finish(game, game.task.verb === "CATCH" && game.got >= 3);
    if (game.done) { game.end += dt; if (game.end > 0.35) { phase = "result"; phaseT = 0; result(game.ok); } }
    return;
  }
  if (phase === "result" && phaseT > 1.1) {
    if (lives <= 0) return over();
    nextTask();
  }
}
function result(ok) {
  jingle(ok);
  if (ok) { score++; mood = { kind: "cheer", t: 1.1 }; if (score % 3 === 0) speed = Math.min(2.4, speed + 0.15); for (let i = 0; i < 24; i++) fx.push({ x: 300 + rand(-160, 160), y: 300 + rand(-60, 60), vx: rand(-150, 150), vy: rand(-350, -100), c: ["#ff5a4e", "#ffb020", "#14b8a6", "#4c6ef5"][i % 4], r: rand(3, 6), life: 1, rot: rand(0, 6) }); }
  else { lives--; mood = { kind: "sad", t: 1.1 }; shake = 0.35; smoke = 1.6; }
}
function over() {
  state = "over"; const isBest = score > best;
  if (isBest) { best = score; try { localStorage.setItem("carter-speedbuild-best", String(best)); } catch {} }
  $("#big").textContent = `${score} built`; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide");
}

/* ---------- input ---------- */
function down() { if (state !== "play") return; input.down = true; input.pressed = true; }
function up() { input.down = false; }
addEventListener("keydown", (e) => {
  if (e.code === "ArrowLeft" || e.code === "KeyA") { input.left = 1; e.preventDefault(); return; }
  if (e.code === "ArrowRight" || e.code === "KeyD") { input.right = 1; e.preventDefault(); return; }
  if (e.code === "Space" || e.code === "Enter" || e.code === "ArrowUp" || e.code === "KeyJ") { e.preventDefault(); if (e.repeat) return; if (state !== "play") start(); else down(); }
});
addEventListener("keyup", (e) => {
  if (e.code === "ArrowLeft" || e.code === "KeyA") input.left = 0;
  else if (e.code === "ArrowRight" || e.code === "KeyD") input.right = 0;
  else if (["Space", "Enter", "ArrowUp", "KeyJ"].includes(e.code)) up();
});
addEventListener("blur", () => { input.left = input.right = 0; up(); });
const sides = new Map(), wrap = $("#wrap");
wrap.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,a") || state !== "play") return;
  const side = e.clientX < W / 2 ? "left" : "right"; sides.set(e.pointerId, side);
  if (game && game.task.move && phase === "go") input[side] = 1; else down();
  try { wrap.setPointerCapture(e.pointerId); } catch {}
});
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => { const s = sides.get(e.pointerId); sides.delete(e.pointerId); if (s && ![...sides.values()].includes(s)) input[s] = 0; up(); });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = TOUCH ? "tap / hold · left & right side to move" : "space / click · ← → to move";
wrap.addEventListener("mousedown", (e) => e.preventDefault());

/* ---------- drawing ---------- */
const OUT = "#141416";
function sparks(x, y, c) { for (let i = 0; i < 12; i++) fx.push({ x, y, vx: rand(-200, 200), vy: rand(-300, -60), c, r: rand(2, 4), life: 0.6, rot: 0 }); }
function cpu(x, y) {
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(x - 78, y - 78, 156, 156, 8); ctx.fill(); ctx.fillStyle = "#c9ced6"; ctx.beginPath(); ctx.roundRect(x - 72, y - 72, 144, 144, 6); ctx.fill();
  ctx.fillStyle = "#b0b6c0"; ctx.fillRect(x - 60, y - 60, 120, 120); ctx.fillStyle = "#8a909a"; ctx.font = "800 13px system-ui"; ctx.textAlign = "center"; ctx.fillText("CPU", x, y + 52);
}
function part(k, x, y) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(T * 4 + x) * 0.2);
  if (k === "gpu") { ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-46, -20, 92, 40, 6); ctx.fill(); ctx.fillStyle = "#2b2d33"; ctx.fillRect(-42, -16, 84, 32); for (const s of [-20, 20]) { ctx.fillStyle = "#6b7280"; ctx.beginPath(); ctx.arc(s, 0, 13, 0, 7); ctx.fill(); ctx.fillStyle = "#17181c"; ctx.beginPath(); ctx.arc(s, 0, 5, 0, 7); ctx.fill(); } }
  else if (k === "cpu") { ctx.fillStyle = OUT; ctx.fillRect(-24, -24, 48, 48); ctx.fillStyle = "#c9ced6"; ctx.fillRect(-21, -21, 42, 42); ctx.fillStyle = "#ffb020"; ctx.fillRect(-6, -6, 12, 12); }
  else if (k === "ram") { ctx.fillStyle = OUT; ctx.fillRect(-44, -12, 88, 24); ctx.fillStyle = "#1f6f4a"; ctx.fillRect(-41, -9, 82, 18); ctx.fillStyle = "#ffcf3f"; ctx.fillRect(-41, 6, 82, 3); }
  else { ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-18, -24, 36, 46, 6); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(-15, -21, 30, 40, 5); ctx.fill(); ctx.fillStyle = "#7c4a2d"; ctx.fillRect(-15, -21, 30, 8); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(20, 0, 9, -1.2, 1.2); ctx.stroke(); ctx.strokeStyle = "rgba(124,74,45,.5)"; ctx.lineWidth = 2; for (const sx of [-6, 4]) { ctx.beginPath(); ctx.moveTo(sx, -28); ctx.quadraticCurveTo(sx + 6, -36, sx, -44); ctx.stroke(); } }
  ctx.restore();
}
function ik(sx, sy, hx, hy, l1, l2, side) {
  const dx = hx - sx, dy = hy - sy, d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.5), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / Math.hypot(dx, dy), uy = dy / Math.hypot(dx, dy), mx = sx + ux * a, my = sy + uy * a;
  const e1 = { x: mx - uy * h, y: my + ux * h }, e2 = { x: mx + uy * h, y: my - ux * h };
  return (e1.x - sx) * side + e1.y * 0.3 > (e2.x - sx) * side + e2.y * 0.3 ? e1 : e2; // elbows out and down
}
function limb(pts, w, c) { ctx.lineCap = ctx.lineJoin = "round"; for (const [col, ww] of [[OUT, w + 5], [c, w]]) { ctx.strokeStyle = col; ctx.lineWidth = ww; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y); ctx.stroke(); } }
const handsNow = [{ ...REST_L }, { ...REST_R }];
function drawCarter(dt) {
  // where the hands want to be: on the task, raised to cheer, or on his head when it goes wrong
  let want = game && state === "play" ? game.task.hands(game) : [REST_L, REST_R];
  if (mood.t > 0 && mood.kind === "cheer") want = [{ x: 150, y: 150 - Math.abs(Math.sin(T * 12)) * 20 }, { x: 450, y: 150 - Math.abs(Math.sin(T * 12 + 1)) * 20 }];
  if (mood.t > 0 && mood.kind === "sad") want = [{ x: 235, y: 150 }, { x: 365, y: 150 }];
  const k = 1 - Math.exp(-dt * 22); handsNow.forEach((h, i) => { h.x = lerp(h.x, want[i].x, k); h.y = lerp(h.y, want[i].y, k); });
  const bounce = mood.t > 0 && mood.kind === "cheer" ? -Math.abs(Math.sin(T * 12)) * 16 : 0, tilt = mood.t > 0 && mood.kind === "sad" ? Math.sin(T * 20) * 0.08 + 0.12 : Math.sin(T * 1.7) * 0.03;
  ctx.save(); ctx.translate(0, bounce);
  // torso
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(196, 262); ctx.quadraticCurveTo(300, 236, 404, 262); ctx.lineTo(392, 460); ctx.lineTo(208, 460); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#222326"; ctx.beginPath(); ctx.moveTo(202, 267); ctx.quadraticCurveTo(300, 243, 398, 267); ctx.lineTo(387, 460); ctx.lineTo(213, 460); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ff5a4e"; ctx.font = "800 22px system-ui"; ctx.textAlign = "center"; ctx.fillText("CPC", 300, 340);
  ctx.fillStyle = "#8a5a40"; ctx.beginPath(); ctx.roundRect(282, 228, 36, 34, 8); ctx.fill();
  ctx.restore();
  // head
  ctx.save(); ctx.translate(300, 160 + bounce); ctx.rotate(tilt);
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, 0, 86, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, 82, 0, 7); ctx.fill();
  ctx.fillStyle = "#8a5a40"; ctx.beginPath(); ctx.arc(0, 0, 77, 0, 7); ctx.fill();
  if (face.complete && face.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 77, 0, 7); ctx.clip(); ctx.drawImage(face, 14, 44, 180, 180, -77, -77, 154, 154); ctx.restore(); }
  ctx.restore();
}
// his arms reach over the bench edge to whatever he's working on
function drawArms() {
  const bounce = mood.t > 0 && mood.kind === "cheer" ? -Math.abs(Math.sin(T * 12)) * 16 : 0;
  // arms from the shoulders to the hands
  for (const [i, side] of [[0, -1], [1, 1]]) {
    const sx = 300 + side * 92, sy = 282 + bounce, h = handsNow[i], e = ik(sx, sy, h.x, h.y, 118, 112, side);
    limb([{ x: sx, y: sy }, e, h], 26, "#8a5a40");
    limb([{ x: sx, y: sy }, { x: lerp(sx, e.x, 0.5), y: lerp(sy, e.y, 0.5) }], 34, "#222326");
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(h.x, h.y, 19, 0, 7); ctx.fill(); ctx.fillStyle = "#8a5a40"; ctx.beginPath(); ctx.arc(h.x, h.y, 15.5, 0, 7); ctx.fill();
  }
}
function draw(dt) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = "#f1ece4"; ctx.fillRect(0, 0, W, H);
  const s = shake * 14; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (OX + rand(-s, s) * Z) * DPR, (OY + rand(-s, s) * Z) * DPR);
  // studio wall: shelf with his finished builds and a ring light
  ctx.fillStyle = "#e7dfd3"; ctx.fillRect(-400, 0, VW + 800, 440);
  ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(300, 160, 140, 0, 7); ctx.stroke();
  for (let i = 0; i < Math.min(score, 8); i++) { const x = 40 + (i % 4) * 34 + (i >= 4 ? 420 : 0), y = 60; ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(x - 13, y - 30, 26, 34, 3); ctx.fill(); ctx.fillStyle = `hsl(${i * 47} 80% 60%)`; ctx.fillRect(x - 9, y - 26, 3, 26); }
  ctx.fillStyle = "#c8b89f"; ctx.fillRect(10, 66, 160, 6); ctx.fillRect(430, 66, 160, 6);
  drawCarter(dt);
  // bench and the board he's working on
  ctx.fillStyle = OUT; ctx.fillRect(-400, 440, VW + 800, 12); ctx.fillStyle = "#b7895a"; ctx.fillRect(-400, 452, VW + 800, VH - 452 + 400);
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(96, 486, 408, 300, 14); ctx.fill(); ctx.fillStyle = "#1f6f4a"; ctx.beginPath(); ctx.roundRect(102, 492, 396, 288, 10); ctx.fill();
  ctx.strokeStyle = "rgba(255,207,63,.25)"; ctx.lineWidth = 2; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(110, 510 + i * 34); ctx.lineTo(180 + i * 20, 510 + i * 34); ctx.lineTo(200 + i * 20, 530 + i * 34); ctx.stroke(); }
  if (game && state === "play") game.task.draw(game);
  drawArms();
  // smoke from a failed build
  if (smoke > 0) for (let i = 0; i < 6; i++) { const k = ((T * 0.8 + i / 6) % 1); ctx.fillStyle = `rgba(80,80,90,${0.35 * (1 - k) * Math.min(1, smoke)})`; ctx.beginPath(); ctx.arc(300 + Math.sin(i * 3 + T) * 40, 620 - k * 260, 22 + k * 40, 0, 7); ctx.fill(); }
  for (const p of fx) { ctx.globalAlpha = clamp(p.life, 0, 1); ctx.fillStyle = p.c; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + T * 6); ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); }
  ctx.globalAlpha = 1;
  // HUD in the safe area above Carter
  if (state === "play" || state === "over") {
    ctx.textAlign = "left"; for (let i = 0; i < 4; i++) { const x = 470 + i * 30, on = i < lives; ctx.fillStyle = on ? "#1d1d1f" : "rgba(29,29,31,.15)"; ctx.beginPath(); ctx.roundRect(x - 9, 14, 18, 26, 3); ctx.fill(); ctx.fillStyle = on ? "#14b8a6" : "transparent"; ctx.fillRect(x - 5, 18, 3, 18); }
    ctx.textAlign = "center"; ctx.fillStyle = "#1d1d1f"; ctx.font = "800 34px system-ui"; ctx.fillText(score, 300, 44);
    if (game && state === "play") {
      if (phase === "intro") { const k = Math.min(1, phaseT * 5); ctx.save(); ctx.translate(300, 380); ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k); ctx.fillStyle = "#fff"; ctx.strokeStyle = OUT; ctx.lineWidth = 10; ctx.lineJoin = "round"; ctx.font = "900 64px system-ui"; ctx.strokeText(game.task.verb + "!", 0, 0); ctx.fillText(game.task.verb + "!", 0, 0); ctx.restore(); }
      if (phase === "go") { const left = clamp(1 - game.t / game.dur, 0, 1); ctx.fillStyle = "rgba(29,29,31,.15)"; ctx.beginPath(); ctx.roundRect(150, 800, 300, 10, 5); ctx.fill(); ctx.fillStyle = left < 0.25 ? "#ff5a4e" : "#1d1d1f"; ctx.beginPath(); ctx.roundRect(150, 800, 300 * left, 10, 5); ctx.fill(); }
      if (phase === "result") { const k = Math.min(1, phaseT * 6); ctx.save(); ctx.translate(300, 636); ctx.scale(k, k); ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, 0, 50, 0, 7); ctx.fill(); ctx.fillStyle = game.ok ? "#14b8a6" : "#ff5a4e"; ctx.beginPath(); ctx.arc(0, 0, 45, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.font = "900 50px system-ui"; ctx.textBaseline = "middle"; ctx.fillText(game.ok ? "✔" : "✖", 0, 3); ctx.textBaseline = "alphabetic"; ctx.restore(); }
    }
  }
}

let lastT = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  sim(dt);
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; } fx = fx.filter((p) => p.life > 0);
  draw(dt); requestAnimationFrame(frame);
}
resize(); requestAnimationFrame(frame);
