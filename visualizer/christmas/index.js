// The Christmas & winter presets, in order: elegant, cover-first scenes for slow, low-key songs.
// Each preset lives in its own file so one can be changed or replaced without touching the others.
// (The first, illustrated drafts are kept in ./retired and aren't loaded.)
import goldenSnowfall from "./p02-golden-snowfall.js";
import velvetRing from "./p03-velvet-ring.js";
import silverSnow from "./p07-silver-snow.js";
import champagne from "./p08-champagne.js";
import ornament from "./p09-glass-ornament.js";
import aurora from "./p10-aurora.js";
import fireside from "./p11-fireside-glow.js";
import silkRibbon from "./p14-silk-ribbon.js";
import midnightLine from "./p16-midnight-line.js";
import hifiGlow from "./p18-hifi-glow.js";
import { pulseBus, ease } from "./cinema.js";

// Every preset gets a "Beat response" slider: it scales how hard the beat and the bass hit before
// the preset sees them (0 = drifts with the song's level only, 2 = strong pulse).
const withBeat = (look) => ({
  ...look,
  options: [...look.options, { key: "beat", label: "Beat response", min: 0, max: 2, value: 1 }],
  create(ctx) {
    const inner = look.create(ctx), g = {};
    let pulse = 0, x = 0, v = 0;
    pulseBus.v = 0; pulseBus.bounce = 0;
    return {
      ...inner,
      update(f, o) {
        Object.assign(g, f);
        // Above 1 the slider adds only a little more, so the top setting stays easy to watch.
        const raw = o.beat ?? 1, k = Math.min(raw, 1) + Math.max(0, raw - 1) * 0.35;
        g.beat = Math.min(1, f.beat * k); g.bass = Math.min(1, f.bass * (0.6 + 0.4 * k)); g.hit = k > 0 && f.hit;
        // Shared beat accent for the finishing pass: up fast on the beat, down over ~0.35 s.
        pulse = ease(pulse, g.beat, f.dt, g.beat > pulse ? 0.03 : 0.35);
        pulseBus.v = pulse;
        // The bounce: a slightly springy kick on each detected beat, settling in about half a second.
        if (g.hit) v += 19 * k * (0.6 + 0.4 * Math.min(1, f.bass * 1.6));
        const steps = 4, h = Math.min(0.1, f.dt) / steps;
        for (let i = 0; i < steps; i++) { v += (-180 * x - 14 * v) * h; x += v * h; }
        pulseBus.bounce = Math.max(-0.4, Math.min(2.2, x));
        inner.update(g, o);
      },
    };
  },
});

export const CHRISTMAS_LOOKS = [goldenSnowfall, velvetRing, silverSnow, champagne, ornament, aurora, fireside, silkRibbon, midnightLine, hifiGlow].map(withBeat);

// Review status for each preset; planned ones are listed so the review page shows the full set.
export const PLAN = [
  { n: 1, id: "xmas-golden-snowfall", name: "Golden Snowfall", status: "review" },
  { n: 2, id: "xmas-velvet-ring", name: "Velvet Ring", status: "review" },
  { n: 3, id: "xmas-silver-snow", name: "Silver Snow", status: "review" },
  { n: 4, id: "xmas-champagne", name: "Champagne", status: "review" },
  { n: 5, id: "xmas-ornament", name: "Glass Ornament", status: "review" },
  { n: 6, id: "xmas-aurora", name: "Aurora", status: "review" },
  { n: 7, id: "xmas-fireside", name: "Fireside Glow", status: "review" },
  { n: 8, id: "xmas-silk-ribbon", name: "Silk Ribbon", status: "review" },
  { n: 9, id: "xmas-midnight-line", name: "Midnight Line", status: "review" },
  { n: 10, id: "xmas-hifi-glow", name: "Hi-Fi Glow", status: "review" },
];
