// Carter Beat — a four-lane rhythm game with an original synth track generated live with
// Web Audio. Notes are charted from the music itself (kicks, snares, the lead arpeggio), so
// hitting them feels like playing the song. Carter dances a move for every lane you hit.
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

const COL = {
  bg: "#f4f1ec", bg2: "#ece7df", ink: "#1d1d1f", outline: "#141416", muted: "#8a857c",
  lanes: ["#ff5a4e", "#ffb020", "#14b8a6", "#4c6ef5"],
  skin: "#8a5a40", skinLit: "#a0694b", skinDark: "#6a4330", tee: "#222326", teeLit: "#34363b", pants: "#4b5563", pantsDark: "#374151", shoe: "#fbfbfb", sole: "#ff5a4e",
};
const face = new Image();
face.src = "carter.png";
const lerp = (a, b, k) => a + (b - a) * k;
const rand = (a, b) => a + Math.random() * (b - a);
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

/* ------------------------------------------------------------------ *
 * The song: 118 BPM, Am – F – C – G, intro / groove / drop / break / outro
 * ------------------------------------------------------------------ */
const BPM = 118, BEAT = 60 / BPM, BARS = 44;
const CHORDS = [[220, 261.63, 329.63], [174.61, 220, 261.63], [261.63, 329.63, 392], [196, 246.94, 293.66]]; // Am F C G (lead octave)
const BASS = [110, 87.31, 130.81, 98];
const section = (bar) => (bar < 4 ? "intro" : bar < 16 ? "groove" : bar < 32 ? "drop" : bar < 40 ? "break" : "outro");

function buildSong() {
  const events = [], notes = [], r = rng(7);
  const add = (beat, type, data) => events.push({ t: beat * BEAT, type, ...data });
  const note = (beat, lane) => { if (!notes.some((n) => n.lane === lane && Math.abs(n.t - beat * BEAT) < 0.2)) notes.push({ t: beat * BEAT, lane, state: 0 }); };
  for (let bar = 0; bar < BARS; bar++) {
    const s = section(bar), c = bar % 4, b0 = bar * 4;
    // drums
    for (let i = 0; i < 4; i++) {
      if (s !== "break" || i % 2 === 0) if (i % 2 === 0 || s === "drop") add(b0 + i, "kick");
      if (s !== "intro" && i % 2 === 1) add(b0 + i, "snare");
    }
    for (let e = 0; e < 8; e++) if (s !== "break" || e % 2) add(b0 + e / 2, "hat", { open: e % 2 === 1 && s === "drop" });
    // bass: eighths in groove/drop, held in intro/break/outro
    if (s === "groove" || s === "drop") for (let e = 0; e < 8; e++) add(b0 + e / 2, "bass", { f: BASS[c] * (e % 4 === 3 ? 2 : 1), d: BEAT * 0.45 });
    else if (s !== "intro") add(b0, "bass", { f: BASS[c], d: BEAT * 3.6 });
    // pad chord each bar
    if (s !== "intro") add(b0, "pad", { fs: CHORDS[c], d: BEAT * 3.9 });
    // lead arpeggio in the drop (and lightly in the outro)
    if (s === "drop" || s === "outro") {
      const pattern = [0, 1, 2, 1, 0, 2, 1, 2];
      for (let e = 0; e < 8; e++) add(b0 + e / 2, "lead", { f: CHORDS[c][pattern[e]] * (e === 4 ? 2 : 1) });
    }

    // the chart, following the music
    if (s === "intro") { note(b0, 1); note(b0 + 2, 2); }
    else if (s === "groove") {
      for (let i = 0; i < 4; i++) note(b0 + i, i % 2 === 0 ? (bar % 2 ? 0 : 1) : (bar % 2 ? 3 : 2));
      if (bar >= 8 && r() < 0.6) note(b0 + 3.5, r() < 0.5 ? 1 : 2);
    } else if (s === "drop") {
      const pattern = [0, 1, 2, 1, 0, 2, 1, 2];
      for (let e = 0; e < 8; e++) {
        if (bar < 20 && e % 2) continue;
        let lane = Math.min(3, pattern[e] + (c % 2));
        if (e === 4) lane = 3;
        note(b0 + e / 2, lane);
      }
      if (bar % 2 === 0) { note(b0, 0); note(b0, 3); }                        // chords: two lanes at once
    } else if (s === "break") { note(b0, c % 4); note(b0 + 2, (c + 2) % 4); }
    else { for (let i = 0; i < 4; i++) note(b0 + i, (i + bar) % 4); }
  }
  notes.sort((a, b) => a.t - b.t);
  events.sort((a, b) => a.t - b.t);
  return { events, notes, length: BARS * 4 * BEAT };
}

/* ------------------------------------------------------------------ *
 * Synth
 * ------------------------------------------------------------------ */
let ac, master, noiseBuf;
function audioInit() {
  ac = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor();
  master = ac.createGain(); master.gain.value = 0.55;
  master.connect(comp); comp.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function env(g, t, peak, a, dcy) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }
function play(ev, t) {
  if (ev.type === "kick") {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    env(g, t, 1, 0.003, 0.3); o.connect(g).connect(master); o.start(t); o.stop(t + 0.35);
  } else if (ev.type === "snare" || ev.type === "hat") {
    const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = noiseBuf; f.type = "highpass"; f.frequency.value = ev.type === "snare" ? 1400 : 7000;
    env(g, t, ev.type === "snare" ? 0.55 : ev.open ? 0.16 : 0.1, 0.002, ev.type === "snare" ? 0.17 : ev.open ? 0.12 : 0.04);
    n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + 0.3);
    if (ev.type === "snare") { const o = ac.createOscillator(), g2 = ac.createGain(); o.type = "triangle"; o.frequency.value = 185; env(g2, t, 0.3, 0.002, 0.1); o.connect(g2).connect(master); o.start(t); o.stop(t + 0.15); }
  } else if (ev.type === "bass") {
    const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = "sawtooth"; o.frequency.value = ev.f; f.type = "lowpass"; f.frequency.value = 520; f.Q.value = 6;
    env(g, t, 0.32, 0.005, ev.d); o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + ev.d + 0.05);
  } else if (ev.type === "pad") {
    for (const fr of ev.fs) for (const det of [-6, 6]) {
      const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = "sawtooth"; o.frequency.value = fr / 2; o.detune.value = det; f.type = "lowpass"; f.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + 0.25); g.gain.linearRampToValueAtTime(0.0001, t + ev.d);
      o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + ev.d + 0.05);
    }
  } else if (ev.type === "lead") {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "square"; o.frequency.value = ev.f * 2;
    const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2600;
    env(g, t, 0.07, 0.004, 0.16); o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + 0.22);
  }
}
function tick(name) {
  // a little click for each hit, pitched per lane
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = "sine"; o.frequency.value = [523, 659, 784, 988][name];
  env(g, ac.currentTime, 0.08, 0.002, 0.07); o.connect(g).connect(master); o.start(); o.stop(ac.currentTime + 0.1);
}

/* ------------------------------------------------------------------ *
 * Game state
 * ------------------------------------------------------------------ */
let state = "menu", song, t0, evIdx, combo, maxCombo, score, counts, judge, laneFlash, fx, dance, best;
try { best = JSON.parse(localStorage.getItem("carter-beat-best") || "null"); } catch { best = null; }
const WIN = { perfect: 0.05, great: 0.095, good: 0.14 };
const APPROACH = 1.3;
const TOUCH = matchMedia("(pointer: coarse)").matches;

function songTime() {
  if (!ac) return -1;
  return ac.currentTime - t0 - (ac.outputLatency || ac.baseLatency || 0);
}
function start() {
  if (!ac) audioInit();
  ac.resume();
  song = buildSong();
  t0 = ac.currentTime + 1.2; evIdx = 0;
  combo = 0; maxCombo = 0; score = 0; counts = { perfect: 0, great: 0, good: 0, miss: 0 };
  judge = null; laneFlash = [0, 0, 0, 0]; fx = []; dance = { move: -1, t: 0, miss: 0, facing: 1 };
  state = "play";
  $("#ui").classList.add("hide");
}

function hit(lane) {
  if (state !== "play") return;
  laneFlash[lane] = 1;
  const now = songTime();
  let bestN = null;
  for (const n of song.notes) {
    if (n.state || n.lane !== lane) continue;
    const d = Math.abs(n.t - now);
    if (d <= WIN.good) { if (!bestN || d < Math.abs(bestN.t - now)) bestN = n; }
    if (n.t - now > WIN.good) break;
  }
  if (!bestN) return;
  const d = Math.abs(bestN.t - now);
  const kind = d <= WIN.perfect ? "perfect" : d <= WIN.great ? "great" : "good";
  bestN.state = 1; counts[kind]++; combo++; maxCombo = Math.max(maxCombo, combo);
  score += { perfect: 300, great: 200, good: 100 }[kind] * (1 + Math.min(combo, 100) / 100);
  judge = { kind, t: 0.5, lane };
  dance.move = lane; dance.t = 0.32; dance.facing = lane < 2 ? -1 : 1;
  burst(lane, kind);
  tick(lane);
}
function missed(n) {
  n.state = 2; counts.miss++; combo = 0;
  judge = { kind: "miss", t: 0.5, lane: n.lane };
  dance.miss = 0.4;
}

/* ---------- input ---------- */
const KEYS = { d: 0, f: 1, j: 2, k: 3, arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3 };
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k in KEYS) { e.preventDefault(); if (!e.repeat) hit(KEYS[k]); }
  if ((k === " " || k === "enter") && state !== "play") { e.preventDefault(); start(); }
});
canvas.addEventListener("pointerdown", (e) => {
  if (state !== "play") return;
  const L = layout(), x = e.clientX - canvas.getBoundingClientRect().left;
  const lane = Math.floor((x - L.x0) / L.lw);
  if (lane >= 0 && lane < 4) hit(lane);
});
$("#go").onclick = start;

/* ---------- loop ---------- */
function update(dt) {
  if (state !== "play") return;
  const now = songTime();
  // schedule audio a little ahead
  while (evIdx < song.events.length && song.events[evIdx].t + t0 < ac.currentTime + 0.15) { play(song.events[evIdx], song.events[evIdx].t + t0); evIdx++; }
  for (const n of song.notes) { if (n.state) continue; if (n.t > now) break; if (now - n.t > WIN.good) missed(n); }
  for (let i = 0; i < 4; i++) laneFlash[i] = Math.max(0, laneFlash[i] - dt * 5);
  if (judge) { judge.t -= dt; if (judge.t <= 0) judge = null; }
  dance.t = Math.max(0, dance.t - dt); dance.miss = Math.max(0, dance.miss - dt);
  for (const f of fx) { f.life -= dt; f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt; if (f.vy !== undefined) f.vy += 500 * dt; }
  fx = fx.filter((f) => f.life > 0);
  if (now > song.length + 1) finish();
}
function finish() {
  state = "over";
  const total = song.notes.length;
  const acc = (counts.perfect + counts.great * 0.7 + counts.good * 0.4) / total;
  const grade = acc >= 0.95 ? "S" : acc >= 0.88 ? "A" : acc >= 0.75 ? "B" : acc >= 0.6 ? "C" : "D";
  const run = { score: Math.round(score), acc: Math.round(acc * 1000) / 10, grade, combo: maxCombo };
  const isBest = !best || run.score > best.score;
  if (isBest) { best = run; try { localStorage.setItem("carter-beat-best", JSON.stringify(best)); } catch {} }
  $("#big").textContent = grade;
  $("#sub").textContent = isBest ? "new best" : `best ${best.score.toLocaleString()} (${best.grade})`;
  $("#stats").hidden = false;
  $("#stats").innerHTML = `<span><b>${run.score.toLocaleString()}</b>score</span><span><b>${run.acc}%</b>accuracy</span><span><b>${run.combo}</b>max combo</span>`;
  $("#go").textContent = "↻";
  $("#ui").classList.remove("hide");
}

/* ------------------------------------------------------------------ *
 * Drawing
 * ------------------------------------------------------------------ */
function layout() {
  const lw = Math.min(100, (Math.min(W * 0.92, 440)) / 4), x0 = (W - lw * 4) / 2;
  const top = H * 0.44, hitY = H - Math.max(70, H * 0.12);
  return { lw, x0, top, hitY };
}
function burst(lane, kind) {
  const L = layout(), x = L.x0 + (lane + 0.5) * L.lw, y = L.hitY, c = COL.lanes[lane];
  fx.push({ k: "ring", x, y, color: c, r0: 10, r1: kind === "perfect" ? 46 : 34, life: 0.3, max: 0.3 });
  for (let i = 0; i < (kind === "perfect" ? 10 : 5); i++) { const a = rand(-Math.PI, 0), v = rand(80, 240); fx.push({ k: "bit", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: c, r: rand(2, 4), life: 0.5, max: 0.5 }); }
}

/* Carter's rig, dancing */
const PK = ["hipY", "lean", "l0", "l1", "k0", "k1", "f0", "f1", "a0", "a1", "e0", "e1", "head"];
let rig = Object.fromEntries(PK.map((k) => [k, 0]));
function dancePose(now) {
  const beatPh = ((now / BEAT) % 1 + 1) % 1, bounce = Math.abs(Math.sin(Math.PI * beatPh)), bar = Math.floor(now / (BEAT * 4));
  const p = { hipY: -46 + bounce * 5, lean: 0.05, l0: 0.25, l1: -0.25, k0: -0.3 - bounce * 0.4, k1: -0.3 - bounce * 0.4, f0: -0.1, f1: 0.1,
    a0: 0.4 + Math.sin(now / BEAT * Math.PI) * 0.5, a1: -0.4 - Math.sin(now / BEAT * Math.PI) * 0.5, e0: 1.4, e1: 1.4, head: Math.sin(now / BEAT * Math.PI) * 0.12 };
  if (state === "play" && section(bar) === "drop") { p.a0 += 0.6; p.a1 -= 0.6; p.lean = 0.15 * Math.sin(now / BEAT * Math.PI / 2); }
  if (dance.t > 0) {
    const m = dance.move;
    if (m === 0) Object.assign(p, { a0: 2.7, e0: 0.2, a1: -0.4, e1: 1.2, lean: -0.1 });
    if (m === 1) Object.assign(p, { a0: 1.3, e0: 1.8, a1: -1.0, e1: 1.6, l0: 0.9, k0: -1.4 });
    if (m === 2) Object.assign(p, { a0: 2.8, a1: 2.6, e0: 0.3, e1: 0.3, hipY: -44 });
    if (m === 3) Object.assign(p, { a1: 2.7, e1: 0.2, a0: 0.3, e0: 1.6, l1: -0.9, k1: -1.2, lean: 0.12 });
  }
  if (dance.miss > 0) Object.assign(p, { lean: 0.45, head: 0.5, a0: -0.1, a1: 0.1, e0: 0.4, e1: 0.4, hipY: -40, k0: -0.7, k1: -0.7 });
  return p;
}
function seg(x1, y1, x2, y2, w, color, lit) {
  ctx.lineCap = "round";
  ctx.strokeStyle = COL.outline; ctx.lineWidth = w + 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  if (lit) { ctx.strokeStyle = lit; ctx.lineWidth = w * 0.32; const nx = -(y2 - y1), ny = x2 - x1, l = Math.hypot(nx, ny) || 1, o = w * 0.22; ctx.beginPath(); ctx.moveTo(x1 - (nx / l) * o, y1 - (ny / l) * o); ctx.lineTo(x2 - (nx / l) * o, y2 - (ny / l) * o); ctx.stroke(); }
}
const at = (x, y, a, l) => ({ x: x + Math.sin(a) * l, y: y + Math.cos(a) * l });
function leg(hx, hy, th, kn, ft, cols, u) {
  const L = 24 * u, k = at(hx, hy, th, L), a = at(k.x, k.y, th + kn, L);
  seg(hx, hy, k.x, k.y, 12.5 * u, cols[0], cols[1]); seg(k.x, k.y, a.x, a.y, 11 * u, cols[0], cols[1]);
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(-(th + kn) + ft);
  ctx.fillStyle = COL.outline; ctx.beginPath(); ctx.roundRect(-6.5 * u, -5.5 * u, 22 * u, 11.5 * u, 5.5 * u); ctx.fill();
  ctx.fillStyle = cols[2]; ctx.beginPath(); ctx.roundRect(-5 * u, -4 * u, 19 * u, 8.5 * u, 4.2 * u); ctx.fill();
  ctx.fillStyle = COL.sole; ctx.fillRect(-4.5 * u, 2.6 * u, 18 * u, 1.9 * u);
  ctx.restore();
}
function arm(sx, sy, sh, el, cols, u) {
  const A = 17 * u, e = at(sx, sy, sh, A), h = at(e.x, e.y, sh + el, A - u);
  seg(sx, sy, e.x, e.y, 9.5 * u, cols[0], cols[1]); seg(e.x, e.y, h.x, h.y, 8.5 * u, cols[0], cols[1]);
  const m = at(sx, sy, sh, A * 0.48); seg(sx, sy, m.x, m.y, 12.5 * u, COL.tee, COL.teeLit);
  ctx.fillStyle = COL.outline; ctx.beginPath(); ctx.arc(h.x, h.y, 5.8 * u, 0, 7); ctx.fill();
  ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.arc(h.x, h.y, 4.4 * u, 0, 7); ctx.fill();
}
function drawCarter(r, x, footY, facing, u) {
  ctx.save(); ctx.translate(x, footY); ctx.scale(facing, 1);
  const hipY = r.hipY * u, Tt = 34 * u, shX = Math.sin(r.lean) * Tt, shY = hipY - Math.cos(r.lean) * Tt;
  arm(shX, shY + 4 * u, r.a1, r.e1, [COL.skinDark, null], u);
  leg(0, hipY, r.l1, r.k1, r.f1, [COL.pantsDark, null, "#d6d6d6"], u);
  const px = Math.cos(r.lean), py = Math.sin(r.lean), hw = 11.5 * u, sw = 13.5 * u;
  ctx.beginPath();
  ctx.moveTo(-px * hw, hipY - py * hw + 2 * u); ctx.lineTo(shX - px * sw, shY - py * sw + 3 * u);
  ctx.quadraticCurveTo(shX, shY - 2 * u, shX + px * sw, shY + py * sw + 3 * u); ctx.lineTo(px * hw, hipY + py * hw + 2 * u);
  ctx.quadraticCurveTo(0, hipY + 6 * u, -px * hw, hipY - py * hw + 2 * u); ctx.closePath();
  ctx.lineWidth = 3; ctx.strokeStyle = COL.outline; ctx.lineJoin = "round"; ctx.stroke(); ctx.fillStyle = COL.tee; ctx.fill();
  leg(0, hipY, r.l0, r.k0, r.f0, [COL.pants, "rgba(255,255,255,0.12)", COL.shoe], u);
  const hx = shX + Math.sin(r.lean + r.head) * 23 * u, hy = shY - Math.cos(r.lean + r.head) * 23 * u, R = 25 * u;
  seg(shX, shY, hx, hy + R * 0.6, 9 * u, COL.skin, null);
  ctx.save(); ctx.translate(hx, hy); ctx.scale(facing, 1);
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.closePath(); ctx.fillStyle = COL.skin; ctx.fill();
  if (face.complete && face.naturalWidth) { ctx.save(); ctx.clip(); ctx.drawImage(face, 104 - 90, 134 - 90, 180, 180, -R, -R, R * 2, R * 2); ctx.restore(); }
  ctx.lineWidth = 3.5; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  arm(shX, shY + 4 * u, r.a0, r.e0, [COL.skin, COL.skinLit], u);
  ctx.restore();
}

function draw(dt) {
  const now = state === "play" ? songTime() : performance.now() / 1000;
  const L = layout();
  const beatPh = ((now / BEAT) % 1 + 1) % 1, pulse = Math.pow(1 - beatPh, 3);
  const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, COL.bg); sky.addColorStop(1, COL.bg2);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // beat pulse behind Carter
  ctx.fillStyle = `rgba(255,90,78,${0.05 + pulse * 0.08})`;
  ctx.beginPath(); ctx.arc(W / 2, L.top * 0.62, Math.min(W, L.top) * (0.32 + pulse * 0.04), 0, 7); ctx.fill();
  // Carter dancing
  const target = dancePose(now), k = 1 - Math.exp(-dt * 18);
  for (const key of PK) rig[key] = lerp(rig[key], target[key], k);
  const u = Math.max(0.6, Math.min(1.9, (L.top - 70) / 150));
  ctx.fillStyle = "rgba(0,0,0,0.1)"; ctx.beginPath(); ctx.ellipse(W / 2, L.top - 14, 34 * u, 6 * u, 0, 0, 7); ctx.fill();
  drawCarter(rig, W / 2, L.top - 14, state === "play" ? dance.facing : 1, u);

  // lanes
  for (let i = 0; i < 4; i++) {
    const x = L.x0 + i * L.lw;
    ctx.fillStyle = i % 2 ? "rgba(29,29,31,0.035)" : "rgba(29,29,31,0.06)";
    ctx.fillRect(x, L.top, L.lw, H - L.top);
    if (laneFlash[i] > 0) {
      const g = ctx.createLinearGradient(0, L.top, 0, L.hitY);
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, COL.lanes[i] + Math.round(laneFlash[i] * 70).toString(16).padStart(2, "0"));
      ctx.fillStyle = g; ctx.fillRect(x, L.top, L.lw, L.hitY - L.top);
    }
  }
  // hit line with lane targets
  ctx.fillStyle = COL.ink; ctx.fillRect(L.x0, L.hitY - 1.5, L.lw * 4, 3);
  for (let i = 0; i < 4; i++) {
    const cx = L.x0 + (i + 0.5) * L.lw, rr = L.lw * 0.3 * (1 + laneFlash[i] * 0.15);
    ctx.strokeStyle = COL.lanes[i]; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, L.hitY, rr, 0, 7); ctx.stroke();
    ctx.fillStyle = COL.muted; ctx.font = "700 12px system-ui"; ctx.textAlign = "center";
    if (!TOUCH) ctx.fillText("DFJK"[i], cx, L.hitY + rr + 18);
  }
  // notes
  if (state === "play") {
    const span = L.hitY - L.top;
    for (const n of song.notes) {
      const dtn = n.t - now;
      if (dtn > APPROACH) break;
      if (n.state === 1) continue;
      const y = L.hitY - (dtn / APPROACH) * span;
      if (y < L.top - 20 || y > H + 30) continue;
      const cx = L.x0 + (n.lane + 0.5) * L.lw, w = L.lw * 0.62, h = 18;
      ctx.globalAlpha = n.state === 2 ? 0.25 : Math.min(1, (y - L.top) / 40 + 0.2);
      ctx.fillStyle = COL.lanes[n.lane]; ctx.beginPath(); ctx.roundRect(cx - w / 2, y - h / 2, w, h, 9); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.45)"; ctx.beginPath(); ctx.roundRect(cx - w / 2 + 4, y - h / 2 + 3, w - 8, 5, 3); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  for (const f of fx) {
    const a = Math.max(0, f.life / f.max); ctx.globalAlpha = a;
    if (f.k === "ring") { const kk = 1 - a; ctx.strokeStyle = f.color; ctx.lineWidth = 4 * a + 0.5; ctx.beginPath(); ctx.arc(f.x, f.y, lerp(f.r0, f.r1, 1 - (1 - kk) ** 3), 0, 7); ctx.stroke(); }
    if (f.k === "bit") { ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  // HUD: score, combo, judgement
  if (state === "play") {
    ctx.textAlign = "right"; ctx.fillStyle = COL.ink; ctx.font = "800 22px system-ui";
    ctx.fillText(Math.round(score).toLocaleString(), W - 16, 34);
    if (now < 0) { ctx.textAlign = "center"; ctx.font = "800 48px system-ui"; ctx.fillText(Math.ceil(-now), W / 2, L.top + (L.hitY - L.top) / 2); }
    if (combo >= 5) { ctx.textAlign = "center"; ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.85; ctx.font = `800 ${Math.round(26 + Math.min(combo, 60) / 6)}px system-ui`; ctx.fillText(combo, W / 2, L.top + 44); ctx.font = "700 11px system-ui"; ctx.fillStyle = COL.muted; ctx.fillText("COMBO", W / 2, L.top + 60); ctx.globalAlpha = 1; }
    if (judge) {
      const c = { perfect: "#14b8a6", great: "#4c6ef5", good: "#ffb020", miss: "#ff5a4e" }[judge.kind];
      ctx.globalAlpha = Math.min(1, judge.t * 3); ctx.fillStyle = c; ctx.textAlign = "center";
      ctx.font = `800 ${Math.round(22 + judge.t * 10)}px system-ui`; ctx.fillText(judge.kind.toUpperCase(), W / 2, L.hitY - 80); ctx.globalAlpha = 1;
    }
    // progress bar
    ctx.fillStyle = "rgba(29,29,31,0.08)"; ctx.fillRect(0, H - 4, W, 4);
    ctx.fillStyle = COL.lanes[0]; ctx.fillRect(0, H - 4, W * Math.max(0, Math.min(1, now / song.length)), 4);
  }
}

let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  update(dt);
  draw(dt);
  requestAnimationFrame(frame);
}
dance = { move: -1, t: 0, miss: 0, facing: 1 }; laneFlash = [0, 0, 0, 0]; fx = [];
resize();
requestAnimationFrame(frame);
