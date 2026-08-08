use super::{append_tts_result, commit_tts_result, prepare_tts_project, TtsProjectPreparation};
#[path = "test_support.rs"]
mod test_support;
use crate::domain::{
    CreateProjectInput, CreatorProject, DirectorPlan, DirectorPlanStatus, DirectorScene,
    VoiceArtifact,
};
use crate::store::ProjectStore;
use crate::tts_cache::{cache_key_for_request, TtsCache};
use crate::tts_job_types::{TtsJobResult, TtsSceneArtifact};
use crate::tts_minimax::{MiniMaxAudio, MiniMaxSettings, MiniMaxTtsRequest};
use crate::tts_narration::normalize_narration_for_minimax;
use std::path::Path;
use test_support::TestDir;

fn root(label: &str) -> TestDir {
    TestDir::new(&format!("creator-tts-project-{label}"))
}

fn ready_project() -> CreatorProject {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Video TTS".to_owned(),
        brief: "AI Director tạo lời đọc tự động".to_owned(),
    })
    .expect("project fixture");
    project.director_plan = Some(DirectorPlan {
        status: DirectorPlanStatus::Ready,
        project_title: "Video TTS".to_owned(),
        strategy: "Đi thẳng vào nội dung".to_owned(),
        production_recipe: Default::default(),
        script_draft: "Có 3 phần. Bắt đầu!".to_owned(),
        scenes: vec![DirectorScene {
            id: "scene-1".to_owned(),
            title: "Mở đầu".to_owned(),
            purpose: "Giới thiệu".to_owned(),
            narration: "Có 3 phần. Bắt đầu!".to_owned(),
            visual_intent: "Dùng cảnh mở đầu".to_owned(),
            asset_uses: Vec::new(),
            duration_sec: 4.0,
            edit_notes: String::new(),
        }],
        confidence: 0.9,
        clarification: String::new(),
        generation_input_hash: project.current_input_hash.clone(),
        source_bindings: Vec::new(),
    });
    project.validate().expect("valid ready fixture");
    project
}

fn create_saved_project(store: &ProjectStore) -> CreatorProject {
    store.save(ready_project()).expect("saved ready project")
}

fn cached_result(project: &CreatorProject, project_dir: &Path, marker: u8) -> TtsJobResult {
    let narration = normalize_narration_for_minimax(
        &project.director_plan.as_ref().unwrap().scenes[0].narration,
    );
    cached_result_for_narration(project, project_dir, marker, narration)
}

fn explicit_pause_cached_result(
    project: &CreatorProject,
    project_dir: &Path,
    marker: u8,
) -> TtsJobResult {
    cached_result_for_narration(
        project,
        project_dir,
        marker,
        "Có ba phần<#0.15#> Bắt đầu!".to_owned(),
    )
}

fn cached_result_for_narration(
    project: &CreatorProject,
    project_dir: &Path,
    marker: u8,
    narration: String,
) -> TtsJobResult {
    let request = MiniMaxTtsRequest::new(narration, MiniMaxSettings::default()).unwrap();
    let key = cache_key_for_request(&request).unwrap();
    let cached = TtsCache::open(project_dir)
        .unwrap()
        .store(
            &key,
            &MiniMaxAudio {
                bytes: vec![b'I', b'D', b'3', 4, 0, 0, 0, 0, 0, marker],
                duration_ms: 2_400,
                mime: "audio/mpeg",
                trace_id: None,
            },
        )
        .unwrap();
    TtsJobResult {
        artifacts: vec![TtsSceneArtifact {
            scene_id: "scene-1".to_owned(),
            path: cached.path.to_string_lossy().into_owned(),
            duration_sec: 2.4,
            sha256: cached.sha256,
            generation_input_hash: project.current_input_hash.clone(),
        }],
    }
}

#[test]
fn ready_current_plan_builds_authoritative_job_input() {
    let project = ready_project();
    let project_dir = root("prepare");

    let preparation = prepare_tts_project(&project, &project_dir).expect("prepare job");
    let TtsProjectPreparation::Generate(input) = preparation else {
        panic!("missing artifacts must generate");
    };
    assert_eq!(input.project_id, project.id);
    assert_eq!(
        input.expected_generation_input_hash,
        project.current_input_hash
    );
    assert_eq!(input.scenes[0].narration, "Có 3 phần. Bắt đầu!");
}

#[test]
fn complete_verified_current_artifacts_make_rerun_a_noop() {
    let mut project = ready_project();
    let project_dir = root("complete");
    let result = cached_result(&project, &project_dir, 1);
    project = append_tts_result(project, &project_dir, &result, 100).expect("append");

    let preparation = prepare_tts_project(&project, &project_dir).expect("prepare complete");
    let TtsProjectPreparation::Complete { artifact_paths } = preparation else {
        panic!("verified current artifacts must be reused");
    };
    assert_eq!(artifact_paths.len(), 1);
}

#[test]
fn explicit_pause_artifact_does_not_bypass_current_request_cache() {
    let mut project = ready_project();
    let project_dir = root("legacy-pause-policy");
    let result = explicit_pause_cached_result(&project, &project_dir, 9);
    let legacy = &result.artifacts[0];
    project.voice.artifacts.push(VoiceArtifact {
        scene_id: legacy.scene_id.clone(),
        path: legacy.path.clone(),
        duration_sec: legacy.duration_sec,
        sha256: legacy.sha256.clone(),
        generation_input_hash: legacy.generation_input_hash.clone(),
        generated_at_ms: 100,
    });
    let legacy_path = legacy.path.clone();

    let preparation = prepare_tts_project(&project, &project_dir).expect("prepare current policy");
    assert!(matches!(preparation, TtsProjectPreparation::Generate(_)));

    let current = cached_result(&project, &project_dir, 10);
    let updated = append_tts_result(project, &project_dir, &current, 200)
        .expect("replace legacy pointer with current request");
    assert_eq!(updated.voice.artifacts.len(), 1);
    assert_eq!(updated.voice.artifacts[0].path, current.artifacts[0].path);
    assert!(Path::new(&legacy_path).is_file());
}

#[test]
fn append_preserves_history_and_never_duplicates_current_pair() {
    let mut project = ready_project();
    project.voice.artifacts.push(VoiceArtifact {
        scene_id: "scene-1".to_owned(),
        path: "C:\\historic\\voice.mp3".to_owned(),
        duration_sec: 2.0,
        sha256: "b".repeat(64),
        generation_input_hash: "c".repeat(64),
        generated_at_ms: 50,
    });
    let project_dir = root("append");
    let result = cached_result(&project, &project_dir, 2);

    let once = append_tts_result(project, &project_dir, &result, 100).expect("first append");
    let twice = append_tts_result(once, &project_dir, &result, 200).expect("idempotent append");

    assert_eq!(twice.voice.artifacts.len(), 2);
    assert_eq!(
        twice.voice.artifacts[0].generation_input_hash,
        "c".repeat(64)
    );
    assert_eq!(twice.voice.artifacts[1].generated_at_ms, 100);
}

#[test]
fn conflicting_existing_scene_generation_pair_is_rejected() {
    let mut project = ready_project();
    let project_dir = root("conflicting-pair");
    let result = cached_result(&project, &project_dir, 3);
    project.voice.artifacts.push(VoiceArtifact {
        scene_id: "scene-1".to_owned(),
        path: result.artifacts[0].path.clone(),
        duration_sec: 1.0,
        sha256: result.artifacts[0].sha256.clone(),
        generation_input_hash: project.current_input_hash.clone(),
        generated_at_ms: 50,
    });

    let error = append_tts_result(project, &project_dir, &result, 100)
        .expect_err("same pair with different metadata must not overwrite");
    assert!(error.contains("xung đột"));
}

#[test]
fn stale_plan_is_rejected_before_generation() {
    let mut project = ready_project();
    project
        .director_plan
        .as_mut()
        .unwrap()
        .generation_input_hash = "d".repeat(64);
    let project_dir = root("stale");

    let error = prepare_tts_project(&project, &project_dir).expect_err("stale plan");
    assert!(error.contains("không còn khớp"));
}

#[test]
fn cas_conflict_keeps_new_cache_but_does_not_mutate_project() {
    let projects_root = root("cas");
    let store = ProjectStore::new(projects_root.to_path_buf());
    let first = create_saved_project(&store);
    let project_dir = store.project_dir(&first.id).unwrap();
    let result = cached_result(&first, &project_dir, 4);
    let mut concurrent = first.clone();
    concurrent.brief = "Brief đã đổi trong lúc MiniMax đang chạy".to_owned();
    concurrent.stamp_current_input_hash().unwrap();
    let latest = store.save(concurrent).expect("concurrent save");

    let error = commit_tts_result(&store, &first.id, first.updated_at_ms, &result)
        .expect_err("stale revision must conflict");

    assert!(error.contains("đã thay đổi"));
    assert!(Path::new(&result.artifacts[0].path).is_file());
    assert!(store.load(&first.id).unwrap().voice.artifacts.is_empty());
    assert_eq!(
        store.load(&first.id).unwrap().updated_at_ms,
        latest.updated_at_ms
    );
}
