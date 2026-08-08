use serde::{Deserialize, Serialize};
use thiserror::Error;

pub const DEFAULT_MINIMAX_MODEL: &str = "speech-2.8-hd";
pub const DEFAULT_MINIMAX_VOICE_ID: &str = "female-shaonv";
pub const MAX_RESPONSE_BYTES: usize = 65 * 1024 * 1024;
pub const MAX_AUDIO_BYTES: usize = 32 * 1024 * 1024;

const MAX_TEXT_CHARS_EXCLUSIVE: usize = 10_000;
const MAX_VOICE_ID_CHARS: usize = 160;
const SUPPORTED_MODELS: &[&str] = &[
    "speech-2.8-hd",
    "speech-2.8-turbo",
    "speech-2.6-hd",
    "speech-2.6-turbo",
    "speech-02-hd",
    "speech-02-turbo",
    "speech-01-hd",
    "speech-01-turbo",
];

#[derive(Clone, Debug, PartialEq)]
pub struct MiniMaxSettings {
    pub model: String,
    pub voice_id: String,
    pub speed: f64,
    pub volume: f64,
    pub pitch: i32,
}

impl Default for MiniMaxSettings {
    fn default() -> Self {
        Self {
            model: DEFAULT_MINIMAX_MODEL.to_owned(),
            voice_id: DEFAULT_MINIMAX_VOICE_ID.to_owned(),
            speed: 1.0,
            volume: 1.0,
            pitch: 0,
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct MiniMaxTtsRequest {
    model: String,
    text: String,
    stream: bool,
    language_boost: &'static str,
    output_format: &'static str,
    voice_setting: VoiceSetting,
    audio_setting: AudioSetting,
}

#[derive(Clone, Debug, Serialize)]
struct VoiceSetting {
    voice_id: String,
    speed: f64,
    vol: f64,
    pitch: i32,
    emotion: &'static str,
}

#[derive(Clone, Debug, Serialize)]
struct AudioSetting {
    sample_rate: u32,
    bitrate: u32,
    format: &'static str,
    channel: u8,
}

impl MiniMaxTtsRequest {
    pub fn new(
        text: impl Into<String>,
        settings: MiniMaxSettings,
    ) -> Result<Self, MiniMaxRequestError> {
        let text = text.into().trim().to_owned();
        if text.is_empty() {
            return Err(MiniMaxRequestError::EmptyText);
        }
        if text.chars().count() >= MAX_TEXT_CHARS_EXCLUSIVE {
            return Err(MiniMaxRequestError::TextTooLong {
                max_chars: MAX_TEXT_CHARS_EXCLUSIVE - 1,
            });
        }
        let model = settings.model.trim();
        if !SUPPORTED_MODELS.contains(&model) {
            return Err(MiniMaxRequestError::UnsupportedModel);
        }
        let voice_id = settings.voice_id.trim();
        if voice_id.is_empty() {
            return Err(MiniMaxRequestError::EmptyVoiceId);
        }
        if voice_id.chars().count() > MAX_VOICE_ID_CHARS {
            return Err(MiniMaxRequestError::VoiceIdTooLong {
                max_chars: MAX_VOICE_ID_CHARS,
            });
        }
        if !settings.speed.is_finite() || !(0.5..=2.0).contains(&settings.speed) {
            return Err(MiniMaxRequestError::SpeedOutOfRange);
        }
        if !settings.volume.is_finite() || !(0.0..=10.0).contains(&settings.volume) {
            return Err(MiniMaxRequestError::VolumeOutOfRange);
        }
        if !(-12..=12).contains(&settings.pitch) {
            return Err(MiniMaxRequestError::PitchOutOfRange);
        }
        Ok(Self {
            model: model.to_owned(),
            text,
            stream: false,
            language_boost: "auto",
            output_format: "hex",
            voice_setting: VoiceSetting {
                voice_id: voice_id.to_owned(),
                speed: settings.speed,
                vol: settings.volume,
                pitch: settings.pitch,
                emotion: "calm",
            },
            audio_setting: AudioSetting {
                sample_rate: 32_000,
                bitrate: 128_000,
                format: "mp3",
                channel: 1,
            },
        })
    }
}

#[derive(Debug, Error, Eq, PartialEq)]
pub enum MiniMaxRequestError {
    #[error("Nội dung đọc rỗng")]
    EmptyText,
    #[error("Nội dung đọc vượt giới hạn {max_chars} ký tự")]
    TextTooLong { max_chars: usize },
    #[error("Model MiniMax không được hỗ trợ")]
    UnsupportedModel,
    #[error("MiniMax voice_id rỗng")]
    EmptyVoiceId,
    #[error("MiniMax voice_id vượt giới hạn {max_chars} ký tự")]
    VoiceIdTooLong { max_chars: usize },
    #[error("Voice speed phải nằm trong khoảng 0.5..=2.0")]
    SpeedOutOfRange,
    #[error("Voice volume phải nằm trong khoảng 0..=10")]
    VolumeOutOfRange,
    #[error("Voice pitch phải nằm trong khoảng -12..=12")]
    PitchOutOfRange,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MiniMaxAudio {
    pub bytes: Vec<u8>,
    pub duration_ms: u64,
    pub mime: &'static str,
    pub trace_id: Option<String>,
}

#[derive(Clone, Copy)]
pub(crate) struct ResponseLimits {
    pub max_response_bytes: usize,
    pub max_audio_bytes: usize,
}

impl Default for ResponseLimits {
    fn default() -> Self {
        Self {
            max_response_bytes: MAX_RESPONSE_BYTES,
            max_audio_bytes: MAX_AUDIO_BYTES,
        }
    }
}

#[derive(Debug, Error, Eq, PartialEq)]
pub enum MiniMaxResponseError {
    #[error("Phản hồi MiniMax vượt giới hạn {max_bytes} bytes")]
    ResponseTooLarge { max_bytes: usize },
    #[error("Phản hồi MiniMax không phải JSON hợp lệ")]
    InvalidJson,
    #[error("Phản hồi MiniMax thiếu base_resp.status_code")]
    MissingBaseStatus,
    #[error("MiniMax từ chối yêu cầu ({status_code}): {status_msg}")]
    ApiRejected {
        status_code: i64,
        status_msg: String,
    },
    #[error("Phản hồi MiniMax thiếu data")]
    MissingData,
    #[error("MiniMax trả trạng thái audio chưa hoàn tất: {status:?}")]
    UnexpectedDataStatus { status: Option<i64> },
    #[error("MiniMax không trả audio")]
    MissingAudio,
    #[error("Audio MiniMax vượt giới hạn {max_bytes} bytes")]
    AudioTooLarge { max_bytes: usize },
    #[error("Audio MiniMax không phải chuỗi hex hợp lệ")]
    InvalidAudioHex,
    #[error("Audio MiniMax không có header MP3 hợp lệ")]
    InvalidAudioFormat,
    #[error("Phản hồi MiniMax thiếu thời lượng audio hợp lệ")]
    MissingAudioDuration,
}

#[derive(Deserialize)]
struct RawResponse {
    data: Option<RawData>,
    extra_info: Option<RawExtraInfo>,
    trace_id: Option<String>,
    base_resp: Option<RawBaseResponse>,
}

#[derive(Deserialize)]
struct RawData {
    audio: Option<String>,
    status: Option<i64>,
}

#[derive(Deserialize)]
struct RawExtraInfo {
    audio_length: Option<u64>,
}

#[derive(Deserialize)]
struct RawBaseResponse {
    status_code: Option<i64>,
    status_msg: Option<String>,
}

pub fn parse_response(bytes: &[u8]) -> Result<MiniMaxAudio, MiniMaxResponseError> {
    parse_response_with_limits(bytes, ResponseLimits::default())
}

pub(crate) fn parse_response_with_limits(
    bytes: &[u8],
    limits: ResponseLimits,
) -> Result<MiniMaxAudio, MiniMaxResponseError> {
    if bytes.len() > limits.max_response_bytes {
        return Err(MiniMaxResponseError::ResponseTooLarge {
            max_bytes: limits.max_response_bytes,
        });
    }
    let raw: RawResponse =
        serde_json::from_slice(bytes).map_err(|_| MiniMaxResponseError::InvalidJson)?;
    let base = raw
        .base_resp
        .ok_or(MiniMaxResponseError::MissingBaseStatus)?;
    let status_code = base
        .status_code
        .ok_or(MiniMaxResponseError::MissingBaseStatus)?;
    if status_code != 0 {
        return Err(MiniMaxResponseError::ApiRejected {
            status_code,
            status_msg: truncate_message(base.status_msg.as_deref().unwrap_or("unknown")),
        });
    }
    let data = raw.data.ok_or(MiniMaxResponseError::MissingData)?;
    if data.status != Some(2) {
        return Err(MiniMaxResponseError::UnexpectedDataStatus {
            status: data.status,
        });
    }
    let audio_hex = data
        .audio
        .filter(|value| !value.is_empty())
        .ok_or(MiniMaxResponseError::MissingAudio)?;
    if audio_hex.len() > limits.max_audio_bytes.saturating_mul(2) {
        return Err(MiniMaxResponseError::AudioTooLarge {
            max_bytes: limits.max_audio_bytes,
        });
    }
    let audio = hex::decode(audio_hex).map_err(|_| MiniMaxResponseError::InvalidAudioHex)?;
    if audio.len() > limits.max_audio_bytes {
        return Err(MiniMaxResponseError::AudioTooLarge {
            max_bytes: limits.max_audio_bytes,
        });
    }
    if !looks_like_mp3(&audio) {
        return Err(MiniMaxResponseError::InvalidAudioFormat);
    }
    let duration_ms = raw
        .extra_info
        .and_then(|extra| extra.audio_length)
        .filter(|duration| *duration > 0)
        .ok_or(MiniMaxResponseError::MissingAudioDuration)?;
    Ok(MiniMaxAudio {
        bytes: audio,
        duration_ms,
        mime: "audio/mpeg",
        trace_id: raw.trace_id,
    })
}

fn truncate_message(message: &str) -> String {
    message.chars().take(300).collect()
}

fn looks_like_mp3(bytes: &[u8]) -> bool {
    (bytes.len() >= 10 && bytes.starts_with(b"ID3"))
        || (bytes.len() >= 4 && bytes[0] == 0xff && bytes[1] & 0xe0 == 0xe0)
}

#[cfg(test)]
mod tests {
    use super::{MiniMaxSettings, MiniMaxTtsRequest};

    #[test]
    fn request_defaults_to_calm_delivery() {
        let request =
            MiniMaxTtsRequest::new("Xin chào", MiniMaxSettings::default()).expect("valid request");
        let json = serde_json::to_value(request).expect("serialize request");

        assert_eq!(
            json["voice_setting"]["voice_id"],
            "female-shaonv"
        );
        assert_eq!(json["voice_setting"]["emotion"], "calm");
    }
}
