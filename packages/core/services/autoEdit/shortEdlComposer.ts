/**
 * Short EDL Composer — chuyển ShortMiniScript + ShortPick → ShortEdl ready cho
 * timeline video dọc có thể chỉnh sửa.
 *
 * Pure logic — không đụng FS hay Remotion runtime. Test bằng vitest.
 *
 * Pattern (V2 KISS → V3 multi-highlight):
 *   - hook / climax / outro: cắt quanh peak trên bestScout (1 source).
 *   - buildup: xếp TUẦN TỰ mọi scout highlight của section (nếu có highlightClips).
 *
 *  - hook 0-2.5s        ← source ở vị trí "post-peak" (peak+0.5 → peak+3): teaser
 *                          mở bằng khoảnh khắc kết quả để tạo tò mò.
 *  - buildup → 0.6*tot  ← source ở "pre-peak" (peak-N → peak): tăng tension.
 *  - climax → outroStart ← chính peak ± buffer (slow-mo 0.5x → source time = visual time * 0.5).
 *  - outro last 2s      ← source ở "post-peak-tail" (peak+5 → peak+7): kết quả.
 *
 * Nếu source clip quá ngắn không đủ buffer → clamp range, KHÔNG throw (vẫn render
 * được dù không tối ưu — short ngắn còn hơn không có).
 */

// ──────────────────────────────────────────────────────────────────────────
// Types nội bộ giữ dependency direction core ← app (không core → app).
// ──────────────────────────────────────────────────────────────────────────

export type ShortSegmentRole = 'hook' | 'buildup' | 'climax' | 'outro';
// V3 ONLY: chỉ zoom-punch + slow-mo. 'flash'|'shake-impact' = legacy, KHÔNG sinh mới;
// converter map → normal. Giữ cả 5 giá trị để snapshot cũ đọc được.
export type ShortVisualEffect = 'normal' | 'zoom-punch' | 'slow-mo-0.5' | 'shake-impact' | 'flash';
export type ShortCaptionAnimation = 'pop' | 'slide-up' | 'fade' | 'typewriter';

/**
 * Khuôn hook 3s đầu (theo công thức retention TikTok đã kiểm chứng):
 *   - question:          câu hỏi gợi tò mò ("Vì sao kết quả lại khác dự đoán?")
 *   - spoiler:           tiết lộ một phần kết quả ("Cái kết không ai ngờ tới")
 *   - number:            con số gây chú ý ("3 thay đổi trong 10 giây")
 *   - pattern-interrupt: phá nhịp/nghịch lý ("ĐỪNG bỏ qua chi tiết này")
 */
export type ShortHookStyle = 'question' | 'spoiler' | 'number' | 'pattern-interrupt';

/** Một phương án hook cho người dùng chọn/sửa trước khi dựng. */
export interface ShortHookOption {
    text: string;
    style: ShortHookStyle;
    /** Điểm retention 0-100 do LLM tự chấm — UI sort giảm dần, cao nhất làm mặc định. */
    score: number;
    /** Lý do ngắn vì sao hook này giữ chân người xem. */
    reason?: string;
}

export interface ShortMiniCaption {
    startSec: number;
    endSec: number;
    text: string;
    highlightColor?: string;
    sizeScale?: number;
    animation?: ShortCaptionAnimation;
}

export interface ShortSegment {
    role: ShortSegmentRole;
    startSec: number;
    endSec: number;
    visualEffect: ShortVisualEffect;
    captions: ShortMiniCaption[];
    narration?: string;
}

export interface ShortMiniScript {
    segments: ShortSegment[];
    /** Hook đang được chọn (mặc định = phương án điểm cao nhất). Hiển thị trên 3s đầu. */
    hookText: string;
    /**
     * Các phương án hook để người dùng chọn/sửa ở bước "Soạn" (sort giảm dần theo score).
     * Optional — script cũ / fallback có thể không có; render vẫn dùng hookText.
     */
    hookOptions?: ShortHookOption[];
    outroCta: string;
    totalDurationSec: number;
}

export type ShortTransitionType = 'whip-pan' | 'zoom-blur' | 'cross-fade' | 'cut';

/** Một highlight scout — dùng segmentPath (đã cắt) hoặc range trong source gốc. */
export interface ShortHighlightClip {
    sourcePath: string;
    sourceStartSec: number;
    sourceEndSec: number;
    label?: string;
}

export interface ShortRoleHighlights {
    hook?: ShortHighlightClip;
    buildup?: ShortHighlightClip[];
    climax?: ShortHighlightClip;
    outro?: ShortHighlightClip;
}

/** Subset shape của ShortPick (picker output) — không import ngược qua workspace. */
export interface ShortEdlPick {
    sectionIndex: number;
    sectionTitle: string;
    /** Source clip (bestScout.sourcePath). */
    sourcePath: string;
    /** Source clip duration. Caller phải probe trước khi gọi composer. */
    sourceDurationSec: number;
    /** Peak moment trong source (giây) — composer cut quanh điểm này. */
    peakSourceSec: number;
    /** Toàn bộ highlight section — buildup ghép tuần tự. */
    highlightClips?: ShortHighlightClip[];
    /** Cửa sổ nội dung đã phân vai; vắng thì giữ thuật toán peak cũ. */
    roleHighlights?: ShortRoleHighlights;
}

export interface ShortEdlComposerArgs {
    pick: ShortEdlPick;
    miniScript: ShortMiniScript;
    bgmPath?: string;
    bgmVolume?: number;
    /** FPS render. Default 30. */
    fps?: number;
}

export interface ShortEdlScene {
    role: ShortSegment['role'];
    /** Vị trí trong short timeline (final, sau slow-mo). */
    timelineStartSec: number;
    timelineEndSec: number;
    /** Source clip để cut. */
    sourcePath: string;
    /** Cut range TRONG source clip (giây nguồn, không phải timeline). */
    sourceStartSec: number;
    sourceEndSec: number;
    /** playbackRate Remotion (1.0 normal, 0.5 slow-mo). */
    playbackRate: number;
    /** Effect overlay (zoom-punch / shake-impact / flash). */
    visualEffect: ShortVisualEffect;
    /** Caption keyframes (timing tương đối với scene timeline). */
    captions: ShortMiniCaption[];
}

export interface ShortEdlTransition {
    /** Index scene đứng trước transition. transition gắn giữa scene[i] và scene[i+1]. */
    afterSceneIdx: number;
    type: ShortTransitionType;
    durationMs: number;
}

export interface ShortEdl {
    canvas: { width: number; height: number; fps: number };
    totalDurationSec: number;
    scenes: ShortEdlScene[];
    transitions: ShortEdlTransition[];
    bgm: { audioPath?: string; volume: number; fadeOutSec: number };
    /** Metadata cho output filename + UI. */
    meta: {
        sectionIndex: number;
        sectionTitle: string;
        hookText: string;
        outroCta: string;
    };
}

/** Co giãn mọi segment/caption theo duration giọng short thực tế. */
export function rescaleShortMiniScript(
    miniScript: ShortMiniScript,
    newTotalDurationSec: number,
): ShortMiniScript {
    const oldTotalDurationSec = miniScript.totalDurationSec;
    const totalDurationSec = Math.max(1, newTotalDurationSec);
    if (!Number.isFinite(oldTotalDurationSec) || oldTotalDurationSec <= 0) return miniScript;
    const factor = totalDurationSec / oldTotalDurationSec;
    if (Math.abs(factor - 1) < 0.01) return miniScript;
    return {
        ...miniScript,
        totalDurationSec,
        segments: miniScript.segments.map((segment) => ({
            ...segment,
            startSec: segment.startSec * factor,
            endSec: segment.endSec * factor,
            captions: segment.captions.map((caption) => ({
                ...caption,
                startSec: caption.startSec * factor,
                endSec: caption.endSec * factor,
            })),
        })),
    };
}

const CANVAS_9x16 = { width: 1080, height: 1920 };
const DEFAULT_FPS = 30;
const DEFAULT_BGM_VOLUME = 0.55;
const BGM_FADE_OUT_SEC = 0.5;

/** Source buffer cho từng role (số giây source cần lấy quanh peak). */
const SOURCE_BUFFERS = {
    /** Hook teaser: lấy 2.5s post-peak (peak+0.5 → peak+3). */
    hook: { offsetFromPeakSec: 0.5, lengthSec: 2.5 },
    /** Buildup: lấy pre-peak, length = visual duration buildup. */
    buildup: { offsetFromPeakSec: -1, lengthSec: 0 /* dynamic */ },
    /** Climax: peak ± buffer, playbackRate 0.5 → source time = visual * 0.5. */
    climax: { offsetFromPeakSec: -1, lengthSec: 0 /* dynamic */ },
    /** Outro: lấy post-peak-tail 2s (peak+5 → peak+7). */
    outro: { offsetFromPeakSec: 5, lengthSec: 2 },
};

export function composeShortEdl(args: ShortEdlComposerArgs): ShortEdl {
    const fps = Math.max(24, Math.floor(args.fps ?? DEFAULT_FPS));
    const bgmVolume = clamp(args.bgmVolume ?? DEFAULT_BGM_VOLUME, 0, 1);
    const { pick, miniScript } = args;
    const peakSec = clamp(pick.peakSourceSec, 0, pick.sourceDurationSec);
    const sourceDur = pick.sourceDurationSec;

    const segments = [...miniScript.segments].sort((a, b) => a.startSec - b.startSec);
    let scenes: ShortEdlScene[] = segments.map((seg) => buildScene(seg, peakSec, sourceDur, pick.sourcePath));
    scenes = applyRoleHighlights(scenes, pick.roleHighlights);
    scenes = expandBuildupWithHighlights(
        scenes,
        pick.roleHighlights?.buildup ?? pick.highlightClips,
    );
    const transitions = buildTransitions(scenes);

    return {
        canvas: { ...CANVAS_9x16, fps },
        totalDurationSec: miniScript.totalDurationSec,
        scenes,
        transitions,
        bgm: {
            audioPath: args.bgmPath,
            volume: bgmVolume,
            fadeOutSec: BGM_FADE_OUT_SEC,
        },
        meta: {
            sectionIndex: pick.sectionIndex,
            sectionTitle: pick.sectionTitle,
            hookText: miniScript.hookText,
            outroCta: miniScript.outroCta,
        },
    };
}

function applyRoleHighlights(
    scenes: ShortEdlScene[],
    highlights: ShortRoleHighlights | undefined,
): ShortEdlScene[] {
    if (!highlights) return scenes;
    return scenes.map((scene) => {
        if (scene.role === 'buildup') return scene;
        const highlight = highlights[scene.role];
        if (!highlight) return scene;
        const needed = (scene.timelineEndSec - scene.timelineStartSec) * scene.playbackRate;
        const span = Math.max(0, highlight.sourceEndSec - highlight.sourceStartSec);
        const used = Math.min(span, needed);
        const sourceStartSec = highlight.sourceStartSec + Math.max(0, (span - used) / 2);
        return {
            ...scene,
            sourcePath: highlight.sourcePath,
            sourceStartSec,
            sourceEndSec: sourceStartSec + used,
        };
    });
}

function buildScene(
    seg: ShortSegment,
    peakSec: number,
    sourceDur: number,
    sourcePath: string,
): ShortEdlScene {
    const timelineDur = seg.endSec - seg.startSec;
    const playbackRate = seg.visualEffect === 'slow-mo-0.5' ? 0.5 : 1.0;

    // Source duration cần = visual duration × playbackRate.
    //   playbackRate < 1 (slow-mo) → source ngắn hơn visual.
    //   playbackRate = 1 → source = visual.
    const sourceLengthNeeded = timelineDur * playbackRate;

    // Tính source start theo role.
    let sourceStartIdeal: number;
    switch (seg.role) {
        case 'hook':
            // Teaser kết quả: lấy ngay sau peak.
            sourceStartIdeal = peakSec + SOURCE_BUFFERS.hook.offsetFromPeakSec;
            break;
        case 'buildup':
            // Pre-peak buildup: lấy đoạn trước peak.
            sourceStartIdeal = peakSec - sourceLengthNeeded;
            break;
        case 'climax':
            // Center peak ± (sourceLengthNeeded/2).
            sourceStartIdeal = peakSec - sourceLengthNeeded / 2;
            break;
        case 'outro':
            sourceStartIdeal = peakSec + SOURCE_BUFFERS.outro.offsetFromPeakSec;
            break;
    }

    // Clamp source range [0, sourceDur]. Nếu vượt thì shift.
    let sourceStartSec = clamp(sourceStartIdeal, 0, Math.max(0, sourceDur - sourceLengthNeeded));
    let sourceEndSec = sourceStartSec + sourceLengthNeeded;
    if (sourceEndSec > sourceDur) {
        sourceEndSec = sourceDur;
        sourceStartSec = Math.max(0, sourceDur - sourceLengthNeeded);
    }

    return {
        role: seg.role,
        timelineStartSec: seg.startSec,
        timelineEndSec: seg.endSec,
        sourcePath,
        sourceStartSec,
        sourceEndSec,
        playbackRate,
        visualEffect: seg.visualEffect,
        captions: [...seg.captions],
    };
}

/**
 * Thay 1 scene buildup bằng chuỗi clip highlight scout (score desc).
 * Hook/climax/outro giữ peak trên bestScout.
 */
export function expandBuildupWithHighlights(
    scenes: ShortEdlScene[],
    clips: ShortHighlightClip[] | undefined,
): ShortEdlScene[] {
    if (!clips || clips.length <= 1) return scenes;
    const buildupIdx = scenes.findIndex((s) => s.role === 'buildup');
    if (buildupIdx < 0) return scenes;

    const buildup = scenes[buildupIdx];
    const unique = dedupeHighlightClips(clips);
    if (unique.length === 0) return scenes;
    const buildupEnd = buildup.timelineEndSec;
    const subScenes: ShortEdlScene[] = [];
    let cursor = buildup.timelineStartSec;

    // Lặp vòng các highlight clip cho ĐỦ slot buildup. Mỗi sub-scene chạy đúng tốc độ
    // thật (timeline == source) nên KHÔNG có frame đứng hình lấp chỗ trống — clip cuối
    // chỉ bị cắt vừa khít phần slot còn lại. Trước đây (regression f60c6b6d) kéo dài
    // frame cuối tới hết slot gây "đứng hình" khi tổng clip ngắn hơn slot.
    const MAX_SUBSCENES = 48; // chặn vòng lặp bệnh lý khi clip cực ngắn
    let i = 0;
    while (cursor < buildupEnd - 0.05 && subScenes.length < MAX_SUBSCENES) {
        const clip = unique[i % unique.length];
        const sourceSpan = Math.max(0.1, clip.sourceEndSec - clip.sourceStartSec);
        const useDur = Math.min(sourceSpan, buildupEnd - cursor);
        subScenes.push({
            role: 'buildup',
            timelineStartSec: cursor,
            timelineEndSec: cursor + useDur,
            sourcePath: clip.sourcePath,
            sourceStartSec: clip.sourceStartSec,
            sourceEndSec: clip.sourceStartSec + useDur,
            playbackRate: 1,
            visualEffect: 'normal',
            captions: subScenes.length === 0 ? [...buildup.captions] : [],
        });
        cursor += useDur;
        i += 1;
    }

    if (subScenes.length === 0) return scenes;
    // Chạm trần MAX_SUBSCENES mà vẫn dư slot (hiếm: clip cực ngắn) → nới scene cuối cho
    // hết để tránh khoảng trống đen; chấp nhận đứng hình ngắn ở ca bệnh lý này.
    if (cursor < buildupEnd - 0.05) {
        const last = subScenes[subScenes.length - 1];
        subScenes[subScenes.length - 1] = { ...last, timelineEndSec: buildupEnd };
    }

    const out = [...scenes];
    out.splice(buildupIdx, 1, ...subScenes);
    return out;
}

function dedupeHighlightClips(clips: ShortHighlightClip[]): ShortHighlightClip[] {
    const seen = new Set<string>();
    const out: ShortHighlightClip[] = [];
    for (const c of clips) {
        const key = `${c.sourcePath}|${c.sourceStartSec.toFixed(2)}|${c.sourceEndSec.toFixed(2)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(c);
    }
    return out;
}

function buildTransitions(scenes: ShortEdlScene[]): ShortEdlTransition[] {
    const transitions: ShortEdlTransition[] = [];
    for (let i = 0; i < scenes.length - 1; i++) {
        const from = scenes[i].role;
        const to = scenes[i + 1].role;
        transitions.push({
            afterSceneIdx: i,
            ...transitionForRolePair(from, to),
        });
    }
    return transitions;
}

function transitionForRolePair(
    from: ShortSegment['role'],
    to: ShortSegment['role'],
): { type: ShortTransitionType; durationMs: number } {
    if (from === 'hook' && to === 'buildup') return { type: 'whip-pan', durationMs: 200 };
    if (from === 'buildup' && to === 'climax') return { type: 'zoom-blur', durationMs: 400 };
    if (from === 'climax' && to === 'outro') return { type: 'cut', durationMs: 0 };
    // Fallback: cross-fade nhẹ.
    return { type: 'cross-fade', durationMs: 250 };
}

function clamp(n: number, lo: number, hi: number): number {
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
}

// ──────────────────────────────────────────────────────────────────────────
// Test exports
// ──────────────────────────────────────────────────────────────────────────

export const __testing = {
    buildScene,
    buildTransitions,
    transitionForRolePair,
    expandBuildupWithHighlights,
    dedupeHighlightClips,
    applyRoleHighlights,
    SOURCE_BUFFERS,
};
