use serde::Deserialize;

#[derive(Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TemporalManifestStatus {
    Building,
    Ready,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TemporalAnalysisStatus {
    Building,
    Complete,
    Partial,
    Failed,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TemporalCellStatus {
    Decoded,
    Error,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum TemporalCellError {
    MetadataUnavailable,
    CodecUnsupported,
    FrameUnavailable,
    DecodeFailed,
    Timeout,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TemporalManifest {
    pub version: u32,
    pub status: TemporalManifestStatus,
    pub generation_input_hash: String,
    pub total_unique_video_assets: usize,
    pub attempted_video_assets: usize,
    pub analyzed_video_assets: usize,
    pub truncated: bool,
    pub sources: Vec<TemporalSource>,
    pub sheets: Vec<TemporalSheet>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TemporalSource {
    pub asset_id: String,
    pub path: String,
    pub size_bytes: u64,
    pub modified_at_ms: u128,
    pub analysis_status: TemporalAnalysisStatus,
    pub first_timestamp_sec: Option<f64>,
    pub duration_sec: Option<f64>,
    pub candidates: Vec<TemporalCandidate>,
    pub sample_times_sec: Vec<f64>,
    pub sample_candidate_ids: Vec<String>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TemporalCandidate {
    pub id: String,
    pub start_sec: f64,
    pub end_sec: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TemporalSheet {
    pub asset_id: String,
    pub file_name: String,
    pub sha256: String,
    pub byte_length: u64,
    pub status: TemporalAnalysisStatus,
    pub usable: bool,
    pub cells: Vec<TemporalCell>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TemporalCell {
    pub index: usize,
    pub candidate_id: Option<String>,
    pub timestamp_sec: Option<f64>,
    pub status: TemporalCellStatus,
    pub error: Option<TemporalCellError>,
}
