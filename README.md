<div align="center">

# AuraBar

### The AI-powered dynamic island for Windows.

A borderless floating notch at the top of your screen, rendered as real 2D signed-distance-field optical
glass inside a transparent WebView2 surface. A small vector companion, four liquid satellite lenses, a file
shelf, clipboard history, media controls and streaming answers from Freebuff, DeepSeek, Claude, OpenAI or
any compatible endpoint.

> **On the `android` branch:** this branch also carries the native Android app. Neo becomes a
> draggable floating bubble over every app, with chat, shelf, clips, media, voice commands and APK
> updates. See [ANDROID.md](ANDROID.md) and build with `gradle :app:assembleDebug`.

[![.NET](https://img.shields.io/badge/.NET-8.0-512BD4?logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![WPF](https://img.shields.io/badge/UI-WPF%20%2B%20WebView2-0C54C2?logo=windows&logoColor=white)](https://learn.microsoft.com/dotnet/desktop/wpf/)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D4?logo=windows11&logoColor=white)](#requirements)
[![License](https://img.shields.io/badge/license-MIT-2ea44f)](LICENSE)
[![PRs](https://img.shields.io/badge/PRs-welcome-brightgreen)](#contributing)
[![Lightweight](https://img.shields.io/badge/RAM-%3C%2045%20MB-8AB4FF)](#why-aurabar)

[Features](#features) · [Keyboard shortcuts](#keyboard-shortcuts) · [Quick start](#quick-start) · [Configuration](#configuration) · [Architecture](#architecture) · [License](#license)

</div>

---

## Why AuraBar

Most "AI desktop assistants" are Electron apps that ship a whole browser and swallow hundreds of megabytes.
AuraBar is a hybrid: all of its services, hotkeys, AI streaming, media control and updater are native
**C# / .NET 8**, while the visible notch is a transparent **WebView2** surface running a small local
JavaScript bundle. There is no remote page, no telemetry and no background scheduler.

- **Real optical glass.** Every frame evaluates 2D SDF primitives, blends them with a polynomial smooth
  minimum and traces sub-pixel contours, so the pill genuinely melts into its satellite lenses.
- **Feels native.** True-OLED black smoked glass or solar quartz, hairline specular rim, chromatic caustic, spring morphing.
- **Never in the way.** A compact pill in the top-centre of your screen that expands only when you want it.
- **Keyboard first.** `Alt + Space` opens it from anywhere, over any application, in every window.
- **Bring your own model.** Freebuff, DeepSeek, Claude and OpenAI profiles side by side, one-click switching.
- **A companion, not a logo.** Neo, a glossy azure orb, blinks, tracks your cursor, bounces when petted, and reacts to streaming, media and drags.

## Features

| | |
|---|---|
| **SDF liquid glass** | 60 fps signed-distance-field body (`sdRoundBox`, `sdCapsuleH`, `sdCircle`, `smin`) traced by marching squares into SVG paths, with smoked glass gradients, shadow, specular bevel, caustic rim and accent caustics. |
| **Neo the mascot** | A 3D-shaded azure orb with pill eyes living inside the glass and in the chat header: breathing float, natural blinks, cursor tracking, a ripple glow and `^ ^` eyes when petted, a thinking aura with alternating eye pulses while streaming, and widened eyes that lean toward a dragged file. |
| **Liquid satellite bloom** | Hovering the bar blooms four circular smoked lenses out of the capsule through `smin` necks: **AI**, **Files**, **Clips**, **Gear**. |
| **Audio-reactive glass** | While Windows media plays, equalizer filaments glow in the pill and a small pulse orb is smooth-min-ed into the body so the contour breathes with the track. |
| **Elastic volume** | A sapphire-fluid slider adjusts the Windows master volume; pulling past 0 % or 100 % rubber-bands with a `tanh` overstretch applied to the glass contour. |
| **Liquid copy & hold-to-delete** | Copying splits a blue **Copied** lens downward through an hourglass pinch into open screen space; holding delete floods the glass ruby with a micro-tremor before collapsing into **Deleted**. |
| **Notch appearance** | MacBook top-attached notch or floating island, compact/normal/wide idle sizes, five accent glows, glass opacity, and **Dark Smoked** vs **Light Quartz** glass. |
| **AI profiles** | Saved Freebuff, DeepSeek, Claude and OpenAI profiles with their own base URL, key and model. Switch from the notch header or Settings; Claude uses the native Anthropic messages API. |
| **File shelf** | Drop files anywhere on the notch to hold them, drag them back out into any app, or send text/code files to the active AI. |
| **Clipboard history** | The last ten copied text snippets, kept in memory only, with pause and clear controls plus one-click copy or "Ask AI". |
| **Windows media control** | Reads the active `GlobalSystemMediaTransportControlsSession` (Spotify, Chrome, Edge, Groove, …) and offers play/pause, next, previous, screenshot and the elastic system volume slider. |
| **Quick tools** | Capture the primary screen as a PNG straight onto the file shelf. |
| **Focus-safe text capture** | Press the hotkey anywhere: AuraBar backs up your clipboard, releases the held `Alt`, sends `Ctrl + C`, reads the selection, then restores your original clipboard — text, image or files. |
| **Conversational AI** | Multi-turn chat with right-aligned prompts and Markdown replies (code blocks, lists, inline formatting), per-code and per-message downward Liquid Copy, quick actions and the provider switcher. |
| **Chat history** | Every finished conversation is saved to `%AppData%\AuraBar\chats.json` with an auto-generated title and timestamps; reopen, continue or hold-to-delete past chats from the drawer. |
| **Streaming AI** | Server-sent-event streaming from OpenAI-compatible endpoints and Anthropic, replayed into the active conversation bubble. |
| **Local-first settings** | Profiles, appearance and toggles live in `%AppData%\AuraBar\config.json`. Nothing is sent anywhere except the endpoint you configure. |

## Keyboard shortcuts

| Shortcut | Where | Action |
|---|---|---|
| `Alt + Space` | Global | Toggle AuraBar (captures the current selection, then expands the AI card) |
| `Esc` | While focused | Collapse the bar back to its idle pill |
| `Enter` | Prompt field | Send the typed prompt |
| `←` / `→` (buttons) | Media row | Previous / next track, play/pause |

Hover the idle capsule to bloom the four satellite lenses, then click one to open that workspace. Click
Neo to pet it; press `Esc` or the ✕ to collapse back to the pill.

## Requirements

- Windows 10 1809+ or Windows 11 (x64 / arm64)
- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) to build; the .NET 8 Desktop Runtime to run a published build
- [Microsoft Edge WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) (preinstalled on Windows 11 and up-to-date Windows 10)
- An API key for DeepSeek, OpenAI, or another OpenAI-compatible provider

## Quick start

```bash
git clone https://github.com/MDCforLEGAL/AuraBar.git
cd AuraBar
dotnet build -c Release
dotnet run -c Release
```

Or open `AuraBar.csproj` directly in **Visual Studio 2022** (17.8 or newer), select `Release`, and press `F5`.

The app starts minimized to a pill at the top-centre of your primary display:

1. Hover the capsule → click the **Gear** satellite.
2. Under **AI profiles**, add **Freebuff**, **DeepSeek**, **Claude**, **OpenAI** or a custom profile.
3. Paste the **API key** for that profile. The base URL and model are pre-filled and editable.
4. Select text anywhere and press `Alt + Space` to capture it and open the AI workspace.

Publish a self-contained single-file executable (no runtime install required):

```bash
dotnet publish -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true
```

To start AuraBar with Windows, press `Win + R`, run `shell:startup`, and drop a shortcut to `AuraBar.exe` there.

## Configuration

Settings are persisted as JSON and reloaded on start:

```json
{
  "Profiles": [
    { "Id": "…", "Name": "DeepSeek", "Kind": "OpenAiCompatible",
      "BaseUrl": "https://api.deepseek.com", "ApiKey": "sk-…", "Model": "deepseek-chat", "PresetKey": "deepseek" },
    { "Id": "…", "Name": "Claude", "Kind": "Anthropic",
      "BaseUrl": "https://api.anthropic.com", "ApiKey": "sk-ant-…", "Model": "claude-sonnet-4-5", "PresetKey": "claude" }
  ],
  "ActiveProfileId": "…",
  "NotchShape": "notch",
  "NotchSize": "normal",
  "AccentTheme": "cyber",
  "BackgroundOpacity": 0.92,
  "MascotEnabled": true,
  "MascotPersonality": "playful",
  "ClipboardHistoryEnabled": true,
  "GlassMode": "dark",
  "FoleyEnabled": true,
  "CheckForUpdatesOnStartup": true
}
```

- **Profiles / ActiveProfileId** — any number of saved providers. `Kind` is `OpenAiCompatible` (default)
  or `Anthropic`; older single-provider `ApiKey`/`BaseUrl`/`Model` keys are migrated automatically.
- **API keys** — stored in plain text in your user profile, exactly like most developer tools. Use
  scoped/limited keys and rotate them if your machine is shared.
- **Base URL** — `https://…`, `https://…/v1` and full `…/chat/completions` forms are all accepted;
  AuraBar normalises the endpoint for you.
- **NotchShape** — `notch` fuses the pill to the top edge with rounded bottom corners; `island` floats
  it with a small gap and rounded corners all round.
- **NotchSize** — `compact`, `normal` or `wide` idle dimensions.
- **AccentTheme** — `cyber`, `amber`, `deepseek`, `emerald` or `stealth`.
- **BackgroundOpacity** — glass opacity, clamped to `0.35`–`1.0`.
- **MascotEnabled / MascotPersonality** — hide Coucou or choose `calm`, `playful` or `chatty`.
- **GlassMode** — `dark` (smoked obsidian) or `light` (solar quartz).
- **FoleyEnabled** — allow the optional Web Audio ticks and chimes.
- **ClipboardHistoryEnabled** — keep the last ten copied snippets in memory (never on disk).
- **CheckForUpdatesOnStartup** — run a silent GitHub release check at launch and show an update card
  when a newer build exists. Toggle it in **Settings**; it is enabled by default.

## Releases & auto-update

Releases are built and published by GitHub Actions for every shipped change. Bump `<Version>` in
`AuraBar.csproj`, add the matching section to [`CHANGELOG.md`](CHANGELOG.md), commit, then push a
tag:

```bash
git tag v1.1.1
git push origin v1.1.1
```

Versioning is semantic and the release workflow enforces it:

- **Patch release** (`1.1.1`, `1.1.2`, …) — fixes only. The changelog section lists `### Fixed`; a
  `### Added` section is rejected so a bug-fix tag cannot ship features.
- **Feature release** (`1.2.0`, `2.0.0`, …) — anything new or behaviour-changing, with `### Added` /
  `### Changed` / `### Fixed` lists.

[`.github/workflows/release.yml`](.github/workflows/release.yml) builds `AuraBar-win-x64.exe` on
`windows-latest`, fails if the tag does not match the project version, and publishes a GitHub Release
titled `AuraBar vX.Y.Z — Feature release` or `AuraBar vX.Y.Z — Patch release`. The release notes are
the matching `CHANGELOG.md` section (what was added, changed and fixed) followed by a compare link to
the previous tag. AuraBar reads `<Version>` at runtime, compares it with the latest
release tag, and offers a one-click update that downloads to `%TEMP%`, swaps the executable through a
detached PowerShell helper and restarts the app. Checks never block startup and network, rate-limit
and offline failures are reported in **Settings → Check for updates** instead of crashing.

## Architecture

```
AuraBar.csproj              C# host targeting net8.0-windows10.0.19041.0
app.manifest                PerMonitorV2 DPI awareness, Win10/11 compatibility
App.xaml / App.xaml.cs      Composition root (services → view model → WebView2 window)
src/
  Core/
    NativeMethods.cs        RegisterHotKey/SendInput/MapVirtualKey/GetCursorPos P/Invoke
    HotkeyManager.cs        Global Alt + Space registration with an HwndSource hook
    TextCaptureService.cs   Clipboard backup → Ctrl + C → read → restore
    ScreenCaptureService.cs GDI screen capture → PNG on the file shelf
  Models/
    AiMessage.cs            Chat message record
    AiProfile.cs            Saved provider profile + Freebuff/DeepSeek/Claude/OpenAI presets
    AppSettings.cs          Persisted configuration, appearance keys and profile list
    ClipboardEntry.cs       In-memory clipboard snippet
    ChatSession.cs          Saved conversation + turn models for chats.json
    MediaSnapshot.cs        Immutable media state
    ShelfFile.cs            File shelf item, text detection and icon glyph
  Services/
    AiService.cs            Streaming SSE client for OpenAI-compatible and Anthropic endpoints
    AudioService.cs         Core Audio volume/mute for the media pane
    ChatHistoryService.cs   Atomic chats.json store: upsert, delete, title and prune
    ClipboardService.cs     Dispatcher-pumped, memory-only clipboard history (10 items)
    MediaService.cs         GlobalSystemMediaTransportControlsSessionManager wrapper
    SettingsService.cs      Atomic JSON config + legacy profile migration
    UpdateService.cs        GitHub Releases check, download and detached install
  UI/
    MainWindow.xaml(.cs)    Transparent topmost WebView2 host, hotkeys, native drag-and-drop, sizing
    WebBridge.cs            Two-way JSON bridge: state snapshots + command dispatch
  ViewModels/
    AiProfileItem.cs        Observable, editable AI profile
    MainViewModel.cs        CommunityToolkit.Mvvm state and commands
wwwroot/
  index.html                SDF glass stage, Neo mascot, satellites, chat workspace, all five panes
  css/notch.css             Compact glass design system for the web surface
  js/app.js                 Spring loop, contour tracer, micro-interactions, view logic
  js/goo-engine.js          The Prism engine: SDF primitives, smin, Spring, marching squares,
                            layered smoked-glass SVG filters, Web Audio foley
  js/*.js                   Vendored Prism source modules used as the reference for the
                            share / voice / volume / copy / hold / mode interactions
```

Design notes:

- **Two runtimes, one app.** WPF owns windows, hotkeys, pipes and WinRT. WebView2 owns only pixels and
  input inside the notch; the page loads only local assets, and every network call goes through the C# services.
- **One bridge message shape.** Every host → web message is `{ type: "state", payload: … }`; every web →
  host message is `{ type, payload }`. The bridge rebuilds the snapshot on a 60 ms dispatcher tick only
  when state actually changed.
- **The glass is a contour, not an image.** `evaluateField` samples the SDF on the engine's 4 px tracer
  grid, `traceContourPath` walks it with marching squares, and the resulting `<path>` feeds the body,
  clip path, crown, caustics and bevel. Shadows and gradients are plain SVG filters.
- **Springs everywhere.** Size, height, vertical position, morph, bloom, overstretch, pet bounce and each
  satellite lens use the same frame-rate-independent `Spring` solver from the engine.
- **Self-contained releases.** Web assets are both copied to `wwwroot` for development and embedded in the
  assembly; the single-file release extracts them to `%LocalAppData%\AuraBar\web` on launch.
- **Failures are visible, not fatal.** Every native/WinRT/WebView2 call is guarded; problems surface in the
  bar's status line instead of crashing the process.

## Roadmap

- [ ] Tray icon with start-at-login toggle
- [ ] Multi-monitor placement
- [ ] Reorderable file shelf with pinned items
- [ ] Vision input for screenshots
- [ ] Acrylic/Mica backdrop support

## Contributing

Issues and pull requests are welcome. Keep changes native, dependency-light, and under the 45 MB idle memory
budget; run `dotnet build -c Release` before opening a PR.

## License

Released under the [MIT License](LICENSE). © 2026 AuraBar contributors.

<div align="center">

**If AuraBar saves you a click, consider starring the repo.**

</div>
