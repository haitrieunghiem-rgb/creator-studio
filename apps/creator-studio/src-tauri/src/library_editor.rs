use crate::asset_provenance::verify_library_folder;
use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::http::HeaderMap;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::AppHandle;
use tauri_plugin_fs::FsExt;
use tauri_plugin_shell::ShellExt;

const MAX_SOURCE_BYTES: u64 = 128 * 1024 * 1024;
const MAX_OUTPUT_BYTES: usize = 64 * 1024 * 1024;
const HEADER_ROOT: &str = "x-creator-library-root";
const HEADER_SOURCE: &str = "x-creator-library-source";
const HEADER_NAME: &str = "x-creator-library-name";

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LibraryImageReadInput {
    root: String,
    path: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryEditedImageSaveResult {
    output_path: String,
}

fn image_mime(path: &Path) -> Option<&'static str> {
    match path
        .extension()?
        .to_string_lossy()
        .to_ascii_lowercase()
        .as_str()
    {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "webp" => Some("image/webp"),
        "gif" => Some("image/gif"),
        "bmp" => Some("image/bmp"),
        "avif" => Some("image/avif"),
        "psd" => Some("image/vnd.adobe.photoshop"),
        _ => None,
    }
}

fn validate_image_source(
    root: &Path,
    requested: &Path,
    is_allowed: impl Fn(&Path) -> bool,
) -> Result<PathBuf, String> {
    let root = root
        .canonicalize()
        .map_err(|_| "Không canonicalize được Library".to_owned())?;
    let link = fs::symlink_metadata(requested)
        .map_err(|_| "Không đọc được ảnh cần chỉnh sửa".to_owned())?;
    if link.file_type().is_symlink() || !link.is_file() || link.len() == 0 {
        return Err("Ảnh phải là regular file không rỗng, không symlink".to_owned());
    }
    if link.len() > MAX_SOURCE_BYTES {
        return Err("Ảnh nguồn vượt giới hạn 128 MiB".to_owned());
    }
    let source = requested
        .canonicalize()
        .map_err(|_| "Không canonicalize được ảnh".to_owned())?;
    if image_mime(&source).is_none() {
        return Err("Định dạng ảnh không được hỗ trợ".to_owned());
    }
    if !source.starts_with(&root) && !is_allowed(&source) {
        return Err("Ảnh nằm ngoài Library hoặc chưa được chọn qua hộp thoại Creator".to_owned());
    }
    Ok(source)
}

async fn read_image_bytes(app: &AppHandle, source: &Path) -> Result<Vec<u8>, String> {
    if source
        .extension()
        .is_some_and(|value| value.eq_ignore_ascii_case("psd"))
    {
        let output = app
            .shell()
            .sidecar("ffmpeg")
            .map_err(|error| format!("Không tìm thấy FFmpeg để đọc PSD: {error}"))?
            .args([
                "-hide_banner",
                "-loglevel",
                "error",
                "-i",
                &source.to_string_lossy(),
                "-frames:v",
                "1",
                "-f",
                "image2pipe",
                "-vcodec",
                "png",
                "pipe:1",
            ])
            .output()
            .await
            .map_err(|error| format!("Không dẹt được PSD: {error}"))?;
        if !output.status.success() {
            return Err(format!(
                "Không dẹt được PSD: {}",
                String::from_utf8_lossy(&output.stderr)
                    .lines()
                    .rev()
                    .take(3)
                    .collect::<Vec<_>>()
                    .join(" | ")
            ));
        }
        if output.stdout.is_empty() || output.stdout.len() > MAX_OUTPUT_BYTES {
            return Err("PNG dẹt từ PSD rỗng hoặc vượt 64 MiB".to_owned());
        }
        return Ok(output.stdout);
    }
    fs::read(source).map_err(|error| format!("Không đọc được ảnh: {error}"))
}

fn decoded_header(headers: &HeaderMap, name: &str) -> Result<String, String> {
    let encoded = headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .ok_or_else(|| format!("Thiếu header {name}"))?;
    url::form_urlencoded::parse(format!("value={encoded}").as_bytes())
        .next()
        .map(|(_, value)| value.into_owned())
        .ok_or_else(|| format!("Header {name} không hợp lệ"))
}

fn safe_output_stem(value: &str) -> Result<String, String> {
    let trimmed = value.trim();
    let stem = trimmed
        .strip_suffix(".png")
        .or_else(|| trimmed.strip_suffix(".PNG"))
        .unwrap_or(trimmed);
    if stem.is_empty()
        || stem.chars().count() > 120
        || stem.chars().any(|ch| {
            ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
        })
        || stem.ends_with([' ', '.'])
    {
        return Err("Tên ảnh xuất không hợp lệ".to_owned());
    }
    Ok(stem.to_owned())
}

fn write_unique_png(root: &Path, stem: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    if bytes.len() < 8 || bytes[..8] != [137, 80, 78, 71, 13, 10, 26, 10] {
        return Err("Output editor không phải PNG hợp lệ".to_owned());
    }
    if bytes.len() > MAX_OUTPUT_BYTES {
        return Err("Ảnh xuất vượt giới hạn 64 MiB".to_owned());
    }
    let output_dir = root.join("Edited");
    fs::create_dir_all(&output_dir)
        .map_err(|error| format!("Không tạo được thư mục Edited: {error}"))?;
    for index in 0..=10_000 {
        let name = if index == 0 {
            format!("{stem}.png")
        } else {
            format!("{stem}-{index}.png")
        };
        let output = output_dir.join(name);
        let file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&output);
        let mut file = match file {
            Ok(file) => file,
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(format!("Không tạo được ảnh xuất: {error}")),
        };
        file.write_all(bytes)
            .and_then(|_| file.sync_all())
            .map_err(|error| format!("Không ghi được ảnh xuất: {error}"))?;
        return Ok(output);
    }
    Err("Không tìm được tên ảnh xuất chưa tồn tại".to_owned())
}

#[tauri::command]
pub async fn library_image_read(
    app: AppHandle,
    input: LibraryImageReadInput,
) -> Result<Response, String> {
    let root = verify_library_folder(&app, &input.root).map_err(|error| error.to_string())?;
    let source = validate_image_source(&root, Path::new(&input.path), |path| {
        app.fs_scope().is_allowed(path)
    })?;
    Ok(Response::new(read_image_bytes(&app, &source).await?))
}

#[tauri::command]
pub fn library_edited_image_save(
    app: AppHandle,
    request: Request<'_>,
) -> Result<LibraryEditedImageSaveResult, String> {
    let root_value = decoded_header(request.headers(), HEADER_ROOT)?;
    let source_value = decoded_header(request.headers(), HEADER_SOURCE)?;
    let name = safe_output_stem(&decoded_header(request.headers(), HEADER_NAME)?)?;
    let root = verify_library_folder(&app, &root_value).map_err(|error| error.to_string())?;
    validate_image_source(&root, Path::new(&source_value), |path| {
        app.fs_scope().is_allowed(path)
    })?;
    let bytes = match request.body() {
        InvokeBody::Raw(bytes) => bytes.as_slice(),
        InvokeBody::Json(_) => return Err("Ảnh xuất phải gửi qua raw IPC".to_owned()),
    };
    let output = write_unique_png(&root, &name, bytes)?;
    Ok(LibraryEditedImageSaveResult {
        output_path: output.to_string_lossy().into_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const PNG: &[u8] = &[137, 80, 78, 71, 13, 10, 26, 10, 1];

    #[test]
    fn validates_scoped_images_and_rejects_unapproved_outside_path() {
        let root = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        let inside = root.path().join("ảnh.PNG");
        let external = outside.path().join("ngoài.webp");
        fs::write(&inside, PNG).unwrap();
        fs::write(&external, PNG).unwrap();

        assert!(validate_image_source(root.path(), &inside, |_| false).is_ok());
        assert!(validate_image_source(root.path(), &external, |_| false).is_err());
        assert!(validate_image_source(root.path(), &external, |_| true).is_ok());
    }

    #[test]
    fn writes_png_without_overwriting_existing_output() {
        let root = tempfile::tempdir().unwrap();
        let first = write_unique_png(root.path(), "ghép ảnh", PNG).unwrap();
        let second = write_unique_png(root.path(), "ghép ảnh", PNG).unwrap();

        assert_eq!(first.file_name().unwrap(), "ghép ảnh.png");
        assert_eq!(second.file_name().unwrap(), "ghép ảnh-1.png");
        assert_eq!(fs::read(second).unwrap(), PNG);
    }

    #[test]
    fn output_name_and_png_magic_are_strict() {
        assert_eq!(safe_output_stem("  ảnh đẹp.png ").unwrap(), "ảnh đẹp");
        assert!(safe_output_stem("../ảnh").is_err());
        let root = tempfile::tempdir().unwrap();
        assert!(write_unique_png(root.path(), "ảnh", b"not-png").is_err());
    }

    #[test]
    fn psd_is_an_supported_image_source() {
        assert_eq!(
            image_mime(Path::new("layout.PSD")),
            Some("image/vnd.adobe.photoshop")
        );
    }
}
