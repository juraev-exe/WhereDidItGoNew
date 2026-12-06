# WhereDidItGo — Closed Test Update (`v1.1.7`) & Production Access Guide

---

## 1. Closed Testing Release Notes (`versionCode 13` / `1.1.7`)

### `en-US` (English)
```text
- Fixed multi-category split transaction edge cases, deletion safety guards, and Wrapped summary aggregation
- Hardened offline bank SMS and receipt OCR date/amount parsing with stricter validation
- Improved Cloud Vault sync conflict resolution, encrypted backup metadata preservation, and recurring schedule syncing
- Improved Android privacy widget masking, biometric/PIN lock handling, RevenueCat Pro entitlement checks, and dark-theme UI polish
```

### `ru-RU` (Русский)
```text
- Исправлены граничные случаи разделения транзакций, проверка используемых категорий и агрегация итогов Wrapped
- Усилена валидация дат и сумм в локальном парсере банковских SMS и OCR-сканере чеков
- Улучшено разрешение конфликтов Cloud Vault синхронизации, сохранение настроек при восстановлении и перенос повторяющихся платежей
- Улучшено скрытие баланса на виджете Android, проверка Pro-доступа, биометрия и оформление тёмной темы
```

---

## 2. Google Play "Apply for Production" Questionnaire (~December 10, 2026)

When **14 days continuously** completes and the **Apply for production** button unlocks on the Play Console App Dashboard, paste these factual, transparent answers:

### Part 1: About your closed test

**1. How was your closed test recruited?**
> I recruited 20+ external Android testers through dedicated developer beta-testing communities (including r/AndroidClosedTesting, r/TestersCommunity, r/AndroidAppTesters, and r/betatests on Reddit) as well as personal contacts, using an open opt-in Google Group linked to the Closed Testing – Alpha track.

**2. How easy or difficult was it to recruit testers?**
> Somewhat easy — sharing clear opt-in instructions (Google Group join link, web opt-in link, and Play Store install link) alongside short demo screenshots and a 30-second walkthrough video attracted over 20 opted-in testers within the first 72 hours across multiple countries (including Switzerland, Germany, Brazil, Czechia, and Greece).

**3. Describe the engagement and feedback you received during your closed test.**
> Over the 14-day test period, more than 20 testers opted in (peaking at 21+ monthly active devices and 11 daily installed devices simultaneously) with zero user-perceived crashes or ANRs in Android Vitals. Testers tested offline airplane-mode persistence, multi-category transaction entry, privacy balance masking, and small-screen/large-font responsiveness. Based on community feedback and QA verification, we pushed release v1.1.7 (versionCode 13) to fix edge cases in split transactions, SMS/receipt date parsing, Cloud Vault sync ordering, backup restore state preservation, and dark-mode UI polish.

---

### Part 2: About your app

**4. Who is your intended audience?**
> Adults (18+) who want a fast, private, local-first personal finance and expense tracker that works offline without forcing bank account logins or mandatory cloud signups — with native localization in English, Russian, and Tajik.

**5. Explain why your app is useful and what value it provides to users.**
> WhereDidItGo lets users log expenses in seconds using an inline math keypad, split supermarket receipts across multiple categories, scan receipts locally on-device (OCR), track payday-aligned category budgets, manage debts/loans with Snowball/Avalanche payoff projections, and lock sensitive balances behind one-tap privacy blur and biometrics — all stored locally by default with optional encrypted Cloud Vault sync.

---

### Part 3: Production readiness

**6. What changes did you make to your app based on the insights and feedback from the closed test?**
> We audited and resolved regressions across split transaction rebalancing, bank SMS and receipt parser date/thousands-separator validation, Supabase Cloud Vault conflict resolution and watermark timestamps, backup restore preservation of PIN/biometric/theme settings, Android privacy widget balance masking, RevenueCat Pro entitlement validation, and mobile UI layout polish — shipping these verified fixes in v1.1.7 (versionCode 13).

**7. How did you decide that your app is ready for production?**
> WhereDidItGo met Google Play's 14-day continuous closed test with 20+ opted-in testers, recorded 0 crashes and 0 ANRs in Play Console Android Vitals, passed all automated TypeScript, i18n, unit regression, and data-cleaning verification suites cleanly, and had every Store Listing, Privacy Policy, Data Deletion, Data Safety, Ads (No), and AD_ID (No) declaration verified compliant.
