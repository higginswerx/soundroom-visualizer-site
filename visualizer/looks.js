// The looks. Each one is { id, name, about, options, create }.
//   options: the settings a musician could change (sliders and colours).
//   create({ THREE, scene, W, H, cover, coverImage, can }) builds the scene and returns
//   { camera, update(f, opts), dispose() }. update runs every frame with the song's measurements:
//   f.level, f.bass, f.mid, f.high (0–1), f.beat (1 on a beat, fading), f.hit (true on the beat's
//   frame), f.spectrum (64 bands, low to high), f.wave (256 samples, −1 to 1), f.t and f.dt (seconds).
// These are the built-in looks. Your own go in my-looks.js (see LOOKS.md), so updates to this file
// never touch them. The helpers below are exported for your looks to use.

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const NOISE = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

const ortho = (THREE, W, H) => new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -2000, 2000);
const disposeAll = (scene) => scene.traverse((o) => {
  o.geometry?.dispose();
  for (const m of [].concat(o.material || [])) m.dispose();
});
const layer = (mesh, order) => { mesh.renderOrder = order; mesh.material.depthTest = false; mesh.material.depthWrite = false; return mesh; };

// The cover, blurred and stretched to fill the frame, with a slow drift and a hue that can shift.
function backdrop(THREE, W, H, cover) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: cover }, uTime: { value: 0 }, uHue: { value: 0 }, uBright: { value: 0.5 }, uAspect: { value: H / W }, uZoom: { value: 1.15 } },
    vertexShader: VERT,
    fragmentShader: `uniform sampler2D map; uniform float uTime, uHue, uBright, uAspect, uZoom; varying vec2 vUv;
      vec3 hue(vec3 c, float a){ const vec3 k = vec3(0.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca); }
      void main(){
        vec2 uv = vUv - 0.5; uv.y *= uAspect; uv /= uZoom; uv += 0.5 + 0.03 * vec2(sin(uTime * 0.13), cos(uTime * 0.11));
        vec3 c = vec3(0.0);
        for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996; float r = sqrt(float(i) / 16.0) * 0.08; c += texture2D(map, uv + r * vec2(cos(a), sin(a)), 6.0).rgb; }
        c = max(hue(c / 16.0, uHue), 0.0);
        float v = length(vUv - 0.5);
        gl_FragColor = vec4(c * uBright * (1.15 - v * 1.2), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return layer(new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat), 0);
}

// A soft dark square under a picture.
function shadow(THREE, size, order) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, vertexShader: VERT, uniforms: { uOpacity: { value: 0.6 } },
    fragmentShader: `uniform float uOpacity; varying vec2 vUv; void main(){ vec2 p = abs(vUv - 0.5); float d = max(p.x, p.y);
      gl_FragColor = vec4(0.0, 0.0, 0.0, (1.0 - smoothstep(0.30, 0.5, d)) * uOpacity); }`,
  });
  return layer(new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat), order);
}

// The cover cut into a circle, with an optional coloured rim.
function roundCover(THREE, cover, size, order) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, vertexShader: VERT,
    uniforms: { map: { value: cover }, uRim: { value: new THREE.Color("#ffffff") }, uRimW: { value: 0.03 } },
    fragmentShader: `uniform sampler2D map; uniform vec3 uRim; uniform float uRimW; varying vec2 vUv;
      void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p);
        vec3 c = mix(texture2D(map, vUv).rgb, uRim, smoothstep(1.0 - uRimW - 0.01, 1.0 - uRimW, r));
        gl_FragColor = vec4(c, smoothstep(1.0, 0.99, r));
        #include <colorspace_fragment>
      }`,
  });
  return layer(new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat), order);
}

// Shared pieces for building looks: see LOOKS.md.
export const helpers = { VERT, NOISE, ortho, disposeAll, layer, backdrop, shadow, roundCover };

export const LOOKS = [
  // ---------------------------------------------------------------------------------------------
  {
    id: "pulse", name: "Cover pulse", about: "The cover breathes with the bass over a blurred copy of itself",
    options: [
      { key: "amount", label: "How hard it reacts", min: 0, max: 2, value: 1 },
      { key: "shake", label: "Shake on the beat", min: 0, max: 1, value: 0.35 },
      { key: "drift", label: "Colour drift", min: 0, max: 1, value: 0.4 },
    ],
    create({ THREE, scene, W, H, cover }) {
      const camera = ortho(THREE, W, H);
      const bg = backdrop(THREE, W, H, cover);
      const size = 640;
      const shade = shadow(THREE, size * 1.35, 1);
      const art = layer(new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: cover })), 2);
      const flash = layer(new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending })), 3);
      scene.add(bg, shade, art, flash);
      return {
        camera,
        update(f, o) {
          const s = 1 + f.bass * 0.12 * o.amount + f.beat * 0.05 * o.amount;
          const kick = f.beat * o.shake;
          art.scale.setScalar(s);
          art.rotation.z = Math.sin(f.t * 17) * kick * 0.03;
          art.position.set(Math.sin(f.t * 23) * kick * 14, Math.cos(f.t * 19) * kick * 10, 0);
          shade.scale.setScalar(s * (1 + f.bass * 0.05));
          shade.position.set(art.position.x + 10, art.position.y - 18, 0);
          bg.material.uniforms.uTime.value = f.t;
          bg.material.uniforms.uHue.value = (f.t * 0.06 + f.beat * 0.35) * o.drift;
          bg.material.uniforms.uBright.value = 0.42 + f.level * 0.35 * o.amount;
          bg.material.uniforms.uZoom.value = 1.15 + f.bass * 0.06 * o.amount;
          flash.material.opacity = f.beat * 0.07 * o.amount;
        },
        dispose: () => disposeAll(scene),
      };
    },
  },
  // ---------------------------------------------------------------------------------------------
  {
    id: "ring", name: "Ring", about: "Sound bars in a circle around a round cover",
    options: [
      { key: "amount", label: "Bar height", min: 0, max: 2, value: 1 },
      { key: "spin", label: "Spin", min: 0, max: 1, value: 0.25 },
      { key: "c1", label: "Colour, low notes", type: "color", value: "#e6007e" },
      { key: "c2", label: "Colour, high notes", type: "color", value: "#38d6ff" },
    ],
    create({ THREE, scene, W, H, cover }) {
      const camera = ortho(THREE, W, H);
      const bg = backdrop(THREE, W, H, cover);
      const R = 300, N = 120;
      const art = roundCover(THREE, cover, R * 2 - 40, 3);
      const glow = layer(new THREE.Mesh(new THREE.RingGeometry(R - 26, R - 14, 128), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending })), 2);
      const barGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
      const bars = layer(new THREE.InstancedMesh(barGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending }), N), 1);
      const holder = new THREE.Group();
      holder.add(bars, glow);
      scene.add(bg, holder, art);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), c = new THREE.Color(), c1 = new THREE.Color(), c2 = new THREE.Color();
      return {
        camera,
        update(f, o) {
          c1.set(o.c1); c2.set(o.c2);
          for (let i = 0; i < N; i++) {
            const half = i < N / 2 ? i : N - 1 - i;                     // mirrored, so the circle is symmetrical
            const v = f.spectrum[Math.floor((half / (N / 2)) * 46)];
            const len = 8 + Math.pow(v, 1.6) * 250 * o.amount;
            const a = (i / N) * Math.PI * 2;
            q.setFromAxisAngle(z, a - Math.PI / 2);
            m.compose(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0), q, new THREE.Vector3(9, len, 1));
            bars.setMatrixAt(i, m);
            bars.setColorAt(i, c.copy(c1).lerp(c2, half / (N / 2)).multiplyScalar(0.6 + v));
          }
          bars.instanceMatrix.needsUpdate = true;
          bars.instanceColor.needsUpdate = true;
          holder.rotation.z = f.t * 0.15 * o.spin;
          art.rotation.z = -f.t * 0.08 * o.spin;
          art.scale.setScalar(1 + f.bass * 0.06 * o.amount + f.beat * 0.03);
          art.material.uniforms.uRim.value.copy(c1);
          glow.material.color.copy(c1);
          glow.material.opacity = 0.25 + f.beat * 0.6;
          glow.scale.setScalar(1 + f.beat * 0.04);
          bg.material.uniforms.uTime.value = f.t;
          bg.material.uniforms.uBright.value = 0.22 + f.level * 0.2;
        },
        dispose: () => disposeAll(scene),
      };
    },
  },
  // ---------------------------------------------------------------------------------------------
  {
    id: "spray", name: "Spray tag", about: "Paint splats hit a brick wall on every beat; the cover is pasted up in the middle",
    options: [
      { key: "amount", label: "How much paint", min: 0.2, max: 2, value: 1 },
      { key: "c1", label: "Paint 1", type: "color", value: "#ff1f8f" },
      { key: "c2", label: "Paint 2", type: "color", value: "#1fd5ff" },
      { key: "c3", label: "Paint 3", type: "color", value: "#ffd21f" },
    ],
    create({ THREE, scene, W, H, cover, can }) {
      const camera = ortho(THREE, W, H);
      const wall = layer(new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.ShaderMaterial({
        uniforms: { uRes: { value: new THREE.Vector2(W, H) }, uLight: { value: 1 } }, vertexShader: VERT,
        fragmentShader: `uniform vec2 uRes; uniform float uLight; varying vec2 vUv; ${NOISE}
          void main(){
            vec2 px = vUv * uRes, b = vec2(132.0, 58.0);
            float row = floor(px.y / b.y); vec2 q = px; q.x += mod(row, 2.0) * b.x * 0.5;
            vec2 cell = floor(q / b), f = fract(q / b);
            float m = smoothstep(0.0, 0.07, f.y) * smoothstep(1.0, 0.93, f.y) * smoothstep(0.0, 0.03, f.x) * smoothstep(1.0, 0.97, f.x);
            vec3 brick = mix(vec3(0.16, 0.06, 0.04), vec3(0.30, 0.12, 0.07), hash(cell));
            float n = noise(px * 0.04) * 0.5 + noise(px * 0.25) * 0.3 + hash(floor(px * 0.5)) * 0.2;
            vec3 col = mix(vec3(0.05, 0.048, 0.045), brick * (0.7 + 0.6 * n), m);
            gl_FragColor = vec4(col * uLight * (1.25 - length(vUv - 0.5) * 1.3), 1.0);
            #include <colorspace_fragment>
          }`,
      })), 0);
      // The pasted-up poster: a paper border, the cover, and a shadow.
      const size = 560;
      const poster = new THREE.Group();
      poster.add(shadow(THREE, size * 1.3, 3), layer(new THREE.Mesh(new THREE.PlaneGeometry(size + 36, size + 36), new THREE.MeshBasicMaterial({ color: 0xeeeae2 })), 4),
        layer(new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: cover })), 5));
      poster.rotation.z = -0.045;
      // The spray can, off to the side.
      const canH = 560, canW = can ? canH * (can.image.width / can.image.height) : 1;
      const canMesh = layer(new THREE.Mesh(new THREE.PlaneGeometry(canW, canH), new THREE.MeshBasicMaterial({ map: can || null, transparent: true })), 9);
      canMesh.position.set(W / 2 - 260, -120, 0);
      canMesh.visible = !!can;
      // A pool of splats; the oldest is reused.
      const splatMat = () => new THREE.ShaderMaterial({
        transparent: true, vertexShader: VERT,
        uniforms: { uColor: { value: new THREE.Color() }, uSeed: { value: 0 }, uAge: { value: 99 }, uLife: { value: 9 } },
        fragmentShader: `uniform vec3 uColor; uniform float uSeed, uAge, uLife; varying vec2 vUv; ${NOISE}
          void main(){
            vec2 p = vUv * 2.0 - 1.0;
            float grow = smoothstep(0.0, 0.10, uAge);
            float t = atan(p.y, p.x); vec2 cs = vec2(cos(t), sin(t));
            float edge = (0.40 + 0.10 * noise(cs * 2.5 + uSeed * 7.0) + 0.06 * noise(cs * 8.0 + uSeed * 3.0)) * grow;
            float r = length(p);
            float a = smoothstep(edge, edge - 0.015, r);
            float spike = max(0.0, noise(cs * 15.0 + uSeed * 11.0) - 0.5) * 2.0;
            a = max(a, smoothstep(edge + spike * 0.35, edge + spike * 0.35 - 0.015, r) * step(0.02, spike));
            for (int i = 0; i < 12; i++) { float fi = float(i);
              float ang = hash(vec2(uSeed, fi)) * 6.2832, d = (0.52 + 0.4 * hash(vec2(fi, uSeed))) * grow, rad = 0.012 + 0.035 * hash(vec2(uSeed + fi, 1.7));
              a = max(a, smoothstep(rad, rad - 0.008, length(p - vec2(cos(ang), sin(ang)) * d))); }
            for (int i = 0; i < 4; i++) { float fi = float(i);
              float x = (hash(vec2(fi * 3.1, uSeed)) - 0.5) * edge * 1.4, w = 0.012 + 0.018 * hash(vec2(uSeed, fi * 7.0));
              float top = -sqrt(max(0.0, edge * edge - x * x)) + 0.04, len = (0.15 + 0.4 * hash(vec2(fi, uSeed * 2.0))) * smoothstep(0.1, 2.0, uAge), bottom = top - len;
              float drip = smoothstep(w, w - 0.005, abs(p.x - x)) * step(bottom, p.y) * step(p.y, top);
              a = max(a, max(drip, smoothstep(w * 1.5, w * 1.5 - 0.005, length(p - vec2(x, bottom))) * step(0.001, len))); }
            float fade = 1.0 - smoothstep(uLife * 0.6, uLife, uAge);
            float grain = 0.82 + 0.18 * hash(floor(vUv * 320.0) + uSeed);
            gl_FragColor = vec4(uColor * (0.9 + 0.2 * grain), a * fade * grain * 0.95);
            #include <colorspace_fragment>
          }`,
      });
      const splats = Array.from({ length: 40 }, () => {
        const s = layer(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), splatMat()), 1);
        s.visible = false;
        scene.add(s);
        return s;
      });
      let next = 0, canKick = 0;
      function spray(o, big) {
        const s = splats[next]; next = (next + 1) % splats.length;
        const u = s.material.uniforms;
        u.uColor.value.set([o.c1, o.c2, o.c3, "#f4f1ea"][Math.floor(Math.random() * (Math.random() < 0.15 ? 4 : 3))]);
        u.uSeed.value = Math.random() * 100;
        u.uAge.value = 0;
        u.uLife.value = 6 + Math.random() * 6;
        const sz = (big ? 300 + Math.random() * 340 : 90 + Math.random() * 140) * (0.75 + 0.35 * o.amount);
        s.scale.set(sz, sz, 1);
        s.rotation.z = (Math.random() - 0.5) * 0.4;           // drips still run roughly down
        s.position.set((Math.random() - 0.5) * W * 0.95, (Math.random() - 0.5) * H * 0.9, 0);
        s.renderOrder = Math.random() < 0.25 ? 6 : 1;         // a few land over the poster's edges
        s.visible = true;
      }
      scene.add(wall, poster, canMesh);
      return {
        camera,
        update(f, o) {
          if (f.hit) { spray(o, true); canKick = 1; if (o.amount > 1.2) spray(o, false); }
          if (f.playing && Math.random() < f.high * 0.12 * o.amount) spray(o, false);
          for (const s of splats) if (s.visible) { s.material.uniforms.uAge.value += f.dt; if (s.material.uniforms.uAge.value > s.material.uniforms.uLife.value) s.visible = false; }
          canKick *= Math.exp(-f.dt * 5);
          canMesh.rotation.z = -0.25 + Math.sin(f.t * 30) * canKick * 0.12 + f.bass * 0.05;
          canMesh.position.y = -120 + Math.sin(f.t * 2) * 10 + canKick * 18;
          poster.scale.setScalar(1 + f.bass * 0.05 + f.beat * 0.025);
          wall.material.uniforms.uLight.value = 0.85 + f.beat * 0.25 + f.level * 0.2;
        },
        dispose: () => disposeAll(scene),
      };
    },
  },
  // ---------------------------------------------------------------------------------------------
  {
    id: "neon", name: "Neon wave", about: "A glowing waveform over a sunset and a moving grid floor",
    options: [
      { key: "amount", label: "Wave height", min: 0, max: 2, value: 1 },
      { key: "speed", label: "Floor speed", min: 0, max: 2, value: 1 },
      { key: "sun1", label: "Sun, top", type: "color", value: "#ffd21f" },
      { key: "sun2", label: "Sun, bottom", type: "color", value: "#ff1f8f" },
      { key: "grid", label: "Grid and wave", type: "color", value: "#38d6ff" },
    ],
    create({ THREE, scene, W, H }) {
      const camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 500);
      camera.position.set(0, 2.4, 10);
      camera.lookAt(0, 3.2, -30);
      scene.background = new THREE.Color("#0b0418");
      const sky = new THREE.Mesh(new THREE.PlaneGeometry(400, 120), new THREE.ShaderMaterial({
        vertexShader: VERT, depthWrite: false,
        fragmentShader: `varying vec2 vUv; void main(){ vec3 c = mix(vec3(0.20, 0.02, 0.18), vec3(0.005, 0.0, 0.02), smoothstep(0.0, 0.6, vUv.y)); gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      }));
      sky.position.set(0, 40, -120);
      const sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        transparent: true, vertexShader: VERT, depthWrite: false,
        uniforms: { uTop: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uTime: { value: 0 } },
        fragmentShader: `uniform vec3 uTop, uBot; uniform float uTime; varying vec2 vUv;
          void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p);
            float cut = vUv.y < 0.5 ? step(0.35 + 0.3 * (0.5 - vUv.y), fract(vUv.y * 14.0 + uTime * 0.6)) : 1.0;
            vec3 c = mix(uBot, uTop, vUv.y);
            gl_FragColor = vec4(c * 1.4, smoothstep(1.0, 0.98, r) * cut + smoothstep(1.35, 0.95, r) * 0.25);
            #include <colorspace_fragment>
          }`,
      }));
      sun.position.set(0, 9, -90);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShaderMaterial({
        transparent: true, vertexShader: VERT, depthWrite: false,
        uniforms: { uColor: { value: new THREE.Color() }, uOff: { value: 0 }, uGlow: { value: 1 } },
        fragmentShader: `uniform vec3 uColor; uniform float uOff, uGlow; varying vec2 vUv;
          void main(){ vec2 g = vUv * vec2(50.0, 50.0); g.y -= uOff;
            vec2 d = abs(fract(g) - 0.5) / fwidth(g);
            float line = 1.0 - min(min(d.x, d.y), 1.0);
            gl_FragColor = vec4(uColor * uGlow, line * smoothstep(1.0, 0.55, vUv.y));
            #include <colorspace_fragment>
          }`,
      }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, -88);
      // The waveform: a ribbon of 256 points, drawn twice (thin and bright, wide and faint) for a glow.
      const POINTS = 256, ribbons = [];
      for (const [thick, alpha] of [[0.12, 1], [0.5, 0.25]]) {
        const pos = new Float32Array(POINTS * 2 * 3), idx = [];
        for (let i = 0; i < POINTS - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setIndex(idx);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: alpha, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        mesh.position.set(0, 0, -24);
        mesh.userData.thick = thick;
        ribbons.push(mesh);
      }
      scene.add(sky, sun, floor, ...ribbons);
      const smooth = new Float32Array(POINTS);
      let off = 0;
      return {
        camera,
        update(f, o) {
          off += f.dt * (1.2 + f.level * 5) * o.speed;
          floor.material.uniforms.uOff.value = off;
          floor.material.uniforms.uColor.value.set(o.grid);
          floor.material.uniforms.uGlow.value = 0.8 + f.beat * 1.2;
          const su = sun.material.uniforms;
          su.uTop.value.set(o.sun1); su.uBot.value.set(o.sun2); su.uTime.value = f.t;
          const ss = 44 * (1 + f.bass * 0.12);
          sun.scale.set(ss, ss, 1);
          for (let i = 0; i < POINTS; i++) smooth[i] += (f.wave[i] - smooth[i]) * 0.6;
          for (const r of ribbons) {
            const pos = r.geometry.attributes.position.array, th = r.userData.thick * (1 + f.beat);
            for (let i = 0; i < POINTS; i++) {
              const x = -34 + (68 * i) / (POINTS - 1);
              const taper = Math.sin((Math.PI * i) / (POINTS - 1));        // the wave calms at the ends
              const y = 7 + smooth[i] * 9 * o.amount * taper;
              pos.set([x, y + th, 0, x, y - th, 0], i * 6);
            }
            r.geometry.attributes.position.needsUpdate = true;
            r.material.color.set(o.grid);
          }
          camera.position.y = 2.4 + Math.sin(f.t * 0.4) * 0.2;
        },
        dispose: () => disposeAll(scene),
      };
    },
  },
  // ---------------------------------------------------------------------------------------------
  {
    id: "particles", name: "Particles", about: "Thousands of dots in the cover's colours swirl around it and burst on the drops",
    options: [
      { key: "amount", label: "Burst size", min: 0, max: 2, value: 1 },
      { key: "spin", label: "Swirl", min: 0, max: 2, value: 0.8 },
      { key: "size", label: "Dot size", min: 0.4, max: 2, value: 1 },
    ],
    create({ THREE, scene, W, H, cover, coverImage }) {
      const camera = new THREE.PerspectiveCamera(50, W / H, 0.1, 200);
      camera.position.set(0, 0, 16);
      scene.background = new THREE.Color("#050507");
      // Colours taken from the cover, so every song's dots match its art.
      const S = 96, cv = document.createElement("canvas");
      cv.width = cv.height = S;
      const g = cv.getContext("2d", { willReadFrequently: true });
      g.drawImage(coverImage, 0, 0, S, S);
      const px = g.getImageData(0, 0, S, S).data;
      const N = 5000, dir = new Float32Array(N * 3), rnd = new Float32Array(N), col = new Float32Array(N * 3), c = new THREE.Color(), hsl = {};
      for (let i = 0; i < N; i++) {
        const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
        dir.set([s * Math.cos(a), u, s * Math.sin(a)], i * 3);
        rnd[i] = Math.random();
        let k = 0;
        for (let tries = 0; tries < 6; tries++) {                       // prefer bright, colourful pixels
          k = (Math.floor(Math.random() * S) + Math.floor(Math.random() * S) * S) * 4;
          if (px[k] + px[k + 1] + px[k + 2] > 180) break;
        }
        c.setRGB(px[k] / 255, px[k + 1] / 255, px[k + 2] / 255, THREE.SRGBColorSpace).getHSL(hsl);
        c.setHSL(hsl.h, Math.min(1, hsl.s * 1.3), Math.max(0.35, hsl.l));
        col.set([c.r, c.g, c.b], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(dir, 3));
      geo.setAttribute("aRand", new THREE.BufferAttribute(rnd, 1));
      geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uBass: { value: 0 }, uBurst: { value: 0 }, uHigh: { value: 0 }, uSpin: { value: 0 }, uSize: { value: 1 }, uAmount: { value: 1 } },
        vertexShader: `attribute float aRand; attribute vec3 aColor; uniform float uTime, uBass, uBurst, uHigh, uSpin, uSize, uAmount; varying vec3 vColor; varying float vA;
          void main(){
            float r = 4.0 + aRand * aRand * 7.0 + uBass * uAmount * 1.6 * (0.4 + aRand) + uBurst * uAmount * 5.0 * aRand * aRand;
            vec3 p = position * r;
            p.y += sin(uTime * 0.7 + aRand * 20.0) * 0.25;
            float a = uSpin * (0.4 + 0.8 * (1.0 - aRand));
            p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = (1.2 + aRand * 2.2 + uHigh * 3.0 * aRand) * uSize * (110.0 / -mv.z);
            vColor = aColor; vA = 0.25 + 0.35 * aRand;
          }`,
        fragmentShader: `varying vec3 vColor; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
          gl_FragColor = vec4(vColor, vA * smoothstep(0.5, 0.1, d));
          #include <colorspace_fragment>
        }`,
      });
      const dots = new THREE.Points(geo, mat);
      const art = roundCover(THREE, cover, 6.2, 5);
      art.material.depthTest = true;
      art.material.uniforms.uRimW.value = 0;
      scene.add(dots, art);
      let spin = 0;
      return {
        camera,
        update(f, o) {
          spin += f.dt * (0.08 + f.level * 0.5) * o.spin;
          const u = mat.uniforms;
          u.uTime.value = f.t; u.uBass.value = f.bass; u.uBurst.value = f.beat; u.uHigh.value = f.high;
          u.uSpin.value = spin; u.uSize.value = o.size; u.uAmount.value = o.amount;
          dots.rotation.x = Math.sin(f.t * 0.1) * 0.3;
          art.scale.setScalar(1 + f.bass * 0.08 * o.amount + f.beat * 0.04);
          camera.position.z = 16 - f.beat * 0.6 * o.amount;
        },
        dispose: () => disposeAll(scene),
      };
    },
  },
];
