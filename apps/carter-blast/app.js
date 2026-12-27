// Carter Blast — the PC is on fire. The kick of Carter's extinguisher is the only thing that lifts
// him, and the same foam puts out the flames, which tops the tank up again.
import { POSE, KEYS, drawFighter, joints } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2, OUT = "#141416";
let W = 0, H = 0, DPR = 1, Z = 1, HW = 400, HH = 450, SW = 300; // SW is half the width of the shaft
function resize() { const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR; Z = Math.min(W / 600, H / 900) || 1; HW = W / Z / 2 || 400; HH = H / Z / 2 || 450; SW = Math.min(HW, 380); }

/* ---------- tuning ---------- */
const STEP = 1 / 240, GRAV = 1050, KICK = 2300, DRAIN = 0.44, FOOT = 64;
const FOE = { ember: { r: 25, hp: 3, pts: 10 }, comet: { r: 23, hp: 5, pts: 20 }, spit: { r: 37, hp: 9, pts: 40 }, bed: { r: 20, hp: 7, pts: 20 } };

/* ---------- state ---------- */
let state = "menu", T = 0, time = 0, score = 0, best = 0, hearts = 3, foes = [], plats = [], foam = [], shots = [], picks = [], fx = [], genY = 0, row = 0, fire = 600, camY = 0, top = 0, bonus = 0, combo = 0, tank = 1, inv = 0, shake = 0, freeze = 0, flash = 0, overAt = 0, emit = 0, squash = 0, sinceCan = 0, sinceHeart = 0, forced;
try { best = +localStorage.getItem("carter-blast-best") || 0; } catch {}
const P = { x: 0, y: -FOOT, vx: 0, vy: 0, ax: 0, ay: 1, on: false, ground: null, face: 1, dry: 0 };
const carter = { kind: "carter", size: 0.8, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, headScale: 1.16 };
new ResizeObserver(resize).observe(canvas); resize();
function start() {
  audio(); state = "play"; time = score = bonus = combo = top = row = freeze = 0; hearts = 3; tank = 1; foes = []; foam = []; shots = []; picks = []; fx = []; inv = 1; sinceCan = sinceHeart = 0; genY = -60; fire = 420; camY = -170; Object.assign(P, { x: 0, y: -FOOT, vx: 0, vy: 0, on: false, dry: 0 });
  plats = [{ x: 0, y: 0, w: 260, k: 0, a: 0 }]; P.ground = plats[0]; press.on = false; $("#ui").classList.add("hide"); grow();
}

/* ---------- the shaft builds itself upward ---------- */
function grow() {
  while (genY > camY - HH - 300) {
    row++; genY -= rand(165, 215); const hard = Math.min(1, row / 85), w = lerp(rand(165, 225), rand(105, 150), hard), x = rand(-SW + w / 2 + 14, SW - w / 2 - 14), p = { x, y: genY, w, k: row % 3, a: rand(0, 9) }; if (Math.random() < 0.95 - hard * 0.3) plats.push(p); else p.gone = 1;
    const r = Math.random(), sx = clamp(-Math.sign(x) * rand(40, SW - 60), -SW + 60, SW - 60), sy = genY - rand(40, 120);
    if (row > 1) { if (row > 14 && r < 0.08 + hard * 0.16) foe("spit", sx, sy); else if (row > 7 && r < 0.32 + hard * 0.1) foe("comet", sx, sy); else if (row > 3 && r < 0.52 + hard * 0.08 && !p.gone) foe("bed", x, genY, p); else if (r < 0.86) foe("ember", sx, sy); if (row > 12 && Math.random() < 0.15 + hard * 0.5) foe("ember", rand(-SW + 60, SW - 60), genY - rand(90, 180)); }
    if (++sinceCan > 5) { sinceCan = 0; picks.push({ k: "can", x: rand(-SW + 70, SW - 70), y: genY - 90, t: rand(0, 9) }); } if (++sinceHeart > 11) { sinceHeart = 0; picks.push({ k: "heart", x: rand(-SW + 70, SW - 70), y: genY - 140, t: rand(0, 9) }); }
  }
  const low = fire + 260; plats = plats.filter((p) => p.y < low); foes = foes.filter((o) => o.y < low && !o.dead); picks = picks.filter((p) => p.y < low && !p.got);
}
function foe(k, x, y, p) { const f = FOE[k]; foes.push({ k, ...f, max: f.hp, x, y, x0: x, y0: y, t: rand(0, 9), dir: Math.random() < 0.5 ? -1 : 1, hit: 0, cool: rand(0.8, 2), p }); }

/* ---------- input: hold to spray toward the pointer; arrows fly in that direction ---------- */
const press = { on: false, id: 0, x: 0, y: 0 }, keys = new Set(), box0 = $("#wrap"), DIR = { ArrowLeft: [1, 0], KeyA: [1, 0], ArrowRight: [-1, 0], KeyD: [-1, 0], ArrowUp: [0, 1], KeyW: [0, 1], Space: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] };
const put = (e) => { const r = canvas.getBoundingClientRect(); press.x = (e.clientX - r.left) / Z - HW; press.y = (e.clientY - r.top) / Z - HH; };
box0.addEventListener("pointerdown", (e) => { if (e.target.closest("button,a") || e.button > 0) return; press.on = true; press.id = e.pointerId; put(e); try { box0.setPointerCapture(e.pointerId); } catch {} });
box0.addEventListener("pointermove", (e) => { if (press.on ? e.pointerId === press.id : e.pointerType === "mouse") put(e); }); const lift = (e) => { if (e.pointerId === press.id) press.on = false; }; box0.addEventListener("pointerup", lift); box0.addEventListener("pointercancel", lift); box0.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("keydown", (e) => { if (state !== "play" && (e.code === "Space" || e.code === "Enter")) { e.preventDefault(); if (!e.repeat && (state === "menu" || T - overAt > 0.5)) start(); return; } if (DIR[e.code]) { keys.add(e.code); e.preventDefault(); } }); addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => { keys.clear(); press.on = false; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); }; $("#sub").textContent = "hold below Carter to fly up";
function spray() { if (forced !== undefined) return forced; let x = 0, y = 0; for (const k of keys) { x += DIR[k][0]; y += DIR[k][1]; } if (!x && !y) { if (!press.on) return null; x = press.x - P.x; y = press.y + camY - P.y; } const d = Math.hypot(x, y); return d < 6 ? [0, 1] : [x / d, y / d]; }

/* ---------- sound ---------- */
let ac, noise, hiss;
function audio() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; n.loop = true; f.type = "bandpass"; f.frequency.value = 2600; f.Q.value = 0.6; g.gain.value = 0; n.connect(f).connect(g).connect(ac.destination); n.start(); hiss = { f, g }; } ac.resume(); } catch {} }
function tone(f, len, vol = 0.08, type = "square", f2, w = 0) { if (!ac || ac.state !== "running") return; const t = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running") return; const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(ac.destination); n.start(t, rand(0, 0.3)); n.stop(t + len); }

/* ---------- the climb ---------- */
const pop = (x, y, s, c = "#fff", big = 0) => fx.push({ k: "pop", x, y, vx: 0, vy: -90, s, c, big, life: 0.8 });
const puff = (x, y, n, c, sp, up = 0) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(0.2, 1) * sp; fx.push({ k: "puff", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, r: rand(8, 20), c, life: rand(0.4, 0.8), drag: 3.5 }); } };
function out(o) {
  o.dead = 1; combo++; const pts = o.pts * Math.min(combo, 15); bonus += pts; tank = Math.min(1, tank + (o.k === "spit" ? 0.5 : 0.26)); pop(o.x, o.y - 44, `+${pts}`, combo > 4 ? "#ffd45e" : "#fff", combo > 4 ? 1 : 0); puff(o.x, o.y, 7, "#8d93a3", 150, 60); puff(o.x, o.y, 5, "#fff", 240); fx.push({ k: "ghost", x: o.x, y: o.y, vx: rand(-20, 20), vy: -95, r: o.r * 0.8, life: 1 });
  freeze = Math.max(freeze, o.k === "spit" ? 0.05 : 0.018); shake = Math.max(shake, 0.1); burst(0.3, 0.3, 5200, "highpass"); tone(300 * Math.pow(1.0905, Math.min(combo, 16)), 0.14, 0.08, "triangle", 600 * Math.pow(1.0905, Math.min(combo, 16)));
}
function hurt(x, y, lava) {
  if (inv > 0 && !lava) return; const d = Math.hypot(P.x - x, P.y - y) || 1; if (lava) { P.vy = -1050; P.vx *= 0.4; tank = 1; } else { P.vx = ((P.x - x) / d) * 420; P.vy = Math.min(((P.y - y) / d) * 420, -260); } if (inv > 0) return;
  hearts--; combo = 0; inv = 2; shake = 0.5; freeze = 0.07; flash = 0.4; burst(0.5, 0.35, 700); tone(240, 0.4, 0.12, "sawtooth", 60); puff(P.x, P.y, 14, "#ff7a2f", 380); if (hearts <= 0) over();
}
function sim(real) {
  T += real; shake = Math.max(0, shake - real); flash = Math.max(0, flash - real); if (freeze > 0) { freeze -= real; return; } const dt = real;
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.drag) { const q = Math.exp(-dt * p.drag); p.vx *= q; p.vy *= q; } } fx = fx.filter((p) => p.life > 0); squash = Math.max(0, squash - dt);
  for (const f of foam) { f.t += dt; const q = Math.exp(-dt * (f.stuck ? 30 : 2.6)); f.vx *= q; f.vy = f.vy * q + (f.stuck ? 0 : 500 * dt); f.x += f.vx * dt; f.y += f.vy * dt; if (!f.stuck && Math.abs(f.x) > SW - 8) { f.x = Math.sign(f.x) * (SW - 8); stick(f); } if (!f.stuck && f.vy > 0) for (const p of plats) if (f.y > p.y - 4 && f.y < p.y + 16 && Math.abs(f.x - p.x) < p.w / 2) { f.y = p.y - 3; stick(f); break; } } foam = foam.filter((f) => f.t < f.life); if (foam.length > 260) foam.splice(0, foam.length - 260);
  if (state === "over") { if (Math.random() < dt * 9) fx.push({ k: "puff", x: P.x + 26 + rand(-14, 14), y: P.y - 96, vx: rand(-12, 12), vy: -90, r: rand(7, 14), c: "#8d93a3", life: 0.9, drag: 0.4 }); return; } let s = spray();
  if (state === "menu") { const wx = Math.sin(T * 0.8) * Math.min(130, SW - 120) - P.x, dx = clamp(-wx / 260 + P.vx / 300, -0.6, 0.6); s = P.y + P.vy * 0.22 > 60 ? [dx, 1] : null; tank = 1; camY = 0; fire = HH - 90; }
  const a = 1 - Math.exp(-dt * 24); if (s) { P.ax = lerp(P.ax, s[0], a); P.ay = lerp(P.ay, s[1], a); if (Math.hypot(P.ax, P.ay) < 0.2) { P.ax = s[0]; P.ay = s[1]; } if (Math.abs(s[0]) > 0.12) P.face = s[0] < 0 ? -1 : 1; } P.dry = Math.max(0, P.dry - dt); P.on = !!s && tank > 0 && P.dry <= 0;
  if (P.on) {
    tank -= DRAIN * dt; if (tank <= 0) { tank = 0; P.dry = 0.25; tone(160, 0.15, 0.06, "square", 90); } const q = Math.hypot(P.ax, P.ay) || 1, ux = P.ax / q, uy = P.ay / q; P.vx -= ux * KICK * dt; P.vy -= uy * KICK * dt; emit += dt * 105;
    while (emit > 1) { emit--; const e = rand(-0.13, 0.13), cx = ux * Math.cos(e) - uy * Math.sin(e), cy = uy * Math.cos(e) + ux * Math.sin(e), v = rand(800, 1060); foam.push({ x: P.x + ux * 80, y: P.y - 26 + uy * 80, vx: cx * v + P.vx * 0.4, vy: cy * v + P.vy * 0.4, r: rand(8, 15), t: 0, life: rand(0.42, 0.62), spin: rand(0, 9) }); }
  }
  P.vy += GRAV * dt; const dq = Math.exp(-dt * 0.75), v = Math.hypot(P.vx, P.vy); P.vx *= dq; P.vy *= dq; if (v > 760) { P.vx *= 760 / v; P.vy *= 760 / v; } const oy = P.y; P.x += P.vx * dt; P.y += P.vy * dt; if (Math.abs(P.x) > SW - 34) { P.x = Math.sign(P.x) * (SW - 34); P.vx *= -0.35; }
  if (state === "menu") return; time += dt; inv = Math.max(0, inv - dt);
  P.ground = null; if (P.vy >= 0) for (const p of plats) if (Math.abs(P.x - p.x) < p.w / 2 + 14 && oy + FOOT <= p.y + 3 && P.y + FOOT >= p.y) { if (P.vy > 260) { squash = 0.16; burst(0.18, 0.08, 500); puff(P.x, p.y, 4, "#fff", 120); } P.y = p.y - FOOT; P.vy = 0; P.vx *= Math.exp(-dt * 9); P.ground = p; combo = 0; break; } if (!P.on) tank = Math.min(1, tank + dt * (P.ground ? 2.4 : 0.3));
  // the fire never stops, and never lets him get far ahead
  if (time > 1.5) fire -= (45 + Math.min(190, time * 1.35)) * dt; fire = Math.min(fire, P.y + 820); if (P.y + 40 > fire) hurt(P.x, fire, true); if (state !== "play") return;
  camY = lerp(camY, P.y - HH * 0.1 + P.vy * 0.06, 1 - Math.exp(-dt * 6)); top = Math.max(top, -P.y - FOOT); score = Math.floor(top / 10) + bonus; grow();
  for (const o of foes) {
    o.t += dt; o.hit = Math.max(0, o.hit - dt); if (o.k === "ember") { o.y = o.y0 + Math.sin(o.t * 2) * 12; o.x = o.x0 + Math.sin(o.t * 1.3) * 16; } else if (o.k === "comet") { o.x += o.dir * (125 + Math.min(90, row)) * dt; o.y = o.y0 + Math.sin(o.t * 3) * 20; if (Math.abs(o.x) > SW - 34) o.dir = -Math.sign(o.x); }
    else if (o.k === "spit") { o.y = o.y0 + Math.sin(o.t * 1.6) * 9; o.x = o.x0; const dx = P.x - o.x, dy = P.y - o.y, d = Math.hypot(dx, dy); if (d < 620) { o.cool -= dt; if (o.cool <= 0) { o.cool = 2.3; shots.push({ x: o.x, y: o.y, vx: (dx / d) * 300, vy: (dy / d) * 300, t: 0, hp: 2 }); tone(420, 0.18, 0.07, "sawtooth", 130); } } }
    const w = o.k === "bed" ? o.p.w / 2 - 6 : 0, near = (x, y, m) => (w ? Math.abs(x - o.x) < w + m * 0.6 && y > o.y - 46 - m * 0.4 && y < o.y + 24 : Math.hypot(x - o.x, y - o.y) < o.r + m);
    for (const f of foam) if (!f.stuck && !f.used && near(f.x, f.y, 14)) { f.used = 1; f.vx *= 0.25; f.vy *= 0.25; o.hp--; o.hit = 0.08; if (o.k === "ember") { o.x0 += f.vx * 0.012; } if (o.hp <= 0) { out(o); break; } }
    if (!o.dead && inv <= 0 && (w ? Math.abs(P.x - o.x) < w + 4 && P.y + FOOT > o.y - 34 && P.y - 20 < o.y : Math.hypot(P.x - o.x, P.y - 8 - o.y) < o.r + 21)) hurt(o.x, o.y); if (state !== "play") return;
  }
  for (const b of shots) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; for (const f of foam) if (!f.used && !f.stuck && Math.hypot(f.x - b.x, f.y - b.y) < 32) { f.used = 1; if (--b.hp <= 0) { b.dead = 1; puff(b.x, b.y, 5, "#8d93a3", 130, 40); bonus += 5; break; } } if (!b.dead && Math.hypot(P.x - b.x, P.y - 8 - b.y) < 34) { b.dead = 1; hurt(b.x, b.y); if (state !== "play") return; } } shots = shots.filter((b) => !b.dead && b.t < 4);
  for (const p of picks) { p.t += dt; if (Math.hypot(P.x - p.x, P.y - 10 - p.y) < 66) { p.got = 1; if (p.k === "can") tank = 1; else hearts = Math.min(3, hearts + 1); fx.push({ k: "ring", x: p.x, y: p.y, vx: 0, vy: 0, life: 0.35 }); for (let i = 0; i < 3; i++) tone(560 * Math.pow(1.25, i), 0.12, 0.06, "triangle", null, i * 0.06); } }
}
function stick(f) { f.stuck = 1; f.t = 0; f.life = rand(0.9, 1.6); f.vx = f.vy = 0; f.r *= 1.2; }
function over() { state = "over"; overAt = T; const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-blast-best", String(best)); } catch {} } $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide"); foes = []; shots = []; picks = []; plats = []; foam = []; Object.assign(P, { x: 0, y: camY + 130, vx: 0, vy: 0, on: false, ground: null }); plats.push({ x: 0, y: P.y + FOOT, w: 200, k: 0, a: 0 }); fire = camY + HH - 70; fx = []; }

/* ---------- drawing ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill(); }, rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }, box = (x, y, w, h, r, c) => { rr(x - 3.5, y - 3.5, w + 7, h + 7, r + 3, OUT); rr(x, y, w, h, r, c); };
function flamePath(r, t, k) { const s = Math.sin(t * 13) * r * 0.16, q = Math.sin(t * 17 + 1) * r * 0.1; ctx.beginPath(); ctx.moveTo(s, -r * 1.75 * k); ctx.bezierCurveTo(r * 0.35 + s, -r * 1.05, r * 1.05 + q, -r * 0.75, r, r * 0.12); ctx.bezierCurveTo(r, r * 0.78, r * 0.5, r, 0, r); ctx.bezierCurveTo(-r * 0.5, r, -r, r * 0.78, -r, r * 0.12); ctx.bezierCurveTo(-r * 0.95 + q, -r * 0.45, -r * 0.55, -r * 0.5, -r * 0.5 + s * 0.5, -r * 1.15 * k); ctx.bezierCurveTo(-r * 0.3, -r * 0.85, -r * 0.12, -r * 1.1, s, -r * 1.75 * k); ctx.closePath(); }
function flame(r, t, wet, hit, lx, ly) {
  const c = hit > 0 ? "#fff" : null; ctx.lineJoin = "round"; flamePath(r, t, 1); ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.stroke(); ctx.fillStyle = c || "#ff5a2e"; ctx.fill(); ctx.save(); ctx.translate(0, r * 0.18); ctx.scale(0.72, 0.72); flamePath(r, t + 0.3, 1); ctx.fillStyle = c || "#ff9a2e"; ctx.fill(); ctx.translate(0, r * 0.22); ctx.scale(0.66, 0.66); flamePath(r, t + 0.6, 0.8); ctx.fillStyle = "#ffe07a"; ctx.fill(); ctx.restore();
  const e = r * 0.22, g = r * 0.38; ctx.strokeStyle = OUT; ctx.lineCap = "round"; ctx.lineWidth = r * 0.13; for (const s of [-1, 1]) { dot(s * g, r * 0.05, e + 2, OUT); dot(s * g, r * 0.05, e, "#fff"); dot(s * g + lx * e * 0.4, r * 0.05 + ly * e * 0.4, e * 0.5, OUT); ctx.beginPath(); if (wet) { ctx.moveTo(s * (g + e), -r * 0.18); ctx.lineTo(s * (g - e), -r * 0.36); } else { ctx.moveTo(s * (g + e * 1.1), -r * 0.42); ctx.lineTo(s * (g - e * 1.1), -r * 0.17); } ctx.stroke(); }
}
function drawPlat(p) {
  const x = p.x - p.w / 2, y = p.y; if (p.k === 0) { box(x, y, p.w, 25, 5, "#35b26b"); ctx.fillStyle = OUT; const n = Math.max(2, Math.floor(p.w / 34)); for (let i = 0; i < n; i++) ctx.fillRect(x + ((i + 0.5) * p.w) / n - 11, y + 5, 22, 10); ctx.fillStyle = "#ffd45e"; for (let i = x + 6; i < x + p.w - 6; i += 8) ctx.fillRect(i, y + 19, 4, 6); }
  else if (p.k === 1) { box(x, y, p.w, 34, 7, "#454b59"); for (const s of [-1, 1]) { const cx = p.x + s * p.w * 0.24; dot(cx, y + 17, 13, OUT); ctx.strokeStyle = "#a9b2c4"; ctx.lineWidth = 4; ctx.lineCap = "round"; for (let i = 0; i < 3; i++) { const a = T * 9 + p.a + (i * TAU) / 3; ctx.beginPath(); ctx.moveTo(cx, y + 17); ctx.lineTo(cx + Math.cos(a) * 9, y + 17 + Math.sin(a) * 9); ctx.stroke(); } } rr(x + 5, y + 3, p.w - 10, 4, 2, `hsl(${(T * 90 + p.a * 40) % 360} 90% 65%)`); }
  else { box(x, y, p.w, 22, 6, "#5a6cf0"); rr(x + 8, y + 6, p.w - 50, 10, 3, "#fff"); dot(x + p.w - 18, y + 11, 5, "#8dffb4"); }
}
function sea(off, amp, sp, c, edge) { const y = fire - camY + off; if (y > HH + 60) return; ctx.beginPath(); ctx.moveTo(-SW - 10, HH + 60); for (let x = -SW - 10; x <= SW + 10; x += 11) { const u = x * 0.031 + off, l = Math.abs(Math.sin(u + T * sp)) * 0.6 + Math.abs(Math.sin(u * 1.9 - T * sp * 1.4)) * 0.4; ctx.lineTo(x + Math.sin(T * 5 + x) * 3, y - Math.pow(l, 1.7) * amp); } ctx.lineTo(SW + 10, HH + 60); ctx.closePath(); if (edge) { ctx.strokeStyle = OUT; ctx.lineWidth = 9; ctx.lineJoin = "round"; ctx.stroke(); } ctx.fillStyle = c; ctx.fill(); }
carter.front = (c, j) => {
  if (state === "over") return; const h = j.A0.hand; c.save(); c.translate(h.x, h.y); c.rotate(-carter.rig.a0); if (P.on) c.translate(rand(-1.5, 1.5), rand(-2, 2));
  c.fillStyle = OUT; c.beginPath(); c.moveTo(-9, 18); c.lineTo(9, 18); c.lineTo(17, 54); c.lineTo(-17, 54); c.closePath(); c.fill(); c.fillStyle = "#555c6b"; c.beginPath(); c.moveTo(-5, 21); c.lineTo(5, 21); c.lineTo(12, 50); c.lineTo(-12, 50); c.closePath(); c.fill(); rr(-21, -47, 42, 70, 15, OUT); rr(-17, -43, 34, 62, 12, "#ff4f45"); rr(-17, -20, 34, 20, 0, "#fff"); rr(-12, -38, 7, 14, 3, "rgba(255,255,255,.55)"); c.restore();
};
function drawCarter(dt) {
  const c = carter; let t; c.face = P.face; const rot = P.ground ? 0 : clamp((P.vx * P.face) / 1500, -0.35, 0.35), aim = Math.atan2(P.ax * P.face, P.ay);
  if (state === "over") t = { ...POSE.sad }; else { t = { ...POSE.guard, rot, a0: aim + rot, e0: 0, a1: aim + rot + 0.35, e1: -0.3, lean: 0.05 }; if (!P.ground) { const s = Math.sin(T * (P.on ? 30 : 13)) * (P.on ? 0.09 : 0.3), up = clamp(-P.vy / 600, -1, 1); Object.assign(t, { l0: -0.35 + s - up * 0.25, k0: -0.55 - up * 0.35, l1: 0.45 - s - up * 0.2, k1: -0.75 - up * 0.3, head: P.on ? -0.12 : 0.05 }); } }
  const k = 1 - Math.exp(-dt * 22); for (const n of KEYS) c.rig[n] = n === "a0" || n === "a1" ? c.rig[n] + Math.atan2(Math.sin((t[n] ?? 0) - c.rig[n]), Math.cos((t[n] ?? 0) - c.rig[n])) * k : lerp(c.rig[n], t[n] ?? 0, k);
  const grounded = P.ground || state === "over", q = squash > 0 ? Math.sin((squash / 0.16) * Math.PI) * 0.14 : 0; c.x = 0; c.y = grounded ? 0 : 6 - FOOT - joints(c.rig).hip.y * c.size; ctx.save(); ctx.translate(P.x, P.y - camY + FOOT); ctx.scale(1 + q, 1 - q); drawFighter(ctx, c, T, { alpha: inv > 0.1 && state === "play" && Math.sin(T * 40) > 0.2 ? 0.45 : 1 }); ctx.restore();
}
function draw(dt) {
  const s = shake * 24; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, (W / 2 + rand(-s, s)) * DPR, (H / 2 + rand(-s, s)) * DPR); ctx.fillStyle = "#c3d0ff"; ctx.fillRect(-HW - 40, -HH - 40, HW * 2 + 80, HH * 2 + 80);
  // the back of the case: panels and cables, drifting slower than Carter
  const by = camY * 0.5; ctx.lineCap = "round"; for (let i = Math.floor((by - HH) / 260) - 1; i * 260 < by + HH + 260; i++) { const y = i * 260 - by, a = Math.abs((i * 7919) % 5); ctx.fillStyle = "#b5c4fb"; ctx.beginPath(); ctx.roundRect(-SW + 40 + a * 24, y, 150 + a * 14, 180, 18); ctx.roundRect(SW - 200 - a * 18, y + 110, 150, 120, 18); ctx.fill(); dot(-SW + 80 + a * 24, y + 40, 12, "#c3d0ff"); dot(SW - 170 - a * 18, y + 150, 12, "#c3d0ff"); ctx.strokeStyle = "#a9bafa"; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(20 + a * 9, y - 30); ctx.bezierCurveTo(80 + a * 9, y + 60, -60 + a * 9, y + 140, 20 + Math.abs(((i + 1) * 7919) % 5) * 9, y + 230); ctx.stroke(); }
  if (state === "play") { const f = clamp(1 - (fire - camY - HH) / 260, 0, 1); const g = ctx.createLinearGradient(0, HH, 0, -HH * 0.2); g.addColorStop(0, `rgba(255,120,60,${0.55 * f})`); g.addColorStop(1, "rgba(255,120,60,0)"); ctx.fillStyle = g; ctx.fillRect(-SW, -HH, SW * 2, HH * 2); }
  sea(-34, 120, 2.1, "#ff5a2e", true); for (const p of plats) if (Math.abs(p.y - camY) < HH + 60) { ctx.save(); ctx.translate(0, -camY); drawPlat(p); ctx.restore(); }
  ctx.save(); ctx.translate(0, -camY); for (const p of picks) { const y = p.y + Math.sin(p.t * 3) * 7; dot(p.x, y, 34, OUT); dot(p.x, y, 30, "#fff"); if (p.k === "can") { rr(p.x - 11, y - 14, 22, 35, 8, "#ff4f45"); rr(p.x - 11, y - 3, 22, 9, 0, "#ffd9d5"); rr(p.x - 5, y - 21, 10, 8, 2, OUT); ctx.fillRect(p.x + 3, y - 21, 13, 5); } else heart(p.x, y + 2, 1.6, "#ff5a4e"); }
  for (const o of foes) { if (Math.abs(o.y - camY) > HH + 90) continue; const dx = P.x - o.x, dy = P.y - o.y, d = Math.hypot(dx, dy) || 1, wet = o.hp < o.max * 0.6, k = 0.72 + 0.28 * (o.hp / o.max); if (o.k === "bed") { const n = Math.max(2, Math.round(o.p.w / 46)); for (let i = 0; i < n; i++) { ctx.save(); ctx.translate(o.x - o.p.w / 2 + ((i + 0.5) * o.p.w) / n, o.y - 19 * k); ctx.scale(k, k); flame(19, o.t + i * 1.7, wet, o.hit, dx / d, dy / d); ctx.restore(); } continue; } ctx.save(); ctx.translate(o.x, o.y); ctx.scale(k, k); if (o.k === "comet") { ctx.rotate(o.dir * -1.05); ctx.save(); ctx.scale(1, 1.35); flamePath(o.r, o.t, 1.25); ctx.lineWidth = 7; ctx.strokeStyle = OUT; ctx.stroke(); ctx.fillStyle = "#ff3d6e"; ctx.fill(); ctx.restore(); ctx.rotate(o.dir * 1.05); } else if (o.k === "spit" && o.cool < 0.45) ctx.scale(1.13, 1.13); flame(o.r, o.t, wet, o.hit, dx / d, dy / d); if (o.k === "spit") { ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(0, o.r * 0.55, o.r * 0.26, o.cool < 0.45 ? o.r * 0.28 : o.r * 0.1, 0, 0, TAU); ctx.fill(); } ctx.restore(); }
  for (const b of shots) { for (let i = 3; i > 0; i--) { ctx.globalAlpha = 0.25; dot(b.x - b.vx * i * 0.03, b.y - b.vy * i * 0.03, 15 - i * 2.5, "#ff5a2e"); } ctx.globalAlpha = 1; dot(b.x, b.y, 17, OUT); dot(b.x, b.y, 13.5, "#ff9a2e"); dot(b.x, b.y, 7, "#ffe07a"); }
  // foam: one shared outline behind all the puffs makes it read as a single thick jet
  const size = (f) => f.r * (f.stuck ? Math.min(1, (f.life - f.t) * 3) : (0.55 + (f.t / f.life) * 1.5) * Math.min(1, (f.life - f.t) * 9)); for (const f of foam) dot(f.x, f.y, size(f) + 3.5, "#7d8dc9"); for (const f of foam) dot(f.x, f.y, size(f), "#fff"); for (const f of foam) if (!f.stuck) dot(f.x + 2, f.y + size(f) * 0.35, size(f) * 0.5, "#e3eaff"); ctx.restore();
  drawCarter(dt); sea(0, 85, 2.9, "#ff9a2e"); sea(38, 62, 3.6, "#ffe07a");
  ctx.save(); ctx.translate(0, -camY); for (const p of fx) { ctx.globalAlpha = clamp(p.life * 2.5, 0, 1); if (p.k === "puff") dot(p.x, p.y, p.r * (1.5 - p.life), p.c); else if (p.k === "ghost") { const r = p.r * (0.6 + p.life * 0.4), x = p.x + Math.sin(T * 6) * 8; dot(x, p.y, r + 3, OUT); dot(x, p.y, r, "#aeb5c6"); for (const q of [-1, 1]) dot(x + q * r * 0.35, p.y - 2, r * 0.13, OUT); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, p.y + r * 0.55, r * 0.25, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else if (p.k === "ring") { const q = 1 - p.life / 0.35; ctx.strokeStyle = "#fff"; ctx.lineWidth = 18 * (1 - q) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, 40 + 80 * Math.sqrt(q), 0, TAU); ctx.stroke(); } else if (p.k === "pop") { ctx.font = `900 ${p.big ? 48 : 32}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = 10; ctx.strokeStyle = OUT; ctx.strokeText(p.s, p.x, p.y); ctx.fillStyle = p.c; ctx.fillText(p.s, p.x, p.y); } } ctx.globalAlpha = 1; ctx.restore();
  // case walls
  if (HW > SW) for (const q of [-1, 1]) { ctx.fillStyle = "#39406b"; ctx.fillRect(q > 0 ? SW : -HW - 60, -HH - 60, HW - SW + 60, HH * 2 + 120); ctx.fillStyle = OUT; ctx.fillRect(q > 0 ? SW - 2 : -SW - 6, -HH - 60, 8, HH * 2 + 120); const g = 170; for (let y = -((camY % g) + g) % g - HH - g; y < HH + g; y += g) if (HW - SW > 60) { dot(q * (SW + 34), y, 9, OUT); dot(q * (SW + 34), y, 6, "#8f99cf"); } }
  // tank gauge follows Carter so his eyes never leave the action
  if (state === "play") { const x = P.x - P.face * 58, y = P.y - camY - 62; rr(x - 8, y - 3, 16, 86, 8, OUT); const h = 78 * tank, c = tank < 0.25 ? (Math.sin(T * 22) > 0 ? "#ff5a4e" : "#ffd45e") : "#fff"; if (h > 2) rr(x - 5, y + 79 - h, 10, h, Math.min(5, h / 2), c); }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (flash > 0) { ctx.fillStyle = `rgba(255,90,50,${flash * 0.8})`; ctx.fillRect(0, 0, W, H); } if (state !== "play") return;
  ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.font = "900 40px system-ui"; ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeText(score, W / 2, 50); ctx.fillStyle = "#fff"; ctx.fillText(score, W / 2, 50); for (let i = 0; i < 3; i++) heart(W - 26 - i * 30, 32, 1, i < hearts ? "#ff5a4e" : "rgba(20,20,22,.25)", i < hearts);
}
function heart(x, y, s, c, line) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.beginPath(); ctx.moveTo(0, 11); ctx.bezierCurveTo(-20, -3, -9, -17, 0, -5); ctx.bezierCurveTo(9, -17, 20, -3, 0, 11); ctx.closePath(); if (line) { ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.stroke(); } ctx.fillStyle = c; ctx.fill(); ctx.restore(); }
let last = performance.now(), acc = 0;
function frame(t) { const dt = clamp((t - last) / 1000, 0, 0.05); last = t; acc += dt; while (acc >= STEP) { sim(STEP); acc -= STEP; } if (hiss) { const v = P.on && state === "play"; hiss.g.gain.setTargetAtTime(v ? 0.16 : 0, ac.currentTime, 0.025); hiss.f.frequency.setTargetAtTime(1800 + tank * 1400, ac.currentTime, 0.05); } draw(dt); requestAnimationFrame(frame); }
requestAnimationFrame(frame);
