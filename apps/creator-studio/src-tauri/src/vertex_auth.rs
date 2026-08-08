use reqwest::Client;
use serde::Deserialize;
use std::path::PathBuf;

#[derive(Debug, Deserialize)]
pub(crate) struct AuthorizedUserAdc {
    client_id: String,
    client_secret: String,
    refresh_token: String,
    quota_project_id: Option<String>,
}

#[derive(Debug, Deserialize)]
struct TokenResponse {
    access_token: String,
}

fn adc_path() -> Result<PathBuf, String> {
    if let Some(path) = std::env::var_os("GOOGLE_APPLICATION_CREDENTIALS") {
        return Ok(PathBuf::from(path));
    }
    std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .map(|root| root.join("gcloud/application_default_credentials.json"))
        .ok_or_else(|| "Không tìm thấy APPDATA để đọc Google ADC".to_owned())
}

pub(crate) fn load_adc() -> Result<AuthorizedUserAdc, String> {
    let path = adc_path()?;
    let bytes = std::fs::read(&path).map_err(|_| {
        "Creator cần Google ADC (gcloud auth application-default login)".to_owned()
    })?;
    serde_json::from_slice(&bytes)
        .map_err(|_| "Google ADC không phải authorized_user hợp lệ".to_owned())
}

pub(crate) fn project_id(adc: &AuthorizedUserAdc) -> Result<String, String> {
    std::env::var("VERTEX_PROJECT")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .or_else(|| adc.quota_project_id.clone())
        .ok_or_else(|| "Google ADC thiếu quota_project_id".to_owned())
}

pub(crate) async fn access_token(
    client: &Client,
    adc: &AuthorizedUserAdc,
) -> Result<String, String> {
    let response = client
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("client_id", adc.client_id.as_str()),
            ("client_secret", adc.client_secret.as_str()),
            ("refresh_token", adc.refresh_token.as_str()),
            ("grant_type", "refresh_token"),
        ])
        .send()
        .await
        .map_err(|error| format!("Không lấy được Google access token: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("Google access token HTTP {}", response.status()));
    }
    let token = response
        .json::<TokenResponse>()
        .await
        .map_err(|_| "Google access token response không hợp lệ".to_owned())?;
    if token.access_token.trim().is_empty() {
        return Err("Google access token rỗng".to_owned());
    }
    Ok(token.access_token)
}
