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

/// Checks active app name every 5 seconds. Never reads keystrokes, screenshots, or page contents.
/// Only emits `os-snapshot` when the app/mode/fullscreen/bounds actually change.
pub fn start_os_watch(app: AppHandle) {
    thread::spawn(move || {
        let mut last_app = String::new();
        let mut last_mode = String::new();
        let mut last_fullscreen = false;
        let mut last_bounds: Option<(i32, i32, i32, i32)> = None;
        let mut cycle: u32 = 0;

        loop {
            thread::sleep(Duration::from_secs(5));
            cycle = cycle.wrapping_add(1);
            if app.get_webview_window("overlay").is_none() {
                continue;
            }
            let snapshot = detect_context(
                &app,
                &last_app,
                &last_mode,
                last_bounds,
                last_fullscreen,
                cycle,
            );
            let rounded_bounds = snapshot
                .window_bounds
                .as_ref()
                .map(|b| (b.x as i32, b.y as i32, b.w as i32, b.h as i32));
            let changed = snapshot.app_name != last_app
                || snapshot.mode != last_mode
                || snapshot.is_fullscreen != last_fullscreen
                || rounded_bounds != last_bounds;
            if changed {
                last_app = snapshot.app_name.clone();
                last_mode = snapshot.mode.clone();
                last_fullscreen = snapshot.is_fullscreen;
                last_bounds = rounded_bounds;
                let _ = app.emit_to("overlay", "os-snapshot", snapshot);
            }
        }
    });
}

fn detect_context(
    app: &AppHandle,
    prev_app: &str,
    prev_mode: &str,
    prev_bounds: Option<(i32, i32, i32, i32)>,
    prev_fullscreen: bool,
    cycle: u32,
) -> OsSnapshot {
    let app_name = front_app_name().unwrap_or_default();
    let lower_app = app_name.to_lowercase();
    let is_desktop = app_name.is_empty() || lower_app == "cozy companion" || lower_app == "finder";

    // Only run System Events when app changed or every 3rd cycle (15s) to keep Intel Mac CPU near 0%.
    let check_window = !is_desktop && (app_name != prev_app || cycle % 3 == 0);
    let (window_bounds, is_fullscreen) = if is_desktop {
        (None, false)
    } else if check_window {
        front_window_info(app)
    } else {
        (
            prev_bounds.map(|(x, y, w, h)| WindowBounds {
                x: x as f64,
                y: y as f64,
                w: w as f64,
                h: h as f64,
            }),
            prev_fullscreen,
        )
    };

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
        if check_window {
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
        } else {
            return OsSnapshot {
                mode: prev_mode.to_string(),
                app_name,
                window_bounds,
                is_fullscreen,
            };
        }
    }

    OsSnapshot { mode: "idle".into(), app_name, window_bounds, is_fullscreen }
}

/// Reads numeric {x, y, w, h} geometry AND AXFullScreen in ONE single osascript call.
#[cfg(target_os = "macos")]
fn front_window_info(app: &AppHandle) -> (Option<WindowBounds>, bool) {
    {
        let state = app.state::<AppState>();
        if let Ok(guard) = state.0.lock() {
            if guard.window_bounds_disabled {
                return (None, false);
            }
        };
    }

    let script = r#"tell application "System Events"
        set fp to first application process whose frontmost is true
        set fw to front window of fp
        set {px, py} to position of fw
        set {sw, sh} to size of fw
        set fs to false
        try
            set fs to value of attribute "AXFullScreen" of fw
        end try
        return (px as string) & "," & (py as string) & "," & (sw as string) & "," & (sh as string) & "," & (fs as string)
    end tell"#;

    let output = Command::new("osascript").args(["-e", script]).output().ok();
    match output {
        Some(out) if out.status.success() => {
            let text = String::from_utf8_lossy(&out.stdout);
            let raw: Vec<&str> = text.trim().split(',').map(|s| s.trim()).collect();
            if raw.len() == 5 {
                let nums: Vec<f64> = raw[..4].iter().filter_map(|s| s.parse::<f64>().ok()).collect();
                let fs = raw[4].eq_ignore_ascii_case("true");
                let bounds = if nums.len() == 4 && nums[2] >= 220.0 && nums[3] >= 120.0 {
                    Some(WindowBounds {
                        x: nums[0],
                        y: nums[1],
                        w: nums[2],
                        h: nums[3],
                    })
                } else {
                    None
                };
                return (bounds, fs);
            }
            (None, false)
        }
        _ => {
            // Accessibility denied or unavailable: disable for this session and never prompt again.
            let state = app.state::<AppState>();
            if let Ok(mut guard) = state.0.lock() {
                guard.window_bounds_disabled = true;
            };
            (None, false)
        }
    }
}

#[cfg(not(target_os = "macos"))]
fn front_window_info(_app: &AppHandle) -> (Option<WindowBounds>, bool) {
    (None, false)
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
            };
            None
        }
    }
}

#[cfg(not(target_os = "macos"))]
fn read_browser_tab_title_once(_app: &AppHandle, _browser: &str) -> Option<String> {
    None
}
