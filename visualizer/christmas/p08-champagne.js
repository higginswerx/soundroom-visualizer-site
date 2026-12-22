// Champagne — the cover framed in gold, seen through a glass of champagne: streams of bubbles rise
// at every depth (sharp little ones near the focus, big soft rings close to the lens) through a
// warm amber glow, with a fine dust of gold. The bubbles rise faster as the song builds and the
// gold catches the light on the highs.
import { finish, mellow } from "./cinema.js";
import { roundCover3D, depthField, glowWall } from "./cover-kit.js";

export default {
  id: "xmas-champagne",
  name: "Champagne",
  about: "Your cover in gold, with champagne bubbles rising all around",
  options: [
    { key: "amount", label: "How much it breathes", min: 0, max: 2, value: 1 },
    { key: "fizz", label: "Fizz", min: 0.2, max: 2, value: 1 },
    { key: "glow", label: "Champagne colour", type: "color", value: "#e8b866" },
    { key: "rim", label: "Frame colour", type: "color", value: "#e3c27c" },
  ],
  create({ THREE, scene, W, H, cover, renderer }) {
    const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
    camera.position.set(0, 0, 14);
    scene.background = new THREE.Color(0x020100);
    const wall = glowWall(THREE, { dist: 44, camZ: 14, color: "#4a2a08", center: [0.5, 0.35], spread: 1.4 });
    // Bubbles rise in loose streams: x positions cluster around a few "nucleation" points.
    const N = 2600, P = new Float32Array(N * 3), streams = Array.from({ length: 40 }, () => [(Math.random() - 0.5) * 34, 11 - Math.random() * 40]);
    for (let i = 0; i < N; i++) {
      const st = streams[i % streams.length];
      P[i * 3] = st[0] + (Math.random() - 0.5) * (i % 4 === 0 ? 3 : 0.25); P[i * 3 + 1] = (Math.random() - 0.5) * 20; P[i * 3 + 2] = st[1] + (Math.random() - 0.5) * 0.5;
    }
    const bubbles = depthField(THREE, { count: N, positions: P, box: [34, 20, 40], zNear: 11, palette: ["#fff3d8", "#ffe1a6", "#ffd080"], sizes: [0.4, 1.3], aperture: 24, order: 1, shape: "bubble", sway: 0.12 });
    const dust = depthField(THREE, { count: 3000, box: [34, 20, 40], zNear: 11, palette: ["#e8b866", "#fff0c8", "#d69a3c"], sizes: [0.3, 0.8], aperture: 24, order: 1 });
    const art = roundCover3D(THREE, cover, 2.0, { rim: "#e3c27c", halo: "#ffcf8a" });
    for (const c of art.group.children) c.renderOrder = 2;
    scene.add(wall, bubbles.mesh, dust.mesh, art.group);
    const post = finish(THREE, renderer, W, H, { bloom: 0.6, threshold: 0.6, grain: 0.035, vignette: 0.5, warmth: 0.1 });
    const m = mellow();
    let rise = 0, drift = 0, time = 0;
    return {
      camera,
      update(f, o) {
        m.update(f, o.amount); time = f.t;
        rise += f.dt * (0.7 + m.level * 1.2 + m.swell * 0.4) * o.fizz;
        drift += f.dt * (0.08 + m.mid * 0.1);
        bubbles.update({ t: f.t, fall: -rise, glow: 1.8 + m.level * 1.2 });
        dust.update({ t: f.t, fall: -rise * 0.15, swirl: drift, glow: 0.7 + m.level * 0.7, sparkle: m.high * 2 });
        art.update({ breathe: m.bass * 0.018 + m.swell * 0.01, glow: m.level * 0.5, rim: o.rim, haloCol: o.glow, t: f.t });
        wall.material.uniforms.uCol.value.set(o.glow).multiplyScalar(0.05 + m.level * 0.03);
        camera.position.set(Math.sin(f.t * 0.04) * 0.5, Math.sin(f.t * 0.03) * 0.25, 14 - m.level * 0.3);
        camera.lookAt(0, 0, 0);
      },
      render(r, s, c) { post.render(r, s, c, time); },
      dispose() {
        scene.traverse((ob) => { ob.geometry?.dispose(); for (const mt of [].concat(ob.material || [])) mt.dispose(); });
        post.dispose(); scene.background = null;
      },
    };
  },
};
