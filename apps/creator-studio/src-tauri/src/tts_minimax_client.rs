use crate::tts_credentials::{
    load_minimax_api_key, normalize_api_key, redact_secret, MiniMaxCredentialError,
};
use crate::tts_job_types::{TtsSynthFuture, TtsSynthesizer};
use crate::tts_minimax::{
    parse_response, MiniMaxAudio, MiniMaxResponseError, MiniMaxTtsRequest, MAX_RESPONSE_BYTES,
};
use std::time::Duration;
use thiserror::Error;

pub const MINIMAX_T2A_ENDPOINT: &str = "https://api.minimax.io/v1/t2a_v2";

const REQUEST_TIMEOUT: Duration = Duration::from_secs(120);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);

pub struct MiniMaxClient {
    http: reqwest::Client,
}

impl MiniMaxClient {
    pub fn new() -> Result<Self, MiniMaxClientError> {
        let http = reqwest::Client::builder()
            .connect_timeout(CONNECT_TIMEOUT)
            .timeout(REQUEST_TIMEOUT)
            .user_agent("Creator-Creator-Studio/0.1")
            .build()
            .map_err(|_| MiniMaxClientError::ClientUnavailable)?;
        Ok(Self { http })
    }

    pub async fn synthesize(
        &self,
        request: &MiniMaxTtsRequest,
    ) -> Result<MiniMaxAudio, MiniMaxClientError> {
        let api_key = load_minimax_api_key()?;
        self.synthesize_with_api_key(&api_key, request).await
    }

    pub(crate) async fn synthesize_with_api_key(
        &self,
        api_key: &str,
        request: &MiniMaxTtsRequest,
    ) -> Result<MiniMaxAudio, MiniMaxClientError> {
        let api_key = normalize_api_key(api_key);
        if api_key.is_empty() {
            return Err(MiniMaxCredentialError::Missing.into());
        }
        let mut response = self
            .http
            .post(MINIMAX_T2A_ENDPOINT)
            .bearer_auth(&api_key)
            .json(request)
            .send()
            .await
            .map_err(|error| MiniMaxClientError::RequestFailed {
                timeout: error.is_timeout(),
            })?;
        if !response.status().is_success() {
            return Err(MiniMaxClientError::HttpStatus {
                status: response.status().as_u16(),
            });
        }
        if response
            .content_length()
            .is_some_and(|size| size > MAX_RESPONSE_BYTES as u64)
        {
            return Err(MiniMaxClientError::ResponseTooLarge);
        }
        let mut body = Vec::new();
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|_| MiniMaxClientError::ResponseRead)?
        {
            if body.len().saturating_add(chunk.len()) > MAX_RESPONSE_BYTES {
                return Err(MiniMaxClientError::ResponseTooLarge);
            }
            body.extend_from_slice(&chunk);
        }
        parse_response(&body).map_err(|error| MiniMaxClientError::from_response(error, &api_key))
    }
}

impl TtsSynthesizer for MiniMaxClient {
    fn synthesize<'a>(&'a self, request: &'a MiniMaxTtsRequest) -> TtsSynthFuture<'a> {
        Box::pin(async move {
            MiniMaxClient::synthesize(self, request)
                .await
                .map_err(|error| error.to_string())
        })
    }
}

#[derive(Debug, Error)]
pub enum MiniMaxClientError {
    #[error(transparent)]
    Credential(#[from] MiniMaxCredentialError),
    #[error("Không khởi tạo được HTTP client MiniMax")]
    ClientUnavailable,
    #[error("Không gọi được MiniMax T2A{suffix}", suffix = if *.timeout { " do quá thời gian" } else { "" })]
    RequestFailed { timeout: bool },
    #[error("MiniMax T2A trả HTTP {status}")]
    HttpStatus { status: u16 },
    #[error("Không đọc được phản hồi MiniMax")]
    ResponseRead,
    #[error("Phản hồi MiniMax vượt giới hạn an toàn")]
    ResponseTooLarge,
    #[error("Phản hồi MiniMax không hợp lệ: {0}")]
    InvalidResponse(String),
}

impl MiniMaxClientError {
    pub(crate) fn from_response(error: MiniMaxResponseError, api_key: &str) -> Self {
        Self::InvalidResponse(redact_secret(&error.to_string(), api_key))
    }
}
