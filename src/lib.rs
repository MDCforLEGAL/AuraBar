mod ai;
mod clipboard;
mod hotkeys;
mod media;
mod platform;

use serde::Serialize;
use tauri::{Manager, WebviewWindow};

#[derive(Serialize)]
struct PlatformInfo {
    os: &'static str,
    session: &'static str,
    window_backend: &'static str,
    shortcut: &'static str,
    layer_shell: bool,
}

#[tauri::command]
fn platform_info() -> PlatformInfo {
    PlatformInfo {
        os: "linux",
        session: platform::session_label(),
        window_backend: platform::window_backend(),
        shortcut: hotkeys::LABEL,
        layer_shell: platform::layer_shell_ready(),
    }
}

#[tauri::command]
fn media_now() -> Option<media::MediaInfo> {
    media::now()
}

#[tauri::command]
fn clipboard_read() -> Option<String> {
    clipboard::read_text()
}

#[tauri::command]
fn ai_chat(request: ai::ChatRequest) -> Result<String, String> {
    ai::chat(request)
}

/// Grow or shrink the transparent host window with the card, then keep the
/// pill anchored at the top centre of the active monitor.
#[tauri::command]
fn set_expanded(window: WebviewWindow, expanded: bool) {
    let height = if expanded { 560.0 } else { 76.0 };
    let _ = window.set_size(tauri::LogicalSize::new(380.0, height));
    platform::position_top_center(&window);

    if expanded {
        let _ = window.set_focus();
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() != tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        return;
                    }

                    if let Some(window) = app.get_webview_window("pill") {
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            platform_info,
            media_now,
            clipboard_read,
            ai_chat,
            set_expanded
        ])
        .setup(|app| {
            if let Some(window) = app.get_webview_window("pill") {
                platform::position_top_center(&window);
            }

            // A desktop without a global shortcut backend must still start the
            // pill. Report the failure, do not panic.
            if let Err(error) = hotkeys::register(app.handle()) {
                eprintln!("AuraBar: global shortcut is unavailable: {error}");
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("AuraBar could not start");
}
