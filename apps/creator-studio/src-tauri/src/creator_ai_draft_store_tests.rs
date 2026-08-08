use crate::creator_ai_draft_store::CreatorAiDraftStore;

#[test]
fn draft_provenance_is_durable_and_does_not_touch_the_existing_ai_sidecar() {
    let temp = tempfile::tempdir().expect("tempdir");
    let ai_root = temp.path().join("ai");
    std::fs::create_dir_all(&ai_root).expect("ai root");
    let legacy_path = ai_root.join("creator-ai.v1.json");
    let legacy_bytes = br#"{"schemaVersion":1,"sentinel":"unchanged"}"#;
    std::fs::write(&legacy_path, legacy_bytes).expect("legacy fixture");
    let store = CreatorAiDraftStore::new(temp.path().to_path_buf());

    let generated = store
        .record_generated(
            "project-1",
            "revision-1",
            41,
            "Kịch bản nguồn",
            "Bản AI đầu tiên",
        )
        .expect("generated");
    let retry = store
        .record_generated(
            "project-1",
            "revision-1",
            41,
            "Kịch bản nguồn",
            "Bản AI đầu tiên",
        )
        .expect("idempotent retry");
    assert_eq!(generated.id, retry.id);

    store
        .mark_applied(&generated.id, "project-1", 42)
        .expect("applied");
    let reopened = CreatorAiDraftStore::new(temp.path().to_path_buf());
    let reopened_state = reopened.load().expect("reload");
    let pending = reopened_state
        .pending_for_project("project-1")
        .expect("pending");
    assert_eq!(pending.id, generated.id);
    assert_eq!(pending.applied_project_updated_at_ms, Some(42));
    assert_eq!(pending.ai_draft, "Bản AI đầu tiên");

    reopened
        .mark_learned(&generated.id, "project-1")
        .expect("learned");
    assert!(reopened
        .load()
        .expect("learned reload")
        .pending_for_project("project-1")
        .is_none());
    assert_eq!(
        std::fs::read(legacy_path).expect("legacy read"),
        legacy_bytes
    );
    assert!(ai_root.join("creator-ai-drafts.v1.json").is_file());
}

#[test]
fn learning_the_latest_draft_does_not_resurface_an_older_unapplied_draft() {
    let temp = tempfile::tempdir().expect("tempdir");
    let store = CreatorAiDraftStore::new(temp.path().to_path_buf());
    store
        .record_generated("project-1", "revision-1", 40, "Nguồn 1", "Bản cũ")
        .expect("older");
    let latest = store
        .record_generated("project-1", "revision-1", 41, "Nguồn 2", "Bản mới")
        .expect("latest");
    store
        .mark_applied(&latest.id, "project-1", 42)
        .expect("applied");
    store
        .mark_learned(&latest.id, "project-1")
        .expect("learned");

    let state = store.load().expect("state");
    assert_eq!(state.drafts.len(), 2);
    assert!(state.pending_for_project("project-1").is_none());
}
