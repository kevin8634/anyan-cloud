// 自动生成，勿手改。来源 packages/vfx-three/src；重新生成：node packages/vfx-three/build.mjs
// @castwright/vfx-three（Apache-2.0）· 依赖 three（MIT，peer）
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/runeCircle.ts
import * as THREE from "three";

// src/rng.ts
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hash(...xs) {
  let h = 2166136261 >>> 0;
  for (const x of xs) {
    h ^= Math.floor(x * 1000003) | 0;
    h = Math.imul(h, 16777619) >>> 0;
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ h >>> 16, 2246822507) >>> 0;
  h = Math.imul(h ^ h >>> 13, 3266489909) >>> 0;
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
var clamp01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
var smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
var easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
var easeInCubic = (x) => Math.pow(clamp01(x), 3);

// src/paramSpec.ts
var paramSpec_exports = {};
__export(paramSpec_exports, {
  RADIUS: () => RADIUS,
  RADIUS_SCALE: () => RADIUS_SCALE,
  REALTIME: () => REALTIME,
  SEED: () => SEED
});
var SEED = { key: "seed", label: "随机种子", type: "int", min: 0, max: 9999, step: 1, default: null, hint: "缺省按片段序号", advanced: true };
var RADIUS = { key: "radius", label: "半径覆盖", type: "number", min: 0.5, max: 12, step: 0.1, default: null, unit: "m", hint: "缺省取技能 stats.radius" };
var RADIUS_SCALE = { key: "radiusScale", label: "半径倍率", type: "number", min: 0.1, max: 3, step: 0.05, default: 1 };
var REALTIME = { key: "realtime", label: "无视顿帧", type: "bool", default: false, advanced: true };

// src/runeCircle.ts
var OUTER = 0.92;
function glyph(g, rnd, w, h) {
  g.beginPath();
  const x0 = (rnd() - 0.5) * w * 0.2;
  g.moveTo(x0, -h / 2);
  g.lineTo(x0 + (rnd() - 0.5) * w * 0.15, h / 2);
  const k = 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < k; i++) {
    const y = (rnd() - 0.5) * h * 0.8, dir = rnd() < 0.5 ? -1 : 1;
    switch (Math.floor(rnd() * 5)) {
      case 0:
        g.moveTo(x0, y);
        g.lineTo(x0 + dir * w * 0.45, y - h * 0.3);
        break;
      case 1:
        g.moveTo(x0 - w * 0.3, y);
        g.lineTo(x0 + w * 0.3, y);
        break;
      case 2:
        g.moveTo(x0, y);
        g.lineTo(x0 + dir * w * 0.4, y);
        g.lineTo(x0 + dir * w * 0.4, y + h * 0.25);
        break;
      case 3:
        g.moveTo(x0 + dir * w * 0.42 + 2, y);
        g.arc(x0 + dir * w * 0.42, y, 2, 0, Math.PI * 2);
        break;
      default:
        g.moveTo(x0, y - h * 0.2);
        g.quadraticCurveTo(x0 + dir * w * 0.6, y, x0, y + h * 0.2);
    }
  }
  g.stroke();
}
var texCache = /* @__PURE__ */ new Map();
function runeTexture(seed, inner) {
  const key = seed * 2 + (inner ? 1 : 0);
  const hit = texCache.get(key);
  if (hit) return hit;
  const S = 1024, c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");
  const rnd = mulberry32(seed);
  const draw = (blur, lw, alpha) => {
    g.save();
    g.translate(S / 2, S / 2);
    g.filter = blur ? `blur(${blur}px)` : "none";
    g.strokeStyle = `rgba(255,255,255,${alpha})`;
    g.fillStyle = g.strokeStyle;
    g.lineCap = "round";
    g.lineJoin = "round";
    const R = S / 2 * OUTER;
    const ring = (r, w) => {
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    };
    if (!inner) {
      ring(R, lw * 1.6);
      ring(R * 0.985, lw * 0.6);
      ring(R * 0.8, lw * 1.2);
      ring(R * 0.785, lw * 0.5);
      const n = 34, r0 = R * 0.892, gh = R * 0.12, gw = 2 * Math.PI * r0 / n * 0.55;
      const r2 = mulberry32(seed + 7);
      for (let i = 0; i < n; i++) {
        g.save();
        g.rotate(i / n * Math.PI * 2);
        g.translate(0, -r0);
        g.lineWidth = lw;
        glyph(g, r2, gw, gh);
        g.restore();
      }
      g.lineWidth = lw * 0.7;
      for (let i = 0; i < 120; i++) {
        const a = i / 120 * Math.PI * 2, l = i % 5 === 0 ? 0.05 : 0.025;
        g.beginPath();
        g.moveTo(Math.cos(a) * R * 0.77, Math.sin(a) * R * 0.77);
        g.lineTo(Math.cos(a) * R * (0.77 - l), Math.sin(a) * R * (0.77 - l));
        g.stroke();
      }
      g.lineWidth = lw * 0.9;
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + rnd() * 0.3;
        g.beginPath();
        g.arc(0, 0, R * 0.66, a, a + 0.7);
        g.stroke();
      }
    } else {
      ring(R, lw * 1.2);
      ring(R * 0.74, lw);
      const n = 18, r0 = R * 0.87, gh = R * 0.17, gw = 2 * Math.PI * r0 / n * 0.5;
      const r2 = mulberry32(seed + 13);
      for (let i = 0; i < n; i++) {
        g.save();
        g.rotate(i / n * Math.PI * 2);
        g.translate(0, -r0);
        g.lineWidth = lw;
        glyph(g, r2, gw, gh);
        g.restore();
      }
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2;
        g.beginPath();
        g.arc(0, 0, R * 0.6, a, a + 1.4);
        g.stroke();
      }
    }
    g.restore();
  };
  draw(10, 7, 0.55);
  draw(3, 5, 0.6);
  draw(0, 3, 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}
function runeMat(tex) {
  return new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tex }, uColor: { value: new THREE.Color() }, uCore: { value: new THREE.Color() }, uOpacity: { value: 0 }, uHot: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D uTex; uniform vec3 uColor, uCore; uniform float uOpacity, uHot; varying vec2 vUv;
      void main(){ float a = texture2D(uTex, vUv).a; float c = clamp(pow(a, 3.0) * 0.55 * (1.0 + uHot * 0.4), 0.0, 0.8);
        vec3 col = mix(uColor, uCore, clamp(c,0.0,1.0)) * (0.5 + c * 1.5 + uHot * 0.5);
        gl_FragColor = vec4(col * a * uOpacity, 1.0); }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false
  });
}
function runeCircle() {
  let outer, inner, group;
  const mats = [];
  const geo = new THREE.PlaneGeometry(1, 1);
  return {
    create(scene, p) {
      group = new THREE.Group();
      const mo = runeMat(runeTexture(p.seed, false)), mi = runeMat(runeTexture(p.seed + 1, true));
      mats.push(mo, mi);
      outer = new THREE.Mesh(geo, mo);
      inner = new THREE.Mesh(geo, mi);
      for (const m of [outer, inner]) {
        m.rotation.x = -Math.PI / 2;
        m.renderOrder = 2;
        group.add(m);
      }
      group.position.copy(p.ctx.origin);
      scene.add(group);
    },
    update(t, p) {
      const flareAt = p.flareAt ?? 1.2;
      const on = t >= 0 && t <= p.duration;
      group.visible = on;
      if (!on) return;
      const R = p.radius;
      const rise = smooth(0, flareAt * 0.9, t);
      const flare = t >= flareAt ? Math.exp(-(t - flareAt) * 7) : 0;
      const fade = t > flareAt ? 1 - smooth(flareAt + 0.15, p.duration - 0.1, t) : 1;
      const op = (0.25 + 0.75 * rise) * fade * (0.85 + 0.15 * Math.sin(t * 31)) * (1 - 0.35 * flare);
      const s = 2 * R / OUTER * (1 + flare * 0.08 + (t > flareAt ? (t - flareAt) * 0.03 : 0));
      outer.scale.set(s, s, 1);
      inner.scale.set(s * 0.42, s * 0.42, 1);
      outer.position.y = 0.03 + rise * 0.12;
      inner.position.y = 0.05 + rise * 0.55 * (1 - smooth(flareAt - 0.1, flareAt, t));
      outer.rotation.z = t * 0.6;
      inner.rotation.z = -t * 1.4;
      for (const m of mats) {
        m.uniforms.uColor.value.copy(p.color.main);
        m.uniforms.uCore.value.copy(p.color.core);
        m.uniforms.uHot.value = flare * 0.9 + rise * 0.3;
      }
      mats[0].uniforms.uOpacity.value = op;
      mats[1].uniforms.uOpacity.value = op * clamp01(1.2 - flare) * (t < flareAt + 0.3 ? 1 : 0.6);
      p.ctx.light.value += rise * 0.6 * fade;
    },
    dispose() {
      group?.removeFromParent();
      geo.dispose();
      for (const m of mats) m.dispose();
    }
  };
}
var runeCircleMeta = {
  label: "符文环",
  track: "vfx",
  dur: 2,
  params: [
    { key: "flareAt", label: "爆亮时刻", type: "number", min: 0, max: 5, step: 0.01, default: 1.2, unit: "s", hint: "片段内局部秒；通常对齐判定" },
    RADIUS,
    RADIUS_SCALE,
    SEED,
    REALTIME
  ]
};

// src/shockwave.ts
import * as THREE3 from "three";

// src/gl.ts
import * as THREE2 from "three";
var RIBBON_VS = (
  /* glsl */
  `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
);
var RIBBON_FS = (
  /* glsl */
  `
uniform vec3 uColor; uniform vec3 uCore; uniform float uOpacity; uniform float uCoreAmt;
varying vec2 vUv;
void main() {
  float x = abs(vUv.y * 2.0 - 1.0);
  float a = pow(1.0 - x, 1.6);
  float c = pow(1.0 - x, 6.0) * uCoreAmt;
  vec3 col = mix(uColor, uCore, clamp(c, 0.0, 1.0)) * (1.0 + c * 2.0);
  gl_FragColor = vec4(col * a * uOpacity, 1.0);
}`
);
function glowMaterial(coreAmt = 1) {
  return new THREE2.ShaderMaterial({
    uniforms: { uColor: { value: new THREE2.Color() }, uCore: { value: new THREE2.Color() }, uOpacity: { value: 1 }, uCoreAmt: { value: coreAmt } },
    vertexShader: RIBBON_VS,
    fragmentShader: RIBBON_FS,
    blending: THREE2.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE2.DoubleSide,
    toneMapped: false
  });
}
var Ribbon = class {
  constructor(max, mat) {
    this.max = max;
    this.mat = mat;
    __publicField(this, "mesh");
    __publicField(this, "pos");
    __publicField(this, "geo");
    this.geo = new THREE2.BufferGeometry();
    this.pos = new Float32Array(max * 2 * 3);
    const uv = new Float32Array(max * 2 * 2);
    const idx = [];
    for (let i = 0; i < max; i++) {
      uv.set([i / (max - 1), 0, i / (max - 1), 1], i * 4);
      if (i < max - 1) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    this.geo.setAttribute("position", new THREE2.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("uv", new THREE2.BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.mesh = new THREE2.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }
  set(pts, width, cam) {
    const n = Math.min(pts.length, this.max);
    const T = new THREE2.Vector3(), V = new THREE2.Vector3(), S = new THREE2.Vector3();
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      T.subVectors(b, a).normalize();
      V.subVectors(cam, p).normalize();
      S.crossVectors(T, V).normalize().multiplyScalar(width(i / Math.max(1, n - 1)) * 0.5);
      this.pos.set([p.x - S.x, p.y - S.y, p.z - S.z, p.x + S.x, p.y + S.y, p.z + S.z], i * 6);
    }
    this.geo.setDrawRange(0, Math.max(0, n - 1) * 6);
    this.geo.attributes.position.needsUpdate = true;
    this.mesh.visible = n > 1;
  }
  hide() {
    this.mesh.visible = false;
  }
  dispose() {
    this.geo.dispose();
  }
};
function ringStrip(kind, segs = 128) {
  const n = segs + 1;
  const ang = new Float32Array(n * 2), side = new Float32Array(n * 2), pos = new Float32Array(n * 2 * 3);
  const idx = [];
  for (let i = 0; i < n; i++) {
    const a = i / segs * Math.PI * 2;
    ang[i * 2] = a;
    ang[i * 2 + 1] = a;
    side[i * 2] = 0;
    side[i * 2 + 1] = 1;
    if (i < segs) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geo = new THREE2.BufferGeometry();
  geo.setAttribute("position", new THREE2.BufferAttribute(pos, 3));
  geo.setAttribute("aAng", new THREE2.BufferAttribute(ang, 1));
  geo.setAttribute("aSide", new THREE2.BufferAttribute(side, 1));
  geo.setIndex(idx);
  const mat = new THREE2.ShaderMaterial({
    uniforms: { uR: { value: 1 }, uW: { value: 0.3 }, uH: { value: 0.5 }, uY: { value: 0.03 }, uColor: { value: new THREE2.Color() }, uCore: { value: new THREE2.Color() }, uOpacity: { value: 1 }, uSeed: { value: 0 } },
    vertexShader: (
      /* glsl */
      `
      attribute float aAng; attribute float aSide; uniform float uR, uW, uH, uY; varying float vS; varying float vA;
      void main() {
        vS = aSide; vA = aAng;
        ${kind === "flat" ? "float r = uR + (aSide - 0.5) * uW; vec3 p = vec3(cos(aAng) * r, uY, sin(aAng) * r);" : "float r = uR + aSide * uW * 0.4; vec3 p = vec3(cos(aAng) * r, uY + aSide * uH, sin(aAng) * r);"}
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`
    ),
    fragmentShader: (
      /* glsl */
      `
      uniform vec3 uColor, uCore; uniform float uOpacity, uSeed; varying float vS; varying float vA;
      float h(float x){ return fract(sin(x * 91.17 + uSeed) * 43758.5453); }
      float n1(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      void main() {
        ${kind === "flat" ? "float x = abs(vS * 2.0 - 1.0); float a = pow(1.0 - x, 2.0); float c = pow(1.0 - x, 8.0);" : "float a = pow(1.0 - vS, 1.5) * smoothstep(0.0, 0.08, vS); float c = pow(1.0 - vS, 6.0) * 0.6;"}
        float br = 0.55 + 0.45 * n1(vA * 9.0) * n1(vA * 23.0 + 3.0) * 1.6;
        vec3 col = mix(uColor, uCore, c) * (1.0 + c * 1.5);
        gl_FragColor = vec4(col * a * br * uOpacity, 1.0);
      }`
    ),
    blending: THREE2.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE2.DoubleSide,
    toneMapped: false
  });
  const mesh = new THREE2.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, mat, geo };
}
var Particles = class {
  constructor(n, additive, soft = 1) {
    this.n = n;
    __publicField(this, "points");
    __publicField(this, "pos");
    __publicField(this, "size");
    __publicField(this, "alpha");
    __publicField(this, "col");
    __publicField(this, "geo");
    __publicField(this, "mat");
    this.geo = new THREE2.BufferGeometry();
    this.pos = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.col = new Float32Array(n * 3);
    this.geo.setAttribute("position", new THREE2.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("aSize", new THREE2.BufferAttribute(this.size, 1));
    this.geo.setAttribute("aAlpha", new THREE2.BufferAttribute(this.alpha, 1));
    this.geo.setAttribute("aCol", new THREE2.BufferAttribute(this.col, 3));
    this.mat = new THREE2.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uSoft: { value: soft } },
      vertexShader: (
        /* glsl */
        `
        attribute float aSize; attribute float aAlpha; attribute vec3 aCol; uniform float uScale; varying float vA; varying vec3 vC;
        void main() { vA = aAlpha; vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.0, aSize * uScale / -mv.z); gl_Position = projectionMatrix * mv; }`
      ),
      fragmentShader: (
        /* glsl */
        `
        uniform float uSoft; varying float vA; varying vec3 vC;
        void main() { vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard; float a = pow(1.0 - r, uSoft) * vA;
          ${additive ? "gl_FragColor = vec4(vC * a, 1.0);" : "gl_FragColor = vec4(vC, a);"} }`
      ),
      blending: additive ? THREE2.AdditiveBlending : THREE2.NormalBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: !additive
    });
    this.points = new THREE2.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }
  commit() {
    for (const k of ["position", "aSize", "aAlpha", "aCol"]) this.geo.attributes[k].needsUpdate = true;
  }
  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
};

// src/shockwave.ts
var DUST = 320;
function shockwave() {
  let r1, r2, wall, dust, group;
  return {
    create(scene, p) {
      group = new THREE3.Group();
      group.position.copy(p.ctx.origin);
      r1 = ringStrip("flat");
      r2 = ringStrip("flat");
      wall = ringStrip("wall");
      dust = new Particles(DUST, false, 1.4);
      group.add(r1.mesh, r2.mesh, wall.mesh, dust.points);
      dust.points.renderOrder = 3;
      scene.add(group);
    },
    update(t, p) {
      const on = t >= 0 && t <= p.duration;
      group.visible = on;
      if (!on) return;
      const R = p.radius, c = p.color;
      const e1 = easeOutCubic(t / 0.32), e2 = easeOutCubic((t - 0.06) / 0.55);
      const set = (m, r, w, op, seed) => {
        m.uniforms.uR.value = r;
        m.uniforms.uW.value = w;
        m.uniforms.uOpacity.value = op;
        m.uniforms.uSeed.value = seed;
        m.uniforms.uColor.value.copy(c.main);
        m.uniforms.uCore.value.copy(c.core);
      };
      set(r1.mat, Math.max(0.05, R * 1.05 * e1), 0.25 + 0.9 * (1 - e1), 1.4 * (1 - smooth(0.15, 0.5, t)), p.seed);
      set(r2.mat, Math.max(0.05, R * 0.85 * e2), 0.12 + 0.4 * (1 - e2), 1.3 * (t > 0.06 ? 1 - smooth(0.2, 0.7, t) : 0), p.seed + 5);
      set(wall.mat, Math.max(0.05, R * 1.02 * e1), 0.6, 0.6 * (1 - smooth(0.05, 0.42, t)), p.seed + 9);
      wall.mat.uniforms.uH.value = 0.35 + R * 0.12 * (1 - e1);
      wall.mat.uniforms.uY.value = 0;
      for (let i = 0; i < DUST; i++) {
        const a = hash(i, p.seed) * Math.PI * 2, d0 = 0.2 + hash(i, 2) * 0.4;
        const dEnd = R * (0.75 + hash(i, 3) * 0.55);
        const delay = hash(i, 4) * 0.12, life = 0.7 + hash(i, 5) * 0.5;
        const k = clamp01((t - delay) / life);
        const ek = easeOutCubic(k * 1.3);
        const r = d0 + (dEnd - d0) * ek;
        const y = 0.1 + (0.2 + hash(i, 6) * 1.3) * ek * (1 - 0.3 * k) + 0.4 * k * k;
        dust.pos[i * 3] = Math.cos(a) * r;
        dust.pos[i * 3 + 1] = y;
        dust.pos[i * 3 + 2] = Math.sin(a) * r;
        dust.size[i] = (0.35 + hash(i, 7) * 0.7) * (0.6 + k * 1.8) * (0.7 + R * 0.08);
        dust.alpha[i] = t < delay ? 0 : 0.42 * Math.min(1, k * 8) * (1 - k) * (1 - k);
        const lit = Math.exp(-k * 5) * 0.3;
        dust.col[i * 3] = c.dust.r + c.main.r * lit;
        dust.col[i * 3 + 1] = c.dust.g + c.main.g * lit;
        dust.col[i * 3 + 2] = c.dust.b + c.main.b * lit;
      }
      dust.commit();
      p.ctx.light.value += 3 * Math.exp(-t * 6);
    },
    dispose() {
      group?.removeFromParent();
      for (const r of [r1, r2, wall]) {
        r?.geo.dispose();
        r?.mat.dispose();
      }
      dust?.dispose();
    }
  };
}
var shockwaveMeta = {
  label: "冲击波",
  track: "vfx",
  dur: 1,
  params: [RADIUS, RADIUS_SCALE, SEED, REALTIME]
};

// src/groundCrack.ts
import * as THREE4 from "three";
var FS = (
  /* glsl */
  `
uniform float uR, uSize, uReveal, uHot, uFade, uSeed, uMode;
uniform vec3 uEmber, uCore, uMain;
varying vec2 vUv;
float h1(float x){ return fract(sin(x * 127.1 + uSeed * 1.37) * 43758.5453); }
vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p + uSeed) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = h2(i).x, b = h2(i + vec2(1.0, 0.0)).x, c = h2(i + vec2(0.0, 1.0)).x, d = h2(i + vec2(1.0, 1.0)).x;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
float angd(float a, float w){ return abs(mod(a - w + 3.14159, 6.28318) - 3.14159); }
float sgn(float a, float w){ return mod(a - w + 3.14159, 6.28318) - 3.14159; }
float pl(float x, float s){ float i = floor(x), f = fract(x); return mix(h1(i * 7.13 + s), h1((i + 1.0) * 7.13 + s), f) - 0.5; }
float zz(float r, float s){ return pl(r * 2.6, s) * 0.42 + pl(r * 7.0, s + 3.3) * 0.12; }
float crackDist(vec2 p){
  float r = length(p), a = atan(p.y, p.x);
  float d = 1e3;
  for (int i = 0; i < 11; i++) {
    float fi = float(i);
    float base = fi * 6.28318 / 11.0 + (h1(fi) - 0.5) * 0.45;
    float len = uR * (0.72 + 0.55 * h1(fi + 7.0));
    float lat = r * sgn(a, base) - zz(r, fi * 11.0) * min(1.0, r);
    d = min(d, abs(lat) + max(0.0, r - len) * 3.0 + step(1.2, abs(sgn(a, base))) * 10.0);
    float br = uR * (0.22 + 0.4 * h1(fi + 3.0));
    float sd = h1(fi + 5.0) > 0.5 ? 1.0 : -1.0;
    float latb = lat - sd * (0.15 + 0.55 * max(0.0, r - br)) * step(br, r);
    float db = abs(latb - zz(r, fi * 13.0 + 50.0) * 0.6) + max(0.0, br - r) * 10.0 + max(0.0, r - br - uR * 0.45) * 3.0 + step(1.2, abs(sgn(a, base))) * 10.0;
    d = min(d, db * 1.25);
  }
  vec2 q = p / 0.8; vec2 ip = floor(q), fp = fract(q); float f1 = 8.0, f2 = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)); vec2 rr = g + h2(ip + g) - fp; float dd = dot(rr, rr);
    if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
  }
  float edge = (sqrt(f2) - sqrt(f1)) * 0.4 + 0.012;
  d = min(d, edge + (1.0 - smoothstep(uR * 0.7, uR * 0.25, r)) * 10.0);
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float rr = uR * (0.48 + 0.34 * fk) + 0.12 * sin(a * 5.0 + fk * 2.0);
    float m = step(0.5, vn(vec2(a * 2.2 + fk * 10.0, fk * 3.0)));
    d = min(d, abs(r - rr) * 1.2 + (1.0 - m) * 10.0);
  }
  return d;
}
void main(){
  vec2 p = (vUv * 2.0 - 1.0) * uSize;
  float r = length(p);
  if (r > uSize) discard;
  float rev = smoothstep(uReveal * uR + 0.05, uReveal * uR - 0.5, r);
  float d = crackDist(p);
  float wdt = 0.022 + 0.045 * (1.0 - clamp(r / uR, 0.0, 1.0));
  float g = exp(-d / wdt) * rev;
  float crater = exp(-r / 0.45) * rev;
  if (uMode < 0.5) {
    float halo = exp(-d / (wdt * 5.0)) * rev * 0.18;
    float flick = 0.85 + 0.15 * vn(p * 3.0 + uHot * 5.0);
    // 裂纹：橙色熔光（热芯偏橙黄，不混元素白，避免与中心紫光叠成粉白）；中心坑：元素主色 + 核心白 = 紫白
    vec3 hotc = vec3(1.0, 0.66, 0.3);
    // 中心约 1 m 内压低裂纹（裂纹在中心汇聚，橙光叠紫光会读成粉白），换成紫白坑光
    float core = exp(-r / 0.85) * rev;
    float inner = clamp(core * 1.1, 0.0, 0.85);
    vec3 crack = (uEmber * (g * 1.3 + halo) * (0.3 + uHot * 0.8) * flick + hotc * pow(g, 4.0) * uHot * 1.0) * (1.0 - inner);
    vec3 pit = mix(uMain, uCore, 0.4) * (crater * (0.1 + uHot * 0.35) + core * (0.04 + uHot * 0.12));
    vec3 col = crack + pit;
    gl_FragColor = vec4(col * uFade, 1.0);
  } else {
    float a = clamp(smoothstep(uR * 1.05, 0.0, r) * 0.6 * rev + smoothstep(wdt * 7.0, 0.0, d) * 0.6 * rev, 0.0, 0.88);
    gl_FragColor = vec4(0.015, 0.012, 0.016, a * uFade);
  }
}`
);
var VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
var SLABS = 9;
var ROCKS = 70;
function groundCrack() {
  let group, glow, scorch, slabs, rocks;
  const geo = new THREE4.PlaneGeometry(1, 1);
  const mats = [];
  let rockMat, slabGeo, rockGeo;
  const m4 = new THREE4.Matrix4(), q = new THREE4.Quaternion(), e = new THREE4.Euler(), v = new THREE4.Vector3(), s = new THREE4.Vector3();
  const mk = (mode) => new THREE4.ShaderMaterial({
    uniforms: { uR: { value: 4 }, uSize: { value: 5 }, uReveal: { value: 0 }, uHot: { value: 1 }, uFade: { value: 1 }, uSeed: { value: 0 }, uMode: { value: mode }, uEmber: { value: new THREE4.Color() }, uCore: { value: new THREE4.Color() }, uMain: { value: new THREE4.Color() } },
    vertexShader: VS,
    fragmentShader: FS,
    transparent: true,
    depthWrite: false,
    toneMapped: mode > 0.5,
    blending: mode < 0.5 ? THREE4.AdditiveBlending : THREE4.NormalBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  return {
    create(scene, p) {
      group = new THREE4.Group();
      group.position.copy(p.ctx.origin);
      const ms = mk(1), mg = mk(0);
      mats.push(ms, mg);
      scorch = new THREE4.Mesh(geo, ms);
      glow = new THREE4.Mesh(geo, mg);
      for (const m of [scorch, glow]) {
        m.rotation.x = -Math.PI / 2;
        group.add(m);
      }
      scorch.position.y = 0.012;
      glow.position.y = 0.02;
      scorch.renderOrder = 1;
      glow.renderOrder = 2;
      rockMat = new THREE4.MeshStandardMaterial({ color: 4867399, roughness: 0.95, metalness: 0, flatShading: true, emissive: new THREE4.Color(0) });
      slabGeo = new THREE4.BoxGeometry(1, 1, 1);
      rockGeo = new THREE4.DodecahedronGeometry(1, 0);
      slabs = new THREE4.InstancedMesh(slabGeo, rockMat, SLABS);
      rocks = new THREE4.InstancedMesh(rockGeo, rockMat, ROCKS);
      slabs.frustumCulled = rocks.frustumCulled = false;
      group.add(slabs, rocks);
      scene.add(group);
    },
    update(t, p) {
      const on = t >= 0 && t <= p.duration;
      group.visible = on;
      if (!on) return;
      const R = p.radius, c = p.color, D = p.duration;
      const reveal = 0.3 + 0.85 * easeOutCubic(t / 0.14);
      const hot = 0.25 + 1.6 * Math.exp(-t * 3.2);
      const fade = 1 - smooth(D - 0.35, D, t);
      for (const m of mats) {
        const u = m.uniforms;
        u.uR.value = R;
        u.uSize.value = R * 1.4 + 0.5;
        u.uReveal.value = reveal;
        u.uHot.value = hot;
        u.uFade.value = fade;
        u.uSeed.value = p.seed % 97;
        u.uEmber.value.copy(c.ember);
        u.uCore.value.copy(c.core);
        u.uMain.value.copy(c.main);
      }
      const sz = (R * 1.4 + 0.5) * 2;
      scorch.scale.set(sz, sz, 1);
      glow.scale.set(sz, sz, 1);
      rockMat.emissive.copy(c.ember).multiplyScalar(0.06 * hot);
      const sink = smooth(D - 0.3, D, t) * 0.5;
      const hr = p.ctx.hero?.root, cam = p.ctx.camera.position, O = p.ctx.origin;
      const aHero = Math.atan2((hr ? hr.z : 0.05) - O.z, (hr ? hr.x : -0.6) - O.x), aCam = Math.atan2(cam.z - O.z, cam.x - O.x);
      const near = (a, b, w) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < w;
      for (let i = 0; i < SLABS; i++) {
        const a = i / SLABS * Math.PI * 2 + hash(i, p.seed) * 0.4, d = R * (0.22 + hash(i, 1) * 0.42);
        if (near(a, aHero, 0.75)) {
          slabs.setMatrixAt(i, m4.makeScale(0, 0, 0));
          continue;
        }
        const pop = easeOutCubic((t - hash(i, 2) * 0.05) / 0.12);
        const tilt = (0.25 + hash(i, 3) * 0.45) * pop * (1 + 0.25 * Math.exp(-t * 10) * Math.sin(t * 40));
        v.set(Math.cos(a) * d, -0.05 + 0.12 * pop - sink, Math.sin(a) * d);
        e.set(Math.sin(a) * tilt, a + hash(i, 4), -Math.cos(a) * tilt);
        s.set(0.5 + hash(i, 5) * 0.45, 0.14, 0.4 + hash(i, 6) * 0.4).multiplyScalar(0.7 + R * 0.08);
        slabs.setMatrixAt(i, m4.compose(v, q.setFromEuler(e), s));
      }
      for (let i = 0; i < ROCKS; i++) {
        const a = hash(i, p.seed, 9) * Math.PI * 2;
        const vh = (1.5 + hash(i, 10) * 5.5) * (0.6 + R * 0.1), vy = 3 + hash(i, 11) * 6.5, g = 16;
        const size = 0.04 + Math.pow(hash(i, 12), 2) * 0.2;
        const tl = Math.max(0, t - hash(i, 13) * 0.04);
        const tLand = 2 * vy / g;
        const tt = Math.min(tl, tLand);
        const roll = Math.max(0, tl - tLand);
        const dist = 0.3 + vh * tt + vh * 0.15 * (1 - Math.exp(-roll * 6));
        const y = Math.max(size * 0.6, vy * tt - 0.5 * g * tt * tt + size * 0.6) - sink * 0.6;
        v.set(Math.cos(a) * dist, y, Math.sin(a) * dist);
        e.set(tt * hash(i, 14) * 20, tt * hash(i, 15) * 20, 0);
        s.setScalar(t < 0.01 || near(a, aHero, 0.6) || near(a, aCam, 0.55) ? 1e-4 : size);
        rocks.setMatrixAt(i, m4.compose(v, q.setFromEuler(e), s));
      }
      slabs.instanceMatrix.needsUpdate = true;
      rocks.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      group?.removeFromParent();
      geo.dispose();
      for (const m of mats) m.dispose();
      rockMat?.dispose();
      slabGeo?.dispose();
      rockGeo?.dispose();
    }
  };
}
var groundCrackMeta = {
  label: "裂地",
  track: "vfx",
  dur: 1.2,
  params: [RADIUS, RADIUS_SCALE, SEED, REALTIME]
};

// src/lightningChain.ts
import * as THREE5 from "three";
var MAXPTS = 72;
function boltPath(a, b, rnd, rough, depth = 5) {
  let pts = [a.clone(), b.clone()];
  let amp = a.distanceTo(b) * rough;
  const dir = new THREE5.Vector3().subVectors(b, a).normalize();
  const n1 = new THREE5.Vector3(0, 1, 0).cross(dir);
  if (n1.lengthSq() < 1e-4) n1.set(1, 0, 0);
  n1.normalize();
  const n2 = new THREE5.Vector3().crossVectors(dir, n1).normalize();
  for (let d = 0; d < depth; d++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const m = pts[i].clone().lerp(pts[i + 1], 0.5);
      m.addScaledVector(n1, (rnd() - 0.5) * amp).addScaledVector(n2, (rnd() - 0.5) * amp);
      out.push(m, pts[i + 1]);
    }
    pts = out;
    amp *= 0.52;
  }
  return pts;
}
function lightningChain() {
  const glowM = glowMaterial(0), coreM = glowMaterial(1);
  const pool = [];
  let group, sparks, used = 0;
  const SP = 160;
  const draw = (pts, w, cam) => {
    if (used >= pool.length) return;
    const r = pool[used++];
    const taper = (k) => w * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, k * 1.05 + 0.02)) ** 0.3);
    r.glow.set(pts, (k) => taper(k) * 5, cam);
    r.core.set(pts, taper, cam);
  };
  return {
    create(scene, _p) {
      group = new THREE5.Group();
      for (let i = 0; i < 28; i++) {
        const g = new Ribbon(MAXPTS, glowM), c = new Ribbon(MAXPTS, coreM);
        g.mesh.renderOrder = 5;
        c.mesh.renderOrder = 6;
        group.add(g.mesh, c.mesh);
        pool.push({ glow: g, core: c });
      }
      sparks = new Particles(SP, true, 2);
      group.add(sparks.points);
      scene.add(group);
    },
    update(t, p) {
      used = 0;
      const on = t >= 0 && t <= p.duration;
      group.visible = on;
      for (const r of pool) {
        r.glow.hide();
        r.core.hide();
      }
      if (!on) return;
      const cam = p.ctx.camera.position, c = p.color, D = p.duration;
      glowM.uniforms.uColor.value.copy(c.main);
      glowM.uniforms.uCore.value.copy(c.main);
      coreM.uniforms.uColor.value.copy(c.core).lerp(c.main, 0.25);
      coreM.uniforms.uCore.value.copy(c.core);
      const step = Math.floor(t * 24);
      const mode = p.mode ?? "chain";
      const O = p.ctx.origin;
      for (let i = 0; i < SP; i++) sparks.alpha[i] = 0;
      if (mode === "strike") {
        const k = 1 - smooth(0, D, t);
        const vis = hash(step, p.seed, 1) > 0.18 || t < 0.06;
        glowM.uniforms.uOpacity.value = 0.22 * k;
        coreM.uniforms.uOpacity.value = 1.3 * k;
        if (vis) {
          const rnd = mulberry32(p.seed * 131 + step);
          const top = new THREE5.Vector3(O.x - 2 + rnd() * 1.5, 26, O.z - 4);
          const main = boltPath(top, O.clone().setY(0.05), rnd, 0.22, 6);
          draw(main, 0.16 * (0.6 + 0.4 * k), cam);
          for (let b = 0; b < 5; b++) {
            const at = main[Math.floor((0.25 + rnd() * 0.6) * main.length)];
            const end = at.clone().add(new THREE5.Vector3((rnd() - 0.5) * 6, -2 - rnd() * 5, (rnd() - 0.5) * 6));
            if (end.y < 0.1) end.y = 0.1;
            draw(boltPath(at, end, rnd, 0.3, 4), 0.05, cam);
          }
          for (let b = 0; b < 4; b++) {
            const a = rnd() * Math.PI * 2, l = p.radius * (0.4 + rnd() * 0.5);
            draw(boltPath(O.clone().setY(0.08), O.clone().add(new THREE5.Vector3(Math.cos(a) * l, 0.08, Math.sin(a) * l)), rnd, 0.25, 4), 0.045, cam);
          }
        }
        p.ctx.light.value += 5 * k * (vis ? 1 : 0.4);
        return;
      }
      const src = O.clone().add(new THREE5.Vector3(0, 1, 0));
      const tg = p.ctx.targets;
      const fade = 1 - smooth(D - 0.35, D, t);
      glowM.uniforms.uOpacity.value = 0.35 * fade;
      coreM.uniforms.uOpacity.value = 1.4 * fade;
      let si = 0;
      const legs = [];
      tg.forEach((q, i) => legs.push([src, q, i * 0.09, i]));
      for (let i = 0; i < tg.length - 1; i++) legs.push([tg[i], tg[i + 1], 0.32 + i * 0.1, i + 1]);
      legs.forEach(([a, b, t0, ti], li) => {
        if (t < t0) return;
        const age = t - t0;
        const vis = age < 0.05 || hash(step, li, p.seed) > 0.3;
        if (vis) {
          const rnd = mulberry32(p.seed * 977 + step * 31 + li);
          const pts = boltPath(a, b, rnd, li < tg.length ? 0.2 : 0.28, 5);
          draw(pts, li < tg.length ? 0.07 : 0.045, cam);
          for (let f = 0; f < 2; f++) {
            const at = pts[Math.floor((0.2 + rnd() * 0.6) * pts.length)];
            const end = at.clone().add(new THREE5.Vector3((rnd() - 0.5) * 2.2, (rnd() - 0.6) * 1.6, (rnd() - 0.5) * 2.2));
            if (end.y < 0.05) end.y = 0.05;
            draw(boltPath(at, end, rnd, 0.35, 3), 0.025, cam);
          }
        }
        const hitK = Math.exp(-age * 5) * fade * (vis ? 1 : 0.6);
        p.ctx.targetGlow[ti] = Math.max(p.ctx.targetGlow[ti] ?? 0, hitK);
        if (li < tg.length) for (let j = 0; j < SP / tg.length && si < SP; j++, si++) {
          const life = (age * 1.6 + hash(j, li, 3)) % 1;
          const sa = hash(j, li, 4) * Math.PI * 2, sv = 1.5 + hash(j, li, 5) * 2.5;
          sparks.pos[si * 3] = b.x + Math.cos(sa) * sv * life * 0.6;
          sparks.pos[si * 3 + 1] = b.y + (hash(j, li, 6) - 0.2) * sv * life * 0.8 - life * life * 1.2;
          sparks.pos[si * 3 + 2] = b.z + Math.sin(sa) * sv * life * 0.6;
          sparks.size[si] = 0.05 + hash(j, li, 7) * 0.05;
          sparks.alpha[si] = (1 - life) * fade * 1.6;
          sparks.col[si * 3] = c.core.r;
          sparks.col[si * 3 + 1] = c.core.g;
          sparks.col[si * 3 + 2] = c.core.b;
        }
      });
      sparks.commit();
      p.ctx.light.value += 2.5 * fade * (hash(step, 77) > 0.4 ? 1 : 0.5);
    },
    dispose() {
      group?.removeFromParent();
      for (const r of pool) {
        r.glow.dispose();
        r.core.dispose();
      }
      glowM.dispose();
      coreM.dispose();
      sparks?.dispose();
    }
  };
}
var lightningChainMeta = {
  label: "闪电链",
  track: "vfx",
  dur: 0.9,
  params: [
    { key: "mode", label: "模式", type: "enum", options: [{ value: "chain", label: "连锁（跳木桩）" }, { value: "strike", label: "天降主雷" }], default: "chain" },
    RADIUS,
    SEED,
    REALTIME
  ]
};

// src/cameraShake.ts
function cameraShake() {
  return {
    create() {
    },
    update(t, p) {
      if (t < 0 || t > p.duration) return;
      const amp = (p.amp ?? 0.35) * Math.exp(-t * (5 / Math.max(0.1, p.duration))) * (1 - t / p.duration);
      const f = (p.freq ?? 1) * 6.2831;
      const s = p.ctx.shake;
      s.x += amp * (Math.sin(t * f * 9.1 + 1.3) * 0.6 + Math.sin(t * f * 23.7) * 0.4);
      s.y += amp * (Math.sin(t * f * 11.3 + 0.4) * 0.7 + Math.sin(t * f * 27.1 + 2) * 0.3);
      s.z += amp * 0.5 * Math.sin(t * f * 13.9 + 2.2);
    },
    dispose() {
    }
  };
}
var cameraShakeMeta = {
  label: "震屏",
  track: "camera",
  dur: 0.4,
  params: [
    { key: "amp", label: "幅度", type: "number", min: 0, max: 1, step: 0.01, default: 0.35, unit: "m" },
    { key: "freq", label: "频率倍率", type: "number", min: 0.2, max: 3, step: 0.05, default: 1 }
  ]
};

// src/hitFlash.ts
function hitFlash() {
  return {
    create() {
    },
    update(t, p) {
      if (t < 0 || t > p.duration) return;
      const frame = p.frame ?? 1 / 60;
      if (t < frame) p.ctx.flash.value = Math.max(p.ctx.flash.value, p.strength ?? 0.5);
      p.ctx.bloom.value += (p.bloom ?? 0.15) * Math.exp(-t * 14);
    },
    dispose() {
    }
  };
}
var hitFlashMeta = {
  label: "判定闪光",
  track: "camera",
  dur: 0.2,
  params: [
    { key: "strength", label: "闪白强度", type: "number", min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: "frame", label: "闪白时长", type: "number", min: 0, max: 0.1, step: 1e-3, default: 0.017, unit: "s", hint: "1 帧 = 0.017" },
    { key: "bloom", label: "泛光尖峰", type: "number", min: 0, max: 1, step: 0.01, default: 0.15 }
  ]
};

// src/chargeIn.ts
import * as THREE6 from "three";
var N = 220;
function chargeIn() {
  let ps;
  return {
    create(scene) {
      ps = new Particles(N, true, 1.6);
      ps.points.renderOrder = 4;
      scene.add(ps.points);
    },
    update(t, p) {
      const on = t >= 0 && t <= p.duration;
      ps.points.visible = on;
      if (!on) return;
      const O = p.ctx.origin, R = p.radius, c = p.color, D = p.duration;
      const to = new THREE6.Vector3(O.x - 0.45, p.to ?? 2.2, O.z);
      const ramp = smooth(0, D * 0.5, t) * (1 - smooth(D - 0.08, D, t));
      for (let i = 0; i < N; i++) {
        const period = 0.45 + hash(i, 1) * 0.35;
        const life = (t / period + hash(i, 2)) % 1;
        const a0 = hash(i, 3) * Math.PI * 2, r0 = R * (0.7 + hash(i, 4) * 0.7), y0 = 0.1 + hash(i, 5) * 1.6;
        const k = life * life;
        const a = a0 + k * 2.2;
        const r = r0 * (1 - k);
        ps.pos[i * 3] = to.x + Math.cos(a) * r;
        ps.pos[i * 3 + 1] = y0 + (to.y - y0) * k;
        ps.pos[i * 3 + 2] = to.z + Math.sin(a) * r;
        ps.size[i] = (0.05 + hash(i, 6) * 0.08) * (0.5 + k);
        ps.alpha[i] = ramp * Math.sin(Math.PI * life) * 1.4;
        const w = k * k;
        ps.col[i * 3] = c.main.r + (c.core.r - c.main.r) * w;
        ps.col[i * 3 + 1] = c.main.g + (c.core.g - c.main.g) * w;
        ps.col[i * 3 + 2] = c.main.b + (c.core.b - c.main.b) * w;
      }
      ps.commit();
      p.ctx.light.value += ramp * 3.5;
    },
    dispose() {
      ps?.points.removeFromParent();
      ps?.dispose();
    }
  };
}
var chargeInMeta = {
  label: "蓄力吸入",
  track: "vfx",
  dur: 0.85,
  params: [
    { key: "to", label: "吸入点高度", type: "number", min: 0, max: 4, step: 0.05, default: 2.2, unit: "m" },
    RADIUS,
    RADIUS_SCALE,
    REALTIME
  ]
};

// src/embers.ts
var N2 = 360;
function embers() {
  let ps;
  return {
    create(scene) {
      ps = new Particles(N2, true, 1.5);
      ps.points.renderOrder = 4;
      scene.add(ps.points);
    },
    update(t, p) {
      const on = t >= 0 && t <= p.duration;
      ps.points.visible = on;
      if (!on) return;
      const at = typeof p.at === "number" ? p.ctx.targets[p.at] : void 0;
      const O = at ? at.clone().setY(0) : p.ctx.origin, R = p.radius, c = p.color, D = p.duration;
      const fade = 1 - smooth(D - 0.3, D, t);
      for (let i = 0; i < N2; i++) {
        const a = hash(i, p.seed, 1) * Math.PI * 2;
        const fast = i < N2 * 0.45;
        let x, y, z, al, sz;
        if (fast) {
          const vh = (2 + hash(i, 2) * 7) * (0.6 + R * 0.1), vy = 4 + hash(i, 3) * 9;
          const life = 0.35 + hash(i, 4) * 0.5, k = t / life;
          const dr = (1 - Math.exp(-t * 3)) / 3;
          x = Math.cos(a) * (0.2 + vh * dr);
          z = Math.sin(a) * (0.2 + vh * dr);
          y = Math.max(0.03, vy * dr - 4.5 * t * t);
          al = k < 1 ? (1 - k) * 2.2 : 0;
          sz = 0.04 + hash(i, 5) * 0.06;
        } else {
          const r0 = Math.sqrt(hash(i, 6)) * R * 1.1, y0 = 1.5 + hash(i, 7) * 3.5;
          const sp = 0.5 + hash(i, 8) * 0.8, delay = hash(i, 9) * 0.3;
          const tt = Math.max(0, t - delay);
          x = Math.cos(a) * r0 + Math.sin(tt * 2 + i) * 0.25;
          z = Math.sin(a) * r0 + Math.cos(tt * 1.7 + i) * 0.25;
          y = Math.max(0.03, y0 - sp * tt);
          al = (t > delay ? Math.min(1, tt * 4) : 0) * (0.5 + 0.5 * Math.sin(tt * (6 + hash(i, 10) * 8) + i)) * fade * 1.2;
          sz = 0.03 + hash(i, 11) * 0.05;
        }
        ps.pos[i * 3] = O.x + x;
        ps.pos[i * 3 + 1] = O.y + y;
        ps.pos[i * 3 + 2] = O.z + z;
        ps.size[i] = sz;
        ps.alpha[i] = al;
        const hot = fast ? 0.6 : 0.15;
        ps.col[i * 3] = c.ember.r + (1 - c.ember.r) * hot;
        ps.col[i * 3 + 1] = c.ember.g + (0.8 - c.ember.g) * hot;
        ps.col[i * 3 + 2] = c.ember.b + (0.5 - c.ember.b) * hot;
      }
      ps.commit();
    },
    dispose() {
      ps?.points.removeFromParent();
      ps?.dispose();
    }
  };
}
var embersMeta = {
  label: "火星余烬",
  track: "vfx",
  dur: 1.2,
  params: [
    { key: "at", label: "迸发位置", type: "enum", options: [{ value: null, label: "技能中心" }, { value: 0, label: "木桩 0（正前）" }, { value: 1, label: "木桩 1（左前）" }, { value: 2, label: "木桩 2（右前）" }], default: null },
    RADIUS,
    RADIUS_SCALE,
    SEED,
    REALTIME
  ]
};

// src/slashTrail.ts
import * as THREE7 from "three";
var PRESET = (p) => p;
var SLASH_PRESETS = {
  realistic: PRESET({
    label: "写实",
    ink: false,
    body: "#6f9cff",
    core: "#f2f6ff",
    rim: "#ffffff",
    rimAmt: 0,
    halo: 0,
    speck: "#ffffff",
    speckAmt: 0,
    char: 0,
    spark: "#ff9a3c",
    sparkHot: "#ffd27a",
    sparkFrac: 0.65,
    mote: "#9fbcff",
    moteFrac: 0.15,
    drop: "#2a2220",
    dropFrac: 0.15,
    flake: "#000000",
    flare: "#ffc878",
    width: 0.8,
    trail: 0.72,
    particles: 900,
    layers: 3
  }),
  ink: PRESET({
    label: "水墨",
    ink: true,
    body: "#0b0a09",
    core: "#efe4cc",
    rim: "#e6d7b8",
    rimAmt: 0.7,
    halo: 0.4,
    speck: "#efe4cc",
    speckAmt: 0.25,
    char: 0,
    spark: "#e6d7b8",
    sparkHot: "#fff8ea",
    sparkFrac: 0.08,
    mote: "#d9cbb0",
    moteFrac: 0.17,
    drop: "#0a0908",
    dropFrac: 0.75,
    flake: "#000000",
    flare: "#f3ead6",
    width: 0.8,
    trail: 0.8,
    particles: 900,
    layers: 2
  }),
  ink_ember: PRESET({
    label: "墨烬",
    ink: true,
    body: "#0c0907",
    core: "#ffe3a6",
    rim: "#ff9a2a",
    rimAmt: 1.2,
    halo: 0.3,
    speck: "#ffc861",
    speckAmt: 0.6,
    char: 0,
    spark: "#ff8a1c",
    sparkHot: "#ffe7a8",
    sparkFrac: 0.35,
    mote: "#ffb347",
    moteFrac: 0.3,
    drop: "#0b0908",
    dropFrac: 0.35,
    flake: "#000000",
    flare: "#ffd890",
    width: 0.8,
    trail: 0.8,
    particles: 1e3,
    layers: 2
  }),
  ink_ghost: PRESET({
    label: "墨魂",
    ink: true,
    body: "#07090d",
    core: "#e6f2ff",
    rim: "#5aa2ff",
    rimAmt: 1.1,
    halo: 0.3,
    speck: "#9fd0ff",
    speckAmt: 0.5,
    char: 0,
    spark: "#4f8fff",
    sparkHot: "#9fd0ff",
    sparkFrac: 0.2,
    mote: "#6aa8ff",
    moteFrac: 0.4,
    drop: "#06080c",
    dropFrac: 0.4,
    flake: "#000000",
    flare: "#7fb4ff",
    width: 0.8,
    trail: 0.85,
    particles: 1e3,
    layers: 2
  }),
  ink_blood: PRESET({
    label: "血墨",
    ink: true,
    body: "#0d0606",
    core: "#ffd0b8",
    rim: "#e8341a",
    rimAmt: 1.15,
    halo: 0.3,
    speck: "#ff5a2a",
    speckAmt: 0.5,
    char: 1,
    spark: "#e8341a",
    sparkHot: "#ffb08a",
    sparkFrac: 0.22,
    mote: "#ff4a22",
    moteFrac: 0.23,
    drop: "#140606",
    dropFrac: 0.4,
    flake: "#2a140c",
    flare: "#ffb49a",
    width: 0.8,
    trail: 0.8,
    particles: 1e3,
    layers: 2
  })
};
var SLASH_PRESET_IDS = Object.keys(SLASH_PRESETS);
var SHAPE_ROLL = { horizontal: 8, rising: 200, vertical: 86 };
var READY = { rootY: 0, crouch: 0, hx: 0.32, hy: 1.05, th: 0.55, lean: 0 };
var SHAPE_POSE = {
  horizontal: [{ rootY: 0, crouch: -0.12, hx: 0.05, hy: 1.35, th: 1.2, lean: -0.1 }, { rootY: 0, crouch: -0.2, hx: 0.5, hy: 1.3, th: 1.75, lean: 0.2 }],
  rising: [{ rootY: 0, crouch: -0.3, hx: 0.35, hy: 0.75, th: 2.75, lean: 0.25 }, { rootY: 0, crouch: -0.05, hx: 0.25, hy: 1.95, th: 0.05, lean: -0.15 }],
  vertical: [{ rootY: 0, crouch: -0.12, hx: 0.1, hy: 2.05, th: -0.2, lean: -0.12 }, { rootY: 0, crouch: -0.42, hx: 0.45, hy: 0.78, th: 2.9, lean: 0.4 }]
};
var lerpPose = (a, b, k) => ({
  rootY: a.rootY + (b.rootY - a.rootY) * k,
  crouch: a.crouch + (b.crouch - a.crouch) * k,
  hx: a.hx + (b.hx - a.hx) * k,
  hy: a.hy + (b.hy - a.hy) * k,
  th: a.th + (b.th - a.th) * k,
  lean: a.lean + (b.lean - a.lean) * k
});
var VS2 = (
  /* glsl */
  `
attribute vec2 aKV; attribute float aA; varying vec2 vKV; varying float vA;
void main() { vKV = aKV; vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
);
var FS2 = (
  /* glsl */
  `
uniform vec3 uBody, uCore, uRim, uSpeck; uniform float uOp, uRimAmt, uSpeckAmt, uChar, uDis, uSeed, uHeat, uInk, uLayer;
varying vec2 vKV; varying float vA;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed * 0.731) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y); }
void main() {
  float k = vKV.x, v = vKV.y;               // k: 0 尾 → 1 头；v: 0 内缘 → 1 刃口
  float s1 = n2(vec2(vA * 5.0, v * 22.0));
  float s2 = n2(vec2(vA * 17.0 + 3.1, v * 61.0));
  float streak = s1 * 0.62 + s2 * 0.38;     // 沿弧方向拉长的丝缕
  if (uInk > 1.5) {
    // 光晕底衬：墨笔触背后的一层柔光，让暗色墨迹在暗场里有剪影
    float x = abs(v * 2.0 - 1.0);
    float a = pow(1.0 - x, 2.2) * (0.45 + 0.55 * s1) * pow(k, 0.9) * smoothstep(1.0, 0.92, k);
    gl_FragColor = vec4(uRim * a * uOp, 1.0);
  } else if (uInk < 0.5) {
    float edge = pow(v, 9.0) * smoothstep(1.0, 0.95, v);
    float body = pow(v, 1.3) * (0.2 + 0.8 * streak * streak * 1.4) * smoothstep(1.0, 0.88, v);
    float along = pow(k, 1.3) * smoothstep(1.0, 0.97, k);
    float a = (body * 1.1 + edge * 1.7) * along * uOp * (1.0 + uHeat * 0.25);
    vec3 col = mix(uBody, uCore, clamp(edge * 1.3 + uHeat * 0.3, 0.0, 1.0));
    gl_FragColor = vec4(col * a, 1.0);
  } else {
    // 墨笔触：内缘参差、刃口收锋、拖尾飞白，消散时整体被「吃」掉
    float rag = n2(vec2(vA * 7.0, uSeed)) * 0.2 + n2(vec2(vA * 29.0, 2.0 + uSeed)) * 0.1;
    float inner = smoothstep(rag, rag + 0.1, v);
    float outer = 1.0 - smoothstep(0.9, 0.995, v);
    float thr = 0.06 + pow(1.0 - k, 1.5) * 0.6 + uDis * 0.8 + uLayer * 0.25;
    float cov = smoothstep(thr, thr + 0.06, streak);
    float a = inner * outer * cov * smoothstep(0.0, 0.12, k);
    float wet = n2(vec2(vA * 3.0, v * 4.0));
    vec3 col = uBody * (0.7 + 0.9 * wet);
    // 刃口与笔触边缘的光
    float edgeBand = (1.0 - smoothstep(0.0, 0.09, streak - thr)) * step(thr, streak);   // 覆盖边界
    float rim = (smoothstep(0.8, 0.97, v) * outer * (0.35 + 0.65 * s2) + edgeBand * 0.3 * (1.0 - v)) * pow(k, 0.8);
    col += uRim * uRimAmt * rim * (1.6 + uHeat * 2.0);
    float sp = step(0.88, n2(vec2(vA * 55.0, v * 37.0))) * inner * outer * cov * pow(k, 0.5);
    col += uSpeck * sp * uSpeckAmt * 3.0;
    // 焦纸边：覆盖边界一圈暗褐 + 灼热橙边
    col = mix(col, vec3(0.16, 0.05, 0.02) + uRim * 1.6 * edgeBand, uChar * edgeBand * 0.85);
    float alpha = max(a, rim * 0.5 * min(1.0, uRimAmt)) * uOp;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
}`
);
var NA = 72;
var NV = 6;
var Band = class {
  constructor(mode) {
    this.mode = mode;
    __publicField(this, "mesh");
    __publicField(this, "mat");
    __publicField(this, "geo");
    __publicField(this, "pos", new Float32Array((NA + 1) * (NV + 1) * 3));
    __publicField(this, "ang", new Float32Array((NA + 1) * (NV + 1)));
    const ink = mode === 1;
    const geo = this.geo = new THREE7.BufferGeometry();
    const kv = new Float32Array((NA + 1) * (NV + 1) * 2), idx = [];
    for (let j = 0; j <= NA; j++) for (let i = 0; i <= NV; i++) {
      const n = j * (NV + 1) + i;
      kv[n * 2] = j / NA;
      kv[n * 2 + 1] = i / NV;
      if (j < NA && i < NV) {
        const a = n, b = n + 1, c = n + NV + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    geo.setAttribute("position", new THREE7.BufferAttribute(this.pos, 3));
    geo.setAttribute("aKV", new THREE7.BufferAttribute(kv, 2));
    geo.setAttribute("aA", new THREE7.BufferAttribute(this.ang, 1));
    geo.setIndex(idx);
    this.mat = new THREE7.ShaderMaterial({
      uniforms: {
        uBody: { value: new THREE7.Color() },
        uCore: { value: new THREE7.Color() },
        uRim: { value: new THREE7.Color() },
        uSpeck: { value: new THREE7.Color() },
        uOp: { value: 1 },
        uRimAmt: { value: 0 },
        uSpeckAmt: { value: 0 },
        uChar: { value: 0 },
        uDis: { value: 0 },
        uSeed: { value: 0 },
        uHeat: { value: 0 },
        uInk: { value: mode },
        uLayer: { value: 0 }
      },
      vertexShader: VS2,
      fragmentShader: FS2,
      blending: ink ? THREE7.NormalBlending : THREE7.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE7.DoubleSide,
      toneMapped: false
    });
    this.mesh = new THREE7.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
  }
  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
};
var Sparks = class {
  constructor(n) {
    this.n = n;
    __publicField(this, "lines");
    __publicField(this, "pos");
    __publicField(this, "col");
    __publicField(this, "geo");
    this.geo = new THREE7.BufferGeometry();
    this.pos = new Float32Array(n * 6);
    this.col = new Float32Array(n * 6);
    this.geo.setAttribute("position", new THREE7.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("color", new THREE7.BufferAttribute(this.col, 3));
    this.lines = new THREE7.LineSegments(this.geo, new THREE7.LineBasicMaterial({ vertexColors: true, blending: THREE7.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    this.lines.frustumCulled = false;
  }
  commit() {
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
  dispose() {
    this.geo.dispose();
    this.lines.material.dispose();
  }
};
var col = (hex) => new THREE7.Color(hex);
var num = (v, d) => typeof v === "number" && isFinite(v) ? v : d;
var clampN = (x, a, b) => Math.min(b, Math.max(a, x));
function bladeFrame(p) {
  const hero = p.ctx.hero, clip = typeof p.anim === "string" ? p.anim : "";
  if (!hero || !clip) return null;
  const dur = hero.duration(clip);
  if (!(dur > 0)) return null;
  const off = num(p.animAt, p.start) - p.start;
  const hitE = clampN(num(p.hit, 0.1) - off, 0, dur);
  const win = Array.isArray(p.swingWin) ? p.swingWin : null;
  const e0 = clampN(win ? num(win[0], hitE - 0.16) : hitE - 0.16, 0, dur);
  const e1 = clampN(win ? num(win[1], hitE + 0.12) : hitE + 0.12, Math.min(dur, e0 + 0.02), dur);
  return { hero, clip, dur, rev: p.animReverse === true, off, e0, e1, hitE };
}
function bladeAt(bf, e, base, tip) {
  const c = clampN(e, 0, bf.dur);
  bf.hero.blade(bf.clip, bf.rev ? bf.dur - c : c, base, tip);
}
function slashTrail() {
  let group, bands = [], sparks, motes, drops, flare;
  let preset, nSpark = 0, nMote = 0, nDrop = 0, key = "";
  const tmp = new THREE7.Vector3(), tmp2 = new THREE7.Vector3();
  const build = (scene, p) => {
    preset = SLASH_PRESETS[String(p.preset ?? "realistic")] ?? SLASH_PRESETS.realistic;
    const heavy = clamp01(num(p.heavy, 0));
    const total = Math.round(Math.min(4e3, Math.max(0, num(p.particles, preset.particles))) * (1 + heavy * 0.5));
    nSpark = Math.round(total * preset.sparkFrac);
    nMote = Math.round(total * preset.moteFrac);
    nDrop = Math.max(0, total - nSpark - nMote);
    group = new THREE7.Group();
    const layers = Math.max(1, Math.min(4, Math.round(num(p.layers, preset.layers))));
    bands = [];
    for (let l = 0; l < layers; l++) {
      const b = new Band(preset.ink ? 1 : 0);
      b.mesh.renderOrder = 6 + (layers - l);
      bands.push(b);
      group.add(b.mesh);
    }
    if (preset.ink && preset.halo > 0) {
      const b = new Band(2);
      b.mesh.renderOrder = 5;
      bands.push(b);
      group.add(b.mesh);
    }
    sparks = new Sparks(Math.max(1, nSpark));
    sparks.lines.renderOrder = 9;
    motes = new Particles(Math.max(1, nMote), true, 1.3);
    motes.points.renderOrder = 9;
    drops = new Particles(Math.max(1, nDrop), false, 0.25);
    drops.points.renderOrder = 8;
    flare = new Particles(3, true, 2.2);
    flare.points.renderOrder = 10;
    group.add(sparks.lines, motes.points, drops.points, flare.points);
    scene.add(group);
  };
  const teardown = () => {
    group?.removeFromParent();
    for (const b of bands) b.dispose();
    sparks?.dispose();
    motes?.dispose();
    drops?.dispose();
    flare?.dispose();
    bands = [];
  };
  const frame = (p) => {
    const ctx = p.ctx;
    const ti = Math.round(num(p.target, 1));
    const target = (ctx.targets[ti] ?? ctx.targets[0])?.clone() ?? ctx.origin.clone().add(new THREE7.Vector3(3.5, 1.4, 0));
    const pivot = new THREE7.Vector3(-0.45, 1.3, 0.05);
    const F = tmp.subVectors(target, pivot).setY(0).normalize().clone();
    const right = new THREE7.Vector3().crossVectors(F, new THREE7.Vector3(0, 1, 0)).normalize();
    const shape = String(p.shape ?? "horizontal");
    const roll = THREE7.MathUtils.degToRad(num(p.roll, SHAPE_ROLL[shape] ?? 0));
    const S = right.clone().multiplyScalar(Math.cos(roll)).addScaledVector(new THREE7.Vector3(0, 1, 0), Math.sin(roll)).normalize();
    const sweep = THREE7.MathUtils.degToRad(num(p.sweep, 190));
    const R = Math.max(0.5, num(p.reach, 2.6));
    const hitT = Math.max(0.03, num(p.hit, 0.1));
    const swing = hitT / U_HIT;
    const th0 = sweep / 2;
    const thH = th0 - sweep * E_HIT;
    const Chit = target.clone().addScaledVector(F, -R * Math.cos(thH)).addScaledVector(S, -R * Math.sin(thH));
    return { C: Chit, F, S, R, th0, sweep, hitT, swing, target };
  };
  const center = (fr, tl, out) => {
    const pivot = tmp2.set(-0.45, 1.3, 0.05);
    const g = tl <= fr.hitT ? Math.max(0, tl / fr.hitT) : 1 + 0.22 * (1 - Math.exp(-(tl - fr.hitT) * 5));
    return out.copy(fr.C).sub(pivot).multiplyScalar(g).add(pivot);
  };
  const headAngle = (fr, tl) => fr.th0 - fr.sweep * ease(clamp01(tl / fr.swing));
  const arcPoint = (fr, C, th, r, out) => out.copy(C).addScaledVector(fr.F, r * Math.cos(th)).addScaledVector(fr.S, r * Math.sin(th));
  return {
    create(scene, p) {
      key = String(p.preset) + "|" + String(p.particles) + "|" + String(p.layers) + "|" + String(p.heavy);
      build(scene, p);
    },
    update(tl, p) {
      const k2 = String(p.preset) + "|" + String(p.particles) + "|" + String(p.layers) + "|" + String(p.heavy);
      if (k2 !== key) {
        const sc = group.parent;
        teardown();
        key = k2;
        build(sc, p);
      }
      const D = p.duration;
      const fr = frame(p);
      const heavy = clamp01(num(p.heavy, 0));
      const ctx = p.ctx;
      const bf = bladeFrame(p);
      if (bf) {
        const e = tl - bf.off, tailT = Math.max(0.01, num(p.animOut, p.recover ? 0.45 : 0.16));
        const endE = clampN(num(p.animEnd, bf.dur), 0.05, bf.dur), hold = Math.max(0, num(p.animHold, 0));
        if (e >= 0 && e < endE + hold + tailT) {
          const w = smooth(0, Math.max(1e-3, num(p.animIn, 0.1)), e + 1e-4) * (1 - smooth(endE + hold - 0.04, endE + hold + tailT, e));
          const c = e <= endE ? e : Math.min(bf.dur, endE + (e - endE) * 0.25);
          ctx.anim ?? (ctx.anim = []);
          ctx.anim.push({ clip: bf.clip, time: bf.rev ? bf.dur - c : c, weight: w });
        }
      }
      if (!bf && p.pose !== false && tl >= -0.12 && tl <= D) {
        const [from, to] = SHAPE_POSE[String(p.shape ?? "horizontal")] ?? SHAPE_POSE.horizontal;
        let pose;
        if (tl < 0) pose = lerpPose(READY, from, smooth(-0.12, 0, tl));
        else if (tl < fr.swing) pose = lerpPose(from, to, ease(tl / fr.swing));
        else pose = p.recover ? lerpPose(to, READY, smooth(fr.swing + 0.15, D, tl)) : to;
        ctx.pose = { ...pose, glow: num(p.bladeGlow, 0.25) };
      }
      const hitT = bf ? bf.hitE + bf.off : fr.hitT;
      const swing = bf ? bf.e1 + bf.off : fr.swing;
      const on = tl >= (bf ? Math.min(0, bf.e0 + bf.off) : 0) && tl <= D;
      group.visible = on;
      if (!on) return;
      const body = typeof p.tint === "string" ? col(p.tint) : col(preset.body);
      const rimC = typeof p.tint === "string" && preset.ink ? col(p.tint) : col(preset.rim);
      const widthM = num(p.width, preset.width) * (1 + heavy * 0.35);
      const trailFrac = clamp01(num(p.trail, preset.trail));
      const L = Math.max(0.05, trailFrac * fr.sweep);
      const fade = Math.max(0.05, D - swing);
      const out = 1 - smooth(swing, D, tl);
      const dis = smooth(swing * 0.7, D, tl);
      const heat = Math.exp(-Math.max(0, tl - hitT) * 18) * (tl >= hitT - 0.01 ? 1 : 0) * (0.5 + heavy * 0.3);
      const fadeIn = bf ? smooth(bf.e0 + bf.off - 5e-3, bf.e0 + bf.off + 0.03, tl) : Math.min(1, tl / 0.02);
      if (bf) {
        const e = tl - bf.off;
        const g = num(p.bladeGlow, 0.25) * 1.6 * smooth(bf.e0 - 0.08, bf.e0, e) * (1 - smooth(bf.e1, bf.e1 + 0.25, e)) + heat * 0.8;
        ctx.bladeGlow = Math.max(ctx.bladeGlow ?? 0, g);
      }
      const Bv = new THREE7.Vector3(), Tv = new THREE7.Vector3(), Dv = new THREE7.Vector3(), Ov = new THREE7.Vector3(), Pv = new THREE7.Vector3();
      const setUniforms = (b, l, halo) => {
        const u = b.mat.uniforms;
        u.uBody.value.copy(body);
        u.uCore.value.set(preset.core);
        u.uRim.value.copy(rimC);
        u.uSpeck.value.set(preset.speck);
        u.uRimAmt.value = preset.rimAmt;
        u.uSpeckAmt.value = preset.speckAmt;
        u.uChar.value = preset.char;
        u.uOp.value = fadeIn * out * (halo ? preset.halo * (1 + heat * 0.8) : (l === 0 ? 1 : 0.5 / l) * (preset.ink ? 1 : 0.95));
        u.uDis.value = dis;
        u.uSeed.value = p.seed % 97 + l * 13.7;
        u.uHeat.value = heat * (l === 0 ? 1 : 0.4);
        u.uLayer.value = l;
      };
      if (bf) {
        const e = tl - bf.off;
        const trailE = Math.max(0.02, trailFrac * (bf.e1 - bf.e0));
        bands.forEach((b, li) => {
          const halo = b.mode === 2, l = halo ? 0 : li;
          const lagE = l * 0.02, inset = l * 0.06, ws = l === 0 ? 1 : 0.38 / l;
          const eh = clampN(e - lagE, bf.e0, bf.e1);
          let et = Math.max(bf.e0, eh - trailE);
          if (e > bf.e1) et = Math.min(eh, Math.max(bf.e0, bf.e1 - trailE * (1 - easeOut(clamp01((e - bf.e1) / fade)))));
          let acc = 0;
          for (let j = 0; j <= NA; j++) {
            const k = j / NA;
            bladeAt(bf, et + (eh - et) * k, Bv, Tv);
            const len = Dv.subVectors(Tv, Bv).length();
            Dv.multiplyScalar(1 / Math.max(1e-4, len));
            const w = Math.min(len * 0.9, widthM * ws * (0.12 + 0.88 * Math.pow(k, 0.75)) * (1 - Math.pow(k, 14) * 0.7));
            Pv.copy(Tv).addScaledVector(Dv, -inset);
            if (j > 0) acc += Pv.distanceTo(Ov);
            Ov.copy(Pv);
            for (let i = 0; i <= NV; i++) {
              const v = i / NV, n = j * (NV + 1) + i;
              const o = halo ? w * 0.3 - w * 1.6 * (1 - v) : -w * (1 - v);
              b.pos[n * 3] = Pv.x + Dv.x * o;
              b.pos[n * 3 + 1] = Math.max(0.03, Pv.y + Dv.y * o);
              b.pos[n * 3 + 2] = Pv.z + Dv.z * o;
              b.ang[n] = acc;
            }
          }
          b.geo.attributes.position.needsUpdate = true;
          b.geo.attributes.aA.needsUpdate = true;
          setUniforms(b, l, halo);
          b.mesh.visible = eh - et > 1e-3;
        });
      } else {
        const C = center(fr, tl, new THREE7.Vector3());
        const head = headAngle(fr, tl);
        const headEnd = fr.th0 - fr.sweep;
        let tail = Math.min(fr.th0, head + L);
        if (tl > fr.swing) tail = headEnd + L * (1 - easeOut(clamp01((tl - fr.swing) / fade)));
        const P2 = new THREE7.Vector3();
        bands.forEach((b, li) => {
          const halo = b.mode === 2, l = halo ? 0 : li;
          const lag = l * 0.07 * fr.sweep;
          const rs = 1 - l * 0.06 + (l === 2 ? 0.1 : 0);
          const ws = l === 0 ? 1 : 0.38 / l;
          const hd = Math.min(fr.th0, head + lag), tlA = Math.min(fr.th0, Math.max(hd, tail + lag * 0.5));
          const R = fr.R * rs;
          for (let j = 0; j <= NA; j++) {
            const k = j / NA;
            const th = tlA + (hd - tlA) * k;
            const w = widthM * ws * (0.12 + 0.88 * Math.pow(k, 0.75)) * (1 - Math.pow(k, 14) * 0.7);
            for (let i = 0; i <= NV; i++) {
              const v = i / NV, n = j * (NV + 1) + i;
              arcPoint(fr, C, th, halo ? R + w * 0.3 - w * 1.6 * (1 - v) : R - w * (1 - v), P2);
              b.pos[n * 3] = P2.x;
              b.pos[n * 3 + 1] = P2.y;
              b.pos[n * 3 + 2] = P2.z;
              b.ang[n] = th * R;
            }
          }
          b.geo.attributes.position.needsUpdate = true;
          b.geo.attributes.aA.needsUpdate = true;
          setUniforms(b, l, halo);
          b.mesh.visible = Math.abs(hd - tlA) > 1e-3;
        });
      }
      const T = new THREE7.Vector3(), O = new THREE7.Vector3(), Pb = new THREE7.Vector3(), Cb = new THREE7.Vector3();
      const thH = fr.th0 - fr.sweep * E_HIT;
      let hitP = fr.target;
      if (bf) {
        bladeAt(bf, bf.hitE, Bv, Tv);
        Dv.subVectors(Tv, Bv);
        const s = clamp01(tmp.subVectors(fr.target, Bv).dot(Dv) / Math.max(1e-6, Dv.lengthSq()));
        hitP = Bv.clone().addScaledVector(Dv, s);
        hitP.y = Math.max(0.05, hitP.y);
        O.copy(Dv).normalize();
        const a = new THREE7.Vector3(), b2 = new THREE7.Vector3();
        bladeAt(bf, bf.hitE + 0.012, Bv, a);
        bladeAt(bf, bf.hitE - 0.012, Bv, b2);
        T.subVectors(a, b2);
        if (T.lengthSq() < 1e-8) T.copy(fr.F);
        T.normalize().addScaledVector(bf.hero.forward, 0.4).normalize();
      } else {
        T.copy(fr.F).multiplyScalar(Math.sin(thH)).addScaledVector(fr.S, -Math.cos(thH)).normalize().addScaledVector(fr.F, 0.9).normalize();
        O.copy(fr.F).multiplyScalar(Math.cos(thH)).addScaledVector(fr.S, Math.sin(thH)).normalize();
      }
      const power = 1 + heavy * 0.6;
      const sim = (i, salt, out3, opt) => {
        const isImpact = hash(i, salt, p.seed, 1) < opt.impact;
        let born, x0, v;
        const r1 = hash(i, salt, p.seed, 2), r2 = hash(i, salt, p.seed, 3), r3 = hash(i, salt, p.seed, 4), r4 = hash(i, salt, p.seed, 5);
        const rnd = new THREE7.Vector3(r1 * 2 - 1, r2 * 2 - 1, r3 * 2 - 1);
        if (isImpact) {
          born = hitT - 0.02 * hash(i, salt, 6);
          x0 = hitP.clone();
          v = T.clone().multiplyScalar(0.9).addScaledVector(O, 0.55 * (r4 - 0.2)).addScaledVector(rnd, opt.spread).normalize().multiplyScalar(opt.speed * power * (0.35 + 0.65 * Math.pow(hash(i, salt, 7), 0.6)));
        } else if (bf) {
          const eb = bf.e0 + (bf.e1 - bf.e0) * (0.2 + 0.75 * hash(i, salt, 8));
          born = eb + bf.off;
          const a = new THREE7.Vector3(), b2 = new THREE7.Vector3(), bb = new THREE7.Vector3(), tp = new THREE7.Vector3();
          bladeAt(bf, eb, bb, tp);
          const dir = tp.clone().sub(bb).normalize();
          x0 = tp.clone().addScaledVector(dir, -widthM * Math.pow(r4, 1.5));
          x0.y = Math.max(0.03, x0.y);
          bladeAt(bf, eb + 0.01, bb, a);
          bladeAt(bf, eb - 0.01, bb, b2);
          const tang = a.sub(b2);
          if (tang.lengthSq() < 1e-8) tang.copy(fr.F);
          tang.normalize();
          v = tang.multiplyScalar(0.8).addScaledVector(dir, 0.5).addScaledVector(rnd, opt.spread * 1.2).multiplyScalar(opt.speed * 0.32 * (0.3 + hash(i, salt, 9)));
        } else {
          const e = 0.3 + hash(i, salt, 8) * 0.68;
          const u = 1 - Math.sqrt(1 - e);
          born = u * fr.swing;
          const th = fr.th0 - fr.sweep * e;
          center(fr, born, Cb);
          x0 = arcPoint(fr, Cb, th, fr.R - widthM * Math.pow(r4, 1.5), Pb).clone();
          const tang = fr.F.clone().multiplyScalar(Math.sin(th)).addScaledVector(fr.S, -Math.cos(th));
          const outw = fr.F.clone().multiplyScalar(Math.cos(th)).addScaledVector(fr.S, Math.sin(th));
          v = tang.multiplyScalar(0.8).addScaledVector(outw, 0.5).addScaledVector(rnd, opt.spread * 1.2).multiplyScalar(opt.speed * 0.32 * (0.3 + hash(i, salt, 9)));
        }
        const life = opt.life * (0.45 + 0.75 * hash(i, salt, 10));
        const age = tl - born + (isImpact ? 0.07 : 0);
        if (age < 0) return -1;
        const dg = (1 - Math.exp(-opt.drag * age)) / opt.drag;
        out3.copy(x0).addScaledVector(v, dg);
        out3.y -= 0.5 * opt.grav * age * age;
        if (out3.y < 0.03) out3.y = 0.03;
        out3._v = v;
        out3._dg = Math.exp(-opt.drag * age);
        return age / life;
      };
      const cS = col(preset.spark), cH = col(preset.sparkHot);
      const X = new THREE7.Vector3();
      for (let i = 0; i < sparks.n; i++) {
        const a = i < nSpark ? sim(i, 11, X, { speed: 13, spread: 0.55, grav: 9, drag: 2.6, life: 0.55, impact: 0.82 }) : -1;
        const o = i * 6;
        if (a < 0 || a >= 1) {
          sparks.pos.fill(0, o, o + 6);
          sparks.col.fill(0, o, o + 6);
          continue;
        }
        const v = X._v, dk = X._dg;
        const len = 0.018 + 0.03 * hash(i, 12);
        sparks.pos[o] = X.x;
        sparks.pos[o + 1] = X.y;
        sparks.pos[o + 2] = X.z;
        sparks.pos[o + 3] = X.x - v.x * dk * len;
        sparks.pos[o + 4] = X.y - (v.y * dk - 9 * 0.03) * len;
        sparks.pos[o + 5] = X.z - v.z * dk * len;
        const near = 0.25 + 0.75 * smooth(0.06, 0.4, X.distanceTo(hitP));
        const b = (1 - a) * (1 - a) * (preset.ink ? 1 : 0.4) * (1 + heavy * 0.15) * near;
        const hot = 1 - a;
        sparks.col[o] = (cS.r + (cH.r - cS.r) * hot) * b;
        sparks.col[o + 1] = (cS.g + (cH.g - cS.g) * hot) * b;
        sparks.col[o + 2] = (cS.b + (cH.b - cS.b) * hot) * b;
        sparks.col[o + 3] = sparks.col[o] * 0.15;
        sparks.col[o + 4] = sparks.col[o + 1] * 0.15;
        sparks.col[o + 5] = sparks.col[o + 2] * 0.15;
      }
      sparks.commit();
      const cM = col(preset.mote);
      for (let i = 0; i < motes.n; i++) {
        const a = i < nMote ? sim(i, 21, X, { speed: 7, spread: 0.9, grav: preset.ink && preset.char === 0 && preset.rimAmt > 1 ? 0.6 : 1.6, drag: 3.2, life: 1, impact: 0.45 }) : -1;
        if (a < 0 || a >= 1) {
          motes.alpha[i] = 0;
          continue;
        }
        const fl = 0.6 + 0.4 * Math.sin(tl * (20 + 25 * hash(i, 22)) + i);
        X.x += Math.sin(tl * 3 + i) * 0.04 * a;
        X.z += Math.cos(tl * 2.3 + i) * 0.04 * a;
        motes.pos[i * 3] = X.x;
        motes.pos[i * 3 + 1] = X.y;
        motes.pos[i * 3 + 2] = X.z;
        motes.size[i] = (0.025 + 0.05 * Math.pow(hash(i, 23), 2)) * (1 - a * 0.5);
        motes.alpha[i] = (1 - a) * fl * (0.3 + 0.7 * smooth(0.06, 0.4, X.distanceTo(hitP)));
        const hot = Math.max(0, 1 - a * 2.5) * 0.25;
        motes.col[i * 3] = cM.r + (1 - cM.r) * hot;
        motes.col[i * 3 + 1] = cM.g + (1 - cM.g) * hot;
        motes.col[i * 3 + 2] = cM.b + (1 - cM.b) * hot;
      }
      motes.commit();
      const cD = col(preset.drop), cF = col(preset.flake);
      for (let i = 0; i < drops.n; i++) {
        const a = i < nDrop ? sim(i, 31, X, { speed: preset.ink ? 9 : 6, spread: 0.6, grav: preset.ink ? 7 : 9, drag: preset.ink ? 3.5 : 2.5, life: preset.ink ? 0.9 : 0.8, impact: preset.ink ? 0.55 : 0.9 }) : -1;
        if (a < 0 || a >= 1) {
          drops.alpha[i] = 0;
          continue;
        }
        drops.pos[i * 3] = X.x;
        drops.pos[i * 3 + 1] = X.y;
        drops.pos[i * 3 + 2] = X.z;
        const big = Math.pow(hash(i, 32), 4);
        drops.size[i] = preset.ink ? (0.035 + 0.22 * big) * (1 - a * 0.4) : 0.025 + 0.05 * big;
        drops.alpha[i] = (1 - smooth(0.6, 1, a)) * (preset.ink ? 0.95 : 0.85);
        const flake = preset.char > 0 && hash(i, 33) < 0.25;
        const cc = flake ? cF : cD;
        drops.col[i * 3] = cc.r;
        drops.col[i * 3 + 1] = cc.g;
        drops.col[i * 3 + 2] = cc.b;
      }
      drops.commit();
      const fa = tl - hitT;
      const cFl = col(preset.flare);
      for (let i = 0; i < 3; i++) {
        const on2 = fa > -5e-3 && fa < 0.25;
        flare.alpha[i] = on2 ? Math.exp(-Math.max(0, fa) * (i === 0 ? 16 : 9)) * (i === 0 ? 0.32 : preset.ink ? 0.12 : 0.07) * (1 + heavy * 0.2) : 0;
        flare.size[i] = (i === 0 ? 0.2 : 0.4 + i * 0.15) * (1 + heavy * 0.3) * (1 + Math.max(0, fa) * 2);
        flare.pos.set([hitP.x - T.x * 0.05 * i, hitP.y, hitP.z - T.z * 0.05 * i], i * 3);
        const cc = i === 0 ? cFl.clone().lerp(new THREE7.Color(1, 1, 1), 0.2) : cFl;
        flare.col.set([cc.r, cc.g, cc.b], i * 3);
      }
      flare.commit();
      if (fa >= 0) {
        const g = Math.exp(-fa * 9) * (0.4 + heavy * 0.2);
        const ti = Math.round(num(p.target, 1));
        if (ti >= 0 && ti < ctx.targetGlow.length) ctx.targetGlow[ti] = Math.max(ctx.targetGlow[ti] ?? 0, g);
        ctx.light.value += g * (preset.ink ? 1.5 : 2.5);
        ctx.bloom.value += Math.exp(-fa * 10) * (0.04 + heavy * 0.06);
      }
    },
    dispose() {
      teardown();
    }
  };
}
var E_HIT = 0.6;
var U_HIT = 1 - Math.sqrt(1 - E_HIT);
function ease(u) {
  const x = clamp01(u);
  return 1 - (1 - x) * (1 - x);
}
function easeOut(u) {
  return 1 - Math.pow(1 - clamp01(u), 3);
}
var slashTrailMeta = {
  label: "刀光残影",
  track: "vfx",
  dur: 0.5,
  params: [
    { key: "preset", label: "预设", type: "enum", options: SLASH_PRESET_IDS.map((id) => ({ value: id, label: `${SLASH_PRESETS[id].label} ${id}` })), default: "realistic" },
    { key: "shape", label: "刀型", type: "enum", options: [{ value: "horizontal", label: "横斩" }, { value: "rising", label: "斜上撩" }, { value: "vertical", label: "竖劈" }], default: "horizontal" },
    { key: "target", label: "目标", type: "enum", options: [{ value: 0, label: "木桩 0（正前）" }, { value: 1, label: "木桩 1（左前）" }, { value: 2, label: "木桩 2（右前）" }], default: 1 },
    { key: "hit", label: "命中时刻", type: "number", min: 0, max: 1, step: 5e-3, default: 0.1, unit: "s", hint: "片段内局部秒" },
    { key: "width", label: "刀光宽", type: "number", min: 0.1, max: 2, step: 0.01, default: null, unit: "m" },
    { key: "trail", label: "拖尾长", type: "number", min: 0, max: 1, step: 0.01, default: null },
    { key: "particles", label: "粒子数", type: "int", min: 0, max: 4e3, step: 10, default: null },
    { key: "heavy", label: "重击", type: "number", min: 0, max: 1, step: 0.05, default: 0 },
    { key: "tint", label: "主色覆盖", type: "color", default: null },
    { key: "bladeGlow", label: "剑身发光", type: "number", min: 0, max: 1, step: 0.01, default: 0.25 },
    { key: "recover", label: "结束回待机", type: "bool", default: false },
    { key: "anim", label: "主角动作", type: "enum", options: [{ value: null, label: "无（弧线刀光）" }, { value: "slash1", label: "slash1 斜劈" }, { value: "slash2", label: "slash2" }, { value: "slash3", label: "slash3 竖劈" }], default: null },
    { key: "animAt", label: "动作起点", type: "number", min: 0, max: 5, step: 5e-3, default: null, unit: "s", hint: "全局秒，缺省=片段起点", advanced: true },
    { key: "animReverse", label: "动作倒放", type: "bool", default: false, advanced: true },
    { key: "animIn", label: "动作淡入", type: "number", min: 0, max: 0.5, step: 0.01, default: 0.1, unit: "s", advanced: true },
    { key: "animEnd", label: "动作交接点", type: "number", min: 0, max: 2, step: 5e-3, default: null, unit: "s", hint: "动作已播放秒数；之后 1/4 速续播，缺省=动作末尾", advanced: true },
    { key: "animHold", label: "交接保持", type: "number", min: 0, max: 1, step: 5e-3, default: 0, unit: "s", hint: "连招：保持到下一段淡入完成，避免回 idle", advanced: true },
    { key: "animOut", label: "动作淡出", type: "number", min: 0.01, max: 1, step: 0.01, default: null, unit: "s", hint: "缺省 0.16，recover 时 0.45", advanced: true },
    { key: "swingWin", label: "挥砍窗口", type: "range2", min: 0, max: 1, step: 5e-3, default: null, unit: "s", hint: "动作已播放秒数", advanced: true },
    { key: "sweep", label: "扫角", type: "number", min: 30, max: 360, step: 1, default: 190, unit: "°", advanced: true },
    { key: "reach", label: "弧半径", type: "number", min: 0.5, max: 5, step: 0.05, default: 2.6, unit: "m", advanced: true },
    { key: "roll", label: "滚转角", type: "number", min: -180, max: 360, step: 1, default: null, unit: "°", hint: "缺省按刀型", advanced: true },
    { key: "layers", label: "刀光层数", type: "int", min: 1, max: 4, step: 1, default: null, advanced: true },
    { key: "pose", label: "驱动姿势", type: "bool", default: true, advanced: true },
    SEED,
    REALTIME
  ],
  resolveDefaults(p) {
    const pr = SLASH_PRESETS[String(p.preset ?? "realistic")] ?? SLASH_PRESETS.realistic;
    return { width: pr.width, trail: pr.trail, particles: pr.particles, layers: pr.layers, roll: SHAPE_ROLL[String(p.shape ?? "horizontal")] ?? 0 };
  }
};

// src/hitStop.ts
var REALTIME_MODULES = /* @__PURE__ */ new Set(["hitStop", "cameraShake", "hitFlash"]);
function hitStopTime(t, clips) {
  let tw = t;
  for (const c of clips) {
    if (c.module !== "hitStop") continue;
    const d = Math.min(0.25, Math.max(0, c.dur));
    const k = Math.min(1, Math.max(0, c.params?.scale ?? 0.03));
    tw -= Math.min(d, Math.max(0, t - c.start)) * (1 - k);
  }
  return tw;
}
function localTime(t, clip, clips) {
  if (REALTIME_MODULES.has(clip.module) || clip.params?.realtime === true) return t - clip.start;
  return hitStopTime(t, clips) - hitStopTime(clip.start, clips);
}
function hitStop() {
  return {
    create() {
    },
    update(t, p) {
      if (t < 0 || t > p.duration) return;
      p.ctx.bloom.value += (p.bloom ?? 0.08) * (1 - t / Math.max(0.01, p.duration));
    },
    dispose() {
    }
  };
}
var hitStopMeta = {
  label: "顿帧",
  track: "camera",
  dur: 0.07,
  params: [
    { key: "scale", label: "冻结期流速", type: "number", min: 0, max: 1, step: 0.01, default: 0.03, hint: "片段时长即冻结时长，建议 0.06–0.09 s（上限 0.25）" },
    { key: "bloom", label: "泛光抬升", type: "number", min: 0, max: 0.5, step: 0.01, default: 0.08 }
  ]
};

// src/registry.ts
var VFX_REGISTRY = {
  runeCircle: { create: runeCircle, meta: runeCircleMeta },
  shockwave: { create: shockwave, meta: shockwaveMeta },
  groundCrack: { create: groundCrack, meta: groundCrackMeta },
  lightningChain: { create: lightningChain, meta: lightningChainMeta },
  cameraShake: { create: cameraShake, meta: cameraShakeMeta },
  hitFlash: { create: hitFlash, meta: hitFlashMeta },
  chargeIn: { create: chargeIn, meta: chargeInMeta },
  embers: { create: embers, meta: embersMeta },
  slashTrail: { create: slashTrail, meta: slashTrailMeta },
  hitStop: { create: hitStop, meta: hitStopMeta }
};
var VFX_MODULES = Object.fromEntries(Object.entries(VFX_REGISTRY).map(([k, v]) => [k, v.create]));
var VFX_META = Object.fromEntries(Object.entries(VFX_REGISTRY).map(([k, v]) => [k, v.meta]));
var VFX_LABEL = Object.fromEntries(Object.entries(VFX_REGISTRY).map(([k, v]) => [k, v.meta.label]));

// src/program.ts
import * as THREE9 from "three";

// src/palette.ts
import * as THREE8 from "three";
var ELEMENT_COLOR = {
  physical: "#ffae4a",
  fire: "#ff7a1a",
  frost: "#7fd4ff",
  ice: "#7fd4ff",
  arcane: "#b98cff",
  lightning: "#9ad8ff",
  poison: "#8be36b",
  holy: "#ffe28a",
  shadow: "#a77cff",
  nature: "#8be36b"
};
var P = (key, main, core, ember, dust) => ({ key, main: new THREE8.Color(main), core: new THREE8.Color(core), ember: new THREE8.Color(ember), dust: new THREE8.Color(dust) });
var TABLE = {
  lightning: P("lightning", "#7444ff", "#efe6ff", "#ff5a10", "#4e4656"),
  fire: P("fire", "#ff4f12", "#fff1c8", "#ff8a1e", "#5a4236"),
  ice: P("ice", "#3fc4ff", "#ecfdff", "#8ae6ff", "#7f8f9c"),
  physical: P("physical", "#8fa6c8", "#f2f5ff", "#ffb060", "#5a5450")
  // 物理：冷钢
};
TABLE.frost = TABLE.ice;
function paletteFor(element) {
  if (element && TABLE[element]) return TABLE[element];
  const hex = element && ELEMENT_COLOR[element] || "#b98cff";
  const c = new THREE8.Color(hex);
  return { key: element ?? "custom", main: c, core: new THREE8.Color("#ffffff").lerp(c, 0.15), ember: new THREE8.Color("#ff8a2e"), dust: new THREE8.Color("#5a5048") };
}

// src/program.ts
function defaultProgram(H, L) {
  const after = Math.max(0.6, L - H);
  return [
    { module: "runeCircle", start: 0, dur: Math.min(L, H + after * 0.85), params: { flareAt: H } },
    { module: "chargeIn", start: 0, dur: Math.max(0.3, H - 0.35) },
    { module: "lightningChain", start: H - 0.03, dur: 0.32, params: { mode: "strike" } },
    { module: "groundCrack", start: H, dur: after },
    { module: "shockwave", start: H, dur: Math.min(1, after) },
    { module: "embers", start: H, dur: after },
    { module: "cameraShake", start: H, dur: 0.5, params: { amp: 0.35 } },
    { module: "hitFlash", start: H, dur: 0.2 },
    { module: "lightningChain", start: H + 0.15, dur: after - 0.25, params: { mode: "chain" } }
  ];
}
function programOf(tl, hitAt, length) {
  const clips = [];
  for (const tr of tl?.tracks ?? []) for (const c of tr.clips)
    if (c.module && VFX_MODULES[c.module]) clips.push({ module: c.module, start: c.start, dur: c.dur ?? Math.max(0.1, length - c.start), params: c.params });
  return clips.length ? clips : defaultProgram(hitAt, length);
}
function hitAtOf(tl) {
  const L = tl?.length ?? 2;
  const h = tl?.tracks?.find((t) => t.kind === "hit")?.clips?.[0]?.start;
  return typeof h === "number" ? h : Math.min(L * 0.5, 1.2);
}
function programEnd(clips, length = 0) {
  let end = length;
  let stretch = 0;
  for (const c of clips) {
    end = Math.max(end, c.start + c.dur);
    if (c.module === "hitStop") stretch += Math.min(0.25, Math.max(0, c.dur)) * (1 - Math.min(1, Math.max(0, c.params?.scale ?? 0.03)));
  }
  return end + stretch;
}
function createCtx(camera, origin, targets) {
  return { camera, origin, targets, targetGlow: targets.map(() => 0), shake: new THREE9.Vector3(), flash: { value: 0 }, bloom: { value: 0 }, light: { value: 0 } };
}
function resetCtx(c) {
  c.shake.set(0, 0, 0);
  c.flash.value = 0;
  c.bloom.value = 0;
  c.light.value = 0;
  c.targetGlow.fill(0);
  c.pose = null;
  c.anim = [];
  c.bladeGlow = 0;
}
var VfxProgram = class {
  constructor(parent, ctx) {
    this.parent = parent;
    this.ctx = ctx;
    __publicField(this, "mods", []);
    __publicField(this, "key", "");
    __publicField(this, "clips", []);
  }
  /** 返回是否重建了 */
  set(clips) {
    const key = JSON.stringify(clips);
    if (key === this.key) return false;
    this.key = key;
    this.clips = clips;
    for (const m of this.mods) m.mod.dispose();
    this.mods = [];
    clips.forEach((clip, i) => {
      const f = VFX_MODULES[clip.module];
      if (!f) return;
      const mod = f();
      const seed = (clip.params?.seed ?? 1e3 + i * 17) | 0;
      mod.create(this.parent, this.params(clip, seed, 4, paletteFor("lightning")));
      this.mods.push({ clip, mod, seed });
    });
    return true;
  }
  params(clip, seed, R, color) {
    const scale = clip.params?.radiusScale ?? 1;
    const radius = typeof clip.params?.radius === "number" ? clip.params.radius : R * scale;
    return { ...clip.params ?? {}, radius, color, start: clip.start, duration: clip.dur, seed, ctx: this.ctx };
  }
  /** 驱动全部模块到真实时间 t（调用方先 resetCtx） */
  update(t, R, pal) {
    for (const m of this.mods) m.mod.update(localTime(t, m.clip, this.clips), this.params(m.clip, m.seed, R, pal));
  }
  dispose() {
    for (const m of this.mods) m.mod.dispose();
    this.mods = [];
    this.key = "";
    this.clips = [];
  }
};

// src/stage.ts
var deg = Math.PI / 180;
var HERO = [-0.6, 0, 0.05];
var spot = (d, a) => [d * Math.cos(a) + HERO[0], 0, -d * Math.sin(a) + HERO[2]];
var STAGE = {
  heroAt: HERO,
  forward: [1, 0, 0],
  origin: [0, 0, 0],
  hitY: 1.45,
  /** 木桩脚底（与 world.ts buildDummies 同一公式） */
  targets: [spot(1.5, 0), spot(3.1, 42 * deg), spot(3.1, -42 * deg)]
};

// src/index.ts
var VFX_THREE_VERSION = "0.1.0";
export {
  ELEMENT_COLOR,
  Particles,
  REALTIME_MODULES,
  Ribbon,
  SLASH_PRESETS,
  SLASH_PRESET_IDS,
  STAGE,
  VFX_LABEL,
  VFX_META,
  VFX_MODULES,
  VFX_REGISTRY,
  VFX_THREE_VERSION,
  VfxProgram,
  clamp01,
  createCtx,
  defaultProgram,
  easeInCubic,
  easeOutCubic,
  glowMaterial,
  hash,
  hitAtOf,
  hitStopTime,
  localTime,
  mulberry32,
  paletteFor,
  paramSpec_exports as paramSpec,
  programEnd,
  programOf,
  resetCtx,
  ringStrip,
  smooth
};
