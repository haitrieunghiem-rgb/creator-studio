use super::*;
use serde_json::json;

fn available() -> HashSet<String> {
    ["studio.timeline.move", "studio.batch"]
        .into_iter()
        .map(str::to_owned)
        .collect()
}

fn command(name: &str, args_json: String) -> RawCommand {
    RawCommand {
        name: name.to_owned(),
        args_json,
        summary: "Đã chỉnh timeline".to_owned(),
        target_track_id: "track-1".to_owned(),
        target_element_id: "element-1".to_owned(),
    }
}

fn validate(command: RawCommand) -> Result<StudioAgentTurn, StudioAgentError> {
    validate_output(
        RawTurn {
            text: "Xong".to_owned(),
            commands: vec![command],
        },
        StudioAgentMode::Copilot,
        &available(),
    )
}

fn assert_rejected(name: &str, args_json: String, expected: &str) {
    let error = validate(command(name, args_json)).expect_err("output phải bị từ chối");
    assert!(error.to_string().contains(expected));
}

#[test]
fn accepts_valid_command_and_decodes_args_object() {
    let result = validate(command(
        "studio.timeline.move",
        r#"{"frame":12}"#.to_owned(),
    ))
    .expect("valid command");
    assert_eq!(result.commands[0].args, json!({ "frame": 12 }));
    assert!(result.commands[0].target.is_some());
}

#[test]
fn rejects_unknown_command() {
    assert_rejected("studio.unknown", "{}".to_owned(), "không được phép");
}

#[test]
fn rejects_non_object_args_json() {
    assert_rejected(
        "studio.timeline.move",
        "[]".to_owned(),
        "phải biểu diễn object",
    );
}

#[test]
fn rejects_nested_batch_command() {
    let args = json!({ "ops": [{ "name": "studio.batch", "args": {} }] }).to_string();
    assert_rejected("studio.timeline.move", args, "lồng");
}

#[test]
fn rejects_oversized_args_json() {
    let args = json!({ "value": "x".repeat(MAX_ARGS_BYTES) }).to_string();
    assert_rejected("studio.timeline.move", args, "kích thước");
}

#[test]
fn shared_decoder_reuses_verify_mode_allowlist_and_output_validation() {
    let context = json!({
        "availableCommands": [{ "name": "studio.timeline.move" }],
    });
    let output = r#"{"text":"Khung hình cần chỉnh","commands":[{"name":"studio.timeline.move","argsJson":"{\"frame\":12}","summary":"Dời clip","targetTrackId":"track-1","targetElementId":"element-1"}]}"#;

    let turn = decode_studio_agent_output(output.as_bytes(), StudioAgentMode::Verify, &context)
        .expect("visual verifier dùng chung decoder");

    assert_eq!(turn.commands.len(), 1);
    assert_eq!(turn.commands[0].args, json!({ "frame": 12 }));
}
