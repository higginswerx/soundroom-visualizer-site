// Midnight Line — the round cover over its own blurred glow, with the song's waveform drawn as a
// fine line of light straight across the frame, passing behind the cover. Two fainter echoes
// trail a moment behind, so the line leaves a soft wake as it moves.
import { helpers } from "../looks.js";
import { finish, mellow, bokeh } from "./cinema.js";
import { roundCover3D } from "./cover-kit.js";
import { glowLine, waveShape } from "./wave-kit.js";

export default {
  id: "xmas-midnight-line",
  name: "Midnight Line",
  about: "Your song's waveform as a line of light passing behind your cover",
  options: [
    { key: "amount", label: "Wave height", min: 0, max: 2, value: 1 },
    { key: "echo", label: "Echoes", min: 0, max: 1, value: 0.6 },
    { key: "c1", label: "Line colour", type: "color", value: "#f3d9a4" },
    { key: "c2", label: "Echo colour", type: "color", value: "#c98a52" },
  ],
  create({ THREE, scene, W, H, cover, renderer }) {
    const { ortho, backdrop, disposeAll } = helpers;
    const camera = ortho(THREE, W, H);
    const bg = backdrop(THREE, W, H, cover);
    bg.material.uniforms.uZoom.value = 1.6;

    const N = 220, R = 250, x0 = -W * 0.47, x1 = W * 0.47;
    const main = glowLine(THREE, N, { order: 2, core: 0.1 });
    const echoes = [glowLine(THREE, N, { order: 1, core: 0.08 }), glowLine(THREE, N, { order: 1, core: 0.08 })];
    const shapes = [waveShape(N, { seconds: 0.06 }), waveShape(N, { seconds: 0.22 }), waveShape(N, { seconds: 0.5 })];
    const art = roundCover3D(THREE, cover, R, { rim: "#e3c587", halo: "#ffd9a0" });
    for (const c of art.group.children) { c.renderOrder = 3; c.material.depthTest = false; }
    const dust = bokeh(THREE, { count: 40, spread: [W, H], z: 0, size: [8, 40], colors: ["#ffd9a0", "#fff2d6", "#ffb870"], order: 4 });
    scene.add(bg, echoes[0].mesh, echoes[1].mesh, main.mesh, art.group, dust.mesh);

    const post = finish(THREE, renderer, W, H, { bloom: 0.75, threshold: 0.55, grain: 0.035, vignette: 0.45, warmth: 0.07 });
    const m = mellow(), xy = new Float32Array(N * 2);
    let time = 0, drift = 0;
    const draw = (line, vals, amp, yOff, width) => {
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1), env = Math.pow(Math.sin(Math.PI * u), 0.7);
        xy[i * 2] = x0 + (x1 - x0) * u; xy[i * 2 + 1] = yOff + vals[i] * amp * env;
      }
      line.set(xy, width);
    };
    return {
      camera,
      update(f, o) {
        m.update(f, 1); time = f.t;
        const amp = (70 + m.level * 120) * o.amount;
        shapes.forEach((s) => s.update(f));
        draw(main, shapes[0].values, amp, 0, 30);
        draw(echoes[0], shapes[1].values, amp * 1.15, 0, 40);
        draw(echoes[1], shapes[2].values, amp * 1.3, 0, 48);
        main.style({ color: o.c1, amount: 0.9 + m.level * 0.6 + m.swell * 0.4 });
        echoes[0].style({ color: o.c2, core: o.c1, amount: 0.45 * o.echo });
        echoes[1].style({ color: o.c2, core: o.c2, amount: 0.25 * o.echo });
        art.update({ breathe: m.bass * 0.016 + m.swell * 0.01, glow: m.level * 0.5, rim: o.c1, haloCol: o.c1, t: f.t });
        drift += f.dt * (0.2 + m.mid * 0.3);
        dust.update({ t: f.t, glow: 0.18 + m.level * 0.35, drift });
        const u = bg.material.uniforms;
        u.uTime.value = f.t * 0.5; u.uBright.value = 0.26 + m.level * 0.1 + m.swell * 0.04; u.uHue.value = 0;
      },
      render(r, s, c) { post.render(r, s, c, time); },
      dispose() { disposeAll(scene); post.dispose(); },
    };
  },
};
