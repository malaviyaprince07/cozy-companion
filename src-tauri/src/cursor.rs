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

/// Polls the real OS cursor with adaptive cadence:
///  - 100 ms (10 Hz) normally so idle CPU stays near 0%
///  - 33 ms (30 Hz) only while holding a toy for fetch
/// Checks hitboxes inside the mutex lock (zero per-tick Vec clone).
pub fn start_cursor_loop(app: AppHandle) {
    thread::spawn(move || {
        let mut last_ignoring: Option<bool> = None;
        let mut last_emit_xy: Option<(f64, f64)> = None;
        let mut sleep_ms: u64 = 100;
        let mut cached_scale: f64 = 1.0;
        let mut cached_origin: (f64, f64) = (0.0, 0.0);
        let mut cache_tick: u32 = 0;

        loop {
            thread::sleep(Duration::from_millis(sleep_ms));

            let Some(window) = app.get_webview_window("overlay") else {
                last_ignoring = None;
                cache_tick = 0;
                sleep_ms = 250;
                continue;
            };

            if cache_tick == 0 {
                cached_scale = window.scale_factor().unwrap_or(1.0);
                cached_origin = window
                    .outer_position()
                    .ok()
                    .map(|w| (w.x as f64, w.y as f64))
                    .unwrap_or((0.0, 0.0));
            }
            cache_tick = (cache_tick + 1) % 20;

            let pos = window.cursor_position().ok();
            let mut local_xy: Option<(f64, f64)> = None;
            if let Some(p) = pos {
                let (ox, oy) = cached_origin;
                local_xy = Some(((p.x - ox) / cached_scale, (p.y - oy) / cached_scale));
            }

            let (inside, track_cursor) = {
                let state = app.state::<AppState>();
                let Ok(guard) = state.0.lock() else { continue };
                let hit = if guard.capture_all {
                    true
                } else if let Some((lx, ly)) = local_xy {
                    guard.hitboxes.iter().any(|b| {
                        lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h
                    })
                } else {
                    false
                };
                (hit, guard.track_cursor)
            };

            sleep_ms = if track_cursor { 33 } else { 100 };

            let should_ignore = !inside;
            if last_ignoring != Some(should_ignore) {
                let _ = window.set_ignore_cursor_events(should_ignore);
                last_ignoring = Some(should_ignore);
            }

            // Always emit cursor position for subtle pet gaze tracking:
            //  - 2 px delta at 30 Hz while holding a toy for fetch
            //  - 12 px delta at 10 Hz when idle so IPC & CPU stay near 0%
            if let Some((x, y)) = local_xy {
                let threshold = if track_cursor { 2.0 } else { 12.0 };
                let moved = match last_emit_xy {
                    Some((lx, ly)) => (x - lx).abs() >= threshold || (y - ly).abs() >= threshold,
                    None => true,
                };
                if moved {
                    last_emit_xy = Some((x, y));
                    let _ = window.emit("cursor-pos", CursorPayload { x, y });
                }
            }
        }
    });
}
