use crate::profile;
use crate::state::{AppState, Hitbox, PetProfile};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

#[tauri::command]
pub fn update_hitboxes(
    state: State<'_, AppState>,
    hitboxes: Vec<Hitbox>,
    capture_all: bool,
    track_cursor: bool,
) {
    if let Ok(mut guard) = state.0.lock() {
        guard.hitboxes = hitboxes;
        guard.capture_all = capture_all;
        guard.track_cursor = track_cursor;
    }
}

#[tauri::command]
pub fn load_profile(app: AppHandle, state: State<'_, AppState>) -> Option<PetProfile> {
    if let Ok(guard) = state.0.lock() {
        if let Some(p) = guard.profile.clone() {
            return Some(p);
        }
    }
    let loaded = profile::load(&app);
    if let Ok(mut guard) = state.0.lock() {
        guard.profile = loaded.clone();
    }
    loaded
}

#[tauri::command]
pub fn save_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    profile: PetProfile,
) -> Result<(), String> {
    let clean = profile.sanitize();
    profile::save(&app, &clean)?;
    if let Ok(mut guard) = state.0.lock() {
        guard.profile = Some(clean);
    }
    Ok(())
}

#[tauri::command]
pub fn adopt_pet(
    app: AppHandle,
    state: State<'_, AppState>,
    profile: PetProfile,
) -> Result<(), String> {
    let clean = profile.sanitize();
    profile::save(&app, &clean)?;
    if let Ok(mut guard) = state.0.lock() {
        guard.profile = Some(clean.clone());
    }

    if let Some(w) = app.get_webview_window("onboarding") {
        let _ = w.close();
    }

    open_overlay_window(&app)?;
    let _ = app.emit_to("overlay", "pet-adopted", clean);
    Ok(())
}

#[tauri::command]
pub fn load_brain_memory(app: AppHandle) -> Option<serde_json::Value> {
    profile::load_brain_memory(&app)
}

#[tauri::command]
pub fn save_brain_memory(app: AppHandle, memory: serde_json::Value) -> Result<(), String> {
    profile::save_brain_memory(&app, &memory)
}

#[tauri::command]
pub fn reset_onboarding(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    profile::delete(&app);
    profile::delete_brain_memory(&app);
    if let Ok(mut guard) = state.0.lock() {
        guard.profile = None;
        guard.hitboxes.clear();
        guard.capture_all = false;
        guard.track_cursor = false;
    }
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.close();
    }
    open_onboarding_window(&app)?;
    let _ = app.emit_to("onboarding", "onboarding-reset", true);
    Ok(())
}

#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}

pub fn open_onboarding_window(app: &AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("onboarding") {
        let _ = w.show();
        let _ = w.set_focus();
        return Ok(());
    }
    WebviewWindowBuilder::new(
        app,
        "onboarding",
        WebviewUrl::App("onboarding.html".into()),
    )
    .title("Welcome — Cozy Companion")
    .inner_size(640.0, 480.0)
    .resizable(false)
    .center()
    .build()
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn open_overlay_window(app: &AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.show();
        return Ok(());
    }
    let monitor = app.primary_monitor().map_err(|e| e.to_string())?;
    let (mw, mh, mx, my) = if let Some(m) = monitor {
        let sf = m.scale_factor();
        let size = m.size();
        let pos = m.position();
        (
            size.width as f64 / sf,
            size.height as f64 / sf,
            pos.x as f64 / sf,
            pos.y as f64 / sf,
        )
    } else {
        (1280.0, 800.0, 0.0, 0.0)
    };

    let win = WebviewWindowBuilder::new(app, "overlay", WebviewUrl::App("index.html".into()))
        .title("Cozy Companion")
        .transparent(true)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .resizable(false)
        .visible_on_all_workspaces(true)
        .position(mx, my)
        .inner_size(mw, mh)
        .build()
        .map_err(|e| e.to_string())?;

    let _ = win.set_ignore_cursor_events(true);
    let _ = win.show();
    Ok(())
}
