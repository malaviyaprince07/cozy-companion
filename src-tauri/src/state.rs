use serde::{Deserialize, Serialize};
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Hitbox {
    pub id: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PetProfile {
    pub pet_type: String,
    pub name: String,
    pub affection: u32,
    #[serde(default)]
    pub quiet_mode: bool,
    #[serde(default)]
    pub coat: String,
}

impl Default for PetProfile {
    fn default() -> Self {
        Self {
            pet_type: "dog".to_string(),
            name: "Buddy".to_string(),
            affection: 0,
            quiet_mode: false,
            coat: String::new(),
        }
    }
}

impl PetProfile {
    pub fn sanitize(mut self) -> Self {
        if self.pet_type != "cat" {
            self.pet_type = "dog".to_string();
        }
        let fallback = if self.pet_type == "cat" { "Mochi" } else { "Buddy" };
        let trimmed: String = self.name.trim().chars().take(16).collect();
        self.name = if trimmed.is_empty() { fallback.to_string() } else { trimmed };
        self.affection = self.affection.min(100);
        self
    }
}

#[derive(Default)]
pub struct InnerState {
    pub hitboxes: Vec<Hitbox>,
    pub capture_all: bool,
    pub track_cursor: bool,
    pub profile: Option<PetProfile>,
    pub apple_script_disabled: bool,
    pub window_bounds_disabled: bool,
}

#[derive(Default)]
pub struct AppState(pub Mutex<InnerState>);
