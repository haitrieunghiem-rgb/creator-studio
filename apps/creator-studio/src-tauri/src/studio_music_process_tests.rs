use super::*;

#[test]
fn validates_search_and_download_boundaries() {
    assert_eq!(
        validate_search("  nhạc nền Việt Nam  ", Some(8)).unwrap(),
        ("nhạc nền Việt Nam".to_owned(), 8)
    );
    assert!(validate_search("", Some(8)).is_err());
    assert!(validate_search(&"x".repeat(201), Some(8)).is_err());
    assert!(validate_search("lofi\n--exec", Some(8)).is_err());
    assert!(validate_search("lofi", Some(0)).is_err());
    assert!(validate_search("lofi", Some(11)).is_err());
    assert_eq!(validate_video_id("dQw4w9WgXcQ").unwrap(), "dQw4w9WgXcQ");
    assert!(validate_video_id("--config-location").is_err());
    assert!(validate_video_id("../outside").is_err());
}

#[test]
fn parses_bounded_json_lines_and_keeps_unicode_metadata() {
    let output = concat!(
        "{\"id\":\"abc123DEF45\",\"title\":\"Nhạc nền dịu\",\"duration\":61.5,",
        "\"thumbnails\":[{\"url\":\"https://img.example/a.jpg\"}],\"uploader\":\"Kênh Việt\",\"view_count\":1200}\n",
        "not-json\n",
        "{\"id\":\"\",\"title\":\"missing id\"}\n",
    );
    let results = parse_search_output(output).unwrap();
    assert_eq!(results.len(), 1);
    assert_eq!(results[0].video_id, "abc123DEF45");
    assert_eq!(results[0].title, "Nhạc nền dịu");
    assert_eq!(results[0].duration, 61.5);
    assert_eq!(results[0].thumbnail, "https://img.example/a.jpg");
    assert_eq!(results[0].view_count, 1200);
}

#[test]
fn sanitizes_title_without_allowing_path_or_option_injection() {
    assert_eq!(
        safe_file_stem("  Nhạc: mở đầu / tập 1  ", "abc123DEF45"),
        "Nhạc_ mở đầu _ tập 1"
    );
    assert_eq!(safe_file_stem("..\\..\\", "abc123DEF45"), "abc123DEF45");
    assert!(
        safe_file_stem(&"a".repeat(200), "abc123DEF45")
            .chars()
            .count()
            <= 80
    );
}
