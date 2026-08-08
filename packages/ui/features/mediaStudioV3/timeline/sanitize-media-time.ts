/**
 * Chuẩn hóa MediaTime sau JSON/EDL — tránh wasm panic "unit value, expected i64".
 */
import type { SceneTracks, TimelineElement } from './types';
import type { TProject } from '../project/types';
import {
    coerceWasmTicks,
    roundMediaTime,
    ZERO_MEDIA_TIME,
    type MediaTime,
} from '../wasm/media-time';
import type { TTimelineViewState } from '../project/types';

export function coerceMediaTime(value: unknown): MediaTime {
    return roundMediaTime({ time: coerceWasmTicks(value) });
}

export function sanitizeTimelineViewState(
    viewState: TTimelineViewState | undefined,
): TTimelineViewState | undefined {
    if (!viewState) return undefined;
    return {
        zoomLevel: Number.isFinite(viewState.zoomLevel) ? viewState.zoomLevel : 1,
        scrollLeft: Number.isFinite(viewState.scrollLeft) ? viewState.scrollLeft : 0,
        playheadTime: coerceMediaTime(viewState.playheadTime),
    };
}

function sanitizeElement(el: TimelineElement): TimelineElement {
    const out = { ...el } as TimelineElement;
    out.startTime = coerceMediaTime(out.startTime);
    out.duration = coerceMediaTime(out.duration);
    out.trimStart = coerceMediaTime(out.trimStart);
    out.trimEnd = coerceMediaTime(out.trimEnd);
    if ('sourceDuration' in out && out.sourceDuration != null) {
        out.sourceDuration = coerceMediaTime(out.sourceDuration);
    }
    return out;
}

function sanitizeTrackElements<T extends { elements: TimelineElement[] }>(track: T): T {
    return {
        ...track,
        elements: track.elements.map((el) => sanitizeElement(el)),
    };
}

export function sanitizeSceneTracks(tracks: SceneTracks): SceneTracks {
    return {
        main: sanitizeTrackElements(tracks.main),
        overlay: tracks.overlay.map((t) => sanitizeTrackElements(t)),
        audio: tracks.audio.map((t) => sanitizeTrackElements(t)),
    };
}

/** Gọi trước save/load Studio — đảm bảo mọi tick là số nguyên hợp lệ. */
export function sanitizeTProject(project: TProject): TProject {
    const scenes = (project.scenes || []).map((scene) => ({
        ...scene,
        tracks: sanitizeSceneTracks(scene.tracks),
    }));
    const duration = coerceMediaTime(project.metadata?.duration);
    return {
        ...project,
        metadata: {
            ...project.metadata,
            duration: duration > 0 ? duration : ZERO_MEDIA_TIME,
        },
        scenes,
        timelineViewState: sanitizeTimelineViewState(project.timelineViewState),
    };
}
