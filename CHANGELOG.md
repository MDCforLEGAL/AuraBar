# Changelog

Every entry is written in the order the release workflow expects:

- a `## [x.y.z] - YYYY-MM-DD` heading for the version in `AuraBar.csproj`,
- `### Added`, `### Changed` and `### Fixed` subsections listing what shipped.

A **patch release** (`x.y.z` where `z > 0`) may only contain `### Fixed` entries. Anything that adds
or changes behaviour bumps the minor version and is published as a **feature release**.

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
