use super::{CreatorProject, DirectorSourceBinding};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

const MAX_WORKFLOW_STEPS: usize = 64;
const MAX_WORKFLOW_RUNS: usize = 100;
const MAX_DEFINITION_BYTES: usize = 1_048_576;
const MAX_CONFIG_BYTES: usize = 65_536;
const MAX_INPUT_BYTES: usize = 262_144;
const MAX_OUTPUT_BYTES: usize = 1_048_576;
const MAX_DIAGNOSTICS: usize = 100;

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioWorkflowStep {
    pub id: String,
    pub capability: String,
    #[serde(default = "empty_object")]
    pub config: Value,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioWorkflowDefinition {
    pub id: String,
    pub version: u32,
    pub name: String,
    pub steps: Vec<StudioWorkflowStep>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioWorkflowSelection {
    pub definition: StudioWorkflowDefinition,
    #[serde(default = "empty_object")]
    pub inputs: Value,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum StudioWorkflowRunStatus {
    Ready,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioWorkflowOutput {
    pub kind: String,
    pub payload: Value,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudioWorkflowRunArtifact {
    pub id: String,
    pub workflow: StudioWorkflowSelection,
    pub input_hash: String,
    pub status: StudioWorkflowRunStatus,
    pub source_bindings: Vec<DirectorSourceBinding>,
    pub output: StudioWorkflowOutput,
    #[serde(default)]
    pub diagnostics: Vec<String>,
    pub created_at_ms: u64,
}

pub(super) fn validate_project_workflows(project: &CreatorProject) -> Result<(), String> {
    if let Some(selection) = &project.workflow {
        validate_selection(selection)?;
    }
    if project.workflow_runs.len() > MAX_WORKFLOW_RUNS {
        return Err(format!(
            "Lịch sử workflow vượt giới hạn {MAX_WORKFLOW_RUNS} bản"
        ));
    }
    let catalog = project
        .assets
        .iter()
        .map(|asset| (asset.id.as_str(), asset))
        .collect::<HashMap<_, _>>();
    let mut run_ids = HashSet::new();
    for run in &project.workflow_runs {
        Uuid::parse_str(&run.id).map_err(|_| "Workflow run id không hợp lệ".to_owned())?;
        if !run_ids.insert(run.id.as_str()) {
            return Err("Workflow run id bị trùng".to_owned());
        }
        validate_selection(&run.workflow)?;
        validate_hash("Workflow inputHash", &run.input_hash)?;
        validate_output(&run.output)?;
        validate_diagnostics(&run.diagnostics)?;
        validate_bindings(&run.source_bindings)?;
        if run.created_at_ms == 0 {
            return Err("Thời điểm workflow run không hợp lệ".to_owned());
        }
        if run.input_hash == project.current_input_hash {
            if project.workflow.as_ref() != Some(&run.workflow) {
                return Err("Workflow run hiện tại không khớp workflow đã chọn".to_owned());
            }
            for binding in &run.source_bindings {
                let asset = catalog.get(binding.asset_id.as_str()).ok_or_else(|| {
                    format!(
                        "Workflow source binding trỏ asset không tồn tại: {}",
                        binding.asset_id
                    )
                })?;
                if binding.canonical_path != asset.path || binding.size_bytes != asset.size_bytes {
                    return Err(format!(
                        "Workflow source binding không khớp catalog: {}",
                        binding.asset_id
                    ));
                }
            }
        }
    }
    Ok(())
}

pub(crate) fn validate_selection(selection: &StudioWorkflowSelection) -> Result<(), String> {
    let definition = &selection.definition;
    validate_identifier("Workflow id", &definition.id, 120)?;
    if definition.version == 0 {
        return Err("Workflow version phải lớn hơn 0".to_owned());
    }
    validate_required_text("Workflow name", &definition.name, 160)?;
    if definition.steps.is_empty() || definition.steps.len() > MAX_WORKFLOW_STEPS {
        return Err(format!("Workflow phải có 1..={MAX_WORKFLOW_STEPS} bước"));
    }
    if serialized_len(definition)? > MAX_DEFINITION_BYTES {
        return Err("Workflow definition vượt giới hạn 1 MiB".to_owned());
    }
    let mut step_ids = HashSet::new();
    for step in &definition.steps {
        validate_identifier("Workflow step id", &step.id, 120)?;
        if !step_ids.insert(step.id.as_str()) {
            return Err(format!("Workflow trùng step id: {}", step.id));
        }
        validate_identifier("Workflow capability", &step.capability, 160)?;
        validate_json_object("Workflow step config", &step.config, MAX_CONFIG_BYTES)?;
    }
    validate_json_object("Workflow inputs", &selection.inputs, MAX_INPUT_BYTES)
}

pub(crate) fn validate_output(output: &StudioWorkflowOutput) -> Result<(), String> {
    validate_identifier("Workflow output kind", &output.kind, 120)?;
    validate_json_object("Workflow output payload", &output.payload, MAX_OUTPUT_BYTES)
}

pub(crate) fn validate_diagnostics(diagnostics: &[String]) -> Result<(), String> {
    if diagnostics.len() > MAX_DIAGNOSTICS {
        return Err(format!(
            "Workflow diagnostics vượt giới hạn {MAX_DIAGNOSTICS} dòng"
        ));
    }
    for diagnostic in diagnostics {
        if diagnostic.chars().count() > 2_000 {
            return Err("Workflow diagnostic vượt giới hạn 2.000 ký tự".to_owned());
        }
    }
    Ok(())
}

fn validate_bindings(bindings: &[DirectorSourceBinding]) -> Result<(), String> {
    if bindings.len() > 1_000 {
        return Err("Workflow source bindings vượt giới hạn 1.000 file".to_owned());
    }
    let mut ids = HashSet::new();
    for binding in bindings {
        Uuid::parse_str(&binding.asset_id)
            .map_err(|_| "Workflow source binding asset id không hợp lệ".to_owned())?;
        if !ids.insert(binding.asset_id.as_str()) {
            return Err("Workflow source binding asset id bị trùng".to_owned());
        }
        validate_required_text(
            "Workflow source binding path",
            &binding.canonical_path,
            32_767,
        )?;
        validate_hash("Workflow source binding sha256", &binding.sha256)?;
        if binding.size_bytes == 0 || binding.modified_at_ms == 0 {
            return Err("Workflow source binding có size hoặc mtime không hợp lệ".to_owned());
        }
    }
    Ok(())
}

fn validate_json_object(label: &str, value: &Value, max_bytes: usize) -> Result<(), String> {
    if !value.is_object() {
        return Err(format!("{label} phải là JSON object"));
    }
    if serialized_len(value)? > max_bytes {
        return Err(format!("{label} vượt giới hạn {max_bytes} byte"));
    }
    Ok(())
}

fn serialized_len(value: &impl Serialize) -> Result<usize, String> {
    serde_json::to_vec(value)
        .map(|bytes| bytes.len())
        .map_err(|error| format!("Không serialize được workflow: {error}"))
}

fn validate_identifier(label: &str, value: &str, max_chars: usize) -> Result<(), String> {
    validate_required_text(label, value, max_chars)?;
    if !value
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || matches!(character, '.' | '_' | '-'))
    {
        return Err(format!(
            "{label} chỉ được dùng chữ ASCII, số, `.`, `_`, `-`"
        ));
    }
    Ok(())
}

fn validate_required_text(label: &str, value: &str, max_chars: usize) -> Result<(), String> {
    if value.trim().is_empty() {
        return Err(format!("{label} không được để trống"));
    }
    if value.chars().count() > max_chars {
        return Err(format!("{label} vượt giới hạn {max_chars} ký tự"));
    }
    Ok(())
}

fn validate_hash(label: &str, value: &str) -> Result<(), String> {
    if value.len() != 64 || !value.chars().all(|character| character.is_ascii_hexdigit()) {
        return Err(format!("{label} phải là SHA-256 hex"));
    }
    Ok(())
}

fn empty_object() -> Value {
    Value::Object(Map::new())
}
