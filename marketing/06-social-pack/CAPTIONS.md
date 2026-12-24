# Social pack: what to post

## Files

| File | Where to post |
| --- | --- |
| `videos/wherediditgo-1-launch-9x16.mp4` | Reels, TikTok, Shorts |
| `videos/wherediditgo-1-launch-16x9.mp4` | YouTube, X |
| `videos/wherediditgo-2-seven-things-9x16.mp4` | Reels, TikTok, Shorts |
| `videos/wherediditgo-3-two-phones-4x5.mp4` | Instagram and Threads feed |
| `photos/story-1080x1920/` | Stories, TikTok photo posts |
| `photos/feed-1080x1350/` | Instagram carousel, Threads, Facebook |

All amounts and names on screen are demo data.

## Captions

**Launch video**
Where did your money go? WhereDidItGo keeps track: no bank login, no account needed, works offline.
moneytracker-vert-nu.vercel.app
#budgeting #moneytips #expensetracker #personalfinance #androidapps

**7 things video**
7 things your budget app should just do. Which one does yours miss? Save this for later.
#budgetapp #savingmoney #moneyhabits #personalfinance

**Two phones video**
Spent some money? Type it in seconds, even the math: 4.50+12.90.
#expensetracker #budgeting #studentbudget

**Photo carousel**
Know where it actually went. Categories, goals, debts and repeat payments in one app.
English · Русский · Тоҷикӣ
#budgeting #finance #moneymanagement

## Russian and Tajik

The videos, and the `photos/` folders, with `-ru` and `-tj` at the end of the name carry Russian and Tajik text and app screens. Each caption links to the landing page in that language.

### Русский

**Запуск**
Куда ушли ваши деньги? WhereDidItGo всё помнит: без входа в банк, без аккаунта, работает офлайн.
moneytracker-vert-nu.vercel.app/landing?lang=ru
#бюджет #деньги #учетрасходов #финансы #экономия

**7 вещей**
7 вещей, которые должно уметь приложение для бюджета. Чего не умеет ваше? Сохраните на потом.
moneytracker-vert-nu.vercel.app/landing?lang=ru
#бюджет #экономия #деньги #финансоваяграмотность

**Два телефона**
Потратили деньги? Запишите за секунды, даже суммой: 4.50+12.90.
moneytracker-vert-nu.vercel.app/landing?lang=ru
#учетрасходов #бюджет #деньги

**Карусель**
Знайте, куда всё ушло. Категории, цели, долги и повторные платежи в одном приложении.
moneytracker-vert-nu.vercel.app/landing?lang=ru
#бюджет #финансы #деньги

### Тоҷикӣ

**Муаррифӣ**
Пулатон ба куҷо рафт? WhereDidItGo ҳамаашро дар ёд дорад: бе ворид ба бонк, бе бақайдгирӣ, бе интернет ҳам кор мекунад.
moneytracker-vert-nu.vercel.app/landing?lang=tj
#пул #буҷа #хароҷот #Тоҷикистон #Душанбе

**7 кор**
7 кори ҳатмии барномаи буҷа. Барномаи шумо кадомашро наметавонад? Барои баъд нигоҳ доред.
moneytracker-vert-nu.vercel.app/landing?lang=tj
#буҷа #пасандоз #пул #Тоҷикистон

**Ду телефон**
Пул сарф кардед? Дар чанд сония нависед, ҳатто бо ҷамъ: 4.50+12.90.
moneytracker-vert-nu.vercel.app/landing?lang=tj
#хароҷот #буҷа #Душанбе

**Карусел**
Донед, ки пул куҷо рафт. Категорияҳо, ҳадафҳо, қарзҳо ва пардохтҳои такрорӣ дар як барнома.
moneytracker-vert-nu.vercel.app/landing?lang=tj
#пул #буҷа #Тоҷикистон

## Rebuild

With the dev server running (`npm run dev`), from the repo root:

Russian and Tajik screens and videos (the wording is in `strings.js`):

```powershell
$env:LANG_CODE='ru'; node marketing/06-social-pack/capture.mjs; $env:LANG_CODE='tj'; node marketing/06-social-pack/capture.mjs; $env:LANG_CODE=''
```

```powershell
$env:LANGS='ru,tj'; node marketing/06-social-pack/render-videos.mjs; $env:LANGS=''
```

```powershell
$env:LANGS='ru,tj'; node marketing/06-social-pack/render-posters.mjs; $env:LANGS=''
```

English:

```powershell
node marketing/06-social-pack/capture.mjs
```

```powershell
node marketing/06-social-pack/render-posters.mjs
```

```powershell
node marketing/06-social-pack/render-videos.mjs
```

Poster text is in `posters.html`, video text and timing in the `film-*.html` files. The music is synthesized by `render-videos.mjs`, so there is no third-party audio.
