use crate::vertex_auth::{access_token, load_adc, project_id};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;

const PRIMARY_MODEL: &str = "gemini-3-pro-image-preview";
const FALLBACK_MODEL: &str = "gemini-2.5-flash-image";
const MAX_IMAGE_CHARS: usize = 48 * 1024 * 1024;
const MAX_PROMPT_CHARS: usize = 2_000;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LibraryImageEditInput {
    image_base64: String,
    mime_type: Option<String>,
    prompt: String,
    mask_base64: Option<String>,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LibraryImageEditResult {
    data_url: String,
    model: String,
}

struct InlineImage<'a> {
    mime_type: &'a str,
    data: &'a str,
}

fn split_data_url<'a>(value: &'a str, fallback_mime: &'a str) -> Result<InlineImage<'a>, String> {
    if let Some(rest) = value.strip_prefix("data:") {
        let (meta, data) = rest
            .split_once(',')
            .ok_or_else(|| "Data URL ảnh không hợp lệ".to_owned())?;
        let mime_type = meta
            .strip_suffix(";base64")
            .ok_or_else(|| "Ảnh phải dùng data URL base64".to_owned())?;
        if !matches!(mime_type, "image/png" | "image/jpeg" | "image/webp") || data.is_empty() {
            return Err("Định dạng ảnh AI chỉ hỗ trợ PNG, JPEG hoặc WebP".to_owned());
        }
        return Ok(InlineImage { mime_type, data });
    }
    if value.is_empty() {
        return Err("Thiếu ảnh đầu vào".to_owned());
    }
    if !matches!(fallback_mime, "image/png" | "image/jpeg" | "image/webp") {
        return Err("Định dạng ảnh AI chỉ hỗ trợ PNG, JPEG hoặc WebP".to_owned());
    }
    Ok(InlineImage {
        mime_type: fallback_mime,
        data: value,
    })
}

fn validate_input(input: &LibraryImageEditInput) -> Result<(), String> {
    if input.image_base64.len() > MAX_IMAGE_CHARS
        || input
            .mask_base64
            .as_ref()
            .is_some_and(|value| value.len() > MAX_IMAGE_CHARS)
    {
        return Err("Ảnh sửa AI vượt giới hạn 48 MiB".to_owned());
    }
    let prompt = input.prompt.trim();
    if prompt.is_empty() || prompt.chars().count() > MAX_PROMPT_CHARS {
        return Err("Prompt sửa ảnh phải có 1..2000 ký tự".to_owned());
    }
    split_data_url(
        &input.image_base64,
        input.mime_type.as_deref().unwrap_or("image/png"),
    )?;
    if let Some(mask) = &input.mask_base64 {
        split_data_url(mask, "image/png")?;
    }
    Ok(())
}

fn build_payload(input: &LibraryImageEditInput) -> Result<Value, String> {
    validate_input(input)?;
    let image = split_data_url(
        &input.image_base64,
        input.mime_type.as_deref().unwrap_or("image/png"),
    )?;
    let mut parts = vec![
        json!({ "text": format!(
            "Chỉnh sửa ảnh theo yêu cầu sau, giữ phong cách, ánh sáng và chất lượng ảnh gốc: {}",
            input.prompt.trim()
        ) }),
        json!({ "inlineData": { "mimeType": image.mime_type, "data": image.data } }),
    ];
    if let Some(mask) = &input.mask_base64 {
        let mask = split_data_url(mask, "image/png")?;
        parts.push(json!({ "text": "Ảnh thứ hai là MẶT NẠ. CHỈ chỉnh sửa ở vùng MÀU TRẮNG; giữ NGUYÊN toàn bộ phần còn lại khớp liền mạch." }));
        parts.push(json!({ "inlineData": { "mimeType": mask.mime_type, "data": mask.data } }));
    }
    Ok(json!({
        "contents": [{ "role": "user", "parts": parts }],
        "generationConfig": { "responseModalities": ["IMAGE"] }
    }))
}

fn parse_image_response(value: &Value, model: &str) -> Result<LibraryImageEditResult, String> {
    let parts = value["candidates"][0]["content"]["parts"]
        .as_array()
        .ok_or_else(|| format!("{model} không trả về ảnh"))?;
    for part in parts {
        let inline = part.get("inlineData").or_else(|| part.get("inline_data"));
        if let Some(data) = inline
            .and_then(|value| value.get("data"))
            .and_then(Value::as_str)
        {
            let mime = inline
                .and_then(|value| value.get("mimeType").or_else(|| value.get("mime_type")))
                .and_then(Value::as_str)
                .unwrap_or("image/png");
            return Ok(LibraryImageEditResult {
                data_url: format!("data:{mime};base64,{data}"),
                model: model.to_owned(),
            });
        }
    }
    let detail = parts
        .iter()
        .filter_map(|part| part.get("text").and_then(Value::as_str))
        .collect::<String>();
    Err(if detail.trim().is_empty() {
        format!("{model} không trả về ảnh")
    } else {
        format!(
            "{model} không trả ảnh: {}",
            detail.chars().take(300).collect::<String>()
        )
    })
}

async fn call_model(
    client: &Client,
    token: &str,
    project: &str,
    model: &str,
    payload: &Value,
) -> Result<LibraryImageEditResult, (u16, String)> {
    let response = client
        .post(format!(
            "https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/publishers/google/models/{model}:generateContent"
        ))
        .bearer_auth(token)
        .header("x-goog-user-project", project)
        .json(payload)
        .send()
        .await
        .map_err(|error| (0, format!("Không gọi được Vertex sửa ảnh: {error}")))?;
    let status = response.status().as_u16();
    if !response.status().is_success() {
        let detail = response.text().await.unwrap_or_default();
        return Err((
            status,
            format!(
                "{model} HTTP {status}: {}",
                detail.chars().take(800).collect::<String>()
            ),
        ));
    }
    let value = response
        .json::<Value>()
        .await
        .map_err(|_| (status, format!("{model} trả JSON không hợp lệ")))?;
    parse_image_response(&value, model).map_err(|error| (status, error))
}

#[tauri::command]
pub async fn library_image_edit(
    input: LibraryImageEditInput,
) -> Result<LibraryImageEditResult, String> {
    let payload = build_payload(&input)?;
    let adc = load_adc()?;
    let project = project_id(&adc)?;
    let client = Client::builder()
        .timeout(Duration::from_secs(150))
        .build()
        .map_err(|_| "Không tạo được HTTP client sửa ảnh".to_owned())?;
    let token = access_token(&client, &adc).await?;
    match call_model(&client, &token, &project, PRIMARY_MODEL, &payload).await {
        Ok(result) => Ok(result),
        Err((status, _)) if matches!(status, 400..=404 | 429) => {
            call_model(&client, &token, &project, FALLBACK_MODEL, &payload)
                .await
                .map_err(|(_, error)| error)
        }
        Err((_, error)) => Err(error),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input(mask: Option<&str>) -> LibraryImageEditInput {
        LibraryImageEditInput {
            image_base64: "data:image/png;base64,AAA".to_owned(),
            mime_type: None,
            prompt: "làm sáng ảnh".to_owned(),
            mask_base64: mask.map(str::to_owned),
        }
    }

    #[test]
    fn payload_keeps_image_then_optional_mask_order() {
        let payload = build_payload(&input(Some("data:image/png;base64,BBB"))).unwrap();
        let parts = payload["contents"][0]["parts"].as_array().unwrap();
        assert_eq!(parts.len(), 4);
        assert_eq!(parts[1]["inlineData"]["data"], "AAA");
        assert_eq!(parts[3]["inlineData"]["data"], "BBB");
    }

    #[test]
    fn rejects_non_image_or_empty_prompt_before_network() {
        let mut invalid = input(None);
        invalid.image_base64 = "data:text/plain;base64,AAA".to_owned();
        assert!(build_payload(&invalid).is_err());
        invalid.image_base64 = "data:image/png;base64,AAA".to_owned();
        invalid.prompt = "  ".to_owned();
        assert!(build_payload(&invalid).is_err());
    }

    #[test]
    fn parses_vertex_inline_image_response() {
        let value = json!({
            "candidates": [{ "content": { "parts": [{
                "inlineData": { "mimeType": "image/webp", "data": "RESULT" }
            }] } }]
        });
        assert_eq!(
            parse_image_response(&value, PRIMARY_MODEL).unwrap(),
            LibraryImageEditResult {
                data_url: "data:image/webp;base64,RESULT".to_owned(),
                model: PRIMARY_MODEL.to_owned(),
            }
        );
    }
}
