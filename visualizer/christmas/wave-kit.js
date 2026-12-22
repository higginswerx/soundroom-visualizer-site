// Waveform pieces for the waveform presets (Midnight Line, Halo Wave, Hi-Fi Glow).
// glowLine: a soft line of light through any list of points (a thin bright core in a wide glow).
// waveShape: the song's waveform, smoothed in space and time so it flows instead of jittering.
import { ease } from "./cinema.js";

export function glowLine(THREE, n, { closed = false, core = 0.12, order = 2 } = {}) {
  const count = closed ? n + 1 : n;
  const pos = new Float32Array(count * 2 * 3), uv = new Float32Array(count * 2 * 2), idx = [];
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    uv.set([u, 0, u, 1], i * 4);
    if (i < count - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color() }, uCore: { value: new THREE.Color("#ffffff") }, uAmt: { value: 1 }, uFade: { value: closed ? 0 : 0.12 }, uK: { value: core } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uCol, uCore; uniform float uAmt, uFade, uK; varying vec2 vUv;
      void main(){
        float d = abs(vUv.y * 2.0 - 1.0);
        float core = exp(-d * d / (uK * uK));
        float glow = exp(-d * d * 7.0) * 0.35;
        float ends = uFade > 0.0 ? smoothstep(0.0, uFade, vUv.x) * smoothstep(1.0, 1.0 - uFade, vUv.x) : 1.0;
        vec3 c = uCol * glow + mix(uCol, uCore, 0.55) * core;
        gl_FragColor = vec4(c * uAmt * ends, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = order; mesh.frustumCulled = false;
  const at = (xy, i) => { const k = closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)); return [xy[k * 2], xy[k * 2 + 1]]; };
  return {
    mesh, mat,
    // xy: Float32Array of n points (x0,y0,x1,y1,...); width: line width in scene units, glow included.
    set(xy, width) {
      for (let i = 0; i < count; i++) {
        const [x, y] = at(xy, i), [ax, ay] = at(xy, i - 1), [bx, by] = at(xy, i + 1);
        let tx = bx - ax, ty = by - ay; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        const nx = -ty * width / 2, ny = tx * width / 2;
        pos.set([x + nx, y + ny, 0, x - nx, y - ny, 0], i * 6);
      }
      geo.attributes.position.needsUpdate = true;
    },
    style({ color, core = "#ffffff", amount = 1 }) { mat.uniforms.uCol.value.set(color); mat.uniforms.uCore.value.set(core); mat.uniforms.uAmt.value = amount; },
  };
}

// The waveform as n values in -1..1. Like an oscilloscope, each frame starts the window at the same
// point in the wave (a rising zero crossing), so the shape holds still and flows instead of
// jumping; it is lightly smoothed across neighbours, then eased over time.
// A gentle auto-gain keeps quiet songs visible and loud ones from clipping.
export function waveShape(n, { smooth = 2, seconds = 0.07, span = 150 } = {}) {
  const out = new Float32Array(n), raw = new Float32Array(n);
  let gain = 3;
  return {
    values: out,
    update(f) {
      const w = f.wave, L = w.length, win = Math.min(span, L - 1);
      let start = 0, best = -1;
      for (let i = 1; i < L - win; i++) if (w[i - 1] < 0 && w[i] >= 0 && w[i] - w[i - 1] > best) { best = w[i] - w[i - 1]; start = i; }
      let peak = 0.02;
      for (let i = 0; i < n; i++) {
        const c = start + (i / (n - 1)) * win;
        let s = 0, k = 0;
        for (let j = -smooth; j <= smooth; j++) { const p = Math.round(c + j); if (p >= 0 && p < L) { s += w[p]; k++; } }
        raw[i] = s / k; peak = Math.max(peak, Math.abs(raw[i]));
      }
      gain = ease(gain, Math.min(7, 0.75 / peak), f.dt, 0.8);
      for (let i = 0; i < n; i++) out[i] = ease(out[i], Math.max(-1, Math.min(1, raw[i] * gain)), f.dt, seconds);
      return out;
    },
  };
}
