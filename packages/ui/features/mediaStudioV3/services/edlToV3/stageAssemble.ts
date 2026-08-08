/**
 * Stage: assemble TScene + TProject + compute project duration.
 */

import type { TProject, TProjectSettings } from '../../project/types';
import type {
    TScene,
    SceneTracks,
    VideoTrack,
    AudioTrack,
    OverlayTrack,
    VideoElement,
    TextElement,
    GraphicElement,
} from '../../timeline/types';
import { mediaTimeToSeconds } from '../../wasm/media-time';
import type { MediaTime } from '../../wasm/media-time';
import { sanitizeTProject } from '../../timeline/sanitize-media-time';
import { DEFAULT_FPS } from '../../fps/defaults';

import { uid, secToTime, finiteNumber } from './helpers';
import type { EdlToV3Options } from './types';
import type { AutoEditEdl } from '../../types/autoEditEdl';

export function buildProjectDuration(args: {
    edl: AutoEditEdl;
    opts: EdlToV3Options;
    sortedSceneEndSecs: number[];
    mainVideoElements: VideoElement[];
    captionElements: TextElement[];
    introTextElements: TextElement[];
    introDimElements: GraphicElement[];
    titleCardBgElements: GraphicElement[];
    titleCardTextElements: TextElement[];
}): number {
    const lastSceneEnd = args.sortedSceneEndSecs.length > 0
        ? Math.max(...args.sortedSceneEndSecs)
        : 0;
    const lastVoiceEnd = (args.opts.voiceTiming || []).reduce(
        (m, v) => Math.max(m, finiteNumber(v.endSec, 0)),
        0,
    );
    let lastVisualEnd = 0;
    const visualEndFromElement = (startTime: MediaTime, duration: MediaTime) =>
        mediaTimeToSeconds({ time: startTime }) + mediaTimeToSeconds({ time: duration });
    for (const el of args.mainVideoElements) {
        lastVisualEnd = Math.max(lastVisualEnd, visualEndFromElement(el.startTime, el.duration));
    }
    for (const el of [
        ...args.captionElements,
        ...args.introTextElements,
        ...args.introDimElements,
        ...args.titleCardBgElements,
        ...args.titleCardTextElements,
    ]) {
        lastVisualEnd = Math.max(lastVisualEnd, visualEndFromElement(el.startTime, el.duration));
    }
    if (args.edl.outro?.clipPath && args.edl.outro.durationSec) {
        const outroStart = Math.max(0, finiteNumber(args.edl.totalDurationSec, 0) - args.edl.outro.durationSec);
        lastVisualEnd = Math.max(lastVisualEnd, outroStart + args.edl.outro.durationSec);
    }
    return Math.max(
        finiteNumber(args.edl.totalDurationSec, 0),
        lastSceneEnd,
        lastVoiceEnd,
        lastVisualEnd,
    );
}

export function assembleProject(args: {
    projectName: string;
    mainTrack: VideoTrack;
    overlayTracks: OverlayTrack[];
    audioTracks: AudioTrack[];
    canvasSize: { width: number; height: number };
    projectDurationSec: number;
}): TProject {
    const sceneTracks: SceneTracks = {
        main: args.mainTrack,
        overlay: args.overlayTracks,
        audio: args.audioTracks,
    };

    const scene: TScene = {
        id: uid('scene'),
        name: 'Main scene',
        isMain: true,
        tracks: sceneTracks,
        bookmarks: [],
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    const projectId = `auto-edit-${Date.now()}`;
    const settings: TProjectSettings = {
        fps: DEFAULT_FPS,
        canvasSize: args.canvasSize,
        canvasSizeMode: 'preset',
        lastCustomCanvasSize: null,
        originalCanvasSize: null,
        background: { type: 'color', color: '#000000' },
    };

    return sanitizeTProject({
        metadata: {
            id: projectId,
            name: args.projectName,
            duration: secToTime(Math.max(0.1, args.projectDurationSec)),
            createdAt: new Date(),
            updatedAt: new Date(),
        },
        scenes: [scene],
        currentSceneId: scene.id,
        settings,
        version: 1,
    });
}
