use std::process::Command;

/// Try the usual X11 and Wayland clipboard tools. The history ring lives in
/// the UI layer for now, so nothing is written to disk.
pub fn read_text() -> Option<String> {
    let candidates: [(&str, &[&str]); 3] = [
        ("wl-paste", &["--no-newline"]),
        ("xclip", &["-selection", "clipboard", "-o"]),
        ("xsel", &["--clipboard", "--output"]),
    ];

    for (program, args) in candidates {
        let Ok(output) = Command::new(program).args(args).output() else {
            continue;
        };

        if !output.status.success() {
            continue;
        }

        let text = String::from_utf8_lossy(&output.stdout).to_string();

        if !text.is_empty() {
            return Some(text);
        }
    }

    None
}
