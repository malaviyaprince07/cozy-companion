use crate::state::AppState;
use serde::Serialize;
use std::process::Command;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize)]
pub struct OsSnapshot {
    pub mode: String, // "idle" | "coding" | "video" | "meeting"
    pub app_name: String,
}

const CODING_APPS: &[&str] = &[
    "visual studio code",
    "code",
    "cursor",
    "xcode",
    "terminal",
    "iterm",
    "warp",
    "ghostty",
    "intellij",
    "webstorm",
    "pycharm",
    "clion",
    "goland",
    "rider",
    "sublime",
    "android studio",
];
const VIDEO_APPS: &[&str] = &["iina", "vlc", "quicktime", "plex", "netflix"];
const VIDEO_TITLES: &[&str] = &[
    "youtube",
    "netflix",
    "twitch",
    "prime video",
    "hotstar",
    "disney+",
];
const MEETING_APPS: &[&str] = &["zoom", "teams", "facetime", "webex"];
const MEETING_TITLES: &[&str] = &["google meet"];
const MUSIC_APPS: &[&str] = &["spotify", "music", "tidal", "soundcloud"];
const MUSIC_TITLES: &[&str] = &["spotify", "youtube music", "soundcloud", "apple music", "lofi"];
const BROWSERS: &[&str] = &[
    "google chrome",
    "safari",
    "arc",
    "brave browser",
    "firefox",
    "microsoft edge",
];

/// Checks active app name every 3 seconds. Never reads keystrokes, screenshots, or page contents.
pub fn start_os_watch(app: AppHandle) {
    thread::spawn(move || loop {
        thread::sleep(Duration::from_secs(3));
        if app.get_webview_window("overlay").is_none() {
            continue;
        }
        let snapshot = detect_context(&app);
        let _ = app.emit_to("overlay", "os-snapshot", snapshot);
    });
}

fn detect_context(app: &AppHandle) -> OsSnapshot {
    let app_name = front_app_name().unwrap_or_default();
    let lower_app = app_name.to_lowercase();

    if MEETING_APPS.iter().any(|k| lower_app.contains(k)) {
        return OsSnapshot { mode: "meeting".into(), app_name };
    }
    if VIDEO_APPS.iter().any(|k| lower_app.contains(k)) {
        return OsSnapshot { mode: "video".into(), app_name };
    }
    if MUSIC_APPS.iter().any(|k| lower_app.contains(k)) {
        return OsSnapshot { mode: "music".into(), app_name };
    }
    if CODING_APPS.iter().any(|k| lower_app.contains(k)) {
        return OsSnapshot { mode: "coding".into(), app_name };
    }

    if BROWSERS.iter().any(|b| lower_app.contains(b)) {
        if let Some(title) = read_browser_tab_title_once(app, &app_name) {
            let lt = title.to_lowercase();
            if MEETING_TITLES.iter().any(|k| lt.contains(k)) {
                return OsSnapshot { mode: "meeting".into(), app_name };
            }
            if MUSIC_TITLES.iter().any(|k| lt.contains(k)) {
                return OsSnapshot { mode: "music".into(), app_name };
            }
            if VIDEO_TITLES.iter().any(|k| lt.contains(k)) {
                return OsSnapshot { mode: "video".into(), app_name };
            }
        }
    }

    OsSnapshot { mode: "idle".into(), app_name }
}

#[cfg(target_os = "macos")]
fn front_app_name() -> Option<String> {
    let front = Command::new("lsappinfo").arg("front").output().ok()?;
    let asn = String::from_utf8_lossy(&front.stdout).trim().to_string();
    if asn.is_empty() {
        return None;
    }
    let info = Command::new("lsappinfo")
        .args(["info", "-only", "name", &asn])
        .output()
        .ok()?;
    let text = String::from_utf8_lossy(&info.stdout);
    let quoted = text.split('"').nth(3)?;
    Some(quoted.to_string())
}

#[cfg(not(target_os = "macos"))]
fn front_app_name() -> Option<String> {
    None
}

#[cfg(target_os = "macos")]
fn read_browser_tab_title_once(app: &AppHandle, browser: &str) -> Option<String> {
    {
        let state = app.state::<AppState>();
        if let Ok(guard) = state.0.lock() {
            if guard.apple_script_disabled {
                return None;
            }
        };
    }

    let script = if browser.to_lowercase().contains("safari") {
        "tell application \"Safari\" to get name of front document"
    } else if browser.to_lowercase().contains("chrome") {
        "tell application \"Google Chrome\" to get title of active tab of front window"
    } else if browser.to_lowercase().contains("arc") {
        "tell application \"Arc\" to get title of active tab of front window"
    } else if browser.to_lowercase().contains("brave") {
        "tell application \"Brave Browser\" to get title of active tab of front window"
    } else {
        return None;
    };

    let output = Command::new("osascript").args(["-e", script]).output().ok();
    match output {
        Some(out) if out.status.success() => {
            let t = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if t.is_empty() { None } else { Some(t) }
        }
        _ => {
            // Permission denied or unavailable: disable for this session and never prompt again.
            let state = app.state::<AppState>();
            if let Ok(mut guard) = state.0.lock() {
                guard.apple_script_disabled = true;
            }
            None
        }
    }
}

#[cfg(not(target_os = "macos"))]
fn read_browser_tab_title_once(_app: &AppHandle, _browser: &str) -> Option<String> {
    None
}
