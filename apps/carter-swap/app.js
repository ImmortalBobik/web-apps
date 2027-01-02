// Carter Swap — Carter can't walk. Tap an angry machine and the two of you trade places, so the ink
// meant for him hits it instead. Walking battery bombs blow up everything around them.
import { POSE, KEYS, drawFighter } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const TAU = Math.PI * 2, OUT = "#141416", STEP = 1 / 240, MID = 72; // MID: height of chests and ink above the floor
const INK = ["#ff4fa3", "#2f8bff", "#8b45ff", "#ff6a2b"];
let W = 0, H = 0, DPR = 1, Z = 1, VW = 600, VH = 1200, X0 = 55, X1 = 545, Y0 = 330, Y1 = 1100;
function resize() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR;
  Z = Math.min(W / 600, H / 920) || 1; VW = W / Z || 600; VH = H / Z || 1200;
  const aw = Math.min(VW - 120, 900); X0 = (VW - aw) / 2; X1 = VW - X0; Y0 = 80 / Z + 240; Y1 = VH - Math.max(55, VH * 0.09);
}

/* ---------- state ---------- */
let state = "menu", T = 0, time = 0, score = 0, best = 0, hearts = 3, foes = [], balls = [], fx = [], combo = 0, comboT = 0, inv = 0, cool = 0, shake = 0, freeze = 0, flash = 0, slow = 0, endT = 0, overAt = 0, spawnT = 0, born = 0, swaps = 0, landT = 0, winT = 0, botWait = 0;
try { best = +localStorage.getItem("carter-swap-best") || 0; } catch {}
const me = { x: 300, y: 700 }, carter = { kind: "carter", size: 1, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, headScale: 1.2 };
new ResizeObserver(resize).observe(canvas);
function reset() {
  time = score = combo = comboT = inv = cool = shake = freeze = flash = slow = endT = born = swaps = landT = winT = botWait = 0; hearts = 3; foes = []; balls = []; fx = []; spawnT = 0.8;
  me.x = VW / 2; me.y = lerp(Y0, Y1, 0.55);
  // an opening that shows the trick: a ring of printers, firing one after another
  [[0.13, 0.2], [0.87, 0.26], [0.16, 0.9], [0.84, 0.86]].forEach(([u, v], i) => spawn("printer", lerp(X0, X1, u), lerp(Y0, Y1, v), 0.15 + i * 0.1, 0.35 + i * 0.55));
}
function start() { audio(); reset(); state = "play"; $("#ui").classList.add("hide"); }

/* ---------- the machines ---------- */
const hard = () => clamp(time / 75, 0, 1);
function spawn(kind, x, y, inT = 0.8, wait) {
  if (x === undefined) { let bx = 0, by = 0, bd = -1; for (let i = 0; i < 12; i++) { const px = rand(X0, X1), py = rand(Y0, Y1); const d = Math.min(Math.hypot(px - me.x, py - me.y), ...foes.map((f) => Math.hypot(px - f.x, py - f.y) * 1.4)); if (d > bd) { bd = d; bx = px; by = py; } } x = bx; y = by; }
  foes.push({ id: ++born, kind, x, y, inT, cool: wait ?? rand(0.9, 2.2), aim: 0, dizzy: 0, wob: rand(0, TAU), c: pick(INK), sq: 0, vx: rand(-1, 1), vy: rand(-1, 1) });
}
function think(f, dt) {
  f.sq = Math.max(0, f.sq - dt * 4); if (f.inT > 0) { f.inT -= dt; return; } if (f.dizzy > 0) { f.dizzy -= dt; return; }
  const d = hard(), dx = me.x - f.x, dy = me.y - f.y, l = Math.hypot(dx, dy) || 1;
  if (f.kind === "bomb") { const v = lerp(70, 135, d); f.x += (dx / l) * v * dt; f.y += (dy / l) * v * dt; f.wob += dt * 12; return; }
  if (f.aim > 0) { f.aim -= dt; if (f.aim <= 0) shoot(f, dx / l, dy / l); return; }
  f.wob += dt * 3; const v = 26 + d * 30; f.x += f.vx * v * dt; f.y += f.vy * v * dt;
  if (f.x < X0 || f.x > X1) { f.vx = -f.vx; f.x = clamp(f.x, X0, X1); } if (f.y < Y0 || f.y > Y1) { f.vy = -f.vy; f.y = clamp(f.y, Y0, Y1); }
  f.cool -= dt; if (f.cool <= 0 && l > 120) { f.aim = lerp(0.65, 0.48, d); tone(300, 0.25, 0.025, "triangle", 620); }
}
function shoot(f, ux, uy) {
  const d = hard(), v = lerp(330, 500, d) * (f.kind === "big" ? 0.85 : 1), spread = f.kind === "big" ? [-0.3, 0, 0.3] : [0];
  for (const a of spread) { const c = Math.cos(a), s = Math.sin(a), x = ux * c - uy * s, y = ux * s + uy * c; balls.push({ x: f.x + x * 50, y: f.y + y * 50, vx: x * v, vy: y * v, c: f.c, from: f.id, age: 0 }); }
  f.cool = lerp(2.5, 1.5, d) * rand(0.8, 1.25); f.sq = 1; tone(190, 0.14, 0.07, "square", 90); burst(0.18, 0.08, 1500);
}

/* ---------- the swap ---------- */
function swap(f) {
  if (!f || f.inT > 0 || f.gone || cool > 0 || (state !== "play" && state !== "menu")) return;
  const a = { x: me.x, y: me.y }, b = { x: f.x, y: f.y };
  fx.push({ k: "zip", x: a.x, y: a.y - MID, x2: b.x, y2: b.y - MID, c: "#fff", life: 0.25 });
  ring(a.x, a.y - MID, f.c); ring(b.x, b.y - MID, "#fff");
  me.x = clamp(b.x, X0, X1); me.y = clamp(b.y, Y0, Y1); f.x = a.x; f.y = a.y; f.dizzy = 0.9; f.aim = 0; f.sq = 1; f.cool = Math.max(f.cool, 0.6);
  cool = 0.28; inv = Math.max(inv, 0.07); landT = 0.28; slow = 0.22; swaps++; shake = Math.max(shake, 0.12); carter.face = b.x < a.x ? -1 : 1;
  tone(260, 0.16, 0.08, "sine", 1100); burst(0.25, 0.12, 2500, "highpass");
}
const ring = (x, y, c) => fx.push({ k: "ring", x, y, c, life: 0.3 });
const splat = (x, y, c, n, v = 520) => { for (let i = 0; i < n && fx.length < 260; i++) { const a = rand(0, TAU), s = rand(80, v); fx.push({ k: "bit", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 180, g: 1300, r: rand(6, 17), c: i % 4 ? c : "#fff", life: rand(0.35, 0.75), a: rand(0, 6), va: rand(-12, 12) }); } };
function kill(f, c) {
  if (f.gone) return; f.gone = 1; combo++; comboT = 2.6; const p = 10 * Math.min(combo, 10) * (f.kind === "big" ? 2 : 1); if (state === "play") score += p;
  freeze = Math.max(freeze, 0.055); shake = Math.max(shake, 0.28); winT = 0.5;
  splat(f.x, f.y - MID, c || f.c, f.kind === "big" ? 36 : 22);
  for (let i = 0; i < 5; i++) fx.push({ k: "paper", x: f.x, y: f.y - MID, vx: rand(-260, 260), vy: rand(-520, -120), g: 800, a: rand(0, 6), va: rand(-10, 10), life: rand(0.6, 1) });
  fx.push({ k: "mark", x: f.x, y: f.y - 8, c: c || f.c, r: rand(38, 52), life: 4, s: rand(0, 6) });
  fx.push({ k: "pop", x: f.x, y: f.y - 130, vy: -90, s: combo > 1 ? `x${combo}` : `+${p}`, size: Math.min(44 + combo * 7, 100), c: combo > 2 ? "#ffef5a" : "#fff", life: 0.8 });
  tone(440 * Math.pow(1.12, Math.min(combo, 14)), 0.18, 0.09, "square"); tone(120, 0.2, 0.1, "sawtooth", 40); burst(0.45, 0.22, 1100);
  if (f.kind === "bomb") boom(f.x, f.y);
}
function boom(x, y) {
  ring(x, y - MID, "#ffef5a"); fx.push({ k: "boom", x, y: y - MID, life: 0.35 }); shake = 0.55; freeze = Math.max(freeze, 0.09); splat(x, y - MID, "#ff9f1a", 30, 800); burst(0.8, 0.5, 500);
  for (const f of foes) if (!f.gone && f.inT <= 0 && Math.hypot(f.x - x, f.y - y) < 190) kill(f, "#ff9f1a");
}
function hurt(c) {
  if (state !== "play") return; hearts--; combo = 0; inv = 1.3; shake = 0.6; flash = 0.45; freeze = 0.1; splat(me.x, me.y - MID, c, 18); tone(230, 0.4, 0.12, "sawtooth", 60); burst(0.5, 0.35, 700);
  if (hearts <= 0) { state = "dead"; endT = 0; }
}
function sim(real) {
  T += real; shake = Math.max(0, shake - real); flash = Math.max(0, flash - real); if (freeze > 0) { freeze -= real; return; }
  slow = Math.max(0, slow - real); cool = Math.max(0, cool - real); landT = Math.max(0, landT - real); winT = Math.max(0, winT - real);
  const dt = real * (state === "dead" ? 0.35 : slow > 0 ? 0.55 : 1);
  for (const p of fx) { p.life -= dt; if (p.vx !== undefined) p.x += p.vx * dt; if (p.vy !== undefined) p.y += p.vy * dt; if (p.g) p.vy += p.g * dt; if (p.va) p.a += p.va * dt; } fx = fx.filter((p) => p.life > 0);
  if (state === "over") return; if (state === "dead") { endT += real; if (endT > 1.2) over(); }
  else { time += state === "play" ? dt : 0; inv = Math.max(0, inv - dt); comboT -= dt; if (comboT <= 0) combo = 0;
    spawnT -= dt; const d = hard(), want = Math.round(lerp(4, 7, d)); if (foes.length < 2) spawnT = Math.min(spawnT, 0.15);
    if (spawnT <= 0 && foes.length < want) { const bombs = foes.filter((f) => f.kind === "bomb").length, r = Math.random(); spawn(time > 5 && bombs < 2 && r < 0.24 ? "bomb" : time > 18 && r > 0.84 ? "big" : "printer"); spawnT = lerp(1.1, 0.55, d); } }
  for (const f of foes) if (state === "play" || state === "menu") think(f, dt);
  for (let i = 0; i < foes.length; i++) for (let j = i + 1; j < foes.length; j++) { const a = foes[i], b = foes[j], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); if (l < 84 && l > 0.1 && !a.dizzy && !b.dizzy) { const k = ((84 - l) / l) * 0.5; a.x -= dx * k * 0.1; a.y -= dy * k * 0.1; b.x += dx * k * 0.1; b.y += dy * k * 0.1; } }
  for (const b of balls) {
    b.age += dt; b.x += b.vx * dt; b.y += b.vy * dt; if (state === "dead") continue;
    for (const f of foes) if (!f.gone && f.inT <= 0 && (f.id !== b.from || b.age > 0.5) && Math.hypot(b.x - f.x, b.y - f.y) < (f.kind === "big" ? 62 : 48)) { b.gone = 1; kill(f, b.c); break; }
    if (!b.gone && inv <= 0 && Math.hypot(b.x - me.x, b.y - me.y) < 36) { b.gone = 1; hurt(b.c); }
  }
  for (const f of foes) if (f.kind === "bomb" && !f.gone && f.inT <= 0 && !f.dizzy && state !== "dead" && Math.hypot(f.x - me.x, f.y - me.y) < 52) { f.gone = 1; if (inv <= 0) hurt("#ff9f1a"); boom(f.x, f.y); }
  balls = balls.filter((b) => !b.gone && b.x > -40 && b.x < VW + 40 && b.y > -40 && b.y < VH + 80); foes = foes.filter((f) => !f.gone);
  if (state === "menu") autopilot(real);
}
function over() { state = "over"; overAt = T; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-swap-best", String(best)); } catch {} } $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide"); }

/* ---------- input: tap a machine (arrow keys pick the nearest one that way) ---------- */
const box0 = $("#wrap");
box0.addEventListener("pointerdown", (e) => {
  if (state !== "play" || e.target.closest("button,a")) return; const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / Z, y = (e.clientY - r.top) / Z;
  let hit = null, bd = 130; for (const f of foes) { if (f.inT > 0) continue; const d = Math.hypot(f.x - x, f.y - MID - y); if (d < bd) { bd = d; hit = f; } } if (hit) swap(hit); else ring(x, y, "#fff");
});
box0.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("keydown", (e) => {
  const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }[e.code];
  if (dir) { e.preventDefault(); if (state !== "play" || e.repeat) return; let hit = null, bs = 1e9; for (const f of foes) { const dx = f.x - me.x, dy = f.y - me.y, along = dx * dir[0] + dy * dir[1], side = Math.abs(dx * dir[1] - dy * dir[0]); if (f.inT <= 0 && along > 20 && along + side * 2 < bs) { bs = along + side * 2; hit = f; } } swap(hit); }
  if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat && (state === "menu" || (state === "over" && T - overAt > 0.4))) start(); }
});
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); }; $("#sub").textContent = "tap a machine · swap places";

/* ---------- autopilot: used by the menu, the tester and the video ---------- */
const eta = (x, y, b) => { const v2 = b.vx * b.vx + b.vy * b.vy, t = ((x - b.x) * b.vx + (y - b.y) * b.vy) / v2; return t > 0 && Math.hypot(b.x + b.vx * t - x, b.y + b.vy * t - y) < 46 ? t : 9; };
function autopilot(dt) {
  botWait -= dt; if (cool > 0 || botWait > 0) return;
  const seen = balls.filter((b) => b.age > 0.17), soon = Math.min(9, ...seen.map((b) => eta(me.x, me.y, b))), near = foes.some((f) => f.kind === "bomb" && f.inT <= 0 && !f.dizzy && Math.hypot(f.x - me.x, f.y - me.y) < 125);
  if (soon > 0.3 && !near) return;
  let hit = null, bs = -1e9;
  for (const f of foes) { if (f.inT > 0) continue;
    let s = rand(0, 1.5); for (const b of balls) { if (eta(f.x, f.y, b) < 0.45 && b.from !== f.id) s -= 8; if (eta(me.x, me.y, b) < 0.8) s += 5; }
    for (const o of foes) { if (o === f || o.inT > 0) continue; const dm = Math.hypot(o.x - me.x, o.y - me.y), dn = Math.hypot(o.x - f.x, o.y - f.y); if (o.kind === "bomb" && dn < 130) s -= 7; if (f.kind === "bomb" && dm < 180 && soon < 9) s += 4; }
    s += Math.min(3, Math.hypot(f.x - me.x, f.y - me.y) / 120); if (s > bs) { bs = s; hit = f; } }
  if (hit) { swap(hit); botWait = rand(0.08, 0.2); }
}

/* ---------- sound ---------- */
let ac, noise, hiss = 0;
function audio() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } ac.resume(); } catch {} }
function tone(f, len, vol = 0.08, type = "square", f2, w = 0) { if (!ac || ac.state !== "running" || state === "menu") return; const n = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + len); g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(0.001, n + len); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running" || state === "menu") return; const n = ac.currentTime, b = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); b.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(0.001, n + len); b.connect(f).connect(g).connect(ac.destination); hiss = (hiss + 0.07) % 0.3; b.start(n, hiss); b.stop(n + len); } // no Math.random here: it must not change the run

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }, rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }, box = (x, y, w, h, r, c) => { rr(x - 4, y - 4, w + 8, h + 8, r + 3, OUT); rr(x, y, w, h, r, c); };
const line = (x1, y1, x2, y2, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
const eyes = (x, y, g, r, lx, ly, dizzy) => { for (const s of [-1, 1]) { const ex = x + s * g; dot(ex, y, r + 3, OUT); dot(ex, y, r, "#fff"); if (dizzy) { line(ex - r * 0.5, y - r * 0.5, ex + r * 0.5, y + r * 0.5, 3.5, OUT); line(ex + r * 0.5, y - r * 0.5, ex - r * 0.5, y + r * 0.5, 3.5, OUT); } else { dot(ex + lx * r * 0.4, y + ly * r * 0.4, r * 0.48, OUT); line(x + s * (g + r * 1.15), y - r * 1.75, x + s * (g - r), y - r * 0.8, r * 0.55, OUT); } } };
function heart(x, y, s, c) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, 11); ctx.bezierCurveTo(-20, -3, -9, -17, 0, -5); ctx.bezierCurveTo(9, -17, 20, -3, 0, 11); ctx.fill(); ctx.restore(); }
function text(s, x, y, size, c) { ctx.font = `900 ${size}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = size * 0.22; ctx.strokeStyle = OUT; ctx.strokeText(s, x, y); ctx.fillStyle = c; ctx.fillText(s, x, y); }
const shadow = (x, y, r) => { ctx.fillStyle = "rgba(20,20,22,.18)"; ctx.beginPath(); ctx.ellipse(x, y + 4, r, r * 0.28, 0, 0, TAU); ctx.fill(); };
function drawFoe(f) {
  const dx = me.x - f.x, dy = me.y - f.y, l = Math.hypot(dx, dy) || 1, lx = dx / l, ly = dy / l, dz = f.dizzy > 0;
  shadow(f.x, f.y, f.kind === "big" ? 66 : 48);
  ctx.save(); ctx.translate(f.x, f.y); if (f.inT > 0) { const k = clamp(1 - f.inT / 0.8, 0.05, 1); ctx.globalAlpha = 0.35 + 0.65 * k; ctx.scale(k, k); }
  const s = (f.kind === "big" ? 1.3 : 1) * (1 + Math.sin(f.sq * Math.PI) * 0.14); ctx.scale(s, (f.kind === "big" ? 1.3 : 1) * (1 - Math.sin(f.sq * Math.PI) * 0.12)); if (f.aim > 0) ctx.translate(Math.sin(T * 70) * 3, 0); if (dz) ctx.rotate(Math.sin(T * 18) * 0.1);
  if (f.kind === "bomb") { // a walking battery about to blow
    const k = Math.sin(f.wob); line(-16, -30, -22 - k * 8, -3, 11, OUT); line(16, -30, 22 - k * 8, -3, 11, OUT);
    box(-13, -126, 26, 14, 4, "#c9d1e2"); box(-34, -112, 68, 88, 14, "#ff9f1a"); rr(-34, -112, 68, 26, [14, 14, 0, 0], "#33363f"); rr(-22, -106, 8, 74, 4, "rgba(255,255,255,.35)");
    eyes(0, -68, 16, 11, lx, ly, dz); ctx.fillStyle = OUT; ctx.fillRect(-12, -46, 24, 8); ctx.fillStyle = "#fff"; for (let i = 0; i < 3; i++) ctx.fillRect(-10 + i * 8, -46, 5, 4);
    if (Math.sin(T * 14) > 0) { dot(0, -136, 13, "#ffef5a"); dot(0, -136, 6, "#fff"); }
  } else { // an angry printer full of ink
    box(-30, -132, 60, 44, 5, "#fff"); for (let i = 0; i < 3; i++) rr(-20, -122 + i * 10, 40 - i * 8, 4, 2, "#9aa3b5");
    box(-48, -96, 96, 78, 16, f.kind === "big" ? "#3a4152" : "#eef1f8"); rr(-48, -96, 96, 18, [16, 16, 0, 0], f.c); eyes(0, -62, 19, 12, lx, ly, dz);
    rr(-30, -42, 60, 14, 6, OUT); rr(-24, -38, 48, 6, 3, f.c); line(-30, -14, -34, -2, 12, OUT); line(30, -14, 34, -2, 12, OUT);
  }
  ctx.restore();
  if (f.aim > 0) { const u = clamp(1 - f.aim / 0.6, 0, 1), bx = f.x + lx * 56, by = f.y - MID + ly * 56; dot(bx, by, 6 + u * 16 + 4, OUT); dot(bx, by, 6 + u * 16, f.c); }
  if (dz) for (let i = 0; i < 3; i++) { const a = T * 7 + (i * TAU) / 3; dot(f.x + Math.cos(a) * 40, f.y - 140 + Math.sin(a) * 9, 9, OUT); dot(f.x + Math.cos(a) * 40, f.y - 140 + Math.sin(a) * 9, 5.5, "#ffef5a"); }
}
function drawCarter(dt) {
  const down = state === "dead" || state === "over", danger = balls.some((b) => eta(me.x, me.y, b) < 0.4);
  let p = down ? { ...POSE.sad } : landT > 0 ? { ...POSE.push, k0: -1.2, k1: -1.3, a0: 2.2, a1: -2.2, e0: 0.4, e1: -0.4 } : winT > 0 ? { ...POSE.win } : danger ? { ...POSE.panic, a0: 2.4, a1: -2.2, e0: 0.5, e1: -0.5 } : { ...POSE.guard, l0: -0.3, l1: 0.35, a0: 0.95 + Math.sin(T * 6) * 0.1, e0: 0.5, a1: -0.95 - Math.sin(T * 6) * 0.1, e1: -0.5 };
  const k = 1 - Math.exp(-dt * 24); for (const m of KEYS) carter.rig[m] = lerp(carter.rig[m], p[m] ?? 0, k);
  // a white pad under him so he is easy to find
  ctx.lineWidth = 7; ctx.strokeStyle = OUT; ctx.beginPath(); ctx.ellipse(me.x, me.y + 2, 72, 21, 0, 0, TAU); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.fill();
  const st = Math.sin((landT / 0.28) * Math.PI) * 0.22; ctx.save(); ctx.translate(me.x, me.y); ctx.scale(1 + st, 1 - st); carter.size = 1.25; drawFighter(ctx, carter, T, { alpha: inv > 0.2 && state === "play" && Math.sin(T * 40) > 0.2 ? 0.45 : 1 }); ctx.restore();
}
function draw(dt) {
  const s = shake * 24; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (Math.random() * 2 - 1) * s * DPR, (Math.random() * 2 - 1) * s * DPR); ctx.fillStyle = "#b9e75b"; ctx.fillRect(-60, -60, VW + 120, VH + 120);
  // circuit traces on the board he lives on
  ctx.strokeStyle = ctx.fillStyle = "#a6d548"; ctx.lineWidth = 9; ctx.lineJoin = "round"; for (let i = 0; i * 190 < VH + 100; i++) for (let j = 0; j * 260 < VW + 100; j++) { const x = j * 260 + ((i * 97) % 130) - 40, y = i * 190 + ((j * 53) % 60); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 80, y); ctx.lineTo(x + 130, y + 50); ctx.lineTo(x + 190, y + 50); ctx.stroke(); dot(x, y, 12, "#a6d548"); dot(x + 190, y + 50, 12, "#a6d548"); }
  for (const p of fx) if (p.k === "mark") { ctx.globalAlpha = clamp(p.life / 2, 0, 0.55); dot(p.x, p.y, p.r * 0.7, p.c); for (let i = 0; i < 6; i++) dot(p.x + Math.cos(i + p.s) * p.r, p.y + Math.sin(i + p.s) * p.r * 0.6, 7 + ((i * 5) % 9), p.c); ctx.globalAlpha = 1; }
  // dashed warning lines while a printer takes aim
  ctx.setLineDash([16, 16]); ctx.lineDashOffset = -T * 120; for (const f of foes) if (f.aim > 0) line(f.x, f.y - MID, me.x, me.y - MID, 6, "rgba(20,20,22,.3)"); ctx.setLineDash([]);
  const all = [...foes, { y: me.y, me: 1 }].sort((a, b) => a.y - b.y); for (const f of all) if (f.me) drawCarter(dt); else drawFoe(f);
  for (const b of balls) { const y = b.y - MID; shadow(b.x, b.y, 14); line(b.x, y, b.x - b.vx * 0.09, y - b.vy * 0.09, 16, b.c); dot(b.x, y, 20, OUT); dot(b.x, y, 15, b.c); dot(b.x - 5, y - 5, 4.5, "#fff"); }
  // until the first swaps, a pulsing ring says what to tap
  if (state === "play" && swaps < 2) { const f = foes.find((o) => o.inT <= 0 && o.aim <= 0) || foes[0]; if (f) { const r = 78 + Math.sin(T * 8) * 8; ctx.strokeStyle = OUT; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(f.x, f.y - MID, r, 0, TAU); ctx.stroke(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 6; ctx.stroke(); text("TAP", f.x, f.y + 62, 36, "#fff"); } }
  for (const f of fx) {
    if (f.k === "mark") continue; ctx.globalAlpha = clamp(f.life * 4, 0, 1);
    if (f.k === "bit" || f.k === "paper") { const w = f.k === "paper" ? 24 : f.r, h = f.k === "paper" ? 30 : f.r; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); rr(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 5, OUT); rr(-w / 2, -h / 2, w, h, 3, f.k === "paper" ? "#fff" : f.c); ctx.restore(); }
    else if (f.k === "ring") { ctx.strokeStyle = f.c; ctx.lineWidth = 40 * f.life; ctx.beginPath(); ctx.arc(f.x, f.y, 30 + (0.3 - f.life) * 320, 0, TAU); ctx.stroke(); }
    else if (f.k === "boom") { const r = 60 + (0.35 - f.life) * 420; dot(f.x, f.y, r, "#ff9f1a"); dot(f.x, f.y, r * 0.68, "#ffef5a"); dot(f.x, f.y, r * 0.35, "#fff"); }
    else if (f.k === "zip") { const u = f.life / 0.25; line(f.x, f.y, f.x2, f.y2, 44 * u + 8, OUT); line(f.x, f.y, f.x2, f.y2, 44 * u, f.c); }
    else if (state !== "menu") text(f.s, clamp(f.x, 60, VW - 60), Math.max(f.y, 80 / Z + 60), f.size, f.c);
  }
  ctx.globalAlpha = 1;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (flash > 0) { ctx.fillStyle = `rgba(255,60,50,${flash * 0.6})`; ctx.fillRect(0, 0, W, H); } if (state !== "play" && state !== "dead") return;
  text(score, W / 2, 48, 40, "#fff"); for (let i = 0; i < 3; i++) heart(W - 26 - i * 30, 32, 1, i < hearts ? "#ff3b30" : "rgba(20,20,22,.25)");
  if (combo > 0) { const w = Math.min(150, W * 0.36); rr(W / 2 - w / 2 - 3, 61, w + 6, 14, 7, OUT); rr(W / 2 - w / 2, 64, w * clamp(comboT / 2.6, 0.05, 1), 8, 4, "#ffef5a"); }
}
let last = performance.now(), acc = 0;
function frame(n) { const dt = clamp((n - last) / 1000, 0, 0.05); last = n; acc += dt; while (acc >= STEP) { sim(STEP); acc -= STEP; } draw(dt); requestAnimationFrame(frame); }
resize(); reset(); requestAnimationFrame(frame);

if (new URLSearchParams(location.search).has("auto")) window.__auto = { STEP, start, sim, draw, get: () => ({ state, score }), bot(dt) { autopilot(dt); } };
