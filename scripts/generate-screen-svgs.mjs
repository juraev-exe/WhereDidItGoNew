import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('docs/screens-svg');
fs.mkdirSync(OUT_DIR, { recursive: true });

const LIGHT = {
  bg: '#f7f4ee',
  surface: '#fdfbf7',
  container: '#efe9df',
  containerHigh: '#e6dfd2',
  primary: '#0b6e6a',
  primaryLight: '#1f7a74',
  primaryContainer: '#d8ece8',
  onPrimaryContainer: '#073835',
  ink: '#1a1815',
  muted: '#5b554c',
  subtle: '#8b8378',
  outline: 'rgba(26,24,21,0.10)',
  income: '#15803d',
  incomeBg: '#dcfce7',
  expense: '#b91c1c',
  expenseBg: '#fee2e2',
  warning: '#b45309',
  warningBg: '#fef3c7',
};

const DARK = {
  bg: '#000000',
  surface: '#0f0f10',
  container: '#19191b',
  containerHigh: '#232325',
  primary: '#2dd4bf',
  primaryContainer: '#0c2623',
  ink: '#ededed',
  muted: '#a1a1a6',
  outline: 'rgba(237,237,237,0.12)',
  income: '#4ade80',
  expense: '#f87171',
};

const BASE_CSS = `
  .f-sans { font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }
  .f-mono { font-family: "JetBrains Mono", "SF Mono", ui-monospace, Consolas, monospace; font-variant-numeric: tabular-nums; }
  @keyframes fadeUp {
    0% { opacity: 0; translate: 0 16px; }
    100% { opacity: 1; translate: 0 0; }
  }
  @keyframes popIn {
    0% { opacity: 0; scale: 0.92; }
    100% { opacity: 1; scale: 1; }
  }
  @keyframes pulseSoft {
    0%, 100% { scale: 1; opacity: 1; }
    50% { scale: 1.04; opacity: 0.9; }
  }
  @keyframes floatY {
    0%, 100% { translate: 0 0; }
    50% { translate: 0 -5px; }
  }
  @keyframes shimmer {
    0% { translate: -160px 0; }
    100% { translate: 460px 0; }
  }
  .a-up-1 { animation: fadeUp 0.6s cubic-bezier(0.22,1,0.36,1) 0.05s both; }
  .a-up-2 { animation: fadeUp 0.6s cubic-bezier(0.22,1,0.36,1) 0.16s both; }
  .a-up-3 { animation: fadeUp 0.6s cubic-bezier(0.22,1,0.36,1) 0.28s both; }
  .a-up-4 { animation: fadeUp 0.6s cubic-bezier(0.22,1,0.36,1) 0.40s both; }
  .a-up-5 { animation: fadeUp 0.6s cubic-bezier(0.22,1,0.36,1) 0.52s both; }
  .a-pop { animation: popIn 0.55s cubic-bezier(0.22,1,0.36,1) 0.2s both; }
  .a-pulse { animation: pulseSoft 2.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
  .a-float { animation: floatY 3.4s ease-in-out infinite; }
`;

function wrapSvg({ title, bg = LIGHT.bg, dark = false, extraCss = '', defs = '', body }) {
  const safeTitle = title.replaceAll('&', '&amp;');
  const statusInk = dark ? '#ededed' : '#1a1815';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 844" width="390" height="844" role="img" aria-label="${safeTitle}">
  <title>${safeTitle}</title>
  <defs>
    <linearGradient id="tealGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b6e6a"/>
      <stop offset="100%" stop-color="#1f7a74"/>
    </linearGradient>
    <linearGradient id="heroCardGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.96"/>
      <stop offset="100%" stop-color="#efe9df" stop-opacity="0.88"/>
    </linearGradient>
    <linearGradient id="darkHeroGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#19191b"/>
      <stop offset="100%" stop-color="#0f0f10"/>
    </linearGradient>
    <filter id="cardShadow" x="-10%" y="-10%" width="120%" height="125%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#1a1815" flood-opacity="0.06"/>
    </filter>
    ${defs}
  </defs>
  <style>${BASE_CSS}${extraCss}</style>

  <!-- Screen Background -->
  <rect width="390" height="844" rx="44" fill="${bg}"/>

  <!-- Status Bar -->
  <g class="f-sans" fill="${statusInk}">
    <text x="32" y="34" font-size="13" font-weight="700">9:41</text>
    <rect x="148" y="16" width="94" height="26" rx="13" fill="#111111"/>
    <circle cx="222" cy="29" r="4" fill="#1f2937"/>
    <g transform="translate(308, 22)">
      <rect x="0" y="7" width="3" height="5" rx="1"/>
      <rect x="5" y="5" width="3" height="7" rx="1"/>
      <rect x="10" y="2" width="3" height="10" rx="1"/>
      <rect x="15" y="0" width="3" height="12" rx="1" opacity="0.35"/>
      <rect x="24" y="2" width="20" height="10" rx="3" fill="none" stroke="${statusInk}" stroke-width="1.3"/>
      <rect x="26" y="4" width="14" height="6" rx="1.5" fill="${dark ? '#2dd4bf' : '#0b6e6a'}"/>
    </g>
  </g>

  ${body}

  <!-- Home Indicator -->
  <rect x="128" y="826" width="134" height="5" rx="2.5" fill="${statusInk}" opacity="0.24"/>
</svg>`;
}

function bottomNav(activeIndex = 0, dark = false) {
  const bg = dark ? '#141415' : '#fdfbf7';
  const stroke = dark ? 'rgba(237,237,237,0.12)' : 'rgba(26,24,21,0.08)';
  const muted = dark ? '#85858b' : '#736c62';
  const primary = dark ? '#2dd4bf' : '#0b6e6a';
  const labels = ['Home', 'Activity', '', 'Budgets', 'Insights'];
  const xs = [44, 114, 195, 276, 346];
  const icons = [
    `<path d="M-8 2 L0 -6 L8 2 V8 H3 V3 H-3 V8 H-8 Z" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linejoin="round"/>`,
    `<path d="M-8 -4 H8 M-8 1 H4 M-8 6 H6" fill="none" stroke="COLOR" stroke-width="1.8" stroke-linecap="round"/>`,
    ``,
    `<rect x="-7" y="-6" width="14" height="12" rx="2.5" fill="none" stroke="COLOR" stroke-width="1.8"/><path d="M-7 -1 H7" stroke="COLOR" stroke-width="1.5"/>`,
    `<path d="M-7 6 V1 M0 6 V-5 M7 6 V-1" stroke="COLOR" stroke-width="2" stroke-linecap="round"/>`,
  ];

  let items = '';
  for (let i = 0; i < 5; i++) {
    if (i === 2) {
      items += `
        <g transform="translate(${xs[i]}, 776)" class="a-pulse">
          <circle r="24" fill="${primary}"/>
          <path d="M-8 0 H8 M0 -8 V8" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
        </g>`;
    } else {
      const col = i === activeIndex ? primary : muted;
      items += `
        <g transform="translate(${xs[i]}, 776)">
          ${icons[i].replaceAll('COLOR', col)}
          <text y="22" text-anchor="middle" font-size="10" font-weight="${i === activeIndex ? '700' : '500'}" fill="${col}" class="f-sans">${labels[i]}</text>
        </g>`;
    }
  }

  return `
  <g>
    <rect x="14" y="744" width="362" height="68" rx="24" fill="${bg}" stroke="${stroke}" filter="url(#cardShadow)"/>
    ${items}
  </g>`;
}

// 1. ONBOARDING
const onboardingSvg = wrapSvg({
  title: 'WhereDidItGo — Onboarding',
  extraCss: `
    @keyframes stepGrow { 0% { width: 12px; } 100% { width: 42px; } }
    .step-active { animation: stepGrow 0.8s cubic-bezier(0.22,1,0.36,1) 0.2s both; }
  `,
  body: `
    <g class="f-sans">
      <!-- Top Brand & Step Pills -->
      <text x="195" y="88" text-anchor="middle" font-size="16" font-weight="700" fill="${LIGHT.primary}" letter-spacing="-0.3">WhereDidItGo</text>
      <g transform="translate(133, 108)">
        <rect x="0" y="0" width="42" height="6" rx="3" fill="${LIGHT.primary}" class="step-active"/>
        <rect x="50" y="0" width="28" height="6" rx="3" fill="${LIGHT.containerHigh}"/>
        <rect x="86" y="0" width="28" height="6" rx="3" fill="${LIGHT.containerHigh}"/>
      </g>

      <!-- Hero Illustration Card -->
      <g class="a-pop" transform="translate(24, 140)">
        <rect width="342" height="236" rx="24" fill="${LIGHT.primaryContainer}" stroke="${LIGHT.outline}"/>
        <circle cx="171" cy="92" r="46" fill="#ffffff" opacity="0.85" class="a-float"/>
        <g transform="translate(171, 92)" class="a-float">
          <rect x="-22" y="-18" width="44" height="36" rx="8" fill="url(#tealGrad)"/>
          <path d="M-12 -2 H12 M-12 6 H4" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="18" cy="-14" r="10" fill="#15803d"/>
          <path d="M14 -14 L17 -11 L23 -17" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <text x="171" y="172" text-anchor="middle" font-size="22" font-weight="800" fill="${LIGHT.ink}" letter-spacing="-0.5">Your money, on your device.</text>
        <text x="171" y="198" text-anchor="middle" font-size="13" fill="${LIGHT.muted}">No bank logins. No cloud tracking. Zero ads.</text>
      </g>

      <!-- Currency Picker -->
      <g class="a-up-2" transform="translate(24, 402)">
        <text x="4" y="14" font-size="12" font-weight="700" fill="${LIGHT.muted}" letter-spacing="0.6">PRIMARY CURRENCY</text>
        <g transform="translate(0, 26)">
          <rect x="0" y="0" width="164" height="58" rx="14" fill="${LIGHT.surface}" stroke="${LIGHT.primary}" stroke-width="2" filter="url(#cardShadow)"/>
          <text x="16" y="26" font-size="15" font-weight="700" fill="${LIGHT.ink}">USD ($)</text>
          <text x="16" y="44" font-size="11" fill="${LIGHT.primary}">US Dollar · Selected</text>
          <circle cx="140" cy="29" r="9" fill="${LIGHT.primary}"/>
          <path d="M136 29 L139 32 L145 26" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>

          <rect x="178" y="0" width="164" height="58" rx="14" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
          <text x="194" y="26" font-size="15" font-weight="700" fill="${LIGHT.ink}">EUR (€)</text>
          <text x="194" y="44" font-size="11" fill="${LIGHT.muted}">Euro</text>

          <rect x="0" y="70" width="164" height="58" rx="14" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
          <text x="16" y="96" font-size="15" font-weight="700" fill="${LIGHT.ink}">TJS (SM)</text>
          <text x="16" y="114" font-size="11" fill="${LIGHT.muted}">Tajik Somoni</text>

          <rect x="178" y="70" width="164" height="58" rx="14" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
          <text x="194" y="96" font-size="15" font-weight="700" fill="${LIGHT.ink}">RUB (₽)</text>
          <text x="194" y="114" font-size="11" fill="${LIGHT.muted}">Russian Ruble</text>
        </g>
      </g>

      <!-- Privacy Guarantee Pill -->
      <g class="a-up-3" transform="translate(24, 586)">
        <rect width="342" height="62" rx="16" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <circle cx="32" cy="31" r="14" fill="${LIGHT.primaryContainer}"/>
        <path d="M32 23 L38 26 V32 C38 35.5 35.5 38 32 39 C28.5 38 26 35.5 26 32 V26 Z" fill="none" stroke="${LIGHT.primary}" stroke-width="1.8"/>
        <text x="58" y="28" font-size="13" font-weight="700" fill="${LIGHT.ink}">100% Local IndexedDB Vault</text>
        <text x="58" y="45" font-size="11.5" fill="${LIGHT.muted}">Works offline · Instant export anytime</text>
      </g>

      <!-- CTA Button -->
      <g class="a-up-4" transform="translate(24, 680)">
        <clipPath id="ctaClip"><rect width="342" height="54" rx="16"/></clipPath>
        <rect width="342" height="54" rx="16" fill="url(#tealGrad)"/>
        <g clip-path="url(#ctaClip)">
          <rect x="-80" y="0" width="70" height="54" fill="#ffffff" opacity="0.16" transform="skewX(-20)">
            <animateTransform attributeName="transform" type="translate" from="-120 0" to="480 0" dur="2.8s" repeatCount="indefinite"/>
          </rect>
        </g>
        <text x="171" y="33" text-anchor="middle" font-size="15" font-weight="700" fill="#ffffff">Start Tracking Offline →</text>
      </g>
    </g>
  `,
});

// 2. HOME
const homeSvg = wrapSvg({
  title: 'WhereDidItGo — Home Dashboard',
  body: `
    <g class="f-sans">
      <!-- Header -->
      <text x="24" y="88" font-size="20" font-weight="800" fill="${LIGHT.ink}" letter-spacing="-0.4">WhereDidItGo</text>
      <circle cx="320" cy="82" r="16" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
      <circle cx="319" cy="81" r="5" fill="none" stroke="${LIGHT.muted}" stroke-width="1.7"/>
      <path d="M323 85 L327 89" stroke="${LIGHT.muted}" stroke-width="1.7" stroke-linecap="round"/>
      <circle cx="358" cy="82" r="16" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
      <path d="M352 82 H364 M352 77 H364 M352 87 H364" stroke="${LIGHT.muted}" stroke-width="1.6" stroke-linecap="round"/>

      <!-- Month Nav -->
      <g transform="translate(24, 112)">
        <circle cx="14" cy="14" r="13" fill="${LIGHT.container}"/>
        <path d="M16 10 L11 14 L16 18" fill="none" stroke="${LIGHT.ink}" stroke-width="1.8" stroke-linecap="round"/>
        <text x="171" y="19" text-anchor="middle" font-size="15" font-weight="700" fill="${LIGHT.ink}">December 2026</text>
        <circle cx="328" cy="14" r="13" fill="${LIGHT.container}"/>
        <path d="M326 10 L331 14 L326 18" fill="none" stroke="${LIGHT.ink}" stroke-width="1.8" stroke-linecap="round"/>
      </g>

      <!-- Hero Balance Card -->
      <g class="a-pop" transform="translate(20, 152)">
        <rect width="350" height="176" rx="22" fill="url(#heroCardGrad)" stroke="${LIGHT.outline}" filter="url(#cardShadow)"/>
        <rect x="16" y="16" width="150" height="30" rx="15" fill="${LIGHT.container}"/>
        <rect x="19" y="19" width="72" height="24" rx="12" fill="${LIGHT.surface}"/>
        <text x="55" y="35" text-anchor="middle" font-size="11.5" font-weight="700" fill="${LIGHT.ink}">Balance</text>
        <text x="128" y="35" text-anchor="middle" font-size="11.5" font-weight="600" fill="${LIGHT.muted}">Month</text>

        <text x="18" y="72" font-size="12" font-weight="600" fill="${LIGHT.muted}">Available across 3 accounts</text>
        <text x="18" y="110" font-size="34" font-weight="800" fill="${LIGHT.ink}" class="f-mono" letter-spacing="-1">
          $15,750.00
          <animate attributeName="opacity" values="0.2;1" dur="0.7s" fill="freeze"/>
        </text>

        <!-- Income & Expense Pills -->
        <rect x="18" y="128" width="150" height="32" rx="10" fill="${LIGHT.incomeBg}"/>
        <text x="28" y="148" font-size="12" font-weight="700" fill="${LIGHT.income}" class="f-mono">↑ +$4,820.00</text>
        <rect x="182" y="128" width="150" height="32" rx="10" fill="${LIGHT.expenseBg}"/>
        <text x="192" y="148" font-size="12" font-weight="700" fill="${LIGHT.expense}" class="f-mono">↓ -$1,890.40</text>
      </g>

      <!-- Account Strip -->
      <g class="a-up-2" transform="translate(20, 344)">
        <rect x="0" y="0" width="112" height="66" rx="14" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="12" y="24" font-size="11" font-weight="600" fill="${LIGHT.muted}">Checking</text>
        <text x="12" y="46" font-size="14" font-weight="700" fill="${LIGHT.ink}" class="f-mono">$9,420</text>

        <rect x="120" y="0" width="112" height="66" rx="14" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="132" y="24" font-size="11" font-weight="600" fill="${LIGHT.muted}">Savings</text>
        <text x="132" y="46" font-size="14" font-weight="700" fill="${LIGHT.primary}" class="f-mono">$5,800</text>

        <rect x="240" y="0" width="110" height="66" rx="14" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="252" y="24" font-size="11" font-weight="600" fill="${LIGHT.muted}">Cash</text>
        <text x="252" y="46" font-size="14" font-weight="700" fill="${LIGHT.ink}" class="f-mono">$530</text>
      </g>

      <!-- Recent Transactions -->
      <text x="24" y="440" font-size="13" font-weight="700" fill="${LIGHT.muted}" letter-spacing="0.4">RECENT ACTIVITY</text>
      <g class="a-up-3" transform="translate(20, 454)">
        <rect width="350" height="262" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <!-- Row 1 -->
        <circle cx="34" cy="36" r="17" fill="#fef3c7"/>
        <text x="34" y="41" text-anchor="middle" font-size="15">🛒</text>
        <text x="64" y="32" font-size="14" font-weight="600" fill="${LIGHT.ink}">Whole Foods Market</text>
        <text x="64" y="49" font-size="11.5" fill="${LIGHT.muted}">Food · Groceries · Today</text>
        <text x="332" y="40" text-anchor="end" font-size="14" font-weight="700" fill="${LIGHT.expense}" class="f-mono">-$84.20</text>
        <line x1="20" y1="68" x2="330" y2="68" stroke="${LIGHT.outline}"/>

        <!-- Row 2 -->
        <circle cx="34" cy="100" r="17" fill="${LIGHT.primaryContainer}"/>
        <text x="34" y="105" text-anchor="middle" font-size="15">💻</text>
        <text x="64" y="96" font-size="14" font-weight="600" fill="${LIGHT.ink}">Electronics</text>
        <text x="64" y="113" font-size="11.5" fill="${LIGHT.muted}">Shopping · Checking</text>
        <text x="332" y="104" text-anchor="end" font-size="14" font-weight="700" fill="${LIGHT.expense}" class="f-mono">-$231.90</text>
        <line x1="20" y1="132" x2="330" y2="132" stroke="${LIGHT.outline}"/>

        <!-- Row 3 -->
        <circle cx="34" cy="164" r="17" fill="${LIGHT.incomeBg}"/>
        <text x="34" y="169" text-anchor="middle" font-size="15">💼</text>
        <text x="64" y="160" font-size="14" font-weight="600" fill="${LIGHT.ink}">Payday Deposit</text>
        <text x="64" y="177" font-size="11.5" fill="${LIGHT.muted}">Income · Main Checking</text>
        <text x="332" y="168" text-anchor="end" font-size="14" font-weight="700" fill="${LIGHT.income}" class="f-mono">+$2,410.00</text>
        <line x1="20" y1="196" x2="330" y2="196" stroke="${LIGHT.outline}"/>

        <!-- Row 4 -->
        <circle cx="34" cy="228" r="17" fill="#e0e7ff"/>
        <text x="34" y="233" text-anchor="middle" font-size="15">☕</text>
        <text x="64" y="224" font-size="14" font-weight="600" fill="${LIGHT.ink}">Blue Bottle Coffee</text>
        <text x="64" y="241" font-size="11.5" fill="${LIGHT.muted}">Dining · Cash Wallet</text>
        <text x="332" y="232" text-anchor="end" font-size="14" font-weight="700" fill="${LIGHT.expense}" class="f-mono">-$6.50</text>
      </g>

      ${bottomNav(0)}
    </g>
  `,
});

// 3. QUICK ADD SHEET
const quickAddSvg = wrapSvg({
  title: 'WhereDidItGo — Quick Add Math Sheet',
  extraCss: `
    @keyframes sheetSlide { 0% { translate: 0 140px; opacity: 0; } 100% { translate: 0 0; opacity: 1; } }
    .sheet-up { animation: sheetSlide 0.65s cubic-bezier(0.22,1,0.36,1) 0.08s both; }
  `,
  body: `
    <g class="f-sans">
      <!-- Dimmed Background Hint -->
      <text x="24" y="88" font-size="20" font-weight="800" fill="${LIGHT.ink}" opacity="0.35">WhereDidItGo</text>
      <rect x="20" y="110" width="350" height="120" rx="22" fill="${LIGHT.surface}" opacity="0.45"/>
      <rect width="390" height="844" rx="44" fill="#1a1815" opacity="0.28"/>

      <!-- Bottom Sheet -->
      <g class="sheet-up" transform="translate(0, 148)">
        <path d="M0 28 C0 12.5 12.5 0 28 0 H362 C377.5 0 390 12.5 390 28 V696 H0 Z" fill="${LIGHT.bg}"/>
        <rect x="173" y="10" width="44" height="4.5" rx="2.25" fill="${LIGHT.subtle}" opacity="0.45"/>

        <text x="24" y="44" font-size="19" font-weight="800" fill="${LIGHT.ink}">Add Transaction</text>
        <rect x="276" y="24" width="90" height="30" rx="15" fill="${LIGHT.primaryContainer}"/>
        <text x="321" y="43" text-anchor="middle" font-size="11.5" font-weight="700" fill="${LIGHT.primary}">📷 Scan</text>

        <!-- Segmented Type Switcher -->
        <rect x="24" y="68" width="342" height="40" rx="12" fill="${LIGHT.container}"/>
        <rect x="28" y="72" width="110" height="32" rx="9" fill="${LIGHT.surface}" filter="url(#cardShadow)"/>
        <text x="83" y="92" text-anchor="middle" font-size="13" font-weight="700" fill="${LIGHT.expense}">Expense</text>
        <text x="195" y="92" text-anchor="middle" font-size="13" font-weight="600" fill="${LIGHT.muted}">Income</text>
        <text x="307" y="92" text-anchor="middle" font-size="13" font-weight="600" fill="${LIGHT.muted}">Transfer</text>

        <!-- Inline Math Calculator Display -->
        <g transform="translate(24, 124)">
          <rect width="342" height="114" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.primary}" stroke-width="1.5"/>
          <text x="18" y="34" font-size="14" font-weight="600" fill="${LIGHT.muted}" class="f-mono">847.20 − 615.30</text>
          <text x="18" y="84" font-size="38" font-weight="800" fill="${LIGHT.ink}" class="f-mono" letter-spacing="-1">$231.90</text>
          <rect x="186" y="54" width="2.5" height="34" rx="1" fill="${LIGHT.primary}">
            <animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite"/>
          </rect>
          <rect x="244" y="64" width="82" height="26" rx="8" fill="${LIGHT.primaryContainer}"/>
          <text x="285" y="81" text-anchor="middle" font-size="11" font-weight="700" fill="${LIGHT.primary}">AUTO MATH</text>
        </g>

        <!-- Category & Subcategory -->
        <g transform="translate(24, 256)">
          <text x="2" y="14" font-size="11.5" font-weight="700" fill="${LIGHT.muted}" letter-spacing="0.5">CATEGORY &amp; SUBCATEGORY</text>
          <g transform="translate(0, 24)">
            <rect x="0" y="0" width="106" height="40" rx="12" fill="${LIGHT.primaryContainer}" stroke="${LIGHT.primary}"/>
            <text x="53" y="25" text-anchor="middle" font-size="12.5" font-weight="700" fill="${LIGHT.onPrimaryContainer}">🛍 Shopping</text>
            <rect x="114" y="0" width="106" height="40" rx="12" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
            <text x="167" y="25" text-anchor="middle" font-size="12.5" font-weight="600" fill="${LIGHT.ink}">🛒 Groceries</text>
            <rect x="228" y="0" width="114" height="40" rx="12" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
            <text x="285" y="25" text-anchor="middle" font-size="12.5" font-weight="600" fill="${LIGHT.ink}">🚇 Transport</text>
          </g>
          <g transform="translate(0, 74)">
            <rect x="0" y="0" width="116" height="32" rx="16" fill="${LIGHT.primary}"/>
            <text x="58" y="20" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">→ Electronics</text>
            <rect x="124" y="0" width="92" height="32" rx="16" fill="${LIGHT.container}"/>
            <text x="170" y="20" text-anchor="middle" font-size="12" font-weight="600" fill="${LIGHT.muted}">Apparel</text>
            <rect x="224" y="0" width="84" height="32" rx="16" fill="${LIGHT.container}"/>
            <text x="266" y="20" text-anchor="middle" font-size="12" font-weight="600" fill="${LIGHT.muted}">Home</text>
          </g>
        </g>

        <!-- Account & Date Presets -->
        <g transform="translate(24, 388)">
          <rect width="166" height="52" rx="14" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
          <text x="14" y="21" font-size="10.5" font-weight="600" fill="${LIGHT.muted}">ACCOUNT</text>
          <text x="14" y="39" font-size="13" font-weight="700" fill="${LIGHT.ink}">Main Checking</text>

          <rect x="176" y="0" width="166" height="52" rx="14" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
          <text x="190" y="21" font-size="10.5" font-weight="600" fill="${LIGHT.muted}">DATE</text>
          <text x="190" y="39" font-size="13" font-weight="700" fill="${LIGHT.primary}">Today · Dec 14</text>
        </g>

        <!-- Note & Recurring -->
        <g transform="translate(24, 454)">
          <rect width="342" height="46" rx="14" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
          <text x="16" y="28" font-size="13" fill="${LIGHT.muted}">Note: USB-C Hub &amp; SSD enclosure</text>
        </g>

        <!-- Save Button -->
        <g transform="translate(24, 522)" class="a-pulse">
          <rect width="342" height="54" rx="16" fill="url(#tealGrad)"/>
          <text x="171" y="33" text-anchor="middle" font-size="15" font-weight="700" fill="#ffffff">Save Expense · $231.90</text>
        </g>
      </g>
    </g>
  `,
});

// 4. ACTIVITY + HEATMAP
const heatmapCells = [];
const palette = [LIGHT.container, '#bae0dc', '#6cbcb5', '#1f7a74', '#0b6e6a'];
for (let c = 0; c < 22; c++) {
  for (let r = 0; r < 7; r++) {
    const idx = ((c * 7 + r * 3) % 11 === 0) ? 4 : ((c + r * 2) % 5 === 0) ? 3 : ((c * r) % 4 === 1) ? 2 : ((c + r) % 3 === 0) ? 1 : 0;
    const x = 14 + c * 14.5;
    const y = 32 + r * 14.5;
    const delay = (c * 0.025).toFixed(2);
    heatmapCells.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="11" height="11" rx="2.5" fill="${palette[idx]}"><animate attributeName="opacity" from="0.1" to="1" dur="0.4s" begin="${delay}s" fill="freeze"/></rect>`);
  }
}

const activitySvg = wrapSvg({
  title: 'WhereDidItGo — Activity & Heatmap',
  body: `
    <g class="f-sans">
      <text x="24" y="88" font-size="24" font-weight="800" fill="${LIGHT.ink}" letter-spacing="-0.5">Activity</text>
      <text x="24" y="108" font-size="12.5" font-weight="600" fill="${LIGHT.muted}">142 transactions this cycle</text>

      <!-- Contribution Heatmap Card -->
      <g class="a-pop" transform="translate(20, 124)">
        <rect width="350" height="146" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}" filter="url(#cardShadow)"/>
        <text x="16" y="22" font-size="11.5" font-weight="700" fill="${LIGHT.muted}">SPENDING INTENSITY · PAST YEAR</text>
        ${heatmapCells.join('')}
      </g>

      <!-- Search Bar & Filter Chips -->
      <g class="a-up-2" transform="translate(20, 286)">
        <rect width="350" height="44" rx="13" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="16" y="27" font-size="13.5" fill="${LIGHT.muted}">🔍 Search merchants, notes, amounts…</text>
        <g transform="translate(0, 56)">
          <rect x="0" y="0" width="64" height="30" rx="15" fill="${LIGHT.primary}"/>
          <text x="32" y="19" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">All</text>
          <rect x="72" y="0" width="84" height="30" rx="15" fill="${LIGHT.container}"/>
          <text x="114" y="19" text-anchor="middle" font-size="12" font-weight="600" fill="${LIGHT.ink}">Expense</text>
          <rect x="164" y="0" width="80" height="30" rx="15" fill="${LIGHT.container}"/>
          <text x="204" y="19" text-anchor="middle" font-size="12" font-weight="600" fill="${LIGHT.ink}">Income</text>
          <rect x="252" y="0" width="84" height="30" rx="15" fill="${LIGHT.container}"/>
          <text x="294" y="19" text-anchor="middle" font-size="12" font-weight="600" fill="${LIGHT.ink}">Transfer</text>
        </g>
      </g>

      <!-- Grouped List -->
      <g class="a-up-3" transform="translate(20, 392)">
        <text x="4" y="12" font-size="11.5" font-weight="700" fill="${LIGHT.muted}">TODAY · DEC 14</text>
        <rect x="0" y="22" width="350" height="130" rx="16" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <circle cx="32" cy="54" r="16" fill="#fef3c7"/><text x="32" y="59" text-anchor="middle" font-size="14">🛒</text>
        <text x="60" y="50" font-size="14" font-weight="600" fill="${LIGHT.ink}">Whole Foods Market</text>
        <text x="60" y="66" font-size="11.5" fill="${LIGHT.muted}">Food → Groceries</text>
        <text x="332" y="57" text-anchor="end" font-size="14" font-weight="700" fill="${LIGHT.expense}" class="f-mono">-$84.20</text>
        <line x1="16" y1="86" x2="334" y2="86" stroke="${LIGHT.outline}"/>
        <circle cx="32" cy="118" r="16" fill="${LIGHT.primaryContainer}"/><text x="32" y="123" text-anchor="middle" font-size="14">💻</text>
        <text x="60" y="114" font-size="14" font-weight="600" fill="${LIGHT.ink}">Apple Store</text>
        <text x="60" y="130" font-size="11.5" fill="${LIGHT.muted}">Shopping → Electronics</text>
        <text x="332" y="121" text-anchor="end" font-size="14" font-weight="700" fill="${LIGHT.expense}" class="f-mono">-$231.90</text>

        <text x="4" y="176" font-size="11.5" font-weight="700" fill="${LIGHT.muted}">YESTERDAY · DEC 13</text>
        <rect x="0" y="186" width="350" height="130" rx="16" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <circle cx="32" cy="218" r="16" fill="${LIGHT.incomeBg}"/><text x="32" y="223" text-anchor="middle" font-size="14">💼</text>
        <text x="60" y="214" font-size="14" font-weight="600" fill="${LIGHT.ink}">Payday Deposit</text>
        <text x="60" y="230" font-size="11.5" fill="${LIGHT.muted}">Income → Salary</text>
        <text x="332" y="221" text-anchor="end" font-size="14" font-weight="700" fill="${LIGHT.income}" class="f-mono">+$2,410.00</text>
        <line x1="16" y1="250" x2="334" y2="250" stroke="${LIGHT.outline}"/>
        <circle cx="32" cy="282" r="16" fill="#fee2e2"/><text x="32" y="287" text-anchor="middle" font-size="14">🏠</text>
        <text x="60" y="278" font-size="14" font-weight="600" fill="${LIGHT.ink}">Monthly Rent</text>
        <text x="60" y="294" font-size="11.5" fill="${LIGHT.muted}">Housing · Recurring</text>
        <text x="332" y="285" text-anchor="end" font-size="14" font-weight="700" fill="${LIGHT.expense}" class="f-mono">-$900.00</text>
      </g>

      ${bottomNav(1)}
    </g>
  `,
});

// 5. BUDGETS & GOALS
const budgetsSvg = wrapSvg({
  title: 'WhereDidItGo — Budgets & Savings Goals',
  body: `
    <g class="f-sans">
      <text x="24" y="88" font-size="24" font-weight="800" fill="${LIGHT.ink}" letter-spacing="-0.5">Budgets</text>

      <!-- Segmented Tabs -->
      <g transform="translate(20, 108)">
        <rect width="350" height="38" rx="12" fill="${LIGHT.container}"/>
        <rect x="4" y="4" width="114" height="30" rx="9" fill="${LIGHT.surface}" filter="url(#cardShadow)"/>
        <text x="61" y="23" text-anchor="middle" font-size="12.5" font-weight="700" fill="${LIGHT.ink}">Monthly</text>
        <text x="175" y="23" text-anchor="middle" font-size="12.5" font-weight="600" fill="${LIGHT.muted}">Recurring</text>
        <text x="289" y="23" text-anchor="middle" font-size="12.5" font-weight="600" fill="${LIGHT.muted}">Goals</text>
      </g>

      <!-- Overall Cycle Pacing Card -->
      <g class="a-pop" transform="translate(20, 162)">
        <rect width="350" height="114" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}" filter="url(#cardShadow)"/>
        <text x="18" y="28" font-size="12" font-weight="700" fill="${LIGHT.muted}">CYCLE PACING · DAY 14 OF 31</text>
        <text x="18" y="58" font-size="24" font-weight="800" fill="${LIGHT.ink}" class="f-mono">$690 / $1,030</text>
        <rect x="252" y="38" width="80" height="24" rx="12" fill="${LIGHT.incomeBg}"/>
        <text x="292" y="54" text-anchor="middle" font-size="11" font-weight="700" fill="${LIGHT.income}">ON TRACK</text>
        <rect x="18" y="78" width="314" height="12" rx="6" fill="${LIGHT.container}"/>
        <rect x="18" y="78" width="0" height="12" rx="6" fill="${LIGHT.primary}">
          <animate attributeName="width" from="0" to="210" dur="0.9s" fill="freeze"/>
        </rect>
      </g>

      <!-- Category Budgets -->
      <g class="a-up-2" transform="translate(20, 292)">
        <rect x="0" y="0" width="350" height="72" rx="16" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="18" y="27" font-size="14" font-weight="700" fill="${LIGHT.ink}">🛒 Groceries</text>
        <text x="332" y="27" text-anchor="end" font-size="13" font-weight="700" fill="${LIGHT.ink}" class="f-mono">$410 / $600</text>
        <rect x="18" y="42" width="314" height="9" rx="4.5" fill="${LIGHT.container}"/>
        <rect x="18" y="42" width="0" height="9" rx="4.5" fill="${LIGHT.primary}">
          <animate attributeName="width" from="0" to="214" dur="0.8s" begin="0.1s" fill="freeze"/>
        </rect>

        <rect x="0" y="84" width="350" height="72" rx="16" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="18" y="111" font-size="14" font-weight="700" fill="${LIGHT.ink}">🍽 Dining Out</text>
        <text x="332" y="111" text-anchor="end" font-size="13" font-weight="700" fill="${LIGHT.warning}" class="f-mono">$185 / $250</text>
        <rect x="18" y="126" width="314" height="9" rx="4.5" fill="${LIGHT.container}"/>
        <rect x="18" y="126" width="0" height="9" rx="4.5" fill="${LIGHT.warning}">
          <animate attributeName="width" from="0" to="232" dur="0.8s" begin="0.2s" fill="freeze"/>
        </rect>

        <rect x="0" y="168" width="350" height="72" rx="16" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="18" y="195" font-size="14" font-weight="700" fill="${LIGHT.ink}">🚇 Transport</text>
        <text x="332" y="195" text-anchor="end" font-size="13" font-weight="700" fill="${LIGHT.ink}" class="f-mono">$95 / $180</text>
        <rect x="18" y="210" width="314" height="9" rx="4.5" fill="${LIGHT.container}"/>
        <rect x="18" y="210" width="0" height="9" rx="4.5" fill="${LIGHT.income}">
          <animate attributeName="width" from="0" to="166" dur="0.8s" begin="0.3s" fill="freeze"/>
        </rect>
      </g>

      <!-- Savings Goals Strip -->
      <g class="a-up-3" transform="translate(20, 550)">
        <text x="4" y="12" font-size="12" font-weight="700" fill="${LIGHT.muted}" letter-spacing="0.5">SAVINGS GOALS</text>
        <rect x="0" y="24" width="169" height="136" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="16" y="50" font-size="14" font-weight="700" fill="${LIGHT.ink}">🛡 Emergency</text>
        <text x="16" y="72" font-size="18" font-weight="800" fill="${LIGHT.primary}" class="f-mono">$7,800</text>
        <text x="16" y="92" font-size="11.5" fill="${LIGHT.muted}">of $10,000 · 78%</text>
        <rect x="16" y="114" width="137" height="8" rx="4" fill="${LIGHT.container}"/>
        <rect x="16" y="114" width="0" height="8" rx="4" fill="${LIGHT.primary}">
          <animate attributeName="width" from="0" to="107" dur="0.9s" begin="0.3s" fill="freeze"/>
        </rect>

        <rect x="181" y="24" width="169" height="136" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="197" y="50" font-size="14" font-weight="700" fill="${LIGHT.ink}">🇯🇵 Japan Trip</text>
        <text x="197" y="72" font-size="18" font-weight="800" fill="${LIGHT.income}" class="f-mono">$1,800</text>
        <text x="197" y="92" font-size="11.5" fill="${LIGHT.muted}">of $4,000 · 45%</text>
        <rect x="197" y="114" width="137" height="8" rx="4" fill="${LIGHT.container}"/>
        <rect x="197" y="114" width="0" height="8" rx="4" fill="${LIGHT.income}">
          <animate attributeName="width" from="0" to="62" dur="0.9s" begin="0.4s" fill="freeze"/>
        </rect>
      </g>

      ${bottomNav(3)}
    </g>
  `,
});

// 6. INSIGHTS
const insightsSvg = wrapSvg({
  title: 'WhereDidItGo — Insights & Analytics',
  body: `
    <g class="f-sans">
      <text x="24" y="88" font-size="24" font-weight="800" fill="${LIGHT.ink}" letter-spacing="-0.5">Insights</text>

      <!-- Period Pills -->
      <g transform="translate(20, 108)">
        <rect x="0" y="0" width="76" height="32" rx="16" fill="${LIGHT.primary}"/>
        <text x="38" y="20" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">Month</text>
        <rect x="84" y="0" width="66" height="32" rx="16" fill="${LIGHT.container}"/>
        <text x="117" y="20" text-anchor="middle" font-size="12" font-weight="600" fill="${LIGHT.ink}">3M</text>
        <rect x="158" y="0" width="70" height="32" rx="16" fill="${LIGHT.container}"/>
        <text x="193" y="20" text-anchor="middle" font-size="12" font-weight="600" fill="${LIGHT.ink}">Year</text>
        <rect x="236" y="0" width="66" height="32" rx="16" fill="${LIGHT.container}"/>
        <text x="269" y="20" text-anchor="middle" font-size="12" font-weight="600" fill="${LIGHT.ink}">All</text>
      </g>

      <!-- Runway Gauge Card -->
      <g class="a-pop" transform="translate(20, 154)">
        <rect width="350" height="154" rx="20" fill="${LIGHT.surface}" stroke="${LIGHT.outline}" filter="url(#cardShadow)"/>
        <text x="18" y="26" font-size="11.5" font-weight="700" fill="${LIGHT.muted}">BUDGET RUNWAY</text>
        <path d="M 85 118 A 90 90 0 0 1 265 118" fill="none" stroke="${LIGHT.container}" stroke-width="14" stroke-linecap="round"/>
        <path d="M 85 118 A 90 90 0 0 1 265 118" fill="none" stroke="${LIGHT.primary}" stroke-width="14" stroke-linecap="round" stroke-dasharray="283" stroke-dashoffset="283">
          <animate attributeName="stroke-dashoffset" from="283" to="95" dur="1.1s" fill="freeze"/>
        </path>
        <text x="175" y="106" text-anchor="middle" font-size="26" font-weight="800" fill="${LIGHT.ink}" class="f-mono">19 days</text>
        <text x="175" y="128" text-anchor="middle" font-size="12" font-weight="600" fill="${LIGHT.primary}">Safe daily pace: $54/day</text>
      </g>

      <!-- Cash Flow Bar Chart -->
      <g class="a-up-2" transform="translate(20, 322)">
        <rect width="350" height="170" rx="20" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="18" y="26" font-size="11.5" font-weight="700" fill="${LIGHT.muted}">CASH FLOW · 6 MONTHS</text>
        ${[
          { m: 'Jul', inc: 68, exp: 42 },
          { m: 'Aug', inc: 74, exp: 52 },
          { m: 'Sep', inc: 70, exp: 46 },
          { m: 'Oct', inc: 82, exp: 48 },
          { m: 'Nov', inc: 78, exp: 44 },
          { m: 'Dec', inc: 90, exp: 38 },
        ].map((d, i) => {
          const gx = 28 + i * 52;
          return `
            <rect x="${gx}" y="${130 - d.inc}" width="14" height="0" rx="4" fill="${LIGHT.income}">
              <animate attributeName="height" from="0" to="${d.inc}" dur="0.7s" begin="${(0.1 + i * 0.08).toFixed(2)}s" fill="freeze"/>
              <animate attributeName="y" from="130" to="${130 - d.inc}" dur="0.7s" begin="${(0.1 + i * 0.08).toFixed(2)}s" fill="freeze"/>
            </rect>
            <rect x="${gx + 17}" y="${130 - d.exp}" width="14" height="0" rx="4" fill="${LIGHT.primary}">
              <animate attributeName="height" from="0" to="${d.exp}" dur="0.7s" begin="${(0.15 + i * 0.08).toFixed(2)}s" fill="freeze"/>
              <animate attributeName="y" from="130" to="${130 - d.exp}" dur="0.7s" begin="${(0.15 + i * 0.08).toFixed(2)}s" fill="freeze"/>
            </rect>
            <text x="${gx + 15}" y="150" text-anchor="middle" font-size="10.5" font-weight="600" fill="${LIGHT.muted}">${d.m}</text>
          `;
        }).join('')}
      </g>

      <!-- Executive KPI Grid -->
      <g class="a-up-3" transform="translate(20, 506)">
        <rect x="0" y="0" width="169" height="96" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="16" y="28" font-size="11.5" font-weight="700" fill="${LIGHT.muted}">SAVINGS RATE</text>
        <text x="16" y="64" font-size="28" font-weight="800" fill="${LIGHT.income}" class="f-mono">39.2%</text>
        <text x="16" y="82" font-size="11" fill="${LIGHT.muted}">+4.8% vs last month</text>

        <rect x="181" y="0" width="169" height="96" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <text x="197" y="28" font-size="11.5" font-weight="700" fill="${LIGHT.muted}">DAILY AVERAGE</text>
        <text x="197" y="64" font-size="28" font-weight="800" fill="${LIGHT.ink}" class="f-mono">$61.00</text>
        <text x="197" y="82" font-size="11" fill="${LIGHT.primary}">Top: Housing 42%</text>
      </g>

      <!-- Wrapped Banner -->
      <g class="a-up-4" transform="translate(20, 616)">
        <rect width="350" height="58" rx="16" fill="url(#tealGrad)"/>
        <text x="20" y="34" font-size="14" font-weight="700" fill="#ffffff">✨ 2026 Spending Wrapped Ready</text>
        <text x="330" y="34" text-anchor="end" font-size="14" font-weight="700" fill="#ffffff">→</text>
      </g>

      ${bottomNav(4)}
    </g>
  `,
});

// 7. DEBTS & LOANS
const debtsSvg = wrapSvg({
  title: 'WhereDidItGo — Debts & Loans',
  body: `
    <g class="f-sans">
      <text x="24" y="88" font-size="24" font-weight="800" fill="${LIGHT.ink}" letter-spacing="-0.5">Debts &amp; Loans</text>

      <!-- Segmented Tabs -->
      <g transform="translate(20, 108)">
        <rect width="350" height="38" rx="12" fill="${LIGHT.container}"/>
        <rect x="4" y="4" width="114" height="30" rx="9" fill="${LIGHT.surface}" filter="url(#cardShadow)"/>
        <text x="61" y="23" text-anchor="middle" font-size="12.5" font-weight="700" fill="${LIGHT.ink}">Active (3)</text>
        <text x="175" y="23" text-anchor="middle" font-size="12.5" font-weight="600" fill="${LIGHT.muted}">I Lent</text>
        <text x="289" y="23" text-anchor="middle" font-size="12.5" font-weight="600" fill="${LIGHT.muted}">I Borrowed</text>
      </g>

      <!-- Summary Pair -->
      <g class="a-pop" transform="translate(20, 164)">
        <rect x="0" y="0" width="169" height="92" rx="18" fill="${LIGHT.incomeBg}" stroke="${LIGHT.outline}"/>
        <text x="16" y="28" font-size="11.5" font-weight="700" fill="${LIGHT.income}">OWED TO ME</text>
        <text x="16" y="64" font-size="26" font-weight="800" fill="${LIGHT.income}" class="f-mono">+$1,250</text>

        <rect x="181" y="0" width="169" height="92" rx="18" fill="${LIGHT.expenseBg}" stroke="${LIGHT.outline}"/>
        <text x="197" y="28" font-size="11.5" font-weight="700" fill="${LIGHT.expense}">I OWE</text>
        <text x="197" y="64" font-size="26" font-weight="800" fill="${LIGHT.expense}" class="f-mono">-$420</text>
      </g>

      <!-- Debt Cards -->
      <g class="a-up-2" transform="translate(20, 274)">
        <rect x="0" y="0" width="350" height="124" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}" filter="url(#cardShadow)"/>
        <rect x="16" y="16" width="62" height="22" rx="11" fill="${LIGHT.incomeBg}"/>
        <text x="47" y="31" text-anchor="middle" font-size="10.5" font-weight="700" fill="${LIGHT.income}">LENT</text>
        <text x="88" y="32" font-size="15" font-weight="700" fill="${LIGHT.ink}">Alex · Concert &amp; Dinner</text>
        <text x="16" y="60" font-size="20" font-weight="800" fill="${LIGHT.ink}" class="f-mono">$450.00 left</text>
        <text x="334" y="60" text-anchor="end" font-size="12" fill="${LIGHT.muted}">of $600</text>
        <rect x="16" y="76" width="318" height="8" rx="4" fill="${LIGHT.container}"/>
        <rect x="16" y="76" width="0" height="8" rx="4" fill="${LIGHT.income}">
          <animate attributeName="width" from="0" to="80" dur="0.8s" fill="freeze"/>
        </rect>
        <text x="16" y="106" font-size="12" font-weight="700" fill="${LIGHT.primary}">+ Record Partial Payment</text>

        <rect x="0" y="140" width="350" height="124" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <rect x="16" y="156" width="62" height="22" rx="11" fill="${LIGHT.incomeBg}"/>
        <text x="47" y="171" text-anchor="middle" font-size="10.5" font-weight="700" fill="${LIGHT.income}">LENT</text>
        <text x="88" y="172" font-size="15" font-weight="700" fill="${LIGHT.ink}">Sam · Camera Lens</text>
        <text x="16" y="200" font-size="20" font-weight="800" fill="${LIGHT.ink}" class="f-mono">$800.00 left</text>
        <text x="334" y="200" text-anchor="end" font-size="12" fill="${LIGHT.muted}">Due Jan 10</text>
        <rect x="16" y="216" width="318" height="8" rx="4" fill="${LIGHT.container}"/>
        <text x="16" y="246" font-size="12" font-weight="700" fill="${LIGHT.primary}">+ Record Partial Payment</text>

        <rect x="0" y="280" width="350" height="124" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}"/>
        <rect x="16" y="296" width="84" height="22" rx="11" fill="${LIGHT.expenseBg}"/>
        <text x="58" y="311" text-anchor="middle" font-size="10.5" font-weight="700" fill="${LIGHT.expense}">BORROWED</text>
        <text x="110" y="312" font-size="15" font-weight="700" fill="${LIGHT.ink}">Auto Repair</text>
        <text x="16" y="340" font-size="20" font-weight="800" fill="${LIGHT.expense}" class="f-mono">$420.00 left</text>
        <text x="334" y="340" text-anchor="end" font-size="12" fill="${LIGHT.muted}">65% paid</text>
        <rect x="16" y="356" width="318" height="8" rx="4" fill="${LIGHT.container}"/>
        <rect x="16" y="356" width="0" height="8" rx="4" fill="${LIGHT.primary}">
          <animate attributeName="width" from="0" to="206" dur="0.9s" begin="0.2s" fill="freeze"/>
        </rect>
      </g>

      ${bottomNav(0)}
    </g>
  `,
});

// 8. CATEGORIES
const categoriesSvg = wrapSvg({
  title: 'WhereDidItGo — Categories & Subcategories',
  body: `
    <g class="f-sans">
      <text x="24" y="88" font-size="24" font-weight="800" fill="${LIGHT.ink}" letter-spacing="-0.5">Categories</text>
      <g transform="translate(20, 108)">
        <rect width="350" height="38" rx="12" fill="${LIGHT.container}"/>
        <rect x="4" y="4" width="114" height="30" rx="9" fill="${LIGHT.surface}" filter="url(#cardShadow)"/>
        <text x="61" y="23" text-anchor="middle" font-size="12.5" font-weight="700" fill="${LIGHT.ink}">All (12)</text>
        <text x="175" y="23" text-anchor="middle" font-size="12.5" font-weight="600" fill="${LIGHT.muted}">Expense (9)</text>
        <text x="289" y="23" text-anchor="middle" font-size="12.5" font-weight="600" fill="${LIGHT.muted}">Income (3)</text>
      </g>

      <g class="a-up-2" transform="translate(20, 166)">
        ${[
          { x: 0, y: 0, icon: '🛒', name: 'Food &amp; Dining', subs: 'Groceries · Coffee', bg: '#fef3c7', c: '#b45309' },
          { x: 180, y: 0, icon: '🛍', name: 'Shopping', subs: 'Electronics · Home', bg: '#d8ece8', c: '#0b6e6a' },
          { x: 0, y: 158, icon: '🚇', name: 'Transport', subs: 'Metro · Fuel · Uber', bg: '#dbeafe', c: '#1d4ed8' },
          { x: 180, y: 158, icon: '🏠', name: 'Housing', subs: 'Rent · Utilities', bg: '#fee2e2', c: '#b91c1c' },
          { x: 0, y: 316, icon: '💼', name: 'Salary', subs: 'Payday · Bonus', bg: '#dcfce7', c: '#15803d' },
          { x: 180, y: 316, icon: '🩺', name: 'Health', subs: 'Pharmacy · Gym', bg: '#f3e8ff', c: '#7e22ce' },
        ].map((cat, idx) => `
          <g transform="translate(${cat.x}, ${cat.y})">
            <rect width="170" height="142" rx="20" fill="${LIGHT.surface}" stroke="${LIGHT.outline}" filter="url(#cardShadow)"/>
            <circle cx="34" cy="36" r="20" fill="${cat.bg}" class="a-pulse"/>
            <text x="34" y="42" text-anchor="middle" font-size="18">${cat.icon}</text>
            <text x="16" y="84" font-size="15" font-weight="700" fill="${LIGHT.ink}">${cat.name}</text>
            <rect x="16" y="98" width="138" height="26" rx="8" fill="${cat.bg}"/>
            <text x="24" y="115" font-size="11" font-weight="600" fill="${cat.c}">${cat.subs}</text>
          </g>
        `).join('')}
      </g>

      ${bottomNav(0)}
    </g>
  `,
});

// 9. ACCOUNTS
const accountsSvg = wrapSvg({
  title: 'WhereDidItGo — Multi-Account Balances',
  body: `
    <g class="f-sans">
      <text x="24" y="88" font-size="24" font-weight="800" fill="${LIGHT.ink}" letter-spacing="-0.5">Accounts</text>
      <circle cx="352" cy="80" r="18" fill="${LIGHT.primary}"/>
      <path d="M345 80 H359 M352 73 V87" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>

      <g class="a-pop" transform="translate(20, 114)">
        <rect width="350" height="84" rx="20" fill="url(#tealGrad)"/>
        <text x="20" y="32" font-size="12" font-weight="600" fill="#d8ece8">NET WORTH ACROSS 4 ACCOUNTS</text>
        <text x="20" y="64" font-size="28" font-weight="800" fill="#ffffff" class="f-mono">$15,440.00</text>
      </g>

      <g class="a-up-2" transform="translate(20, 218)">
        ${[
          { y: 0, icon: '🏦', name: 'Main Checking', type: 'Checking · Primary', bal: '$9,420.00', col: LIGHT.ink, badge: LIGHT.primaryContainer },
          { y: 112, icon: '💎', name: 'High-Yield Savings', type: 'Savings · 4.2% APY', bal: '$5,800.00', col: LIGHT.primary, badge: LIGHT.incomeBg },
          { y: 224, icon: '💵', name: 'Cash Wallet', type: 'Physical Cash', bal: '$530.00', col: LIGHT.ink, badge: '#fef3c7' },
          { y: 336, icon: '💳', name: 'Visa Platinum', type: 'Credit Card · Owed', bal: '-$310.00', col: LIGHT.expense, badge: LIGHT.expenseBg },
        ].map((a) => `
          <g transform="translate(0, ${a.y})">
            <rect width="350" height="96" rx="18" fill="${LIGHT.surface}" stroke="${LIGHT.outline}" filter="url(#cardShadow)"/>
            <circle cx="36" cy="48" r="21" fill="${a.badge}"/>
            <text x="36" y="54" text-anchor="middle" font-size="18">${a.icon}</text>
            <text x="70" y="42" font-size="16" font-weight="700" fill="${LIGHT.ink}">${a.name}</text>
            <text x="70" y="62" font-size="12" fill="${LIGHT.muted}">${a.type}</text>
            <text x="332" y="52" text-anchor="end" font-size="17" font-weight="800" fill="${a.col}" class="f-mono">${a.bal}</text>
          </g>
        `).join('')}
      </g>

      ${bottomNav(0)}
    </g>
  `,
});

// 10. SETTINGS & OLED PRIVACY
const settingsSvg = wrapSvg({
  title: 'WhereDidItGo — OLED Dark & Privacy',
  bg: DARK.bg,
  dark: true,
  body: `
    <g class="f-sans">
      <text x="24" y="88" font-size="24" font-weight="800" fill="${DARK.ink}" letter-spacing="-0.5">Settings</text>
      <rect x="262" y="68" width="108" height="28" rx="14" fill="${DARK.primaryContainer}" stroke="${DARK.primary}" stroke-opacity="0.4"/>
      <text x="316" y="86" text-anchor="middle" font-size="11" font-weight="700" fill="${DARK.primary}">🔒 OFFLINE VAULT</text>

      <!-- Privacy Preview Card -->
      <g class="a-pop" transform="translate(20, 114)">
        <rect width="350" height="114" rx="20" fill="url(#darkHeroGrad)" stroke="${DARK.outline}"/>
        <text x="20" y="34" font-size="12" font-weight="700" fill="${DARK.muted}">BALANCE PRIVACY MODE</text>
        <text x="20" y="76" font-size="30" font-weight="800" fill="${DARK.primary}" class="f-mono" letter-spacing="3">$•••••</text>
        <rect x="268" y="42" width="58" height="32" rx="16" fill="${DARK.primary}"/>
        <circle cx="310" cy="58" r="12" fill="#000000">
          <animate attributeName="cx" values="284;310" dur="0.5s" fill="freeze"/>
        </circle>
        <text x="20" y="98" font-size="11.5" fill="${DARK.muted}">1-tap hides every figure in public</text>
      </g>

      <!-- Settings Rows -->
      <g class="a-up-2" transform="translate(20, 246)">
        <rect width="350" height="340" rx="20" fill="${DARK.surface}" stroke="${DARK.outline}"/>
        ${[
          { y: 0, title: 'PIN &amp; Biometric Lock', sub: 'Face ID / Fingerprint enabled', badge: 'ON', col: DARK.primary },
          { y: 68, title: 'Appearance &amp; Theme', sub: 'True OLED Black (#000000)', badge: 'OLED', col: DARK.primary },
          { y: 136, title: 'Language', sub: 'English · Русский · Тоҷикӣ', badge: 'EN', col: DARK.muted },
          { y: 204, title: 'Local JSON / CSV Backup', sub: 'Last exported 2 hours ago', badge: 'READY', col: DARK.income },
          { y: 272, title: 'Encrypted P2P Sync', sub: 'Direct device-to-device QR', badge: 'LOCAL', col: DARK.muted },
        ].map((row, i) => `
          <g transform="translate(0, ${row.y})">
            <text x="20" y="30" font-size="15" font-weight="600" fill="${DARK.ink}">${row.title}</text>
            <text x="20" y="50" font-size="12" fill="${DARK.muted}">${row.sub}</text>
            <text x="330" y="40" text-anchor="end" font-size="11.5" font-weight="700" fill="${row.col}">${row.badge}</text>
            ${i < 4 ? `<line x1="20" y1="68" x2="330" y2="68" stroke="${DARK.outline}"/>` : ''}
          </g>
        `).join('')}
      </g>

      <!-- App Version Pill -->
      <g class="a-up-3" transform="translate(20, 606)">
        <rect width="350" height="58" rx="16" fill="${DARK.container}" stroke="${DARK.outline}"/>
        <text x="175" y="34" text-anchor="middle" font-size="13" font-weight="600" fill="${DARK.muted}">WhereDidItGo v1.1.6 · 14.4 MB · Zero Telemetry</text>
      </g>

      ${bottomNav(0, true)}
    </g>
  `,
});

const screens = [
  ['01-onboarding.svg', onboardingSvg],
  ['02-home.svg', homeSvg],
  ['03-quick-add.svg', quickAddSvg],
  ['04-activity.svg', activitySvg],
  ['05-budgets.svg', budgetsSvg],
  ['06-insights.svg', insightsSvg],
  ['07-debts.svg', debtsSvg],
  ['08-categories.svg', categoriesSvg],
  ['09-accounts.svg', accountsSvg],
  ['10-settings.svg', settingsSvg],
];

for (const [name, content] of screens) {
  fs.writeFileSync(path.join(OUT_DIR, name), content, 'utf8');
}
console.log(`Generated ${screens.length} animated SVGs in ${OUT_DIR}`);
