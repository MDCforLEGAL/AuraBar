# AuraBar for Linux

**Work in Progress / Foundation**

AuraBar is a floating AI assistant pill for the top edge of the desktop. This
branch is the Linux foundation: a transparent, frameless, always-on-top pill
with the Neo mascot, an OLED black card, and modular stubs for the desktop
services the full app will use.

There is no release and no release workflow on this branch yet.

## What exists

- `src/` - Rust core (Tauri v2):
  - `platform.rs` places the window at the top centre of the active monitor.
  - `hotkeys.rs` registers the `Ctrl+Alt+Space` global shortcut.
  - `media.rs` reads MPRIS2 state through `playerctl`.
  - `clipboard.rs` reads text through `wl-paste`, `xclip` or `xsel`.
  - `ai.rs` defines the BYOK request shape and the stub answer.
- `ui/` - the frontend:
  - `index.html` - floating pill and expanded card.
  - `styles.css` - OLED `#000000` base, translucent glass pill.
  - `neo-orb.svg` - the blue Neo orb.
  - `app.js` - interactions and the Tauri command bridge.
- `tauri.conf.json` - 380 px wide, frameless, transparent, always-on-top window.
- `capabilities/default.json` - the minimum Tauri permissions.

## Run it

Install Rust and the WebKitGTK development packages for your distribution. On
Debian or Ubuntu:

```sh
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
cargo run
```

The first build downloads and compiles the Tauri stack, so it takes a while.

Useful helpers: `playerctl` for media, and `wl-clipboard` or `xclip` for clips.

## Window placement

The window is positioned at the top centre on X11 and Wayland through
`set_position`. A true `wlr-layer-shell` surface needs a GTK layer-shell
backend and is the next milestone. The UI reports the fallback instead of
pretending layer-shell is active.

## Next steps

- Layer-shell backend for sway, Hyprland and KDE.
- Real MPRIS2 calls over D-Bus without `playerctl`.
- Persistent clipboard ring with a size limit.
- Streaming BYOK chat, settings file and tray menu.
