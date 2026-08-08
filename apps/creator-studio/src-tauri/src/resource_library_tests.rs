use super::*;

#[test]
fn creates_required_folders_counts_assets_and_roundtrips_config() {
    let temp = tempfile::tempdir().expect("temp root");
    let root = validate_root(temp.path()).expect("valid root");
    let expected = ensure_structure(&root).expect("folder structure");
    fs::write(Path::new(&expected.fonts).join("Inter.ttf"), b"font").expect("font");
    fs::write(Path::new(&expected.fonts).join("ignore.txt"), b"text").expect("ignored");

    let status = status_for_root(&root).expect("status");
    assert_eq!(
        status.counts,
        ResourceLibraryCounts { fonts: 1 }
    );
    let app_data = temp.path().join("app-data");
    save_config(&app_data, &root).expect("save config");
    assert_eq!(
        load_config(&app_data).unwrap().unwrap().root,
        root.to_string_lossy()
    );
}

#[test]
fn rejects_relative_path_and_file_as_resource_root() {
    assert!(validate_root(Path::new("relative"))
        .unwrap_err()
        .contains("tuyệt đối"));
    let temp = tempfile::tempdir().expect("temp root");
    let file = temp.path().join("not-a-folder");
    fs::write(&file, b"x").expect("fixture file");
    assert!(validate_root(&file).unwrap_err().contains("thư mục thật"));
}
