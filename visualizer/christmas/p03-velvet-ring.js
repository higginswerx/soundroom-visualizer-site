// Velvet Ring — the cover, blurred into a slow velvet backdrop, with the round cover in front and
// a fine ring of light lines around it that rise and settle with the music (smoothly, never
// jittery). A few warm specks of dust drift through the light.
import { helpers } from "../looks.js";
import { finish, mellow, ease, bokeh } from "./cinema.js";
import { roundCover3D } from "./cover-kit.js";

export default {
  id: "xmas-velvet-ring",
  name: "Velvet Ring",
  about: "A fine ring of light around your cover, over the cover blurred into velvet",
  options: [
    { key: "amount", label: "Ring height", min: 0, max: 2, value: 1 },
    { key: "spin", label: "Slow turn", min: 0, max: 1, value: 0.3 },
    { key: "c1", label: "Ring colour", type: "color", value: "#f3d9a4" },
    { key: "c2", label: "Ring colour, highs", type: "color", value: "#ffffff" },
  ],
  create({ THREE, scene, W, H, cover, renderer }) {
    const { ortho, backdrop, disposeAll } = helpers;
    const camera = ortho(THREE, W, H);
    const bg = backdrop(THREE, W, H, cover);
    bg.material.uniforms.uZoom.value = 1.5;

    const R = 300, N = 180;
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uGlow: { value: 1 } },
      vertexShader: `attribute float aT; varying vec2 vUv; varying float vT;
        void main(){ vUv = uv; vT = aT; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uC1, uC2; uniform float uGlow; varying vec2 vUv; varying float vT;
        void main(){
          float edge = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
          float tip = smoothstep(1.0, 0.7, vUv.y) * (0.55 + 0.45 * smoothstep(0.0, 0.25, vUv.y));
          vec3 c = mix(uC1, uC2, vT);
          gl_FragColor = vec4(c * edge * tip * uGlow, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const lines = new THREE.InstancedMesh(geo, mat, N);
    const aT = new Float32Array(N);
    for (let i = 0; i < N; i++) aT[i] = Math.abs(((i / N) * 2) % 2 - 1);
    geo.setAttribute("aT", new THREE.InstancedBufferAttribute(aT, 1));
    lines.renderOrder = 2; lines.frustumCulled = false;

    const art = roundCover3D(THREE, cover, R - 14, { rim: "#e3c587", halo: "#ffd9a0" });
    for (const c of art.group.children) { c.renderOrder = 3; c.material.depthTest = false; }
    const dust = bokeh(THREE, { count: 46, spread: [W, H], z: 0, size: [8, 46], colors: ["#ffd9a0", "#fff2d6", "#ffb870"], order: 4 });

    scene.add(bg, lines, art.group, dust.mesh);
    const post = finish(THREE, renderer, W, H, { bloom: 0.7, threshold: 0.6, grain: 0.035, vignette: 0.4, warmth: 0.07 });
    const m = mellow(), bars = new Float32Array(N), mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    let rot = 0, time = 0, drift = 0;
    return {
      camera,
      update(f, o) {
        m.update(f, 1); time = f.t;
        rot += f.dt * 0.05 * o.spin;
        for (let i = 0; i < N; i++) {
          // Mirror the spectrum so the ring is balanced left and right; lows at the bottom.
          const u = i / N, sym = Math.abs(u * 2 - 1);
          const band = Math.min(52, Math.floor(2 + (1 - sym) * 50));
          const target = Math.pow(f.spectrum[band], 1.6) * 150 * o.amount;
          bars[i] = ease(bars[i], target, f.dt, target > bars[i] ? 0.08 : 0.35);
          const a = u * Math.PI * 2 + rot - Math.PI / 2;
          const len = 6 + bars[i], r = R + 10;
          pos.set(Math.cos(a) * r, Math.sin(a) * r, 0);
          q.setFromAxisAngle(z, a - Math.PI / 2);
          mtx.compose(pos, q, sc.set(3.2, len, 1));
          lines.setMatrixAt(i, mtx);
        }
        lines.instanceMatrix.needsUpdate = true;
        mat.uniforms.uC1.value.set(o.c1); mat.uniforms.uC2.value.set(o.c2); mat.uniforms.uGlow.value = 0.85 + m.level * 0.5;
        art.update({ breathe: m.bass * 0.018 + m.swell * 0.01, glow: m.level * 0.5, rim: o.c1, haloCol: o.c1, t: f.t });
        art.group.rotation.z = 0;
        drift += f.dt * (0.2 + m.mid * 0.3);
        dust.update({ t: f.t, glow: 0.2 + m.level * 0.4, drift });
        const u = bg.material.uniforms;
        u.uTime.value = f.t * 0.6; u.uBright.value = 0.34 + m.level * 0.12 + m.swell * 0.04; u.uHue.value = 0;
      },
      render(r, s, c) { post.render(r, s, c, time); },
      dispose() { disposeAll(scene); post.dispose(); },
    };
  },
};
