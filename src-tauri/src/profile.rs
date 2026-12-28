use crate::state::PetProfile;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn profile_path(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_data_dir().ok()?;
    let _ = fs::create_dir_all(&dir);
    Some(dir.join("profile.json"))
}

/// Load saved profile from disk. Damaged or old JSON never crashes the app.
pub fn load(app: &AppHandle) -> Option<PetProfile> {
    let path = profile_path(app)?;
    let raw = fs::read_to_string(path).ok()?;
    let parsed: PetProfile = serde_json::from_str(&raw).ok()?;
    Some(parsed.sanitize())
}

pub fn save(app: &AppHandle, profile: &PetProfile) -> Result<(), String> {
    let path = profile_path(app).ok_or_else(|| "Unable to resolve app data dir".to_string())?;
    let clean = profile.clone().sanitize();
    let json = serde_json::to_string_pretty(&clean).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())
}

pub fn delete(app: &AppHandle) {
    if let Some(path) = profile_path(app) {
        let _ = fs::remove_file(path);
    }
}
