<div align="center">

# AuraBar

### The AI-powered dynamic island for Windows.

A borderless floating pill at the top of your screen that controls your music, captures any selected text,
and streams answers from DeepSeek, OpenAI, or any OpenAI-compatible endpoint.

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
- **Bring your own model.** DeepSeek by default; any OpenAI-compatible base URL and model name works too.

## Features

| | |
|---|---|
| **Dynamic Island UI** | A single borderless, always-on-top pill that morphs between *idle*, *hover*, *AI* and *settings* with smooth cubic-bezier window animations. |
| **Windows media control** | Reads the active `GlobalSystemMediaTransportControlsSession` (Spotify, Chrome, Edge, Groove, …) and offers play/pause, next and previous. |
| **Focus-safe text capture** | Press the hotkey anywhere: AuraBar backs up your clipboard, releases the held `Alt`, sends `Ctrl + C`, reads the selection, then restores your original clipboard — text, image or files. |
| **Streaming AI** | Server-sent-event streaming from any OpenAI/DeepSeek chat-completions API. Tokens appear as they arrive; nothing blocks the UI thread. |
| **One-click actions** | Summarize, Translate and Explain code operate on the captured text. Type your own prompt and hit `Enter` for anything else. |
| **Copy back** | Copy the full response with one click, clipboard contention handled with retries. |
| **Local-first settings** | API key, base URL and model live in `%AppData%\AuraBar\config.json`. Nothing is sent anywhere except the endpoint you configure. |

## Keyboard shortcuts

| Shortcut | Where | Action |
|---|---|---|
| `Alt + Space` | Global | Toggle AuraBar (captures the current selection, then expands the AI card) |
| `Esc` | While focused | Collapse the bar back to its idle pill |
| `Enter` | Prompt field | Send the typed prompt |
| `←` / `→` (buttons) | Media row | Previous / next track, play/pause |

Hover the idle pill to reveal the media row and the settings gear without opening the AI card.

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

1. Hover the pill → click the gear (or open the AI card and click **Settings**).
2. Paste your **API key**.
3. Set the **base URL**. For DeepSeek use `https://api.deepseek.com`; the default model is `deepseek-chat`.
   For OpenAI use `https://api.openai.com` with `gpt-4o-mini`, or any compatible gateway.
4. Click **Save**, then select text anywhere and press `Alt + Space`.

Publish a self-contained single-file executable (no runtime install required):

```bash
dotnet publish -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true
```

To start AuraBar with Windows, press `Win + R`, run `shell:startup`, and drop a shortcut to `AuraBar.exe` there.

## Configuration

Settings are persisted as JSON and reloaded on start:

```json
{
  "ApiKey": "sk-...",
  "BaseUrl": "https://deepseek.com",
  "Model": "deepseek-chat",
  "CheckForUpdatesOnStartup": true
}
```

- **API key** — stored in plain text in your user profile, exactly like most developer tools. Use a
  scoped/limited key and rotate it if your machine is shared.
- **Base URL** — `https://…`, `https://…/v1` and full `…/v1/chat/completions` forms are all accepted;
  AuraBar normalises the endpoint for you.
- **Model** — any model name the endpoint accepts.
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
App.xaml / App.xaml.cs      Composition root: services → view model → window
src/
  Core/
    NativeMethods.cs        RegisterHotKey/SendInput/MapVirtualKey P/Invoke + key helpers
    HotkeyManager.cs        Global Alt + Space registration with an HwndSource hook
    TextCaptureService.cs   Clipboard backup → Ctrl + C → read → restore
  Models/
    AiMessage.cs            Chat message record
    AppSettings.cs          Persisted configuration defaults
    MediaSnapshot.cs        Immutable media state
  Services/
    AiService.cs            Streaming OpenAI-compatible SSE client
    MediaService.cs         GlobalSystemMediaTransportControlsSessionManager wrapper
    SettingsService.cs      Atomic JSON config in %AppData%\AuraBar
  UI/
    MainWindow.xaml(.cs)    Borderless pill, state machine, cubic-eased animations
    Converters.cs           Visibility/boolean converters
  ViewModels/
    MainViewModel.cs        CommunityToolkit.Mvvm state and commands
```

Design notes:

- **One window, four states.** The window itself animates its `Width`/`Height` with a `CubicEase`, keeping the
  transparent surface exactly the size of the visible pill so it never blocks clicks on the desktop.
- **No polling loops.** Media state is polled once per second with a `DispatcherTimer` plus session-change
  events, so an idle AuraBar costs almost nothing.
- **Nothing runs off the UI thread unsafely.** The AI stream is awaited on the dispatcher, so tokens append
  directly to the bound `Response` property.
- **Failures are visible, not fatal.** Every native/WinRT call is guarded; problems surface in the bar's status
  line instead of crashing the process.

## Roadmap

- [ ] Tray icon with start-at-login toggle
- [ ] Multi-monitor placement
- [ ] Custom quick-action prompts
- [ ] Per-action model overrides
- [ ] Acrylic/Mica backdrop support

## Contributing

Issues and pull requests are welcome. Keep changes native, dependency-light, and under the 45 MB idle memory
budget; run `dotnet build -c Release` before opening a PR.

## License

Released under the [MIT License](LICENSE). © 2026 AuraBar contributors.

<div align="center">

**If AuraBar saves you a click, consider starring the repo.**

</div>
