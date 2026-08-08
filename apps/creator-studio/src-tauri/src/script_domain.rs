use super::DirectorPlan;
use serde::{Deserialize, Serialize};

pub const SCRIPT_DOCUMENT_VERSION: u32 = 1;

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ScriptSceneKind {
    Hook,
    Body,
    End,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptKeywordMark {
    pub anchor_text: String,
    pub display_text: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptSourceSlot {
    pub source_tag: String,
    pub in_sec: Option<f64>,
    pub out_sec: Option<f64>,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum ScriptSplitLayout {
    Full,
    Diagonal,
    Split2V,
    Split2H,
    Split3,
    Split4,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptSegmentSplitMark {
    pub anchor_text: String,
    pub layout: ScriptSplitLayout,
    pub slots: Vec<ScriptSourceSlot>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptShortOption {
    pub label: String,
    pub style: String,
    pub text: String,
    pub score: Option<f64>,
    pub reason: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptShortDocument {
    pub opening: String,
    pub after_intro: String,
    #[serde(default)]
    pub source_asset_ids: Vec<String>,
    #[serde(default)]
    pub options: Vec<ScriptShortOption>,
    #[serde(default)]
    pub selected_option_index: Option<usize>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptDocumentScene {
    pub id: String,
    pub kind: ScriptSceneKind,
    pub title: String,
    pub narration: String,
    pub narration_html: String,
    pub visual: String,
    #[serde(default)]
    pub keyword_marks: Vec<ScriptKeywordMark>,
    #[serde(default)]
    pub part_sources: Vec<String>,
    #[serde(default)]
    pub segment_split_marks: Vec<ScriptSegmentSplitMark>,
    #[serde(default)]
    pub short_text: String,
    #[serde(default)]
    pub short_options: Vec<ScriptShortOption>,
    #[serde(default)]
    pub selected_short_option_index: Option<usize>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptDocument {
    pub version: u32,
    pub scenes: Vec<ScriptDocumentScene>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub short: Option<ScriptShortDocument>,
}

impl Default for ScriptDocument {
    fn default() -> Self {
        Self {
            version: SCRIPT_DOCUMENT_VERSION,
            scenes: Vec::new(),
            short: None,
        }
    }
}

impl ScriptDocument {
    pub fn from_plain(script: &str) -> Self {
        if script.is_empty() {
            return Self::default();
        }
        Self {
            version: SCRIPT_DOCUMENT_VERSION,
            scenes: vec![ScriptDocumentScene {
                id: "script-main".to_owned(),
                kind: ScriptSceneKind::Body,
                title: "Kịch bản".to_owned(),
                narration: script.to_owned(),
                narration_html: escape_script_html(script),
                visual: String::new(),
                keyword_marks: Vec::new(),
                part_sources: Vec::new(),
                segment_split_marks: Vec::new(),
                short_text: String::new(),
                short_options: Vec::new(),
                selected_short_option_index: None,
            }],
            short: None,
        }
    }

    pub fn from_director_plan(plan: &DirectorPlan) -> Self {
        if plan.scenes.is_empty() || plan.scenes.iter().all(|scene| scene.narration.is_empty()) {
            return Self::from_plain(&plan.script_draft);
        }
        Self {
            version: SCRIPT_DOCUMENT_VERSION,
            scenes: plan
                .scenes
                .iter()
                .map(|scene| ScriptDocumentScene {
                    id: scene.id.clone(),
                    kind: ScriptSceneKind::Body,
                    title: scene.title.clone(),
                    narration: scene.narration.clone(),
                    narration_html: escape_script_html(&scene.narration),
                    visual: scene.visual_intent.clone(),
                    keyword_marks: Vec::new(),
                    part_sources: Vec::new(),
                    segment_split_marks: Vec::new(),
                    short_text: String::new(),
                    short_options: Vec::new(),
                    selected_short_option_index: None,
                })
                .collect(),
            short: None,
        }
    }

    pub fn to_plain_text(&self) -> String {
        self.scenes
            .iter()
            .map(|scene| scene.narration.as_str())
            .collect::<Vec<_>>()
            .join("\n\n")
    }
}

fn escape_script_html(script: &str) -> String {
    script
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .replace('\n', "<br>")
}
