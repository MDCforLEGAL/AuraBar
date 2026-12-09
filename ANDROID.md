# AuraBar for Android

AuraBar on Android is not a notch. Neo becomes a blue orb that floats over every app as a
system overlay. Drag it anywhere, let go, and it springs to the nearest screen edge.

## What it does

- **Floating Neo bubble**: a real `TYPE_APPLICATION_OVERLAY` window with the `SYSTEM_ALERT_WINDOW`
  permission, a blurred OLED card, drag with spring snap to the left or right edge, and a bottom
  drag-away zone when the card is not open.
- **No launch animation**: the orb is placed in its remembered dock position the moment the service
  starts. There is no centre-screen greeting.
- **Moods**: breathing glow, random blinks, eyes that follow your finger, a bounce on tap, a calm
  thinking halo while AI streams, and rage mode. Five taps inside about two seconds turn Neo crimson
  with `> <` eyes, a shake and the warning “Stop spamming me! Do it again and I'm closing the app!”.
  The next tap stops the overlay.
- **Floating card**: Chat, Shelf, Clips, Media and Cmd pages in either Pure OLED (`#000000`) or
  Smoked Glass, with a 2–15 s auto-collapse slider. Tapping outside or going quiet closes it.
- **AI chat**: multi-turn chat with Neo in the header, streamed replies, saved history (60 sessions)
  and any OpenAI-compatible or Anthropic endpoint with your own key. Presets: Freebuff, DeepSeek,
  Claude, OpenAI, plus fully custom name/URL/model.
- **File shelf**: files arrive from the Android share sheet or the document picker, stay in private
  storage, can be shared back out to any app, or sent to Neo for analysis.
- **Clipboard memory**: the last 20 copied texts with one-tap copy and Send to AI.
- **Media detection**: `MediaSessionManager` plus a notification listener. Controls appear only when
  a session is active, and Mochy sessions are preferred when several apps play.
- **Voice and text commands**: Android `SpeechRecognizer` or typed commands open installed apps,
  search the web or YouTube, change volume, control playback and open Wi-Fi, Bluetooth or system
  settings. Neo glows while it works and bounces when the command succeeds.
- **Settings**: a full-screen Compose screen for theme, bubble size, auto-collapse, clipboard
  history, permissions, AI endpoints and in-app updates.
- **Updater**: checks GitHub Releases for `.apk` assets (android-v* tags first), downloads the file
  with `DownloadManager` and opens the Android installer.

## Build

Requirements: JDK 17 and the Android SDK (compile SDK 34).

```
gradle :app:assembleDebug
```

The APK appears at `app/build/outputs/apk/debug/app-debug.apk`. Release tags named `android-v*`
build `AuraBar-android.apk` with `.github/workflows/release-android.yml` and attach it to a GitHub
Release. The CI build is debug-signed so it installs on a phone without a keystore.

## First run

1. Install the APK and open AuraBar.
2. Allow **Display over other apps**.
3. Allow **Media and notification access** for the media controls.
4. Allow the **microphone** for voice commands.
5. Tap **Start Neo**.

The bubble returns after a reboot only when the app is opened again, because Android 14 restricts
overlay foreground services that start themselves from the background.
