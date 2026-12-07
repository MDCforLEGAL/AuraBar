# Changelog

Every entry is written in the order the release workflow expects:

- a `## [x.y.z] - YYYY-MM-DD` heading for the version in `AuraBar.csproj`,
- `### Added`, `### Changed` and `### Fixed` subsections listing what shipped.

A **patch release** (`x.y.z` where `z > 0`) may only contain `### Fixed` entries. Anything that adds
or changes behaviour bumps the minor version and is published as a **feature release**.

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
