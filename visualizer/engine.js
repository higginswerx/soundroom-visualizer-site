// Music visualizer engine: measures a song and draws a look, live or into a 1920 × 1080 MP4 (INSTALL.md).
// A look (looks.js) draws each frame with three.js from the song's measurements; the frames
// and the song are encoded with WebCodecs (H.264 + AAC) and put in an MP4 by mp4-muxer, made to
// the video specs (30 fps, a keyframe every 2 seconds, fast start) at about 8 Mbps, the rate YouTube
// suggests for 1080p30, so fine glitter and snow stay crisp. Nothing leaves
// the browser until the person uploads the finished MP4 like any other video.
import * as THREE from "../lib/three.module.js";
import { Muxer, ArrayBufferTarget } from "../lib/mp4-muxer.mjs";
import { LOOKS as BUILT_IN } from "./looks.js";
import { MY_LOOKS } from "./my-looks.js";

// Every look: the built-in ones, then yours from my-looks.js. One of yours with the same id as a
// built-in one replaces it.
export const LOOKS = [...BUILT_IN.filter((b) => !MY_LOOKS.some((m) => m.id === b.id)), ...MY_LOOKS];
// Adds a look while the page runs (for looks loaded from elsewhere); same shape as in my-looks.js.
export function addLook(look) {
  const i = LOOKS.findIndex((l) => l.id === look.id);
  if (i >= 0) LOOKS[i] = look; else LOOKS.push(look);
}
export const W = 1920, H = 1080, FPS = 30;
const FFT = 2048, BANDS = 64, KEY_EVERY = FPS * 2, VIDEO_BPS = 8_000_000, AUDIO_BPS = 192_000;
const VIDEO_CODEC = "avc1.640028";   // H.264 High, level 4.0: 1080p30 plays on almost every TV, phone and browser

// Can this browser make the video? (Chrome, Edge and Safari can; older browsers can't.)
export async function canMake() {
  if (!("VideoEncoder" in window) || !("AudioEncoder" in window) || !("VideoFrame" in window)) return "This browser can't make videos. Use a current Chrome, Edge or Safari.";
  try {
    const v = await VideoEncoder.isConfigSupported({ codec: VIDEO_CODEC, width: W, height: H, bitrate: VIDEO_BPS, framerate: FPS });
    if (!v.supported) return "This browser can't make H.264 video. Use a current Chrome, Edge or Safari.";
    const a = await AudioEncoder.isConfigSupported({ codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 2, bitrate: AUDIO_BPS });
    if (!a.supported) return "This browser can't make AAC sound. Use a current Chrome, Edge or Safari.";
  } catch (e) { return "This browser can't make videos: " + e.message; }
  return "";
}

// ---- Measuring the song ----------------------------------------------------------------------
// What a look gets each frame (see vislooks.js). `measure` takes the frequency bytes (0–255, like
// an AnalyserNode's) and the waveform bytes (128 = silence).
// beatGap: fewest seconds between beats. 0.34 keeps beat flashes under 3 a second, the broadcast limit.
export const BROADCAST_BEAT_GAP = 0.34;
export function meter(beatGap = BROADCAST_BEAT_GAP) {
  const f = { t: 0, dt: 0, level: 0, bass: 0, mid: 0, high: 0, beat: 0, hit: false, spectrum: new Float32Array(BANDS), wave: new Float32Array(256), playing: false };
  let avgBass = 0.25, lastHit = -1;
  const measure = (t, dt, freq, wave, sampleRate) => {
    f.t = t; f.dt = dt; f.hit = false; f.playing = !!freq;
    if (!freq) {
      const k = Math.exp(-dt * 4);
      f.level *= k; f.bass *= k; f.mid *= k; f.high *= k; f.beat *= k;
      for (let i = 0; i < BANDS; i++) f.spectrum[i] *= k;
      for (let i = 0; i < 256; i++) f.wave[i] *= k;
      return f;
    }
    const hz = sampleRate / FFT;
    const band = (a, b) => {
      let s = 0, n = 0;
      for (let i = Math.max(1, Math.floor(a / hz)); i <= Math.min(freq.length - 1, Math.ceil(b / hz)); i++) { s += freq[i]; n++; }
      return n ? s / n / 255 : 0;
    };
    f.bass = band(25, 140); f.mid = band(140, 2000); f.high = band(2000, 12000);
    f.level = (f.bass * 1.2 + f.mid + f.high * 0.8) / 3;
    for (let k = 0; k < BANDS; k++) {
      const v = band(30 * Math.pow(16000 / 30, k / BANDS), 30 * Math.pow(16000 / 30, (k + 1) / BANDS));
      f.spectrum[k] = Math.max(v, f.spectrum[k] * Math.exp(-dt * 6));
    }
    const step = wave.length / 256;
    for (let i = 0; i < 256; i++) f.wave[i] = (wave[Math.floor(i * step)] - 128) / 128;
    avgBass += (f.bass - avgBass) * Math.min(1, dt * 2.5);
    if (f.bass > avgBass * 1.15 && f.bass > 0.16 && t - lastHit > beatGap) { f.hit = true; lastHit = t; f.beat = 1; }
    f.beat *= Math.exp(-dt * 6);
    return f;
  };
  return { f, measure };
}

// The same numbers an AnalyserNode gives (Blackman window, smoothing 0.7, −100 to −30 dB), worked
// out from the decoded song, so the finished video moves like the live preview.
export function offlineAnalyser(mono, sampleRate) {
  const re = new Float64Array(FFT), im = new Float64Array(FFT), win = new Float64Array(FFT), smooth = new Float64Array(FFT / 2);
  for (let i = 0; i < FFT; i++) win[i] = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / FFT) + 0.08 * Math.cos((4 * Math.PI * i) / FFT);
  const bits = Math.log2(FFT), rev = new Uint32Array(FFT);
  for (let i = 0; i < FFT; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  const freq = new Uint8Array(FFT / 2), wave = new Uint8Array(FFT);
  return (t) => {
    const end = Math.min(mono.length, Math.max(FFT, Math.round(t * sampleRate))), start = end - FFT;
    for (let i = 0; i < FFT; i++) {
      const x = start + i >= 0 ? mono[start + i] || 0 : 0;
      wave[i] = Math.max(0, Math.min(255, Math.round(128 * (1 + x))));
      re[rev[i]] = x * win[i]; im[rev[i]] = 0;
    }
    for (let size = 2; size <= FFT; size *= 2) {
      const half = size / 2, step = (-2 * Math.PI) / size;
      for (let i = 0; i < FFT; i += size) for (let j = 0; j < half; j++) {
        const a = step * j, c = Math.cos(a), s = Math.sin(a), k = i + j, l = k + half;
        const tr = re[l] * c - im[l] * s, ti = re[l] * s + im[l] * c;
        re[l] = re[k] - tr; im[l] = im[k] - ti; re[k] += tr; im[k] += ti;
      }
    }
    for (let k = 0; k < FFT / 2; k++) {
      smooth[k] = 0.7 * smooth[k] + 0.3 * (Math.hypot(re[k], im[k]) / FFT);
      const db = 20 * Math.log10(smooth[k] || 1e-12);
      freq[k] = Math.max(0, Math.min(255, Math.round((255 * (db + 100)) / 70)));
    }
    return { freq, wave };
  };
}

// ---- Drawing ---------------------------------------------------------------------------------
const loadImage = (src) => new Promise((ok, fail) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => fail(new Error("Couldn't load " + src)); i.src = src; });
const texOf = (img) => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };

// The cover used when nobody uploads one: a winter emblem with no words (a glowing ornament
// with a snowflake on a deep night gradient), so every look still has something to show.
function plainCover() {
  // Used when no cover is uploaded: a wordless emblem in the presets' style — deep burgundy velvet,
  // a warm glow, fine gold rings and a gold line-drawn snowflake. Never any text.
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d");
  const bg = g.createRadialGradient(512, 470, 40, 512, 512, 740);
  bg.addColorStop(0, "#5a1220"); bg.addColorStop(0.45, "#300812"); bg.addColorStop(1, "#0c0205");
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 1024);
  // Velvet: fine noise so the surface isn't flat.
  const img = g.getImageData(0, 0, 1024, 1024), d = img.data;
  let s = 7;
  for (let i = 0; i < d.length; i += 4) { s = (s * 16807) % 2147483647; const n = (s / 2147483647 - 0.5) * 10; d[i] += n; d[i + 1] += n * 0.6; d[i + 2] += n * 0.6; }
  g.putImageData(img, 0, 0);
  const gold = g.createLinearGradient(200, 200, 820, 820);
  gold.addColorStop(0, "#f6e0a6"); gold.addColorStop(0.5, "#c9a050"); gold.addColorStop(1, "#8a6526");
  g.strokeStyle = gold; g.lineCap = "round";
  // Fine concentric rings.
  for (const [r, w] of [[440, 4], [424, 1.5], [300, 1.5]]) { g.lineWidth = w; g.beginPath(); g.arc(512, 512, r, 0, Math.PI * 2); g.stroke(); }
  // Line-drawn snowflake.
  g.save(); g.translate(512, 512);
  for (let k = 0; k < 6; k++) {
    g.rotate(Math.PI / 3);
    g.lineWidth = 6; g.beginPath(); g.moveTo(0, -40); g.lineTo(0, -250); g.stroke();
    g.lineWidth = 4;
    for (const [dd, l] of [[110, 60], [170, 46], [220, 26]]) { g.beginPath(); g.moveTo(-l, -dd - l * 0.75); g.lineTo(0, -dd); g.lineTo(l, -dd - l * 0.75); g.stroke(); }
    g.beginPath(); g.moveTo(0, -262); g.lineTo(10, -272); g.lineTo(0, -282); g.lineTo(-10, -272); g.closePath(); g.stroke();
  }
  g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.stroke();
  g.restore();
  // A few tiny gold sparkles.
  for (let i = 0; i < 40; i++) {
    const a = i * 2.39996, r = 330 + ((i * 53) % 80), x = 512 + Math.cos(a) * r, y = 512 + Math.sin(a) * r, rr = 2 + (i % 3);
    const sp = g.createRadialGradient(x, y, 0, x, y, rr * 3);
    sp.addColorStop(0, "rgba(255,230,170,.9)"); sp.addColorStop(1, "rgba(255,230,170,0)");
    g.fillStyle = sp; g.beginPath(); g.arc(x, y, rr * 3, 0, Math.PI * 2); g.fill();
  }
  // Soft light from the top left, like a lamp on velvet.
  const hi = g.createRadialGradient(330, 280, 0, 330, 280, 520);
  hi.addColorStop(0, "rgba(255,200,170,.10)"); hi.addColorStop(1, "rgba(255,200,170,0)");
  g.fillStyle = hi; g.fillRect(0, 0, 1024, 1024);
  return c;
}

// One drawing surface: the chosen look, plus the song's title and artist along the bottom.
// `assets`: { cover: url or "", can: url or "" (a PNG for the Spray tag look), name } → loaded textures.
// Pictures from another site need CORS headers (Access-Control-Allow-Origin), or the canvas can't be made into video.
// `scale`: 1 draws full 1080p (always used for the video); less is lighter, for the preview and pictures.
export async function stage(canvas, assets, scale = 1) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  const resize = (k) => renderer.setSize(Math.round(W * k), Math.round(H * k), false);
  resize(scale);
  renderer.autoClear = false;
  const loaded = assets.cover ? await loadImage(assets.cover).catch(() => null) : null;
  const coverImage = loaded || plainCover();
  const canImage = assets.can ? await loadImage(assets.can).catch(() => null) : null;
  // hasCover: false when the built-in emblem stands in, so a look can show its own centrepiece instead.
  const pics = { coverImage, cover: texOf(coverImage), hasCover: !!loaded, canImage, can: canImage ? texOf(canImage) : null };

  const overlay = new THREE.Scene(), overlayCam = new THREE.OrthographicCamera(0, W, H, 0, -10, 10);
  const plateCanvas = document.createElement("canvas");
  plateCanvas.width = 1400; plateCanvas.height = 240;
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1400, 240), new THREE.MeshBasicMaterial({ map: plateTex, transparent: true, depthTest: false }));
  plate.position.set(90 + 700, 70 + 120, 0);
  overlay.add(plate);

  let look = null, state = null, scene = null;
  return {
    canvas,
    looks: LOOKS,
    setLook(id) {
      if (state) state.dispose();
      look = LOOKS.find((l) => l.id === id) || LOOKS[0];
      scene = new THREE.Scene();
      state = look.create({ THREE, scene, W, H, renderer, ...pics });
      return look;
    },
    title(title, artist, show = true) {
      const g = plateCanvas.getContext("2d");
      g.clearRect(0, 0, 1400, 240);
      plate.visible = show && !!(title || artist);
      g.shadowColor = "rgba(0,0,0,.65)"; g.shadowBlur = 18; g.shadowOffsetY = 3;
      g.fillStyle = "#fff"; g.font = "800 96px 'Avenir Next Condensed', 'Arial Narrow', Impact, sans-serif";
      g.fillText(String(title || "").toUpperCase(), 0, 150, 1380);
      g.font = "600 40px 'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
      g.fillStyle = "rgba(255,255,255,.85)";
      g.fillText(String(artist || ""), 4, 212, 1380);
      plateTex.needsUpdate = true;
    },
    // Changes the drawing size. Call setLook afterwards: a look sizes its buffers when it's made.
    setScale: resize,
    // Moves the scene on without drawing it.
    step(f, opts) { state.update(f, opts); },
    draw(f, opts) {
      state.update(f, opts);
      // A look may draw itself (e.g. through a finishing pass); it must end on the canvas.
      if (state.render) { state.render(renderer, scene, state.camera); renderer.setRenderTarget(null); }
      else { renderer.clear(); renderer.render(scene, state.camera); }
      renderer.clearDepth();
      renderer.render(overlay, overlayCam);
    },
    // freeCanvas: also give the canvas's graphics memory back at once (the canvas can't be drawn on again).
    dispose(freeCanvas = false) {
      if (state) state.dispose();
      for (const t of [pics.cover, pics.can, plateTex]) if (t) t.dispose();
      renderer.dispose();
      if (freeCanvas) renderer.forceContextLoss();
    },
  };
}

// The default settings of a look.
export const defaults = (look) => Object.fromEntries(look.options.map((o) => [o.key, o.value]));

// ---- Live preview ----------------------------------------------------------------------------
// Plays the song through an analyser and draws until stopped, at the video's 30 frames a second however
// fast the screen is, and not at all while the canvas is scrolled out of sight. onSlow is called once if
// the device can't keep up, so the page can draw smaller.
export function preview(st, audio, getOpts, beatGap, onSlow) {
  let ctx = null, analyser = null, freq = null, wave = null, running = true, last = performance.now(), seen = true, slow = 0;
  const watch = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; });
  watch.observe(st.canvas);
  const m = meter(beatGap);
  const start = async () => {
    if (!ctx) {
      ctx = new AudioContext();
      const src = ctx.createMediaElementSource(audio);
      analyser = ctx.createAnalyser();
      analyser.fftSize = FFT; analyser.smoothingTimeConstant = 0.7;
      src.connect(analyser); analyser.connect(ctx.destination);
      freq = new Uint8Array(analyser.frequencyBinCount); wave = new Uint8Array(FFT);
    }
    await ctx.resume();
    await audio.play();
  };
  const tick = (now) => {
    if (!running) return;
    requestAnimationFrame(tick);
    const gap = now - last;
    if (!seen) { last = now; return; }
    if (gap < 1000 / FPS - 4) return;
    if (onSlow && gap < 1000) {                    // longer gaps are a hidden tab, not a slow device
      slow = gap > 48 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 40) { onSlow(); onSlow = null; }
    }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const on = !!ctx && !audio.paused;
    if (on) { analyser.getByteFrequencyData(freq); analyser.getByteTimeDomainData(wave); }
    st.draw(m.measure(now / 1000, dt, on ? freq : null, wave, ctx ? ctx.sampleRate : 48000), getOpts());
  };
  requestAnimationFrame(tick);
  return { start, pause: () => audio.pause(), stop() { running = false; watch.disconnect(); audio.pause(); if (ctx) ctx.close(); } };
}

// ---- Making the video ------------------------------------------------------------------------
// Decodes the song (an ArrayBuffer of its MP3), draws every frame and encodes both into an MP4.
// onProgress(0..1). Throws "stopped" if signal.aborted. Returns a File.
export async function render({ st, lookId, opts, songBytes, fileName, onProgress = () => {}, signal = {}, beatGap }) {
  const RATE = 48000;
  const decoded = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(songBytes);
  const left = decoded.getChannelData(0), right = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : left;
  const mono = new Float32Array(left.length);
  for (let i = 0; i < left.length; i++) mono[i] = (left[i] + right[i]) / 2;
  const seconds = decoded.duration, frames = Math.ceil(seconds * FPS);

  const muxer = new Muxer({ target: new ArrayBufferTarget(), fastStart: "in-memory", firstTimestampBehavior: "offset",
    video: { codec: "avc", width: W, height: H, frameRate: FPS }, audio: { codec: "aac", sampleRate: RATE, numberOfChannels: 2 } });
  let failed = null;
  const video = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { failed = e; } });
  video.configure({ codec: VIDEO_CODEC, width: W, height: H, bitrate: VIDEO_BPS, bitrateMode: "variable", framerate: FPS, avc: { format: "avc" } });
  const audio = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { failed = e; } });
  audio.configure({ codec: "mp4a.40.2", sampleRate: RATE, numberOfChannels: 2, bitrate: AUDIO_BPS });

  // The sound, in chunks of a second.
  for (let at = 0; at < left.length; at += RATE) {
    const n = Math.min(RATE, left.length - at), planes = new Float32Array(n * 2);
    planes.set(left.subarray(at, at + n), 0); planes.set(right.subarray(at, at + n), n);
    const data = new AudioData({ format: "f32-planar", sampleRate: RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((at / RATE) * 1e6), data: planes });
    audio.encode(data);
    data.close();
  }

  // The picture, frame by frame, always at full size.
  st.setScale(1);
  st.setLook(lookId);
  let breath = performance.now();
  const m = meter(beatGap), analyse = offlineAnalyser(mono, RATE), canvas = st.canvas;
  for (let i = 0; i < frames; i++) {
    if (signal.aborted) { video.close(); audio.close(); throw new Error("stopped"); }
    if (failed) throw failed;
    const t = i / FPS, { freq, wave } = analyse(t);
    st.draw(m.measure(t, 1 / FPS, freq, wave, RATE), opts);
    const frame = new VideoFrame(canvas, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / FPS) });
    video.encode(frame, { keyFrame: i % KEY_EVERY === 0 });
    frame.close();
    while (video.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 2));
    if (i % 15 === 0) onProgress(i / frames);
    // Let the page breathe often, so Stop and scrolling keep working while it renders.
    if (performance.now() - breath > 40) { await new Promise((r) => setTimeout(r, 0)); breath = performance.now(); }
  }
  await video.flush();
  await audio.flush();
  if (failed) throw failed;
  muxer.finalize();
  onProgress(1);
  return new File([muxer.target.buffer], fileName, { type: "video/mp4" });
}
