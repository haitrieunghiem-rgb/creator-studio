/**
 * Stage: build main VideoTrack from EDL scenes (b-roll, intro, outro).
 */

import type { AutoEditEdl, SceneEntry } from '../../types/autoEditEdl';
import type { VideoTrack, VideoElement } from '../../timeline/types';
import { MAIN_TRACK_NAME } from '../../timeline/placement/main-track';
import {
    computeSectionFadeOutSec,
    shouldApplySectionFadeToBlack,
} from '@creator-studio/core/services/autoEdit/sectionTransitionFade';

import { uid, finiteNumber, isMaterializedHighlightPath } from './helpers';
import { makeVideoElement, applyMiddleSceneFadeOut } from './baseElements';
import { B_ROLL_DEFAULT_SCALE } from './types';

export interface VideoTrackBuildResult {
    mainTrack: VideoTrack;
    mainVideoElements: VideoElement[];
}

export function buildMainVideoTrack(
    sortedScenes: SceneEntry[],
    edl: AutoEditEdl,
    getOrCreateMediaId: (filePath: string, kind: 'video' | 'audio' | 'image', name: string) => string,
): VideoTrackBuildResult {
    const mainVideoElements: VideoElement[] = [];

    // Intro — sau phần mở đầu (scene index 0), không đè lên hook
    if (edl.intro?.clipPath) {
        const openingEnd = sortedScenes.length > 0
            ? finiteNumber(sortedScenes[0].endSec, 0)
            : 0;
        const mediaId = getOrCreateMediaId(edl.intro.clipPath, 'video', 'Intro');
        mainVideoElements.push({
            ...makeVideoElement({
                mediaId,
                startSec: openingEnd,
                durationSec: edl.intro.durationSec,
                clipStartSec: 0,
                clipEndSec: edl.intro.durationSec,
                name: 'Intro',
            }),
            isSourceAudioEnabled: false,
        });
    }

    // Scenes (b-roll) — nhiều clip scout nối tiếp trong cùng section voice
    for (let si = 0; si < sortedScenes.length; si++) {
        const scene = sortedScenes[si];
        const sceneStart = finiteNumber(scene.startSec, 0);
        const sceneDuration = Math.max(0.1, finiteNumber(scene.endSec, sceneStart + 0.1) - sceneStart);
        const blocks = (scene.bRollSequence?.length
            ? scene.bRollSequence
            : scene.bRoll?.clipPath
                ? [scene.bRoll]
                : []);
        if (blocks.length === 0) continue;

        let offset = 0;
        let lastSceneVideoElement: VideoElement | null = null;
        for (let bi = 0; bi < blocks.length; bi++) {
            const block = blocks[bi];
            if (!block?.clipPath) continue;
            let clipStartSec = Math.max(0, finiteNumber(block.clipStartSec, 0));
            const blockSrcDur = Math.max(0.1, finiteNumber(block.clipEndSec, clipStartSec + 0.1) - clipStartSec);
            // Offset nhầm từ file gốc (300s+) trên clip đã cắt → preview đen; giữ offset nhỏ cho leftover nối tiếp.
            if (isMaterializedHighlightPath(block.clipPath) && clipStartSec > blockSrcDur + 0.5) {
                clipStartSec = 0;
            }
            const remain = Math.max(0.1, sceneDuration - offset);
            const playDur = Math.min(blockSrcDur, remain);
            const clipFileName = block.clipPath.split(/[/\\]/).pop() || block.clipPath;
            const clipLabel = clipFileName.replace(/\.[^.]+$/, '').slice(0, 40);
            const mediaId = getOrCreateMediaId(
                block.clipPath,
                'video',
                clipLabel.startsWith('HL_') || clipLabel.includes('#')
                    ? clipLabel
                    : `S${scene.sectionIndex + 1}.${bi + 1} · ${clipLabel}`,
            );
            const videoElement = makeVideoElement({
                mediaId,
                startSec: sceneStart + offset,
                durationSec: playDur,
                clipStartSec,
                clipEndSec: clipStartSec + playDur,
                playbackRate: block.playbackRate ?? scene.bRoll?.playbackRate,
                // B-roll cover + scale đồng đều, không làm méo tỉ lệ.
                // Source ngang (≥16:9) trong khung 16:9 → cover tự cắt 2 BÊN, giữ
                // NGUYÊN chiều cao của source. scale=1.0: không zoom thêm.
                scale: B_ROLL_DEFAULT_SCALE,
                mediaFit: 'cover',
                name: blocks.length > 1
                    ? `S${scene.sectionIndex + 1}.${bi + 1}`
                    : `Scene ${scene.sectionIndex + 1}`,
            });
            mainVideoElements.push(videoElement);
            lastSceneVideoElement = videoElement;
            offset += playDur;
            if (offset >= sceneDuration - 0.05) break;
        }
        if (
            lastSceneVideoElement
            && shouldApplySectionFadeToBlack(si, sortedScenes.length)
        ) {
            const voiceTrimDur = scene.voice
                ? Math.max(
                    0,
                    finiteNumber(scene.voice.endSec, 0) - finiteNumber(scene.voice.startSec, 0),
                )
                : undefined;
            const fadeSec = computeSectionFadeOutSec(sceneDuration, voiceTrimDur);
            applyMiddleSceneFadeOut(lastSceneVideoElement, fadeSec);
        }
    }

    // Outro
    if (edl.outro?.clipPath) {
        const outroStart = edl.totalDurationSec - edl.outro.durationSec;
        const mediaId = getOrCreateMediaId(edl.outro.clipPath, 'video', 'Outro');
        mainVideoElements.push(makeVideoElement({
            mediaId,
            startSec: Math.max(0, outroStart),
            durationSec: edl.outro.durationSec,
            clipStartSec: 0,
            clipEndSec: edl.outro.durationSec,
            name: 'Outro',
        }));
    }

    const mainTrack: VideoTrack = {
        id: uid('track'),
        name: MAIN_TRACK_NAME,
        type: 'video',
        elements: mainVideoElements,
        muted: false,
        hidden: false,
    };

    return { mainTrack, mainVideoElements };
}
