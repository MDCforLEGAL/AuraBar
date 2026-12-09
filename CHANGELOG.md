# Changelog

Every entry is written in the order the release workflow expects:

- a `## [x.y.z] - YYYY-MM-DD` heading for the version in `AuraBar.csproj`,
- `### Added`, `### Changed` and `### Fixed` subsections listing what shipped.

A **patch release** (`x.y.z` where `z > 0`) may only contain `### Fixed` entries. Anything that adds
or changes behaviour bumps the minor version and is published as a **feature release**.

## [1.5.0] - 2026-12-09

Clean Liquid Glass arrives on the notch: a real refraction layer with three optical presets
ported from the Themes study, wired through Settings and the WebView2 bridge, that sleeps
completely when the bar is idle.

### Added

- **Clean Liquid Glass** shell material with **Hydro Drop**, **Prism Lens** and **Velvet Crystal**
  presets. Hydro Drop uses a clear water lens with almost no tint, Prism Lens adds a one-pixel
  chromatic rim, and Velvet Crystal layers satin frost over smooth specular reflections.
- `wwwroot/themes/clean-liquid-glass.js` and `.css`: a WebGL refraction layer built from the
  Themes branch optical study with rounded-rect SDF lensing, chromatic dispersion, bevel normals,
  caustics and a specular crown, plus a CSS fallback when WebGL is unavailable.
- Settings → Appearance now exposes the new material and its three presets; the choice is stored
  in `config.json` and pushed through the WebView2 bridge like every other appearance value.
- The notch glass-cycle button now rotates through smoked, light, Pure OLED and the three liquid
  presets.

### Changed

- The Clean Liquid Glass render loop stops completely after the last pointer or Neo interaction
  settles, so an idle notch uses no GPU. It wakes at 60 fps only for hover, drag, expansion and
  mascot movement.
- Neo and all labels stay above the optics canvas with adaptive text shadows, so the blue orb and
  text remain razor-sharp over the moving refraction.

## [1.4.0] - 2026-12-09

A rescue release for the 1.3 upgrade: AuraBar now appears at once, cannot collapse to an
invisible window, survives a missing speech recogniser and ships with a tray icon, a native
fallback pill and a self-contained installer-free executable.

### Added

- **System tray icon** with **Show Notch**, **Settings** and **Exit**, so the bar can always be
  found or brought back from the notification area.
- **Native fallback pill** drawn by WPF when WebView2 or the bundled assets cannot start, showing
  Neo and “AuraBar is running” instead of a transparent, seemingly dead window.
- **Crash log** at `%AppData%/AuraBar/crash.log` for dispatcher, AppDomain and background-task
  faults, plus a startup error dialog with the log path.

### Changed

- AuraBar is visible immediately at the top-centre of the primary screen. The centre-screen
  greeting window is gone, and its setting was removed.
- The notch window enforces a minimum 140×38 size and is clamped to the primary screen, so hidden
  media, shelf and clipboard modules can never collapse it to 0×0.
- WebView2 now disables Chromium's native window occlusion and applies a transparent background
  after the controller is created, which stops the invisible-bar hang on Intel UHD graphics.
- WebView2 startup is limited to 20 seconds; a timeout falls back to the native pill.
- Release builds are now self-contained single-file executables, so a missing .NET 8 runtime can
  no longer stop the app from starting.

### Fixed

- Voice recognition is lazy-loaded and fully wrapped in `try/catch`. A PC without a speech
  recogniser pack now disables voice input quietly instead of crashing before the window appears.
- `wwwroot` resolves from `AppContext.BaseDirectory` only, with embedded assets extracted as a
  fallback, and the app reports a clear error when index.html is missing.
- Settings and detached chat windows are still created only when the user opens them.

## [1.3.0] - 2026-12-08

AuraBar grows up: a launch greeting, hover-to-open with a configurable auto-collapse delay, a
full Settings window with pure-OLED theming and rebindable shortcuts, Mochy Desktop Music support,
Neo's anti-spam rage state, a detachable AI chat window, and voice/text PC control with animated
desktop execution.

### Added

- **Neo launch greeting**: Neo appears in the centre of the screen, waves a vector hand with a
  greeting bubble and springs up into the top-centre notch before the bar appears.
- **Hover-to-open and auto-collapse**: the idle notch blooms on pointer enter, and collapses after a
  configurable 2–15 s delay (default 4 s) once the pointer leaves, unless AI is streaming.
- **Dedicated Settings window** with sidebar pages for General & Behavior, Appearance & Themes,
  AI Providers, Keybinds, Voice & PC Control and Updates.
- **Pure OLED (No Glass)** theme: solid `#000000`, hairline `#18181B`, no blur, translucency or
  specular passes, alongside Smoked Optical Glass and Solar Quartz.
- **Custom AI endpoints**: add any name, base URL, key and model ID (OpenAI-compatible or
  Anthropic) with no preset category lock, and switch the active endpoint at any time.
- **Rebindable global shortcuts** for toggle chat, quick capture, voice control and notch, captured
  with a key recorder and re-registered through `RegisterHotKey` on save.
- **Voice and typed PC control** (`PcControlService`): open apps (desktop shortcuts, App Paths,
  Start Menu, PATH), search files or the web, volume/media keys, lock and sleep, in English or
  Turkish, through the Windows speech recogniser or Neo's command bar.
- **Animated PC execution**: a full-screen overlay glides a glowing Neo-Cursor to the desktop icon
  with a click ripple, or shows Neo's mini-laptop typing the launch for shell-resolved apps.
- **Mochy Desktop Music** detection in `MediaService`: SMTC sessions whose AppUserModelId contains
  `mochy` are preferred, with process/window-title fallback while metadata is delayed.
- **Neo anti-spam rage mode**: five clicks within two seconds turns Neo crimson with furrowed `> <`
  eyes and a shaking warning; one more click closes AuraBar gracefully.
- **Detachable AI chat window** (`AiChatWindow`): draggable, resizable OLED window with Neo, full
  multi-turn conversation and the shared chat history, opened from the chat header.

### Changed

- AuraBar now launches directly into its top-centre notch. The centre-screen greeting animation is
  gone, so the bar appears at once and quietly.
- Global hotkeys now support four independent bindings instead of a single hard-coded Alt + Space.
- The updater resolves its repository from assembly metadata, `AURABAR_REPOSITORY_URL` or the git
  remote instead of a hard-coded owner, and downloads to a unique `%TEMP%` file with PE validation.
- Self-replace is more robust: the helper waits on the real process id, retries the copy and falls
  back to CMD `copy` before relaunching and deleting itself.
- Empty File Shelf and Clipboard modules hide their idle lenses, and the equalizer disappears when
  no media session is active.
- Settings changes (theme, opacity, keybinds, behaviour) apply live and persist to `config.json`.

### Fixed

- GitHub Releases publishing now verifies the published executable before uploading it.
- Mochy's transport controls keep working even when its SMTC metadata arrives late.

## [1.2.0] - 2026-12-07

Neo replaces Coucou, the whole surface moves to a true-OLED black glass language, PRISM's liquid
animations now open downward into the desktop, and the AI pane becomes a real multi-turn chat with
saved history.

### Added

- **Neo**, a 3D-shaded azure orb (`#7CC4FF → #3B82F6 → #1D4ED8`) with tilted black pill eyes:
  breathing float, periodic blinks, cursor tracking, a bounce + ripple glow and `^ ^` eyes when
  petted, a soft thinking aura with alternating eye pulses while streaming, and widened eyes that
  lean toward a dragged file.
- Neo in the AI chat header, animated from the same state as the orb in the bar.
- Conversational AI workspace: right-aligned user prompts, left-aligned Markdown replies with
  headings, lists, inline formatting and fenced code blocks that render with their own Copy button.
- Per-message Liquid Copy, a new-chat button and a collapsible Chat History drawer with auto titles,
  provider, message counts and relative timestamps.
- `ChatHistoryService` persisting sessions to `%AppData%/AuraBar/chats.json` (atomic writes, titles
  from the first prompt, newest-first pruning to 60 chats, hold-to-delete from the drawer).
- Multi-turn requests: the web layer sends the prior turns and `MainViewModel` streams the reply
  with the full conversation plus the system prompt.
- `ChatSession`, `ChatTurn` and `ChatHistoryFile` models, `AiMessage.Assistant` and new bridge
  commands `chats`, `chat-save` and `chat-delete`.

### Changed

- True-OLED palette: `#000000 → #050507` glass, 1px `rgba(255,255,255,0.08)` hairlines, quieter
  specular/caustic passes and a cool-blue accent instead of loud neon.
- Cleaner typography stack (Inter / Segoe UI Variable) across the bar, panes and chat.
- PRISM liquid copy now stretches **downward** (`PILL_Y + 54`) through the hourglass neck instead of
  clipping above the monitor, with the clipboard-ready caption and leaf glints below the chip.
- Share bloom satellites fan out in a **downward arc** (`AI`, `Files`, `Clips`, `Gear`) so every lens
  and `smin` bridge is visible under the bar.
- Search/status buds emerge **below** the bottom ridge, and PRISM glints settle downward.
- The AI pane replaces the single response box with the chat log, quick-action chips, provider chips
  and capture chip above the message input.

### Fixed

- Copied/deleted chips no longer render off the top edge of the screen.
- Share and search animations no longer leave the 260px stage while the bar sits at the top.
- Chat streaming updates now land in the active conversation bubble instead of a detached pane.

## [1.1.0] - 2026-12-05

The notch is now rendered as real SDF glass inside a transparent WebView2 host, driven by the PRISM
liquid-glass engine, while every C# service stays where it was.

### Added

- SDF glass engine: capsule/rounded-box/circle primitives, `smin` blending, spring physics, marching
  squares contour tracing, and layered smoked glass with caustics, refraction and specular passes.
- Coucou mascot drawn as vectors: blinking, cursor-tracking eyes, click squint and bounce, streaming
  rings while a reply is generated, and wide eyes while the bar is dragged.
- Share bloom: four satellite lenses (AI, Files, Clips, Settings) fused to the pill with `smin`
  bridges and hit-tested inside the same field.
- Audio-reactive breathing capsule that swells with the media session, plus an elastic volume control
  with `tanh` overstretch and a sapphire fluid fill.
- Liquid copy feedback (a violet chip that rises and splits off the capsule) and hold-to-delete with a
  ruby flood that fills the bar before clearing the clipboard.
- AI workspace: Alt + Space capture, Summarize / Translate / Explain actions, free-form prompt,
  streaming responses and a provider switcher.
- File shelf and memory-only clipboard panes, both reachable from the satellites.
- Settings pane: smoked/quartz glass mode, notch vs floating island, idle size, accent themes,
  foley toggle and the update checker.
- Two-way WebView2 JSON bridge wiring `HotkeyManager`, `MediaService`, `AiService`,
  `SettingsService`, `UpdateService`, the Windows master volume and the clipboard monitor.
- `GlassMode` (`dark` / `light`) and `FoleyEnabled` settings, validated and migrated on load.
- Web assets are embedded in the executable and copied to the output folder, so the single-file
  release stays self-contained.

### Changed

- The window is now a borderless, transparent, topmost `WebView2CompositionControl` host instead of
  WPF-drawn chrome, and dropped files open the file shelf through the bridge.
- The legacy WPF views, controls and converters are gone; `MainViewModel` keeps the state the web UI
  renders.

### Fixed

- Transparency and click-through: the composition control composites correctly inside an
  `AllowsTransparency` layered window, which the classic HwndHost-based control could not.

## [1.0.0] - 2026-02-14

### Added

- Initial release: AI-powered dynamic island for Windows with global hotkey capture, streaming AI
  provider profiles, media controls, file shelf, clipboard history, appearance settings and a
  GitHub Releases auto-updater.
