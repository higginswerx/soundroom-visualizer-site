// Aurora — a still winter lake at night. Curtains of aurora ripple slowly across a starry sky above
// dark pines, the round cover hangs over the horizon like a moon, and everything is mirrored in the
// water, broken by slow ripples. The aurora brightens and folds with the music; the reflection
// shivers a little on the beat.
import { helpers } from "../looks.js";
import { finish, mellow, ease, pulseBus } from "./cinema.js";
import { GLSL } from "./shared.js";

export default {
  id: "xmas-aurora",
  name: "Aurora",
  about: "Your cover like a moon over a still lake, under slow northern lights",
  options: [
    { key: "amount", label: "Aurora strength", min: 0, max: 2, value: 1 },
    { key: "c1", label: "Aurora colour", type: "color", value: "#38c98f" },
    { key: "c2", label: "Aurora top", type: "color", value: "#6a4fd8" },
    { key: "rim", label: "Rim colour", type: "color", value: "#e8eef7" },
  ],
  create({ THREE, scene, W, H, cover, renderer }) {
    const camera = helpers.ortho(THREE, W, H);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: cover }, uT: { value: 0 }, uA: { value: 0.5 }, uFold: { value: 0 }, uRip: { value: 0 }, uBreath: { value: 0 },
        uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uRim: { value: new THREE.Color() }, uAspect: { value: W / H },
      },
      vertexShader: helpers.VERT,
      fragmentShader: `${GLSL}
        uniform sampler2D map; uniform float uT, uA, uFold, uRip, uBreath, uAspect; uniform vec3 uC1, uC2, uRim; varying vec2 vUv;
        const float HZ = 0.36;
        vec3 sky(vec2 p, vec2 uv){
          vec3 c = mix(vec3(0.002, 0.004, 0.012), vec3(0.008, 0.014, 0.03), smoothstep(1.0, HZ, uv.y));
          c += vec3(1.0) * stars(uv * vec2(uAspect, 1.0), uT, 140.0, 1.0) * 0.9 * smoothstep(HZ, HZ + 0.1, uv.y);
          // Aurora: a few folded curtains, bright at the base and fading up into the second colour.
          float a = 0.0; vec3 col = vec3(0.0);
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            float x = p.x * (0.9 + fi * 0.3) + fi * 1.7;
            float base = 0.62 + fi * 0.06 + 0.08 * sin(x * 1.3 + uT * 0.05 + fi) + 0.05 * fbm(vec2(x * 1.5, uT * 0.03 + fi)) + uFold * 0.03 * sin(x * 3.0 + uT * 0.2);
            float d = uv.y - base;
            float ray = 0.55 + 0.45 * fbm(vec2(x * 9.0 + uT * 0.04, fi * 3.0));
            float curtain = smoothstep(-0.05, 0.015, d) * exp(-max(d, 0.0) * (6.0 - fi)) * ray * ray;
            float shimmer = 0.75 + 0.25 * sin(x * 30.0 + uT * 0.6 + fi * 2.0);
            col += mix(uC1, uC2, smoothstep(0.0, 0.22, d)) * curtain * shimmer * (0.9 - fi * 0.2);
          }
          c += col * uA * 0.55;
          c += uC1 * 0.025 * uA * smoothstep(0.75, HZ, uv.y);
          return c;
        }
        float pines(vec2 uv){
          float x = uv.x * uAspect;
          float h = HZ + 0.025 + 0.04 * fbm(vec2(x * 1.2, 0.5));
          float trees = 0.0;
          for (int i = 0; i < 2; i++) {
            float fi = float(i);
            float sx = x * (14.0 + fi * 10.0) + fi * 3.7; float id = floor(sx); float fx = fract(sx) - 0.5;
            float th = (0.035 + 0.05 * fract(sin(id * 12.9898) * 43758.5)) * (1.0 - fi * 0.4);
            float w = 0.5 * (1.0 - (uv.y - h + 0.01) / th);
            trees = max(trees, step(abs(fx), w * 0.55) * step(uv.y, h + th) * step(h - 0.02, uv.y));
          }
          return max(trees, step(uv.y, h - 0.005) * step(HZ, uv.y));
        }
        vec4 moon(vec2 uv){
          vec2 q = (uv - vec2(0.5, 0.62)) * vec2(uAspect, 1.0);
          float R = 0.205 * (1.0 + uBreath);
          float r = length(q);
          vec3 c = texture2D(map, q / (R * 2.0 / 0.955) + 0.5).rgb;
          float rimM = smoothstep(0.955 * R, 0.962 * R, r);
          c = mix(c, uRim * 0.9, rimM);
          float a = smoothstep(R, R * 0.994, r);
          return vec4(c, a);
        }
        vec4 scene0(vec2 uv){   // alpha: 0 on the cover, 1 elsewhere
         
          vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
          vec3 c = sky(p, uv);
          vec4 mo = moon(uv);
          c = mix(c, mo.rgb, mo.a);
          float tr = pines(uv);
          c = mix(c, vec3(0.003, 0.006, 0.008), tr);
          return vec4(c, 1.0 - mo.a * (1.0 - tr));
        }
        void main(){
          vec2 uv = vUv;
          vec3 c; float keep = 1.0;
          if (uv.y >= HZ) {
            vec4 s = scene0(uv); c = s.rgb; keep = s.a;
            vec2 q = (uv - vec2(0.5, 0.62)) * vec2(uAspect, 1.0);
            float R = 0.205 * (1.0 + uBreath);
            c += uRim * exp(-max(length(q) - R, 0.0) * 12.0) * 0.12 * step(R, length(q)) * (1.0 - pines(uv));
          } else {
            // Mirror in the lake, with slow ripples that grow with the beat.
            float depth = (HZ - uv.y) / HZ;
            float rip = sin(uv.y * 260.0 / (0.2 + depth) - uT * 1.2) * 0.0007 * (0.4 + uRip) + fbm(vec2(uv.x * 4.0, uv.y * 60.0 - uT * 0.3)) * 0.0025 * (0.5 + uRip);
            vec2 m = vec2(uv.x + rip, 2.0 * HZ - uv.y + rip * 0.5);
            c = scene0(m).rgb * (0.55 - depth * 0.3);
            c += vec3(0.004, 0.008, 0.014) * (1.0 - depth);
          }
          gl_FragColor = vec4(c, keep);
          #include <colorspace_fragment>
        }`,
    });
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat));
    const post = finish(THREE, renderer, W, H, { bloom: 0.75, threshold: 0.55, grain: 0.035, vignette: 0.45, warmth: -0.02 });
    const m = mellow();
    let time = 0, auroraT = 0;
    return {
      camera,
      update(f, o) {
        m.update(f, 1); time = f.t;
        auroraT += f.dt * (0.7 + m.mid * 0.8);
        const u = mat.uniforms;
        u.uT.value = auroraT; u.uA.value = (0.3 + m.level * 0.55 + m.swell * 0.35) * o.amount;
        u.uFold.value = ease(u.uFold.value, m.bass * 2, f.dt, 1);
        u.uRip.value = m.swell * 1.5; u.uBreath.value = m.bass * 0.02 + m.swell * 0.022 + pulseBus.bounce * 0.025;
        u.uC1.value.set(o.c1); u.uC2.value.set(o.c2); u.uRim.value.set(o.rim);
      },
      render(r, s, c) { post.render(r, s, c, time); },
      dispose() { helpers.disposeAll(scene); post.dispose(); },
    };
  },
};
