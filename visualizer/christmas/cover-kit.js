import { pulseBus, coverBlend, res } from "./cinema.js";

// Cover-first pieces for the elegant presets: the round cover centrepiece (with a fine rim, a
// soft shadow and a halo) placed in a 3D scene, and a palette read from the cover's own colours.

// The cover's most striking colours, as hex strings (bright, saturated ones first), mixed with
// the extra colours given. Works on the built-in emblem too.
export function coverPalette(coverImage, extra = [], n = 6) {
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(coverImage, 0, 0, 32, 32);
  const d = g.getImageData(0, 0, 32, 32).data, picks = [];
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gr = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, gr, b), mn = Math.min(r, gr, b), l = (mx + mn) / 2, s = mx - mn;
    if (mx < 0.25) continue;
    picks.push({ score: s * 1.4 + l, hex: "#" + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, "0")).join("") });
  }
  picks.sort((a, b) => b.score - a.score);
  const out = [];
  for (const p of picks) { if (out.length >= n) break; if (!out.includes(p.hex) && out.every((h) => dist(h, p.hex) > 60)) out.push(p.hex); }
  return [...out, ...extra];
}
function dist(a, b) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  return Math.abs((x >> 16) - (y >> 16)) + Math.abs(((x >> 8) & 255) - ((y >> 8) & 255)) + Math.abs((x & 255) - (y & 255));
}

// The round cover as a 3D disc facing the camera: a thin metallic rim, a soft shadow below and an
// additive halo behind. update({ breathe, glow, rim, t }) — breathe ~0..0.05 scale, glow 0..1.
export function roundCover3D(THREE, cover, radius, { rim = "#d9b26a", halo = "#ffcf8a" } = {}) {
  const group = new THREE.Group();
  const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const haloMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: new THREE.Color(halo) }, uAmt: { value: 0.3 } }, vertexShader: VERT,
    fragmentShader: `uniform vec3 uCol; uniform float uAmt; varying vec2 vUv;
      void main(){ float d = length(vUv - 0.5) * 2.0; float k = exp(-pow(max(d - 0.36, 0.0) * 4.0, 1.6)) * smoothstep(1.0, 0.6, d);
        gl_FragColor = vec4(uCol * k * uAmt, 1.0); }`,
  });
  const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 4.2, radius * 4.2), haloMat);
  haloMesh.position.z = -0.05;
  const shadowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: {}, vertexShader: VERT,
    fragmentShader: `varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(1.0, 0.45, d) * 0.6); }`,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.7, radius * 2.7), shadowMat);
  shadow.position.set(radius * 0.05, -radius * 0.08, -0.02);
  const artMat = new THREE.ShaderMaterial({
    ...coverBlend(THREE),
    uniforms: { map: { value: cover }, uRim: { value: new THREE.Color(rim) }, uGlow: { value: 0 }, uT: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) } }, vertexShader: VERT,
    fragmentShader: `uniform sampler2D map; uniform vec3 uRim, uTint; uniform float uGlow, uT; varying vec2 vUv;
      vec3 film(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main(){
        vec2 p = vUv * 2.0 - 1.0; float r = length(p);
        vec3 c = texture2D(map, (p / 0.955) * 0.5 + 0.5).rgb;
        // A soft sheen sweeping slowly across the print.
        float sweep = smoothstep(0.25, 0.0, abs(p.x * 0.7 + p.y * 0.7 - sin(uT * 0.12) * 1.6)) * 0.015;
        c += sweep;
        c *= uTint;
        // Fine metallic rim with a highlight at the top left.
        float rimMask = smoothstep(0.955, 0.962, r);
        float hl = 0.55 + 0.45 * dot(normalize(p + 1e-4), normalize(vec2(-0.6, 0.8)));
        c = mix(c, film(uRim * (0.55 + 0.7 * hl) * (1.0 + uGlow * 0.4)), rimMask);
        gl_FragColor = vec4(c, smoothstep(1.0, 0.993, r));
        #include <colorspace_fragment>
      }`,
  });
  const art = new THREE.Mesh(new THREE.CircleGeometry(radius, 160), artMat);
  group.add(haloMesh, shadow, art);
  return {
    group, art,
    update({ breathe = 0, glow = 0, rim, haloCol, t = 0, tint }) {
      if (tint) artMat.uniforms.uTint.value.copy(tint);
      // The pulse is doubled here so every preset's cover visibly lands on the beat.
      const b = breathe * 2 + pulseBus.bounce * 0.025;
      art.scale.setScalar(1 + b); shadow.scale.setScalar(1 + b * 1.2); haloMesh.scale.setScalar(1 + b * 2);
      haloMat.uniforms.uAmt.value = 0.035 + glow * 0.16;
      if (haloCol) haloMat.uniforms.uCol.value.set(haloCol);
      if (rim) artMat.uniforms.uRim.value.set(rim);
      artMat.uniforms.uGlow.value = glow; artMat.uniforms.uT.value = t;
    },
  };
}

// A deep field of particles with real lens blur: points away from the focus distance grow into
// soft discs and dim to keep their light, like a camera wide open. Colours come from `palette`.
// motion: { fall, swirl, toward } speeds. update({ t, fall, swirl, toward, glow, sparkle, focus }).
export function depthField(THREE, { count, box = [26, 16, 30], zNear = 6, palette, sizes = [0.6, 1.8], aperture = 9, order = 0, shape = "round", positions = null, sway = 0.35 }) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), seed = new Float32Array(count * 4), col = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    if (positions) { pos[i * 3] = positions[i * 3]; pos[i * 3 + 1] = positions[i * 3 + 1]; pos[i * 3 + 2] = positions[i * 3 + 2]; }
    else { pos[i * 3] = (Math.random() - 0.5) * box[0]; pos[i * 3 + 1] = (Math.random() - 0.5) * box[1]; pos[i * 3 + 2] = zNear - Math.random() * box[2]; }
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random();
    c.set(palette[Math.floor(Math.random() * palette.length)]);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    defines: { FLAKE: shape === "flake" ? 1 : 0, BUBBLE: shape === "bubble" ? 1 : 0 },
    uniforms: {
      uT: { value: 0 }, uFall: { value: 0 }, uSwirl: { value: 0 }, uToward: { value: 0 }, uGlow: { value: 0.5 }, uSparkle: { value: 0 },
      uFocus: { value: 14 }, uAperture: { value: aperture }, uBox: { value: new THREE.Vector3(...box) }, uNear: { value: zNear },
      uSway: { value: sway }, uMin: { value: sizes[0] }, uMax: { value: sizes[1] }, uPx: { value: 1080 / (2 * Math.tan((35 * Math.PI) / 360)) }, uRes: res,
    },
    vertexShader: `attribute vec4 aSeed; attribute vec3 aColor;
      uniform float uT, uFall, uSwirl, uToward, uGlow, uSparkle, uFocus, uAperture, uNear, uMin, uMax, uPx, uRes, uSway; uniform vec3 uBox;
      varying vec3 vC; varying float vA; varying float vBlur;
      void main(){
        vec3 p = position;
        // Drift toward the camera, wrapping through the volume.
        p.z = uNear - mod(uNear - p.z - uToward * (0.6 + aSeed.x), uBox.z);
        // Fall, wrapping top to bottom, with a gentle sway.
        p.y = mod(p.y - uFall * (0.5 + aSeed.y) + uBox.y * 0.5, uBox.y) - uBox.y * 0.5;
        p.x += sin(uT * (0.2 + aSeed.z * 0.3) + aSeed.w * 6.28) * uSway;
        // A slow swirl around the middle.
        float a = uSwirl * (0.4 + 0.6 * aSeed.w) * 0.15;
        p.xy = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xy;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = -mv.z;
        float sizeW = mix(uMin, uMax, aSeed.z * aSeed.z) * 0.05;
        float px = sizeW * uPx / max(dist, 0.1);
        float coc = abs(dist - uFocus) / max(dist, 0.1) * uAperture;
        float s = clamp(max(px, 1.6) + coc, 1.6, 240.0);
        float tw = 1.0 + uSparkle * step(0.75, aSeed.x) * (0.5 + 0.5 * sin(uT * (3.0 + aSeed.y * 4.0) + aSeed.w * 30.0));
        float energy = clamp((max(px, 1.6) * max(px, 1.6)) / (s * s) * 2.6, 0.07, 1.0);
        vA = energy * uGlow * tw * smoothstep(0.0, 2.5, dist) * (0.55 + 0.45 * aSeed.y);
        vBlur = clamp(coc / 30.0, 0.0, 1.0);
        vC = aColor;
        gl_PointSize = max(s * uRes, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vC; varying float vA; varying float vBlur;
      void main(){
        vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0;
        float sharp = exp(-r * r * 7.0);
        float disc = smoothstep(1.0, 0.88, r) * (0.75 + 0.25 * smoothstep(0.6, 0.95, r));
        float k = mix(sharp, disc, vBlur);
        #if FLAKE
          float a = atan(q.y, q.x); float arms = pow(abs(cos(a * 3.0)), 12.0) * smoothstep(1.0, 0.2, r);
          k = mix(max(sharp, arms * 0.8), disc, vBlur);
        #endif
        #if BUBBLE
          float ring = smoothstep(0.62, 0.86, r) * smoothstep(1.0, 0.9, r);
          float spot = exp(-dot(q - vec2(-0.17, 0.17), q - vec2(-0.17, 0.17)) * 140.0);
          k = mix(ring * 0.9 + spot * 1.4 + 0.06 * smoothstep(1.0, 0.0, r), disc * 0.8, vBlur);
        #endif
        if (k < 0.004) discard;
        gl_FragColor = vec4(vC * k * vA, 1.0);
      }`,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = order;
  return {
    mesh, material: mat,
    recolor(palette) {
      const a = geo.attributes.aColor;
      for (let i = 0; i < count; i++) { c.set(palette[i % palette.length]); a.setXYZ(i, c.r, c.g, c.b); }
      a.needsUpdate = true;
    },
    update({ t, fall = 0, swirl = 0, toward = 0, glow = 0.5, sparkle = 0, focus }) {
      const u = mat.uniforms;
      u.uT.value = t; u.uFall.value = fall; u.uSwirl.value = swirl; u.uToward.value = toward; u.uGlow.value = glow; u.uSparkle.value = sparkle;
      if (focus !== undefined) u.uFocus.value = focus;
    },
  };
}

// The cover, blurred, filling a perspective camera's view at distance `dist` (for 3D scenes).
// Returns the mesh; set material.uniforms.uTime / uBright (0..1) / uHue like helpers.backdrop.
export function coverBackdrop3D(THREE, helpers, cover, { dist = 30, camZ = 0, fov = 35, aspect = 16 / 9, zoom = 1.4 } = {}) {
  const h = 2 * dist * Math.tan((fov * Math.PI) / 360) * 1.15, w = h * aspect;
  const mesh = helpers.backdrop(THREE, w, h, cover);
  mesh.material.uniforms.uZoom.value = zoom;
  mesh.position.z = camZ - dist - 0.01;
  mesh.renderOrder = -1;
  return mesh;
}

// A soft gradient wall far behind a 3D scene: colour in the middle fading to black.
export function glowWall(THREE, { dist = 30, camZ = 0, fov = 35, aspect = 16 / 9, color = "#2a1a0e", center = [0.5, 0.45], spread = 1.3, additive = false } = {}) {
  const h = 2 * dist * Math.tan((fov * Math.PI) / 360) * 1.15, w = h * aspect;
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, transparent: additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uCol: { value: new THREE.Color(color) }, uAmt: { value: 1 }, uC: { value: new THREE.Vector2(...center) }, uS: { value: spread } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uAmt, uS; uniform vec2 uC; varying vec2 vUv;
      void main(){ float d = length((vUv - uC) * vec2(1.6, 1.0)); gl_FragColor = vec4(uCol * uAmt * exp(-d * d * 4.0 / uS), 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.z = camZ - dist; mesh.renderOrder = -1;
  return mesh;
}

// Puts a 3D object's lights/positions in front of a perspective camera at distance d: the size
// of the visible frame there, in world units.
export const frameAt = (dist, fov = 35, aspect = 16 / 9) => { const h = 2 * dist * Math.tan((fov * Math.PI) / 360); return { w: h * aspect, h }; };
