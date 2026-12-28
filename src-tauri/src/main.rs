#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod cursor;
mod os_watch;
mod profile;
mod state;

use state::AppState;
use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::update_hitboxes,
            commands::load_profile,
            commands::save_profile,
            commands::adopt_pet,
            commands::load_brain_memory,
            commands::save_brain_memory,
            commands::reset_onboarding,
            commands::quit_app,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            if let Some(saved) = profile::load(&handle) {
                let st = app.state::<AppState>();
                if let Ok(mut guard) = st.0.lock() {
                    guard.profile = Some(saved);
                }
                let _ = commands::open_overlay_window(&handle);
            } else {
                let _ = commands::open_onboarding_window(&handle);
            }

            cursor::start_cursor_loop(handle.clone());
            os_watch::start_os_watch(handle);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Cozy Companion");
}
