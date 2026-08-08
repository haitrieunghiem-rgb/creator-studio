/**
 * Stage: build audio tracks — voice per-scene + BGM.
 */

import type { AutoEditEdl, SceneEntry } from '../../types/autoEditEdl';
import type { AudioTrack, AudioElement } from '../../timeline/types';
import { uid, finiteNumber } from './helpers';
import { makeAudioElement } from './baseElements';
import type { EdlToV3Options } from './types';

function linearGainToDb(gain: number): number {
    if (!Number.isFinite(gain) || gain <= 0) return -60;
    return Math.max(-60, Math.min(20, 20 * Math.log10(gain)));
}

export function buildAudioTracks(
    sortedScenes: SceneEntry[],
    edl: AutoEditEdl,
    opts: EdlToV3Options,
    getOrCreateMediaId: (filePath: string, kind: 'video' | 'audio' | 'image', name: string) => string,
): AudioTrack[] {
    const audioTracks: AudioTrack[] = [];

    // Voice tracks (1 per scene) — timeline = scene.startSec; trim = offset trong file voice master (voiceTiming).
    const voiceElements: AudioElement[] = [];
    for (const scene of sortedScenes) {
        const vt = opts.voiceTiming?.find((v) => v.sectionIndex === scene.sectionIndex && v.audioPath);
        const voice = scene.voice?.audioPath
            ? scene.voice
            : vt;
        if (!voice?.audioPath) continue;
        const timelineStart = finiteNumber(scene.startSec, 0);
        const timelineEnd = Math.max(timelineStart + 0.1, finiteNumber(scene.endSec, timelineStart + 0.1));
        const trimStartSec = Math.max(0, finiteNumber(vt?.startSec ?? voice.startSec, 0));
        const trimEndSec = Math.max(
            trimStartSec + 0.1,
            finiteNumber(vt?.endSec ?? voice.endSec, trimStartSec + 0.1),
        );
        const durationSec = Math.min(timelineEnd - timelineStart, trimEndSec - trimStartSec);
        voiceElements.push(makeAudioElement({
            mediaId: getOrCreateMediaId(
                voice.audioPath,
                'audio',
                `Voice S${scene.sectionIndex + 1}`,
            ),
            startSec: timelineStart,
            trimStartSec,
            durationSec,
            volume: linearGainToDb(1),
            name: `Voice S${scene.sectionIndex + 1}`,
        }));
    }
    if (voiceElements.length > 0) {
        audioTracks.push({
            id: uid('track'),
            name: 'Voice',
            type: 'audio',
            elements: voiceElements,
            muted: false,
        });
    }

    // BGM track
    if (edl.bgm?.audioPath) {
        const bgmMediaId = getOrCreateMediaId(edl.bgm.audioPath, 'audio', 'BGM');
        const bgmElement = makeAudioElement({
            mediaId: bgmMediaId,
            startSec: 0,
            durationSec: edl.totalDurationSec,
            volume: linearGainToDb(edl.bgm.volume ?? 0.15),
            name: 'BGM',
        });
        audioTracks.push({
            id: uid('track'),
            name: 'BGM',
            type: 'audio',
            elements: [bgmElement],
            muted: false,
        });
    }

    return audioTracks;
}
