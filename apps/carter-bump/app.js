// Carter Bump — four Carters on a floating platform that shrinks into the sea. Move, dash into
// the others (a dashing Carter is heavy), knock them off. Last Carter standing takes the round;
// first to 3 rounds wins the match and the robots get sharper.
const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TOUCH = matchMedia("(pointer: coarse)").matches;
let W = 0, H = 0, DPR = 1;
function resize() { const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR; }
new ResizeObserver(resize).observe(canvas);
const face = new Image(); face.src = "carter.png";

/* ---------- tuning ---------- */
const R0 = 310, RMIN = 120, PR = 40, ACC = 2000, MAXS = 290, DASH = 820, DASH_T = 0.22, DASH_CD = 0.95, STEP = 1 / 240, TO = 3;
const SUITS = [
  { c: "#ff5a4e", d: "#c7392f" }, // you
  { c: "#14b8a6", d: "#0e8174" },
  { c: "#ffb020", d: "#c98500" },
  { c: "#8b5cf6", d: "#6236c9" },
];
let state = "menu", level = 0, T = 0, fighters = [], wins = [0, 0, 0, 0], radius = R0, roundT = 0, count = 0, endT = 0, winner = -1, fx = [], rings = [], shake = 0, zoom = 0, mega = null, megaT = 6, speedUp = 1;
try { level = clamp(+localStorage.getItem("carter-bump-level") || 0, 0, 20); } catch {}
const skill = () => clamp(0.22 + level * 0.12, 0.22, 0.95);

/* ---------- sound ---------- */
let ac, noise;
function audio() {
  try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } ac.resume(); } catch {}
}
function tone(f, len, vol = 0.1, type = "square", f2) { if (!ac || ac.state !== "running") return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function hiss(len, vol, f = 1200) { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; fl.type = "bandpass"; fl.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(fl).connect(g).connect(ac.destination); n.start(t); n.stop(t + len); }

/* ---------- setup ---------- */
function fighter(i) {
  const a = -Math.PI / 2 + (i * Math.PI) / 2 + Math.PI / 4, d = R0 * 0.55;
  return { i, x: Math.cos(a) * d, y: Math.sin(a) * d, vx: 0, vy: 0, dirX: -Math.cos(a), dirY: -Math.sin(a), dash: 0, cd: 0.5, alive: true, fall: 0, big: 0, squash: 0, stun: 0, walk: rand(0, 6), cheer: 0, ai: i ? { t: 0, mx: 0, my: 0, want: 0 } : null, lastHit: -1 };
}
function newRound() {
  fighters = [0, 1, 2, 3].map(fighter); radius = R0; roundT = 0; count = 3; endT = 0; winner = -1; mega = null; megaT = rand(5, 8); speedUp = 1;
  tone(440, 0.12, 0.08);
}
function start() { audio(); wins = [0, 0, 0, 0]; state = "play"; newRound(); $("#ui").classList.add("hide"); }

/* ---------- input ---------- */
const key = { up: 0, down: 0, left: 0, right: 0 }, stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
let dashPress = false;
const KEYS = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right" };
addEventListener("keydown", (e) => {
  if (state !== "play" && (e.code === "Enter" || e.code === "Space") && !e.repeat) { e.preventDefault(); start(); return; }
  if (KEYS[e.code]) { e.preventDefault(); key[KEYS[e.code]] = 1; }
  if (["Space", "KeyJ", "ShiftLeft", "ShiftRight", "KeyK"].includes(e.code)) { e.preventDefault(); if (!e.repeat) dashPress = true; }
});
addEventListener("keyup", (e) => { if (KEYS[e.code]) key[KEYS[e.code]] = 0; });
addEventListener("blur", () => { for (const k in key) key[k] = 0; stick.id = null; });
const wrap = $("#wrap");
wrap.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,a") || e.pointerType === "mouse") return;
  if (stick.id === null) { stick.id = e.pointerId; stick.ox = stick.x = e.clientX; stick.oy = stick.y = e.clientY; try { wrap.setPointerCapture(e.pointerId); } catch {} }
});
wrap.addEventListener("pointermove", (e) => { if (e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; } });
for (const ev of ["pointerup", "pointercancel"]) wrap.addEventListener(ev, (e) => { if (e.pointerId === stick.id) stick.id = null; });
const dashBtn = $("#dash");
dashBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); dashPress = true; dashBtn.classList.add("on"); });
for (const ev of ["pointerup", "pointercancel", "pointerleave"]) dashBtn.addEventListener(ev, () => dashBtn.classList.remove("on"));
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); };
$("#sub").textContent = TOUCH ? "thumb to move · 💨 to dash · knock them off" : "WASD move · space dash · knock them off";
function playerMove() {
  let x = key.right - key.left, y = key.down - key.up;
  if (stick.id !== null) { const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy); if (d > 8) { const k = Math.min(1, d / 50); x = (dx / d) * k; y = (dy / d) * k; } else x = y = 0; }
  const l = Math.hypot(x, y); return l > 1 ? { x: x / l, y: y / l } : { x, y };
}

/* ---------- robot Carters ---------- */
function think(f, dt) {
  const ai = f.ai, sk = skill(); ai.t -= dt;
  const d0 = Math.hypot(f.x, f.y);
  if (ai.t <= 0) {
    ai.t = lerp(0.35, 0.1, sk) * rand(0.7, 1.3);
    // pick a target: the nearest Carter, with a soft spot for the player
    let best = null, bd = 1e9;
    for (const o of fighters) if (o !== f && o.alive) { const d = Math.hypot(o.x - f.x, o.y - f.y) * (o.i === 0 ? lerp(1, 0.8, sk) : 1); if (d < bd) { bd = d; best = o; } }
    if (!best) { ai.mx = ai.my = 0; return; }
    let mx = best.x - f.x, my = best.y - f.y; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l;
    // line up so the push sends them outwards
    const ox = best.x / (Math.hypot(best.x, best.y) || 1), oy = best.y / (Math.hypot(best.x, best.y) || 1);
    mx = lerp(mx, mx + ox * 0.6, sk * 0.6); my = lerp(my, my + oy * 0.6, sk * 0.6);
    // stay away from the edge
    const edge = radius - d0;
    if (edge < 90 + (1 - sk) * 40) { const k = clamp(1 - edge / 120, 0, 1) * (0.6 + sk * 0.6); mx = lerp(mx, -f.x / (d0 || 1), k); my = lerp(my, -f.y / (d0 || 1), k); }
    // sidestep an incoming dash
    for (const o of fighters) if (o !== f && o.alive && o.dash > 0) {
      const dx = f.x - o.x, dy = f.y - o.y, d = Math.hypot(dx, dy), toward = (o.vx * dx + o.vy * dy) / (d * Math.hypot(o.vx, o.vy) || 1);
      if (d < 170 && toward > 0.8 && Math.random() < sk * 0.8) { mx = -dy / d; my = dx / d; if (mx * -f.x + my * -f.y < 0) { mx = -mx; my = -my; } }
    }
    const ml = Math.hypot(mx, my) || 1; ai.mx = mx / ml + rand(-0.25, 0.25) * (1 - sk); ai.my = my / ml + rand(-0.25, 0.25) * (1 - sk);
    ai.want = bd < 150 && Math.random() < 0.25 + sk * 0.55 && edge > 50;
  }
  return { x: ai.mx, y: ai.my, dash: ai.want && f.cd <= 0 && (ai.want = false, true) };
}

/* ---------- physics ---------- */
const sizeOf = (f) => (f.big > 0 ? 1.45 : 1);
const massOf = (f) => (f.big > 0 ? 2.3 : 1) * (f.dash > 0 ? 3 : 1);
function bonk(x, y, power, color) {
  for (let i = 0; i < 8 + power * 10; i++) { const a = rand(0, 6.28), v = rand(80, 340) * (0.6 + power); fx.push({ k: "bit", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: i % 2 ? "#fff" : color, r: rand(2, 5), life: 0.45, max: 0.45 }); }
  fx.push({ k: "star", x, y, r: 26 + power * 30, a: rand(0, 6), life: 0.18, max: 0.18 });
  shake = Math.max(shake, 0.08 + power * 0.18); tone(140 + power * 60, 0.12, 0.12 + power * 0.1, "square", 60); hiss(0.08, 0.1 + power * 0.1, 800);
}
function sim(dt) {
  T += dt;
  for (const r of rings) r.t += dt; rings = rings.filter((r) => r.t < 1.2);
  if (state !== "play") return;
  dt *= speedUp;
  if (count > 0) { const c0 = Math.ceil(count); count -= dt; if (Math.ceil(count) !== c0 && count > 0) tone(440, 0.12, 0.08); if (count <= 0) tone(880, 0.25, 0.1); return; }
  roundT += dt;
  if (winner < 0) radius = Math.max(RMIN, R0 - Math.max(0, roundT - 7) * 7.5);
  // bonus: a mega mushroom-free "big Carter" orb now and then
  megaT -= dt;
  if (!mega && megaT <= 0) { const a = rand(0, 6.28), d = rand(0, radius * 0.55); mega = { x: Math.cos(a) * d, y: Math.sin(a) * d, t: 0 }; }
  if (mega) mega.t += dt;
  const me = fighters[0];
  for (const f of fighters) {
    if (!f.alive) { f.fall += dt; continue; }
    f.dash = Math.max(0, f.dash - dt); f.cd = Math.max(0, f.cd - dt); f.big = Math.max(0, f.big - dt); f.stun = Math.max(0, f.stun - dt); f.squash = Math.max(0, f.squash - dt * 4);
    const ctl = f.ai ? think(f, dt) : { ...playerMove(), dash: dashPress };
    if (!f.ai) dashPress = false;
    if (!ctl) continue;
    const ml = Math.hypot(ctl.x, ctl.y);
    if (ml > 0.1) { f.dirX = ctl.x / ml; f.dirY = ctl.y / ml; }
    if (ctl.dash && f.cd <= 0 && f.stun <= 0 && winner < 0) {
      f.dash = DASH_T; f.cd = DASH_CD; f.vx = f.dirX * DASH; f.vy = f.dirY * DASH; f.squash = 0.4; hiss(0.25, 0.12, 2000);
      for (let k = 0; k < 6; k++) fx.push({ k: "puff", x: f.x - f.dirX * 20, y: f.y - f.dirY * 20, vx: -f.dirX * rand(40, 120) + rand(-40, 40), vy: -f.dirY * rand(40, 120) + rand(-40, 40), r: rand(6, 12), life: 0.4, max: 0.4 });
    }
    if (f.dash <= 0) {
      const ctrl = f.stun > 0 ? 0.25 : 1, max = MAXS * (f.big > 0 ? 0.85 : 1);
      f.vx += ctl.x * ACC * ctrl * dt; f.vy += ctl.y * ACC * ctrl * dt;
      const sp = Math.hypot(f.vx, f.vy); if (sp > max) { const k = Math.max(max / sp, Math.exp(-dt * 6)); f.vx *= k; f.vy *= k; }
      if (ml < 0.1) { f.vx *= Math.exp(-dt * 5); f.vy *= Math.exp(-dt * 5); }
    }
    f.x += f.vx * dt; f.y += f.vy * dt; f.walk += Math.hypot(f.vx, f.vy) * dt * 0.05;
    if (mega && Math.hypot(f.x - mega.x, f.y - mega.y) < PR * sizeOf(f) + 22) { f.big = 6; mega = null; megaT = rand(9, 13); tone(330, 0.4, 0.1, "triangle", 990); bonk(f.x, f.y, 0.4, "#ffb020"); }
  }
  // bumps
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const a = fighters[i], b = fighters[j]; if (!a.alive || !b.alive) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = PR * (sizeOf(a) + sizeOf(b));
    if (d >= min || d === 0) continue;
    const nx = dx / d, ny = dy / d, ma = massOf(a), mb = massOf(b), o = min - d;
    a.x -= nx * o * (mb / (ma + mb)); a.y -= ny * o * (mb / (ma + mb)); b.x += nx * o * (ma / (ma + mb)); b.y += ny * o * (ma / (ma + mb));
    const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rv < 0) {
      const j2 = (-(1 + 0.95) * rv) / (1 / ma + 1 / mb);
      a.vx -= (j2 / ma) * nx; a.vy -= (j2 / ma) * ny; b.vx += (j2 / mb) * nx; b.vy += (j2 / mb) * ny;
      // a dash lands a real shove
      for (const [p, q, s] of [[a, b, 1], [b, a, -1]]) if (p.dash > 0) { q.vx += nx * s * 380; q.vy += ny * s * 380; q.stun = 0.35; q.squash = 1; q.lastHit = p.i; p.dash = 0; p.vx *= 0.3; p.vy *= 0.3; }
      const power = clamp(-rv / 900, 0.15, 1.2); bonk((a.x + b.x) / 2, (a.y + b.y) / 2, power, SUITS[a.dash > b.dash ? a.i : b.i].c);
      a.squash = Math.max(a.squash, power); b.squash = Math.max(b.squash, power); a.lastHit = b.i; b.lastHit = a.i; a.lastHitT = b.lastHitT = T;
    }
  }
  // falling off
  for (const f of fighters) if (f.alive && Math.hypot(f.x, f.y) > radius + PR * 0.3 * sizeOf(f)) {
    f.alive = false; f.fall = 0; f.selfFall = f.lastHitT === undefined || T - f.lastHitT > 1.5; rings.push({ x: f.x * 1.06, y: f.y * 1.06, t: 0, c: SUITS[f.i].c });
    tone(500, 0.5, 0.08, "sine", 120); setTimeout(() => hiss(0.5, 0.25, 500), 350);
    for (const o of fighters) if (o.alive && o.i !== f.i) o.cheer = 0.8;
    if (f.i === 0) speedUp = 2.2; // you're out: fast-forward the rest
  }
  const alive = fighters.filter((f) => f.alive);
  if (alive.length <= 1 && winner < 0) {
    winner = alive.length ? alive[0].i : (fighters.reduce((a, b) => (a.fall < b.fall ? a : b)).i);
    wins[winner]++; endT = 0; speedUp = 1; if (alive[0]) alive[0].cheer = 3;
    tone(winner === 0 ? 660 : 300, 0.2, 0.1); setTimeout(() => tone(winner === 0 ? 990 : 220, 0.35, 0.1), 160);
  }
  if (winner >= 0) { endT += dt; if (endT > 2) { if (Math.max(...wins) >= TO) return matchOver(); newRound(); } }
}
function matchOver() {
  const won = wins[0] >= TO; state = "over";
  if (won) { level++; try { localStorage.setItem("carter-bump-level", String(level)); } catch {} }
  $("#big").textContent = won ? "🏆" : `${wins[0]} : ${Math.max(...wins.slice(1))}`;
  $("#sub").textContent = won ? `on to match ${level + 1}` : "";
  $("#go").textContent = won ? "▶" : "↻"; $("#ui").classList.remove("hide");
}

/* ---------- drawing ---------- */
const OUT = "#141416";
function carterFace(x, y, r, ring, { alpha = 1, rot = 0, ringW = 4 } = {}) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, 0, r + ringW + 2.5, 0, 7); ctx.fill();
  ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(0, 0, r + ringW, 0, 7); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, r + 1.5, 0, 7); ctx.fill();
  ctx.fillStyle = "#8a5a40"; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  if (face.complete && face.naturalWidth) { ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.clip(); ctx.drawImage(face, 14, 44, 180, 180, -r, -r, r * 2, r * 2); }
  ctx.restore();
}
// a Carter seen from slightly above: shadow, chunky body in his suit colour, waving hands, big face
function drawCarter(f) {
  const s = SUITS[f.i], k = sizeOf(f), sp = Math.hypot(f.vx, f.vy);
  let sc = k, y0 = 0, rot = 0, alpha = 1;
  if (!f.alive) { const t = f.fall; sc = k * Math.max(0, 1 - t * 0.9); y0 = t * t * 140; rot = t * 7; alpha = clamp(1 - t * 0.8, 0, 1); if (sc <= 0) return; }
  const hop = f.cheer > 0 ? Math.abs(Math.sin(T * 12)) * 14 : 0, sq = f.squash * 0.25;
  ctx.save(); ctx.translate(f.x, f.y + y0); ctx.globalAlpha = alpha;
  if (f.alive) { ctx.fillStyle = "rgba(20,40,60,.25)"; ctx.beginPath(); ctx.ellipse(0, PR * 0.75 * sc, PR * 1.05 * sc, PR * 0.4 * sc, 0, 0, 7); ctx.fill(); }
  ctx.translate(0, -hop); ctx.rotate(rot); ctx.scale(sc * (1 + sq), sc * (1 - sq * 0.8));
  if (f.dash > 0) { ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 4; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-f.dirX * 40 + f.dirY * i * 14, -f.dirY * 40 - f.dirX * i * 14); ctx.lineTo(-f.dirX * 80 + f.dirY * i * 14, -f.dirY * 80 - f.dirX * i * 14); ctx.stroke(); } }
  // body
  const bob = Math.sin(f.walk * 3) * Math.min(1, sp / 150);
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(0, PR * 0.45, PR * 0.82, PR * 0.62, 0, 0, 7); ctx.fill();
  ctx.fillStyle = s.c; ctx.beginPath(); ctx.ellipse(0, PR * 0.45, PR * 0.74, PR * 0.54, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.beginPath(); ctx.ellipse(-PR * 0.25, PR * 0.32, PR * 0.25, PR * 0.14, -0.4, 0, 7); ctx.fill();
  // hands: forward when dashing, up when cheering, swinging when walking
  for (const side of [-1, 1]) {
    let hx = side * PR * 0.85, hy = PR * 0.45 + bob * side * 6;
    if (f.dash > 0) { hx = f.dirX * PR * 0.9 + side * f.dirY * 10; hy = f.dirY * PR * 0.9 + PR * 0.2 - side * f.dirX * 10; }
    else if (f.cheer > 0) { hx = side * PR * 0.95; hy = -PR * 0.5 - Math.abs(Math.sin(T * 12)) * 8; }
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(hx, hy, 9, 0, 7); ctx.fill(); ctx.fillStyle = "#8a5a40"; ctx.beginPath(); ctx.arc(hx, hy, 6.5, 0, 7); ctx.fill();
  }
  carterFace(f.dirX * 3, -PR * 0.2 + f.dirY * 2, PR * 0.78, s.c, { rot: f.stun > 0 ? Math.sin(T * 30) * 0.2 : 0 });
  if (f.stun > 0) for (let i = 0; i < 3; i++) { const a = T * 6 + (i * Math.PI * 2) / 3; ctx.fillStyle = "#ffd23f"; ctx.font = "16px system-ui"; ctx.textAlign = "center"; ctx.fillText("★", Math.cos(a) * 30, -PR * 1.1 + Math.sin(a) * 8); }
  ctx.restore();
}
function draw(dt) {
  // camera zooms in as the platform shrinks
  const want = Math.min(W / (radius * 2 + (W < 600 ? 70 : 220)), (H - 90) / (radius * 2 + 160));
  zoom = zoom ? lerp(zoom, want, 1 - Math.exp(-dt * 3)) : want;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const sea = ctx.createLinearGradient(0, 0, 0, H); sea.addColorStop(0, "#a5e3f0"); sea.addColorStop(1, "#5ec2da"); ctx.fillStyle = sea; ctx.fillRect(0, 0, W, H);
  const sh = shake * 14, cx = W / 2 + rand(-sh, sh), cy = H / 2 + 20 + rand(-sh, sh);
  ctx.setTransform(DPR * zoom, 0, 0, DPR * zoom, cx * DPR, cy * DPR);
  // waves
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) { const rr = R0 + 40 + i * 60 + ((T * 18) % 60); ctx.globalAlpha = clamp(1 - i / 9, 0, 1) * 0.6; ctx.beginPath(); ctx.arc(0, 0, rr, 0, 7); ctx.stroke(); }
  ctx.globalAlpha = 1;
  // fans: Carter heads bobbing in swim rings around the platform
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + T * 0.05, d = R0 + 95 + Math.sin(i * 7) * 18, x = Math.cos(a) * d, y = Math.sin(a) * d * 0.92, bob = Math.sin(T * 2 + i) * 4 - (fighters.some((f) => f.cheer > 0) ? Math.abs(Math.sin(T * 10 + i)) * 10 : 0);
    ctx.fillStyle = "rgba(20,60,80,.18)"; ctx.beginPath(); ctx.ellipse(x, y + 10, 32, 12, 0, 0, 7); ctx.fill();
    ctx.lineWidth = 11; ctx.strokeStyle = i % 2 ? "#ff5a4e" : "#fff"; ctx.beginPath(); ctx.ellipse(x, y + 6, 25, 11, 0, 0, 7); ctx.stroke();
    carterFace(x, y - 8 + bob, 15, SUITS[i % 4].c, { ringW: 2.5 });
  }
  // the platform
  ctx.fillStyle = "#3a7f93"; ctx.beginPath(); ctx.ellipse(0, 18, radius + 6, radius + 4, 0, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(-radius * 0.3, -radius * 0.3, 10, 0, 0, radius); g.addColorStop(0, "#fff8ec"); g.addColorStop(1, "#f1e2c8");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, radius, 0, 7); ctx.fill();
  ctx.strokeStyle = winner < 0 && roundT > 6 && roundT < 9 ? `rgba(255,90,78,${0.5 + 0.5 * Math.sin(T * 12)})` : "#ff5a4e"; ctx.lineWidth = 7; ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, radius - 4, 0, 7); ctx.clip();
  ctx.strokeStyle = "rgba(0,0,0,.05)"; ctx.lineWidth = 2; for (let rr = 60; rr < R0; rr += 60) { ctx.beginPath(); ctx.arc(0, 0, rr, 0, 7); ctx.stroke(); }
  carterFace(0, 0, Math.min(90, radius * 0.6), "#ffb020", { alpha: 0.18, ringW: 6 }); // centre logo
  ctx.restore();
  if (mega) { const p = 1 + Math.sin(mega.t * 8) * 0.1; ctx.fillStyle = "rgba(255,176,32,.35)"; ctx.beginPath(); ctx.arc(mega.x, mega.y, 30 * p, 0, 7); ctx.fill(); carterFace(mega.x, mega.y - Math.sin(mega.t * 4) * 4, 15 * p, "#ffb020", { ringW: 3 }); ctx.fillStyle = "#1d1d1f"; ctx.font = "800 14px system-ui"; ctx.textAlign = "center"; ctx.fillText("▲", mega.x, mega.y - 30); }
  // splashes, then Carters (back to front), then sparks
  for (const r of rings) { const k = r.t / 1.2; ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 6 * (1 - k) + 1; ctx.beginPath(); ctx.ellipse(r.x, r.y, 20 + k * 90, 8 + k * 36, 0, 0, 7); ctx.stroke(); }
  for (const f of [...fighters].filter((f) => !f.alive)) drawCarter(f);
  for (const f of [...fighters].filter((f) => f.alive).sort((a, b) => a.y - b.y)) drawCarter(f);
  for (const p of fx) {
    const a = clamp(p.life / p.max, 0, 1); ctx.globalAlpha = a;
    if (p.k === "bit") { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    else if (p.k === "puff") { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.6 - a), 0, 7); ctx.fill(); }
    else { ctx.save(); ctx.globalAlpha = 1; ctx.translate(p.x, p.y); ctx.rotate(p.a); for (const [c, kk] of [["#ffb020", 1], ["#fff", 0.6]]) { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < 16; i++) { const rr = p.r * kk * (i % 2 ? 0.42 : 1) * (0.6 + 0.4 * a); ctx.lineTo(Math.cos((i * Math.PI) / 8) * rr, Math.sin((i * Math.PI) / 8) * rr); } ctx.fill(); } ctx.restore(); }
  }
  ctx.globalAlpha = 1;
  // HUD: the four Carters with their round wins
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== "menu") {
    const gap = Math.min(78, (W - 70) / 4), x0 = W / 2 - gap * 1.5 + (W < 420 ? 20 : 0);
    fighters.forEach((f, i) => {
      const x = x0 + i * gap; carterFace(x, 30, 14, SUITS[i].c, { alpha: f.alive ? 1 : 0.35, ringW: 3 });
      for (let k = 0; k < TO; k++) { ctx.fillStyle = k < wins[i] ? SUITS[i].c : "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.arc(x - 12 + k * 12, 58, 4, 0, 7); ctx.fill(); }
      if (i === 0) { ctx.fillStyle = "#1d1d1f"; ctx.beginPath(); ctx.moveTo(x - 5, 4); ctx.lineTo(x + 5, 4); ctx.lineTo(x, 10); ctx.fill(); }
    });
    ctx.textAlign = "center"; ctx.fillStyle = "#1d1d1f";
    if (count > 0) { ctx.font = `800 ${Math.min(120, W * 0.25)}px system-ui`; ctx.globalAlpha = 0.85; ctx.fillText(Math.ceil(count), W / 2, H * 0.42); ctx.globalAlpha = 1; }
    if (winner >= 0 && endT < 2) { carterFace(W / 2, H * 0.3, 44, SUITS[winner].c, { ringW: 7, rot: Math.sin(T * 10) * 0.1 }); ctx.font = "800 30px system-ui"; ctx.fillStyle = "#fff"; ctx.fillText("👑", W / 2, H * 0.3 - 58); }
    if (state === "play" && fighters[0] && !fighters[0].alive && winner < 0) { ctx.font = "800 15px system-ui"; ctx.fillStyle = "#1d4b5a"; ctx.fillText("splash! ⏩", W / 2, H - 40); }
    if (stick.id !== null) { ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(stick.ox, stick.oy, 50, 0, 7); ctx.stroke(); const dx = clamp(stick.x - stick.ox, -50, 50), dy = clamp(stick.y - stick.oy, -50, 50); ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.beginPath(); ctx.arc(stick.ox + dx, stick.oy + dy, 22, 0, 7); ctx.fill(); }
    // dash cooldown ring around the player's HUD face
    const me = fighters[0]; if (me && me.alive && me.cd > 0) { ctx.strokeStyle = "#1d1d1f"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x0, 30, 21, -Math.PI / 2, -Math.PI / 2 + (1 - me.cd / DASH_CD) * Math.PI * 2); ctx.stroke(); }
  }
}

let last = performance.now(), acc = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; acc += dt;
  while (acc >= STEP) { sim(STEP); acc -= STEP; }
  for (const p of fx) { p.life -= dt; if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; } } fx = fx.filter((p) => p.life > 0);
  for (const f of fighters) f.cheer = Math.max(0, f.cheer - dt);
  shake = Math.max(0, shake - dt);
  draw(dt); requestAnimationFrame(frame);
}
resize(); fighters = [0, 1, 2, 3].map(fighter); for (const f of fighters) f.cheer = 99;
requestAnimationFrame(frame);
