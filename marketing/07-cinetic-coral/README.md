# Coral films

Three short videos made from real app screens (demo data, Midnight Coral theme).
Music and effects are synthesized in `sound.py`, so there is nothing to license or credit.

| File in `videos/` | Size | Length | Where |
| --- | --- | --- | --- |
| `wherediditgo-coral-launch.mp4` | 1920x1080 | 19 s | YouTube, X, Product Hunt |
| `wherediditgo-coral-receipt.mp4` | 1080x1920 | 14.5 s | Reels, TikTok, Shorts |
| `wherediditgo-coral-languages.mp4` | 1080x1920 | 13.5 s | Reels, TikTok, Shorts |

## Rebuild (PowerShell, from this folder)

```powershell
& "$HOME\.cinetic\venv\Scripts\python.exe" films.py render all
```

Text and timing are in `films.py`. To take new screenshots, run `npm run dev`, then
`$env:WDG_BASE="http://localhost:5173"; node capture.mjs`.

The receipt and its store are made up. The scan result is the app's real OCR of that image.
