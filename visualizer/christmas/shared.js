// Pieces shared by the Christmas presets. Everything is built once and moved with uniforms, and
// all time comes from the values passed in (f.t / accumulated f.dt), never the clock.
import { helpers } from "../looks.js";

const { VERT, layer } = helpers;

// Falling snow: `count` soft flakes at depths between near and far (0 = far and small, 1 = close
// and big). update({ fall, wind, t, high, amount }) — fall and wind are accumulated distances.
export function snowLayer(THREE, { W, H, count, near, far, order, color = "#ffffff" }) {
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seeds[i * 4] = Math.random(); seeds[i * 4 + 1] = Math.random();
    seeds[i * 4 + 2] = near + (far - near) * Math.random(); seeds[i * 4 + 3] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uFall: { value: 0 }, uWind: { value: 0 }, uTime: { value: 0 }, uHigh: { value: 0 }, uW: { value: W }, uH: { value: H }, uColor: { value: new THREE.Color(color) } },
    vertexShader: `attribute vec4 aSeed; uniform float uFall, uWind, uTime, uHigh, uW, uH; varying float vAlpha;
      void main(){
        float d = aSeed.z, ph = aSeed.w * 6.2832;
        float spanY = uH + 80.0, spanX = uW + 240.0;
        float y = uH * 0.5 + 40.0 - mod(aSeed.y * spanY + uFall * (70.0 + 230.0 * d), spanY);
        float x = -uW * 0.5 - 120.0 + mod(aSeed.x * spanX + uWind * (60.0 + 260.0 * d) + 26.0 * d * sin(uTime * (0.5 + aSeed.w) + ph), spanX);
        float sparkle = 0.5 + 0.5 * sin(uTime * 7.0 + ph * 3.0);
        gl_PointSize = (2.2 + 11.0 * d * d) * (1.0 + uHigh * 0.45 * sparkle);
        vAlpha = (0.35 + 0.6 * d) * (0.85 + 0.3 * uHigh * sparkle);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(x, y, 0.0, 1.0);
      }`,
    fragmentShader: `uniform vec3 uColor; varying float vAlpha;
      void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, r);
        gl_FragColor = vec4(uColor, a * a * vAlpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return {
    mesh,
    update({ fall, wind, t, high, amount = 1 }) {
      const u = mat.uniforms;
      u.uFall.value = fall; u.uWind.value = wind; u.uTime.value = t; u.uHigh.value = high;
      geo.setDrawRange(0, Math.round(count * amount));
    },
  };
}

// The cover in a rounded frame with a frosted, icy rim, a soft shadow and a warm glow behind it.
// update({ t, bass, beat, glow }) — glow is a colour string.
export function frostedCover(THREE, cover, size, order) {
  const group = new THREE.Group();
  const glowMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color() }, uAmt: { value: 0.3 } },
    vertexShader: VERT,
    fragmentShader: `uniform vec3 uColor; uniform float uAmt; varying vec2 vUv;
      void main(){ float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(uColor * uAmt * exp(-d * d * 4.0), 1.0); }`,
  });
  const glow = layer(new THREE.Mesh(new THREE.PlaneGeometry(size * 2.2, size * 2.2), glowMat), order);
  const shade = helpers.shadow(THREE, size * 1.3, order);
  shade.position.set(14, -22, 0);
  const artMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { map: { value: cover }, uTime: { value: 0 }, uFrost: { value: 0.5 } },
    vertexShader: VERT,
    fragmentShader: `uniform sampler2D map; uniform float uTime, uFrost; varying vec2 vUv;
      ${helpers.NOISE}
      float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main(){
        vec2 p = vUv - 0.5;
        float d = box(p, vec2(0.5), 0.07);
        // Picture inset inside a frosty border.
        vec2 inUv = (vUv - 0.5) / 0.9 + 0.5;
        vec3 pic = texture2D(map, clamp(inUv, 0.0, 1.0)).rgb;
        float border = smoothstep(-0.05, -0.04, d);
        float n = noise(vUv * 38.0) * 0.6 + noise(vUv * 90.0 + 3.0) * 0.4;
        vec3 ice = mix(vec3(0.80, 0.88, 1.0), vec3(1.0), n);
        // Frost creeps a little way over the picture's edge.
        float creep = smoothstep(-0.05 - 0.05 * uFrost * n, -0.05, d);
        vec3 c = mix(pic, ice, max(border, creep * 0.85));
        c += vec3(1.0) * pow(n, 6.0) * border * 0.8;
        gl_FragColor = vec4(c, smoothstep(0.003, -0.003, d));
        #include <colorspace_fragment>
      }`,
  });
  const art = layer(new THREE.Mesh(new THREE.PlaneGeometry(size, size), artMat), order);
  group.add(glow, shade, art);
  return {
    group,
    update({ t, bass, beat, glow: color }) {
      const s = 1 + bass * 0.06 + beat * 0.03;
      art.scale.setScalar(s); shade.scale.setScalar(s * (1 + bass * 0.04));
      glowMat.uniforms.uColor.value.set(color);
      glowMat.uniforms.uAmt.value = 0.22 + bass * 0.18 + beat * 0.25;
      artMat.uniforms.uTime.value = t;
      artMat.uniforms.uFrost.value = 0.4 + beat * 0.5;
    },
  };
}

// ---- GLSL shared by the scene shaders -------------------------------------------------------
// Include GLSL once in a fragment shader (it brings helpers.NOISE with it). p is usually
// vec2(vUv.x * aspect, vUv.y): x in frame heights, y from 0 (bottom) to 1 (top).
export const GLSL = `
${helpers.NOISE}
float fbm1(float x){ return noise(vec2(x, 1.7)) * 0.6 + noise(vec2(x * 2.3, 4.1)) * 0.3 + noise(vec2(x * 5.1, 8.3)) * 0.1; }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
float ridgeY(float x, float base, float amp, float freq, float seed){ return base + amp * fbm1(x * freq + seed); }
float stars(vec2 p, float t, float density, float bright){
  vec2 g = p * density, id = floor(g), f = fract(g) - 0.5; float h = hash(id);
  if (h < 0.965) return 0.0;
  vec2 o = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
  float tw = 0.55 + 0.45 * sin(t * (1.5 + 3.0 * hash(id + 1.3)) + h * 40.0);
  return smoothstep(0.09, 0.0, length(f - o * 0.6)) * tw * bright;
}
// A row of pines standing on a ridge (same ridge numbers as ridgeY). Returns 0..1 coverage.
float pineRow(vec2 p, float cellW, float base, float amp, float freq, float seed, float minH, float maxH, float chance){
  float cell = floor(p.x / cellW), lx = fract(p.x / cellW) - 0.5;
  if (hash(vec2(cell, seed)) > chance) return 0.0;
  float cx = (cell + 0.5) * cellW;
  float b = ridgeY(cx, base, amp, freq, seed) - 0.012;
  float th = minH + (maxH - minH) * hash(vec2(cell, seed + 5.0));
  float ry = (p.y - b) / th;
  if (ry < 0.0 || ry > 1.0) return 0.0;
  float w = min(0.5, 0.42 * (1.0 - ry) * (1.0 - 0.38 * fract(ry * 3.0)) * th / cellW);
  float trunk = step(ry, 0.08) * step(abs(lx), 0.04 * th / cellW);
  return max(smoothstep(w, w - 0.05, abs(lx)), trunk);
}
// Five-pointed star, signed distance (inigo quilez).
float sdStar5(vec2 p, float r, float rf){
  const vec2 k1 = vec2(0.809016994375, -0.587785252292); const vec2 k2 = vec2(-k1.x, k1.y);
  p.x = abs(p.x); p -= 2.0 * max(dot(k1, p), 0.0) * k1; p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x); p.y -= r;
  vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0, 1);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
float sdEllipse(vec2 p, vec2 r){ float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
// A ribbon bow centred on 0,0, about 1 unit wide. Returns coverage and a shade in .y.
vec2 bow(vec2 p){
  vec2 q = vec2(abs(p.x), p.y);
  float loop = sdEllipse(q - vec2(0.24, 0.06), vec2(0.24, 0.15));
  float hole = sdEllipse(q - vec2(0.27, 0.07), vec2(0.12, 0.05));
  loop = max(loop, -hole);
  float tail = sdBox(vec2(q.x - 0.13 - (0.08 - p.y) * 0.25, p.y + 0.22), vec2(0.05, 0.2), 0.02);
  float knot = sdBox(p - vec2(0.0, 0.05), vec2(0.07, 0.08), 0.03);
  float d = min(min(loop, tail), knot);
  float shade = 0.75 + 0.25 * smoothstep(0.0, -0.08, loop) + 0.15 * step(knot, 0.0);
  return vec2(smoothstep(0.006, -0.006, d), shade);
}
`;

// Glowing light bulbs. Each bulb follows one spectrum band (0 = bass .. 63 = highs).
// set(i, { x, y, color: "#rrggbb", size, band, phase }) then commit(). update(f, opts) each frame:
// opts { gain, chase (accumulated), chaseAmt 0..1, twinkle, beat }. shape: "round" or "c9" (tall bulb).
export function glowPoints(THREE, n, order, shape = "round") {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), band = new Float32Array(n), phase = new Float32Array(n);
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("aBand", new THREE.BufferAttribute(band, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uSpec: { value: new Float32Array(64) }, uTime: { value: 0 }, uBeat: { value: 0 }, uGain: { value: 1 }, uChase: { value: 0 }, uChaseAmt: { value: 0 }, uTwinkle: { value: 1 } },
    defines: { C9: shape === "c9" ? 1 : 0 },
    vertexShader: `attribute vec3 aColor; attribute float aSize, aBand, aPhase;
      uniform float uSpec[64]; uniform float uTime, uBeat, uGain, uChase, uChaseAmt, uTwinkle;
      varying vec3 vColor; varying float vB;
      void main(){
        float s = uSpec[int(clamp(aBand, 0.0, 63.0))];
        float tw = 1.0 - 0.25 * uTwinkle * (0.5 + 0.5 * sin(uTime * 3.0 + aPhase * 6.2832));
        float chase = 0.15 + 0.85 * smoothstep(0.3, 1.0, 0.5 + 0.5 * sin(aPhase * 6.2832 * 3.0 - uChase));
        vB = clamp(0.22 + s * 1.25 * uGain + uBeat * 0.3, 0.0, 1.6) * tw * mix(1.0, chase, uChaseAmt);
        vColor = aColor;
        gl_PointSize = aSize * (0.8 + 0.4 * vB);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec3 vColor; varying float vB;
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        #if C9
          q.x *= 1.7; q.y += 0.08 * sign(q.y) * 0.0; q.y *= 1.05;
        #endif
        float r = length(q) * 2.0;
        float core = smoothstep(0.34, 0.12, r), halo = exp(-r * r * 4.5) * 0.55;
        vec3 c = vColor * (core * 1.3 + halo) * vB + vec3(1.0) * core * core * vB * 0.45;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = order;
  const tmp = new THREE.Color();
  return {
    mesh, count: n,
    set(i, { x, y, color, size: s = 18, band: b = 0, phase: ph = Math.random() }) {
      pos[i * 3] = x; pos[i * 3 + 1] = y; tmp.set(color);
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
      size[i] = s; band[i] = b; phase[i] = ph;
    },
    recolor(i, color) { tmp.set(color); col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b; },
    commit() { for (const k of ["position", "aColor", "aSize", "aBand", "aPhase"]) geo.attributes[k].needsUpdate = true; },
    update(f, { gain = 1, chase = 0, chaseAmt = 0, twinkle = 1 } = {}) {
      const u = mat.uniforms;
      u.uSpec.value.set(f.spectrum); u.uTime.value = f.t; u.uBeat.value = f.beat * gain;
      u.uGain.value = gain; u.uChase.value = chase; u.uChaseAmt.value = chaseAmt; u.uTwinkle.value = twinkle;
    },
  };
}

// A full-frame shader plane drawn at `order`, with uniforms of your own.
export function screen(THREE, W, H, uniforms, fragmentShader, order = 0, extra = {}) {
  const mat = new THREE.ShaderMaterial({ uniforms: { uAspect: { value: W / H }, ...uniforms }, vertexShader: VERT, fragmentShader, ...extra });
  return layer(new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat), order);
}

// Remembers colour strings so per-bulb colours are only rewritten when an option changes.
export function changed(cache, ...vals) { const key = vals.join("|"); if (cache.key === key) return false; cache.key = key; return true; }
