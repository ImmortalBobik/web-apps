// Carter in 3D: his photo wrapped on to a round head, real curls, a black puffer hoodie with an RGB zip,
// white sneakers and two glowing gloves. He faces +x, his feet stand on y = 0.
import * as THREE from "three";
import { kit, rbox, ball, cyl, solid, lerp, rand } from "./kit.js";

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = v(0, 1, 0), D = v(), A = v(), B = v(), X = v();
const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
const std = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.7, ...o });

function faceTexture(done) {
  const c = document.createElement("canvas"); c.width = c.height = 1024; const g = c.getContext("2d"), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const img = new Image();
  g.fillStyle = "#8f5f45"; g.fillRect(0, 0, 1024, 1024);
  img.onload = () => {
    // sample his skin so the rest of the head matches, then feather the photo into it
    const s = document.createElement("canvas"); s.width = 198; s.height = 287; const q = s.getContext("2d", { willReadFrequently: true }); q.drawImage(img, 0, 0, 198, 287); const d = q.getImageData(118, 172, 26, 26).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += d[i + k] / (d.length / 4); const skin = `rgb(${m.map(Math.round)})`;
    const f = document.createElement("canvas"); f.width = f.height = 1024; const h = f.getContext("2d"); h.imageSmoothingQuality = "high"; const kx = 6.7, ky = 5.25, cx = 107, cy = 156; h.drawImage(img, 512 - cx * kx, 512 - cy * ky, 198 * kx, 287 * ky); h.globalCompositeOperation = "destination-in"; h.translate(512, 512); h.scale(445, 485); const r = h.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, "#000"); r.addColorStop(0.8, "#000"); r.addColorStop(1, "transparent"); h.fillStyle = r; h.fillRect(-2, -2, 4, 4);
    g.fillStyle = skin; g.fillRect(0, 0, 1024, 1024); g.drawImage(f, 0, 0); t.needsUpdate = true; done(new THREE.Color().setRGB(m[0] / 255, m[1] / 255, m[2] / 255, THREE.SRGBColorSpace));
  }; img.src = "carter.png"; return t;
}

export function makeCarter(small) {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), skinM = std("#8f5f45", { roughness: 0.55, sheen: 0.4 }), jacket = std("#1b1e29", { roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.4, sheen: 0.6 }), hood = std("#2b3042", { roughness: 0.8, sheen: 0.6 }), pants = std("#3c4f80", { roughness: 0.8, sheen: 0.4 });

  /* body: stacked puffer rings */
  root.add(body); const ring = new THREE.SphereGeometry(1, 24, 16); for (let i = 0; i < 5; i++) { const w = [0.235, 0.265, 0.285, 0.28, 0.225][i], m = mesh(ring, jacket); m.scale.set(w * 0.86, 0.105, w * 1.08); m.position.y = 0.03 + i * 0.115; body.add(m); }
  const core = mesh(new THREE.CapsuleGeometry(0.19, 0.32, 6, 16), jacket); core.position.y = 0.26; body.add(core); const hips = mesh(ring, pants); hips.scale.set(0.2, 0.16, 0.24); hips.position.y = -0.06; body.add(hips);
  const zip = new THREE.Mesh(rbox(0.014, 0.46, 0.03, 0.004, 1), new THREE.MeshBasicMaterial({ color: "#ffffff" })); zip.position.set(0.247, 0.28, 0); zip.rotation.z = 0.02; body.add(zip);
  const neck = mesh(new THREE.TorusGeometry(0.16, 0.075, 12, 24), hood); neck.rotation.x = Math.PI / 2; neck.position.set(-0.03, 0.56, 0); neck.scale.set(1.1, 1, 1.3); body.add(neck);

  /* head */
  body.add(head); head.position.y = 0.98; head.scale.setScalar(1.4); const HR = 0.33, inner = new THREE.Group(); inner.rotation.y = Math.PI / 2; head.add(inner); const sg = new THREE.SphereGeometry(HR, 48, 36), p = sg.attributes.position, uv = sg.attributes.uv; const tex = faceTexture((c) => skinM.color.copy(c));
  for (let i = 0; i < p.count; i++) { let x = p.getX(i) * 0.93, y = p.getY(i) * 1.08, z = p.getZ(i); const f = Math.max(0, z / HR); if (y < 0) x *= 1 + (y / HR) * 0.16; z += f * (Math.exp(-(x * x) / 0.0022 - (y + 0.02) ** 2 / 0.0045) * 0.04 + Math.exp(-(x * x) / 0.01 - (y + 0.27) ** 2 / 0.004) * 0.03); p.setXYZ(i, x, y, z); if (z > -0.02) uv.setXY(i, 0.5 + x / 0.632, 0.5 + y / 0.79); else uv.setXY(i, 0.002, 0.002); } sg.computeVertexNormals(); inner.add(mesh(sg, new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.58, sheen: 0.3, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.28 })));
  for (const q of [-1, 1]) { const e = mesh(ball(0.07, 3), skinM); e.scale.set(0.45, 1, 0.75); e.position.set(q * 0.305, -0.03, -0.02); inner.add(e); } const stud = mesh(ball(0.016, 2), new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 1, roughness: 0.1 })); stud.position.set(0.33, -0.095, 0.02); inner.add(stud);
  const cg = new THREE.TorusGeometry(0.04, 0.021, 5, 8), N = small ? 420 : 620, curls = new THREE.InstancedMesh(cg, std("#17100d", { roughness: 0.62, sheen: 1, sheenColor: new THREE.Color("#5b4030"), sheenRoughness: 0.4 }), N), dm = new THREE.Matrix4(), Qn = new THREE.Quaternion(), En = new THREE.Euler(); let k = 0; for (let t = 0; k < N && t < 30000; t++) { const y = rand(-0.62, 1), a = rand(0, 6.283), r = Math.sqrt(1 - y * y), x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > 0.1 && y < 0.62 - Math.abs(x) * 0.12) continue; if (z > -0.2 && y < 0.18 && Math.abs(x) > 0.5) continue; const o = 0.33 * rand(1.02, y > 0.5 ? 1.36 : 1.17); dm.compose(v(x * 0.97 * o, y * 1.07 * o, z * o), Qn.setFromEuler(En.set(rand(0, 6), rand(0, 6), rand(0, 6))), v(1, 1, 1).multiplyScalar(rand(1, 1.6))); curls.setMatrixAt(k++, dm); } curls.count = k; inner.add(curls);

  /* limbs: two bones each, solved so hands and feet land exactly where they should */
  const limb = (r1, r2, L, m, puff) => { const g = [new THREE.Group(), new THREE.Group()]; [r1, r2].forEach((r, i) => { g[i].add(mesh(new THREE.CapsuleGeometry(r * (puff ? 0.85 : 1), L * 0.92, 6, 16), m)); if (puff) for (let q = -1; q < 2; q++) { const s = mesh(ring, m); s.scale.set(r * 1.18, 0.075, r * 1.18); s.position.y = q * L * 0.32; g[i].add(s); } root.add(g[i]); }); return { g, L }; };
  const solve = (l, a, b, pole) => { D.subVectors(b, a); const d = Math.min(D.length(), l.L * 1.995), h = Math.sqrt(Math.max(0, l.L * l.L - (d * d) / 4)); D.normalize(); X.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); const kx = A.copy(a).addScaledVector(D, d / 2).addScaledVector(X, h), end = B.copy(a).addScaledVector(D, d); for (const [o, s, e] of [[l.g[0], a, kx], [l.g[1], kx, end]]) { o.position.addVectors(s, e).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(UP, X.subVectors(e, s).normalize()); } return end; };
  const legs = [limb(0.105, 0.09, 0.45, pants), limb(0.105, 0.09, 0.45, pants)], arms = [limb(0.092, 0.085, 0.36, jacket, true), limb(0.092, 0.085, 0.36, jacket, true)];
  const shoes = [0, 1].map(() => { const b = new THREE.Group(); b.add(mesh(kit([[rbox(0.42, 0.15, 0.2, 0.07), "#f4f6fb", [0.07, 0.09, 0]], [cyl(0.1, 0.115, 0.14, 20), "#f4f6fb", [-0.04, 0.17, 0]], [rbox(0.45, 0.06, 0.22, 0.025), "#ff3b30", [0.07, 0.03, 0]], [rbox(0.1, 0.05, 0.215, 0.02), "#23262e", [0.1, 0.14, 0]]]), solid)); root.add(b); return b; });
  const gloveM = std("#ff3b30", { roughness: 0.35, clearcoat: 0.7, emissive: "#ff3b30", emissiveIntensity: 0.25 }), fists = [0, 1].map(() => { const b = new THREE.Group(), m = mesh(ball(0.15, 3), gloveM); m.scale.set(1, 1.1, 0.95); b.add(m); const t = mesh(ball(0.06, 2), gloveM); t.position.set(0.11, -0.02, 0.05); b.add(t); const c = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 10, 20), zip.material); c.rotation.x = Math.PI / 2; c.position.y = 0.13; b.add(c); root.add(b); return b; });

  const S = { crouch: 0, fly: 0, cheer: 0, down: 0, look: 0, tilt: 0 }, hip = v(), sh = v(), ft = v(), hd = v(), pole = v();
  function update(dt, T, o) {
    // o: { fly 0..1, t how far through the dive, slam 0..1, cheer, down, look, tilt, power }
    const e = (n, to, r) => (S[n] = lerp(S[n], to, 1 - Math.exp(-dt * r))); e("fly", o.fly, 26); e("crouch", o.slam, o.slam > S.crouch ? 60 : 9); e("cheer", o.cheer, 9); e("down", o.down, 14); e("look", o.look, 10); e("tilt", o.tilt, 10);
    const c = S.crouch, f = S.fly, idle = (1 - f) * (1 - c), bob = Math.sin(T * 5.2) * 0.025 * idle, wind = o.fly ? Math.min(1, o.t * 1.9) : 0;
    hip.set(-0.04 - c * 0.14, 0.97 - c * 0.5 + bob + f * 0.05, 0); body.position.copy(hip); body.rotation.set(0, c * 0.35 - f * 0.35, -0.06 - c * 0.62 - f * (0.45 - wind * 0.5), "YXZ"); head.rotation.set(0, S.look, 0.04 + c * 0.5 + f * 0.05 + S.tilt, "ZYX"); body.updateMatrix();
    for (let i = 0; i < 2; i++) {
      const q = i ? 1 : -1; ft.set(0.02, 0, q * 0.2); ft.lerp(A.set(i ? -0.45 : 0.34, i ? 0.1 : 0, q * 0.3), c); ft.lerp(A.set(i ? -0.42 : 0.24, i ? 0.34 : 0.5, q * 0.24), f); if (S.down > 0.01) ft.lerp(A.set(Math.sin(T * 17 + i * 2) * 0.4, 0.3, q * 0.4), S.down);
      shoes[i].position.copy(ft); shoes[i].rotation.set(0, -q * 0.25, -(i ? c * 0.7 + f * 1.1 : f * 0.5)); solve(legs[i], sh.set(hip.x, hip.y - 0.04, hip.z + q * 0.11), hd.set(ft.x - 0.03, ft.y + 0.17, ft.z), pole.set(1, 0.1, q * 0.3)); sh.set(0, 0.44, q * 0.25).applyMatrix4(body.matrix);
      hd.set(0.22 + Math.sin(T * 5.2 + i) * 0.03, 0.98 + Math.sin(T * 5.2 + i * 2) * 0.03, q * 0.44); // ready, fists up
      hd.lerp(i ? A.set(lerp(-0.5, 0.45, wind * wind), lerp(1.95, 0.5, wind * wind), 0.35) : A.set(0.35, 1.15, -0.75), f); hd.lerp(i ? A.set(0.46, 0.13, 0.12) : A.set(-0.62, 1.2, -0.62), c);
      if (S.cheer > 0.01) hd.lerp(A.set(0.1, 2.15 + Math.sin(T * 15 + i) * 0.08, q * 0.62), S.cheer); if (S.down > 0.01) hd.lerp(A.set(Math.sin(T * 19 + i) * 0.5, 1.5 + Math.sin(T * 23 + i * 3) * 0.4, q * 0.7), S.down);
      const end = solve(arms[i], sh, hd, pole.set(-0.5, -0.8, q * 0.5)); fists[i].position.copy(end); fists[i].quaternion.copy(arms[i].g[1].quaternion).multiply(Qn.setFromAxisAngle(A.set(1, 0, 0), Math.PI)); fists[i].scale.setScalar(1 + o.power * 0.45 + (i ? f * 0.25 : 0));
    }
    zip.material.color.setHSL((T * 0.35) % 1, 1, 0.55).multiplyScalar(2.4); gloveM.emissiveIntensity = 0.25 + o.power * (2.6 + Math.sin(T * 18)); gloveM.emissive.set(o.power ? "#ffb020" : "#ff3b30"); gloveM.color.set(o.power ? "#ffc23a" : "#ff3b30");
  }
  return { root, body, head, fists, update };
}
