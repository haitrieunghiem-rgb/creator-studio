use super::*;

fn asset(kind: &str) -> MediaAsset {
    MediaAsset {
        id: Uuid::new_v4().to_string(),
        path: format!("C:\\media\\{}.bin", Uuid::new_v4()),
        name: "media.bin".to_owned(),
        kind: kind.to_owned(),
        size_bytes: 10,
    }
}

fn project_with_use(asset: MediaAsset, asset_use: DirectorAssetUse) -> CreatorProject {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Schema v3".to_owned(),
        brief: "Kiểm tra invariant schema mới".to_owned(),
    })
    .expect("project");
    project.assets.push(asset);
    project
        .stamp_current_input_hash()
        .expect("stamp current input hash");
    project.director_plan = Some(DirectorPlan {
        status: DirectorPlanStatus::Ready,
        project_title: "Bản dựng".to_owned(),
        strategy: "Rõ ý".to_owned(),
        production_recipe: Default::default(),
        script_draft: String::new(),
        scenes: vec![DirectorScene {
            id: "scene-1".to_owned(),
            title: "Mở đầu".to_owned(),
            purpose: "Hook".to_owned(),
            narration: String::new(),
            visual_intent: "Chủ thể rõ".to_owned(),
            asset_uses: vec![asset_use],
            duration_sec: 3.0,
            edit_notes: String::new(),
        }],
        confidence: 0.8,
        clarification: String::new(),
        generation_input_hash: project.current_input_hash.clone(),
        source_bindings: Vec::new(),
    });
    project
}

#[test]
fn project_v3_defaults_to_portrait_and_minimax_voice() {
    let project = CreatorProject::new(CreateProjectInput {
        name: "Ra mắt mùa hè".to_owned(),
        brief: "Dựng video nhanh, sáng và không phô trương.".to_owned(),
    })
    .expect("valid project");

    assert_eq!(project.schema_version, PROJECT_SCHEMA_VERSION);
    assert_eq!(project.script_document.version, SCRIPT_DOCUMENT_VERSION);
    assert!(project.script_document.scenes.is_empty());
    assert_eq!(project.output_spec.aspect_ratio, AspectRatio::Portrait);
    assert_eq!(project.voice.settings.provider, "minimax");
    assert_eq!(project.voice.settings.model, "speech-2.8-hd");
    assert_eq!(
        project.voice.settings.voice_id,
        "female-shaonv"
    );
}

#[test]
fn project_rejects_plain_script_that_is_not_derived_from_document() {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Invariant script".to_owned(),
        brief: "Không cho payload plain và rich lệch nhau".to_owned(),
    })
    .expect("project");
    project.script = "Payload plain bị sửa riêng".to_owned();
    project.stamp_current_input_hash().expect("stamp hash");

    assert!(project.validate().unwrap_err().contains("derive"));
}

#[test]
fn production_recipe_serializes_only_real_capability_values() {
    let recipe = ProductionRecipe {
        caption_style: CaptionStyle::Bold,
        caption_position: CaptionPosition::TopCenter,
        caption_animation: CaptionAnimation::SlideUp,
        visual_fit: VisualFit::Letterbox,
        transition_style: TransitionStyle::FadeToBlack,
        motion_style: MotionStyle::SubtlePush,
    };

    assert_eq!(
        serde_json::to_value(recipe).unwrap(),
        serde_json::json!({
            "captionStyle": "bold",
            "captionPosition": "top-center",
            "captionAnimation": "slide-up",
            "visualFit": "letterbox",
            "transitionStyle": "fade-to-black",
            "motionStyle": "subtle-push"
        })
    );
    assert_eq!(
        serde_json::to_value(ProductionRecipe::default()).unwrap(),
        serde_json::json!({
            "captionStyle": "clean",
            "captionPosition": "bottom-center",
            "captionAnimation": "fade",
            "visualFit": "full-frame",
            "transitionStyle": "cut",
            "motionStyle": "static"
        })
    );
}

#[test]
fn rejects_invalid_source_range() {
    let video = asset("video");
    let project = project_with_use(
        video.clone(),
        DirectorAssetUse {
            asset_id: video.id,
            role: DirectorAssetRole::Visual,
            source_start_sec: 4.0,
            source_end_sec: Some(2.0),
            gain_db: 0.0,
            r#loop: true,
        },
    );

    assert!(project.validate().unwrap_err().contains("Source range"));
}

#[test]
fn rejects_role_that_does_not_match_asset_kind() {
    let video = asset("video");
    let project = project_with_use(
        video.clone(),
        DirectorAssetUse {
            asset_id: video.id,
            role: DirectorAssetRole::Voiceover,
            source_start_sec: 0.0,
            source_end_sec: None,
            gain_db: 0.0,
            r#loop: false,
        },
    );

    assert!(project.validate().unwrap_err().contains("không khớp"));
}

#[test]
fn rejects_ready_plan_with_clarification() {
    let video = asset("video");
    let mut project = project_with_use(
        video.clone(),
        DirectorAssetUse {
            asset_id: video.id,
            role: DirectorAssetRole::Visual,
            source_start_sec: 0.0,
            source_end_sec: None,
            gain_db: 0.0,
            r#loop: true,
        },
    );
    project.director_plan.as_mut().unwrap().clarification = "Cần tỷ lệ nào?".to_owned();

    assert!(project.validate().unwrap_err().contains("ready"));
}

#[test]
fn legacy_ready_plan_with_referenced_media_and_no_bindings_remains_loadable() {
    let video = asset("video");
    let project = project_with_use(
        video.clone(),
        DirectorAssetUse {
            asset_id: video.id,
            role: DirectorAssetRole::Visual,
            source_start_sec: 0.0,
            source_end_sec: None,
            gain_db: 0.0,
            r#loop: true,
        },
    );

    project.validate().expect("legacy plan must still load");
}

#[test]
fn nonempty_source_bindings_must_cover_exact_referenced_set() {
    let video = asset("video");
    let mut project = project_with_use(
        video.clone(),
        DirectorAssetUse {
            asset_id: video.id.clone(),
            role: DirectorAssetRole::Visual,
            source_start_sec: 0.0,
            source_end_sec: None,
            gain_db: 0.0,
            r#loop: true,
        },
    );
    project.director_plan.as_mut().unwrap().source_bindings = vec![DirectorSourceBinding {
        asset_id: Uuid::new_v4().to_string(),
        canonical_path: video.path,
        size_bytes: video.size_bytes,
        modified_at_ms: 1,
        sha256: "1".repeat(64),
    }];

    assert!(project
        .validate()
        .unwrap_err()
        .contains("không được DirectorPlan tham chiếu"));
}

#[test]
fn source_binding_provenance_does_not_change_user_input_hash() {
    let video = asset("video");
    let mut project = project_with_use(
        video.clone(),
        DirectorAssetUse {
            asset_id: video.id.clone(),
            role: DirectorAssetRole::Visual,
            source_start_sec: 0.0,
            source_end_sec: None,
            gain_db: 0.0,
            r#loop: true,
        },
    );
    let input_hash = project.current_input_hash.clone();
    project.director_plan.as_mut().unwrap().source_bindings = vec![DirectorSourceBinding {
        asset_id: video.id,
        canonical_path: video.path,
        size_bytes: video.size_bytes,
        modified_at_ms: 1,
        sha256: "1".repeat(64),
    }];

    assert_eq!(generation_input_hash(&project).unwrap(), input_hash);
    project
        .validate()
        .expect("binding is provenance, not user input");
}

#[test]
fn manual_script_source_changes_user_input_hash() {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Source thủ công".to_owned(),
        brief: "Hash phải đổi khi user đổi source".to_owned(),
    })
    .expect("project");
    project.replace_script_with_plain("Nội dung có source thủ công");
    project.stamp_current_input_hash().expect("baseline hash");
    let baseline = project.current_input_hash.clone();

    project.script_document.scenes[0]
        .part_sources
        .push("clip-user-chon.mp4".to_owned());
    project.stamp_current_input_hash().expect("source hash");

    assert_ne!(project.current_input_hash, baseline);
    project.validate().expect("project with manual source");
}

#[test]
fn independent_short_sources_change_hash_and_must_reference_video_assets() {
    let video = asset("video");
    let audio = asset("audio");
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Short độc lập".to_owned(),
        brief: "Short dùng nhiều video riêng".to_owned(),
    })
    .expect("project");
    project.replace_script_with_plain("Kịch bản video dài");
    project.assets = vec![video.clone(), audio.clone()];
    project.stamp_current_input_hash().expect("baseline hash");
    let baseline = project.current_input_hash.clone();
    project.script_document.short = Some(ScriptShortDocument {
        opening: "Hook một\nHook hai".to_owned(),
        after_intro: "Phần sau intro".to_owned(),
        source_asset_ids: vec![video.id.clone()],
        options: Vec::new(),
        selected_option_index: None,
    });
    project.stamp_current_input_hash().expect("short hash");

    assert_ne!(project.current_input_hash, baseline);
    project.validate().expect("video source is valid");

    project
        .script_document
        .short
        .as_mut()
        .unwrap()
        .source_asset_ids = vec![audio.id];
    project.stamp_current_input_hash().expect("invalid source hash");
    assert!(project
        .validate()
        .unwrap_err()
        .contains("Short trỏ video nguồn không tồn tại"));
}

#[test]
fn project_rejects_empty_name() {
    let error = CreatorProject::new(CreateProjectInput {
        name: "   ".to_owned(),
        brief: "Video giới thiệu".to_owned(),
    })
    .expect_err("empty name must fail");
    assert!(error.contains("không được để trống"));
}

fn historical_artifact(scene_id: &str, generation_input_hash: &str) -> VoiceArtifact {
    VoiceArtifact {
        scene_id: scene_id.to_owned(),
        path: "C:\\creator\\voice\\history.wav".to_owned(),
        duration_sec: 3.0,
        sha256: "1".repeat(64),
        generation_input_hash: generation_input_hash.to_owned(),
        generated_at_ms: 10,
    }
}

#[test]
fn accepts_stale_voice_artifact_as_history_without_current_plan() {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Lịch sử voice".to_owned(),
        brief: "Giữ artifact cũ để audit và phục hồi".to_owned(),
    })
    .expect("project");
    project
        .voice
        .artifacts
        .push(historical_artifact("scene-old", &"a".repeat(64)));

    project.validate().expect("stale history remains valid");
}

#[test]
fn rejects_duplicate_voice_artifact_for_same_scene_and_generation() {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Voice trùng".to_owned(),
        brief: "Một scene chỉ có một artifact trong mỗi generation".to_owned(),
    })
    .expect("project");
    let artifact = historical_artifact("scene-old", &"a".repeat(64));
    project.voice.artifacts = vec![artifact.clone(), artifact];

    assert!(project.validate().unwrap_err().contains("bị trùng"));
}

#[test]
fn rejects_duplicate_workflow_voice_and_library_favorite_versions() {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Metadata workflow v4".to_owned(),
        brief: "Khóa uniqueness cho artifact và favorite".to_owned(),
    })
    .expect("project");
    let artifact = WorkflowVoiceArtifact {
        provider: "minimax".to_owned(),
        workflow_id: "editorial-v1".to_owned(),
        unit_id: "intro".to_owned(),
        path: "C:\\creator\\voice\\intro.mp3".to_owned(),
        duration_sec: 2.0,
        sha256: "1".repeat(64),
        generation_input_hash: "a".repeat(64),
        generated_at_ms: 10,
    };
    project.voice.workflow_artifacts = vec![artifact.clone(), artifact];
    assert!(project
        .validate()
        .unwrap_err()
        .contains("Workflow voice artifact bị trùng"));

    project.voice.workflow_artifacts.clear();
    project.library.favorite_paths = vec!["C:\\media\\1.mp4".to_owned(); 2];
    assert!(project
        .validate()
        .unwrap_err()
        .contains("favorites chứa path trùng"));
}

#[test]
fn stale_plan_may_keep_missing_asset_but_current_plan_may_not() {
    let video = asset("video");
    let mut project = project_with_use(
        video.clone(),
        DirectorAssetUse {
            asset_id: video.id,
            role: DirectorAssetRole::Visual,
            source_start_sec: 0.0,
            source_end_sec: None,
            gain_db: 0.0,
            r#loop: true,
        },
    );
    project.assets.clear();
    project.brief = "Catalog mới không còn video cũ".to_owned();
    project.current_input_hash = generation_input_hash(&project).expect("current hash");
    assert_ne!(
        project
            .director_plan
            .as_ref()
            .unwrap()
            .generation_input_hash,
        project.current_input_hash
    );

    project
        .validate()
        .expect("stale plan is retained as history");

    project
        .director_plan
        .as_mut()
        .unwrap()
        .generation_input_hash = project.current_input_hash.clone();
    assert!(project.validate().unwrap_err().contains("không tồn tại"));
}
