---
quick_id: 261213-qbj
status: halted
tasks_completed: 1
tasks_total: 2
commits:
  - 6063743
key_files:
  - android/app/src/main/java/com/wherediditgo/app/MainActivity.java
  - android/app/src/androidTest/java/com/wherediditgo/app/ExampleInstrumentedTest.java
  - docs/android-edge-to-edge-diagnostics.md
---

# Quick Task 261213-qbj Summary

**AndroidX edge-to-edge setup and Capacitor inset ownership are implemented. Runtime device coverage, exact Play warning attribution, and unrelated release-lint failures remain unresolved.**

## Outcomes

- Added `EdgeToEdge.enable(this)` after plugin registration and before
  `BridgeActivity.onCreate`, so the window is configured before the WebView is
  created.
- Replaced the stale `com.getcapacitor.app` instrumentation assertion with a
  launch, WebView attachment, and positive status/navigation compat-inset
  assertions for `com.wherediditgo.app`.
- Documented the app, Capacitor, splash-screen, and AdMob source ownership in
  `docs/android-edge-to-edge-diagnostics.md`.
- Preserved `android/variables.gradle` and did not include it in commits.

## Verification

- `npm run build`: PASS.
- `:app:assembleDebug`: PASS.
- `:app:assembleDebugAndroidTest`: PASS.
- `:app:testDebugUnitTest :app:assembleDebugAndroidTest`: PASS.
- After strengthening the inset assertions: `:app:testDebugUnitTest :app:assembleDebug :app:assembleDebugAndroidTest`: PASS.
- `:app:lintRelease`: FAIL, with 6 existing errors:
  - five missing AdMob classes in `android/app/src/releaseNoAds/AndroidManifest.xml`;
  - one `UseAppTint` error in `widget_budget.xml`.
- `adb devices -l`: no devices attached.
- Android 35 AVD was created, but x86_64 boot failed because the host has no
  Android emulator hardware-acceleration driver. A software-emulation attempt
  remained ADB-offline after five minutes.
- Existing Android 37 AVD has an incomplete system image.
- API 35+ and API 24-34 connected instrumentation tests: NOT RUN.
- Portrait/landscape hardware inspection: NOT RUN.
- The Play alert does not list method names, so exact API-to-warning attribution
  remains inconclusive.

## Blockers

- Release lint is not clean, so the plan's release-lint done criterion is not met.
- No usable API 35+ or API 24-34 target is available, so platform-specific
  behavior and the 2-device matrix remain unverified.
- Play Console did not identify specific deprecated APIs; obtain the detailed
  alert before claiming the deprecated-API warning is conclusively resolved.

## Commits

- `6063743 fix(261213-qbj): enable Android edge-to-edge launch`
- `5745ce9 fix(261213-qbj): configure edge-to-edge before bridge`

## Self-Check

`android/variables.gradle` remains untouched. Unrelated `brand/` deletions
visible during final review were not staged or modified. Plan, SUMMARY,
verification report, and STATE updates remain quick-task artifacts for the
orchestrator's final docs commit.
