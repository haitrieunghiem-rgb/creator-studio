use super::*;

#[test]
fn lists_supported_fonts_with_family_and_ignores_other_files() {
    let temp = tempfile::tempdir().expect("temp root");
    let root = temp.path().canonicalize().expect("canonical root");
    ensure_structure(&root).expect("resource structure");
    fs::write(root.join("Fonts").join("inter__Inter-Bold.ttf"), b"font").expect("font fixture");
    fs::write(root.join("Fonts").join("notes.txt"), b"text").expect("ignored fixture");

    let entries = font_entries(&root).expect("font entries");

    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].id, "inter__Inter-Bold");
    assert_eq!(entries[0].family, "Inter Bold");
    assert_eq!(entries[0].format, "truetype");
}
