# Ottonomi v5

Built on the chosen `ottonomi-v2 (2).html` design.

- Develop: `npm run dev -- --port 5178`
- Publish: `npm run build`, then upload the `dist` folder to Netlify.
- Real footage: put an MP4 in `media/` with one of these names and rebuild. It replaces that illustration.
  - `01-camera-to-digital-twin.mp4` (hero), `02-alert-to-action.mp4` (operator demo),
    `03-metaciti-live-map.mp4` (MetaCiti), `04-globeye-site-map.mp4` (Globeye)
- Industry photos: replace the files in `public/img/industry-*.webp` (16:9), keeping the names.
- `stills.html` and `scripts/` only regenerate illustrations; they are not published.
- The "Watch real footage" clip is `public/video/stalled-vehicle-detection.mp4`; its still is the `.webp` beside it.
