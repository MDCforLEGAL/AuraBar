use serde::Serialize;
use std::process::Command;

#[derive(Serialize, Clone)]
pub struct MediaInfo {
    pub player: String,
    pub title: String,
    pub artist: String,
    pub playing: bool,
}

/// Read the active MPRIS player through playerctl, which talks to the same
/// org.mpris.MediaPlayer2 D-Bus interface we will use directly later.
pub fn now() -> Option<MediaInfo> {
    let output = Command::new("playerctl")
        .args([
            "metadata",
            "--format",
            "{{playerName}}\n{{status}}\n{{artist}}\n{{title}}",
        ])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut lines = stdout.lines();

    let player = lines.next().unwrap_or_default().trim().to_string();
    let status = lines.next().unwrap_or_default().trim().to_string();
    let artist = lines.next().unwrap_or_default().trim().to_string();
    let title = lines.next().unwrap_or_default().trim().to_string();

    if title.is_empty() && artist.is_empty() {
        return None;
    }

    Some(MediaInfo {
        player,
        title,
        artist,
        playing: status.eq_ignore_ascii_case("playing"),
    })
}
