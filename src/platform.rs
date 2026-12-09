use tauri::{PhysicalPosition, WebviewWindow};

/// The window is a normal always-on-top window today. On compositors that do
/// not honour `set_position`, a wlr-layer-shell backend is the next step.
pub fn window_backend() -> &'static str {
    if is_wayland() {
        "wayland-always-on-top"
    } else {
        "x11-always-on-top"
    }
}

/// Layer-shell integration is not wired yet. Keep the report honest so the
/// UI does not promise a backend this foundation does not ship.
pub fn layer_shell_ready() -> bool {
    false
}

pub fn is_wayland() -> bool {
    std::env::var("XDG_SESSION_TYPE")
        .map(|value| value.eq_ignore_ascii_case("wayland"))
        .unwrap_or(false)
        || std::env::var_os("WAYLAND_DISPLAY").is_some()
}

pub fn session_label() -> &'static str {
    if is_wayland() {
        "Wayland"
    } else {
        "X11"
    }
}

/// Put the transparent window at the top centre of the monitor it is on.
pub fn position_top_center(window: &WebviewWindow) {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());

    let (Some(monitor), Ok(size)) = (monitor, window.outer_size()) else {
        return;
    };

    let scale = monitor.scale_factor();
    let monitor_position = monitor.position();
    let monitor_size = monitor.size();

    let x = monitor_position.x
        + ((monitor_size.width as i32 - size.width as i32) / 2).max(0);
    let y = monitor_position.y + (10.0 * scale) as i32;

    let _ = window.set_position(PhysicalPosition::new(x, y));
}
