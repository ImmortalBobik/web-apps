// Carter Zoom — Carter runs, you set his size. Low things need him small, walls need him big enough to
// smash through, frames need him exactly in between. Coins trace the way; a full bar makes him gigantic.
import { POSE, KEYS, drawFighter, walkPose } from "./rig.js";

const canvas = document.querySelector("#game"), ctx = canvas.getContext("2d"), $ = (s) => document.querySelector(s);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)], wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2, OUT = "#141416", STEP = 1 / 240;
let W = 0, H = 0, DPR = 1, Z = 1, VW = 900, GY = 600, CX = 200; // GY: floor on screen, CX: where Carter runs, both in world units
function resize() { const r = canvas.getBoundingClientRect(); DPR = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; canvas.width = W * DPR; canvas.height = H * DPR; Z = Math.min((H * 0.8) / 600, W / 780) || 1; VW = W / Z || 900; GY = Math.max(600, (H / Z) * (W < H ? 0.72 : 0.82)); CX = Math.min(260, VW * 0.23); }

/* ---------- tuning ---------- */
const TALL = 190, MIN = 62, MAX = 440, FULL = 80, MEGA = 4.2; // TALL: his height at size 1

/* ---------- state ---------- */
let state = "menu", T = 0, dist = 0, speed = 400, score = 0, best = 0, hearts = 3, h = 190, hv = 0, want = 190, blocks = [], coins = [], fx = [], nextX = 900, lastT = 190, n = 0, juice = 0, mega = 0, inv = 0, slow = 0, shake = 0, freeze = 0, flash = 0, endT = 0, overAt = 0, q = 0, combo = 0, nudge = 0;
try { best = +localStorage.getItem("carter-zoom-best") || 0; } catch {}
const carter = { kind: "carter", size: 1, x: 0, y: 0, face: 1, rig: { ...POSE.guard }, headScale: 1.12 };
new ResizeObserver(resize).observe(canvas);
function reset() { dist = score = juice = mega = inv = slow = endT = freeze = combo = n = 0; hearts = 3; speed = 400; h = want = lastT = 190; blocks = []; coins = []; fx = []; nextX = 900; }
function start() { audio(); reset(); state = "play"; $("#ui").classList.add("hide"); }

/* ---------- the course: every obstacle wants a height ---------- */
const hard = () => clamp((dist - 1500) / 24000, 0, 1);
function build() {
  const d = hard(); n++; let t; do t = rand(MIN + 34, MAX - 45); while (Math.abs(t - lastT) < 105); if (n === 1) t = 100; if (n === 2) t = 330; const m = lerp(62, 21, d) - 8 * clamp((dist - 26000) / 45000, 0, 1), r = Math.random(); let k = t < 150 ? "low" : t > 330 ? (r < 0.65 ? "wall" : "pit") : r < 0.32 ? "low" : r < 0.55 ? "wall" : r < 0.7 ? "bug" : "frame"; if (n < 5 && k === "frame") k = "wall"; if (n === 1) k = "low"; if (n === 2) k = "wall"; if (k === "bug") t = Math.max(t, 200);
  const b = { k, t, x: nextX, w: 90, lo: 0, hi: 1e9, c: pick(["#ff5a4e", "#2f8bff", "#00b48a", "#b14dff"]), s: Math.random() }; if (k === "low" || k === "frame") b.hi = t + m; if (k !== "low") b.lo = t - m; if (k === "low") b.w = rand(110, 170 + d * 260); if (k === "pit") b.w = b.lo * 0.5; if (k === "bug") b.w = b.lo * 0.8; if (k === "wall") b.w = rand(60, 110);
  const gap = speed * lerp(1.12, 0.5, d) + 60, from = nextX - gap + 70, len = b.x + b.w - from; if (n < 4 || Math.random() < lerp(0.9, 0.55, d)) for (let x = from; x < b.x + b.w; x += 52) { const u = clamp((x - from) / Math.max(1, b.x - from - 60), 0, 1), e = u * u * (3 - 2 * u); coins.push({ x, y: lerp(lastT, t, e) - 26, s: x / 90 }); }
  blocks.push(b); lastT = t; nextX = b.x + b.w + speed * lerp(1.12, 0.5, d) + 60;
}

/* ---------- input: his head follows your pointer ---------- */
const box0 = $("#wrap"), keys = {}, aim = (e) => { if (state !== "play") return; const r = canvas.getBoundingClientRect(); want = clamp(GY - (e.clientY - r.top) / Z + 12, MIN, MAX); };
box0.addEventListener("pointerdown", (e) => { if (!e.target.closest("button,a")) aim(e); }); addEventListener("pointermove", aim); box0.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("wheel", (e) => { if (state === "play") want = clamp(want - e.deltaY * 0.7, MIN, MAX); }, { passive: true });
addEventListener("keydown", (e) => { keys[e.code] = 1; if (/Arrow/.test(e.code)) e.preventDefault(); if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat && (state === "menu" || (state === "over" && T - overAt > 0.4))) start(); } }); addEventListener("keyup", (e) => { keys[e.code] = 0; }); addEventListener("blur", () => { for (const k in keys) keys[k] = 0; });
$("#go").onclick = (e) => { e.currentTarget.blur(); start(); }; $("#sub").textContent = "move up and down · change size";

/* ---------- sound ---------- */
let ac, noise;
function audio() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } ac.resume(); } catch {} }
function tone(f, len, vol = 0.08, type = "square", f2, w = 0) { if (!ac || ac.state !== "running" || state === "menu") return; const n = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + len); g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(0.001, n + len); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + len); }
function burst(vol, len, freq, type = "lowpass") { if (!ac || ac.state !== "running" || state === "menu") return; const n = ac.currentTime, b = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); b.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(0.001, n + len); b.connect(f).connect(g).connect(ac.destination); b.start(n, rand(0, 0.3)); b.stop(n + len); }

/* ---------- drawing helpers ---------- */
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }, rr = (x, y, w, h, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }, box = (x, y, w, h, r, c) => { rr(x - 4, y - 4, w + 8, h + 8, r + 3, OUT); rr(x, y, w, h, r, c); };
const eyes = (x, y, g, r, lx, ly, c = "#fff") => { ctx.strokeStyle = OUT; ctx.lineCap = "round"; for (const s of [-1, 1]) { dot(x + s * g, y, r + 2, OUT); dot(x + s * g, y, r, c); dot(x + s * g + lx * r * 0.4, y + ly * r * 0.4, r * 0.48, OUT); ctx.lineWidth = r * 0.5; ctx.beginPath(); ctx.moveTo(x + s * (g + r * 1.1), y - r * 1.6); ctx.lineTo(x + s * (g - r * 1.1), y - r * 0.75); ctx.stroke(); } };
function heart(x, y, s, c) { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, 11); ctx.bezierCurveTo(-20, -3, -9, -17, 0, -5); ctx.bezierCurveTo(9, -17, 20, -3, 0, 11); ctx.fill(); ctx.restore(); }
function text(s, x, y, size, c, line) { ctx.font = `900 ${size}px system-ui`; ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = size * 0.22; ctx.strokeStyle = line; ctx.strokeText(s, x, y); ctx.fillStyle = c; ctx.fillText(s, x, y); }
/* ---------- the run ---------- */
const bits = (x, y0, y1, w, c, m, vx) => { for (let i = 0; i < m && fx.length < 240; i++) fx.push({ k: "bit", x: x + rand(0, w), y: rand(y0, y1), vx: vx + rand(-120, 520), vy: rand(-620, 60), g: 1700, a: rand(0, 6), va: rand(-14, 14), r: rand(9, 26), c: i % 3 ? c : "#fff", life: rand(0.6, 1.1) }); };
const pop = (s, big = 0, c = "#fff") => fx.push({ k: "pop", x: dist + 60, y: -h - 30, vx: speed * 0.75, vy: -90, s, big, c, life: 0.8 });
function smash(b, good) {
  b.gone = 1; const top = b.lo || 60; if (b.k === "low" || b.k === "frame") bits(b.x, -b.hi - 170, -b.hi, b.w, "#5b6478", 9, speed * 0.6); if (b.lo) bits(b.x, -top, 0, b.w, b.k === "bug" ? "#7a5cff" : b.c, 8 + top / 22, speed * 0.7);
  shake = Math.max(shake, 0.16 + h / 1500); if (!good) return; combo++; const p = 10 * Math.min(combo, 10); score += p; pop(`+${p}`, combo > 4 ? 1 : 0, combo > 4 ? "#ffef5a" : "#fff"); freeze = Math.max(freeze, 0.03); burst(0.5, 0.2, 500 + 60000 / h); tone(70 + 12000 / h, 0.22, 0.12, "square", 45);
}
function hurt(b) { if (state !== "play") return; hearts--; combo = 0; inv = 1.3; slow = 1; shake = 0.55; flash = 0.45; freeze = 0.09; burst(0.5, 0.35, 700); tone(230, 0.4, 0.12, "sawtooth", 60); if (b.k !== "pit") smash(b, false); else b.gone = 2; juice = Math.floor(juice * 0.5); if (hearts <= 0) { state = "dead"; endT = 0; } }
function sim(real) {
  T += real; shake = Math.max(0, shake - real); flash = Math.max(0, flash - real); if (freeze > 0) { freeze -= real; return; } const dt = real * (state === "dead" ? 0.35 : 1);
  for (const p of fx) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) { p.vy += p.g * dt; if (p.y > -p.r / 2 && p.vy > 0) { p.y = -p.r / 2; p.vy *= -0.4; p.vx *= 0.7; } } if (p.va) p.a += p.va * dt; } fx = fx.filter((p) => p.life > 0);
  if (state === "over") return; if (state === "dead") { endT += real; speed = lerp(speed, 0, 1 - Math.exp(-dt * 6)); if (endT > 1.1) over(); }
  else { inv = Math.max(0, inv - dt); slow = Math.max(0, slow - dt * 1.2); speed = state === "menu" ? 330 : Math.min(1150, 400 + dist * 0.0165) * (1 - slow * 0.5) * (mega > 0 ? 1.35 : 1); }
  const ox = dist; dist += speed * dt; q += (speed * dt * 0.0165) / Math.max(0.45, Math.pow(h / TALL, 0.75)); if (state === "play") score += (dist - ox) * 0.01;
  while (nextX < dist + 2600) build(); if (state === "menu") { const b = blocks.find((o) => o.x + o.w > dist - 20); if (b) want = b.x - dist < 330 ? b.t : want; } if (keys.ArrowUp || keys.KeyW) want = Math.min(MAX, want + 820 * dt); if (keys.ArrowDown || keys.KeyS) want = Math.max(MIN, want - 820 * dt);
  if (mega > 0) { mega -= dt; if (mega <= 0) { inv = 1; mega = 0; } } const to = mega > 0 ? 520 : want, oh = h; hv = lerp(hv, clamp((to - h) * 17, -1900, 1900), 1 - Math.exp(-dt * 45)); h += hv * dt; if (state === "dead") return;
  const hw = 24 + (h / TALL) * 22;
  for (const b of blocks) if (!b.gone && dist + hw > b.x && dist - hw * 0.5 < b.x + b.w) {
    if (mega > 0) { smash(b, true); continue; } if (h > b.hi + 6) { if (inv > 0) smash(b, false); else hurt(b); continue; }
    if (b.k === "pit") { if (h < b.lo - 6 && dist > b.x + 8) { if (inv > 0) b.gone = 2; else hurt(b); } else if (dist > b.x + b.w * 0.5) { b.gone = 2; combo++; const p = 10 * Math.min(combo, 10); score += p; pop(`+${p}`); } } else if (b.lo) { if (h >= b.lo - 6) { if (b.k === "frame") { b.lo2 = b.lo; bits(b.x, -b.lo, 0, b.w, b.c, 12, speed * 0.7); b.lo = 0; shake = Math.max(shake, 0.2); burst(0.4, 0.18, 700); } else smash(b, true); } else if (inv > 0) smash(b, false); else hurt(b); }
  } else if (!b.gone && !b.done && (b.k === "low" || b.k === "frame") && dist - hw * 0.5 > b.x + b.w) { b.done = 1; combo++; const p = 10 * Math.min(combo, 10) * (b.k === "frame" ? 2 : 1); score += p; pop(`+${p}`, b.k === "frame" ? 1 : 0, b.k === "frame" ? "#ffef5a" : "#fff"); tone(560, 0.12, 0.05, "triangle", 900); }
  const s = h / TALL, cy = h - 44 * s, cr = 46 * s + 20; for (const c of coins) if (!c.got && Math.hypot(c.x - dist - 8 * s, c.y - cy) < cr) { c.got = 1; score += 2; nudge = 1; tone(420 + c.y * 1.5, 0.08, 0.045, "triangle"); fx.push({ k: "dot", x: c.x, y: -c.y, vx: speed, vy: -120, r: 12, c: "#fff", life: 0.2 }); if (mega <= 0 && state === "play" && ++juice >= FULL) { juice = 0; mega = MEGA; shake = 0.5; flash = 0; for (let i = 0; i < 5; i++) tone(330 * Math.pow(1.26, i), 0.2, 0.07, "square", null, i * 0.06); fx.push({ k: "pop", x: dist + 260, y: -300, vx: speed * 1.2, vy: 0, s: "500%", big: 2, c: "#ff3b30", life: 1.1 }); } }
  nudge = Math.max(0, nudge - dt * 8); blocks = blocks.filter((b) => b.x + b.w > dist - 700); coins = coins.filter((c) => !c.got && c.x > dist - 500); if (mega > 0 && Math.random() < dt * 40) fx.push({ k: "dot", x: dist - rand(0, 90), y: -rand(0, h), vx: speed * 0.3, vy: -80, r: rand(6, 16), c: pick(["#ff5a4e", "#ffd45e", "#fff"]), life: 0.4 });
}
function over() { state = "over"; overAt = T; score = Math.round(score); const isBest = score > best; if (isBest) { best = score; try { localStorage.setItem("carter-zoom-best", String(best)); } catch {} } $("#big").textContent = score; $("#sub").textContent = isBest ? "new best" : `best ${best}`; $("#go").textContent = "↻"; $("#ui").classList.remove("hide"); }

/* ---------- drawing ---------- */
function slab(b) { // giant PC parts hanging from above
  const top = -GY - 40, y = -b.hi, x = b.x, w = b.w; ctx.strokeStyle = OUT; ctx.lineWidth = 7; const bh = 150; for (const u of [0.25, 0.75]) { ctx.beginPath(); ctx.moveTo(x + w * u, top); ctx.lineTo(x + w * u, y - bh); ctx.stroke(); }
  box(x, y - bh, w, bh, 12, "#3a4152"); if (w > 200) { const m = Math.floor(w / 120); for (let i = 0; i < m; i++) { const cx = x + (w * (i + 0.5)) / m, cy = y - bh / 2 - 6; dot(cx, cy, 48, OUT); dot(cx, cy, 43, "#59627a"); ctx.save(); ctx.translate(cx, cy); ctx.rotate(T * 8 * (i % 2 ? -1 : 1)); ctx.fillStyle = "#c9d1e2"; for (let j = 0; j < 7; j++) { ctx.rotate(TAU / 7); ctx.beginPath(); ctx.ellipse(23, 0, 17, 7, 0.5, 0, TAU); ctx.fill(); } ctx.restore(); dot(cx, cy, 13, OUT); } } else { for (let i = 0; i < 3; i++) rr(x + 12, y - bh + 14 + i * 34, w - 24, 24, 5, i % 2 ? "#59627a" : "#6c7690"); }
  ctx.save(); ctx.beginPath(); ctx.rect(x, y - 18, w, 18); ctx.clip(); ctx.fillStyle = "#ffd400"; ctx.fillRect(x, y - 18, w, 18); ctx.fillStyle = OUT; for (let i = -1; i < w / 26 + 1; i++) { ctx.beginPath(); ctx.moveTo(x + i * 26, y); ctx.lineTo(x + i * 26 + 13, y); ctx.lineTo(x + i * 26 + 26, y - 18); ctx.lineTo(x + i * 26 + 13, y - 18); ctx.fill(); } ctx.restore();
}
function drawBlock(b) {
  if (b.gone === 1) return; if (b.hi < 1e8) slab(b); if (!b.lo || b.gone) { if (b.k !== "pit") return; }
  if (b.k === "wall" || b.k === "frame") { const m = Math.max(1, Math.round(b.lo / 62)), bh = b.lo / m; for (let i = 0; i < m; i++) { box(b.x, -bh * (i + 1) + 3, b.w, bh - 6, 7, i % 2 ? b.c : "#fff"); rr(b.x + 9, -bh * (i + 1) + 12, b.w - 18, 7, 3, "rgba(0,0,0,.16)"); } ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(b.x, -b.lo * 0.75); ctx.lineTo(b.x + b.w * 0.4, -b.lo * 0.6); ctx.lineTo(b.x + b.w * 0.25, -b.lo * 0.45); ctx.lineTo(b.x + b.w * 0.7, -b.lo * 0.25); ctx.stroke(); }
  else if (b.k === "bug") { const r = b.w / 2, cx = b.x + r, y = -r - 14, s = Math.sin(T * 14) * 5; ctx.strokeStyle = OUT; ctx.lineWidth = 9; ctx.lineCap = "round"; for (const z of [-1, 1]) { for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx + z * r * 0.7, y + i * 14); ctx.lineTo(cx + z * (r + 16), y + i * 16 + s); ctx.lineTo(cx + z * (r + 20), -2); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(cx + z * r * 0.3, y - r + 4); ctx.lineTo(cx + z * r * 0.55, y - r - 24 + s); ctx.stroke(); dot(cx + z * r * 0.55, y - r - 24 + s, 8, OUT); } dot(cx, y, r + 5, OUT); dot(cx, y, r, "#7a5cff"); eyes(cx - r * 0.15, y - r * 0.1, r * 0.36, r * 0.27, -1, h > b.lo ? -1 : 0); ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(cx - r * 0.15, y + r * 0.5, r * 0.24, h > b.lo ? r * 0.2 : r * 0.06, 0, 0, TAU); ctx.fill(); }
  if (b.k !== "pit" || !b.gone) { const ok = h >= b.lo - 6, y = -b.lo, c = ok ? "#00a864" : "#ff3b30"; if (b.x - dist > -40) { ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.setLineDash([12, 14]); ctx.beginPath(); ctx.moveTo(b.x - 70, y); ctx.lineTo(b.x + b.w + 12, y); ctx.stroke(); ctx.setLineDash([]); const ax = b.x - 90, ay = y - 6 + Math.sin(T * 9) * 6; ctx.fillStyle = c; ctx.strokeStyle = "#fff"; ctx.lineWidth = 8; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(ax - 17, ay + 12); ctx.lineTo(ax, ay - 13); ctx.lineTo(ax + 17, ay + 12); ctx.closePath(); ctx.stroke(); ctx.fill(); } }
}
function draw(dt) {
  const s = shake * 26, sx = CX - dist; ctx.setTransform(DPR * Z, 0, 0, DPR * Z, rand(-s, s) * DPR, rand(-s, s) * DPR); ctx.fillStyle = mega > 0 ? `hsl(${(T * 260) % 360} 95% 76%)` : "#ffd27a"; ctx.fillRect(-60, -60, VW + 120, GY + 120); const VH = H / Z;
  // desk skyline: towers and monitors sliding past
  for (const [f, c, m, u] of [[0.18, "rgba(255,255,255,.25)", 330, 0.62], [0.4, "rgba(255,255,255,.33)", 460, 0.42]]) { const o = dist * f, i0 = Math.floor((o - 100) / m); for (let i = i0; i * m < o + VW + 400; i++) { const x = i * m - o, r = Math.abs(Math.sin(i * 91.7)), hh = GY * u * (0.6 + r * 0.5); if (i % 2) { rr(x, GY - hh, 150 + r * 60, hh + 20, 16, c); for (let j = 0; j < 3; j++) { ctx.strokeStyle = c; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(x + 75 + r * 30, GY - hh + 60 + j * 84, 30, 0, TAU); ctx.stroke(); } } else { rr(x, GY - hh, 270, 170, 16, c); rr(x + 120, GY - hh + 176, 30, hh - 150, 4, c); } } }
  ctx.save(); ctx.translate(sx, GY); ctx.fillStyle = "#c97b3c"; ctx.fillRect(dist - CX - 60, 0, VW + 120, VH); ctx.fillStyle = OUT; ctx.fillRect(dist - CX - 60, 0, VW + 120, 6); ctx.fillStyle = "#b56a2f"; for (let i = Math.floor((dist - CX) / 240) - 1; i * 240 < dist + VW; i++) { ctx.fillRect(i * 240, 6, 7, VH); rr(i * 240 + 60, 40 + (i & 1) * 40, 90, 7, 3, "#b56a2f"); }
  for (const b of blocks) if (b.k === "pit") { ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(b.x, -4, b.w, 130, [0, 0, 18, 18]); ctx.fill(); rr(b.x + 10, 60, b.w - 20, 56, 12, "#ff5a4e"); for (let i = 0; i < 4; i++) dot(b.x + 18 + ((b.w - 36) * i) / 3, 62 + Math.sin(T * 7 + i) * 6, 14, "#ffb52e"); }
  for (const b of blocks) if (b.x < dist + VW + 100) drawBlock(b);
  for (const c of coins) if (c.x < dist + VW) { const w = Math.abs(Math.cos(T * 4 + c.s)); ctx.save(); ctx.translate(c.x, -c.y); ctx.scale(0.35 + 0.65 * w, 1); dot(0, 0, 17, OUT); dot(0, 0, 13, "#ffef5a"); rr(-4, -6, 8, 12, 2, "#ff9f1a"); ctx.restore(); }
  // Carter, whatever size he is
  const z = h / TALL, down = state === "dead" || state === "over"; ctx.fillStyle = "rgba(20,20,22,.2)"; ctx.beginPath(); ctx.ellipse(dist, 6, 44 * z, 9 * z, 0, 0, TAU); ctx.fill(); let p = down ? { ...POSE.sad } : walkPose(q, 1); if (!down) { p.a0 *= 1.1; p.lean = 0.2 + clamp(speed / 4000, 0, 0.2); if (hv > 500) Object.assign(p, { a0: 2.5, a1: -2.4, e0: 0.4, e1: -0.4, head: -0.15 }); else if (hv < -500) Object.assign(p, { a0: 0.3, a1: 0.1, e0: 0.5, e1: 0.5, head: 0.3, lean: 0.45 }); if (mega > 0) Object.assign(p, { a0: 2.7 + Math.sin(T * 20) * 0.2, a1: -2.7, e0: 0.1, e1: -0.1 }); if (slow > 0.5) p = { ...p, ...POSE.panic, rot: -0.4 }; } const k = 1 - Math.exp(-dt * 24); for (const m of KEYS) carter.rig[m] = lerp(carter.rig[m], p[m] ?? 0, k);
  const st = clamp(hv / 5000, -0.18, 0.18); ctx.save(); ctx.translate(dist, 0); ctx.scale(1 - st, 1 + st); carter.x = 0; carter.y = 0; carter.size = z; drawFighter(ctx, carter, T, { alpha: inv > 0.1 && state === "play" && Math.sin(T * 40) > 0.2 ? 0.45 : 1 }); ctx.restore();
  for (const f of fx) { ctx.globalAlpha = clamp(f.life * 3, 0, 1); if (f.k === "dot") dot(f.x, f.y, f.r * clamp(f.life * 5, 0.2, 1), f.c); else if (f.k === "bit") { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); rr(-f.r / 2 - 3, -f.r / 2 - 3, f.r + 6, f.r + 6, 5, OUT); rr(-f.r / 2, -f.r / 2, f.r, f.r, 3, f.c); ctx.restore(); } else if (state !== "menu") text(f.s, f.x, f.y, [36, 56, 150][f.big], f.c, f.c === "#ff3b30" ? "#fff" : OUT); } ctx.globalAlpha = 1; ctx.restore();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (flash > 0) { ctx.fillStyle = `rgba(255,60,50,${flash * 0.6})`; ctx.fillRect(0, 0, W, H); } if (state !== "play" && state !== "dead") return;
  text(Math.round(score), W / 2, 48, 40, "#fff", OUT); for (let i = 0; i < 3; i++) heart(W - 26 - i * 30, 32, 1, i < hearts ? "#ff3b30" : "rgba(20,20,22,.2)"); const w = Math.min(190, W * 0.42), u = mega > 0 ? mega / MEGA : juice / FULL; rr(W / 2 - w / 2 - 3, 61, w + 6, 14 + nudge * 2, 8, OUT); if (u > 0.03) rr(W / 2 - w / 2, 64, w * u, 8 + nudge * 2, 4, mega > 0 ? "#ff3b30" : "#ffef5a");
}
let last = performance.now(), acc = 0;
function frame(n) { const dt = clamp((n - last) / 1000, 0, 0.05); last = n; acc += dt; while (acc >= STEP) { sim(STEP); acc -= STEP; } draw(dt); requestAnimationFrame(frame); }
resize(); reset(); requestAnimationFrame(frame);
