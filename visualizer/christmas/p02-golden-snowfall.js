// Golden Snowfall — the round cover in the middle of a deep, slow field of gold glitter (tinted
// with the cover's own colours) and soft snow. Near flakes melt into big out-of-focus discs, far
// ones are fine sparkle. The light swells with the level, the field drifts toward you as the
// song builds, the highs make the glitter twinkle, and the cover breathes gently.
import { finish, mellow, ease } from "./cinema.js";
import { coverPalette, roundCover3D, depthField } from "./cover-kit.js";

export default {
  id: "xmas-golden-snowfall",
  name: "Golden Snowfall",
  about: "Your cover in a deep, slow field of gold glitter and snow",
  options: [
    { key: "amount", label: "How much it breathes", min: 0, max: 2, value: 1 },
    { key: "snow", label: "Snow", min: 0, max: 1, value: 0.7 },
    { key: "gold", label: "Glitter colour", type: "color", value: "#e9b456" },
    { key: "rim", label: "Rim colour", type: "color", value: "#d9b26a" },
  ],
  create({ THREE, scene, W, H, cover, coverImage, renderer }) {
    const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
    camera.position.set(0, 0, 14);
    scene.background = new THREE.Color(0x010101);

    const pal = (gold) => [gold, gold, "#fff1cf", "#f6c77a", ...coverPalette(coverImage, [], 4)];
    let goldKey = "#e9b456";
    const glitter = depthField(THREE, { count: 10000, box: [34, 20, 40], zNear: 11, palette: pal(goldKey), sizes: [0.7, 2.0], aperture: 26, order: 1 });
    const snow = depthField(THREE, { count: 700, box: [34, 20, 40], zNear: 11, palette: ["#ffffff", "#eef4ff"], sizes: [0.9, 2.4], aperture: 26, order: 3, shape: "flake" });
    const art = roundCover3D(THREE, cover, 1.9, { rim: "#d9b26a", halo: "#ffcf8a" });
    art.group.renderOrder = 2; for (const c of art.group.children) c.renderOrder = 2;

    scene.add(glitter.mesh, art.group, snow.mesh);
    const post = finish(THREE, renderer, W, H, { bloom: 0.55, threshold: 0.6, grain: 0.035, vignette: 0.45, warmth: 0.09 });
    const m = mellow();
    let fall = 0, swirl = 0, toward = 0, time = 0, look = 0;

    return {
      camera,
      update(f, o) {
        m.update(f, o.amount); time = f.t;
        if (o.gold !== goldKey) { goldKey = o.gold; glitter.recolor(pal(goldKey)); }
        fall += f.dt * (0.18 + m.mid * 0.25);
        swirl += f.dt * (0.25 + m.mid * 0.3);
        toward += f.dt * (0.35 + m.level * 1.1 + m.swell * 0.6);
        glitter.update({ t: f.t, fall: fall * 0.4, swirl, toward, glow: 0.95 + m.level * 1.0 + m.swell * 0.3, sparkle: m.high * 1.5 });
        snow.update({ t: f.t, fall: fall * 1.6, swirl: swirl * 0.3, toward: toward * 0.3, glow: (0.7 + m.level * 0.4) * o.snow });
        snow.mesh.visible = o.snow > 0.01;
        art.update({ breathe: m.bass * 0.025 + m.swell * 0.012, glow: m.level * 0.6 + m.swell * 0.3, rim: o.rim, haloCol: o.gold, t: f.t });
        // The camera floats very slightly, like a handheld shot on a tripod head.
        look = ease(look, m.level, f.dt, 2);
        camera.position.set(Math.sin(f.t * 0.05) * 0.5, Math.sin(f.t * 0.037) * 0.3, 14 - look * 0.4);
        camera.lookAt(0, 0, 0);
      },
      render(renderer, scn, cam) { post.render(renderer, scn, cam, time); },
      dispose() {
        scene.traverse((o) => { o.geometry?.dispose(); for (const mt of [].concat(o.material || [])) mt.dispose(); });
        post.dispose(); scene.background = null;
      },
    };
  },
};
