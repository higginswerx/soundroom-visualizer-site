// Silk Ribbon — two long ribbons of satin drift and fold in slow curves around the cover, passing
// behind and in front of it, catching real light with a soft sheen. Behind, warm lights glow out
// of focus. The ribbons flow faster and lift higher as the music swells.
import { finish, mellow, ease, bokeh, studioEnvironment } from "./cinema.js";
import { roundCover3D, glowWall } from "./cover-kit.js";

export default {
  id: "xmas-silk-ribbon",
  name: "Silk Ribbon",
  about: "Satin ribbons drifting in slow curves around your cover",
  options: [
    { key: "amount", label: "How much it flows", min: 0, max: 2, value: 1 },
    { key: "c1", label: "Ribbon colour", type: "color", value: "#9e1424" },
    { key: "c2", label: "Second ribbon", type: "color", value: "#d4a95a" },
    { key: "lights", label: "Lights behind", type: "color", value: "#ffc27a" },
  ],
  create({ THREE, scene, W, H, cover, renderer }) {
    const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
    camera.position.set(0, 0, 14);
    const envRT = studioEnvironment(THREE, renderer, { warm: "#ffdcb0", cool: "#9fb6e0", accents: ["#ffb070", "#ffe8c8"] });
    scene.environment = envRT.texture; scene.environmentIntensity = 0.6;
    scene.background = new THREE.Color(0x020101);
    const wall = glowWall(THREE, { dist: 44, camZ: 14, color: "#24140a", center: [0.5, 0.5], spread: 1.1 });
    const far = bokeh(THREE, { count: 60, spread: [44, 24], z: -26, size: [60, 200], colors: ["#ffc27a", "#ffe2b8", "#ff9a52", "#c83a2c"], order: 1 });

    const art = roundCover3D(THREE, cover, 2.1, { rim: "#d4a95a", halo: "#ffcf8a" });
    for (const c of art.group.children) { c.renderOrder = 2; }
    const SEG = 220, WS = 10;
    const ribbon = (color, phase) => {
      const geo = new THREE.PlaneGeometry(1, 1, SEG, WS);
      const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.05, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide, clearcoat: 0.3, clearcoatRoughness: 0.4 });
      const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 4;
      return { geo, mat, mesh, phase };
    };
    const ribbons = [ribbon(0x9e1424, 0), ribbon(0xd4a95a, 2.4)];
    const key = new THREE.DirectionalLight(0xffe4c8, 2.2); key.position.set(-5, 6, 8);
    const fill = new THREE.DirectionalLight(0x9fb6ff, 0.6); fill.position.set(6, -2, 4);
    scene.add(wall, far.mesh, art.group, ...ribbons.map((r) => r.mesh), key, fill);
    const post = finish(THREE, renderer, W, H, { bloom: 0.5, threshold: 0.7, grain: 0.035, vignette: 0.5, warmth: 0.08 });
    const m = mellow(), P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Vector3();
    let flow = 0, time = 0, lift = 0, drift = 0;
    // The ribbon's centre line: a slow loop around the cover, weaving in front and behind.
    const path = (s, ph, out) => {
      const a = s * Math.PI * 2 * 1.15 + flow * 0.25 + ph;
      const rx = 5.2 + Math.sin(s * 7 + flow * 0.3 + ph) * 0.8, ry = 2.6 + lift * 0.6;
      return out.set(Math.cos(a) * rx + (s - 0.5) * 3, Math.sin(a * 1.0 + ph) * ry + Math.sin(s * 5 + flow * 0.4) * 0.7, Math.sin(a) * 2.6 + Math.cos(s * 3 + flow * 0.2 + ph));
    };
    return {
      camera,
      update(f, o) {
        m.update(f, o.amount); time = f.t;
        flow += f.dt * (0.35 + m.level * 0.5 + m.swell * 0.3) * Math.max(0.2, o.amount);
        lift = ease(lift, m.level * o.amount, f.dt, 1.2);
        drift += f.dt * 0.2;
        ribbons[0].mat.color.set(o.c1); ribbons[1].mat.color.set(o.c2);
        for (const r of ribbons) {
          const pos = r.geo.attributes.position;
          for (let i = 0; i <= SEG; i++) {
            const s = i / SEG;
            path(s, r.phase, P); path(Math.min(1, s + 0.002), r.phase, Q); T.subVectors(Q, P).normalize();
            // Twist the ribbon slowly along its length.
            const tw = s * 5 + flow * 0.4 + r.phase;
            N.set(0, 0, 1).cross(T).normalize();
            B.crossVectors(T, N).normalize();
            const cx = Math.cos(tw), sx = Math.sin(tw);
            const wx = N.x * cx + B.x * sx, wy = N.y * cx + B.y * sx, wz = N.z * cx + B.z * sx;
            const width = 0.55 * Math.min(1, s * 12, (1 - s) * 12);
            for (let j = 0; j <= WS; j++) {
              const v = (j / WS - 0.5) * width;
              pos.setXYZ(j * (SEG + 1) + i, P.x + wx * v, P.y + wy * v, P.z + wz * v);
            }
          }
          pos.needsUpdate = true; r.geo.computeVertexNormals();
        }
        far.update({ t: f.t, glow: 0.3 + m.level * 0.6 + m.swell * 0.8, drift });
        key.intensity = 2.2 + m.swell * 1.4;
        far.mesh.material.uniforms.uT.value = f.t;
        art.update({ breathe: m.bass * 0.016, glow: m.level * 0.5, rim: o.c2, haloCol: o.lights, t: f.t });
        camera.position.set(Math.sin(f.t * 0.035) * 0.6, Math.sin(f.t * 0.045) * 0.3, 14 - m.level * 0.3);
        camera.lookAt(0, 0, 0);
      },
      render(r, s, c) { post.render(r, s, c, time); },
      dispose() {
        scene.traverse((ob) => { ob.geometry?.dispose(); for (const mt of [].concat(ob.material || [])) mt.dispose(); });
        post.dispose(); envRT.dispose(); scene.environment = null; scene.background = null;
      },
    };
  },
};
