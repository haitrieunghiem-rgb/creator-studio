use super::{create_snapshot, open_source, validate_snapshot_roots, MANIFEST_NAME};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::Path;

fn canonical(path: &Path) -> std::path::PathBuf {
    path.canonicalize().expect("canonical test path")
}

fn sha256(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

#[test]
fn copies_nested_tree_and_publishes_immutable_manifest() {
    let fixture = tempfile::tempdir().expect("fixture");
    let source = fixture.path().join("Library");
    let target = fixture.path().join("Drive");
    fs::create_dir_all(source.join("nested")).expect("source tree");
    fs::create_dir_all(&target).expect("target");
    fs::write(source.join("root.txt"), b"root").expect("root file");
    let nested_bytes = "nội dung".as_bytes();
    fs::write(source.join("nested").join("ảnh.txt"), nested_bytes).expect("nested file");
    let source = canonical(&source);
    let target = canonical(&target);

    let first = create_snapshot(&source, &target).expect("first snapshot");
    let first_path = canonical(Path::new(&first.snapshot_path));
    let first_manifest = fs::read(&first.manifest_path).expect("first manifest");
    let manifest: Value = serde_json::from_slice(&first_manifest).expect("manifest json");
    assert_eq!(manifest["schemaVersion"], 1);
    assert_eq!(manifest["status"], "complete");
    assert_eq!(manifest["sourceRoot"], source.to_string_lossy().as_ref());
    assert_eq!(manifest["fileCount"], 2);
    assert_eq!(manifest["totalBytes"], 4 + nested_bytes.len() as u64);
    assert!(manifest["createdAtMs"].as_u64().is_some());
    let files = manifest["files"].as_array().expect("manifest files");
    let nested = files
        .iter()
        .find(|entry| entry["relativePath"] == "nested/ảnh.txt")
        .expect("nested manifest entry");
    assert_eq!(nested["sizeBytes"], nested_bytes.len() as u64);
    assert_eq!(nested["sha256"], sha256(nested_bytes));
    assert_eq!(
        fs::read(first_path.join("nested").join("ảnh.txt")).expect("snapshot file"),
        nested_bytes
    );
    assert_eq!(
        fs::read(source.join("nested").join("ảnh.txt")).expect("source remains"),
        nested_bytes
    );

    let second = create_snapshot(&source, &target).expect("second snapshot");
    assert_ne!(first.snapshot_path, second.snapshot_path);
    assert_eq!(
        fs::read(&first.manifest_path).expect("first manifest remains"),
        first_manifest
    );
    assert_eq!(
        fs::read(first_path.join("nested").join("ảnh.txt")).expect("first snapshot remains"),
        nested_bytes
    );
}

#[test]
fn rejects_both_overlap_directions_before_creating_snapshot() {
    let fixture = tempfile::tempdir().expect("fixture");
    let outer = fixture.path().join("outer");
    let source = outer.join("Library");
    let nested_target = source.join("Drive");
    fs::create_dir_all(&nested_target).expect("nested target");
    fs::write(source.join("source.txt"), b"source").expect("source");
    let source = canonical(&source);
    let nested_target = canonical(&nested_target);

    assert!(validate_snapshot_roots(&source, &nested_target).is_err());
    assert!(create_snapshot(&source, &nested_target).is_err());
    assert_eq!(
        fs::read_dir(&nested_target)
            .expect("nested target remains")
            .count(),
        0
    );

    let target_parent = canonical(&outer);
    assert!(validate_snapshot_roots(&source, &target_parent).is_err());
    let before = fs::read_dir(&target_parent)
        .expect("target parent")
        .map(|entry| entry.expect("entry").file_name())
        .collect::<Vec<_>>();
    assert!(create_snapshot(&source, &target_parent).is_err());
    let after = fs::read_dir(&target_parent)
        .expect("target parent remains")
        .map(|entry| entry.expect("entry").file_name())
        .collect::<Vec<_>>();
    assert_eq!(after, before);
}

#[test]
fn leaves_existing_target_entries_untouched() {
    let fixture = tempfile::tempdir().expect("fixture");
    let source = fixture.path().join("Library");
    let target = fixture.path().join("Drive");
    fs::create_dir_all(&source).expect("source");
    fs::create_dir_all(&target).expect("target");
    fs::write(source.join("media.bin"), b"media").expect("source file");
    let sentinel = target.join("do-not-touch.txt");
    fs::write(&sentinel, b"sentinel").expect("sentinel");
    let source = canonical(&source);
    let target = canonical(&target);

    let result = create_snapshot(&source, &target).expect("snapshot");

    assert_eq!(fs::read(&sentinel).expect("sentinel remains"), b"sentinel");
    assert_ne!(Path::new(&result.snapshot_path), sentinel);
    assert!(Path::new(&result.snapshot_path).starts_with(&target));
}

#[test]
fn excludes_recoverable_trash_from_active_library_snapshot() {
    let fixture = tempfile::tempdir().expect("fixture");
    let source = fixture.path().join("Library");
    let trash = source.join(".creator-trash");
    let target = fixture.path().join("Drive");
    fs::create_dir_all(&trash).expect("trash");
    fs::create_dir_all(&target).expect("target");
    fs::write(source.join("active.mp4"), b"active").expect("active file");
    fs::write(trash.join("deleted.mp4"), b"deleted").expect("trashed file");
    let source = canonical(&source);
    let target = canonical(&target);

    let result = create_snapshot(&source, &target).expect("snapshot");
    let snapshot = Path::new(&result.snapshot_path);
    let manifest: Value =
        serde_json::from_slice(&fs::read(&result.manifest_path).expect("snapshot manifest"))
            .expect("manifest json");

    assert_eq!(result.file_count, 1);
    assert_eq!(manifest["fileCount"], 1);
    assert_eq!(manifest["files"][0]["relativePath"], "active.mp4");
    assert!(snapshot.join("active.mp4").is_file());
    assert!(!snapshot.join(".creator-trash").exists());
    assert_eq!(
        fs::read(source.join(".creator-trash").join("deleted.mp4")).expect("trash remains"),
        b"deleted"
    );
}

#[test]
fn keeps_partial_for_recovery_when_snapshot_cannot_publish() {
    let fixture = tempfile::tempdir().expect("fixture");
    let source = fixture.path().join("Library");
    let target = fixture.path().join("Drive");
    fs::create_dir_all(&source).expect("source");
    fs::create_dir_all(&target).expect("target");
    fs::write(source.join(MANIFEST_NAME), b"user file").expect("reserved source file");
    let source = canonical(&source);
    let target = canonical(&target);

    let error = create_snapshot(&source, &target).expect_err("snapshot must stay partial");
    let entries = fs::read_dir(&target)
        .expect("target entries")
        .map(|entry| {
            entry
                .expect("entry")
                .file_name()
                .to_string_lossy()
                .into_owned()
        })
        .collect::<Vec<_>>();

    assert!(error.contains(".partial"));
    assert!(entries
        .iter()
        .any(|name| name.starts_with(".creator-snapshot-") && name.ends_with(".partial")));
    assert!(!entries
        .iter()
        .any(|name| name.starts_with("Creator-Library-snapshot-")));
    assert_eq!(
        fs::read(source.join(MANIFEST_NAME)).expect("source remains"),
        b"user file"
    );
}

#[cfg(windows)]
#[test]
fn source_handle_rejects_existing_and_new_writers_on_windows() {
    let fixture = tempfile::tempdir().expect("fixture");
    let path = fixture.path().join("media.mp4");
    fs::write(&path, b"media").expect("source file");

    let existing_writer = fs::OpenOptions::new()
        .write(true)
        .open(&path)
        .expect("existing writer");
    assert!(open_source(&path).is_err());
    drop(existing_writer);

    let source = open_source(&path).expect("locked source");
    assert!(fs::OpenOptions::new().write(true).open(&path).is_err());
    drop(source);
    assert!(fs::OpenOptions::new().write(true).open(&path).is_ok());
}
