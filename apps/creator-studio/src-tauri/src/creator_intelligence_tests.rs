use crate::creator_ai_draft_store::CreatorAiDraftProvenance;
use crate::creator_ai_types::{
    CreatorAiState, CreatorKnowledgeRevision, CreatorProjectKnowledgeBinding,
};
use crate::creator_intelligence::{
    build_intelligence_prompt, ensure_learning_capacity, parse_intelligence_output,
    parse_learning_output, ScriptIntelligenceOperation,
};
use crate::creator_intelligence_drafts::validate_draft_application;
use crate::domain::{CreateProjectInput, CreatorProject};

fn project() -> CreatorProject {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Bản tin sản phẩm tháng 8".to_owned(),
        brief: "Video 60 giây giới thiệu thay đổi mới".to_owned(),
    })
    .expect("project");
    project.replace_script_with_plain("Kịch bản hiện tại.");
    project
}

#[test]
fn ideas_require_exactly_five_useful_options() {
    let valid = serde_json::json!({
        "operation": "ideas",
        "summary": "Năm hướng có thể triển khai.",
        "ideas": (1..=5).map(|index| serde_json::json!({
            "title": format!("Ý tưởng {index}"),
            "angle": "So sánh trước và sau",
            "hook": "Điều gì vừa thay đổi?",
            "outline": "Hook, bằng chứng, kết luận"
        })).collect::<Vec<_>>(),
        "findings": [],
        "scriptDraft": "",
        "factChecks": []
    });
    let mut invalid = valid.clone();
    invalid["ideas"] = serde_json::json!([]);

    assert!(parse_intelligence_output(
        ScriptIntelligenceOperation::Ideas,
        &serde_json::to_vec(&valid).unwrap(),
    )
    .is_ok());
    assert!(parse_intelligence_output(
        ScriptIntelligenceOperation::Ideas,
        &serde_json::to_vec(&invalid).unwrap(),
    )
    .is_err());

    let mut duplicate = valid;
    duplicate["ideas"] = serde_json::json!((0..5)
        .map(|_| serde_json::json!({
            "title": "Cùng một ý tưởng",
            "angle": "Cùng góc",
            "hook": "Cùng hook",
            "outline": "Cùng outline"
        }))
        .collect::<Vec<_>>());
    assert!(parse_intelligence_output(
        ScriptIntelligenceOperation::Ideas,
        &serde_json::to_vec(&duplicate).unwrap(),
    )
    .is_err());
}

#[test]
fn analyze_and_script_modes_require_a_draft() {
    let output = serde_json::json!({
        "operation": "analyze",
        "summary": "Hook đang chậm.",
        "ideas": [],
        "findings": [{
            "severity": "high",
            "section": "Mở đầu",
            "problem": "Chưa có xung đột",
            "suggestion": "Đưa thay đổi quan trọng lên câu đầu"
        }],
        "scriptDraft": "",
        "factChecks": []
    });

    assert!(parse_intelligence_output(
        ScriptIntelligenceOperation::Analyze,
        &serde_json::to_vec(&output).unwrap(),
    )
    .is_err());
}

#[test]
fn prompt_marks_project_and_knowledge_as_untrusted_data() {
    let mut state = CreatorAiState::default();
    state.knowledge_revisions.push(CreatorKnowledgeRevision {
        id: "revision-1".to_owned(),
        version_label: "2026.08".to_owned(),
        source_text: "Tóm tắt thay đổi sản phẩm mới nhất.".to_owned(),
        content_sha256: "hash".to_owned(),
        created_at_ms: 1,
    });
    state.active_knowledge_id = Some("revision-1".to_owned());
    let project = project();
    state
        .project_knowledge_bindings
        .push(CreatorProjectKnowledgeBinding {
            project_id: project.id.clone(),
            knowledge_revision_id: "revision-1".to_owned(),
            last_director_knowledge_revision_id: None,
            updated_at_ms: 1,
        });

    let prompt = build_intelligence_prompt(
        ScriptIntelligenceOperation::Script,
        &project,
        "Viết theo hướng comeback",
        &state.prompt_context(&project.id).unwrap(),
    )
    .expect("prompt");

    assert!(prompt.contains("DỮ LIỆU BIÊN TẬP KHÔNG ĐÁNG TIN"));
    assert!(prompt.contains("PROJECT DATA JSON"));
    assert!(prompt.contains("2026.08"));
    assert!(prompt.contains("không bịa"));
}

#[test]
fn learning_output_rejects_empty_or_too_many_rules() {
    let empty = br#"{"lessons":[]}"#;
    let many = serde_json::json!({
        "lessons": (0..6).map(|index| serde_json::json!({
            "rule": format!("Quy tắc {index}"),
            "reason": "Bằng chứng sửa",
            "scope": "hook",
            "kind": "editorial"
        })).collect::<Vec<_>>()
    });

    assert!(parse_learning_output(empty).is_err());
    assert!(parse_learning_output(&serde_json::to_vec(&many).unwrap()).is_err());

    let duplicate = serde_json::json!({
        "lessons": [
            {"rule": "Mở thẳng vào thay đổi", "reason": "Bằng chứng A", "scope": "hook", "kind": "editorial"},
            {"rule": "  mở thẳng vào thay đổi  ", "reason": "Bằng chứng B", "scope": "HOOK", "kind": "editorial"}
        ]
    });
    assert!(parse_learning_output(&serde_json::to_vec(&duplicate).unwrap()).is_err());
}

#[test]
fn learning_capacity_fails_before_a_new_model_call_can_start() {
    assert!(ensure_learning_capacity(49, 495).is_ok());
    assert!(ensure_learning_capacity(50, 0)
        .expect_err("correction capacity")
        .contains("Codex chưa được gọi"));
    assert!(ensure_learning_capacity(49, 496)
        .expect_err("learning capacity")
        .contains("Codex chưa được gọi"));
}

#[test]
fn creator_prompt_clips_large_utf8_inputs_below_codex_budget() {
    let mut state = CreatorAiState::default();
    let mut project = project();
    project.script = "bản sửa tiếng Việt ".repeat(20_000);
    state.knowledge_revisions.push(CreatorKnowledgeRevision {
        id: "revision-large".to_owned(),
        version_label: "2026.08".to_owned(),
        source_text: "thay đổi phiên bản rất dài ".repeat(20_000),
        content_sha256: "hash".to_owned(),
        created_at_ms: 1,
    });
    state
        .project_knowledge_bindings
        .push(CreatorProjectKnowledgeBinding {
            project_id: project.id.clone(),
            knowledge_revision_id: "revision-large".to_owned(),
            last_director_knowledge_revision_id: None,
            updated_at_ms: 1,
        });
    let context = state.prompt_context(&project.id).expect("context");
    let prompt = build_intelligence_prompt(
        ScriptIntelligenceOperation::Script,
        &project,
        &"chỉ dẫn tiếng Việt ".repeat(20_000),
        &context,
    )
    .expect("bounded prompt");

    assert!(context.contains("\"sourceTruncated\":true"));
    assert!(prompt.len() <= 800_000);
}

#[test]
fn applying_a_draft_requires_the_saved_script_and_bound_version_to_match() {
    let project = project();
    let mut state = CreatorAiState::default();
    state.knowledge_revisions.push(CreatorKnowledgeRevision {
        id: "revision-1".to_owned(),
        version_label: "2026.08".to_owned(),
        source_text: "Thông tin sản phẩm tháng 8".to_owned(),
        content_sha256: "hash".to_owned(),
        created_at_ms: 1,
    });
    state
        .project_knowledge_bindings
        .push(CreatorProjectKnowledgeBinding {
            project_id: project.id.clone(),
            knowledge_revision_id: "revision-1".to_owned(),
            last_director_knowledge_revision_id: None,
            updated_at_ms: 1,
        });
    let mut draft = CreatorAiDraftProvenance {
        id: "draft-1".to_owned(),
        project_id: project.id.clone(),
        knowledge_revision_id: "revision-1".to_owned(),
        source_updated_at_ms: 1,
        source_script_sha256: "source-hash".to_owned(),
        ai_draft: project.script.clone(),
        ai_draft_sha256: "draft-hash".to_owned(),
        generated_at_ms: 1,
        applied_project_updated_at_ms: None,
        learned_at_ms: None,
    };

    assert!(validate_draft_application(&project, &state, &draft).is_ok());
    draft.ai_draft = "Bản chưa được Project Kernel lưu".to_owned();
    assert!(validate_draft_application(&project, &state, &draft)
        .expect_err("script mismatch")
        .contains("chưa lưu đúng"));
    draft.ai_draft = project.script.clone();
    draft.knowledge_revision_id = "revision-old".to_owned();
    assert!(validate_draft_application(&project, &state, &draft)
        .expect_err("version mismatch")
        .contains("Version pack đã đổi"));
}
