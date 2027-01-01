// Small 3D helpers: merged coloured geometry, instanced pools and glowing particles.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

export const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;
const C = new THREE.Color(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
export function kit(parts) {
  return mergeGeometries(parts.map(([g, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], k = 1]) => {
    let q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(M4.compose(V1.set(...p), Q.setFromEuler(E.set(...r)), V2.set(...s)));
    for (const n of Object.keys(q.attributes)) if (n !== "position" && n !== "normal") q.deleteAttribute(n);
    C.set(color).multiplyScalar(k); const n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([C.r, C.g, C.b], i * 3); q.setAttribute("color", new THREE.BufferAttribute(a, 3)); return q;
  }));
}
export const rbox = (w, h, d, r = 0.04, n = 3) => new RoundedBoxGeometry(w, h, d, n, r), cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, n = 2) => new THREE.IcosahedronGeometry(r, n);
export class Pool {
  // many copies of one prop, refilled every frame
  constructor(scene, layers, cap) { this.m = layers.map(([g, m, shadow = true]) => { const i = new THREE.InstancedMesh(g, m, cap); i.castShadow = shadow; i.receiveShadow = shadow; i.frustumCulled = false; i.count = 0; scene.add(i); return i; }); this.cap = cap; this.n = 0; }
  add(mat) { if (this.n >= this.cap) return; for (const m of this.m) m.setMatrixAt(this.n, mat); this.n++; }
  flush() { for (const m of this.m) { m.count = this.n; m.instanceMatrix.needsUpdate = true; } this.n = 0; }
}

export const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
export const gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, envMapIntensity: 0.9 });
export const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.1 });
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
export const DOWN = new THREE.Vector3(0, -1, 0); // which way is down right now
export class Particles {
  constructor(scene, cap, add) {
    this.cap = cap; this.i = 0; this.d = Array.from({ length: cap }, () => ({ life: 0 })); const g = (this.g = new THREE.BufferGeometry()); this.p = new Float32Array(cap * 3); this.c = new Float32Array(cap * 4); this.s = new Float32Array(cap);
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); g.setAttribute("aC", new THREE.BufferAttribute(this.c, 4)); g.setAttribute("aS", new THREE.BufferAttribute(this.s, 1));
    this.u = { value: 800 }; this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uS: this.u }, vertexShader: `attribute vec4 aC; attribute float aS; uniform float uS; varying vec4 vC; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(420., aS * uS / max(.3, -m.z)); vC = aC; vC.a *= ${add ? "smoothstep(.4, 1.8, -m.z)" : "mix(.12, 1., smoothstep(2., 7., -m.z))"}; }`, fragmentShader: `varying vec4 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float a = ${add ? "pow(1. - r, 2.2)" : "smoothstep(1., .1, r) * (.72 + .28 * smoothstep(1., 0., length(gl_PointCoord - vec2(.4, .36)) * 2.))"}; gl_FragColor = vec4(vC.rgb, vC.a * a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); this.m.frustumCulled = false; scene.add(this.m);
  }
  emit(o) { const d = this.d[(this.i = (this.i + 1) % this.cap)]; Object.assign(d, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 6, drag: 1.2, life: 1, size: 0.3, grow: 0, a: 1, r: 0.56, gg: 0.67, b: 0.9 }, o); d.max = d.life; }
  update(dt) { for (let i = 0; i < this.cap; i++) { const d = this.d[i]; if (d.life <= 0) { this.s[i] = 0; continue; } d.life -= dt; const q = Math.exp(-d.drag * dt); d.vx = d.vx * q + DOWN.x * d.g * dt; d.vy = d.vy * q + DOWN.y * d.g * dt; d.vz = d.vz * q + DOWN.z * d.g * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; const k = Math.max(0, d.life / d.max); this.p.set([d.x, d.y, d.z], i * 3); this.c.set([d.r, d.gg, d.b, d.a * Math.min(1, k * 2.2)], i * 4); this.s[i] = d.life > 0 ? d.size + d.grow * (1 - k) : 0; } for (const n in this.g.attributes) this.g.attributes[n].needsUpdate = true; }
}
