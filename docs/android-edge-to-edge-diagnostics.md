# Android 15 edge-to-edge diagnostics

## Scope and result

Release 14 remains `compileSdk 36`, `targetSdk 36`, and `minSdk 24`.
The application launch calls AndroidX `EdgeToEdge.enable(this)` in
`android/app/src/main/java/com/wherediditgo/app/MainActivity.java` after plugin
registration and before `super.onCreate(savedInstanceState)`, so the window is
configured before `BridgeActivity` creates the WebView while preserving plugin
registration order and Capacitor's CSS safe-area delivery.

No dependency or vendor files were changed.
`android/variables.gradle` was not modified or committed.

## Warning source map

| Finding/API | Owner | Resolved version/source | Execution reachability/disposition |
|---|---|---|---|
| Android 15 mandatory edge-to-edge behavior | App launch | `androidx.activity:activity` (1.12.4 in the current worktree; 1.11.0 in the committed base); `MainActivity.onCreate` | Corrected. `EdgeToEdge.enable(this)` configures the window before BridgeActivity creates the WebView; the API is present in both versions. |
| Capacitor CSS-safe-area handling | `@capacitor/core` / `@capacitor/android` | 8.6.0; `SystemBars.java`, `SystemBars.java:initWindowInsetsListener()`, `system-bars.md` | Active and supported. Capacitor's docs recommend `EdgeToEdge.enable(this)` when inset handling is enabled. `insetsHandling: "css"` remains the sole CSS inset source; `SystemBars` uses `ViewCompat`/`WindowInsetsCompat` and injects `--safe-area-inset-*`. |
| Splash-screen full-screen/window behavior | `@capacitor/splash-screen` | 8.0.2; `SplashScreen.java:437-453,647-651` | API 30+ branches use `WindowCompat.setDecorFitsSystemWindows(...)`; deprecated `SYSTEM_UI_FLAG_*` branches are guarded by `SDK_INT < R` and do not execute on API 35+. Not app-owned. |
| Splash-screen API 31 cutout behavior | `@capacitor/splash-screen` | 8.0.2; `SplashScreen.java:310` | Guarded to API 31+ in dependency code; no reported API 35+ deprecated window owner identified. |
| Ad banner inset handling | `@capacitor-community/admob` | 8.2.1; `BannerExecutor.java:249-253` | Uses `OnApplyWindowInsetsListener` + `WindowInsetsCompat`; supported. |
| App/widget/window flags | App source | `MainActivity.java`, `styles.xml`, app manifest | No app-owned deprecated `setStatusBarColor`, `setNavigationBarColor`, `SYSTEM_UI_FLAG_*`, or `setDecorFitsSystemWindows` calls found. |

The Play alert supplied for release 14 contains no method names or API
identifiers, so the exact deprecated call that triggered that alert cannot be
matched conclusively. The source map is based on resolved dependency sources and
release lint output; it does not claim that Play has confirmed the warning is
cleared.

## Coherent inset path

1. `android/app/src/main/AndroidManifest.xml` uses `AppTheme.NoActionBarLaunch`.
2. `MainActivity.onCreate` registers the Privacy plugin, enables AndroidX
   edge-to-edge, then calls `BridgeActivity.onCreate` to initialize the WebView.
3. Capacitor SystemBars receives `insetsHandling: "css"`.
4. `src/index.html` uses `viewport-fit=cover`.
5. `src/styles/tokens.css` consumes `--safe-area-inset-*` with `env(...)`
   fallbacks; no native padding was duplicated.

## Verification

- `npm run build`: **PASS**.
- `gradlew :app:assembleDebug`: **PASS** during the first verification run.
- `gradlew :app:assembleDebugAndroidTest`: **PASS** in the first verification
  run and again in the combined Task 2 run.
- `gradlew :app:testDebugUnitTest :app:assembleDebugAndroidTest`: **PASS**.
- After moving `EdgeToEdge.enable(this)` before `BridgeActivity.onCreate`,
  `:app:testDebugUnitTest :app:assembleDebug :app:assembleDebugAndroidTest`:
  **PASS**; the strengthened top/bottom inset assertions compile.
- `gradlew :app:lintRelease`: **FAIL** because of pre-existing/out-of-scope
  release configuration findings:
  - 5 `MissingClass` errors for AdMob classes in
    `android/app/src/releaseNoAds/AndroidManifest.xml`, even though the no-ads
    manifest is selected without AdMob classes.
  - 1 `UseAppTint` error in `res/layout/widget_budget.xml`.
  - The lint report also contains 39 warnings; none identifies app-owned
    edge-to-edge or deprecated-window APIs.
- Live Play warning text was not present locally. Lint output does not show a
  deprecated API 35+ window-call finding from app or dependency sources.

## Android target matrix

- `adb devices -l`: no connected devices.
- Android Emulator and AVD Manager are installed. An API 35 AVD was created,
  but the x86_64 emulator could not boot because hardware acceleration is not
  installed on the host; a software-emulation attempt remained ADB-offline
  after five minutes. A pre-existing API 37 AVD also has an incomplete system
  image.
- API 35+ device/emulator: **NOT EXERCISED** (emulator could not boot).
- API 24-34 device/emulator: **NOT EXERCISED**.
- Landscape/portrait hardware inspection: **NOT EXERCISED**.

The instrumentation test asserts positive compat status- and navigation-bar
insets. It assembles but has not been executed against an Android target.
