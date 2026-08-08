use super::*;

#[test]
fn filter_chain_matches_shared_voice_contract() {
    let options = resolve_options(Some(VoiceEnhanceOptions {
        highpass_hz: Some(70.0),
        warmth_gain_db: Some(2.0),
        denoise_db: Some(0.0),
        deesser: Some(0.4),
        compressor_ratio: Some(3.5),
        compressor_threshold_db: Some(-20.0),
        pitch_semitones: Some(2.0),
        playback_speed: Some(1.2),
        presence_gain_db: Some(3.0),
        loudness_lufs: Some(-14.0),
        bitrate_kbps: Some(192),
    }))
    .unwrap();
    let chain = build_filter_chain(options);

    assert!(chain.contains("highpass=f=70"));
    assert!(chain.contains("equalizer=f=120"));
    assert!(!chain.contains("afftdn"));
    assert!(chain.contains("rubberband=pitch=1.122462"));
    assert!(chain.contains("atempo=1.2000"));
    assert!(chain.ends_with("loudnorm=I=-14:TP=-1.5:LRA=11"));
}

#[test]
fn rejects_unbounded_options_before_ffmpeg() {
    assert!(resolve_options(Some(VoiceEnhanceOptions {
        pitch_semitones: Some(12.0),
        ..Default::default()
    }))
    .is_err());
    assert!(resolve_options(Some(VoiceEnhanceOptions {
        playback_speed: Some(0.1),
        ..Default::default()
    }))
    .is_err());
}

#[test]
fn source_must_be_audio_inside_library_or_dialog_scope() {
    let root = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    let inside = root.path().join("giọng.wav");
    let external = outside.path().join("voice.m4a");
    let invalid = root.path().join("voice.txt");
    fs::write(&inside, b"audio").unwrap();
    fs::write(&external, b"audio").unwrap();
    fs::write(&invalid, b"text").unwrap();
    let canonical_root = root.path().canonicalize().unwrap();

    assert!(validate_source(&canonical_root, &inside, |_| false).is_ok());
    assert!(validate_source(&canonical_root, &external, |_| false).is_err());
    assert!(validate_source(&canonical_root, &external, |_| true).is_ok());
    assert!(validate_source(&canonical_root, &invalid, |_| true).is_err());
}

#[test]
fn output_must_be_a_non_empty_regular_file_inside_library() {
    let root = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    let valid = root.path().join("enhanced.mp3");
    let empty = root.path().join("empty.mp3");
    let escaped = outside.path().join("escaped.mp3");
    fs::write(&valid, b"audio").unwrap();
    fs::write(&empty, b"").unwrap();
    fs::write(&escaped, b"audio").unwrap();
    let canonical_root = root.path().canonicalize().unwrap();

    assert!(validate_output(&canonical_root, &valid).is_ok());
    assert!(validate_output(&canonical_root, &empty).is_err());
    assert!(validate_output(&canonical_root, &escaped).is_err());
}

#[test]
fn parses_ffmpeg_duration_and_progress_without_locale_guessing() {
    assert_eq!(
        duration_from_banner("Duration: 00:01:02.50, start: 0"),
        Some(62.5)
    );
    assert_eq!(progress_seconds("out_time_us=4250000"), Some(4.25));
    assert_eq!(progress_seconds("progress=continue"), None);
}
