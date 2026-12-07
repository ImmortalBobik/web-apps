// Skeleton, poses and drawing for Carter and the robots.
// Angles: 0 = limb hangs straight down, positive = forward. s0/s1 are absolute shoe angles.
// Limb 0 is nearest the camera. The lowest foot is always planted on the fighter's ground point.
export const U = 1.5;
const OUT = "#141416";
const face = new Image();
face.src = "carter.png";

const P = (o) => ({ lean: 0.12, head: 0, l0: -0.3, k0: -0.3, l1: 0.6, k1: -0.5, s0: 0, s1: 0, a0: 0.5, e0: 1.9, a1: 0.95, e1: 1.5, rot: 0, ...o });
export const POSE = {
  guard: P({}),
  jab0: P({ lean: 0.02, a1: 0.3, e1: 2.1 }),
  jab1: P({ lean: 0.24, a1: 1.6, e1: 0, a0: 0.3, e0: 2.1, l1: 0.75, k1: -0.6, l0: -0.45 }),
  cross0: P({ lean: 0, a0: -0.3, e0: 2.1 }),
  cross1: P({ lean: 0.42, a0: 1.62, e0: 0, a1: 0.4, e1: 2.1, l0: -0.7, k0: -0.12, l1: 0.8, k1: -0.85, s0: 0.5 }),
  upper0: P({ lean: 0.55, a0: -0.5, e0: 1.2, l0: 0.2, k0: -1.2, l1: 1.0, k1: -1.3 }),
  upper1: P({ lean: -0.12, a0: 1.75, e0: 0.7, a1: 0.1, e1: 1.4, l0: -0.35, k0: 0, l1: 0.3, k1: -0.2, head: -0.2, s0: 0.5 }),
  kick0: P({ lean: -0.08, l0: 1.25, k0: -1.9, s0: 0.3, l1: 0, k1: -0.15 }),
  kick1: P({ lean: -0.5, l0: 1.62, k0: 0, s0: -1.35, l1: -0.12, k1: -0.05, a0: -0.5, e0: 0.7, a1: 0.8, e1: 1.6, head: 0.3 }),
  air0: P({ lean: 0.1, l0: 0.9, k0: -1.8, l1: 0.6, k1: -1.6 }),
  air1: P({ lean: -0.25, l0: 1.15, k0: 0, s0: -0.9, l1: 0.9, k1: -2, s1: 0.8, a0: -0.8, e0: 0.5 }),
  jump: P({ lean: 0.15, l0: 0.2, k0: -1.2, s0: 0.6, l1: 1.05, k1: -1.5, s1: 0.3, a0: 1.2, e0: 1.2, a1: -0.6, e1: 1 }),
  dodge: P({ lean: 0.85, head: -0.35, l0: -0.5, k0: -1.1, s0: 0.7, l1: 1.35, k1: -1.5, a0: -0.7, e0: 0.8, a1: 0.8, e1: 1.6 }),
  block: P({ lean: -0.05, a0: 1.15, e0: 1.6, a1: 1.3, e1: 1.5, head: 0.15 }),
  hurt: P({ lean: -0.5, head: -0.35, a0: 0.5, e0: 0.5, a1: 0.9, e1: 0.4, l0: -0.5, k0: -0.1, l1: 0.35, k1: -0.2 }),
  fly: P({ lean: -0.3, head: -0.3, rot: -0.9, a0: 1.6, e0: 0.3, a1: 2, e1: 0.2, l0: 0.7, k0: -0.5, l1: 1, k1: -0.4 }),
  down: P({ lean: 0, head: 0, rot: -Math.PI / 2, a0: -0.3, e0: 0.2, a1: 0.5, e1: 0.2, l0: 0.05, k0: -0.1, l1: 0.3, k1: -0.5 }),
  slam0: P({ lean: -0.3, a0: 2.3, e0: 0.5, a1: 2.5, e1: 0.4, l0: -0.2, k0: -0.2, l1: 0.3, k1: -0.3 }),
  slam1: P({ lean: 0.95, a0: 0.7, e0: 0, a1: 0.8, e1: 0, l0: -0.2, k0: -1, l1: 1.1, k1: -1.3, head: -0.4 }),
  bolt0: P({ lean: -0.1, a0: -0.4, e0: 1.7, a1: -0.2, e1: 1.7 }),
  bolt1: P({ lean: 0.3, a0: 1.5, e0: 0, a1: 1.65, e1: 0, l0: -0.6, k0: -0.1 }),
  win: P({ lean: -0.05, a0: 1.85, e0: 0.2, a1: -1.85, e1: -0.2, l0: -0.2, k0: 0, l1: 0.2, k1: 0, head: -0.05 }),
};
export const KEYS = Object.keys(POSE.guard);
export function walkPose(q, amt) {
  const s = Math.sin(q), c = Math.cos(q);
  return P({ l0: 0.5 * s * amt, k0: -0.2 - 0.8 * Math.max(0, c) * amt, l1: -0.5 * s * amt + 0.15, k1: -0.2 - 0.8 * Math.max(0, -c) * amt, a0: 0.5 - 0.15 * s, a1: 0.95 + 0.15 * s });
}

export const LOOK = {
  carter: { skin: "#8a5a40", dark: "#6a4330", top: "#222326", topLit: "#3a3c42", leg: "#4b5563", legD: "#374151", shoe: "#fbfbfb", sole: "#ff5a4e", glove: "#ff5a4e", w: 1 },
  fan: { skin: "#b9c0ca", dark: "#8c94a0", top: "#14b8a6", topLit: "#4fd6c7", leg: "#5d6673", legD: "#474f5a", shoe: "#2b2d33", sole: "#14b8a6", glove: "#14b8a6", w: 0.95 },
  cam: { skin: "#e9e4dc", dark: "#c4beb4", top: "#ffb020", topLit: "#ffd070", leg: "#3a3d45", legD: "#2b2d33", shoe: "#ffb020", sole: "#1d1d1f", glove: "#1d1d1f", w: 0.8 },
  crt: { skin: "#d8cdb8", dark: "#b0a58f", top: "#8b6f4e", topLit: "#ab8c67", leg: "#6b5a44", legD: "#524433", shoe: "#d8cdb8", sole: "#6b5a44", glove: "#b0a58f", w: 1.05 },
  gpu: { skin: "#5a5f6b", dark: "#3f434c", top: "#23252b", topLit: "#4c6ef5", leg: "#3f434c", legD: "#2d3037", shoe: "#4c6ef5", sole: "#1d1d1f", glove: "#4c6ef5", w: 1.4 },
  bsod: { skin: "#39415e", dark: "#272d43", top: "#1857d6", topLit: "#4c86ff", leg: "#1d2440", legD: "#141a30", shoe: "#ffffff", sole: "#1857d6", glove: "#ffffff", w: 1.15 },
};

const at = (x, y, a, l) => ({ x: x + Math.sin(a) * l, y: y + Math.cos(a) * l });
let ctx;
function line(a, b, w, c) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
function chain(pts, w, color, lit) {
  // outline the whole limb first so the joints read as one smooth shape
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [c, ww] of [[OUT, w + 4], [color, w]]) {
    ctx.strokeStyle = c; ctx.lineWidth = ww; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  if (lit) { ctx.globalAlpha *= 0.5; line({ x: pts[0].x + w * 0.2, y: pts[0].y }, { x: pts[1].x + w * 0.2, y: pts[1].y }, w * 0.22, lit); ctx.globalAlpha /= 0.5; }
}
function leg(j, s, c, color, lit) {
  const u = U;
  chain([j.hip, j.knee, j.foot], 13 * u * Math.min(1.25, c.w), color, lit);
  ctx.save(); ctx.translate(j.foot.x, j.foot.y); ctx.rotate(s);
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(-8 * u, -7 * u, 25 * u, 14 * u, 6 * u); ctx.fill();
  ctx.fillStyle = c.shoe; ctx.beginPath(); ctx.roundRect(-6.5 * u, -5.5 * u, 22 * u, 11 * u, 5 * u); ctx.fill();
  ctx.fillStyle = c.sole; ctx.beginPath(); ctx.roundRect(-6.5 * u, 2.8 * u, 22 * u, 2.8 * u, 1.4 * u); ctx.fill();
  ctx.restore();
}
function arm(j, c, color) {
  const u = U, w = 9.5 * u * c.w;
  chain([j.sh, j.el, j.hand], w, color);
  const m = { x: (j.sh.x + j.el.x) / 2, y: (j.sh.y + j.el.y) / 2 };
  chain([j.sh, m], w + 4 * u, c.top, null);
  const r = 8.5 * u * Math.min(1.35, c.w);
  ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(j.hand.x, j.hand.y, r + 2, 0, 7); ctx.fill();
  ctx.fillStyle = c.glove; ctx.beginPath(); ctx.arc(j.hand.x, j.hand.y, r, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.arc(j.hand.x - r * 0.25, j.hand.y - r * 0.35, r * 0.35, 0, 7); ctx.fill();
}

// joint positions relative to the planted foot
export function joints(r) {
  const u = U, hip = { x: 0, y: 0 }, L = 25 * u, A = 18 * u, T = 36 * u;
  const k0 = at(0, 0, r.l0, L), f0 = at(k0.x, k0.y, r.l0 + r.k0, L), k1 = at(0, 0, r.l1, L), f1 = at(k1.x, k1.y, r.l1 + r.k1, L);
  const dy = -Math.max(f0.y, f1.y) - 6 * u, mv = (p) => ({ x: p.x, y: p.y + dy });
  const neck = { x: Math.sin(r.lean) * T, y: -Math.cos(r.lean) * T };
  const sh = { x: neck.x * 0.9, y: neck.y * 0.9 };
  const e0 = at(sh.x, sh.y, r.a0, A), h0 = at(e0.x, e0.y, r.a0 + r.e0, A), e1 = at(sh.x, sh.y, r.a1, A), h1 = at(e1.x, e1.y, r.a1 + r.e1, A);
  const n = r.lean * 0.6 + r.head, hd = { x: neck.x + Math.sin(n) * 25 * u, y: neck.y - Math.cos(n) * 25 * u };
  return {
    hip: mv(hip), neck: mv(neck), head: mv(hd),
    L0: { hip: mv(hip), knee: mv(k0), foot: mv(f0) }, L1: { hip: mv(hip), knee: mv(k1), foot: mv(f1) },
    A0: { sh: mv(sh), el: mv(e0), hand: mv(h0) }, A1: { sh: mv(sh), el: mv(e1), hand: mv(h1) },
  };
}

const box = (x, y, w, h, r, c) => { ctx.fillStyle = OUT; ctx.beginPath(); ctx.roundRect(x - 2.5, y - 2.5, w + 5, h + 5, r + 2); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
function rotor(x, y, r, t, blade, bg) {
  dot(x, y, r + 2.5, OUT); dot(x, y, r, bg);
  ctx.save(); ctx.translate(x, y); ctx.rotate(t);
  ctx.fillStyle = blade;
  for (let i = 0; i < 7; i++) { ctx.rotate((Math.PI * 2) / 7); ctx.beginPath(); ctx.ellipse(r * 0.55, 0, r * 0.4, r * 0.17, 0.5, 0, 7); ctx.fill(); }
  ctx.restore();
}
function eyes(x, y, gap, r, c, hurt, angry = 1) {
  ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = r * 0.7; ctx.lineCap = "round";
  for (const s of [-1, 1]) {
    const ex = x + s * gap;
    if (hurt) { for (const q of [-1, 1]) { ctx.beginPath(); ctx.moveTo(ex - r, y - r * q); ctx.lineTo(ex + r, y + r * q); ctx.stroke(); } }
    else { ctx.beginPath(); ctx.moveTo(ex - r * 1.2, y - s * -r * 0.6 * angry - r * 0.5); ctx.lineTo(ex + r * 1.2, y + s * -r * 0.6 * angry - r * 0.5); ctx.stroke(); ctx.beginPath(); ctx.arc(ex, y + r * 0.5, r * 0.75, 0, 7); ctx.fill(); }
  }
}
function drawHead(kind, t, hurt) {
  const R = 27 * U;
  if (kind === "carter") {
    dot(0, 0, R + 4.5, OUT); dot(0, 0, R + 2.5, "#fff"); dot(0, 0, R, LOOK.carter.skin);
    if (face.complete && face.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.clip(); ctx.drawImage(face, 14, 44, 180, 180, -R, -R, R * 2, R * 2); ctx.restore(); }
  } else if (kind === "fan") {
    box(-R, -R, R * 2, R * 2, 10, "#2f3a44"); rotor(0, 0, R * 0.84, t * (hurt ? 3 : 14), "#4fd6c7", "#17323a");
    dot(0, 0, R * 0.46, "#10262c"); eyes(0, 0, R * 0.2, R * 0.1, "#fff", hurt);
  } else if (kind === "cam") {
    dot(0, 0, R + 2.5, OUT); dot(0, 0, R, "#f4efe6"); dot(R * 0.15, 0, R * 0.68, "#1d1d1f"); dot(R * 0.2, 0, R * 0.45, hurt ? "#ff5a4e" : "#ffb020"); dot(R * 0.28 + Math.sin(t * 2) * 3, 0, R * 0.2, "#1d1d1f"); dot(R * 0.05, -R * 0.25, R * 0.1, "#fff");
    if (Math.sin(t * 5) > 0) dot(-R * 0.6, -R * 0.55, R * 0.1, "#ff3b30");
  } else if (kind === "crt") {
    ctx.strokeStyle = OUT; ctx.lineWidth = 4; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(s * R * 0.6, -R * 1.65 + Math.sin(t * 6 + s) * 2); ctx.stroke(); dot(s * R * 0.6, -R * 1.65 + Math.sin(t * 6 + s) * 2, 5, "#ff5a4e"); }
    box(-R * 1.15, -R, R * 2.3, R * 1.95, 12, "#d8cdb8"); box(-R * 0.92, -R * 0.78, R * 1.84, R * 1.4, 14, "#12261c");
    eyes(0, -R * 0.15, R * 0.4, R * 0.15, "#5dff9b", hurt);
    ctx.fillStyle = "rgba(93,255,155,.09)"; for (let y = -0.7; y < 0.6; y += 0.16) ctx.fillRect(-R * 0.9, y * R, R * 1.8, R * 0.06);
  } else if (kind === "gpu") {
    box(-R * 1.35, -R * 0.75, R * 2.7, R * 1.5, 8, "#2b2d33");
    for (const s of [-1, 1]) { rotor(s * R * 0.66, 0, R * 0.52, t * 10 * s, "#6b7280", "#17181c"); dot(s * R * 0.66, 0, R * 0.2, hurt ? "#ff5a4e" : "#4c6ef5"); }
    ctx.fillStyle = `hsl(${(t * 90) % 360} 85% 60%)`; ctx.fillRect(-R * 1.2, -R * 0.7, R * 2.4, 4);
  } else {
    box(-R * 1.3, -R * 0.95, R * 2.6, R * 1.8, 8, "#15171c"); ctx.fillStyle = hurt ? "#d6384a" : "#1857d6"; ctx.fillRect(-R * 1.18, -R * 0.83, R * 2.36, R * 1.5);
    ctx.fillStyle = "#fff"; ctx.font = `700 ${R * 1.15}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(":(", 0, -R * 0.14); ctx.textBaseline = "alphabetic";
    if (Math.sin(t * 23) > 0.93) { ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(-R * 1.18, Math.sin(t * 91) * R * 0.5, R * 2.36, 6); }
  }
}

export function drawFighter(c2d, f, t, { alpha = 1 } = {}) {
  ctx = c2d;
  const r = f.rig, c = LOOK[f.kind], j = joints(r), u = U;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.translate(f.x, f.y); ctx.scale(f.face * f.size, f.size);
  // tip over around the hips, so a knocked-out fighter ends up lying on the floor
  const k = Math.min(1, Math.abs(r.rot) / (Math.PI / 2));
  ctx.translate(0, j.hip.y + k * (-j.hip.y - 17 * u * c.w)); ctx.rotate(r.rot); ctx.translate(0, -j.hip.y);
  arm(j.A1, c, c.dark); leg(j.L1, r.s1, c, c.legD);
  // torso
  const nx = j.neck.x, ny = j.neck.y, hx = j.hip.x, hy = j.hip.y, px = Math.cos(r.lean), py = Math.sin(r.lean), hw = 12 * u * c.w, sw = 16 * u * c.w;
  ctx.beginPath(); ctx.moveTo(hx - px * hw, hy - py * hw + 4 * u); ctx.lineTo(nx - px * sw, ny - py * sw + 5 * u);
  ctx.quadraticCurveTo(nx, ny - 4 * u, nx + px * sw, ny + py * sw + 5 * u); ctx.lineTo(hx + px * hw, hy + py * hw + 4 * u);
  ctx.quadraticCurveTo(hx, hy + 8 * u, hx - px * hw, hy - py * hw + 4 * u); ctx.closePath();
  ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = OUT; ctx.stroke(); ctx.fillStyle = c.top; ctx.fill();
  ctx.lineCap = "round"; line({ x: nx + px * sw * 0.55, y: ny + 10 * u }, { x: hx + px * hw * 0.6, y: hy - 4 * u }, 3 * u, c.topLit);
  leg(j.L0, r.s0, c, c.leg, "rgba(255,255,255,.35)");
  ctx.lineCap = "round"; line(j.neck, j.head, 13 * u, OUT); line(j.neck, j.head, 10 * u, c.skin);
  ctx.save(); ctx.translate(j.head.x, j.head.y); ctx.rotate(r.lean * 0.35 + r.head * 0.7);
  if (f.kind === "carter" || f.kind === "bsod") ctx.scale(f.face, 1); // photo and ":(" never mirror
  drawHead(f.kind, t, f.st === "hurt" || f.st === "fly" || f.st === "down" || f.st === "ko"); ctx.restore();
  arm(j.A0, c, c.skin);
  ctx.restore();
}
