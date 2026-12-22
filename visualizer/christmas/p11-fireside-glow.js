// Fireside Glow — the cover in the warm light of an unseen fire: firelight flickers across it from
// below, embers drift up past it at every depth (sharp sparks close to it, soft orange glows near
// the lens), and the room behind is the cover itself, blurred and glowing amber. The fire breathes
// with the level and throws up more sparks on the beat.
import { helpers } from "../looks.js";
import { finish, mellow, ease } from "./cinema.js";
import { roundCover3D, depthField, glowWall, coverBackdrop3D } from "./cover-kit.js";

export default {
  id: "xmas-fireside",
  name: "Fireside Glow",
  about: "Your cover in flickering firelight, with embers drifting up",
  options: [
    { key: "amount", label: "How much it breathes", min: 0, max: 2, value: 1 },
    { key: "embers", label: "Embers", min: 0, max: 2, value: 1 },
    { key: "fire", label: "Fire colour", type: "color", value: "#ff8a3a" },
    { key: "rim", label: "Frame colour", type: "color", value: "#c99a55" },
  ],
  create({ THREE, scene, W, H, cover, renderer }) {
    const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
    camera.position.set(0, 0, 14);
    const bg = coverBackdrop3D(THREE, helpers, cover, { dist: 44, camZ: 14, zoom: 1.7 });
    const glow = glowWall(THREE, { dist: 43, camZ: 14, color: "#ff8a3a", center: [0.5, -0.05], spread: 0.9, additive: true });
    const embers = depthField(THREE, { count: 1400, box: [30, 20, 34], zNear: 11, palette: ["#ff8a3a", "#ffb15a", "#ff5a1e", "#ffd08a"], sizes: [0.22, 0.6], aperture: 26, order: 3, sway: 0.6 });
    const art = roundCover3D(THREE, cover, 2.1, { rim: "#c99a55", halo: "#ff9a4a" });
    for (const c of art.group.children) c.renderOrder = 2;
    scene.add(bg, glow, embers.mesh, art.group);

    const post = finish(THREE, renderer, W, H, { bloom: 0.7, threshold: 0.55, grain: 0.045, vignette: 0.55, warmth: 0.14 });
    const m = mellow(), tint = new THREE.Color(), fireCol = new THREE.Color();
    let rise = 0, time = 0, kick = 0;
    return {
      camera,
      update(f, o) {
        m.update(f, o.amount); time = f.t;
        // Firelight flicker: a few slow and fast waves, never strobing.
        const n = Math.sin(f.t * 5.3) * 0.35 + Math.sin(f.t * 8.9 + 1.3) * 0.2 + Math.sin(f.t * 1.7) * 0.45;
        const flame = 0.75 + m.level * 0.35 + n * 0.08;
        kick = ease(kick, m.swell, f.dt, 0.6);
        rise += f.dt * (0.9 + m.level * 0.8 + kick * 1.2) * Math.max(0.2, o.embers);
        embers.update({ t: f.t, fall: -rise, swirl: Math.sin(f.t * 0.2) * 0.8, glow: (1.6 + m.level * 1.5 + m.swell * 2.2) * o.embers, sparkle: 1.2 });
        embers.mesh.visible = o.embers > 0.02;
        fireCol.set(o.fire);
        tint.setRGB(1, 0.9, 0.8).lerp(fireCol, 0.25).multiplyScalar(0.8 + flame * 0.3);
        art.update({ breathe: m.bass * 0.016 + kick * 0.008, glow: m.level * 0.6, rim: o.rim, haloCol: o.fire, t: f.t, tint });
        const u = bg.material.uniforms;
        u.uTime.value = f.t * 0.4; u.uBright.value = 0.12 + flame * 0.08; u.uHue.value = 0;
        glow.material.uniforms.uCol.value.copy(fireCol);
        glow.material.uniforms.uAmt.value = 0.22 * (flame + m.swell * 0.7);
        camera.position.set(Math.sin(f.t * 0.035) * 0.5, Math.sin(f.t * 0.05) * 0.2, 14 - m.level * 0.3);
        camera.lookAt(0, 0, 0);
      },
      render(r, s, c) { post.render(r, s, c, time); },
      dispose() { helpers.disposeAll(scene); post.dispose(); },
    };
  },
};
