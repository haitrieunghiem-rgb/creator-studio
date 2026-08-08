use super::*;
#[path = "test_support.rs"]
mod test_support;
use crate::director_evidence_validation::{sha256_hex, VideoSource};
use crate::domain::{CreateProjectInput, MediaAsset};
use serde_json::json;
use std::time::UNIX_EPOCH;
use test_support::TestDir;

fn project_with_videos(root: &Path, count: usize) -> CreatorProject {
    let mut project = CreatorProject::new(CreateProjectInput {
        name: "Catalog kiểm thử".to_owned(),
        brief: "AI phải xem đúng video trước khi chọn".to_owned(),
    })
    .expect("project");
    let media_dir = root.join("media");
    fs::create_dir_all(&media_dir).expect("media dir");
    project.assets.extend((0..count).map(|index| {
        let path = media_dir.join(format!("video-{index}.mp4"));
        fs::write(&path, format!("video-{index}")).expect("video fixture");
        let canonical = path.canonicalize().expect("canonical video");
        MediaAsset {
            id: format!("video-{index}"),
            path: canonical.to_string_lossy().into_owned(),
            name: format!("video-{index}.mp4"),
            kind: "video".to_owned(),
            size_bytes: canonical.metadata().expect("video metadata").len(),
        }
    }));
    project
}

fn project_dir() -> TestDir {
    TestDir::new("creator-evidence-test")
}

fn write_manifest(
    project: &CreatorProject,
    project_dir: &Path,
    file_name: &str,
    sheet_bytes: &[u8],
    sheet_hash: &str,
    cell_asset_id: &str,
    status: &str,
) {
    let analysis_dir = project_dir.join(".runtime").join("media-analysis");
    fs::create_dir_all(&analysis_dir).expect("analysis dir");
    if !file_name.contains("..") {
        fs::write(analysis_dir.join(file_name), sheet_bytes).expect("sheet");
    }
    let sources = project
        .assets
        .iter()
        .map(|asset| {
            let metadata = fs::metadata(&asset.path).expect("source metadata");
            VideoSource {
                asset_id: asset.id.clone(),
                path: asset.path.clone(),
                size_bytes: metadata.len(),
                modified_at_ms: metadata
                    .modified()
                    .expect("mtime")
                    .duration_since(UNIX_EPOCH)
                    .expect("mtime epoch")
                    .as_millis(),
            }
        })
        .collect::<Vec<_>>();
    let fingerprint = sha256_hex(&serde_json::to_vec(&sources).expect("sources json"));
    let manifest = json!({
        "version": 1,
        "status": status,
        "totalVideoAssets": 1,
        "analyzedVideoAssets": 1,
        "attemptedVideoAssets": 1,
        "truncated": false,
        "fingerprint": &fingerprint[..12],
        "sources": sources,
        "sheets": [{
            "fileName": file_name,
            "sha256": sheet_hash,
            "cells": [{
                "label": 1,
                "assetId": cell_asset_id,
                "sampleTimesSec": [1.0, 2.0, 3.0]
            }]
        }]
    });
    fs::write(
        analysis_dir.join("manifest.json"),
        serde_json::to_vec(&manifest).expect("manifest json"),
    )
    .expect("manifest");
}

#[test]
fn loads_verified_contact_sheet_mapping() {
    let root = project_dir();
    let project = project_with_videos(&root, 1);
    let bytes = b"fake contact sheet";
    let name = "video-contact-1.jpg";
    write_manifest(
        &project,
        &root,
        name,
        bytes,
        &sha256_hex(bytes),
        "video-0",
        "ready",
    );

    let evidence = load(&root, &project).expect("valid evidence");

    assert_eq!(evidence.paths.len(), 1);
    assert!(evidence.visible_visual_ids.contains("video-0"));
    assert!(evidence.descriptions[0].contains("#1 = asset id video-0"));
}

#[test]
fn rejects_contact_sheet_path_traversal() {
    let root = project_dir();
    let project = project_with_videos(&root, 1);
    let bytes = b"fake contact sheet";
    write_manifest(
        &project,
        &root,
        "../video-contact-1.jpg",
        bytes,
        &sha256_hex(bytes),
        "video-0",
        "ready",
    );

    let error = load(&root, &project).err().expect("traversal must fail");

    assert!(error.to_string().contains("không an toàn"));
}

#[test]
fn rejects_stale_or_modified_contact_sheet() {
    let root = project_dir();
    let project = project_with_videos(&root, 1);
    let name = "video-contact-1.jpg";
    write_manifest(
        &project,
        &root,
        name,
        b"new bytes",
        &sha256_hex(b"old bytes"),
        "video-0",
        "ready",
    );

    let error = load(&root, &project)
        .err()
        .expect("hash mismatch must fail");

    assert!(error.to_string().contains("hash contact sheet không khớp"));
}

#[test]
fn rejects_manifest_asset_not_in_current_catalog() {
    let root = project_dir();
    let project = project_with_videos(&root, 1);
    let bytes = b"fake contact sheet";
    let name = "video-contact-1.jpg";
    write_manifest(
        &project,
        &root,
        name,
        bytes,
        &sha256_hex(bytes),
        "video-old",
        "ready",
    );

    let error = load(&root, &project).err().expect("stale asset must fail");

    assert!(error.to_string().contains("không khớp catalog"));
}

#[test]
fn rejects_manifest_that_is_still_building() {
    let root = project_dir();
    let project = project_with_videos(&root, 1);
    let bytes = b"fake contact sheet";
    let name = "video-contact-1.jpg";
    write_manifest(
        &project,
        &root,
        name,
        bytes,
        &sha256_hex(bytes),
        "video-0",
        "building",
    );

    let error = load(&root, &project)
        .err()
        .expect("building manifest must fail");

    assert!(error.to_string().contains("không khớp catalog"));
}

#[test]
fn rejects_manifest_after_source_video_changes() {
    let root = project_dir();
    let project = project_with_videos(&root, 1);
    let bytes = b"fake contact sheet";
    let name = "video-contact-1.jpg";
    write_manifest(
        &project,
        &root,
        name,
        bytes,
        &sha256_hex(bytes),
        "video-0",
        "ready",
    );
    fs::write(&project.assets[0].path, b"video changed after analysis")
        .expect("change source fixture");

    let error = load(&root, &project).err().expect("stale source must fail");

    assert!(error.to_string().contains("source provenance"));
}
