# Launch film (30s)

- `wherediditgo-launch-16x9.mp4`: YouTube, X, Product Hunt, website
- `wherediditgo-launch-9x16.mp4`: Reels, TikTok, Shorts

The soundtrack is synthesized by `music.mjs` (no third-party samples).

## Rebuild

With the dev server running (`npm run dev`), from the repo root in PowerShell:

```powershell
$env:WDG_BASE='http://localhost:5173'; node marketing/05-launch-film/capture.mjs
```

```powershell
node marketing/05-launch-film/music.mjs; node marketing/05-launch-film/render.mjs
```

Text and timing live in `film.html`. The amounts called out on screen (`4.50+12.90`, `$17.40`) are typed by `capture.mjs`.

## Tour videos (three parts)

`tour-1-track`, `tour-2-plan` and `tour-3-private`, each in 16:9 and 9:16, with voiceover and with music only (`-novoice`). `render-tour.mjs --audio` swaps the soundtrack without re-rendering.

The voice is `edge-tts` (run through `uvx`), which sends the script text to Microsoft's speech service. Scripts and on-screen text are in `tour-scenes.mjs`. With the dev server running:

```powershell
$env:WDG_BASE='http://localhost:5173'; node marketing/05-launch-film/capture.mjs
```

```powershell
$env:WDG_BASE='http://localhost:5173'; node marketing/05-launch-film/capture-tour.mjs
```

```powershell
node marketing/05-launch-film/render-tour.mjs
```
