use crate::domain::{
    CreatorProject, DirectorPlanStatus, ExportFormat, ExportRecord, StudioWorkflowRunStatus,
};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use uuid::Uuid;

const MAX_HEADER_BYTES: u64 = 16;

pub fn append_verified_export(
    mut project: CreatorProject,
    requested_path: &Path,
    exported_at_ms: u64,
) -> Result<CreatorProject, String> {
    project.validate()?;
    let director_is_current = project.director_plan.as_ref().is_some_and(|plan| {
        plan.status == DirectorPlanStatus::Ready
            && plan.generation_input_hash == project.current_input_hash
    });
    let workflow_is_current = project.workflow.as_ref().is_some_and(|selection| {
        project.workflow_runs.iter().rev().any(|run| {
            run.status == StudioWorkflowRunStatus::Ready
                && run.input_hash == project.current_input_hash
                && &run.workflow == selection
        })
    });
    if !director_is_current && !workflow_is_current {
        return Err("Bản dựng chưa ready hoặc đã stale; không ghi export".to_owned());
    }
    if exported_at_ms == 0 {
        return Err("Thời điểm export không hợp lệ".to_owned());
    }
    let path = verified_regular_file(requested_path)?;
    let format = verified_format(&path)?;
    project.export_records.push(ExportRecord {
        id: Uuid::new_v4().to_string(),
        path: path.to_string_lossy().into_owned(),
        format,
        generation_input_hash: project.current_input_hash.clone(),
        exported_at_ms,
    });
    project.validate()?;
    Ok(project)
}

fn verified_regular_file(path: &Path) -> Result<PathBuf, String> {
    if !path.is_absolute() {
        return Err("Đường dẫn export phải là absolute path".to_owned());
    }
    let link_metadata =
        fs::symlink_metadata(path).map_err(|_| "Không đọc được file export đã lưu".to_owned())?;
    if link_metadata.file_type().is_symlink()
        || !link_metadata.is_file()
        || link_metadata.len() == 0
    {
        return Err("File export rỗng, không phải regular file hoặc là symlink".to_owned());
    }
    let canonical = path
        .canonicalize()
        .map_err(|_| "Không canonicalize được file export".to_owned())?;
    canonical
        .is_file()
        .then_some(canonical)
        .ok_or_else(|| "File export không còn tồn tại".to_owned())
}

fn verified_format(path: &Path) -> Result<ExportFormat, String> {
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .map(str::to_ascii_lowercase)
        .ok_or_else(|| "File export thiếu extension".to_owned())?;
    let mut header = Vec::new();
    fs::File::open(path)
        .map_err(|_| "Không mở được file export".to_owned())?
        .take(MAX_HEADER_BYTES)
        .read_to_end(&mut header)
        .map_err(|_| "Không đọc được header file export".to_owned())?;
    match extension.as_str() {
        "mp4" if header.len() >= 8 && &header[4..8] == b"ftyp" => Ok(ExportFormat::Mp4),
        "webm" if header.starts_with(&[0x1a, 0x45, 0xdf, 0xa3]) => Ok(ExportFormat::Webm),
        "mp4" | "webm" => Err("Header file không khớp định dạng export".to_owned()),
        _ => Err("Creator Studio chỉ ghi lịch sử MP4 hoặc WebM".to_owned()),
    }
}

#[cfg(test)]
#[path = "export_records_tests.rs"]
mod tests;
