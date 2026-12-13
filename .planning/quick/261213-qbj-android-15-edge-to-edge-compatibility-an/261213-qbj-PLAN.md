---
quick_id: 261213-qbj
name: Android 15 edge-to-edge and deprecated window API compatibility
status: planned
phase: 261213-qbj-android-15-edge-to-edge-compatibility-an
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - android/app/src/main/java/com/wherediditgo/app/MainActivity.java
  - android/app/src/main/res/values/styles.xml
  - android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java
  - docs/android-edge-to-edge-diagnostics.md
autonomous: true
must_haves:
  truths:
    - "The app renders correctly edge-to-edge on API 35+ with status/navigation insets respected by interactive content."
    - "Android API 24–34 retains correct Capacitor/WebView inset behavior."
    - "Every reported edge-to-edge or deprecated-window warning is attributed to its actual app, Capacitor, or plugin source and has a verified disposition."
    - "compileSdk 36, targetSdk 36, and minSdk 24 remain supported."
  artifacts:
    - path: "android/app/src/main/java/com/wherediditgo/app/MainActivity.java"
      provides: "AndroidX-compatible edge-to-edge setup at the actual application entry point"
    - path: "android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java"
      provides: "Instrumented launch and window-insets compatibility coverage"
    - path: "docs/android-edge-to-edge-diagnostics.md"
      provides: "Evidence-based warning source map and API-level test results"
  key_links:
    - from: "android/app/src/main/java/com/wherediditgo/app/MainActivity.java"
      to: "Capacitor BridgeActivity and WebView"
      via: "Activity startup configures the app window before the bridge renders web content"
    - from: "capacitor.config.json"
      to: "src/styles/tokens.css"
      via: "Capacitor CSS inset handling supplies the safe-area custom properties consumed by the UI"
---

<objective>
Resolve the Android 15/API 35+ edge-to-edge and deprecated window API warnings for release 14 (1.1.7), while preserving behavior on Android 24–34.

Purpose: Keep the existing target SDK and fix the real owner of each warning; do not assume MainActivity is the only source.
Output: A verified native/WebView inset path, source-attributed diagnostics, and meaningful Android compatibility coverage.
</objective>

<execution_context>
@~/.copilot/gsd-core/workflows/execute-plan.md
@~/.copilot/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/STATE.md
@android/app/src/main/java/com/wherediditgo/app/MainActivity.java
@android/app/src/main/res/values/styles.xml
@android/app/src/main/AndroidManifest.xml
@android/app/build.gradle
@android/variables.gradle
@capacitor.config.json
@src/index.html
@src/styles/tokens.css
@src/services/native/chrome.ts
@node_modules/@capacitor/core/system-bars.md

The current app targets SDK 36 and has minSdk 24. MainActivity only registers PrivacyScreenPlugin and refreshes widgets. Capacitor SystemBars is configured with `insetsHandling: "css"`; the viewport already uses `viewport-fit=cover`, and tokens.css consumes Capacitor safe-area variables with `env()` fallbacks. Local dependency sources include version-gated legacy splash-screen window flags, so a textual match alone is not proof of an API 35+ execution path. At planning time `adb devices -l` reported no connected devices; do not represent device tests as run unless an emulator/device is available.

Preserve the user's existing uncommitted changes. In particular, do not edit or include `android/variables.gradle` in implementation commits.

Scope contributions:
- External API/service integration: none. This is Android framework and in-process Capacitor/plugin behavior; no external service integration is introduced.
- Assumption delta: skipped; the request contains no singular/plural, required/optional, or derived/chosen assumption change.
- Schema gate: skipped; no database or schema changes are in scope. Existing Supabase migrations are unrelated and must remain untouched.
- Package installs: none planned. Do not add or upgrade packages in this task.
</context>

<source_audit>
| Source | In-scope item | Coverage |
|---|---|---|
| GOAL | Fix Play warnings, determine the actual owner, retain current and older Android behavior, and test meaningfully | Tasks 1–2 |
| REQ | No active roadmap requirement IDs apply; this is a standalone quick task and Phase 4 remains complete | N/A |
| RESEARCH | No task RESEARCH.md exists; installed Capacitor SystemBars documentation and dependency sources were inspected | Tasks 1–2 use the installed source/configuration as evidence |
| CONTEXT | Keep targetSdk 36/minSdk 24, preserve existing user changes, and attribute warnings across app/Capacitor/plugins | Tasks 1–2 |
</source_audit>

<tasks>

<task type="tracer">
  <name>Task 1: Trace one app launch through the real edge-to-edge owner</name>
  <files>android/app/src/main/java/com/wherediditgo/app/MainActivity.java, android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java, docs/android-edge-to-edge-diagnostics.md</files>
  <action>
    First collect the exact release-14 warning text when available, then map each named API to its actual owner using the app's Android sources, Gradle-resolved dependency graph, generated/merged release sources, and the Android sources for resolved Capacitor and plugin packages. Record the module, source path, resolved version, API/method, and whether that call path executes on API 35+ or is guarded to older Android versions. Do not infer ownership from MainActivity alone, and do not treat a deprecated call in a legacy-only branch as an API 35+ failure without checking its guard.

    Wire and correct the single MainActivity-to-Capacitor-WebView launch path using the AndroidX EdgeToEdge API supported by the already-resolved androidx.activity version when the source audit confirms app-level setup is missing. Preserve plugin registration and BridgeActivity lifecycle order. Keep Capacitor's CSS inset handling as the sole safe-area source unless the audit demonstrates a concrete conflict; do not add duplicate native and CSS padding. Replace the stale generated instrumentation assertion of `com.getcapacitor.app` with a launch/insets smoke test for `com.wherediditgo.app`: launch MainActivity, wait for the content/WebView to attach, and assert compat system-bar insets are delivered without hard-coding device pixel sizes. Record the source map and decision in the diagnostics artifact.

    Do not use deprecated window flags/color setters for API 35+ behavior, lower the target SDK, alter the user's Gradle version file, edit dependency files, or patch node_modules.
  </action>
  <verify>
    <automated>npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; .\android\gradlew.bat -p android :app:lintRelease :app:assembleDebug :app:assembleDebugAndroidTest; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }</automated>
  </verify>
  <done>The actual startup owner is evidenced rather than assumed; the bridge launches through a modern edge-to-edge path; the instrumentation test covers app launch and delivered compat insets; and the diagnostics artifact identifies each warning source and its API-level reachability.</done>
</task>

<task type="auto">
  <name>Task 2: Close remaining warning paths and verify the Android version matrix</name>
  <files>android/app/src/main/java/com/wherediditgo/app/MainActivity.java, android/app/src/main/res/values/styles.xml, android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java, docs/android-edge-to-edge-diagnostics.md</files>
  <action>
    Complete the source audit across app, Capacitor core, splash-screen, and every resolved plugin Android source; compare findings with the release lint output and the reported Play warning APIs. For every finding, either remove/replace the app-owned deprecated call with the supported WindowInsets/AndroidX API, or prove that a dependency compatibility branch is restricted to API levels below 30 and does not execute on API 35+. Use a supported public Capacitor/plugin configuration at the application boundary for an active dependency-owned path. Do not suppress a live API 35+ warning, edit vendor files, or call the work complete while any reported API remains unattributed or unresolved; document a dependency-owned blocker with its exact owner/version if no supported application-boundary correction exists.

    Keep the installed Capacitor CSS safe-area handling, viewport-fit=cover, and existing safe-area fallbacks coherent; make no change unless the audit or test demonstrates a defect. Preserve compileSdk 36, targetSdk 36, minSdk 24, and all unrelated working-tree edits. Do not edit android/variables.gradle or schema/migration files.

    Detect available Android targets with `adb devices -l` and `emulator -list-avds`; record each connected target's `ro.build.version.sdk`. Run `:app:connectedDebugAndroidTest` on an API 35+ target and an API 24–34 target when available, including both branches if both can be provisioned. If a target is unavailable, state the exact API range not exercised and do not claim that matrix passed. Record build/lint/test outcomes and any unavailable hardware coverage in the diagnostics artifact.
  </action>
  <verify>
    <automated>.\android\gradlew.bat -p android :app:lintRelease :app:testDebugUnitTest :app:assembleDebugAndroidTest; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; adb devices -l</automated>
    <human-check>When an API 35+ emulator/device and an API 24–34 emulator/device are available, install/run the instrumentation suite on each; inspect the app at portrait and landscape with system bars visible, confirming top and bottom controls remain usable and no content is obscured. Report unavailable targets instead of treating them as passed.</human-check>
  </verify>
  <done>Release lint and tests pass; every reported API is mapped to an owner and either corrected or explicitly blocked with evidence; available API 35+ and older Android targets pass the launch/insets test; and diagnostics state exactly which platform tests were and were not run.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|---|---|
| Android system window → Capacitor WebView | System-bar and display-cutout insets cross into native and CSS layout handling. |
| App build → resolved Capacitor/plugin code | Third-party native sources and their version-gated compatibility paths are packaged into the app. |

Security level: OWASP ASVS Level 1. High-severity issues block completion.

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|---|---|---|---|---|---|
| T-261213-QBJ-01 | Denial of Service | Window inset delivery to the finance UI | medium | mitigate | Add Android instrumentation coverage for app launch and compat insets; exercise API 35+ and API 24–34 where available and document unavailable targets. |
| T-261213-QBJ-02 | Tampering | Dependency-owned edge-to-edge calls | medium | mitigate | Trace resolved owner/version and execution guard; use only supported app-boundary configuration and leave vendor files unchanged. |
| T-261213-QBJ-SC | Tampering | npm/Gradle dependency changes | high | mitigate | No package install, dependency upgrade, or dependency manifest change is in scope; block completion rather than bypass package legitimacy review if a dependency change proves necessary. |
</threat_model>

<verification>
From the repository root, run `npm run build` and `.\android\gradlew.bat -p android :app:lintRelease :app:testDebugUnitTest :app:assembleDebugAndroidTest`. Run `:app:connectedDebugAndroidTest` only when an Android device/emulator is connected. Record SDK levels and test outcomes in `docs/android-edge-to-edge-diagnostics.md`. Do not modify Phase 4, ROADMAP.md, or user-owned working-tree changes.
</verification>

<success_criteria>
- Release 14 remains targetSdk 36 and supports minSdk 24.
- API 35+ uses the supported edge-to-edge/insets path and keeps user content clear of system bars and cutouts.
- API 24–34 retains the installed Capacitor inset compatibility behavior.
- Every named warning is source-attributed and resolved or explicitly reported as a dependency-owned blocker; no false clean result is recorded.
- Build/lint/instrumentation evidence and unavailable API levels are recorded.
- `android/variables.gradle`, roadmap/Phase 4 artifacts, package manifests, and database schemas are not modified.
</success_criteria>

<output>
Create `docs/android-edge-to-edge-diagnostics.md` with the warning source map, supported correction, build/lint outcomes, and per-API-level test results. Preserve the unrelated user working-tree changes.
</output>
