use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;
use thiserror::Error;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWriteExt};
use tokio::process::Command;

const MAX_PROMPT_BYTES: usize = 1024 * 1024;
const MAX_STDOUT_BYTES: usize = 4 * 1024 * 1024;
const MAX_STDERR_BYTES: usize = 256 * 1024;

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Serialize)]
pub struct CodexUsage {
    #[serde(rename = "inputTokens", alias = "input_tokens")]
    pub input_tokens: u64,
    #[serde(rename = "cachedInputTokens", alias = "cached_input_tokens")]
    pub cached_input_tokens: u64,
    #[serde(rename = "outputTokens", alias = "output_tokens")]
    pub output_tokens: u64,
    #[serde(
        default,
        rename = "reasoningOutputTokens",
        alias = "reasoning_output_tokens"
    )]
    pub reasoning_output_tokens: u64,
}

impl CodexUsage {
    pub fn total_tokens(self) -> u64 {
        // Codex reports reasoning_output_tokens as a breakdown of output_tokens.
        self.input_tokens.saturating_add(self.output_tokens)
    }
}

#[derive(Debug, PartialEq)]
pub struct CodexRun {
    pub output: Vec<u8>,
    pub usage: CodexUsage,
}

#[derive(Debug, Error)]
pub enum CodexCliError {
    #[error("Không tìm thấy Codex native binary. Hãy cài Codex CLI hoặc đặt CODEX_NATIVE_BIN")]
    NotFound,
    #[error("Không thể khởi chạy Codex: {0}")]
    Spawn(std::io::Error),
    #[error("Không thể gửi prompt cho Codex: {0}")]
    Write(std::io::Error),
    #[error("Codex không mở stdin")]
    MissingStdin,
    #[error("Codex không mở {0}")]
    MissingOutput(&'static str),
    #[error("Dữ liệu {stream} của Codex vượt giới hạn {max_bytes} bytes")]
    OutputTooLarge {
        stream: &'static str,
        max_bytes: usize,
    },
    #[error("Không thể đọc {stream} của Codex: {message}")]
    ReadOutput {
        stream: &'static str,
        message: String,
    },
    #[error("Prompt gửi Codex vượt giới hạn {max_bytes} bytes")]
    PromptTooLarge { max_bytes: usize },
    #[error("Codex không hoàn tất trong {seconds} giây")]
    Timeout { seconds: u64 },
    #[error("Codex dừng với mã {code}: {message}")]
    Failed { code: String, message: String },
    #[error("Dòng JSONL của Codex không hợp lệ: {0}")]
    InvalidJsonl(String),
    #[error("Codex không trả event bắt buộc: {0}")]
    MissingEvent(&'static str),
}

pub async fn run_structured(
    cwd: &Path,
    prompt: &str,
    schema_path: &Path,
    timeout: Duration,
) -> Result<Vec<u8>, CodexCliError> {
    Ok(run_structured_tracked(cwd, prompt, schema_path, timeout)
        .await?
        .output)
}

pub async fn run_structured_tracked(
    cwd: &Path,
    prompt: &str,
    schema_path: &Path,
    timeout: Duration,
) -> Result<CodexRun, CodexCliError> {
    run_structured_tracked_with_images(cwd, prompt, schema_path, timeout, &[]).await
}

pub async fn run_structured_with_images(
    cwd: &Path,
    prompt: &str,
    schema_path: &Path,
    timeout: Duration,
    image_paths: &[PathBuf],
) -> Result<Vec<u8>, CodexCliError> {
    Ok(
        run_structured_tracked_with_images(cwd, prompt, schema_path, timeout, image_paths)
            .await?
            .output,
    )
}

pub async fn run_structured_tracked_with_images(
    cwd: &Path,
    prompt: &str,
    schema_path: &Path,
    timeout: Duration,
    image_paths: &[PathBuf],
) -> Result<CodexRun, CodexCliError> {
    if prompt.len() > MAX_PROMPT_BYTES {
        return Err(CodexCliError::PromptTooLarge {
            max_bytes: MAX_PROMPT_BYTES,
        });
    }
    let mut command = Command::new(resolve_codex_binary()?);
    command
        .arg("exec")
        .arg("--sandbox")
        .arg("read-only")
        .arg("--skip-git-repo-check")
        .arg("--ephemeral")
        .arg("--ignore-user-config")
        .arg("--json")
        .arg("--output-schema")
        .arg(schema_path)
        .arg("--color")
        .arg("never");
    for path in image_paths {
        command.arg("--image").arg(path);
    }
    command
        .arg("-")
        .current_dir(cwd)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    let mut child = command.spawn().map_err(CodexCliError::Spawn)?;
    let stdout = child
        .stdout
        .take()
        .ok_or(CodexCliError::MissingOutput("stdout"))?;
    let stderr = child
        .stderr
        .take()
        .ok_or(CodexCliError::MissingOutput("stderr"))?;
    let stdout_task = tokio::spawn(read_limited(stdout, MAX_STDOUT_BYTES));
    let stderr_task = tokio::spawn(read_limited(stderr, MAX_STDERR_BYTES));
    let mut stdin = child.stdin.take().ok_or(CodexCliError::MissingStdin)?;
    if let Err(source) = stdin.write_all(prompt.as_bytes()).await {
        drop(stdin);
        terminate(&mut child).await;
        stdout_task.abort();
        stderr_task.abort();
        return Err(CodexCliError::Write(source));
    }
    drop(stdin);

    let seconds = timeout.as_secs();
    let status = match tokio::time::timeout(timeout, child.wait()).await {
        Ok(result) => result.map_err(CodexCliError::Spawn)?,
        Err(_) => {
            terminate(&mut child).await;
            stdout_task.abort();
            stderr_task.abort();
            return Err(CodexCliError::Timeout { seconds });
        }
    };
    let stdout = collect_output(stdout_task, "stdout", MAX_STDOUT_BYTES).await?;
    let stderr = collect_output(stderr_task, "stderr", MAX_STDERR_BYTES).await?;
    if !status.success() {
        return Err(CodexCliError::Failed {
            code: status
                .code()
                .map(|value| value.to_string())
                .unwrap_or_else(|| "signal".to_owned()),
            message: tail(&String::from_utf8_lossy(&stderr), 4_000),
        });
    }
    parse_jsonl_output(&stdout)
}

fn parse_jsonl_output(bytes: &[u8]) -> Result<CodexRun, CodexCliError> {
    let text = std::str::from_utf8(bytes)
        .map_err(|error| CodexCliError::InvalidJsonl(error.to_string()))?;
    let mut output = None;
    let mut usage = None;
    for line in text.lines().filter(|line| !line.trim().is_empty()) {
        let event: serde_json::Value = serde_json::from_str(line)
            .map_err(|error| CodexCliError::InvalidJsonl(error.to_string()))?;
        match event.get("type").and_then(serde_json::Value::as_str) {
            Some("item.completed") if event["item"]["type"].as_str() == Some("agent_message") => {
                if let Some(text) = event["item"]["text"].as_str() {
                    output = Some(text.as_bytes().to_vec());
                }
            }
            Some("turn.completed") => {
                let value = event
                    .get("usage")
                    .ok_or(CodexCliError::MissingEvent("turn.completed.usage"))?;
                usage = Some(
                    serde_json::from_value(value.clone())
                        .map_err(|error| CodexCliError::InvalidJsonl(error.to_string()))?,
                );
            }
            _ => {}
        }
    }
    Ok(CodexRun {
        output: output.ok_or(CodexCliError::MissingEvent("agent_message"))?,
        usage: usage.ok_or(CodexCliError::MissingEvent("turn.completed"))?,
    })
}

async fn read_limited<R>(reader: R, max_bytes: usize) -> std::io::Result<Vec<u8>>
where
    R: AsyncRead + Unpin,
{
    let mut bytes = Vec::new();
    reader
        .take((max_bytes + 1) as u64)
        .read_to_end(&mut bytes)
        .await?;
    Ok(bytes)
}

async fn collect_output(
    task: tokio::task::JoinHandle<std::io::Result<Vec<u8>>>,
    stream: &'static str,
    max_bytes: usize,
) -> Result<Vec<u8>, CodexCliError> {
    let bytes = task
        .await
        .map_err(|error| CodexCliError::ReadOutput {
            stream,
            message: error.to_string(),
        })?
        .map_err(|error| CodexCliError::ReadOutput {
            stream,
            message: error.to_string(),
        })?;
    if bytes.len() > max_bytes {
        return Err(CodexCliError::OutputTooLarge { stream, max_bytes });
    }
    Ok(bytes)
}

async fn terminate(child: &mut tokio::process::Child) {
    let _ = child.start_kill();
    let _ = tokio::time::timeout(Duration::from_secs(5), child.wait()).await;
}

fn resolve_codex_binary() -> Result<PathBuf, CodexCliError> {
    if let Some(path) = std::env::var_os("CODEX_NATIVE_BIN").map(PathBuf::from) {
        return path
            .is_file()
            .then_some(path)
            .ok_or(CodexCliError::NotFound);
    }
    #[cfg(windows)]
    {
        let root = std::env::var_os("APPDATA")
            .map(PathBuf::from)
            .map(|path| path.join("npm/node_modules/@openai/codex/node_modules"))
            .ok_or(CodexCliError::NotFound)?;
        return find_file(&root, "codex.exe", 8).ok_or(CodexCliError::NotFound);
    }
    #[cfg(not(windows))]
    {
        Ok(PathBuf::from("codex"))
    }
}

#[cfg(windows)]
fn find_file(root: &Path, file_name: &str, depth: usize) -> Option<PathBuf> {
    if depth == 0 {
        return None;
    }
    for entry in std::fs::read_dir(root).ok()? {
        let entry = entry.ok()?;
        let path = entry.path();
        if path.is_file()
            && entry
                .file_name()
                .to_string_lossy()
                .eq_ignore_ascii_case(file_name)
        {
            return Some(path);
        }
        if path.is_dir() {
            if let Some(found) = find_file(&path, file_name, depth - 1) {
                return Some(found);
            }
        }
    }
    None
}

fn tail(value: &str, max_chars: usize) -> String {
    let chars: Vec<char> = value.chars().collect();
    chars[chars.len().saturating_sub(max_chars)..]
        .iter()
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_oversized_prompt_before_spawning_codex() {
        let prompt = "x".repeat(MAX_PROMPT_BYTES + 1);
        let result = tauri::async_runtime::block_on(run_structured(
            Path::new("."),
            &prompt,
            Path::new("unused-schema.json"),
            Duration::from_secs(1),
        ));

        assert!(matches!(result, Err(CodexCliError::PromptTooLarge { .. })));
    }

    #[test]
    fn parses_structured_message_and_exact_turn_usage() {
        let jsonl = br#"{"type":"thread.started","thread_id":"thread-1"}
{"type":"item.completed","item":{"id":"item-1","type":"agent_message","text":"{\"answer\":\"ok\"}"}}
{"type":"turn.completed","usage":{"input_tokens":1200,"cached_input_tokens":800,"output_tokens":90,"reasoning_output_tokens":30}}
"#;

        let result = parse_jsonl_output(jsonl).expect("valid Codex JSONL");

        assert_eq!(result.output, br#"{"answer":"ok"}"#);
        assert_eq!(result.usage.input_tokens, 1_200);
        assert_eq!(result.usage.cached_input_tokens, 800);
        assert_eq!(result.usage.output_tokens, 90);
        assert_eq!(result.usage.reasoning_output_tokens, 30);
        assert_eq!(result.usage.total_tokens(), 1_290);
    }

    #[test]
    fn rejects_jsonl_without_final_message_or_usage() {
        let missing_message = br#"{"type":"turn.completed","usage":{"input_tokens":1,"cached_input_tokens":0,"output_tokens":2,"reasoning_output_tokens":0}}
"#;
        let missing_usage =
            br#"{"type":"item.completed","item":{"type":"agent_message","text":"{}"}}
"#;

        assert!(matches!(
            parse_jsonl_output(missing_message),
            Err(CodexCliError::MissingEvent("agent_message"))
        ));
        assert!(matches!(
            parse_jsonl_output(missing_usage),
            Err(CodexCliError::MissingEvent("turn.completed"))
        ));
    }

    #[test]
    fn accepts_usage_from_codex_without_reasoning_breakdown() {
        let jsonl = br#"{"type":"item.completed","item":{"type":"agent_message","text":"{}"}}
{"type":"turn.completed","usage":{"input_tokens":10,"cached_input_tokens":2,"output_tokens":3}}
"#;

        let result = parse_jsonl_output(jsonl).expect("legacy Codex usage");

        assert_eq!(result.usage.reasoning_output_tokens, 0);
        assert_eq!(result.usage.total_tokens(), 13);
    }

    #[test]
    fn persisted_usage_round_trips_with_camel_case_fields() {
        let usage = CodexUsage {
            input_tokens: 10,
            cached_input_tokens: 2,
            output_tokens: 3,
            reasoning_output_tokens: 1,
        };

        let json = serde_json::to_string(&usage).expect("serialize usage");
        let restored: CodexUsage = serde_json::from_str(&json).expect("restore usage");

        assert!(json.contains("inputTokens"));
        assert_eq!(restored, usage);
    }
}
