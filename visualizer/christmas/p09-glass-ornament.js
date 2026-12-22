// Glass Ornament — a large, hand-blown glass bauble hangs on a fine ribbon, with the cover printed
// on its front like a keepsake. Real reflections slide over the glass as it turns a little on its
// thread; behind it, tree lights melt into bokeh. The ornament sways gently with the music and the
// lights behind swell with the level.
import { finish, mellow, ease, studioEnvironment, pulseBus, coverBlend } from "./cinema.js";
import { coverPalette, depthField, glowWall } from "./cover-kit.js";

export default {
  id: "xmas-ornament",
  name: "Glass Ornament",
  about: "Your cover printed on a glossy glass ornament, tree lights behind",
  options: [
    { key: "amount", label: "How much it sways", min: 0, max: 2, value: 1 },
    { key: "glass", label: "Glass colour", type: "color", value: "#7d0f1a" },
    { key: "cap", label: "Cap colour", type: "color", value: "#d7b46a" },
    { key: "lights", label: "Lights behind", type: "color", value: "#ffc27a" },
  ],
  create({ THREE, scene, W, H, cover, coverImage, renderer }) {
    const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);
    camera.position.set(0, 0, 10);
    const envRT = studioEnvironment(THREE, renderer, { warm: "#ffd2a0", cool: "#8fb0e0", accents: ["#ff9a50", "#ffe0b0"] });
    scene.environment = envRT.texture;
    scene.background = new THREE.Color(0x010101);

    const wall = glowWall(THREE, { dist: 40, camZ: 10, fov: 30, color: "#1c1008", center: [0.5, 0.5], spread: 1.2 });
    const lp = (c) => [c, c, c, "#fff0d6", "#d8352f", "#3aa86a", ...coverPalette(coverImage, [], 2)];
    let lightKey = "#ffc27a";
    const lights = depthField(THREE, { count: 320, box: [44, 26, 20], zNear: -12, palette: lp(lightKey), sizes: [1.6, 3.0], aperture: 120, order: 1, sway: 0.05 });

    // The ornament: dark glass with a mirror finish, a printed round of the cover, a gold cap.
    const R = 1.75;
    const pivot = new THREE.Group(); pivot.position.y = 3.6;
    const orb = new THREE.Group(); orb.position.y = -3.6 + 0.1; pivot.add(orb);
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x7d0f1a, metalness: 0.65, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 });
    orb.add(new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), glassMat));
    // The print: a front cap of the sphere, projected straight on so the cover isn't distorted.
    const capGeo = new THREE.SphereGeometry(R * 1.003, 128, 96, Math.PI / 2 - 0.9, 1.8, Math.PI / 2 - 0.9, 1.8);
    const pa = capGeo.attributes.position, uv = capGeo.attributes.uv, k = R * 0.62;
    for (let i = 0; i < pa.count; i++) uv.setXY(i, pa.getX(i) / k * 0.5 + 0.5, pa.getY(i) / k * 0.5 + 0.5);
    const am = document.createElement("canvas"); am.width = am.height = 256;
    const g = am.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, 256, 256);
    const grad = g.createRadialGradient(128, 128, 118, 128, 128, 126); grad.addColorStop(0, "#fff"); grad.addColorStop(1, "#000");
    g.fillStyle = grad; g.beginPath(); g.arc(128, 128, 126, 0, Math.PI * 2); g.fill();
    const alphaTex = new THREE.CanvasTexture(am);
    const printMat = new THREE.MeshPhysicalMaterial({ map: cover, alphaMap: alphaTex, ...coverBlend(THREE), emissive: 0xffffff, emissiveMap: cover, emissiveIntensity: 0.6, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.6 });
    const print = new THREE.Mesh(capGeo, printMat); orb.add(print);
    // A thin gold ring around the print.
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xd7b46a, metalness: 1, roughness: 0.25 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(k * 0.985, 0.025, 16, 160), ringMat);
    ring.position.z = Math.sqrt(R * R - k * k) + 0.005; orb.add(ring);
    // Cap and loop.
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd7b46a, metalness: 1, roughness: 0.3 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.42, 48), capMat); cap.position.y = R + 0.12; orb.add(cap);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 12, 48), capMat); lip.rotation.x = Math.PI / 2; lip.position.y = R - 0.08; orb.add(lip);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 12, 32), capMat); loop.position.y = R + 0.42; orb.add(loop);
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 3.6 - R - 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x8a1a22, roughness: 0.7 }));
    thread.position.y = -(3.6 - R - 0.5) / 2; pivot.add(thread);

    const key = new THREE.DirectionalLight(0xffe0c0, 1.6); key.position.set(-4, 5, 6);
    const rim = new THREE.DirectionalLight(0x9fbfff, 0.8); rim.position.set(5, 2, -4);
    scene.add(wall, lights.mesh, pivot, key, rim, new THREE.AmbientLight(0x221812, 0.5));
    const post = finish(THREE, renderer, W, H, { bloom: 0.6, threshold: 0.7, grain: 0.035, vignette: 0.5, warmth: 0.08 });
    const m = mellow();
    let time = 0, sway = 0, turn = 0;
    return {
      camera,
      update(f, o) {
        m.update(f, 1); time = f.t;
        if (o.lights !== lightKey) { lightKey = o.lights; lights.recolor(lp(lightKey)); }
        glassMat.color.set(o.glass); capMat.color.set(o.cap); ringMat.color.set(o.cap);
        sway = ease(sway, (Math.sin(f.t * 0.6) * 0.04 + m.swell * 0.02) * o.amount, f.dt, 0.6);
        pivot.rotation.z = sway;
        turn = Math.sin(f.t * 0.17) * 0.32 * o.amount;
        orb.rotation.y = turn;
        orb.scale.setScalar(1 + m.swell * 0.025 + m.bass * 0.01 + pulseBus.bounce * 0.025);
        lights.update({ t: f.t, glow: 1.6 + m.level * 1.6 + m.swell * 1.0, sparkle: 0.3 + m.high * 1.2, focus: 10 });
        camera.position.set(Math.sin(f.t * 0.03) * 0.4, 0.1 + Math.sin(f.t * 0.045) * 0.15, 10 - m.level * 0.25);
        camera.lookAt(0, 0, 0);
      },
      render(r, s, c) { post.render(r, s, c, time); },
      dispose() {
        scene.traverse((ob) => { ob.geometry?.dispose(); for (const mt of [].concat(ob.material || [])) mt.dispose(); });
        alphaTex.dispose(); post.dispose(); envRT.dispose(); scene.environment = null; scene.background = null;
      },
    };
  },
};
