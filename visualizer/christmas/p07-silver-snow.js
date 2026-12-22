// Silver Snow — a quiet blue-hour snowfall. The cover, with a fine silver rim, hangs in the middle
// of real falling snow: crisp little flakes near the focus, big soft ones drifting past the lens,
// over the cover blurred into a cold, moonlit backdrop. Gusts of wind come with the mids; the
// moonlight brightens with the level.
import { helpers } from "../looks.js";
import { finish, mellow, ease } from "./cinema.js";
import { roundCover3D, depthField, glowWall, coverBackdrop3D } from "./cover-kit.js";

export default {
  id: "xmas-silver-snow",
  name: "Silver Snow",
  about: "Your cover in a quiet, moonlit snowfall",
  options: [
    { key: "amount", label: "How much it breathes", min: 0, max: 2, value: 1 },
    { key: "snow", label: "Snowfall", min: 0.2, max: 2, value: 1 },
    { key: "wind", label: "Wind", min: 0, max: 2, value: 0.6 },
    { key: "moon", label: "Moonlight", type: "color", value: "#8fb2e8" },
  ],
  create({ THREE, scene, W, H, cover, renderer }) {
    const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
    camera.position.set(0, 0, 14);
    const bg = coverBackdrop3D(THREE, helpers, cover, { dist: 44, camZ: 14, zoom: 1.6 });
    const moon = glowWall(THREE, { dist: 43, camZ: 14, color: "#8fb2e8", center: [0.62, 0.7], spread: 0.7, additive: true });
    const fine = depthField(THREE, { count: 5000, box: [34, 20, 40], zNear: 11, palette: ["#ffffff", "#e8f0ff", "#dfe8f7"], sizes: [0.35, 0.9], aperture: 22, order: 1, shape: "flake" });
    const soft = depthField(THREE, { count: 260, box: [26, 18, 8], zNear: 12, palette: ["#ffffff", "#eaf1ff"], sizes: [1.2, 2.4], aperture: 22, order: 4 });
    const art = roundCover3D(THREE, cover, 2.0, { rim: "#dfe6ee", halo: "#bcd2f5" });
    for (const c of art.group.children) c.renderOrder = 2;
    scene.add(bg, moon, fine.mesh, art.group, soft.mesh);

    const post = finish(THREE, renderer, W, H, { bloom: 0.5, threshold: 0.65, grain: 0.035, vignette: 0.5, warmth: -0.03 });
    const m = mellow();
    let fall = 0, gust = 0, wind = 0, time = 0;
    return {
      camera,
      update(f, o) {
        m.update(f, o.amount); time = f.t;
        fall += f.dt * (0.45 + m.level * 0.25) * o.snow;
        gust = ease(gust, m.mid * o.wind, f.dt, 1.5);
        wind += f.dt * (0.1 + gust * 0.8);
        fine.update({ t: f.t, fall, swirl: wind * 0.5, toward: wind * 0.3, glow: (1.4 + m.level * 0.8) * Math.min(1.4, o.snow) });
        soft.update({ t: f.t, fall: fall * 0.6, swirl: wind * 0.2, glow: 0.8 + m.level * 0.5 });
        soft.mesh.visible = o.snow > 0.3;
        art.update({ breathe: m.bass * 0.018 + m.swell * 0.01, glow: m.level * 0.5, haloCol: o.moon, t: f.t });
        const u = bg.material.uniforms;
        u.uTime.value = f.t * 0.5; u.uBright.value = 0.16 + m.level * 0.06; u.uHue.value = 0;
        moon.material.uniforms.uCol.value.set(o.moon);
        moon.material.uniforms.uAmt.value = 0.12 + m.level * 0.12 + m.swell * 0.04;
        camera.position.set(Math.sin(f.t * 0.035) * 0.6, Math.sin(f.t * 0.05) * 0.25, 14 - m.level * 0.3);
        camera.lookAt(0, 0, 0);
      },
      render(r, s, c) { post.render(r, s, c, time); },
      dispose() { helpers.disposeAll(scene); post.dispose(); },
    };
  },
};
