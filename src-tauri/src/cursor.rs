use crate::state::AppState;
use serde::Serialize;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize)]
struct CursorPayload {
    x: f64,
    y: f64,
}

/// Polls the real OS cursor every 40 ms so click-through windows stay interactive on objects
/// and emits `cursor-pos` only while a toy is held.
pub fn start_cursor_loop(app: AppHandle) {
    thread::spawn(move || {
        let mut last_ignoring: Option<bool> = None;

        loop {
            thread::sleep(Duration::from_millis(40));

            let Some(window) = app.get_webview_window("overlay") else {
                last_ignoring = None;
                continue;
            };

            let (hitboxes, capture_all, track_cursor) = {
                let state = app.state::<AppState>();
                let Ok(guard) = state.0.lock() else { continue };
                (guard.hitboxes.clone(), guard.capture_all, guard.track_cursor)
            };

            let pos = window.cursor_position().ok();
            let scale = window.scale_factor().unwrap_or(1.0);
            let win_pos = window.outer_position().ok();

            let mut inside = capture_all;
            let mut local_xy: Option<(f64, f64)> = None;

            if let Some(p) = pos {
                let (ox, oy) = win_pos
                    .map(|w| (w.x as f64, w.y as f64))
                    .unwrap_or((0.0, 0.0));
                let lx = (p.x - ox) / scale;
                let ly = (p.y - oy) / scale;
                local_xy = Some((lx, ly));

                if !inside {
                    inside = hitboxes.iter().any(|b| {
                        lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h
                    });
                }
            }

            let should_ignore = !inside;
            if last_ignoring != Some(should_ignore) {
                let _ = window.set_ignore_cursor_events(should_ignore);
                last_ignoring = Some(should_ignore);
            }

            if track_cursor {
                if let Some((x, y)) = local_xy {
                    let _ = window.emit("cursor-pos", CursorPayload { x, y });
                }
            }
        }
    });
}
