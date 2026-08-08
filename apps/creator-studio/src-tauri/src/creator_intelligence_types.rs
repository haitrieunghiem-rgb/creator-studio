use crate::codex_cli::CodexUsage;
use crate::creator_ai_draft_store::{CreatorAiDraftProvenance, CreatorAiDraftState};
use crate::creator_ai_types::{
    clip_utf8, CodexUsageSummary, CreatorAiState, CreatorLearning, CreatorLearningKind,
    CreatorKnowledgeRevision, CreatorUsageFlow,
};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum ScriptIntelligenceOperation {
    Ideas,
    Analyze,
    Script,
}

impl ScriptIntelligenceOperation {
    pub fn usage_name(self) -> &'static str {
        match self {
            Self::Ideas => "script-ideas",
            Self::Analyze => "script-analyze",
            Self::Script => "script-draft",
        }
    }
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ScriptIntelligenceInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
    pub operation: ScriptIntelligenceOperation,
    #[serde(default)]
    pub instruction: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ScriptIdea {
    pub title: String,
    pub angle: String,
    pub hook: String,
    pub outline: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ScriptFinding {
    pub severity: String,
    pub section: String,
    pub problem: String,
    pub suggestion: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ScriptIntelligenceOutput {
    pub operation: ScriptIntelligenceOperation,
    pub summary: String,
    pub ideas: Vec<ScriptIdea>,
    pub findings: Vec<ScriptFinding>,
    pub script_draft: String,
    pub fact_checks: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptIntelligenceResult {
    pub project_id: String,
    pub knowledge_revision_id: String,
    pub source_updated_at_ms: u64,
    pub draft_id: Option<String>,
    pub output: ScriptIntelligenceOutput,
    pub usage: CodexUsage,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct KnowledgePutInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
    pub version_label: String,
    pub source_text: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreatorAiStatusInput {
    pub project_id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AutoCutBeginInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct VoiceSampleInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LearningToggleInput {
    pub project_id: String,
    pub learning_id: String,
    pub enabled: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LearningCorrectionInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
    pub knowledge_revision_id: String,
    #[serde(default)]
    pub draft_id: Option<String>,
    pub ai_draft: String,
    pub final_script: String,
    #[serde(default)]
    pub user_note: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DraftAppliedInput {
    pub project_id: String,
    pub expected_updated_at_ms: u64,
    pub draft_id: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LearningDraft {
    pub rule: String,
    pub reason: String,
    pub scope: String,
    pub kind: CreatorLearningKind,
}

#[derive(Debug, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LearningOutput {
    pub lessons: Vec<LearningDraft>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LearningCorrectionResult {
    pub lessons: Vec<LearningDraft>,
    pub usage: CodexUsage,
    pub reused: bool,
    pub status: CreatorAiStatus,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatorAiStatus {
    pub active_knowledge: Option<CreatorKnowledgeRevision>,
    pub reusable_knowledge: Option<CreatorKnowledgeRevision>,
    pub knowledge_revision_count: usize,
    pub voice_sample_count: usize,
    pub voice_profile_ready: bool,
    pub correction_count: usize,
    pub director_context_stale: bool,
    pub learnings: Vec<CreatorLearning>,
    pub usage: CodexUsageSummary,
    pub last_usage_flow: Option<CreatorUsageFlow>,
    pub knowledge_history: Vec<KnowledgeHistoryItem>,
    pub voice_sample_history: Vec<VoiceSampleHistoryItem>,
    pub correction_history: Vec<CorrectionHistoryItem>,
    pub draft_history: Vec<DraftHistoryItem>,
    pub pending_draft: Option<PendingDraft>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeHistoryItem {
    pub id: String,
    pub version_label: String,
    pub preview: String,
    pub created_at_ms: u64,
    pub active: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceSampleHistoryItem {
    pub id: String,
    pub project_id: String,
    pub preview: String,
    pub created_at_ms: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CorrectionHistoryItem {
    pub id: String,
    pub project_id: String,
    pub knowledge_revision_id: String,
    pub ai_draft_preview: String,
    pub final_script_preview: String,
    pub lesson_count: usize,
    pub created_at_ms: u64,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum DraftStage {
    Generated,
    Applied,
    Learned,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DraftHistoryItem {
    pub id: String,
    pub project_id: String,
    pub knowledge_revision_id: String,
    pub preview: String,
    pub state: DraftStage,
    pub generated_at_ms: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingDraft {
    pub id: String,
    pub project_id: String,
    pub knowledge_revision_id: String,
    pub source_updated_at_ms: u64,
    pub ai_draft: String,
    pub preview: String,
    pub state: DraftStage,
    pub generated_at_ms: u64,
    pub applied_project_updated_at_ms: Option<u64>,
    pub learned_at_ms: Option<u64>,
}

impl CreatorAiStatus {
    pub fn for_project(state: &CreatorAiState, project_id: &str) -> Self {
        let active_knowledge = state.bound_knowledge(project_id).cloned();
        let active_knowledge_id = active_knowledge.as_ref().map(|item| item.id.clone());
        let reusable_knowledge = state
            .active_knowledge()
            .filter(|latest| {
                active_knowledge.as_ref().map(|item| item.id.as_str()) != Some(latest.id.as_str())
            })
            .cloned();
        Self {
            active_knowledge,
            reusable_knowledge,
            knowledge_revision_count: state.knowledge_revisions.len(),
            voice_sample_count: state.voice_samples.len(),
            voice_profile_ready: state.voice_samples.len() >= 5,
            correction_count: state.corrections.len(),
            director_context_stale: state
                .project_knowledge_bindings
                .iter()
                .find(|binding| binding.project_id == project_id)
                .is_some_and(|binding| {
                    binding.last_director_knowledge_revision_id.as_deref()
                        != Some(binding.knowledge_revision_id.as_str())
                }),
            learnings: state.learnings.clone(),
            usage: state.usage.clone(),
            last_usage_flow: state
                .last_usage_flow
                .as_ref()
                .filter(|flow| flow.project_id == project_id)
                .cloned(),
            knowledge_history: state
                .knowledge_revisions
                .iter()
                .rev()
                .map(|item| KnowledgeHistoryItem {
                    id: item.id.clone(),
                    version_label: item.version_label.clone(),
                    preview: preview(&item.source_text),
                    created_at_ms: item.created_at_ms,
                    active: active_knowledge_id.as_deref() == Some(item.id.as_str()),
                })
                .collect(),
            voice_sample_history: state
                .voice_samples
                .iter()
                .rev()
                .map(|item| VoiceSampleHistoryItem {
                    id: item.id.clone(),
                    project_id: item.project_id.clone(),
                    preview: preview(&item.text),
                    created_at_ms: item.created_at_ms,
                })
                .collect(),
            correction_history: state
                .corrections
                .iter()
                .rev()
                .map(|item| CorrectionHistoryItem {
                    id: item.id.clone(),
                    project_id: item.project_id.clone(),
                    knowledge_revision_id: item.knowledge_revision_id.clone(),
                    ai_draft_preview: preview(&item.ai_draft),
                    final_script_preview: preview(&item.final_script),
                    lesson_count: state
                        .learnings
                        .iter()
                        .filter(|learning| {
                            learning.source_correction_id.as_deref() == Some(item.id.as_str())
                        })
                        .count(),
                    created_at_ms: item.created_at_ms,
                })
                .collect(),
            draft_history: Vec::new(),
            pending_draft: None,
        }
    }

    pub fn with_drafts(mut self, drafts: &CreatorAiDraftState, project_id: &str) -> Self {
        self.draft_history = drafts
            .drafts
            .iter()
            .rev()
            .map(DraftHistoryItem::from)
            .collect();
        self.pending_draft = drafts
            .pending_for_project(project_id)
            .map(PendingDraft::from);
        self
    }
}

impl From<&CreatorAiDraftProvenance> for DraftHistoryItem {
    fn from(draft: &CreatorAiDraftProvenance) -> Self {
        Self {
            id: draft.id.clone(),
            project_id: draft.project_id.clone(),
            knowledge_revision_id: draft.knowledge_revision_id.clone(),
            preview: preview(&draft.ai_draft),
            state: draft_stage(draft),
            generated_at_ms: draft.generated_at_ms,
        }
    }
}

impl From<&CreatorAiDraftProvenance> for PendingDraft {
    fn from(draft: &CreatorAiDraftProvenance) -> Self {
        Self {
            id: draft.id.clone(),
            project_id: draft.project_id.clone(),
            knowledge_revision_id: draft.knowledge_revision_id.clone(),
            source_updated_at_ms: draft.source_updated_at_ms,
            ai_draft: draft.ai_draft.clone(),
            preview: preview(&draft.ai_draft),
            state: draft_stage(draft),
            generated_at_ms: draft.generated_at_ms,
            applied_project_updated_at_ms: draft.applied_project_updated_at_ms,
            learned_at_ms: draft.learned_at_ms,
        }
    }
}

fn draft_stage(draft: &CreatorAiDraftProvenance) -> DraftStage {
    if draft.learned_at_ms.is_some() {
        DraftStage::Learned
    } else if draft.applied_project_updated_at_ms.is_some() {
        DraftStage::Applied
    } else {
        DraftStage::Generated
    }
}

fn preview(value: &str) -> String {
    let (mut clipped, truncated) = clip_utf8(value.trim(), 320);
    if truncated {
        clipped.push('…');
    }
    clipped
}
