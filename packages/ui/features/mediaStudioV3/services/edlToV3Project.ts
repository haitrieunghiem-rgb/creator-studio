/**
 * EDL → V3 Project converter.
 *
 * Mọi long Auto Edit sau wizard/plan phải vào Studio qua path này (+ normalizeEdlForStudioPreview).
 * Export file tạm vẫn có thể qua main `renderAutoEditFromEdl` (ffmpeg) cho đến khi V3 export
 * thay thế (docs/AUTO_EDIT_RENDER_PARITY.md — hướng A).
 *
 * Chuyển `AutoEditEdl` (output pipeline main) thành `TProject` trên timeline V3 — chỉnh layer
 * trước export; không dùng Remotion floating review làm UX chính.
 *
 * Mapping:
 *   EDL.scenes[i].bRoll  → main VideoTrack element (clip file)
 *   EDL.scenes[i].voice  → audio AudioTrack element (voice file)
 *   EDL.scenes[i].captions[] → overlay TextTrack elements
 *   EDL.bgm              → audio AudioTrack element (BGM)
 *   EDL.intro/outro      → prepend/append VideoElement trên main track
 *   EDL.colorGrade       → effect trên main track (future)
 *
 * Media files (clipPath, audioPath) được register vào V3 media store
 * dưới dạng "external" asset — V3 dùng file:// URL trực tiếp, không copy.
 *
 * STRUCTURE: Thin orchestrator — logic nằm trong edlToV3/ subfolder:
 *   types.ts            — exported types + constants
 *   helpers.ts          — pure math/formatting/animation helpers
 *   elementBuilders.ts  — element factory functions
 *   stageVideoTrack.ts  — build main VideoTrack
 *   stageOverlayTracks.ts — build caption/intro/ticker OverlayTracks
 *   stageAudioTracks.ts — build Voice + BGM AudioTracks
 *   stageAssemble.ts    — assemble TScene + TProject + compute duration
 */

import type { AutoEditEdl } from '../types/autoEditEdl';
import type { TCanvasSize } from '../project/types';

// ── Re-exports (public API — callers import from THIS file) ───────────────────
export type { EdlMediaEntry, EdlToV3Result, ScoutCatalogLike, EdlToV3Options } from './edlToV3/types';
export { B_ROLL_DEFAULT_SCALE } from './edlToV3/types';

// ── Stage imports ──────────────────────────────────────────────────────────────
import type { EdlMediaEntry, EdlToV3Result, EdlToV3Options } from './edlToV3/types';
import { uid } from './edlToV3/helpers';
import { buildMainVideoTrack } from './edlToV3/stageVideoTrack';
import { buildOverlayTracks } from './edlToV3/stageOverlayTracks';
import { buildAudioTracks } from './edlToV3/stageAudioTracks';
import { buildProjectDuration, assembleProject } from './edlToV3/stageAssemble';

// ── Media ID registry (local to orchestrator call) ────────────────────────────

function makeMediaRegistry() {
    const mediaMap = new Map<string, EdlMediaEntry>();

    function getOrCreateMediaId(filePath: string, kind: 'video' | 'audio' | 'image', name: string): string {
        const existing = mediaMap.get(filePath);
        if (existing) return existing.mediaId;
        const entry: EdlMediaEntry = {
            mediaId: uid('media'),
            filePath,
            kind,
            name,
        };
        mediaMap.set(filePath, entry);
        return entry.mediaId;
    }

    return { getOrCreateMediaId, getEntries: () => Array.from(mediaMap.values()) };
}

// ── Main converter ────────────────────────────────────────────────────────────

/**
 * Convert AutoEditEdl → TProject + danh sách media cần register.
 *
 * @param edl - EDL từ auto-edit pipeline
 * @param projectName - Tên project hiển thị trong V3
 */
export function edlToV3Project(edl: AutoEditEdl, projectName = 'Auto Edit', opts: EdlToV3Options = {}): EdlToV3Result {
    const registry = makeMediaRegistry();
    const { getOrCreateMediaId } = registry;

    // Pre-register scout catalog clips into media map
    for (const c of opts.scoutCatalog || []) {
        if (!c.segmentPath) continue;
        const label = (c.label || c.clipId || `HL ${c.index}`).slice(0, 36);
        const char = c.character ? ` · ${c.character}` : '';
        getOrCreateMediaId(c.segmentPath, 'video', `${label}${char}`);
    }

    // ── Canvas size từ EDL ratio ──────────────────────────────────────────────
    const canvasSize: TCanvasSize = edl.ratio === '16:9'
        ? { width: 1920, height: 1080 }
        : edl.ratio === '1:1'
        ? { width: 1080, height: 1080 }
        : { width: 1080, height: 1920 }; // default 9:16

    const sortedScenes = [...edl.scenes].sort((a, b) => a.sectionIndex - b.sectionIndex);

    // ── Stage 1: main video track ─────────────────────────────────────────────
    const { mainTrack, mainVideoElements } = buildMainVideoTrack(
        sortedScenes,
        edl,
        getOrCreateMediaId,
    );

    // ── Stage 2: overlay tracks (captions, intro, title cards) ───────────────
    const {
        overlayTracks,
        captionElements,
        introTextElements,
        introDimElements,
        titleCardBgElements,
        titleCardTextElements,
    } = buildOverlayTracks(sortedScenes, canvasSize, getOrCreateMediaId);

    // ── Stage 3: audio tracks (voice + BGM) ───────────────────────────────────
    const audioTracks = buildAudioTracks(sortedScenes, edl, opts, getOrCreateMediaId);

    // ── Stage 4: compute project duration ─────────────────────────────────────
    const projectDurationSec = buildProjectDuration({
        edl,
        opts,
        sortedSceneEndSecs: sortedScenes.map((s) => s.endSec ?? 0),
        mainVideoElements,
        captionElements,
        introTextElements,
        introDimElements,
        titleCardBgElements,
        titleCardTextElements,
    });

    // ── Stage 5: assemble TProject ────────────────────────────────────────────
    const project = assembleProject({
        projectName,
        mainTrack,
        overlayTracks,
        audioTracks,
        canvasSize,
        projectDurationSec,
    });

    return {
        project,
        mediaEntries: registry.getEntries(),
    };
}
