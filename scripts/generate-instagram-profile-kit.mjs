/**
 * Generates the complete Instagram Professional Profile Kit for WhereDidItGo:
 * 1. 2 Circular-Safe Profile Avatars (1080x1080):
 *    - avatar-dark-obsidian.png (Obsidian Emerald + Glowing Wayfinder W & App Icon)
 *    - avatar-emerald-icon.png (Studio Emerald Gradient + App Icon)
 * 2. 6 Story Highlight Covers (1080x1920, circular center-safe):
 *    - highlight-01-start-here.png
 *    - highlight-02-2sec-add.png
 *    - highlight-03-privacy.png
 *    - highlight-04-budgets.png
 *    - highlight-05-debts-goals.png
 *    - highlight-06-download.png
 * 3. 5 Grid-Safe Custom Reel Cover Thumbnails (1080x1920 with 4:5 & 1:1 center-crop safe titles):
 *    - reel-cover-01-vault-tour.png
 *    - reel-cover-02-money-habit.png
 *    - reel-cover-03-speedrun.png
 *    - reel-cover-04-chaos-control.png
 *    - reel-cover-05-viral-pov.png
 * 4. 3 "Start Here" Launch Stories (1080x1920) to populate Highlights on Day 1:
 *    - story-01-welcome.png
 *    - story-02-features.png
 *    - story-03-download-link.png
 * 5. Visual Profile Simulator Proof Sheet (profile-kit-overview.png) + Interactive HTML Hub
 *
 * Usage:
 *   node scripts/generate-instagram-profile-kit.mjs
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright'

const ROOT = process.cwd()
const IG_DIR = path.join(ROOT, 'marketing', 'instagram')
const SCREENS_DIR = path.join(IG_DIR, 'screens')
const KIT_DIR = path.join(IG_DIR, 'profile-kit')

async function toDataUri(filePath) {
  const buf = await fs.readFile(filePath)
  const ext = path.extname(filePath).toLowerCase()
  const mime = ext === '.svg' ? 'image/svg+xml' : 'image/png'
  return `data:${mime};base64,${buf.toString('base64')}`
}

function buildKitHtml(imgs) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,700&family=Outfit:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #0a0e0d;
      color: #f3f7f6;
      font-family: "Outfit", -apple-system, BlinkMacSystemFont, sans-serif;
      -webkit-font-smoothing: antialiased;
      padding: 40px;
      display: flex;
      flex-direction: column;
      gap: 48px;
    }

    /* 1080x1080 Avatars */
    .avatar {
      width: 1080px;
      height: 1080px;
      position: relative;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .avatar--obsidian {
      background:
        radial-gradient(circle at 50% 38%, rgba(45, 212, 191, 0.34), transparent 64%),
        linear-gradient(180deg, #06100e 0%, #0b1c19 100%);
    }
    .avatar--emerald {
      background:
        radial-gradient(circle at 30% 25%, rgba(94, 234, 212, 0.45), transparent 60%),
        linear-gradient(145deg, #0d6e63 0%, #062824 100%);
    }
    .avatar-ring {
      width: 860px;
      height: 860px;
      border-radius: 50%;
      border: 8px solid rgba(45, 212, 191, 0.42);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 28px;
      box-shadow: inset 0 0 90px rgba(20, 184, 166, 0.25);
    }
    .avatar-icon {
      width: 500px;
      height: 500px;
      border-radius: 118px;
      box-shadow: 0 38px 80px rgba(0, 0, 0, 0.65);
    }

    /* 1080x1920 Story Highlight Covers */
    .highlight {
      width: 1080px;
      height: 1920px;
      position: relative;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background:
        radial-gradient(circle at 50% 50%, rgba(20, 184, 166, 0.24), transparent 58%),
        linear-gradient(180deg, #060c0b 0%, #0a1513 100%);
    }
    .hl-circle {
      width: 560px;
      height: 560px;
      border-radius: 50%;
      background: linear-gradient(145deg, #112623 0%, #091412 100%);
      border: 8px solid #2dd4bf;
      box-shadow:
        0 0 0 24px rgba(45, 212, 191, 0.10),
        0 35px 80px rgba(0, 0, 0, 0.75);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #5eead4;
    }

    /* 1080x1920 Grid-Safe Reel Covers (Center 1080x1080 & 1080x1350 Safe Zone!) */
    .reel-cover {
      width: 1080px;
      height: 1920px;
      position: relative;
      overflow: hidden;
      background:
        radial-gradient(850px 700px at 50% 52%, rgba(20, 184, 166, 0.28), transparent 72%),
        linear-gradient(180deg, #050908 0%, #0a1412 52%, #050908 100%);
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      padding: 0 68px;
    }
    .reel-cover::before {
      content: "";
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(to right, rgba(94, 234, 212, 0.05) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(94, 234, 212, 0.05) 1px, transparent 1px);
      background-size: 90px 90px;
    }
    /* Everything critical stays inside the central 960px height so 1:1 and 4:5 profile grid crops NEVER cut text! */
    .rc-safe-box {
      width: 944px;
      height: 944px;
      position: relative;
      z-index: 4;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      text-align: center;
      padding: 36px 24px;
    }
    .rc-pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 12px 28px;
      border-radius: 999px;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      background: rgba(45, 212, 191, 0.16);
      border: 2px solid #2dd4bf;
      color: #5eead4;
    }
    .rc-title {
      font-family: "Fraunces", Georgia, serif;
      font-size: 82px;
      font-weight: 700;
      line-height: 1.03;
      letter-spacing: -0.03em;
      color: #f3f7f6;
      margin-top: 18px;
    }
    .rc-title span {
      display: block;
      color: var(--rc-accent, #2dd4bf);
    }
    .rc-phones {
      position: relative;
      width: 100%;
      height: 495px;
      overflow: hidden;
      border-radius: 38px;
      background: rgba(14, 27, 25, 0.85);
      border: 2px solid rgba(255, 255, 255, 0.14);
      display: flex;
      justify-content: center;
      align-items: flex-start;
      padding-top: 26px;
      box-shadow: 0 32px 70px rgba(0, 0, 0, 0.65);
    }
    .rc-phone {
      width: 380px;
      border-radius: 42px;
      padding: 9px;
      background: linear-gradient(145deg, #2b3835, #0a100f);
      box-shadow: inset 0 0 0 1.5px rgba(255,255,255,0.25), 0 28px 60px rgba(0,0,0,0.7);
      flex-shrink: 0;
    }
    .rc-phone img {
      width: 100%;
      border-radius: 33px;
      display: block;
    }

    /* 1080x1920 Launch Stories */
    .story {
      width: 1080px;
      height: 1920px;
      position: relative;
      overflow: hidden;
      padding: 130px 76px 140px;
      display: flex;
      flex-direction: column;
      background:
        radial-gradient(900px 720px at 50% 88%, rgba(20, 184, 166, 0.26), transparent 72%),
        linear-gradient(180deg, #060a09 0%, #0b1614 100%);
    }
    .story-tag {
      align-self: flex-start;
      padding: 12px 26px;
      border-radius: 999px;
      background: rgba(45, 212, 191, 0.16);
      border: 1.5px solid #2dd4bf;
      color: #5eead4;
      font-weight: 800;
      font-size: 20px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      margin-bottom: 32px;
    }
    .story h1 {
      font-family: "Fraunces", Georgia, serif;
      font-size: 78px;
      line-height: 1.04;
      letter-spacing: -0.03em;
      margin-bottom: 24px;
    }
    .story p.lead {
      font-size: 31px;
      line-height: 1.42;
      color: #a4b8b4;
      margin-bottom: 44px;
    }
  </style>
</head>
<body>

  <!-- AVATAR 1: Obsidian Emerald Studio -->
  <section class="avatar avatar--obsidian" id="avatar-dark-obsidian">
    <div class="avatar-ring">
      <img class="avatar-icon" src="${imgs.logo}" alt="" />
      <div style="font-size:56px;font-weight:900;letter-spacing:-0.02em;color:#f3f7f6;">WhereDidItGo</div>
    </div>
  </section>

  <!-- AVATAR 2: Pure App Icon Studio -->
  <section class="avatar avatar--emerald" id="avatar-emerald-icon">
    <img style="width:660px;height:660px;border-radius:155px;box-shadow:0 45px 95px rgba(0,0,0,0.65);" src="${imgs.logo}" alt="" />
  </section>

  <!-- 6 STORY HIGHLIGHT COVERS -->
  <section class="highlight" id="highlight-01-start-here">
    <div class="hl-circle">
      <svg width="240" height="240" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
    </div>
  </section>

  <section class="highlight" id="highlight-02-2sec-add">
    <div class="hl-circle">
      <svg width="240" height="240" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="16" y1="14" x2="16" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/></svg>
    </div>
  </section>

  <section class="highlight" id="highlight-03-privacy">
    <div class="hl-circle">
      <svg width="240" height="240" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
    </div>
  </section>

  <section class="highlight" id="highlight-04-budgets">
    <div class="hl-circle">
      <svg width="240" height="240" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></svg>
    </div>
  </section>

  <section class="highlight" id="highlight-05-debts-goals">
    <div class="hl-circle">
      <svg width="240" height="240" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
    </div>
  </section>

  <section class="highlight" id="highlight-06-download">
    <div class="hl-circle">
      <svg width="240" height="240" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
    </div>
  </section>

  <!-- 5 GRID-SAFE REEL COVER THUMBNAILS (1080x1920) -->
  <section class="reel-cover" id="reel-cover-01-vault-tour" style="--rc-accent:#2dd4bf;">
    <div class="rc-safe-box">
      <div>
        <div class="rc-pill">🔒 REEL 01 · LOCAL-FIRST VAULT</div>
        <div class="rc-title">Zero Bank<span>Passwords.</span></div>
      </div>
      <div class="rc-phones">
        <div class="rc-phone" style="transform:rotate(-4deg) translateX(20px);"><img src="${imgs.homeDark}" /></div>
        <div class="rc-phone" style="transform:rotate(5deg) translateX(-20px);margin-top:24px;"><img src="${imgs.security}" /></div>
      </div>
    </div>
  </section>

  <section class="reel-cover" id="reel-cover-02-money-habit" style="--rc-accent:#38bdf8;">
    <div class="rc-safe-box">
      <div>
        <div class="rc-pill" style="border-color:#38bdf8;color:#7dd3fc;background:rgba(56,189,248,0.16);">🔥 REEL 02 · 365-DAY HABIT</div>
        <div class="rc-title">Where Did<span>It Actually Go?</span></div>
      </div>
      <div class="rc-phones">
        <div class="rc-phone" style="transform:rotate(-4deg) translateX(20px);"><img src="${imgs.activity}" /></div>
        <div class="rc-phone" style="transform:rotate(5deg) translateX(-20px);margin-top:24px;"><img src="${imgs.debts}" /></div>
      </div>
    </div>
  </section>

  <section class="reel-cover" id="reel-cover-03-speedrun" style="--rc-accent:#fbbf24;">
    <div class="rc-safe-box">
      <div>
        <div class="rc-pill" style="border-color:#fbbf24;color:#fde68a;background:rgba(251,191,36,0.16);">⚡ REEL 03 · 2.8s SPEEDRUN</div>
        <div class="rc-title">Log Expenses<span>In 2.8 Seconds.</span></div>
      </div>
      <div class="rc-phones">
        <div class="rc-phone" style="transform:rotate(-4deg) translateX(20px);"><img src="${imgs.quickadd}" /></div>
        <div class="rc-phone" style="transform:rotate(5deg) translateX(-20px);margin-top:24px;"><img src="${imgs.quickaddSplit}" /></div>
      </div>
    </div>
  </section>

  <section class="reel-cover" id="reel-cover-04-chaos-control" style="--rc-accent:#2dd4bf;">
    <div class="rc-safe-box">
      <div>
        <div class="rc-pill">🚀 REEL 04 · CHAOS → CONTROL</div>
        <div class="rc-title">Crush Debts<span>4 Mo Faster.</span></div>
      </div>
      <div class="rc-phones">
        <div class="rc-phone" style="transform:rotate(-4deg) translateX(20px);"><img src="${imgs.debts}" /></div>
        <div class="rc-phone" style="transform:rotate(5deg) translateX(-20px);margin-top:24px;"><img src="${imgs.goals}" /></div>
      </div>
    </div>
  </section>

  <section class="reel-cover" id="reel-cover-05-viral-pov" style="--rc-accent:#fb7185;">
    <div class="rc-safe-box">
      <div>
        <div class="rc-pill" style="border-color:#fb7185;color:#fda4af;background:rgba(251,113,133,0.18);">📌 PINNED · 150 BPM EDIT</div>
        <div class="rc-title">100% On Your<span>Phone Alone.</span></div>
      </div>
      <div class="rc-phones">
        <div class="rc-phone" style="transform:rotate(-4deg) translateX(20px);"><img src="${imgs.homeDark}" /></div>
        <div class="rc-phone" style="transform:rotate(5deg) translateX(-20px);margin-top:24px;"><img src="${imgs.insights}" /></div>
      </div>
    </div>
  </section>

  <!-- 3 LAUNCH STORIES FOR HIGHLIGHTS -->
  <section class="story" id="story-01-welcome">
    <span class="story-tag">👋 START HERE · 01 / 03</span>
    <h1>Meet WhereDidItGo.</h1>
    <p class="lead">The fast, local-first personal money tracker built for instant clarity without bank login passwords.</p>
    <div style="flex:1;display:flex;justify-content:center;align-items:flex-start;padding-top:10px;">
      <div class="rc-phone" style="width:520px;border-radius:56px;padding:12px;"><img style="border-radius:44px;" src="${imgs.homeDark}" /></div>
    </div>
  </section>

  <section class="story" id="story-02-features">
    <span class="story-tag">⚡ WHY SWITCH · 02 / 03</span>
    <h1>Built for real daily life.</h1>
    <p class="lead">Everything works 100% offline in airplane mode—with optional encrypted Cloud Vault backup when you want it.</p>
    <div style="display:flex;flex-direction:column;gap:24px;margin-top:12px;">
      <div style="background:rgba(16,32,29,0.92);border:2px solid #2dd4bf;border-radius:30px;padding:34px;">
        <div style="font-size:34px;font-weight:800;color:#2dd4bf;">⚡ 2.8-Second QuickAdd Keypad</div>
        <div style="font-size:25px;color:#cbd9d6;margin-top:8px;">Type inline math (13.50 + 4.80), split receipts across categories, or scan paper receipts with on-device OCR.</div>
      </div>
      <div style="background:rgba(16,32,29,0.92);border:2px solid #38bdf8;border-radius:30px;padding:34px;">
        <div style="font-size:34px;font-weight:800;color:#38bdf8;">🗓 Payday Cycles &amp; Snowball Debts</div>
        <div style="font-size:25px;color:#cbd9d6;margin-top:8px;">Align monthly budgets to your real paycheck date, track savings goals, and simulate your exact debt-free month.</div>
      </div>
      <div style="background:rgba(16,32,29,0.92);border:2px solid #fbbf24;border-radius:30px;padding:34px;">
        <div style="font-size:34px;font-weight:800;color:#fbbf24;">🌍 English, Русский &amp; Тоҷикӣ</div>
        <div style="font-size:25px;color:#cbd9d6;margin-top:8px;">Native localization, world currencies, 1-tap balance spoiler blur, and biometric PIN protection.</div>
      </div>
    </div>
  </section>

  <section class="story" id="story-03-download-link">
    <span class="story-tag">⬇ FREE DOWNLOAD · 03 / 03</span>
    <h1>Try it free right now.</h1>
    <p class="lead">Core tracking, budgets, goals, debts, and local JSON/CSV backups are 100% free forever—with zero ads.</p>
    <div style="background:linear-gradient(145deg,#0d3b35,#071f1c);border:3px solid #2dd4bf;border-radius:42px;padding:52px;text-align:center;margin-top:20px;box-shadow:0 38px 80px rgba(0,0,0,0.65);">
      <img src="${imgs.logo}" style="width:160px;height:160px;border-radius:38px;margin-bottom:28px;box-shadow:0 20px 45px rgba(0,0,0,0.5);" />
      <div style="font-size:46px;font-weight:900;color:#f3f7f6;margin-bottom:16px;">WhereDidItGo v1.1.6</div>
      <div style="font-size:27px;color:#9eb3af;margin-bottom:42px;">Android APK · Google Play · Instant Web Vault</div>
      <div style="display:inline-block;background:#2dd4bf;color:#04201d;font-size:34px;font-weight:900;padding:28px 54px;border-radius:999px;">🔗 TAP LINK STICKER / LINK IN BIO</div>
    </div>
  </section>

</body>
</html>`
}

const ITEMS = [
  'avatar-dark-obsidian',
  'avatar-emerald-icon',
  'highlight-01-start-here',
  'highlight-02-2sec-add',
  'highlight-03-privacy',
  'highlight-04-budgets',
  'highlight-05-debts-goals',
  'highlight-06-download',
  'reel-cover-01-vault-tour',
  'reel-cover-02-money-habit',
  'reel-cover-03-speedrun',
  'reel-cover-04-chaos-control',
  'reel-cover-05-viral-pov',
  'story-01-welcome',
  'story-02-features',
  'story-03-download-link',
]

async function buildProfileSimulatorSheet(browser) {
  const toUri = async (p) => toDataUri(p)
  const av = await toUri(path.join(KIT_DIR, 'avatar-dark-obsidian.png'))
  const hls = await Promise.all([
    toUri(path.join(KIT_DIR, 'highlight-01-start-here.png')),
    toUri(path.join(KIT_DIR, 'highlight-02-2sec-add.png')),
    toUri(path.join(KIT_DIR, 'highlight-03-privacy.png')),
    toUri(path.join(KIT_DIR, 'highlight-04-budgets.png')),
    toUri(path.join(KIT_DIR, 'highlight-05-debts-goals.png')),
    toUri(path.join(KIT_DIR, 'highlight-06-download.png')),
  ])
  const rc5 = await toUri(path.join(KIT_DIR, 'reel-cover-05-viral-pov.png'))
  const rc3 = await toUri(path.join(KIT_DIR, 'reel-cover-03-speedrun.png'))
  const rc4 = await toUri(path.join(KIT_DIR, 'reel-cover-04-chaos-control.png'))
  const p12 = await toUri(path.join(IG_DIR, '12-download-cta.png'))
  const p11 = await toUri(path.join(IG_DIR, '11-languages-currencies.png'))
  const p10 = await toUri(path.join(IG_DIR, '10-privacy-blur-biometrics.png'))
  const p09 = await toUri(path.join(IG_DIR, '09-insights-heatmap.png'))
  const p08 = await toUri(path.join(IG_DIR, '08-debts-and-loans.png'))
  const p07 = await toUri(path.join(IG_DIR, '07-savings-goals.png'))

  const rc1 = await toUri(path.join(KIT_DIR, 'reel-cover-01-vault-tour.png'))
  const rc2 = await toUri(path.join(KIT_DIR, 'reel-cover-02-money-habit.png'))
  const st1 = await toUri(path.join(KIT_DIR, 'story-01-welcome.png'))
  const st2 = await toUri(path.join(KIT_DIR, 'story-02-features.png'))
  const st3 = await toUri(path.join(KIT_DIR, 'story-03-download-link.png'))

  const hlLabels = ['Start Here', '2.8s Add', 'Privacy', 'Budgets', 'Debts/Goals', 'Download']

  const simHtml = `<!doctype html>
<html>
<head>
  <meta charset="UTF-8" />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,700&family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 2200px;
      background: #070b0a;
      color: #f3f7f6;
      font-family: "Outfit", system-ui, sans-serif;
      padding: 48px;
      display: grid;
      grid-template-columns: 820px 1fr;
      gap: 48px;
      align-items: start;
    }
    /* Left: Authentic Instagram Mobile Profile Simulator */
    .ig-phone {
      background: #000000;
      border: 2px solid rgba(255,255,255,0.16);
      border-radius: 48px;
      padding: 36px 28px 40px;
      box-shadow: 0 40px 90px rgba(0,0,0,0.75);
    }
    .ig-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 24px;
      font-weight: 700;
      margin-bottom: 28px;
      padding: 0 8px;
    }
    .ig-header {
      display: flex;
      align-items: center;
      gap: 36px;
      margin-bottom: 22px;
      padding: 0 8px;
    }
    .ig-avatar {
      width: 148px;
      height: 148px;
      border-radius: 50%;
      padding: 4px;
      background: linear-gradient(135deg, #2dd4bf, #fbbf24);
      flex-shrink: 0;
    }
    .ig-avatar img {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      object-fit: cover;
      border: 4px solid #000;
    }
    .ig-stats {
      display: flex;
      justify-content: space-around;
      flex: 1;
      text-align: center;
    }
    .ig-stat-num { font-size: 26px; font-weight: 800; }
    .ig-stat-lbl { font-size: 16px; color: #a1a1aa; }
    .ig-bio {
      padding: 0 8px;
      margin-bottom: 26px;
    }
    .ig-name { font-size: 22px; font-weight: 800; margin-bottom: 3px; }
    .ig-cat { font-size: 17px; color: #71717a; font-weight: 600; margin-bottom: 10px; }
    .ig-lines { font-size: 18px; line-height: 1.48; color: #e4e4e7; }
    .ig-link {
      color: #5eead4;
      font-weight: 700;
      font-size: 18px;
      margin-top: 8px;
      display: inline-block;
    }
    .ig-highlights {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 12px;
      margin-bottom: 28px;
      text-align: center;
    }
    .ig-hl-ring {
      width: 96px;
      height: 96px;
      margin: 0 auto 8px;
      border-radius: 50%;
      border: 2px solid #27272a;
      padding: 3px;
      overflow: hidden;
    }
    .ig-hl-ring img {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      object-fit: cover;
    }
    .ig-hl-txt { font-size: 14px; color: #d4d4d8; font-weight: 500; }
    .ig-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 5px;
    }
    .ig-cell {
      position: relative;
      aspect-ratio: 4 / 5;
      overflow: hidden;
      background: #111;
    }
    .ig-cell img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center;
      display: block;
    }
    .pin-badge {
      position: absolute;
      top: 10px;
      right: 10px;
      background: rgba(0,0,0,0.75);
      color: #fbbf24;
      font-size: 13px;
      font-weight: 800;
      padding: 5px 10px;
      border-radius: 99px;
      border: 1px solid rgba(251,191,36,0.5);
    }

    /* Right column: Kit Showcase */
    .right-col {
      display: flex;
      flex-direction: column;
      gap: 32px;
    }
    .sec-title {
      font-size: 24px;
      font-weight: 800;
      color: #5eead4;
      margin-bottom: 14px;
      letter-spacing: -0.01em;
    }
    .row-5 {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 16px;
    }
    .row-3 {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
    }
    .thumb-card {
      border-radius: 18px;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.14);
      background: #111a18;
    }
    .thumb-card img {
      width: 100%;
      display: block;
    }
  </style>
</head>
<body>
  <!-- LEFT: Complete Instagram Professional Profile Preview -->
  <div class="ig-phone">
    <div class="ig-top">
      <span>wherediditgo.app ✓</span>
      <span style="font-size:15px;color:#5eead4;background:rgba(45,212,191,0.14);padding:6px 14px;border-radius:99px;">Professional Dashboard ↗</span>
    </div>
    <div class="ig-header">
      <div class="ig-avatar"><img src="${av}" /></div>
      <div class="ig-stats">
        <div><div class="ig-stat-num">17</div><div class="ig-stat-lbl">Posts</div></div>
        <div><div class="ig-stat-num">100%</div><div class="ig-stat-lbl">Local-First</div></div>
        <div><div class="ig-stat-num">0</div><div class="ig-stat-lbl">Bank Logins</div></div>
      </div>
    </div>
    <div class="ig-bio">
      <div class="ig-name">WhereDidItGo · Local-First Expense &amp; Budget Tracker</div>
      <div class="ig-cat">Software · Personal Finance App</div>
      <div class="ig-lines">
        🔒 100% On-Device Money Vault (Works in Airplane Mode)<br/>
        ⚡ 2.8s QuickAdd Math · Split Receipts · On-Device OCR<br/>
        🗓️ Payday Cycles · Goals · Snowball Debts · EN / RU / TJ<br/>
        👇 Free Offline Core Forever (Android APK &amp; Web Vault)
      </div>
      <span class="ig-link">🔗 moneytracker-vert-nu.vercel.app</span>
    </div>

    <div class="ig-highlights">
      ${hls
        .map(
          (src, i) => `
        <div>
          <div class="ig-hl-ring"><img src="${src}" /></div>
          <div class="ig-hl-txt">${hlLabels[i]}</div>
        </div>`,
        )
        .join('')}
    </div>

    <div class="ig-grid">
      <div class="ig-cell"><img src="${rc5}" /><span class="pin-badge">📌 PIN #1 · VIRAL</span></div>
      <div class="ig-cell"><img src="${rc3}" /><span class="pin-badge">📌 PIN #2 · 2.8s</span></div>
      <div class="ig-cell"><img src="${rc4}" /><span class="pin-badge">📌 PIN #3 · DEBTS</span></div>
      <div class="ig-cell"><img src="${p12}" /></div>
      <div class="ig-cell"><img src="${p11}" /></div>
      <div class="ig-cell"><img src="${p10}" /></div>
      <div class="ig-cell"><img src="${p09}" /></div>
      <div class="ig-cell"><img src="${p08}" /></div>
      <div class="ig-cell"><img src="${p07}" /></div>
    </div>
  </div>

  <!-- RIGHT: 5 Custom Reel Covers + 3 Launch Highlight Stories -->
  <div class="right-col">
    <div>
      <div class="sec-title">5 Grid-Safe 1080×1920 Reel Cover Thumbnails (Titles Safe in 9:16, 4:5 &amp; 1:1 Crops)</div>
      <div class="row-5">
        <div class="thumb-card"><img src="${rc1}" /></div>
        <div class="thumb-card"><img src="${rc2}" /></div>
        <div class="thumb-card"><img src="${rc3}" /></div>
        <div class="thumb-card"><img src="${rc4}" /></div>
        <div class="thumb-card"><img src="${rc5}" /></div>
      </div>
    </div>

    <div>
      <div class="sec-title">3 Day-1 Launch Stories (1080×1920) — Post to Story &amp; Save to "Start Here" / "Download" Highlights</div>
      <div class="row-3">
        <div class="thumb-card"><img src="${st1}" /></div>
        <div class="thumb-card"><img src="${st2}" /></div>
        <div class="thumb-card"><img src="${st3}" /></div>
      </div>
    </div>
  </div>
</body>
</html>`

  const page = await browser.newPage({ viewport: { width: 2200, height: 1660 }, deviceScaleFactor: 1 })
  await page.setContent(simHtml, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  await page.screenshot({ path: path.join(IG_DIR, 'profile-kit-overview.png'), fullPage: true })
  await page.close()
}

async function main() {
  await fs.mkdir(KIT_DIR, { recursive: true })

  const imgs = {
    logo: await toDataUri(path.join(ROOT, 'docs', 'logo.png')),
    homeDark: await toDataUri(path.join(SCREENS_DIR, 'home-dark.png')),
    quickadd: await toDataUri(path.join(SCREENS_DIR, 'quickadd.png')),
    quickaddSplit: await toDataUri(path.join(SCREENS_DIR, 'quickadd-split.png')),
    activity: await toDataUri(path.join(SCREENS_DIR, 'activity.png')),
    debts: await toDataUri(path.join(SCREENS_DIR, 'debts.png')),
    goals: await toDataUri(path.join(SCREENS_DIR, 'goals.png')),
    insights: await toDataUri(path.join(SCREENS_DIR, 'insights.png')),
    security: await toDataUri(path.join(SCREENS_DIR, 'security.png')),
  }

  const tempHtml = path.join(KIT_DIR, '.kit-render.html')
  await fs.writeFile(tempHtml, buildKitHtml(imgs), 'utf8')

  const browser = await chromium.launch({ headless: true })
  try {
    const context = await browser.newContext({
      viewport: { width: 1200, height: 2000 },
      deviceScaleFactor: 1,
    })
    const page = await context.newPage()
    await page.goto(`file:///${tempHtml.replace(/\\/g, '/')}`, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(300)

    for (const id of ITEMS) {
      const outPath = path.join(KIT_DIR, `${id}.png`)
      await page.locator(`#${id}`).screenshot({ path: outPath })
      console.log(`   ✓ ${id}.png`)
    }
    await context.close()

    console.log('Rendering Instagram Professional Profile Simulator overview...')
    await buildProfileSimulatorSheet(browser)
    console.log('   ✓ profile-kit-overview.png')
  } finally {
    await browser.close()
    await fs.unlink(tempHtml).catch(() => {})
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
