use crate::state::AppState;
use serde::Serialize;
use std::process::Command;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize)]
pub struct WindowBounds {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct OsSnapshot {
    pub mode: String, // "idle" | "coding" | "video" | "meeting" | "music"
    pub app_name: String,
    pub window_bounds: Option<WindowBounds>,
    pub is_fullscreen: bool,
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
    let is_desktop = app_name.is_empty() || lower_app == "cozy companion" || lower_app == "finder";
    let window_bounds = if is_desktop { None } else { front_window_bounds(app) };
    let is_fullscreen = if is_desktop { false } else { front_window_fullscreen(app) };

    if MEETING_APPS.iter().any(|k| lower_app.contains(k)) {
        return OsSnapshot { mode: "meeting".into(), app_name, window_bounds, is_fullscreen };
    }
    if VIDEO_APPS.iter().any(|k| lower_app.contains(k)) {
        return OsSnapshot { mode: "video".into(), app_name, window_bounds, is_fullscreen };
    }
    if MUSIC_APPS.iter().any(|k| lower_app.contains(k)) {
        return OsSnapshot { mode: "music".into(), app_name, window_bounds, is_fullscreen };
    }
    if CODING_APPS.iter().any(|k| lower_app.contains(k)) {
        return OsSnapshot { mode: "coding".into(), app_name, window_bounds, is_fullscreen };
    }

    if BROWSERS.iter().any(|b| lower_app.contains(b)) {
        if let Some(title) = read_browser_tab_title_once(app, &app_name) {
            let lt = title.to_lowercase();
            if MEETING_TITLES.iter().any(|k| lt.contains(k)) {
                return OsSnapshot { mode: "meeting".into(), app_name, window_bounds, is_fullscreen };
            }
            if MUSIC_TITLES.iter().any(|k| lt.contains(k)) {
                return OsSnapshot { mode: "music".into(), app_name, window_bounds, is_fullscreen };
            }
            if VIDEO_TITLES.iter().any(|k| lt.contains(k)) {
                return OsSnapshot { mode: "video".into(), app_name, window_bounds, is_fullscreen };
            }
        }
    }

    OsSnapshot { mode: "idle".into(), app_name, window_bounds, is_fullscreen }
}

#[cfg(target_os = "macos")]
fn front_window_fullscreen(app: &AppHandle) -> bool {
    {
        let state = app.state::<AppState>();
        if let Ok(guard) = state.0.lock() {
            if guard.window_bounds_disabled {
                return false;
            }
        };
    }
    let script = r#"tell application "System Events"
        set fp to first application process whose frontmost is true
        set fw to front window of fp
        return value of attribute "AXFullScreen" of fw
    end tell"#;
    match Command::new("osascript").args(["-e", script]).output() {
        Ok(out) if out.status.success() => {
            String::from_utf8_lossy(&out.stdout).trim().eq_ignore_ascii_case("true")
        }
        _ => false,
    }
}

#[cfg(not(target_os = "macos"))]
fn front_window_fullscreen(_app: &AppHandle) -> bool {
    false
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
fn front_window_bounds(app: &AppHandle) -> Option<WindowBounds> {
    {
        let state = app.state::<AppState>();
        if let Ok(guard) = state.0.lock() {
            if guard.window_bounds_disabled {
                return None;
            }
        };
    }

    // Reads numeric {x, y, w, h} geometry of the front window only (no titles, text, or pixels).
    let script = r#"tell application "System Events"
        set fp to first application process whose frontmost is true
        set fw to front window of fp
        set {px, py} to position of fw
        set {sw, sh} to size of fw
        return (px as string) & "," & (py as string) & "," & (sw as string) & "," & (sh as string)
    end tell"#;

    let output = Command::new("osascript").args(["-e", script]).output().ok();
    match output {
        Some(out) if out.status.success() => {
            let text = String::from_utf8_lossy(&out.stdout);
            let parts: Vec<f64> = text
                .trim()
                .split(',')
                .filter_map(|s| s.trim().parse::<f64>().ok())
                .collect();
            if parts.len() == 4 && parts[2] >= 220.0 && parts[3] >= 120.0 {
                Some(WindowBounds {
                    x: parts[0],
                    y: parts[1],
                    w: parts[2],
                    h: parts[3],
                })
            } else {
                None
            }
        }
        _ => {
            // Accessibility denied or unavailable: disable window bounds polling for this session.
            let state = app.state::<AppState>();
            if let Ok(mut guard) = state.0.lock() {
                guard.window_bounds_disabled = true;
            };
            None
        }
    }
}

#[cfg(not(target_os = "macos"))]
fn front_window_bounds(_app: &AppHandle) -> Option<WindowBounds> {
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
            };
            None
        }
    }
}

#[cfg(not(target_os = "macos"))]
fn read_browser_tab_title_once(_app: &AppHandle, _browser: &str) -> Option<String> {
    None
}
