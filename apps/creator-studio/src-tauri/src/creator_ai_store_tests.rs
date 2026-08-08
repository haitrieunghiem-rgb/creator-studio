use crate::codex_cli::CodexUsage;
use crate::creator_ai_draft_store::CreatorAiDraftStore;
use crate::creator_ai_store::CreatorAiStore;
use crate::creator_ai_types::{
    CreatorAiState, CreatorAiStoreError, CreatorLearningKind, CreatorUsageFlowStatus,
};
use crate::creator_intelligence_types::CreatorAiStatus;

#[test]
fn knowledge_revisions_are_idempotent_and_preserve_history() {
    let temp = tempfile::tempdir().expect("tempdir");
    let store = CreatorAiStore::new(temp.path().to_path_buf());

    let first = store
        .put_knowledge("project-1", "OB54", "Nhân vật A được cân bằng.")
        .expect("first revision");
    let retry = store
        .put_knowledge("project-1", "OB54", "Nhân vật A được cân bằng.")
        .expect("idempotent retry");
    let changed = store
        .put_knowledge("project-1", "OB54", "Nhân vật A được cân bằng lần hai.")
        .expect("changed revision");

    assert_eq!(first.active_knowledge_id, retry.active_knowledge_id);
    assert_eq!(retry.knowledge_revisions.len(), 1);
    assert_eq!(changed.knowledge_revisions.len(), 2);
    assert_eq!(
        changed.active_knowledge().expect("active").source_text,
        "Nhân vật A được cân bằng lần hai."
    );
    assert_eq!(
        changed
            .bound_knowledge("project-1")
            .expect("project binding")
            .source_text,
        "Nhân vật A được cân bằng lần hai."
    );
    assert!(matches!(
        changed.prompt_context("project-2"),
        Err(CreatorAiStoreError::MissingKnowledge)
    ));
    let reusable = CreatorAiStatus::for_project(&changed, "project-2");
    assert!(reusable.active_knowledge.is_none());
    assert_eq!(
        reusable
            .reusable_knowledge
            .as_ref()
            .map(|item| item.id.as_str()),
        changed.active_knowledge_id.as_deref()
    );
    let reused = store
        .put_knowledge("project-2", "OB54", "Nhân vật A được cân bằng lần hai.")
        .expect("reuse latest revision");
    let reused_status = CreatorAiStatus::for_project(&reused, "project-2");
    assert_eq!(
        reused_status
            .active_knowledge
            .as_ref()
            .map(|item| item.id.as_str()),
        changed.active_knowledge_id.as_deref()
    );
    assert!(reused_status.reusable_knowledge.is_none());
    assert!(CreatorAiStatus::for_project(&changed, "project-1").director_context_stale);
    let changed_revision_id = changed
        .active_knowledge_id
        .as_deref()
        .expect("changed revision");
    let marked = store
        .mark_director_context_used("project-1", changed_revision_id)
        .expect("mark Director context");
    assert!(!CreatorAiStatus::for_project(&marked, "project-1").director_context_stale);
    let newer = store
        .put_knowledge("project-1", "OB55", "Version mới hơn.")
        .expect("new version");
    assert!(CreatorAiStatus::for_project(&newer, "project-1").director_context_stale);
    let race_error = store
        .mark_director_context_used("project-1", changed_revision_id)
        .expect_err("old Director context must not mark a newer revision");
    assert!(race_error.to_string().contains("đã đổi"));
    assert!(
        CreatorAiStatus::for_project(&store.load().expect("after race"), "project-1")
            .director_context_stale
    );
    assert_eq!(store.load().expect("reload").knowledge_revisions.len(), 3);
}

#[test]
fn knowledge_revision_limit_rejects_new_content_without_dropping_history() {
    let temp = tempfile::tempdir().expect("tempdir");
    let store = CreatorAiStore::new(temp.path().to_path_buf());
    for index in 0..100 {
        store
            .put_knowledge(
                "project-1",
                &format!("OB{index}"),
                &format!("Patch {index}"),
            )
            .expect("revision within limit");
    }

    let error = store
        .put_knowledge("project-1", "OB-overflow", "Patch overflow")
        .expect_err("revision above limit must fail");
    assert!(error.to_string().contains("giới hạn 100"));
    assert_eq!(
        store
            .load()
            .expect("history preserved")
            .knowledge_revisions
            .len(),
        100
    );
}

#[test]
fn prompt_context_uses_five_real_samples_and_only_enabled_lessons() {
    let temp = tempfile::tempdir().expect("tempdir");
    let store = CreatorAiStore::new(temp.path().to_path_buf());
    let knowledge = store
        .put_knowledge("project-1", "OB54", "Thay đổi cân bằng mới nhất.")
        .expect("knowledge");
    for index in 1..=5 {
        store
            .add_voice_sample(
                &format!("project-{index}"),
                &format!("Mẫu kịch bản tiếng Việt số {index}."),
            )
            .expect("voice sample");
    }
    let active = store
        .record_correction(
            "project-1",
            knowledge
                .active_knowledge_id
                .as_deref()
                .expect("active revision"),
            "Mở đầu chung chung.",
            "Mở bằng thay đổi quan trọng.",
            "Ưu tiên hook cụ thể.",
            &[(
                "Mở bằng xung đột cụ thể.".to_owned(),
                "Bản cũ vào đề chậm.".to_owned(),
                "hook".to_owned(),
                CreatorLearningKind::Editorial,
            )],
        )
        .expect("learning");
    let learning_id = active.learnings[0].id.clone();

    let context = active.prompt_context("project-1").expect("prompt context");
    assert!(context.contains("OB54"));
    assert!(context.contains("Mẫu kịch bản tiếng Việt số 5"));
    assert!(context.contains("Mở bằng xung đột cụ thể"));

    let disabled = store
        .set_learning_enabled(&learning_id, false)
        .expect("disable lesson");
    let context = disabled
        .prompt_context("project-1")
        .expect("prompt context");
    assert!(!context.contains("Mở bằng xung đột cụ thể"));
    assert!(disabled.learnings.iter().any(|item| item.id == learning_id));
    assert_eq!(disabled.corrections.len(), 1);
}

#[test]
fn correction_keeps_evidence_and_is_idempotent() {
    let temp = tempfile::tempdir().expect("tempdir");
    let store = CreatorAiStore::new(temp.path().to_path_buf());
    let knowledge = store
        .put_knowledge("project-1", "OB54", "Thay đổi cân bằng mới nhất.")
        .expect("knowledge");
    let revision_id = knowledge.active_knowledge_id.expect("active revision");
    let lessons = [(
        "Nêu thay đổi ngay câu đầu.".to_owned(),
        "Bản sửa bỏ phần dẫn nhập.".to_owned(),
        "hook".to_owned(),
        CreatorLearningKind::Editorial,
    )];
    let max_note = "n".repeat(20_000);

    store
        .record_correction(
            "project-1",
            &revision_id,
            "Hôm nay mình sẽ nói về bản cập nhật.",
            "OB54 đổi điểm quan trọng này.",
            &max_note,
            &lessons,
        )
        .expect("first correction");
    let retried = store
        .record_correction(
            "project-1",
            &revision_id,
            "Hôm nay mình sẽ nói về bản cập nhật.",
            "OB54 đổi điểm quan trọng này.",
            "Retry không được nhân đôi.",
            &lessons,
        )
        .expect("idempotent retry");
    let note_error = store
        .record_correction(
            "project-1",
            &revision_id,
            "Bản AI khác.",
            "Bản sửa khác.",
            &"n".repeat(20_001),
            &lessons,
        )
        .expect_err("note above shared instruction limit must fail");

    assert_eq!(retried.corrections.len(), 1);
    assert!(note_error.to_string().contains("20000"));
    assert_eq!(retried.learnings.len(), 1);
    assert_eq!(retried.voice_samples.len(), 1);
    assert_eq!(retried.corrections[0].knowledge_revision_id, revision_id);
    assert_eq!(
        retried.learnings[0].source_correction_id.as_deref(),
        Some(retried.corrections[0].id.as_str())
    );
    assert!(store
        .find_correction(
            "project-1",
            &revision_id,
            "Hôm nay mình sẽ nói về bản cập nhật.",
            "OB54 đổi điểm quan trọng này.",
        )
        .expect("find correction")
        .is_some());
}

#[test]
fn editorial_learning_survives_version_change_but_version_fact_does_not() {
    let temp = tempfile::tempdir().expect("tempdir");
    let store = CreatorAiStore::new(temp.path().to_path_buf());
    let knowledge = store
        .put_knowledge("project-1", "OB54", "Fact OB54.")
        .expect("knowledge");
    store
        .record_correction(
            "project-1",
            knowledge.active_knowledge_id.as_deref().expect("revision"),
            "Bản AI dài dòng.",
            "Bản sửa vào thẳng ý.",
            "Tách style khỏi fact.",
            &[
                (
                    "Mở thẳng vào xung đột.".to_owned(),
                    "Bản sửa gọn hơn.".to_owned(),
                    "hook".to_owned(),
                    CreatorLearningKind::Editorial,
                ),
                (
                    "Nhắc đúng cân bằng OB54.".to_owned(),
                    "Fact chỉ thuộc OB54.".to_owned(),
                    "fact".to_owned(),
                    CreatorLearningKind::VersionFact,
                ),
            ],
        )
        .expect("correction");
    let next = store
        .put_knowledge("project-1", "OB55", "Fact OB55.")
        .expect("new version");

    let context = next.prompt_context("project-1").expect("context");
    assert!(context.contains("Mở thẳng vào xung đột"));
    assert!(!context.contains("Nhắc đúng cân bằng OB54"));
}

#[test]
fn usage_total_does_not_count_cached_or_reasoning_twice() {
    let temp = tempfile::tempdir().expect("tempdir");
    let store = CreatorAiStore::new(temp.path().to_path_buf());
    let state = store
        .record_usage(
            "script-ideas",
            Some("project-1"),
            CodexUsage {
                input_tokens: 1_000,
                cached_input_tokens: 600,
                output_tokens: 80,
                reasoning_output_tokens: 20,
            },
        )
        .expect("usage");

    assert_eq!(state.usage.run_count, 1);
    assert_eq!(state.usage.input_tokens, 1_000);
    assert_eq!(state.usage.cached_input_tokens, 600);
    assert_eq!(state.usage.output_tokens, 80);
    assert_eq!(state.usage.reasoning_output_tokens, 20);
    assert_eq!(state.usage.total_tokens, 1_080);
    let restored = store.load().expect("reload persisted usage");
    assert_eq!(restored.usage.last_run, state.usage.last_run);
}

#[test]
fn auto_cut_flow_aggregates_director_and_temporal_tokens_exactly() {
    let temp = tempfile::tempdir().expect("tempdir");
    let store = CreatorAiStore::new(temp.path().to_path_buf());
    store.begin_auto_cut("project-1").expect("begin flow");
    store
        .record_usage(
            "director",
            Some("project-1"),
            CodexUsage {
                input_tokens: 100,
                cached_input_tokens: 30,
                output_tokens: 20,
                reasoning_output_tokens: 10,
            },
        )
        .expect("director usage");
    let state = store
        .record_usage(
            "temporal-refine",
            Some("project-1"),
            CodexUsage {
                input_tokens: 200,
                cached_input_tokens: 50,
                output_tokens: 30,
                reasoning_output_tokens: 15,
            },
        )
        .expect("temporal usage");

    let flow = state.last_usage_flow.as_ref().expect("auto-cut flow");
    assert_eq!(flow.status, CreatorUsageFlowStatus::HasUsage);
    assert_eq!(flow.run_count, 2);
    assert_eq!(flow.usage.input_tokens, 300);
    assert_eq!(flow.usage.output_tokens, 50);
    assert_eq!(flow.usage.total_tokens(), 350);
}

#[test]
fn load_recovers_from_valid_next_copy_when_canonical_is_corrupt() {
    let temp = tempfile::tempdir().expect("tempdir");
    let store = CreatorAiStore::new(temp.path().to_path_buf());
    store
        .put_knowledge("project-1", "OB54", "Thay đổi cân bằng mới nhất.")
        .expect("knowledge");
    std::fs::write(
        temp.path().join("ai/creator-ai.v1.json"),
        b"{not valid json",
    )
    .expect("corrupt canonical fixture");

    let recovered = store.load().expect("recover next copy");

    assert_eq!(
        recovered
            .bound_knowledge("project-1")
            .expect("bound knowledge")
            .version_label,
        "OB54"
    );
}

#[test]
fn state_without_correction_fields_remains_readable() {
    let legacy = serde_json::json!({
        "schemaVersion": 1,
        "activeKnowledgeId": null,
        "knowledgeRevisions": [],
        "voiceSamples": [],
        "learnings": [{
            "id": "learning-1",
            "projectId": "project-1",
            "rule": "Mở thẳng vào thay đổi.",
            "reason": "Hook cũ chậm.",
            "scope": "hook",
            "enabled": true,
            "createdAtMs": 1
        }],
        "usage": {
            "runCount": 0,
            "inputTokens": 0,
            "cachedInputTokens": 0,
            "outputTokens": 0,
            "reasoningOutputTokens": 0,
            "totalTokens": 0,
            "lastRun": null
        }
    });

    let state: CreatorAiState = serde_json::from_value(legacy).expect("compatible state");

    assert!(state.corrections.is_empty());
    assert_eq!(state.learnings[0].source_correction_id, None);
    assert_eq!(state.learnings[0].knowledge_revision_id, None);
    assert_eq!(state.learnings[0].kind, CreatorLearningKind::VersionFact);
    assert!(state.project_knowledge_bindings.is_empty());
    assert!(state.last_usage_flow.is_none());
}

#[test]
fn status_exposes_bounded_history_and_pending_draft_for_the_data_center() {
    let temp = tempfile::tempdir().expect("tempdir");
    let store = CreatorAiStore::new(temp.path().to_path_buf());
    let state = store
        .put_knowledge("project-1", "OB54", "Patch tiếng Việt mới nhất.")
        .expect("knowledge");
    store
        .add_voice_sample("project-1", "Mẫu giọng biên tập viên.")
        .expect("voice");
    let draft_store = CreatorAiDraftStore::new(temp.path().to_path_buf());
    let draft = draft_store
        .record_generated(
            "project-1",
            state.active_knowledge_id.as_deref().expect("revision"),
            41,
            "Bản nguồn",
            "Bản AI đang chờ sửa.",
        )
        .expect("draft");
    draft_store
        .mark_applied(&draft.id, "project-1", 42)
        .expect("applied");

    let current = store.load().expect("current");
    let drafts = draft_store.load().expect("drafts");
    let status =
        CreatorAiStatus::for_project(&current, "project-1").with_drafts(&drafts, "project-1");

    assert_eq!(status.knowledge_history[0].version_label, "OB54");
    assert_eq!(
        status.voice_sample_history[0].preview,
        "Mẫu giọng biên tập viên."
    );
    assert_eq!(
        status.pending_draft.as_ref().map(|item| item.id.as_str()),
        Some(draft.id.as_str())
    );
    assert_eq!(status.draft_history.len(), 1);
}
