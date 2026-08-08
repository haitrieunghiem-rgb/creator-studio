use crate::domain::{MediaAsset, ScanLibraryInput};
use serde::Serialize;
use std::cmp::Ordering;
use std::collections::BinaryHeap;
use std::path::{Path, PathBuf};
use std::time::Duration;
use thiserror::Error;
use uuid::Uuid;
use walkdir::WalkDir;

#[cfg(test)]
#[path = "test_support.rs"]
mod test_support;

const DEFAULT_LIMIT: usize = 500;
const MAX_LIMIT: usize = 25_000;
const MAX_SCAN_WARNINGS: usize = 20;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryScanResult {
    pub assets: Vec<MediaAsset>,
    pub warnings: Vec<String>,
    pub partial: bool,
    pub skipped_entries: usize,
    pub total_entries: usize,
    pub truncated_entries: usize,
}

struct RankedAsset {
    modified_at: Duration,
    asset: MediaAsset,
}

impl PartialEq for RankedAsset {
    fn eq(&self, other: &Self) -> bool {
        self.modified_at == other.modified_at && self.asset.path == other.asset.path
    }
}

impl Eq for RankedAsset {}

impl PartialOrd for RankedAsset {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for RankedAsset {
    fn cmp(&self, other: &Self) -> Ordering {
        other
            .modified_at
            .cmp(&self.modified_at)
            .then_with(|| self.asset.path.cmp(&other.asset.path))
    }
}

struct ScanCollector {
    limit: usize,
    retained: BinaryHeap<RankedAsset>,
    warnings: Vec<String>,
    skipped: usize,
    matched: usize,
}

impl ScanCollector {
    fn new(limit: usize) -> Self {
        Self {
            limit,
            retained: BinaryHeap::with_capacity(limit),
            warnings: Vec::new(),
            skipped: 0,
            matched: 0,
        }
    }

    fn push(&mut self, asset: RankedAsset) {
        self.matched += 1;
        self.retained.push(asset);
        if self.retained.len() > self.limit {
            self.retained.pop();
        }
    }

    fn warn(&mut self, path: Option<&Path>, message: impl std::fmt::Display) {
        self.skipped += 1;
        if self.warnings.len() < MAX_SCAN_WARNINGS - 1 {
            let location = path
                .map(|value| value.display().to_string())
                .unwrap_or_else(|| "entry không xác định".to_owned());
            self.warnings.push(format!("Bỏ qua {location}: {message}"));
        }
    }

    fn finish(mut self) -> LibraryScanResult {
        let truncated_entries = self.matched.saturating_sub(self.retained.len());
        let partial = self.skipped > 0 || truncated_entries > 0;
        let omitted = self.skipped.saturating_sub(self.warnings.len());
        if omitted > 0 {
            self.warnings
                .push(format!("Đã bỏ qua {omitted} lỗi quét khác"));
        }
        let mut retained = self.retained.into_vec();
        retained.sort();
        LibraryScanResult {
            assets: retained.into_iter().map(|item| item.asset).collect(),
            warnings: self.warnings,
            partial,
            skipped_entries: self.skipped,
            total_entries: self.matched,
            truncated_entries,
        }
    }
}

#[derive(Debug, Error)]
pub enum LibraryError {
    #[error("Thư mục media không được để trống")]
    EmptyFolder,
    #[error("Giới hạn catalog phải nằm trong khoảng 1..={MAX_LIMIT}")]
    InvalidLimit,
    #[error("Không thể đọc thư mục {path}: {source}")]
    Io {
        path: PathBuf,
        source: std::io::Error,
    },
    #[error("Đường dẫn không phải thư mục: {0}")]
    NotDirectory(PathBuf),
    #[error("Không thể quét media tại {path}: {message}")]
    Walk { path: PathBuf, message: String },
}

pub fn scan_library(input: ScanLibraryInput) -> Result<LibraryScanResult, LibraryError> {
    let folder = input.folder.trim();
    if folder.is_empty() {
        return Err(LibraryError::EmptyFolder);
    }
    let limit = input.limit.unwrap_or(DEFAULT_LIMIT);
    if !(1..=MAX_LIMIT).contains(&limit) {
        return Err(LibraryError::InvalidLimit);
    }
    let requested = PathBuf::from(folder);
    let root = requested
        .canonicalize()
        .map_err(|source| LibraryError::Io {
            path: requested.clone(),
            source,
        })?;
    if !root.is_dir() {
        return Err(LibraryError::NotDirectory(root));
    }

    let mut collector = ScanCollector::new(limit);
    for entry in WalkDir::new(&root)
        .follow_links(false)
        .into_iter()
        .filter_entry(|entry| entry.file_name() != ".creator-trash")
    {
        let entry = match entry {
            Ok(entry) => entry,
            Err(error) => {
                if error.depth() == 0 || error.path().is_some_and(|path| path == root) {
                    return Err(LibraryError::Walk {
                        path: error.path().unwrap_or(&root).to_path_buf(),
                        message: error.to_string(),
                    });
                }
                let error_path = error.path().map(Path::to_path_buf);
                collector.warn(error_path.as_deref(), error);
                continue;
            }
        };
        if !entry.file_type().is_file() {
            continue;
        }
        let Some(kind) = media_kind(entry.path()) else {
            continue;
        };
        let metadata = match entry.metadata() {
            Ok(metadata) => metadata,
            Err(error) => {
                collector.warn(Some(entry.path()), error);
                continue;
            }
        };
        let path = entry.path().to_string_lossy().into_owned();
        let modified_at = metadata
            .modified()
            .ok()
            .and_then(|value| value.duration_since(std::time::UNIX_EPOCH).ok())
            .unwrap_or_default();
        collector.push(RankedAsset {
            modified_at,
            asset: MediaAsset {
                id: Uuid::new_v5(&Uuid::NAMESPACE_URL, path.as_bytes()).to_string(),
                path,
                name: entry.file_name().to_string_lossy().into_owned(),
                kind: kind.to_owned(),
                size_bytes: metadata.len(),
            },
        });
    }
    Ok(collector.finish())
}

pub(crate) fn media_kind(path: &Path) -> Option<&'static str> {
    let extension = path
        .extension()
        .map(|value| value.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    Some(match extension.as_str() {
        "mp4" | "mov" | "mkv" | "webm" | "avi" | "m4v" => "video",
        "mp3" | "wav" | "m4a" | "aac" | "flac" | "ogg" => "audio",
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp" | "avif" | "psd" => "image",
        _ => "other",
    })
}

#[cfg(test)]
mod tests {
    use super::test_support::TestDir;
    use super::*;
    use std::fs;
    use std::time::Duration;

    fn ranked_asset(name: &str, modified_at: u64) -> RankedAsset {
        RankedAsset {
            modified_at: Duration::from_secs(modified_at),
            asset: MediaAsset {
                id: name.to_owned(),
                path: format!("C:\\Library\\{name}"),
                name: name.to_owned(),
                kind: "other".to_owned(),
                size_bytes: 1,
            },
        }
    }

    #[test]
    fn classifies_extensions_without_semantic_guessing() {
        assert_eq!(media_kind(Path::new("CẢNH.MP4")), Some("video"));
        assert_eq!(media_kind(Path::new("lời-kể.wav")), Some("audio"));
        assert_eq!(media_kind(Path::new("thiết-kế.PSD")), Some("image"));
        assert_eq!(media_kind(Path::new("ghi-chú.txt")), Some("other"));
    }

    #[test]
    fn keeps_missing_root_as_a_fatal_error() {
        let parent = TestDir::new("creator-library-missing-root");
        let error = scan_library(ScanLibraryInput {
            folder: parent.join("không-tồn-tại").to_string_lossy().into_owned(),
            limit: Some(10),
        })
        .expect_err("missing Library root must fail");

        assert!(matches!(error, LibraryError::Io { .. }));
    }

    #[test]
    fn scans_unicode_files_and_ignores_library_trash() {
        let root = TestDir::new("creator-library-test");
        fs::write(root.join("cảnh mở đầu.mp4"), b"video").expect("write video fixture");
        fs::write(root.join("video rỗng.mp4"), b"").expect("write empty fixture");
        fs::write(root.join("ghi chú.txt"), b"text").expect("write text fixture");
        fs::create_dir_all(root.join(".creator-trash")).expect("create trash");
        fs::write(root.join(".creator-trash").join("đã xoá.mp4"), b"trash")
            .expect("write trash fixture");

        let assets = scan_library(ScanLibraryInput {
            folder: root.to_string_lossy().into_owned(),
            limit: Some(10),
        })
        .expect("scan library")
        .assets;

        assert_eq!(assets.len(), 3);
        assert!(assets
            .iter()
            .any(|asset| asset.name == "cảnh mở đầu.mp4" && asset.kind == "video"));
        assert!(assets
            .iter()
            .any(|asset| asset.name == "ghi chú.txt" && asset.kind == "other"));
        assert!(assets
            .iter()
            .any(|asset| asset.name == "video rỗng.mp4" && asset.size_bytes == 0));
    }

    #[test]
    fn scans_every_regular_file_and_classifies_unknown_formats_as_other() {
        let root = TestDir::new("creator-library-all-files");
        fs::write(root.join("giao-diện.tsx"), b"export function App() {}")
            .expect("write code fixture");
        fs::write(root.join("bản-lưu.zip"), b"PK\x03\x04").expect("write binary fixture");
        fs::write(root.join("README"), b"").expect("write empty fixture");

        let assets = scan_library(ScanLibraryInput {
            folder: root.to_string_lossy().into_owned(),
            limit: Some(10),
        })
        .expect("scan every regular file")
        .assets;

        assert_eq!(assets.len(), 3);
        assert!(assets.iter().all(|asset| asset.kind == "other"));
        assert!(assets
            .iter()
            .any(|asset| asset.name == "README" && asset.size_bytes == 0));
    }

    #[test]
    fn scans_regular_files_deeper_than_twelve_levels() {
        let root = TestDir::new("creator-library-deep-files");
        let deep_folder = (0..12).fold(root.to_path_buf(), |path, index| {
            path.join(format!("cấp-{index}"))
        });
        fs::create_dir_all(&deep_folder).expect("create deep Library fixture");
        fs::write(deep_folder.join("không-được-bỏ-sót.txt"), b"deep").expect("write deep fixture");

        let assets = scan_library(ScanLibraryInput {
            folder: root.to_string_lossy().into_owned(),
            limit: Some(10),
        })
        .expect("scan deep Library file")
        .assets;

        assert!(assets
            .iter()
            .any(|asset| asset.name == "không-được-bỏ-sót.txt"));
    }

    #[test]
    fn accepts_full_shared_library_catalog_limit() {
        let root = TestDir::new("creator-library-limit-test");
        fs::write(root.join("ảnh.jpg"), b"image").expect("write image fixture");

        let assets = scan_library(ScanLibraryInput {
            folder: root.to_string_lossy().into_owned(),
            limit: Some(25_000),
        })
        .expect("scan full shared Library catalog")
        .assets;

        assert_eq!(assets.len(), 1);
        assert_eq!(assets[0].kind, "image");
    }

    #[test]
    fn returns_newest_modified_file_first() {
        let root = TestDir::new("creator-library-newest-first");
        fs::write(root.join("a-old.jpg"), b"old").expect("write old fixture");
        std::thread::sleep(std::time::Duration::from_millis(20));
        fs::write(root.join("z-new.jpg"), b"new").expect("write new fixture");

        let assets = scan_library(ScanLibraryInput {
            folder: root.to_string_lossy().into_owned(),
            limit: Some(10),
        })
        .expect("scan newest-first library")
        .assets;

        assert_eq!(
            assets
                .iter()
                .map(|asset| asset.name.as_str())
                .collect::<Vec<_>>(),
            ["z-new.jpg", "a-old.jpg",]
        );
    }

    #[test]
    fn keeps_a_bounded_top_n_with_deterministic_order() {
        let mut collector = ScanCollector::new(2);
        collector.push(ranked_asset("old.txt", 10));
        collector.push(ranked_asset("z-tie.txt", 20));
        collector.push(ranked_asset("newest.txt", 30));
        collector.push(ranked_asset("a-tie.txt", 20));

        assert_eq!(collector.retained.len(), 2);
        let result = collector.finish();
        assert_eq!(
            result
                .assets
                .iter()
                .map(|asset| asset.name.as_str())
                .collect::<Vec<_>>(),
            ["newest.txt", "a-tie.txt"]
        );
        assert!(result.partial);
        assert_eq!(result.total_entries, 4);
        assert_eq!(result.truncated_entries, 2);
        assert!(result.warnings.is_empty());
    }

    #[test]
    fn continues_after_child_errors_and_bounds_warnings() {
        let mut collector = ScanCollector::new(10);
        collector.push(ranked_asset("before.txt", 10));
        for index in 0..(MAX_SCAN_WARNINGS + 5) {
            collector.warn(
                (index != 0).then_some(Path::new("C:\\Library\\blocked")),
                format!("permission denied {index}"),
            );
        }
        collector.push(ranked_asset("after.txt", 20));

        let result = collector.finish();
        assert!(result.partial);
        assert_eq!(result.assets.len(), 2);
        assert_eq!(result.warnings.len(), MAX_SCAN_WARNINGS);
        assert_eq!(result.skipped_entries, MAX_SCAN_WARNINGS + 5);
        assert!(result.warnings[0].contains("entry không xác định"));
        assert!(result
            .warnings
            .last()
            .is_some_and(|warning| warning.contains("6 lỗi quét khác")));
    }
}
