# The Sound Room - Visualizer

A web page where an artist turns a song and a cover picture into a 1080p winter music video for The Sound Room broadcast.

1. Choose a song (MP3).
2. Choose a cover picture (JPEG or PNG; required).
3. Pick one of 10 scenes and adjust its colours and settings while the preview plays.
4. Press **Make my video**: a full-length 1920×1080 MP4 is made in the browser (H.264 at about 8 Mbps, 30 fps, AAC 192 kbps stereo; about 61 MB per minute of song).
5. Download it, or submit it to The Sound Room at https://upload.thesoundroom.link/shows/flagship/submit.

Everything runs in the visitor's browser. Nothing is uploaded to a server and there is no backend, so the site can be hosted as plain static files.

## Scenes

Golden Snowfall, Velvet Ring, Silver Snow, Champagne, Glass Ornament, Aurora, Fireside Glow, Silk Ribbon, Midnight Line, Hi-Fi Glow.

## Hosting

Serve this folder as static files, with `index.html` at the root of the site (for example at https://visualizer.thesoundroom.link/). Requirements:

- HTTPS (browsers only allow video encoding on secure pages).
- `.js` and `.mjs` files served as `text/javascript`.
- No build step, no environment variables and no server code.

The page loads its fonts from Google Fonts; everything else is in this folder.

## Try it locally

```bash
python3 -m http.server 8742
```

Then open http://localhost:8742 in Chrome, Edge or Safari (recent versions).

## Files

- `index.html`: the page
- `visualizer/engine.js`: audio analysis, preview and MP4 rendering
- `visualizer/christmas/`: the 10 scenes and their shared lighting and cover helpers
- `lib/`: three.js r187 and mp4-muxer, with their licences
