use super::*;
use std::collections::{HashMap, HashSet};

#[path = "script_domain_validation.rs"]
mod script_domain_validation;

pub(super) fn validate_project(project: &CreatorProject) -> Result<(), String> {
    if project.schema_version != PROJECT_SCHEMA_VERSION {
        return Err(format!(
            "Schema project {} chưa được hỗ trợ (cần {})",
            project.schema_version, PROJECT_SCHEMA_VERSION
        ));
    }
    Uuid::parse_str(&project.id).map_err(|_| "Project id không hợp lệ".to_owned())?;
    validate_name(&project.name)?;
    validate_text("brief", &project.brief, 20_000)?;
    validate_text("script", &project.script, 120_000)?;
    script_domain_validation::validate_script_document(&project.script_document)?;
    if project.script_document.to_plain_text() != project.script {
        return Err("script phải được derive từ scriptDocument".to_owned());
    }
    let assets = validate_assets(&project.assets)?;
    if let Some(short) = &project.script_document.short {
        for source_id in &short.source_asset_ids {
            if !matches!(assets.get(source_id.as_str()), Some(asset) if asset.kind == "video") {
                return Err(format!("Short trỏ video nguồn không tồn tại: {source_id}"));
            }
        }
    }
    validate_voice_settings(&project.voice.settings)?;
    validate_hash("currentInputHash", &project.current_input_hash)?;
    if generation_input_hash(project)? != project.current_input_hash {
        return Err("currentInputHash không khớp input hiện tại".to_owned());
    }
    if let Some(plan) = &project.director_plan {
        validate_plan(
            plan,
            &assets,
            plan.generation_input_hash == project.current_input_hash,
        )?;
    }
    validate_voice_artifacts(project)?;
    validate_workflow_voice_artifacts(project)?;
    validate_library_state(&project.library)?;
    validate_exports(&project.export_records)?;
    super::workflow_domain::validate_project_workflows(project)?;
    Ok(())
}

fn validate_assets(assets: &[MediaAsset]) -> Result<HashMap<&str, &MediaAsset>, String> {
    if assets.len() > 1_000 {
        return Err("Catalog media vượt giới hạn 1.000 file".to_owned());
    }
    let mut ids = HashSet::new();
    let mut paths = HashSet::new();
    let mut by_id = HashMap::new();
    for asset in assets {
        Uuid::parse_str(&asset.id).map_err(|_| "Asset id không hợp lệ".to_owned())?;
        if !matches!(asset.kind.as_str(), "video" | "audio" | "image") {
            return Err(format!("Loại media không hợp lệ: {}", asset.kind));
        }
        validate_required_text("asset path", &asset.path, 32_767)?;
        validate_required_text("asset name", &asset.name, 512)?;
        if asset.size_bytes == 0 {
            return Err("Media phải có path, name và kích thước hợp lệ".to_owned());
        }
        if !ids.insert(asset.id.as_str()) || !paths.insert(asset.path.as_str()) {
            return Err("Catalog media chứa asset id hoặc path bị trùng".to_owned());
        }
        by_id.insert(asset.id.as_str(), asset);
    }
    Ok(by_id)
}

fn validate_voice_settings(settings: &VoiceSettings) -> Result<(), String> {
    if settings.provider != "minimax" {
        return Err("Voice provider hiện chỉ hỗ trợ minimax".to_owned());
    }
    validate_required_text("voice model", &settings.model, 120)?;
    validate_required_text("voice id", &settings.voice_id, 160)?;
    if !settings.speed.is_finite() || !(0.5..=2.0).contains(&settings.speed) {
        return Err("Voice speed phải nằm trong khoảng 0.5..=2.0".to_owned());
    }
    if !settings.volume.is_finite() || !(0.0..=10.0).contains(&settings.volume) {
        return Err("Voice volume phải nằm trong khoảng 0..=10".to_owned());
    }
    if !(-12..=12).contains(&settings.pitch) {
        return Err("Voice pitch phải nằm trong khoảng -12..=12".to_owned());
    }
    Ok(())
}

fn validate_voice_artifacts(project: &CreatorProject) -> Result<(), String> {
    if project.voice.artifacts.len() > 2_000 {
        return Err("Lịch sử voice artifacts vượt giới hạn 2.000 bản".to_owned());
    }
    let mut artifact_versions = HashSet::new();
    for artifact in &project.voice.artifacts {
        validate_required_text("voice artifact scene id", &artifact.scene_id, 100)?;
        validate_required_text("voice artifact path", &artifact.path, 32_767)?;
        validate_hash("voice artifact sha256", &artifact.sha256)?;
        validate_hash(
            "voice artifact generationInputHash",
            &artifact.generation_input_hash,
        )?;
        if !artifact_versions.insert((
            artifact.scene_id.as_str(),
            artifact.generation_input_hash.as_str(),
        )) {
            return Err(format!(
                "Voice artifact bị trùng scene và generation: {}",
                artifact.scene_id
            ));
        }
        if !artifact.duration_sec.is_finite()
            || !(0.01..=3_600.0).contains(&artifact.duration_sec)
            || artifact.generated_at_ms == 0
        {
            return Err("Voice artifact có duration hoặc thời điểm không hợp lệ".to_owned());
        }
    }
    Ok(())
}

fn validate_workflow_voice_artifacts(project: &CreatorProject) -> Result<(), String> {
    if project.voice.workflow_artifacts.len() > 2_000 {
        return Err("Lịch sử workflow voice artifacts vượt giới hạn 2.000 bản".to_owned());
    }
    let mut versions = HashSet::new();
    for artifact in &project.voice.workflow_artifacts {
        if artifact.provider != "minimax" {
            return Err("workflow voice provider không hợp lệ".to_owned());
        }
        validate_required_text("workflow voice workflow id", &artifact.workflow_id, 120)?;
        validate_required_text("workflow voice unit id", &artifact.unit_id, 200)?;
        validate_required_text("workflow voice path", &artifact.path, 32_767)?;
        validate_hash("workflow voice sha256", &artifact.sha256)?;
        validate_hash(
            "workflow voice generationInputHash",
            &artifact.generation_input_hash,
        )?;
        if !versions.insert((
            artifact.workflow_id.as_str(),
            artifact.unit_id.as_str(),
            artifact.generation_input_hash.as_str(),
        )) {
            return Err(format!(
                "Workflow voice artifact bị trùng workflow/unit/generation: {}/{}",
                artifact.workflow_id, artifact.unit_id
            ));
        }
        if !artifact.duration_sec.is_finite()
            || !(0.01..=3_600.0).contains(&artifact.duration_sec)
            || artifact.generated_at_ms == 0
        {
            return Err(
                "Workflow voice artifact có duration hoặc thời điểm không hợp lệ".to_owned(),
            );
        }
    }
    Ok(())
}

fn validate_library_state(state: &LibraryState) -> Result<(), String> {
    if state.favorite_paths.len() > 10_000 {
        return Err("Library favorites vượt giới hạn 10.000 file".to_owned());
    }
    let mut paths = HashSet::new();
    for path in &state.favorite_paths {
        validate_required_text("favorite path", path, 32_767)?;
        if !paths.insert(path.as_str()) {
            return Err("Library favorites chứa path trùng".to_owned());
        }
    }
    Ok(())
}

fn validate_exports(records: &[ExportRecord]) -> Result<(), String> {
    if records.len() > 1_000 {
        return Err("Lịch sử export vượt giới hạn 1.000 bản".to_owned());
    }
    let mut ids = HashSet::new();
    for record in records {
        Uuid::parse_str(&record.id).map_err(|_| "Export record id không hợp lệ".to_owned())?;
        if !ids.insert(record.id.as_str()) {
            return Err("Export record id bị trùng".to_owned());
        }
        validate_required_text("export path", &record.path, 32_767)?;
        validate_hash("export generationInputHash", &record.generation_input_hash)?;
        if record.exported_at_ms == 0 {
            return Err("Thời điểm export không hợp lệ".to_owned());
        }
    }
    Ok(())
}

fn validate_plan(
    plan: &DirectorPlan,
    assets: &HashMap<&str, &MediaAsset>,
    is_current: bool,
) -> Result<(), String> {
    validate_required_text("Director project title", &plan.project_title, 160)?;
    validate_required_text("Director strategy", &plan.strategy, 4_000)?;
    validate_text("Director script", &plan.script_draft, 120_000)?;
    validate_hash("Director generationInputHash", &plan.generation_input_hash)?;
    if !plan.confidence.is_finite() || !(0.0..=1.0).contains(&plan.confidence) {
        return Err("Director confidence phải nằm trong khoảng 0..=1".to_owned());
    }
    validate_text("Director clarification", &plan.clarification, 500)?;
    match plan.status {
        DirectorPlanStatus::Ready if !plan.clarification.trim().is_empty() => {
            return Err("DirectorPlan ready không được còn clarification".to_owned());
        }
        DirectorPlanStatus::Ready if plan.scenes.is_empty() => {
            return Err("DirectorPlan ready phải có ít nhất một scene".to_owned());
        }
        DirectorPlanStatus::NeedsClarification if plan.clarification.trim().is_empty() => {
            return Err("DirectorPlan needs-clarification phải có câu hỏi".to_owned());
        }
        _ => {}
    }
    if plan.scenes.len() > 120 {
        return Err("DirectorPlan vượt giới hạn 120 scene".to_owned());
    }
    let mut scene_ids = HashSet::new();
    for scene in &plan.scenes {
        validate_required_text("scene id", &scene.id, 100)?;
        validate_required_text("scene title", &scene.title, 160)?;
        validate_required_text("scene purpose", &scene.purpose, 1_000)?;
        validate_text("scene narration", &scene.narration, 8_000)?;
        validate_required_text("scene visual intent", &scene.visual_intent, 2_000)?;
        validate_text("scene edit notes", &scene.edit_notes, 2_000)?;
        if !scene_ids.insert(scene.id.as_str()) {
            return Err(format!("Scene id bị trùng: {}", scene.id));
        }
        if !scene.duration_sec.is_finite() || !(0.1..=3_600.0).contains(&scene.duration_sec) {
            return Err(format!("Thời lượng scene {} không hợp lệ", scene.id));
        }
        validate_asset_uses(scene, assets, is_current)?;
    }
    validate_source_bindings(plan, assets, is_current)?;
    Ok(())
}

fn validate_source_bindings(
    plan: &DirectorPlan,
    assets: &HashMap<&str, &MediaAsset>,
    is_current: bool,
) -> Result<(), String> {
    if plan.status != DirectorPlanStatus::Ready {
        return plan
            .source_bindings
            .is_empty()
            .then_some(())
            .ok_or_else(|| "DirectorPlan chưa ready không được có sourceBindings".to_owned());
    }
    if plan.source_bindings.is_empty() {
        return Ok(()); // Backward-load only; runtime gate requires bindings for referenced assets.
    }
    let referenced = plan
        .scenes
        .iter()
        .flat_map(|scene| {
            scene
                .asset_uses
                .iter()
                .map(|asset_use| asset_use.asset_id.as_str())
        })
        .collect::<HashSet<_>>();
    let mut bound = HashSet::new();
    for binding in &plan.source_bindings {
        validate_required_text("source binding path", &binding.canonical_path, 32_767)?;
        validate_hash("source binding sha256", &binding.sha256)?;
        if binding.size_bytes == 0 || binding.modified_at_ms == 0 {
            return Err("Source binding có size hoặc mtime không hợp lệ".to_owned());
        }
        if !bound.insert(binding.asset_id.as_str()) {
            return Err(format!(
                "Source binding asset id bị trùng: {}",
                binding.asset_id
            ));
        }
        if !referenced.contains(binding.asset_id.as_str()) {
            return Err(format!(
                "Source binding không được DirectorPlan tham chiếu: {}",
                binding.asset_id
            ));
        }
        if is_current {
            let asset = assets.get(binding.asset_id.as_str()).ok_or_else(|| {
                format!(
                    "Source binding trỏ asset không tồn tại: {}",
                    binding.asset_id
                )
            })?;
            if binding.canonical_path != asset.path || binding.size_bytes != asset.size_bytes {
                return Err(format!(
                    "Source binding không khớp catalog: {}",
                    binding.asset_id
                ));
            }
        }
    }
    if bound != referenced {
        return Err("Source bindings không phủ đúng tập media DirectorPlan dùng".to_owned());
    }
    Ok(())
}

fn validate_asset_uses(
    scene: &DirectorScene,
    assets: &HashMap<&str, &MediaAsset>,
    is_current: bool,
) -> Result<(), String> {
    if scene.asset_uses.len() > 30 {
        return Err(format!("Scene {} dùng quá 30 media", scene.id));
    }
    let mut selected = HashSet::new();
    let mut has_video = false;
    let mut has_image = false;
    for asset_use in &scene.asset_uses {
        if !selected.insert(asset_use.asset_id.as_str()) {
            return Err(format!(
                "Scene {} dùng trùng asset id: {}",
                scene.id, asset_use.asset_id
            ));
        }
        let kind = if is_current {
            Some(
                assets
                    .get(asset_use.asset_id.as_str())
                    .ok_or_else(|| {
                        format!(
                            "Scene {} dùng asset id không tồn tại: {}",
                            scene.id, asset_use.asset_id
                        )
                    })?
                    .kind
                    .as_str(),
            )
        } else {
            None
        };
        if let Some(kind) = kind {
            let role_matches = match asset_use.role {
                DirectorAssetRole::Visual => matches!(kind, "video" | "image"),
                DirectorAssetRole::Voiceover
                | DirectorAssetRole::Music
                | DirectorAssetRole::Sfx
                | DirectorAssetRole::Audio => kind == "audio",
            };
            if !role_matches {
                return Err(format!(
                    "Role {:?} không khớp loại media {} trong scene {}",
                    asset_use.role, kind, scene.id
                ));
            }
        }
        validate_asset_range(asset_use, kind, &scene.id)?;
        has_video |= asset_use.role == DirectorAssetRole::Visual && kind == Some("video");
        has_image |= asset_use.role == DirectorAssetRole::Visual && kind == Some("image");
    }
    if has_video && has_image {
        return Err(format!("Scene {} không được trộn video và image", scene.id));
    }
    Ok(())
}

fn validate_asset_range(
    asset_use: &DirectorAssetUse,
    kind: Option<&str>,
    scene_id: &str,
) -> Result<(), String> {
    if !asset_use.source_start_sec.is_finite()
        || !(0.0..=86_400.0).contains(&asset_use.source_start_sec)
        || asset_use.source_end_sec.is_some_and(|end| {
            !end.is_finite() || end <= asset_use.source_start_sec || end > 86_400.0
        })
    {
        return Err(format!("Source range không hợp lệ trong scene {scene_id}"));
    }
    if !asset_use.gain_db.is_finite() || !(-60.0..=24.0).contains(&asset_use.gain_db) {
        return Err(format!("gainDb không hợp lệ trong scene {scene_id}"));
    }
    if kind == Some("image")
        && (asset_use.source_start_sec != 0.0
            || asset_use.source_end_sec.is_some()
            || asset_use.r#loop
            || asset_use.gain_db != 0.0)
    {
        return Err(format!(
            "Image có source/audio setting không hợp lệ trong scene {scene_id}"
        ));
    }
    if asset_use.role == DirectorAssetRole::Visual && asset_use.gain_db != 0.0 {
        return Err(format!(
            "Visual không được đặt gainDb trong scene {scene_id}"
        ));
    }
    if matches!(
        asset_use.role,
        DirectorAssetRole::Voiceover | DirectorAssetRole::Sfx | DirectorAssetRole::Audio
    ) && asset_use.r#loop
    {
        return Err(format!(
            "Role audio không lặp không được bật loop trong scene {scene_id}"
        ));
    }
    Ok(())
}

pub(super) fn validate_name(name: &str) -> Result<(), String> {
    validate_required_text("Tên project", name, 120)
}

fn validate_required_text(label: &str, value: &str, max_chars: usize) -> Result<(), String> {
    if value.trim().is_empty() {
        return Err(format!("{label} không được để trống"));
    }
    validate_text(label, value, max_chars)
}

pub(super) fn validate_text(label: &str, value: &str, max_chars: usize) -> Result<(), String> {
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
