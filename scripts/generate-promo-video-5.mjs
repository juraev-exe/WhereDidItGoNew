/**
 * Renders Reel #5 ("VIRAL MONTAGEM VELOCITY EDIT" · 150 BPM · 21.0s · 1080x1920):
 * - 0.00s - 2.40s: Viral POV Tension Hook ("POV: You deleted every finance app that asked for your bank password...")
 *   with underwater muffled cowbell build, red warning glitch scanlines, and drop countdown meter
 * - 2.40s - 16.80s: 9 Rapid-Fire 1.60s (4-beat @ 150 BPM) Velocity Cuts with heavy camera shake,
 *   beat-zoom punches, RGB neon shockwaves, warp speed lines, and 3D whip-flipping phones
 * - 16.80s - 21.00s: Stadium Phonk Drop Finale + 3-Phone Trophy Formation + Trending Audio Marquee
 *
 * Usage:
 *   node scripts/generate-promo-video-5.mjs
 */
import fs from 'node:fs/promises'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { chromium } from 'playwright'

const ROOT = process.cwd()
const IG_DIR = path.join(ROOT, 'marketing', 'instagram')
const SCREENS_DIR = path.join(IG_DIR, 'screens')
const PROD_DIR = path.join(ROOT, 'productions', 'wherediditgo-launch')
const AUDIO_WAV = path.join(PROD_DIR, 'audio', 'soundtrack-reel5.wav')
const OUT_MP4 = path.join(IG_DIR, 'wherediditgo-reel-5-viral-trend-9x16.mp4')
const OUT_PROD_MP4 = path.join(PROD_DIR, 'wherediditgo-reel-5.mp4')
const KEYFRAMES_PNG = path.join(IG_DIR, 'reel-5-keyframes.png')

const FPS = 30
const DURATION = 21.0
const TOTAL_FRAMES = Math.round(FPS * DURATION) // 630 frames

async function toDataUri(filePath) {
  const buf = await fs.readFile(filePath)
  const ext = path.extname(filePath).toLowerCase()
  const mime = ext === '.svg' ? 'image/svg+xml' : 'image/png'
  return `data:${mime};base64,${buf.toString('base64')}`
}

function buildViralHtml(assets) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,700&family=Outfit:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #000; overflow: hidden; }
    canvas { display: block; width: 1080px; height: 1920px; }
  </style>
</head>
<body>
  <canvas id="stage" width="1080" height="1920"></canvas>
  <script>
    const ASSETS = ${JSON.stringify(assets)};
    const IMAGES = {};

    window.preloadAll = async () => {
      await document.fonts.ready;
      await Promise.all(Object.entries(ASSETS).map(([k, src]) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => { IMAGES[k] = img; resolve(); };
        img.onerror = reject;
        img.src = src;
      })));
    };

    const canvas = document.getElementById('stage');
    const ctx = canvas.getContext('2d');
    const W = 1080;
    const H = 1920;
    const BPM = 150.0;
    const BEAT = 60.0 / BPM; // 0.400s exact

    const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const prog = (t, t0, t1) => clamp((t - t0) / Math.max(0.0001, t1 - t0), 0, 1);
    const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
    const easeOutQuint = (x) => 1 - Math.pow(1 - x, 5);
    const springPop = (x) => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      return 1 - Math.exp(-7.5 * x) * Math.cos(14.0 * x);
    };

    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
    }

    // 10 Hard Beat-Cut Timestamps (Every 4 beats = 1.60s starting at 2.40s drop!)
    const CUTS = [2.40, 4.00, 5.60, 7.20, 8.80, 10.40, 12.00, 13.60, 15.20, 16.80];

    function applyVelocityCamera(t) {
      const beatPhase = (t / BEAT) % 1.0;
      const beatPump = t >= 2.40 ? Math.exp(-beatPhase * 6.5) * 0.022 : 0;

      let sx = 0;
      let sy = 0;
      let zoomPunch = 0;
      let rotTilt = 0;

      for (let i = 0; i < CUTS.length; i++) {
        const dt = t - CUTS[i];
        if (dt >= 0 && dt < 0.42) {
          const isMajor = (i === 0 || i === CUTS.length - 1);
          const pwr = isMajor ? 1.55 : 1.05;
          const decay = Math.exp(-dt * 14.0) * pwr;
          sx += Math.sin(dt * 145.0) * 24.0 * decay;
          sy += Math.cos(dt * 120.0) * 20.0 * decay;
          zoomPunch += 0.058 * decay;
          rotTilt += (i % 2 === 0 ? 1 : -1) * 1.8 * decay;
        }
      }

      const s = 1.0 + beatPump + zoomPunch;
      ctx.translate(W / 2 + sx, H / 2 + sy);
      ctx.rotate((rotTilt * Math.PI) / 180);
      ctx.scale(s, s);
      ctx.translate(-W / 2, -H / 2);
    }

    function drawVelocityStage(t, accentRgb = '45, 212, 191') {
      const beatPhase = (t / BEAT) % 1.0;
      const pulse = t >= 2.40 ? Math.exp(-beatPhase * 5.0) : 0.2;

      ctx.fillStyle = '#030605';
      ctx.fillRect(-100, -100, W + 200, H + 200);

      // Pulsing dual neon studio spotlight
      const cx = W * 0.5 + Math.sin(t * 1.8) * 130;
      const cy = H * 0.52 + Math.cos(t * 1.4) * 90;
      const orb = ctx.createRadialGradient(cx, cy, 20, cx, cy, 780 + pulse * 140);
      orb.addColorStop(0, \`rgba(\${accentRgb}, \${0.32 + pulse * 0.14})\`);
      orb.addColorStop(0.5, 'rgba(56, 189, 248, 0.10)');
      orb.addColorStop(1, 'rgba(3, 6, 5, 0)');
      ctx.fillStyle = orb;
      ctx.fillRect(0, 0, W, H);

      // Warp tunnel speed streaks
      ctx.save();
      ctx.translate(W / 2, H * 0.54);
      const streaks = 42;
      for (let i = 0; i < streaks; i++) {
        const ang = (i / streaks) * Math.PI * 2 + (i % 4) * 0.08;
        const spd = (t >= 2.40 ? 920 : 320) + (i * 193) % 600;
        const cyc = (t * spd + i * 83) % 820;
        const r0 = 130 + cyc;
        const r1 = r0 + (t >= 2.40 ? 110 : 45);
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
        ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.strokeStyle = \`rgba(\${accentRgb}, \${clamp((cyc / 820) * (1 - cyc / 820) * 3.0, 0, 0.72)})\`;
        ctx.lineWidth = 2.5 + (i % 3);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      ctx.restore();

      // Cyber floor grid
      ctx.save();
      ctx.strokeStyle = \`rgba(\${accentRgb}, 0.065)\`;
      ctx.lineWidth = 1;
      const gs = 90;
      const oy = (t * 75) % gs;
      for (let x = 0; x <= W; x += gs) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      for (let y = -gs + oy; y <= H; y += gs) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      ctx.restore();
    }

    function drawPhone(imgKey, opts = {}) {
      const img = IMAGES[imgKey];
      if (!img) return;
      const {
        x = W / 2,
        y = 1120,
        w = 530,
        rot = 0,
        scale = 1,
        alpha = 1,
        bezel = 'obsidian',
        glow = 0.48,
        glowRgb = '45, 212, 191',
      } = opts;
      const h = w * (844 / 390);
      const pad = Math.round(w * 0.024);
      const rOuter = Math.round(w * 0.11);
      const rInner = rOuter - pad;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.scale(scale, scale);

      if (glow > 0) {
        const g = ctx.createRadialGradient(0, 0, w * 0.12, 0, 0, w * 0.92);
        g.addColorStop(0, \`rgba(\${glowRgb}, \${glow})\`);
        g.addColorStop(1, \`rgba(\${glowRgb}, 0)\`);
        ctx.fillStyle = g;
        ctx.fillRect(-w, -h * 0.7, w * 2, h * 1.4);
      }

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
      ctx.shadowBlur = 72;
      ctx.shadowOffsetY = 32;
      roundRect(ctx, -w / 2, -h / 2, w, h, rOuter);
      const frameGrad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      if (bezel === 'silver') {
        frameGrad.addColorStop(0, '#ffffff');
        frameGrad.addColorStop(0.5, '#dfe5e3');
        frameGrad.addColorStop(1, '#b8c4c1');
      } else {
        frameGrad.addColorStop(0, '#2e3d3a');
        frameGrad.addColorStop(0.5, '#121917');
        frameGrad.addColorStop(1, '#060a09');
      }
      ctx.fillStyle = frameGrad;
      ctx.fill();
      ctx.restore();

      roundRect(ctx, -w / 2, -h / 2, w, h, rOuter);
      ctx.strokeStyle = bezel === 'silver' ? 'rgba(255,255,255,0.9)' : \`rgba(\${glowRgb}, 0.55)\`;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.save();
      roundRect(ctx, -w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad * 2, rInner);
      ctx.clip();
      ctx.drawImage(img, -w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad * 2);

      const sheen = ctx.createLinearGradient(-w / 2, -h / 2, w * 0.4, h * 0.25);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
      sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();

      roundRect(ctx, -40, -h / 2 + pad + 10, 80, 7, 4);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fill();
      ctx.restore();
    }

    function drawCard(x, y, w, h, opts = {}) {
      const {
        r = 30,
        bg = 'rgba(12, 25, 23, 0.95)',
        border = '#2dd4bf',
        alpha = 1,
        scale = 1,
      } = opts;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.scale(scale, scale);
      ctx.translate(-(x + w / 2), -(y + h / 2));

      ctx.shadowColor = 'rgba(0, 0, 0, 0.60)';
      ctx.shadowBlur = 46;
      ctx.shadowOffsetY = 20;
      roundRect(ctx, x, y, w, h, r);
      ctx.fillStyle = bg;
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = border;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    function drawCutShockwaves(t) {
      ctx.save();
      const colors = ['#2dd4bf', '#fbbf24', '#38bdf8', '#a78bfa', '#fb7185'];
      CUTS.forEach((tc, idx) => {
        const dt = t - tc;
        if (dt > 0 && dt < 0.72) {
          const p = dt / 0.72;
          const col = colors[idx % colors.length];
          const r = 50 + easeOutCubic(p) * 720;
          ctx.beginPath();
          ctx.arc(W / 2, 1060, r, 0, Math.PI * 2);
          ctx.strokeStyle = col;
          ctx.globalAlpha = (1 - p) * 0.9;
          ctx.lineWidth = (1 - p) * 20 + 2;
          ctx.stroke();

          // 24 radial sparks
          for (let s = 0; s < 24; s++) {
            const a = (s / 24) * Math.PI * 2 + idx * 0.5;
            const sr = 40 + easeOutCubic(p) * (580 * (0.65 + (s % 4) * 0.16));
            ctx.beginPath();
            ctx.arc(W / 2 + Math.cos(a) * sr, 1060 + Math.sin(a) * sr, (1 - p) * 8, 0, Math.PI * 2);
            ctx.fillStyle = s % 2 === 0 ? col : '#ffffff';
            ctx.fill();
          }
        }
      });
      ctx.restore();
    }

    function drawViralTrendingAudioHud(t) {
      const beatPhase = (t / BEAT) % 1.0;
      const pulse = Math.exp(-beatPhase * 4.5);

      ctx.save();
      // Top header badge
      roundRect(ctx, 72, 74, 48, 48, 14);
      ctx.fillStyle = 'rgba(45, 212, 191, 0.20)';
      ctx.fill();
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#5eead4';
      ctx.font = '900 24px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('W', 96, 99);

      ctx.fillStyle = '#f3f7f6';
      ctx.font = '800 28px "Outfit", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('WhereDidItGo', 136, 99);

      // Top-right Trending Audio Pill with upward arrow ↗
      const tag = '↗ TRENDING AUDIO · 150 BPM';
      ctx.font = '800 17px "Outfit", sans-serif';
      const tw = ctx.measureText(tag).width + 42;
      const tx = W - 72 - tw;
      roundRect(ctx, tx, 78, tw, 42, 21);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.fillText(tag, tx + tw / 2, 100);

      // Bottom Instagram Reels Trending Audio Marquee + 32-Bar Equalizer
      const bars = 32;
      const bw = 18;
      const gap = 10;
      const totalW = bars * bw + (bars - 1) * gap;
      const sx = (W - totalW) / 2;
      const by = 1884;

      for (let i = 0; i < bars; i++) {
        const cDist = 1 - Math.abs(i - 15.5) / 16;
        const w1 = Math.abs(Math.sin(t * 14.0 + i * 0.6));
        const w2 = Math.abs(Math.cos(t * 21.0 - i * 0.4));
        const h = 10 + (w1 * 0.55 + w2 * 0.45 + pulse * 0.75) * 54 * (0.45 + 0.55 * cDist);
        roundRect(ctx, sx + i * (bw + gap), by - h, bw, h, 5);
        ctx.fillStyle = i % 3 === 0 ? '#2dd4bf' : (i % 3 === 1 ? '#fbbf24' : '#38bdf8');
        ctx.globalAlpha = 0.78;
        ctx.fill();
      }

      // Instagram Audio Pill at y = 1765
      ctx.globalAlpha = 1;
      roundRect(ctx, 90, 1720, 900, 86, 43);
      ctx.fillStyle = 'rgba(7, 15, 14, 0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Spinning Vinyl Disc icon on left
      ctx.save();
      ctx.translate(142, 1763);
      ctx.rotate(t * 4.5);
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fillStyle = '#2dd4bf';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#04201d';
      ctx.fill();
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.font = '800 26px "Outfit", sans-serif';
      ctx.fillStyle = '#f3f7f6';
      ctx.fillText('♫ MONTAGEM: WHERE DID IT GO (150 BPM VIP) ↗', 188, 1764);
      ctx.restore();
    }

    // 9 Rapid-Fire 1.60s Velocity Shots (2.40s -> 16.80s)
    const VELOCITY_SHOTS = [
      {
        t0: 2.40,
        badge: 'DROP · 100% LOCAL VAULT',
        h1: 'ZERO BANK LOGINS.',
        h2: '$15,750.50 ON DEVICE.',
        img: 'homeDark',
        img2: 'insights',
        pill: '🔒 Works in Airplane Mode · Zero Cloud Lock-In',
        rgb: '45, 212, 191',
        col: '#2dd4bf',
      },
      {
        t0: 4.00,
        badge: '2.8s QUICKADD MATH',
        h1: '13.50 + 4.80 =',
        h2: '$18.30 IN 2 TAPS.',
        img: 'quickadd',
        pill: '⚡ Inline Calculator Keypad + Smart Defaults',
        rgb: '251, 191, 36',
        col: '#fbbf24',
      },
      {
        t0: 5.60,
        badge: '3x SPLIT RECEIPTS',
        h1: 'ONE TARGET RUN.',
        h2: '3 CLEAN BUDGETS.',
        img: 'quickaddSplit',
        pill: '🛒 Groceries $52.40 · Home $19.20 · Health $13.00',
        rgb: '56, 189, 248',
        col: '#38bdf8',
      },
      {
        t0: 7.20,
        badge: 'PAYDAY BUDGET CYCLES',
        h1: 'PAID ON THE 15TH?',
        h2: 'START ON THE 15TH.',
        img: 'budgetsCycle',
        pill: '🗓 Custom Cycle: Nov 15 – Dec 14 Active',
        rgb: '45, 212, 191',
        col: '#2dd4bf',
      },
      {
        t0: 8.80,
        badge: 'SAVINGS GOALS',
        h1: 'TOKYO FLIGHT FUND.',
        h2: '82% ($2,450 / $3K).',
        img: 'goals',
        pill: '✈ Dedicated Targets Kept Separate From Spend',
        rgb: '167, 139, 250',
        col: '#a78bfa',
      },
      {
        t0: 10.40,
        badge: 'SNOWBALL DEBT PAYOFF',
        h1: 'TRACK WHO OWES WHO.',
        h2: 'DEBT-FREE JAN 2027.',
        img: 'debts',
        pill: '🚀 I Lent ($235) · I Borrowed ($75) · Snowball Slider',
        rgb: '251, 191, 36',
        col: '#fbbf24',
      },
      {
        t0: 12.00,
        badge: '365-DAY HEATMAP',
        h1: '82-DAY STREAK 🔥',
        h2: '64% SAVINGS RATE.',
        img: 'activity',
        img2: 'insights',
        pill: '📊 Spent 42% Less · $57.13 Daily Burn Rate',
        rgb: '45, 212, 191',
        col: '#2dd4bf',
      },
      {
        t0: 13.60,
        badge: 'PUBLIC SPOILER BLUR',
        h1: 'SHARE YOUR SCREEN.',
        h2: 'NEVER YOUR BALANCE.',
        img: 'homeBlur',
        img2: 'security',
        pill: '👁 1-Tap Eye Blur + Face ID, Fingerprint & PIN',
        rgb: '251, 113, 133',
        col: '#fb7185',
      },
      {
        t0: 15.20,
        badge: '3 LANGUAGES & THEMES',
        h1: 'ENGLISH · РУССКИЙ',
        h2: '& ТОҶИКӢ NATIVE.',
        img: 'homeRu',
        img2: 'homeLight',
        pill: '🌍 USD · EUR · RUB · TJS + Light, Dark & OLED',
        rgb: '56, 189, 248',
        col: '#38bdf8',
      },
    ];

    window.renderAtTime = (t) => {
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      applyVelocityCamera(t);

      if (t < 2.40) {
        // ACT 1 (0.00s - 2.40s): VIRAL POV TENSION HOOK BEFORE THE PHONK DROP!
        drawVelocityStage(t, '244, 63, 94');

        const p = springPop(prog(t, 0.05, 0.65));
        drawCard(72, 230, W - 144, 470, {
          r: 38,
          scale: p,
          bg: 'rgba(28, 10, 16, 0.95)',
          border: '#fb7185'
        });

        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = '900 24px "Outfit", sans-serif';
        ctx.fillStyle = '#fbbf24';
        ctx.fillText('⚡ WAIT FOR THE 2.4s DROP...', W / 2, 300);

        ctx.font = '700 60px "Fraunces", Georgia, serif';
        ctx.fillStyle = '#f3f7f6';
        ctx.fillText('POV: You finally deleted', W / 2, 390);
        ctx.fillText('every finance app that', W / 2, 466);
        ctx.fillStyle = '#fb7185';
        ctx.fillText('asked for your bank login.', W / 2, 542);

        // Drop Countdown Progress Bar
        const dp = prog(t, 0.0, 2.38);
        roundRect(ctx, 160, 610, W - 320, 24, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fill();
        roundRect(ctx, 160, 610, (W - 320) * dp, 24, 12);
        ctx.fillStyle = dp > 0.75 ? '#2dd4bf' : '#fb7185';
        ctx.fill();
        ctx.restore();

        // Teaser dark phone silhouette rising from below
        const rise = easeOutCubic(prog(t, 0.2, 2.35));
        drawPhone('homeDark', {
          x: W / 2,
          y: 1460 - rise * 180,
          w: 520,
          rot: (1 - rise) * -12,
          scale: 0.85 + 0.15 * rise,
          glow: 0.45,
          glowRgb: '244, 63, 94'
        });
      } else if (t < 16.80) {
        // ACT 2 (2.40s - 16.80s): 9 RAPID-FIRE 1.60s PHONK VELOCITY SHOTS!
        const idx = Math.min(VELOCITY_SHOTS.length - 1, Math.floor((t - 2.40) / 1.60));
        const shot = VELOCITY_SHOTS[idx];
        const lt = t - shot.t0;
        const p = springPop(prog(lt, 0.0, 0.48));

        drawVelocityStage(t, shot.rgb);

        // Giant Kinetic Velocity Headline
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = '900 72px "Outfit", sans-serif';
        ctx.fillStyle = '#f3f7f6';
        ctx.fillText(shot.h1, W / 2, 210 + (1 - p) * 40);
        ctx.fillStyle = shot.col;
        ctx.fillText(shot.h2, W / 2, 294 + (1 - p) * 40);
        ctx.restore();

        // Floating Superpower Pill
        drawCard(84, 415, W - 168, 96, {
          r: 48,
          scale: p,
          bg: 'rgba(10, 24, 22, 0.96)',
          border: shot.col
        });
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = '800 29px "Outfit", sans-serif';
        ctx.fillStyle = '#f3f7f6';
        ctx.fillText(shot.pill, W / 2, 473);
        ctx.restore();

        // 3D Whip-Flipping Phone(s)
        const dir = idx % 2 === 0 ? 1 : -1;
        if (shot.img2) {
          drawPhone(shot.img2, {
            x: W / 2 + dir * 210 + (1 - p) * dir * 240,
            y: 1185,
            w: 455,
            rot: dir * 8.5,
            scale: 0.88 + 0.12 * p,
            glow: 0.42,
            glowRgb: shot.rgb,
            bezel: shot.img2 === 'homeLight' ? 'silver' : 'obsidian'
          });
          drawPhone(shot.img, {
            x: W / 2 - dir * 165 - (1 - p) * dir * 240,
            y: 1155,
            w: 495,
            rot: -dir * 4.5,
            scale: 0.90 + 0.10 * p,
            glow: 0.58,
            glowRgb: shot.rgb
          });
        } else {
          drawPhone(shot.img, {
            x: W / 2 + (1 - p) * dir * 320,
            y: 1165,
            w: 540,
            rot: lerp(dir * 24, -dir * 3, p),
            scale: 0.84 + 0.16 * p,
            glow: 0.62,
            glowRgb: shot.rgb
          });
        }
      } else {
        // ACT 3 (16.80s - 21.00s): STADIUM PHONK FINALE & DOWNLOAD CTA
        const lt = t - 16.80;
        drawVelocityStage(t, '45, 212, 191');

        const cp = springPop(prog(lt, 0.04, 0.65));
        drawCard(72, 185, W - 144, 780, {
          r: 42,
          scale: cp,
          bg: 'rgba(11, 34, 30, 0.97)',
          border: '#2dd4bf'
        });

        ctx.save();
        ctx.globalAlpha = cp;
        if (IMAGES.logo) {
          ctx.save();
          roundRect(ctx, 128, 240, 130, 130, 32);
          ctx.clip();
          ctx.drawImage(IMAGES.logo, 128, 240, 130, 130);
          ctx.restore();
        }

        ctx.textAlign = 'left';
        ctx.font = '900 21px "Outfit", sans-serif';
        ctx.fillStyle = '#fbbf24';
        ctx.fillText('🔥 WHEREDIDITGO V1.1.6 · FREE OFFLINE CORE', 286, 278);

        ctx.font = '700 54px "Fraunces", Georgia, serif';
        ctx.fillStyle = '#f3f7f6';
        ctx.fillText('Your money.', 286, 336);
        ctx.fillStyle = '#2dd4bf';
        ctx.fillText('On your phone alone.', 286, 396);

        const perks = [
          '100% On-Device Vault · Zero Bank Logins',
          '2.8s QuickAdd + 3x Split + Laser OCR',
          'Payday Cycles, Goals & Snowball Debts',
          '365-Day Heatmap · EN / RU / TJ Native',
        ];
        perks.forEach((pk, i) => {
          const py = 482 + i * 68;
          ctx.font = '800 29px "Outfit", sans-serif';
          ctx.fillStyle = '#2dd4bf';
          ctx.fillText('⚡', 136, py);
          ctx.fillStyle = '#e2efec';
          ctx.fillText(pk, 186, py);
        });

        const pulse = 1 + 0.032 * Math.sin(t * 10.0);
        ctx.save();
        ctx.translate(W / 2, 852);
        ctx.scale(pulse, pulse);
        roundRect(ctx, -420, -56, 840, 112, 56);
        const g = ctx.createLinearGradient(-420, 0, 420, 0);
        g.addColorStop(0, '#2dd4bf');
        g.addColorStop(1, '#fbbf24');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.font = '900 36px "Outfit", sans-serif';
        ctx.fillStyle = '#04201d';
        ctx.fillText('DOWNLOAD FREE — LINK IN BIO →', 0, 12);
        ctx.restore();
        ctx.restore();

        const pPhones = springPop(prog(lt, 0.15, 0.8));
        drawPhone('homeLight', { x: 240, y: 1445, w: 405, rot: -7, scale: pPhones, bezel: 'silver' });
        drawPhone('homeTj', { x: 840, y: 1445, w: 405, rot: 7, scale: pPhones });
        drawPhone('homeDark', { x: 540, y: 1405, w: 450, rot: 0, scale: pPhones, glow: 0.62 });
      }

      drawCutShockwaves(t);
      drawViralTrendingAudioHud(t);
      ctx.restore();
    };

    window.renderBatchJpegs = (times) => {
      return times.map((t) => {
        window.renderAtTime(t);
        return canvas.toDataURL('image/jpeg', 0.96).split(',')[1];
      });
    };
  </script>
</body>
</html>`
}

async function main() {
  console.log('1/4 Loading retina screen assets for Reel #5...')
  const assets = {
    homeDark: await toDataUri(path.join(SCREENS_DIR, 'home-dark.png')),
    homeLight: await toDataUri(path.join(SCREENS_DIR, 'home-light.png')),
    homeBlur: await toDataUri(path.join(SCREENS_DIR, 'home-blur.png')),
    homeRu: await toDataUri(path.join(SCREENS_DIR, 'home-ru.png')),
    homeTj: await toDataUri(path.join(SCREENS_DIR, 'home-tj.png')),
    quickadd: await toDataUri(path.join(SCREENS_DIR, 'quickadd.png')),
    quickaddSplit: await toDataUri(path.join(SCREENS_DIR, 'quickadd-split.png')),
    budgetsCycle: await toDataUri(path.join(SCREENS_DIR, 'budgets-cycle.png')),
    goals: await toDataUri(path.join(SCREENS_DIR, 'goals.png')),
    activity: await toDataUri(path.join(SCREENS_DIR, 'activity.png')),
    debts: await toDataUri(path.join(SCREENS_DIR, 'debts.png')),
    insights: await toDataUri(path.join(SCREENS_DIR, 'insights.png')),
    security: await toDataUri(path.join(SCREENS_DIR, 'security.png')),
    logo: await toDataUri(path.join(ROOT, 'docs', 'logo.png')),
  }

  const tempHtml = path.join(IG_DIR, '.reel5-renderer.html')
  await fs.writeFile(tempHtml, buildViralHtml(assets), 'utf8')

  const browser = await chromium.launch({ headless: true })
  try {
    const context = await browser.newContext({
      viewport: { width: 1080, height: 1920 },
      deviceScaleFactor: 1,
    })
    const page = await context.newPage()
    await page.goto(`file:///${tempHtml.replace(/\\/g, '/')}`, { waitUntil: 'networkidle' })
    await page.evaluate(() => window.preloadAll())

    console.log(`2/4 Rendering ${TOTAL_FRAMES} frames (21s @ ${FPS}fps, 1080x1920) & piping to FFmpeg...`)
    const ffmpegArgs = [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-framerate', String(FPS),
      '-i', 'pipe:0',
      '-i', AUDIO_WAV,
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '17',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      '-shortest',
      OUT_MP4,
    ]

    const ff = spawn('ffmpeg', ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] })
    let ffErr = ''
    ff.stderr.on('data', (d) => { ffErr += d.toString() })
    const ffDone = new Promise((resolve, reject) => {
      ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`FFmpeg exited ${code}:\n${ffErr.slice(-800)}`))))
    })

    const BATCH = 15
    for (let start = 0; start < TOTAL_FRAMES; start += BATCH) {
      const times = []
      for (let f = start; f < Math.min(TOTAL_FRAMES, start + BATCH); f++) {
        times.push(f / FPS)
      }
      const b64List = await page.evaluate((ts) => window.renderBatchJpegs(ts), times)
      for (const b64 of b64List) {
        const buf = Buffer.from(b64, 'base64')
        if (!ff.stdin.write(buf)) {
          await new Promise((r) => ff.stdin.once('drain', r))
        }
      }
      if ((start / BATCH) % 7 === 0) {
        console.log(`   ... Reel #5 frame ${Math.min(TOTAL_FRAMES, start + BATCH)} / ${TOTAL_FRAMES}`)
      }
    }
    ff.stdin.end()
    await ffDone
    await fs.copyFile(OUT_MP4, OUT_PROD_MP4)
    console.log(`   ✓ Saved ${OUT_MP4}`)

    console.log('3/4 Rendering 8-frame keyframe proof sheet for Reel #5...')
    const keyTimes = [1.2, 2.7, 4.4, 6.0, 9.2, 12.4, 14.0, 18.2]
    const keyB64s = await page.evaluate((ts) => window.renderBatchJpegs(ts), keyTimes)

    const sheetPage = await browser.newPage({ viewport: { width: 1760, height: 1120 } })
    await sheetPage.setContent(`<!doctype html>
      <html>
      <body style="margin:0;padding:32px;background:#040807;font-family:system-ui,sans-serif;color:#e2efec;">
        <div style="display:grid;grid-template-columns:repeat(8,1fr);gap:16px;">
          ${keyB64s
            .map(
              (b, i) => `
            <div style="display:flex;flex-direction:column;gap:8px;align-items:center;">
              <img src="data:image/jpeg;base64,${b}" style="width:100%;border-radius:12px;border:1px solid rgba(255,255,255,0.16);" />
              <span style="font-size:13px;color:#5eead4;font-weight:700;">t = ${keyTimes[i].toFixed(1)}s</span>
            </div>`,
            )
            .join('')}
        </div>
      </body>
      </html>`)
    await sheetPage.screenshot({ path: KEYFRAMES_PNG, fullPage: true })
    await context.close()
  } finally {
    await browser.close()
    await fs.unlink(tempHtml).catch(() => {})
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
