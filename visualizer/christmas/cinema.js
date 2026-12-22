// The cinematic toolkit for the elegant presets: a finishing pass (soft bloom around bright
// lights, filmic tone mapping, a gentle colour grade, vignette and film grain), a studio
// environment for realistic reflections, out-of-focus bokeh lights, and slow smoothing so the
// picture breathes with the music instead of jumping. Time only comes from f.t / f.dt.

// ---- Smoothing -------------------------------------------------------------------------------
// ease(cur, target, dt, seconds): moves cur toward target, taking about `seconds` to get there.
export const ease = (cur, target, dt, seconds) => cur + (target - cur) * (1 - Math.exp(-dt / Math.max(0.001, seconds)));

// Smoothed versions of the music numbers, for low-key songs: call each frame, read .level etc.
// Each one rises quickly (so it lands on the beat) and falls back slowly (so nothing jitters).
// .swell is the beat itself shaped this way: it jumps on each beat and eases off over ~half a second.
const follow = (cur, target, dt, rise, fall) => ease(cur, target, dt, target > cur ? rise : fall);
export function mellow() {
  const m = { level: 0, bass: 0, mid: 0, high: 0, swell: 0 };
  m.update = (f, k = 1) => {
    m.level = follow(m.level, f.level * k, f.dt, 0.18, 0.7);
    m.bass = follow(m.bass, f.bass * k, f.dt, 0.05, 0.3);
    m.mid = follow(m.mid, f.mid * k, f.dt, 0.12, 0.5);
    m.high = follow(m.high, f.high * k, f.dt, 0.06, 0.3);
    m.swell = follow(m.swell, f.beat * k, f.dt, 0.04, 0.45);
    return m;
  };
  return m;
}

// ---- Finishing pass --------------------------------------------------------------------------
// The beat accent shared by every preset: the Beat response wrapper (index.js) sets .v each frame
// (0..1, jumps on the beat and eases off); the finishing pass turns it into a lift of light and
// glow and a very slight push of the lens, so every scene visibly lands on the beat.
// How big the picture is being drawn: 1 for the 1080p video, less for the lighter live preview. Dots are
// sized in pixels, so they multiply by this to look the same at every size.
export const res = { value: 1 };
export const pulseBus = { v: 0, bounce: 0 };   // bounce: a spring kicked on each beat (≈1 at full kick, dips a little below 0 on the rebound)
const QUAD_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// The cover keeps its own colours: whatever draws it marks its pixels by clearing the frame's alpha
// (coverBlend), and the finishing pass then skips the film look, the grade and most of the bloom
// there. Lights drawn over it leave the mark alone (keepMark); solid things in front replace it.
export const coverBlend = (THREE) => ({
  transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
});
const keepMark = (THREE, scene) => scene.traverse((o) => {
  for (const m of [].concat(o.material || [])) if (m.blending === THREE.AdditiveBlending) {
    Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  }
});

export function finish(THREE, renderer, W, H, settings = {}) {
  const cfg = { bloom: 0.6, threshold: 0.75, grain: 0.05, vignette: 0.35, warmth: 0.08, exposure: 1.0, ...settings };
  const rt = (w, h, samples = 0) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 });
  const size = renderer.getDrawingBufferSize(new THREE.Vector2()), pw = size.x, ph = size.y;
  const main = rt(pw, ph, 4);
  const levels = [2, 4, 8, 16].map((d) => ({ a: rt(Math.floor(pw / d), Math.floor(ph / d)), b: rt(Math.floor(pw / d), Math.floor(ph / d)), d }));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const qscene = new THREE.Scene(); qscene.add(quad);
  const pass = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(qscene, cam); };

  const bright = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uThresh: { value: cfg.threshold }, uBeat: { value: 0 } }, vertexShader: QUAD_VERT, depthTest: false,
    fragmentShader: `uniform sampler2D map; uniform float uThresh, uBeat; varying vec2 vUv;
      void main(){ vec4 s = texture2D(map, vUv); vec3 c = s.rgb * mix(0.6 + 0.4 * uBeat, 1.0, clamp(s.a, 0.0, 1.0)); float l = max(c.r, max(c.g, c.b));
        float k = smoothstep(uThresh * 0.6, uThresh * 1.4, l); gl_FragColor = vec4(c * k, 1.0); }`,
  });
  const blur = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: QUAD_VERT, depthTest: false,
    fragmentShader: `uniform sampler2D map; uniform vec2 uDir; varying vec2 vUv;
      void main(){
        vec3 c = texture2D(map, vUv).rgb * 0.2270270;
        c += (texture2D(map, vUv + uDir * 1.3846154).rgb + texture2D(map, vUv - uDir * 1.3846154).rgb) * 0.3162162;
        c += (texture2D(map, vUv + uDir * 3.2307692).rgb + texture2D(map, vUv - uDir * 3.2307692).rgb) * 0.0702703;
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const copy = new THREE.ShaderMaterial({
    uniforms: { map: { value: null } }, vertexShader: QUAD_VERT, depthTest: false,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.0); }`,
  });
  const comp = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: main.texture }, b0: { value: levels[0].a.texture }, b1: { value: levels[1].a.texture }, b2: { value: levels[2].a.texture }, b3: { value: levels[3].a.texture },
      uBloom: { value: cfg.bloom }, uGrain: { value: cfg.grain }, uVig: { value: cfg.vignette }, uWarm: { value: cfg.warmth }, uExp: { value: cfg.exposure },
      uTime: { value: 0 }, uLift: { value: new THREE.Color(0, 0, 0) }, uPush: { value: 0 }, uBeat: { value: 0 },
    },
    vertexShader: QUAD_VERT, depthTest: false,
    fragmentShader: `uniform sampler2D map, b0, b1, b2, b3; uniform float uBloom, uGrain, uVig, uWarm, uExp, uTime, uPush, uBeat; uniform vec3 uLift; varying vec2 vUv;
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 uv = 0.5 + (vUv - 0.5) * (1.0 - uPush);
        vec4 src = texture2D(map, uv); vec3 c = src.rgb;
        float art = 1.0 - clamp(src.a, 0.0, 1.0);   // 1 on the cover
        vec3 bl = texture2D(b0, uv).rgb * 0.35 + texture2D(b1, uv).rgb * 0.3 + texture2D(b2, uv).rgb * 0.22 + texture2D(b3, uv).rgb * 0.18;
        vec3 print = c * (1.0 + uBeat * 0.09) + bl * uBloom * 0.05;   // true colours, with a short lift on the beat
        c += bl * uBloom;
        c *= uExp;
        c = aces(c);
        // Grade: warm highlights, slightly cool shadows, a touch of lift.
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c += vec3(uWarm, uWarm * 0.35, -uWarm * 0.6) * smoothstep(0.35, 1.0, l) * 0.5;
        c += vec3(0.004, 0.001, -0.002) * (1.0 - smoothstep(0.0, 0.35, l));
        c = c + uLift * (1.0 - c);
        c = mix(c, print, art);
        // Vignette and grain.
        vec2 v = vUv - 0.5; v.x *= 1.25;
        c *= 1.0 - uVig * smoothstep(0.25, 0.85, length(v));
        float g = h(vUv * vec2(1920.0, 1080.0) + fract(uTime * 7.31) * 100.0) - 0.5;
        c += g * uGrain * (0.25 + 0.75 * l);
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        #include <colorspace_fragment>
      }`,
  });

  return {
    settings: cfg,
    render(renderer, scene, camera, t = 0) {
      const prevClear = renderer.autoClear;
      renderer.autoClear = true;
      keepMark(THREE, scene);
      res.value = pw / W;
      renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
      bright.uniforms.map.value = main.texture; bright.uniforms.uThresh.value = cfg.threshold; bright.uniforms.uBeat.value = comp.uniforms.uBeat.value = pulseBus.v;
      let src = main.texture;
      for (let i = 0; i < levels.length; i++) {
        const L = levels[i];
        if (i === 0) pass(bright, L.a); else { copy.uniforms.map.value = src; pass(copy, L.a); }
        blur.uniforms.map.value = L.a.texture; blur.uniforms.uDir.value.set(1.6 / (W / L.d), 0); pass(blur, L.b);
        blur.uniforms.map.value = L.b.texture; blur.uniforms.uDir.value.set(0, 1.6 / (H / L.d)); pass(blur, L.a);
        src = L.a.texture;
      }
      const u = comp.uniforms;
      const pv = pulseBus.v;
      u.uBloom.value = cfg.bloom * (1 + pv * 0.6); u.uGrain.value = cfg.grain; u.uVig.value = cfg.vignette; u.uWarm.value = cfg.warmth; u.uExp.value = cfg.exposure * (1 + pv * 0.07); u.uTime.value = t; u.uPush.value = Math.max(0, pv * 0.004 + pulseBus.bounce * 0.015);
      pass(comp, null);
      renderer.autoClear = prevClear;
    },
    dispose() {
      main.dispose(); for (const L of levels) { L.a.dispose(); L.b.dispose(); }
      for (const m of [bright, blur, copy, comp]) m.dispose(); quad.geometry.dispose();
    },
  };
}

// ---- Studio environment for reflections ------------------------------------------------------
// A dark room with a big warm softbox above, a cool rim light and a couple of small coloured
// lights, prefiltered so metal and glass reflect it softly. Returns a texture for scene.environment.
export function studioEnvironment(THREE, renderer, { warm = "#ffd2a0", cool = "#9fc3ff", accents = ["#ff4a4a", "#3fd07a"] } = {}) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x050505);
  const panel = (w, h, color, intensity, pos, look) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(...look); env.add(m);
  };
  panel(6, 3, warm, 3.2, [0, 5, 1], [0, 0, 0]);
  panel(2, 6, cool, 1.0, [-6, 1, -2], [0, 0, 0]);
  panel(1.2, 1.2, accents[0], 2.0, [5, 1, -3], [0, 0, 0]);
  panel(1.2, 1.2, accents[1], 1.6, [4, 0.5, 4], [0, 0, 0]);
  panel(8, 1, warm, 0.5, [0, -1, -6], [0, 0, 0]);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(env, 0.035);
  pm.dispose();
  env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt;   // use rt.texture; call rt.dispose() when done
}

// ---- Bokeh -----------------------------------------------------------------------------------
// Out-of-focus lights: soft discs with a slightly brighter rim, like a real lens wide open.
// Positions are in world units on a plane at depth z facing the camera (or screen pixels with an
// ortho camera). update({ t, glow, drift }) — glow 0..1 brightens them, drift moves them slowly.
export function bokeh(THREE, { count, spread = [20, 12], z = -10, size = [40, 140], colors = ["#ffc778", "#ff9a52", "#ffe2b0"], order = 1, rise = 0 }) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), seed = new Float32Array(count * 4), col = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * spread[0]; pos[i * 3 + 1] = (Math.random() - 0.5) * spread[1]; pos[i * 3 + 2] = z;
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random();
    c.set(colors[i % colors.length]); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uGlow: { value: 0 }, uDrift: { value: 0 }, uMin: { value: size[0] }, uMax: { value: size[1] }, uRise: { value: rise }, uSpanY: { value: spread[1] }, uPix: { value: 1 }, uRes: res, uLevel: { value: 1 } },
    vertexShader: `attribute vec4 aSeed; attribute vec3 aColor; uniform float uT, uGlow, uDrift, uMin, uMax, uRise, uSpanY, uPix, uRes, uLevel; varying vec3 vC; varying float vA;
      void main(){
        vec3 p = position;
        p.x += sin(uDrift * (0.3 + aSeed.x) + aSeed.y * 6.28) * uSpanY * 0.03;
        p.y += cos(uDrift * (0.25 + aSeed.z) + aSeed.w * 6.28) * uSpanY * 0.02;
        p.y = mod(p.y + uRise * uDrift * (0.4 + aSeed.x) + uSpanY * 0.5, uSpanY) - uSpanY * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float s = mix(uMin, uMax, aSeed.z * aSeed.z);
        float breathe = 0.75 + 0.25 * sin(uT * (0.4 + aSeed.w) + aSeed.x * 6.28);
        vA = (0.18 + 0.5 * uGlow) * breathe * (0.6 + 0.4 * aSeed.y) * uLevel;
        vC = aColor;
        gl_PointSize = s * uPix * uRes * (projectionMatrix[3][3] > 0.5 ? 1.0 : 10.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main(){
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float disc = smoothstep(1.0, 0.9, r);
        float rim = smoothstep(0.75, 0.95, r) * disc * 0.35;
        float body = disc * (0.55 + 0.15 * (1.0 - r));
        gl_FragColor = vec4(vC * (body + rim) * vA, 1.0);
      }`,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = order;
  return {
    mesh,
    update({ t, glow = 0, drift = 0 }) { const u = mat.uniforms; u.uT.value = t; u.uGlow.value = glow; u.uDrift.value = drift; },
  };
}

// The cover as an image, or null when the built-in emblem is standing in (a look can then show
// its own centrepiece).
export const coverOrNull = (cover, hasCover) => (hasCover ? cover : null);
