use tauri::AppHandle;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

pub const LABEL: &str = "Ctrl+Alt+Space";

pub fn shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::Space)
}

/// Register the summon shortcut. The caller logs a failure instead of closing
/// the app, because some Wayland compositors do not expose global shortcuts.
pub fn register(app: &AppHandle) -> Result<(), String> {
    app.global_shortcut()
        .register(shortcut())
        .map_err(|error| error.to_string())
}
