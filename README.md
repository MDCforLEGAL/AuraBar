<div align="center">

# AuraBar

### The AI-powered dynamic island for Windows.

A borderless floating notch at the top of your screen with a small vector companion, a file shelf,
clipboard history, media controls and streaming answers from Freebuff, DeepSeek, Claude, OpenAI or any
compatible endpoint.

[![.NET](https://img.shields.io/badge/.NET-8.0-512BD4?logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![WPF](https://img.shields.io/badge/UI-WPF-0C54C2?logo=windows&logoColor=white)](https://learn.microsoft.com/dotnet/desktop/wpf/)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D4?logo=windows11&logoColor=white)](#requirements)
[![License](https://img.shields.io/badge/license-MIT-2ea44f)](LICENSE)
[![PRs](https://img.shields.io/badge/PRs-welcome-brightgreen)](#contributing)
[![Lightweight](https://img.shields.io/badge/RAM-%3C%2045%20MB-8AB4FF)](#why-aurabar)

[Features](#features) · [Keyboard shortcuts](#keyboard-shortcuts) · [Quick start](#quick-start) · [Configuration](#configuration) · [Architecture](#architecture) · [License](#license)

</div>

---

## Why AuraBar

Most "AI desktop assistants" are Electron apps that swallow 400 MB of RAM before you have typed a single
character. AuraBar is the opposite: a native **C# / WPF** app on **.NET 8** that draws one rounded bar and
nothing else. No browser engine, no webview, no background scheduler, no telemetry.

- **Feels native.** Windows 11 dark translucent glass, 1 px hairline border, cubic-eased morphing between states.
- **Never in the way.** A compact pill in the top-centre of your screen that expands only when you want it.
- **Keyboard first.** `Alt + Space` opens it from anywhere, over any application, in every window.
- **Bring your own model.** Save Freebuff, DeepSeek, Claude and OpenAI profiles side by side and switch with one click.
- **A companion, not a logo.** Coucou blinks, breathes, watches your cursor and changes expression with what AuraBar is doing.

## Features

| | |
|---|---|
| **Glass notch UI** | Layered gradient glass, a 1 px specular top edge, drop shadow and spring-eased morphing between *idle*, *hover*, *workspace* and *update*. |
| **Coucou the mascot** | A vector companion drawn entirely in XAML: breathing, natural blinking, cursor-tracking pupils, happy squints when petted, spinning analysis rings while AI streams, bars while media plays and wide eyes while you drag files. |
| **Notch appearance** | MacBook top-attached notch or floating island, compact/normal/wide idle sizes, five accent glows (Cyber Cyan, Claude Amber, DeepSeek Blue, Emerald, Stealth) and a glass opacity slider. |
| **AI profiles** | Saved Freebuff, DeepSeek, Claude and OpenAI profiles with their own base URL, key and model. Switch from the notch header or Settings; Claude uses the native Anthropic messages API. |
| **File shelf** | Drop files anywhere on the notch to hold them, drag them back out into any app, or send text/code files to the active AI. |
| **Clipboard history** | The last ten copied text snippets, kept in memory only, with pause and clear controls plus one-click copy or "Ask AI". |
| **Windows media control** | Reads the active `GlobalSystemMediaTransportControlsSession` (Spotify, Chrome, Edge, Groove, …) and offers play/pause, next, previous and a system volume slider. |
| **Quick tools** | Capture the primary screen as a PNG straight onto the file shelf. |
| **Focus-safe text capture** | Press the hotkey anywhere: AuraBar backs up your clipboard, releases the held `Alt`, sends `Ctrl + C`, reads the selection, then restores your original clipboard — text, image or files. |
| **Streaming AI** | Server-sent-event streaming from OpenAI-compatible endpoints and Anthropic. Tokens appear as they arrive; nothing blocks the UI thread. |
| **Local-first settings** | Profiles, appearance and toggles live in `%AppData%\AuraBar\config.json`. Nothing is sent anywhere except the endpoint you configure. |

## Keyboard shortcuts

| Shortcut | Where | Action |
|---|---|---|
| `Alt + Space` | Global | Toggle AuraBar (captures the current selection, then expands the AI card) |
| `Esc` | While focused | Collapse the bar back to its idle pill |
| `Enter` | Prompt field | Send the typed prompt |
| `←` / `→` (buttons) | Media row | Previous / next track, play/pause |

Hover the idle notch to reveal the media row, file shelf, clipboard and settings shortcuts without opening
the workspace. Click or double-click Coucou to pet it.

## Requirements

- Windows 10 1809+ or Windows 11 (x64 / arm64)
- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) to build; the .NET 8 Desktop Runtime to run a published build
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

1. Hover the notch → click the gear (or open the workspace and choose **Settings**).
2. Under **AI profiles**, add **Freebuff**, **DeepSeek**, **Claude**, **OpenAI** or a custom profile.
3. Paste the **API key** for that profile. The base URL and model are pre-filled and editable.
4. Press `Alt + Space`, then select text anywhere and press `Alt + Space` again to open the workspace.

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
- **ClipboardHistoryEnabled** — keep the last ten copied snippets in memory (never on disk).
- **CheckForUpdatesOnStartup** — run a silent GitHub release check at launch and show an update card
  when a newer build exists. Toggle it in **Settings**; it is enabled by default.

## Releases & auto-update

Releases are built and published by GitHub Actions. Bump `<Version>` in `AuraBar.csproj`, commit it,
then push a matching tag:

```bash
git tag v1.0.1
git push origin v1.0.1
```

[`.github/workflows/release.yml`](.github/workflows/release.yml) builds `AuraBar-win-x64.exe` on
`windows-latest`, fails if the tag does not match the project version, and attaches the binary to an
auto-generated GitHub Release. AuraBar reads `<Version>` at runtime, compares it with the latest
release tag, and offers a one-click update that downloads to `%TEMP%`, swaps the executable through a
detached PowerShell helper and restarts the app. Checks never block startup and network, rate-limit
and offline failures are reported in **Settings → Check for updates** instead of crashing.

## Architecture

```
AuraBar.csproj              WPF app targeting net8.0-windows10.0.19041.0
app.manifest                PerMonitorV2 DPI awareness, Win10/11 compatibility
App.xaml / App.xaml.cs      Composition root + the glass design system (tabs, sliders, cards)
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
    MediaSnapshot.cs        Immutable media state
    ShelfFile.cs            File shelf item, text detection and icon glyph
  Services/
    AiService.cs            Streaming SSE client for OpenAI-compatible and Anthropic endpoints
    AudioService.cs         Core Audio volume/mute for the media tab
    ClipboardService.cs     Dispatcher-pumped, memory-only clipboard history (10 items)
    MediaService.cs         GlobalSystemMediaTransportControlsSessionManager wrapper
    SettingsService.cs      Atomic JSON config + legacy profile migration
  UI/
    Controls/MascotControl  Coucou: XAML vector mascot, timers and storyboards
    Views/AiWorkspaceView   Quick actions, prompt and streaming output
    Views/FileShelfView     Drag-in/drag-out shelf
    Views/ClipboardView     Recent clips
    Views/MediaToolsView    Transport, volume and screenshot
    Views/SettingsView      Profiles, appearance, mascot, clipboard and updates
    MainWindow.xaml(.cs)    Notch shell, tab strip, provider popup, spring animations
    Converters.cs           Visibility/boolean converters
  ViewModels/
    AiProfileItem.cs        Observable, editable AI profile
    MainViewModel.cs        CommunityToolkit.Mvvm state and commands
```

Design notes:

- **One window, four states.** The window itself animates its `Width`/`Height` with a `BackEase` spring,
  keeping the transparent surface exactly the size of the visible notch so it never blocks clicks on the
  desktop.
- **Animations are compositor-friendly.** Coucou uses gradients and transforms only — no blurs per frame —
  so blinking, breathing and pupil tracking stay smooth while the AI streams.
- **No polling loops.** Media state is polled once per second with a `DispatcherTimer` plus session-change
  events, so an idle AuraBar costs almost nothing.
- **Nothing runs off the UI thread unsafely.** The AI stream is awaited on the dispatcher, so tokens append
  directly to the bound `Response` property.
- **Failures are visible, not fatal.** Every native/WinRT call is guarded; problems surface in the bar's status
  line instead of crashing the process.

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
