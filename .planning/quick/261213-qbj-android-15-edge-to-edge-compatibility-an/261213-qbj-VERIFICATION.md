---
quick_id: 261213-qbj
phase: 261213-qbj-android-15-edge-to-edge-compatibility-an
verified: 2026-12-13
status: gaps_found
score: 1/4 must-haves verified
must_haves:
  truths:
    - "The app renders correctly edge-to-edge on API 35+ with status/navigation insets respected by interactive content."
    - "Android API 24–34 retains correct Capacitor/WebView inset behavior."
    - "Every reported edge-to-edge or deprecated-window warning is attributed to its actual app, Capacitor, or plugin source and has a verified disposition."
    - "compileSdk 36, targetSdk 36, and minSdk 24 remain supported."
---

# Quick Task 261213-qbj Verification Report

**Task Goal:** Android 15 edge-to-edge compatibility and deprecated window API warning  
**Verified:** 2026-12-13T19:32:03.603+05:00  
**Status:** gaps_found  
**Score:** 1/4 must-haves verified

## Must-Have Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | API 35+ edge-to-edge with interactive content respecting status/navigation insets | ⚠️ PARTIAL / UNPROVEN | `EdgeToEdge.enable(this)` now runs after plugin registration and before `super.onCreate(savedInstanceState)`, matching AndroidX's documented ordering. Capacitor CSS insets are configured, and the instrumentation test asserts positive top/bottom insets, but it was only assembled; API 35+ runtime and visual behavior were not exercised. |
| 2 | API 24–34 retains correct Capacitor/WebView inset behavior | ✗ FAILED / NOT RUN | No API 24–34 target was run. Source wiring to `ViewCompat`/`WindowInsetsCompat` is present, but runtime compatibility is not verified. |
| 3 | Every warning has an app/Capacitor/plugin owner and verified disposition | ⚠️ PARTIAL | Source inspection attributes splash-screen legacy/system-UI branches to `@capacitor/splash-screen` 8.0.2 and confirms they are guarded below API 30/R. The generic Play alert provides no method names, so the exact trigger and complete Play-warning disposition cannot be confirmed. |
| 4 | SDK 36/36/24 configuration remains supported | ✓ VERIFIED | `android/variables.gradle` retains `compileSdkVersion = 36`, `targetSdkVersion = 36`, and `minSdkVersion = 24`; `android/app/build.gradle` consumes those values. |

## EdgeToEdge Call-Order Assessment

`MainActivity.onCreate` now performs:

1. `registerPlugin(PrivacyScreenPlugin.class)`
2. `EdgeToEdge.enable(this)`
3. `super.onCreate(savedInstanceState)` — `BridgeActivity.onCreate` installs the Capacitor bridge layout and creates/attaches the WebView path

The order now configures the window before BridgeActivity creates the WebView, keeps plugin registration first, and matches the AndroidX Activity 1.11.0 `EdgeToEdge.kt` example. The API call is compile-verified, but runtime inset delivery still needs a device/emulator:

- **Evidence:** MainActivity source; AndroidX Activity 1.11.0 source example calls `enableEdgeToEdge()` before `super.onCreate`.
- **Unverified:** API 35+ and API 24–34 runtime dispatch, CSS-variable values, interactive content clearance, and orientation/cutout behavior.

## Verification Evidence

- `npm run build`: **PASS**.
- `:app:testDebugUnitTest :app:assembleDebug :app:assembleDebugAndroidTest`: **PASS** after the final test assertions; assembly is not instrumentation execution.
- `:app:lintRelease`: **FAIL** with 6 findings:
  - 5 `MissingClass` findings for classes referenced by the no-ads release manifest/configuration.
  - 1 `UseAppTint` finding in `android/app/src/main/res/layout/widget_budget.xml`.
- `adb devices -l`: no connected devices.
- Android 35 AVD was created; normal x86_64 boot failed because the host lacks the Android emulator hypervisor driver. A software-emulation attempt remained ADB-offline after five minutes.
- The existing Android 37 AVD has an incomplete system image.
- API 35+ instrumentation: **NOT RUN**.
- API 24–34 instrumentation: **NOT RUN**.
- Portrait/landscape hardware inspection: **NOT RUN**.

## Source-Attribution and Safe-Area Findings

### Present evidence

- App source has no app-owned `setStatusBarColor`, `setNavigationBarColor`, `SYSTEM_UI_FLAG_*`, or `setDecorFitsSystemWindows` calls.
- Capacitor 8.5/8.6 SystemBars source initializes `ViewCompat.setOnApplyWindowInsetsListener` and injects `--safe-area-inset-*` CSS variables when `insetsHandling: "css"` is selected.
- `src/index.html` has `viewport-fit=cover`.
- `src/styles/tokens.css` defines safe-area fallbacks to `env(...)`.
- UI layouts consume top/bottom/side safe-area variables in `AppShell.vue`, `MobileBottomNav.vue`, `BottomSheet.vue`, `Snackbar.vue`, and `OnboardingView.vue`.
- The splash-screen package 8.0.2 uses `WindowCompat` for API 30+ behavior and guards legacy `SYSTEM_UI_FLAG_*` behavior below API R.

### Gaps

- Exact release-14 Play warning text was not available locally, so Play-to-source mapping is incomplete.
- The diagnostics artifact makes a source-based dependency attribution, but it does not demonstrate that every named Play warning came from a traced runtime call path.
- The AdMob source in the diagnostics artifact is not sufficient evidence for every package call path: no resolved source graph inspection or exact reported API text is shown for AdMob in this verification.
- The connected instrumented test asserts positive top/bottom compat insets but does not assert CSS custom-property values or interactive-content clearance.
- The safe-area implementation is split: native/Capacitor delivers insets, while UI components consume CSS variables. There is no runtime evidence that those variables and component paddings remain coherent on API 35+ with cutouts or in landscape.
- The test is assembled but not run; presence of `findWebView` and `ViewCompat.getRootWindowInsets` is not runtime behavioral evidence.
- Release lint is not clean. The six findings must be resolved or otherwise dispositioned before the quick task can be considered clean.

## Remaining Gaps

1. Run `:app:connectedDebugAndroidTest` on an API 35+ target and an API 24–34 target.
2. Inspect portrait and landscape to verify top, bottom, left/right controls and cutout-adjacent content remain usable.
3. Run the instrumented test on API 35+ and API 24–34 targets and inspect portrait/landscape, cutout, and interactive content clearance.
4. Obtain Play Console's detailed warning/API identifiers to confirm the exact deprecated-call source and disposition.
5. Resolve or separately disposition the six existing release-lint findings before claiming a clean release-lint gate.

## Final Assessment

The implementation has substantive source evidence and the SDK configuration is preserved, but the task goal is not fully verified. API 35+ and API 24–34 runtime behavior remains untested, the exact Play warning mapping is incomplete, and release lint remains red for unrelated existing issues. The EdgeToEdge call now precedes BridgeActivity/WebView setup and the instrumented assertions are stronger, but runtime confirmation remains necessary.
