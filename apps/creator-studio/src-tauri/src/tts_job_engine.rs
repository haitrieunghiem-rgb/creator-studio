use crate::tts_cache::{cache_key_for_request, CacheLookup, CachedAudio, TtsCache};
use crate::tts_job_types::{
    CancellationToken, TtsJobError, TtsJobEvent, TtsJobEventKind, TtsJobInput, TtsJobResult,
    TtsSynthesizer,
};
use crate::tts_job_validation::{max_expected_duration_ms, to_artifact, validate_input};
use crate::tts_minimax::{MiniMaxAudio, MiniMaxTtsRequest};
use crate::tts_narration::normalize_narration_for_minimax;
use std::collections::HashMap;
use std::future::{poll_fn, Future};
use std::task::Poll;

const MAX_SYNTH_ATTEMPTS: u8 = 3;

pub async fn run_tts_job<S, F>(
    input: &TtsJobInput,
    synthesizer: &S,
    cancel: &CancellationToken,
    mut on_event: F,
) -> Result<TtsJobResult, TtsJobError>
where
    S: TtsSynthesizer,
    F: FnMut(TtsJobEvent),
{
    validate_input(input)?;
    let mut emitter = EventEmitter::new(&mut on_event);
    emitter.emit(TtsJobEventKind::Started {
        total_scenes: input.scenes.len(),
    });
    ensure_not_canceled(cancel, &mut emitter)?;
    let cache = match TtsCache::open(&input.project_dir) {
        Ok(cache) => cache,
        Err(_) => {
            emitter.emit(TtsJobEventKind::Failed { scene_id: None });
            return Err(TtsJobError::CacheUnavailable);
        }
    };
    let mut resolved: HashMap<String, CachedAudio> = HashMap::new();
    let mut artifacts = Vec::new();

    for scene in &input.scenes {
        ensure_not_canceled(cancel, &mut emitter)?;
        let narration = normalize_narration_for_minimax(&scene.narration);
        if narration.is_empty() {
            emitter.emit(TtsJobEventKind::SceneSkipped {
                scene_id: scene.scene_id.clone(),
            });
            continue;
        }
        emitter.emit(TtsJobEventKind::SceneStarted {
            scene_id: scene.scene_id.clone(),
        });
        let request = match MiniMaxTtsRequest::new(narration.clone(), input.settings.clone()) {
            Ok(request) => request,
            Err(_) => {
                emitter.emit(TtsJobEventKind::Failed {
                    scene_id: Some(scene.scene_id.clone()),
                });
                return Err(TtsJobError::InvalidInput("voice request"));
            }
        };
        let key = match cache_key_for_request(&request) {
            Ok(key) => key,
            Err(_) => {
                emitter.emit(TtsJobEventKind::Failed {
                    scene_id: Some(scene.scene_id.clone()),
                });
                return Err(TtsJobError::InvalidInput("voice request hash"));
            }
        };
        let cached = if let Some(cached) = resolved.get(&key).cloned() {
            emitter.emit(TtsJobEventKind::CacheHit {
                scene_id: scene.scene_id.clone(),
            });
            cached
        } else {
            let cached = match cache.lookup(&key) {
                CacheLookup::Hit(cached) => {
                    emitter.emit(TtsJobEventKind::CacheHit {
                        scene_id: scene.scene_id.clone(),
                    });
                    cached
                }
                CacheLookup::Miss => {
                    synthesize_and_store(
                        &cache,
                        &key,
                        &scene.scene_id,
                        &narration,
                        input.settings.speed,
                        &request,
                        synthesizer,
                        cancel,
                        &mut emitter,
                    )
                    .await?
                }
                CacheLookup::Rejected => {
                    emitter.emit(TtsJobEventKind::CacheRejected {
                        scene_id: scene.scene_id.clone(),
                    });
                    synthesize_and_store(
                        &cache,
                        &key,
                        &scene.scene_id,
                        &narration,
                        input.settings.speed,
                        &request,
                        synthesizer,
                        cancel,
                        &mut emitter,
                    )
                    .await?
                }
            };
            resolved.insert(key, cached.clone());
            cached
        };
        artifacts.push(to_artifact(
            &scene.scene_id,
            &input.expected_generation_input_hash,
            &cached,
        ));
        emitter.emit(TtsJobEventKind::SceneReady {
            scene_id: scene.scene_id.clone(),
        });
    }

    ensure_not_canceled(cancel, &mut emitter)?;
    emitter.emit(TtsJobEventKind::Completed {
        artifact_count: artifacts.len(),
    });
    Ok(TtsJobResult { artifacts })
}

#[allow(clippy::too_many_arguments)]
async fn synthesize_and_store<S, F>(
    cache: &TtsCache,
    key: &str,
    scene_id: &str,
    narration: &str,
    speed: f64,
    request: &MiniMaxTtsRequest,
    synthesizer: &S,
    cancel: &CancellationToken,
    emitter: &mut EventEmitter<'_, F>,
) -> Result<CachedAudio, TtsJobError>
where
    S: TtsSynthesizer,
    F: FnMut(TtsJobEvent),
{
    let max_expected_ms = max_expected_duration_ms(narration, speed);
    let mut best: Option<MiniMaxAudio> = None;
    for attempt in 1..=MAX_SYNTH_ATTEMPTS {
        emitter.emit(TtsJobEventKind::ProviderAttempt {
            scene_id: scene_id.to_owned(),
            attempt,
            max: MAX_SYNTH_ATTEMPTS,
        });
        let future = synthesizer.synthesize(request);
        let audio = match run_cancelable(future, cancel).await {
            Ok(audio) => audio,
            Err(CancelableError::Canceled) => {
                emitter.emit(TtsJobEventKind::Canceled);
                return Err(TtsJobError::Canceled);
            }
            Err(CancelableError::Provider(message)) => {
                emitter.emit(TtsJobEventKind::Failed {
                    scene_id: Some(scene_id.to_owned()),
                });
                return Err(TtsJobError::ProviderFailed { message });
            }
        };
        if cancel.is_canceled() {
            emitter.emit(TtsJobEventKind::Canceled);
            return Err(TtsJobError::Canceled);
        }
        if best
            .as_ref()
            .is_none_or(|current| audio.duration_ms < current.duration_ms)
        {
            best = Some(audio.clone());
        }
        if audio.duration_ms <= max_expected_ms {
            best = Some(audio);
            break;
        }
        if attempt < MAX_SYNTH_ATTEMPTS {
            emitter.emit(TtsJobEventKind::DurationRetry {
                scene_id: scene_id.to_owned(),
                attempt,
                duration_ms: audio.duration_ms,
                max_expected_ms,
            });
        }
    }
    let Some(audio) = best else {
        emitter.emit(TtsJobEventKind::Failed {
            scene_id: Some(scene_id.to_owned()),
        });
        return Err(TtsJobError::ProviderFailed {
            message: "MiniMax không tạo được audio".to_owned(),
        });
    };
    match cache.store(key, &audio) {
        Ok(cached) => Ok(cached),
        Err(_) => {
            emitter.emit(TtsJobEventKind::Failed {
                scene_id: Some(scene_id.to_owned()),
            });
            Err(TtsJobError::CacheWriteFailed)
        }
    }
}

async fn run_cancelable<F>(
    future: F,
    cancel: &CancellationToken,
) -> Result<MiniMaxAudio, CancelableError>
where
    F: Future<Output = Result<MiniMaxAudio, String>>,
{
    let mut future = Box::pin(future);
    poll_fn(|cx| {
        if cancel.register(cx.waker()) {
            return Poll::Ready(Err(CancelableError::Canceled));
        }
        match future.as_mut().poll(cx) {
            Poll::Ready(Ok(value)) => Poll::Ready(Ok(value)),
            Poll::Ready(Err(message)) => Poll::Ready(Err(CancelableError::Provider(message))),
            Poll::Pending => Poll::Pending,
        }
    })
    .await
}

enum CancelableError {
    Canceled,
    Provider(String),
}

fn ensure_not_canceled<F>(
    cancel: &CancellationToken,
    emitter: &mut EventEmitter<'_, F>,
) -> Result<(), TtsJobError>
where
    F: FnMut(TtsJobEvent),
{
    if cancel.is_canceled() {
        emitter.emit(TtsJobEventKind::Canceled);
        Err(TtsJobError::Canceled)
    } else {
        Ok(())
    }
}

struct EventEmitter<'a, F> {
    next_sequence: u64,
    sink: &'a mut F,
}

impl<'a, F> EventEmitter<'a, F>
where
    F: FnMut(TtsJobEvent),
{
    fn new(sink: &'a mut F) -> Self {
        Self {
            next_sequence: 1,
            sink,
        }
    }

    fn emit(&mut self, kind: TtsJobEventKind) {
        (self.sink)(TtsJobEvent {
            sequence: self.next_sequence,
            kind,
        });
        self.next_sequence += 1;
    }
}
