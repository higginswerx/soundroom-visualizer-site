// Hi-Fi Glow — the round cover on the left; to its right, a row of soft light bars that grow up
// and down from a centre line with the music (lows on the left, highs on the right), threaded by a
// fine line of the waveform. Like the meter on a good amplifier, seen in low light.
import { helpers } from "../looks.js";
import { finish, mellow, ease, bokeh } from "./cinema.js";
import { roundCover3D } from "./cover-kit.js";
import { glowLine, waveShape } from "./wave-kit.js";

export default {
  id: "xmas-hifi-glow",
  name: "Hi-Fi Glow",
  about: "Your cover beside soft bars of light that rise and fall with the music",
  options: [
    { key: "amount", label: "Bar height", min: 0, max: 2, value: 1 },
    { key: "line", label: "Wave line", min: 0, max: 1, value: 0.7 },
    { key: "c1", label: "Bar colour", type: "color", value: "#f0c987" },
    { key: "c2", label: "Bar colour, highs", type: "color", value: "#ffe6bd" },
  ],
  create({ THREE, scene, W, H, cover, renderer }) {
    const { ortho, backdrop, disposeAll } = helpers;
    const camera = ortho(THREE, W, H);
    const bg = backdrop(THREE, W, H, cover);
    bg.material.uniforms.uZoom.value = 1.6;

    const R = 270, CX = -470, NB = 34, BX0 = -110, BX1 = 840, gap = (BX1 - BX0) / (NB - 1);
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uGlow: { value: 1 } },
      vertexShader: `attribute float aT; varying vec2 vUv; varying float vT;
        void main(){ vUv = uv; vT = aT; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uC1, uC2; uniform float uGlow; varying vec2 vUv; varying float vT;
        void main(){
          float side = smoothstep(0.0, 0.4, vUv.x) * smoothstep(1.0, 0.6, vUv.x);
          float d = abs(vUv.y * 2.0 - 1.0);
          float body = smoothstep(1.0, 0.8, d) * (0.55 + 0.45 * (1.0 - d));
          vec3 c = mix(uC1, uC2, vT);
          gl_FragColor = vec4(c * side * body * uGlow, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const bars = new THREE.InstancedMesh(geo, mat, NB);
    const aT = new Float32Array(NB); for (let i = 0; i < NB; i++) aT[i] = i / (NB - 1);
    geo.setAttribute("aT", new THREE.InstancedBufferAttribute(aT, 1));
    bars.renderOrder = 2; bars.frustumCulled = false;

    const NL = 180, line = glowLine(THREE, NL, { order: 3, core: 0.1 }), shape = waveShape(NL, { seconds: 0.07 });
    const art = roundCover3D(THREE, cover, R, { rim: "#e3c587", halo: "#ffd9a0" });
    art.group.position.x = CX;
    for (const c of art.group.children) { c.renderOrder = 4; c.material.depthTest = false; }
    const dust = bokeh(THREE, { count: 36, spread: [W, H], z: 0, size: [8, 40], colors: ["#ffd9a0", "#fff2d6", "#ffb870"], order: 5 });
    scene.add(bg, bars, line.mesh, art.group, dust.mesh);

    const post = finish(THREE, renderer, W, H, { bloom: 0.7, threshold: 0.6, grain: 0.035, vignette: 0.42, warmth: 0.07 });
    const m = mellow(), hts = new Float32Array(NB), xy = new Float32Array(NL * 2), mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    let time = 0, drift = 0;
    return {
      camera,
      update(f, o) {
        m.update(f, 1); time = f.t;
        for (let i = 0; i < NB; i++) {
          const band = Math.min(54, Math.floor(2 + Math.pow(i / (NB - 1), 0.85) * 52));
          const target = 10 + Math.pow(f.spectrum[band], 1.7) * 280 * o.amount * (0.8 + 0.5 * i / NB);
          hts[i] = ease(hts[i], target, f.dt, target > hts[i] ? 0.07 : 0.32);
          mtx.compose(pos.set(BX0 + i * gap, 0, 0), q, sc.set(12, hts[i] * 2, 1));
          bars.setMatrixAt(i, mtx);
        }
        bars.instanceMatrix.needsUpdate = true;
        mat.uniforms.uC1.value.set(o.c1); mat.uniforms.uC2.value.set(o.c2); mat.uniforms.uGlow.value = 0.5 + m.level * 0.35 + m.swell * 0.25;
        const v = shape.update(f);
        for (let i = 0; i < NL; i++) {
          const u = i / (NL - 1), env = Math.pow(Math.sin(Math.PI * u), 0.7);
          xy[i * 2] = BX0 - 40 + (BX1 - BX0 + 80) * u; xy[i * 2 + 1] = v[i] * (30 + m.level * 60) * env;
        }
        line.set(xy, 24);
        line.style({ color: o.c2, core: "#ffffff", amount: o.line * (0.6 + m.level * 0.5) });
        art.update({ breathe: m.bass * 0.016 + m.swell * 0.01, glow: m.level * 0.5, rim: o.c1, haloCol: o.c1, t: f.t });
        drift += f.dt * (0.2 + m.mid * 0.3);
        dust.update({ t: f.t, glow: 0.16 + m.level * 0.35, drift });
        const u = bg.material.uniforms;
        u.uTime.value = f.t * 0.5; u.uBright.value = 0.28 + m.level * 0.1 + m.swell * 0.04; u.uHue.value = 0;
      },
      render(r, s, c) { post.render(r, s, c, time); },
      dispose() { disposeAll(scene); post.dispose(); },
    };
  },
};
