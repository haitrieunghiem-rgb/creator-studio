use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

#[path = "domain_validation.rs"]
mod validation;

#[path = "project_state.rs"]
mod project_state;
#[path = "script_domain.rs"]
mod script_domain;
#[path = "workflow_domain.rs"]
mod workflow_domain;
pub use project_state::{
    LibraryState, VoiceArtifact, VoiceSettings, VoiceState, WorkflowVoiceArtifact,
};
pub use script_domain::*;
pub(crate) use workflow_domain::{
    validate_diagnostics as validate_workflow_diagnostics,
    validate_output as validate_workflow_output,
};
pub use workflow_domain::{
    StudioWorkflowDefinition, StudioWorkflowOutput, StudioWorkflowRunArtifact,
    StudioWorkflowRunStatus, StudioWorkflowSelection, StudioWorkflowStep,
};

pub const PROJECT_SCHEMA_VERSION: u32 = 5;
pub const LIBRARY_PROJECT_SCHEMA_VERSION: u32 = 4;
pub const WORKFLOW_PROJECT_SCHEMA_VERSION: u32 = 3;
pub const PREVIOUS_PROJECT_SCHEMA_VERSION: u32 = 2;
pub const LEGACY_PROJECT_SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProjectInput {
    pub name: String,
    pub brief: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanLibraryInput {
    pub folder: String,
    pub limit: Option<usize>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaAsset {
    pub id: String,
    pub path: String,
    pub name: String,
    pub kind: String,
    pub size_bytes: u64,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
pub enum AspectRatio {
    #[serde(rename = "9:16")]
    Portrait,
    #[serde(rename = "16:9")]
    Landscape,
    #[serde(rename = "1:1")]
    Square,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OutputSpec {
    pub aspect_ratio: AspectRatio,
}

impl Default for OutputSpec {
    fn default() -> Self {
        Self {
            aspect_ratio: AspectRatio::Portrait,
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum DirectorPlanStatus {
    Ready,
    NeedsClarification,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum CaptionStyle {
    None,
    Clean,
    Bold,
    Minimal,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum CaptionPosition {
    TopCenter,
    Center,
    BottomCenter,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum CaptionAnimation {
    None,
    Fade,
    Pop,
    SlideUp,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum VisualFit {
    FullFrame,
    Letterbox,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum TransitionStyle {
    Cut,
    FadeToBlack,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum MotionStyle {
    Static,
    SubtlePush,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductionRecipe {
    pub caption_style: CaptionStyle,
    pub caption_position: CaptionPosition,
    pub caption_animation: CaptionAnimation,
    pub visual_fit: VisualFit,
    pub transition_style: TransitionStyle,
    pub motion_style: MotionStyle,
}

impl Default for ProductionRecipe {
    fn default() -> Self {
        Self {
            caption_style: CaptionStyle::Clean,
            caption_position: CaptionPosition::BottomCenter,
            caption_animation: CaptionAnimation::Fade,
            visual_fit: VisualFit::FullFrame,
            transition_style: TransitionStyle::Cut,
            motion_style: MotionStyle::Static,
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum DirectorAssetRole {
    Visual,
    Voiceover,
    Music,
    Sfx,
    Audio,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectorAssetUse {
    pub asset_id: String,
    pub role: DirectorAssetRole,
    pub source_start_sec: f64,
    pub source_end_sec: Option<f64>,
    pub gain_db: f64,
    pub r#loop: bool,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectorScene {
    pub id: String,
    pub title: String,
    pub purpose: String,
    pub narration: String,
    pub visual_intent: String,
    pub asset_uses: Vec<DirectorAssetUse>,
    pub duration_sec: f64,
    pub edit_notes: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectorSourceBinding {
    pub asset_id: String,
    pub canonical_path: String,
    pub size_bytes: u64,
    pub modified_at_ms: u64,
    pub sha256: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectorPlan {
    pub status: DirectorPlanStatus,
    pub project_title: String,
    pub strategy: String,
    #[serde(default)]
    pub production_recipe: ProductionRecipe,
    pub script_draft: String,
    pub scenes: Vec<DirectorScene>,
    pub confidence: f64,
    pub clarification: String,
    #[serde(default)]
    pub generation_input_hash: String,
    #[serde(default)]
    pub source_bindings: Vec<DirectorSourceBinding>,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    Mp4,
    Webm,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportRecord {
    pub id: String,
    pub path: String,
    pub format: ExportFormat,
    pub generation_input_hash: String,
    pub exported_at_ms: u64,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatorProject {
    pub schema_version: u32,
    pub id: String,
    pub name: String,
    pub brief: String,
    pub script: String,
    #[serde(default)]
    pub script_document: ScriptDocument,
    pub output_spec: OutputSpec,
    pub library_folder: Option<String>,
    pub assets: Vec<MediaAsset>,
    #[serde(default)]
    pub current_input_hash: String,
    pub director_plan: Option<DirectorPlan>,
    #[serde(default)]
    pub workflow: Option<StudioWorkflowSelection>,
    #[serde(default)]
    pub workflow_runs: Vec<StudioWorkflowRunArtifact>,
    #[serde(default)]
    pub library: LibraryState,
    pub voice: VoiceState,
    pub export_records: Vec<ExportRecord>,
    pub created_at_ms: u64,
    pub updated_at_ms: u64,
}

impl CreatorProject {
    pub fn new(input: CreateProjectInput) -> Result<Self, String> {
        validation::validate_name(&input.name)?;
        validation::validate_text("brief", &input.brief, 20_000)?;
        let now = now_ms();
        let mut project = Self {
            schema_version: PROJECT_SCHEMA_VERSION,
            id: Uuid::new_v4().to_string(),
            name: input.name.trim().to_owned(),
            brief: input.brief,
            script: String::new(),
            script_document: ScriptDocument::default(),
            output_spec: OutputSpec::default(),
            library_folder: None,
            assets: Vec::new(),
            current_input_hash: String::new(),
            director_plan: None,
            workflow: None,
            workflow_runs: Vec::new(),
            library: LibraryState::default(),
            voice: VoiceState::default(),
            export_records: Vec::new(),
            created_at_ms: now,
            updated_at_ms: now,
        };
        project.stamp_current_input_hash()?;
        Ok(project)
    }

    pub fn validate(&self) -> Result<(), String> {
        validation::validate_project(self)
    }

    pub fn stamp_current_input_hash(&mut self) -> Result<(), String> {
        self.current_input_hash = generation_input_hash(self)?;
        Ok(())
    }

    pub fn replace_script_document(&mut self, document: ScriptDocument) {
        self.script = document.to_plain_text();
        self.script_document = document;
    }

    pub fn replace_script_with_plain(&mut self, script: &str) {
        self.replace_script_document(ScriptDocument::from_plain(script));
    }
}

pub fn generation_input_hash(project: &CreatorProject) -> Result<String, String> {
    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    struct Inputs<'a> {
        name: &'a str,
        brief: &'a str,
        script: &'a str,
        output_spec: &'a OutputSpec,
        library_folder: &'a Option<String>,
        assets: &'a [MediaAsset],
        voice_settings: &'a VoiceSettings,
        #[serde(skip_serializing_if = "Option::is_none")]
        workflow: &'a Option<StudioWorkflowSelection>,
        #[serde(skip_serializing_if = "Option::is_none")]
        script_extensions: Option<&'a ScriptDocument>,
    }
    let has_script_extensions = project.script_document.scenes.iter().any(|scene| {
        !scene.part_sources.is_empty()
            || !scene.segment_split_marks.is_empty()
            || !scene.short_text.is_empty()
            || !scene.short_options.is_empty()
    }) || project.script_document.short.is_some();
    let bytes = serde_json::to_vec(&Inputs {
        name: &project.name,
        brief: &project.brief,
        script: &project.script,
        output_spec: &project.output_spec,
        library_folder: &project.library_folder,
        assets: &project.assets,
        voice_settings: &project.voice.settings,
        workflow: &project.workflow,
        script_extensions: has_script_extensions.then_some(&project.script_document),
    })
    .map_err(|error| error.to_string())?;
    Ok(Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect())
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

#[cfg(test)]
#[path = "domain_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "workflow_domain_tests.rs"]
mod workflow_tests;
