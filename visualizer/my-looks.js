// Your own looks. Each one is an entry in MY_LOOKS; the Make a video page and the live page show
// it with the built-in ones, by itself. LOOKS.md explains every part, with a prompt for an AI
// builder. Open make-video.html?look=<id> to try one.
//
// The shape:
//   id        short and unique, letters and dashes (used in live.html?look=<id>)
//   name      what the picker shows
//   about     one line under the name
//   options   the settings people can change: sliders { key, label, min, max, value } and
//             colours { key, label, type: "color", value: "#rrggbb" }. They arrive in update as opts.
//   create({ THREE, scene, W, H, cover, coverImage, can })
//             builds the scene once. The frame is W x H (1920 x 1080); with helpers.ortho the
//             middle is 0,0 and one unit is one pixel. cover is the cover art as a texture.
//             Returns { camera, update(f, opts), dispose() }.
//   update(f, opts) runs every frame. Move things with f's numbers, all 0 to 1:
//             f.level, f.bass, f.mid, f.high, f.beat (1 on a beat, fading), f.hit (true on the
//             beat's frame), f.spectrum (64 bands, low to high), f.wave (256 points, -1 to 1),
//             f.t (seconds since the start) and f.dt (seconds since the last frame).
//             Use f.t and f.dt for time, never the clock: videos are made faster than real time.

import { helpers } from "./looks.js";
import { CHRISTMAS_LOOKS } from "./christmas/index.js";

export const MY_LOOKS = [
  ...CHRISTMAS_LOOKS,
  // An example to copy: classic equalizer bars with falling peak caps and a reflection.
  {
    id: "equalizer", name: "Equalizer", about: "Bars across the screen with falling peak caps and a reflection",
    options: [
      { key: "amount", label: "Bar height", min: 0, max: 2, value: 1 },
      { key: "c1", label: "Colour, low notes", type: "color", value: "#ff3d7f" },
      { key: "c2", label: "Colour, high notes", type: "color", value: "#ffd21f" },
    ],
    create({ THREE, scene, W, H, cover }) {
      const { ortho, backdrop, layer, disposeAll } = helpers;
      const camera = ortho(THREE, W, H);
      const bg = backdrop(THREE, W, H, cover);              // the cover, blurred, filling the frame
      const N = 48, gap = 8, width = (W * 0.8 - gap * (N - 1)) / N;
      const left = -W * 0.4 + width / 2, floor = -H * 0.05, tall = H * 0.42;
      const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);   // grows up from its base
      const bars = layer(new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), N), 2);
      const mirror = layer(new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22 }), N), 1);
      const caps = layer(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), N), 3);
      const line = layer(new THREE.Mesh(new THREE.PlaneGeometry(W * 0.82, 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 })), 2);
      line.position.y = floor;
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < N; i++) { bars.setColorAt(i, white); mirror.setColorAt(i, white); }   // colours per bar
      scene.add(bg, mirror, bars, caps, line);

      const peaks = new Float32Array(N), m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
      const up = new THREE.Quaternion(), down = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
      const c = new THREE.Color(), c1 = new THREE.Color(), c2 = new THREE.Color();
      return {
        camera,
        update(f, o) {
          c1.set(o.c1); c2.set(o.c2);
          for (let i = 0; i < N; i++) {
            const v = f.spectrum[Math.floor((i / N) * 56)];
            const h = 6 + Math.pow(v, 1.4) * tall * o.amount;
            peaks[i] = Math.max(h, peaks[i] - f.dt * tall * 0.6);   // caps fall back slowly
            const x = left + i * (width + gap);
            bars.setMatrixAt(i, m.compose(p.set(x, floor, 0), up, s.set(width, h, 1)));
            mirror.setMatrixAt(i, m.compose(p.set(x, floor, 0), down, s.set(width, h * 0.6, 1)));
            caps.setMatrixAt(i, m.compose(p.set(x, floor + peaks[i] + 10, 0), up, s.set(width, 6, 1)));
            c.copy(c1).lerp(c2, i / (N - 1));
            bars.setColorAt(i, c); mirror.setColorAt(i, c);
          }
          for (const mesh of [bars, mirror, caps]) mesh.instanceMatrix.needsUpdate = true;
          bars.instanceColor.needsUpdate = true; mirror.instanceColor.needsUpdate = true;
          line.material.opacity = 0.3 + f.beat * 0.5;
          bg.material.uniforms.uTime.value = f.t;
          bg.material.uniforms.uBright.value = 0.18 + f.level * 0.15 + f.beat * 0.1;
        },
        dispose: () => disposeAll(scene),
      };
    },
  },
];
