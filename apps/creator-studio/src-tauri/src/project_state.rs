use crate::tts_minimax::{DEFAULT_MINIMAX_MODEL, DEFAULT_MINIMAX_VOICE_ID};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceSettings {
    pub provider: String,
    pub model: String,
    pub voice_id: String,
    pub speed: f64,
    pub volume: f64,
    pub pitch: i32,
}

impl Default for VoiceSettings {
    fn default() -> Self {
        Self {
            provider: "minimax".to_owned(),
            model: DEFAULT_MINIMAX_MODEL.to_owned(),
            voice_id: DEFAULT_MINIMAX_VOICE_ID.to_owned(),
            speed: 1.0,
            volume: 1.0,
            pitch: 0,
        }
    }
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceArtifact {
    pub scene_id: String,
    pub path: String,
    pub duration_sec: f64,
    pub sha256: String,
    pub generation_input_hash: String,
    pub generated_at_ms: u64,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkflowVoiceArtifact {
    pub workflow_id: String,
    pub unit_id: String,
    #[serde(default = "default_workflow_voice_provider")]
    pub provider: String,
    pub path: String,
    pub duration_sec: f64,
    pub sha256: String,
    pub generation_input_hash: String,
    pub generated_at_ms: u64,
}

fn default_workflow_voice_provider() -> String {
    "minimax".to_owned()
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceState {
    pub settings: VoiceSettings,
    pub artifacts: Vec<VoiceArtifact>,
    #[serde(default)]
    pub workflow_artifacts: Vec<WorkflowVoiceArtifact>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryState {
    #[serde(default)]
    pub favorite_paths: Vec<String>,
}
