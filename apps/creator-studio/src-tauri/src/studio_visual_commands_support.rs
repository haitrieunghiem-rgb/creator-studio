use super::{
    StudioVisualBeginInput, StudioVisualRuntime, HEADER_EVIDENCE_ID, HEADER_FRAME_INDEX,
    HEADER_FRAME_PHASE, HEADER_TIMESTAMP_MS,
};
use crate::domain::{AspectRatio, DirectorPlanStatus};
use crate::source_binding_commands::verify_authoritative_sources;
use crate::store::ProjectStore;
use crate::studio_visual_evidence::{
    EvidencePhase, VisualEvidenceBegin, VisualEvidenceFrameInput, VisualEvidenceStore,
    MAX_FRAME_BYTES,
};
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::http::HeaderMap;
use tauri::ipc::InvokeBody;

pub(crate) fn snapshot_hash(snapshot: &Value) -> Result<String, String> {
    Ok(hex::encode(Sha256::digest(
        canonical_json(snapshot)?.as_bytes(),
    )))
}

pub(crate) fn canonical_json(value: &Value) -> Result<String, String> {
    match value {
        Value::Null | Value::Bool(_) | Value::Number(_) | Value::String(_) => {
            serde_json::to_string(value).map_err(|error| error.to_string())
        }
        Value::Array(items) => {
            let values = items
                .iter()
                .map(canonical_json)
                .collect::<Result<Vec<_>, _>>()?;
            Ok(format!("[{}]", values.join(",")))
        }
        Value::Object(map) => {
            let mut keys = map.keys().collect::<Vec<_>>();
            keys.sort_unstable();
            let fields = keys
                .into_iter()
                .map(|key| {
                    Ok(format!(
                        "{}:{}",
                        serde_json::to_string(key).map_err(|error| error.to_string())?,
                        canonical_json(&map[key])?
                    ))
                })
                .collect::<Result<Vec<_>, String>>()?;
            Ok(format!("{{{}}}", fields.join(",")))
        }
    }
}

pub(crate) fn authoritative_binding(
    store: &ProjectStore,
    input: StudioVisualBeginInput,
) -> Result<VisualEvidenceBegin, String> {
    let project = store
        .load(&input.project_id)
        .map_err(|error| error.to_string())?;
    if project.updated_at_ms != input.expected_revision {
        return Err(format!(
            "Project {} đã thay đổi (revision mong đợi {}, hiện tại {})",
            project.id, input.expected_revision, project.updated_at_ms
        ));
    }
    if project.current_input_hash != input.current_input_hash {
        return Err("currentInputHash không khớp project authoritative".to_owned());
    }
    let plan = project
        .director_plan
        .as_ref()
        .ok_or_else(|| "Project chưa có DirectorPlan để visual review".to_owned())?;
    if plan.status != DirectorPlanStatus::Ready
        || plan.generation_input_hash != project.current_input_hash
    {
        return Err("DirectorPlan chưa ready hoặc đã stale".to_owned());
    }
    verify_authoritative_sources(store, &project.id, project.updated_at_ms)?;
    if !input
        .studio_project_id
        .starts_with(&format!("creator-{}-", project.id))
    {
        return Err("studioProjectId không thuộc Creator project hiện tại".to_owned());
    }
    let (expected_width, expected_height) = match project.output_spec.aspect_ratio {
        AspectRatio::Portrait => (720, 1280),
        AspectRatio::Landscape => (1280, 720),
        AspectRatio::Square => (1080, 1080),
    };
    Ok(VisualEvidenceBegin {
        project_id: project.id,
        expected_revision: project.updated_at_ms,
        current_input_hash: project.current_input_hash,
        studio_project_id: input.studio_project_id,
        studio_scene_id: input.studio_scene_id,
        before_snapshot_hash: input.before_snapshot_hash,
        after_snapshot_hash: input.after_snapshot_hash,
        timestamps_ms: input.timestamps_ms,
        expected_width,
        expected_height,
    })
}

pub(super) fn revalidate_binding(
    store: &ProjectStore,
    binding: &VisualEvidenceBegin,
) -> Result<(), String> {
    let current = authoritative_binding(
        store,
        StudioVisualBeginInput {
            project_id: binding.project_id.clone(),
            expected_revision: binding.expected_revision,
            current_input_hash: binding.current_input_hash.clone(),
            studio_project_id: binding.studio_project_id.clone(),
            studio_scene_id: binding.studio_scene_id.clone(),
            before_snapshot_hash: binding.before_snapshot_hash.clone(),
            after_snapshot_hash: binding.after_snapshot_hash.clone(),
            timestamps_ms: binding.timestamps_ms.clone(),
        },
    )?;
    if current != *binding {
        return Err("Visual evidence binding không còn authoritative".to_owned());
    }
    Ok(())
}

pub(super) fn validate_review_context(
    binding: &VisualEvidenceBegin,
    context: &Value,
) -> Result<(), String> {
    let before = context
        .get("snapshotBefore")
        .ok_or_else(|| "Visual review thiếu snapshotBefore".to_owned())?;
    let after = context
        .get("snapshotAfter")
        .ok_or_else(|| "Visual review thiếu snapshotAfter".to_owned())?;
    if snapshot_hash(before)? != binding.before_snapshot_hash
        || snapshot_hash(after)? != binding.after_snapshot_hash
    {
        return Err("Snapshot before/after đã stale so với evidence binding".to_owned());
    }
    for snapshot in [before, after] {
        if snapshot.get("activeProjectId").and_then(Value::as_str)
            != Some(binding.studio_project_id.as_str())
            || snapshot.get("activeSceneId").and_then(Value::as_str)
                != Some(binding.studio_scene_id.as_str())
        {
            return Err("Snapshot project/scene không khớp evidence binding".to_owned());
        }
    }
    Ok(())
}

pub(crate) fn put_raw_frame(
    runtime: &StudioVisualRuntime,
    headers: &HeaderMap,
    body: &InvokeBody,
) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = body else {
        return Err("Visual frame body phải là raw bytes".to_owned());
    };
    if bytes.is_empty() || bytes.len() > MAX_FRAME_BYTES {
        return Err(format!(
            "Visual frame vượt raw bound {MAX_FRAME_BYTES} bytes"
        ));
    }
    let evidence_id = header(headers, HEADER_EVIDENCE_ID)?;
    let phase = match header(headers, HEADER_FRAME_PHASE)? {
        "before" => EvidencePhase::Before,
        "after" => EvidencePhase::After,
        _ => return Err("Visual frame phase không hợp lệ".to_owned()),
    };
    let index = header(headers, HEADER_FRAME_INDEX)?
        .parse::<u8>()
        .map_err(|_| "Visual frame index không hợp lệ".to_owned())?;
    let timestamp_ms = header(headers, HEADER_TIMESTAMP_MS)?
        .parse::<u64>()
        .map_err(|_| "Visual frame timestamp không hợp lệ".to_owned())?;
    runtime
        .evidence()?
        .put_frame(
            VisualEvidenceFrameInput {
                evidence_id: evidence_id.to_owned(),
                phase,
                index,
                timestamp_ms,
            },
            bytes,
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

fn header<'a>(headers: &'a HeaderMap, name: &str) -> Result<&'a str, String> {
    headers
        .get(name)
        .ok_or_else(|| format!("Thiếu raw frame header {name}"))?
        .to_str()
        .map_err(|_| format!("Raw frame header {name} không hợp lệ"))
}

pub(super) struct SessionCleanup<'a> {
    store: &'a VisualEvidenceStore,
    evidence_id: String,
    consumed: bool,
}

impl<'a> SessionCleanup<'a> {
    pub fn new(store: &'a VisualEvidenceStore, evidence_id: &str) -> Self {
        Self {
            store,
            evidence_id: evidence_id.to_owned(),
            consumed: false,
        }
    }

    pub fn mark_consumed(&mut self) {
        self.consumed = true;
    }
}

impl Drop for SessionCleanup<'_> {
    fn drop(&mut self) {
        if self.consumed {
            let _ = self.store.finish_consumed(&self.evidence_id);
        } else {
            let _ = self.store.abort_active(&self.evidence_id);
        }
    }
}
