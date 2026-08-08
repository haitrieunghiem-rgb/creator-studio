/**
 * Base element factories — video, audio, caption + their animation helpers.
 * No intro/ticker/title-card logic.
 */

import type { TCanvasSize } from '../../project/types';
import type { VideoElement, AudioElement, TextElement } from '../../timeline/types';
import type { CaptionItem, CaptionKeyframe } from '../../types/autoEditEdl';
import type { ElementAnimations, ScalarChannel } from '../../animation/types';
import { normalizeStudioFontFamily } from '../../text/typography';
import { KEYWORD_CAPTION_OUTLINE } from '@creator-studio/core/services/autoEdit/keywordCaptionStyle';

import {
    uid, secToTime, ZERO_MEDIA_TIME, pxToV3FontSize,
    captionPositionX, captionPositionY, captionTextAlign, captionFontSizeV3,
    normalizeFontWeight, normalizeFontStyle, scalarChannel,
} from './helpers';

// ── Video element ──────────────────────────────────────────────────────────────

/** Tạo VideoElement từ clip path và timing. */
export function makeVideoElement(args: {
    mediaId: string;
    startSec: number;
    durationSec: number;
    clipStartSec: number;
    clipEndSec: number;
    playbackRate?: number;
    /** Scale phụ trên cả X/Y (ĐỒNG ĐỀU để KHÔNG méo tỉ lệ). Mặc định 1. */
    scale?: number;
    /**
     * Content fit override. Mặc định V3 dùng "contain" cho main video landscape
     * → letterbox khi source aspect != canvas. Set "cover" để fill kín canvas
     * (crop nhẹ nếu cần) — dùng cho b-roll Auto Edit để ticker overlay LÊN
     * vùng video thật, không lộ viền đen letterbox.
     */
    mediaFit?: 'cover' | 'contain';
    name?: string;
}): VideoElement {
    // duration = thời gian hiển thị trên timeline (scene duration)
    const duration = secToTime(args.durationSec);
    // trimStart = offset từ đầu source file
    const trimStart = secToTime(args.clipStartSec);
    // sourceDuration = độ dài phần source được dùng (clipEnd - clipStart)
    const clipDuration = Math.max(0.1, args.clipEndSec - args.clipStartSec);
    const scale = args.scale && Number.isFinite(args.scale) && args.scale > 0 ? args.scale : 1;
    return {
        id: uid('vid'),
        type: 'video',
        name: args.name || 'Clip',
        mediaId: args.mediaId,
        duration,
        startTime: secToTime(args.startSec),
        trimStart,
        trimEnd: ZERO_MEDIA_TIME,
        sourceDuration: secToTime(clipDuration),
        isSourceAudioEnabled: false,
        retime: args.playbackRate && args.playbackRate !== 1
            ? { rate: args.playbackRate, maintainPitch: true }
            : undefined,
        params: {
            'transform.positionX': 0,
            'transform.positionY': 0,
            'transform.scaleX': scale,
            'transform.scaleY': scale,
            'transform.rotate': 0,
            opacity: 1,
            blendMode: 'normal',
            volume: 0,
            // Set fit override nếu caller chỉ định — V3 đọc qua resolveMediaFitForElement.
            ...(args.mediaFit ? { 'media.fit': args.mediaFit } : {}),
        },
    };
}

// ── Audio element ──────────────────────────────────────────────────────────────

/** Tạo AudioElement từ audio path và timing. */
export function makeAudioElement(args: {
    mediaId: string;
    /** Vị trí trên timeline (scene.startSec). */
    startSec: number;
    durationSec: number;
    /** Offset trong file nguồn (voiceTiming / scene.voice startSec). */
    trimStartSec?: number;
    volume?: number;
    name?: string;
}): AudioElement {
    const trimStartSec = Math.max(0, args.trimStartSec ?? 0);
    const trimStart = secToTime(trimStartSec);
    const segmentDur = Math.max(0.1, args.durationSec);
    return {
        id: uid('aud'),
        type: 'audio',
        sourceType: 'upload',
        name: args.name || 'Audio',
        mediaId: args.mediaId,
        duration: secToTime(segmentDur),
        startTime: secToTime(args.startSec),
        trimStart,
        trimEnd: ZERO_MEDIA_TIME,
        sourceDuration: secToTime(trimStartSec + segmentDur),
        params: {
            volume: args.volume ?? 1,
            muted: false,
        },
    } as AudioElement;
}

// ── Caption animation helpers ──────────────────────────────────────────────────

export function typewriterAnimation(durationSec: number, revealPortion = 0.7): ElementAnimations {
    const revealEnd = Math.max(0.1, durationSec * revealPortion);
    return {
        revealProgress: scalarChannel([
            { tSec: 0, value: 0 },
            { tSec: revealEnd, value: 1 },
        ]),
    };
}

function buildCaptionKeyframeAnimations(args: {
    keyframes: CaptionKeyframe[];
    durationSec: number;
    baseX: number;
    baseY: number;
}): ElementAnimations {
    const sorted = [...args.keyframes]
        .map((k) => ({ ...k, tNormalized: Math.max(0, Math.min(1, Number(k.tNormalized) || 0)) }))
        .sort((a, b) => a.tNormalized - b.tNormalized);
    const channelFor = (read: (k: CaptionKeyframe) => number | undefined): ScalarChannel | undefined => {
        const points = sorted
            .map((k) => ({ tSec: k.tNormalized * args.durationSec, value: read(k) }))
            .filter((p): p is { tSec: number; value: number } => typeof p.value === 'number' && Number.isFinite(p.value));
        return points.length > 0 ? scalarChannel(points) : undefined;
    };
    const animations: ElementAnimations = {};
    const opacity    = channelFor((k) => k.opacity);
    const scale      = channelFor((k) => k.scale);
    const translateX = channelFor((k) => typeof k.translateX === 'number' ? args.baseX + k.translateX : undefined);
    const translateY = channelFor((k) => typeof k.translateY === 'number' ? args.baseY + k.translateY : undefined);
    const rotate     = channelFor((k) => k.rotateDeg);
    if (opacity)    animations.opacity = opacity;
    if (scale)      { animations['transform.scaleX'] = scale; animations['transform.scaleY'] = scale; }
    if (translateX) animations['transform.positionX'] = translateX;
    if (translateY) animations['transform.positionY'] = translateY;
    if (rotate)     animations['transform.rotate'] = rotate;
    return animations;
}

function buildCaptionPresetAnimations(args: {
    animation?: string;
    durationSec: number;
    baseX: number;
    baseY: number;
}): ElementAnimations | undefined {
    const animation = String(args.animation || '').toLowerCase();
    const inDur  = Math.min(0.4,  Math.max(0.1, args.durationSec * 0.25));
    const outDur = Math.min(0.25, Math.max(0.1, args.durationSec * 0.2));
    const animations: ElementAnimations = {};
    if (animation === 'typewriter') {
        Object.assign(animations, typewriterAnimation(args.durationSec));
    } else if (animation === 'fade' || animation === 'fade-in') {
        animations.opacity = scalarChannel([
            { tSec: 0,                                           value: 0 },
            { tSec: inDur,                                       value: 1 },
            { tSec: Math.max(inDur, args.durationSec - outDur), value: 1 },
            { tSec: args.durationSec,                            value: 0 },
        ]);
    } else if (animation === 'slide-up') {
        animations.opacity = scalarChannel([
            { tSec: 0, value: 0 }, { tSec: inDur, value: 1 },
        ]);
        animations['transform.positionY'] = scalarChannel([
            { tSec: 0, value: args.baseY + 40 }, { tSec: inDur, value: args.baseY },
        ]);
    } else if (animation === 'pop' || animation === 'pop-in' || animation === 'scale-bounce') {
        animations.opacity = scalarChannel([
            { tSec: 0, value: 0 }, { tSec: inDur * 0.5, value: 1 },
        ]);
        animations['transform.scaleX'] = scalarChannel([
            { tSec: 0, value: 0.85 }, { tSec: inDur, value: 1 },
        ]);
        animations['transform.scaleY'] = scalarChannel([
            { tSec: 0, value: 0.85 }, { tSec: inDur, value: 1 },
        ]);
    }
    return Object.keys(animations).length > 0 ? animations : undefined;
}

// ── Caption element ────────────────────────────────────────────────────────────

/** Tạo TextElement từ CaptionItem. */
export function makeCaptionElement(args: {
    caption: CaptionItem;
    sceneStartSec: number;
    canvasSize: TCanvasSize;
    name?: string;
}): TextElement {
    const { caption, sceneStartSec, canvasSize } = args;
    const absoluteStart =
        (Number.isFinite(Number(sceneStartSec)) ? Number(sceneStartSec) : 0)
        + (Number.isFinite(Number(caption.startSec)) ? Number(caption.startSec) : 0);
    const durationSec = Number.isFinite(Number(caption.durationSec)) ? Number(caption.durationSec) : 0.1;
    const baseX = captionPositionX(caption.position, canvasSize.width);
    const baseY = captionPositionY(caption.position, canvasSize.height);
    const animations = Array.isArray(caption.keyframes) && caption.keyframes.length >= 2
        ? buildCaptionKeyframeAnimations({ keyframes: caption.keyframes, durationSec, baseX, baseY })
        : buildCaptionPresetAnimations({ animation: caption.animation, durationSec, baseX, baseY });
    return {
        id: uid('txt'),
        type: 'text',
        name: args.name || caption.text.slice(0, 20),
        duration: secToTime(durationSec),
        startTime: secToTime(absoluteStart),
        trimStart: ZERO_MEDIA_TIME,
        trimEnd: ZERO_MEDIA_TIME,
        params: {
            content: caption.text,
            fontSize: captionFontSizeV3(caption.fontSizePx, canvasSize.height),
            fontFamily: normalizeStudioFontFamily(caption.fontFamily),
            color: caption.textColor || '#ffffff',
            textAlign: captionTextAlign(caption.position),
            fontWeight: normalizeFontWeight(caption.fontWeight),
            fontStyle: normalizeFontStyle(caption.fontStyle),
            textDecoration: 'none',
            textTransform: 'none',
            letterSpacing: 0,
            lineHeight: 1.2,
            'background.enabled': false,
            'background.color': '#000000',
            'background.cornerRadius': 0,
            'background.paddingX': 30,
            'background.paddingY': 42,
            'background.offsetX': 0,
            'background.offsetY': 0,
            'stroke.width': caption.outline?.width ?? KEYWORD_CAPTION_OUTLINE.width,
            'stroke.color': caption.outline?.color || KEYWORD_CAPTION_OUTLINE.color,
            revealProgress: 1,
            'transform.positionX': baseX,
            'transform.positionY': baseY,
            'transform.scaleX': 1,
            'transform.scaleY': 1,
            'transform.rotate': 0,
            opacity: 1,
            blendMode: 'normal',
        },
        ...(animations ? { animations } : {}),
    };
}

// ── Fade-to-black helper (mutates element) ─────────────────────────────────────

import { mediaTimeToSeconds } from '../../wasm/media-time';

export function applyMiddleSceneFadeOut(element: VideoElement, fadeSec: number): void {
    const durationSec = mediaTimeToSeconds({ time: element.duration });
    if (!Number.isFinite(durationSec) || durationSec <= 0) return;
    const safeFade = Math.min(fadeSec, durationSec);
    if (safeFade < 0.05) return;
    const fadeStartSec = Math.max(0, durationSec - safeFade);
    element.animations = {
        ...(element.animations || {}),
        opacity: scalarChannel([
            { tSec: 0,           value: 1 },
            { tSec: fadeStartSec, value: 1 },
            { tSec: durationSec,  value: 0 },
        ]),
    };
}
