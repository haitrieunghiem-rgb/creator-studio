/**
 * Kiểu dữ liệu trung gian dùng để chuyển một edit decision list vào Studio V3.
 */

import type { SplitSegment } from '@creator-studio/core/services/autoEdit/segmentSplitBindings';

export interface CaptionKeyframe {
    tNormalized: number;
    opacity?: number;
    scale?: number;
    translateY?: number;
    translateX?: number;
    rotateDeg?: number;
    easing?: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
}

export interface CaptionItem {
    lineIndex?: number;
    text: string;
    startSec: number;
    durationSec: number;
    fontSizePx: number;
    fontWeight?: string;
    fontStyle?: 'normal' | 'italic';
    fontFamily?: string;
    textColor?: string;
    position?: string;
    animation?: string;
    highlights?: Array<{ text: string; color: string }>;
    shadow?: boolean;
    outline?: { width: number; color: string };
    keyframes?: CaptionKeyframe[];
}

export interface BrollTransformKeyframe {
    tNormalized: number;
    scale?: number;
    translateXPercent?: number;
    translateYPercent?: number;
    easing?: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
}

export interface SceneEntry {
    sectionIndex: number;
    sectionRole?: string;
    startSec: number;
    endSec: number;
    bRoll?: {
        clipPath: string;
        clipStartSec?: number;
        clipEndSec?: number;
        playbackRate?: number;
        transform?: { keyframes: BrollTransformKeyframe[] };
    };
    bRollSequence?: Array<{
        clipPath: string;
        clipStartSec?: number;
        clipEndSec?: number;
        playbackRate?: number;
    }>;
    voice?: {
        audioPath: string;
        startSec: number;
        endSec: number;
    };
    captions?: CaptionItem[];
    transitionOut?: string;
    spinInClockwise?: boolean;
    introTextOverlay?: {
        text: string;
    };
    imageOverlays?: Array<{
        imagePath: string;
        startSec: number;
        endSec: number;
        xFraction?: number;
        yFraction?: number;
        scale?: number;
        kind?: 'character' | 'item';
    }>;
    /** Chia màn (split-screen) theo đoạn. */
    splitSegments?: SplitSegment[];
    /**
     * Media tiêu đề phần (`title<N>`): chiếu TOÀN MÀN HÌNH `durationSec` giây ĐẦU
     * section (cửa sổ [startSec−durationSec, startSec]), kèm khung tiêu đề; voice +
     * visual + caption GIỮ ở `startSec` (đã được compose dời sau cửa sổ lead).
     */
    titleLeadIn?: {
        mediaPath: string;
        mediaKind: 'image' | 'video';
        durationSec: number;
    };
}

export type ColorGradePreset = 'none' | 'cinematic' | 'warm' | 'cool' | 'punchy' | 'vintage';

export interface ColorGrade {
    preset: ColorGradePreset;
    intensity?: number;
}

export interface BgmEntry {
    audioPath: string | null;
    volume: number;
    loop: boolean;
    mode?: 'full' | 'transition-stingers';
    stingerDurationSec?: number;
    fadeInMs?: number;
    fadeOutMs?: number;
    duck?: {
        enabled: boolean;
        attenuationDb?: number;
        attackMs?: number;
        releaseMs?: number;
        thresholdDb?: number;
    };
}

/**
 * Dải băng đáy (lower-third ticker) — render từ Section 1 trở đi (skip Mở đầu).
 * Composer gán videoTitle từ `section[0].introTextOverlay.text` user nhập.
 */
export interface BottomTickerConfig {
    slogan: string;
    videoTitle: string;
    /** Absolute path logo PNG. Empty = skip logo block. */
    logoPath: string;
}

export interface AutoEditEdl {
    ratio: string;
    totalDurationSec: number;
    intro?: { clipPath: string | null; durationSec: number };
    scenes: SceneEntry[];
    outro?: { clipPath: string | null; durationSec: number };
    bgm?: BgmEntry | null;
    colorGrade?: ColorGrade;
    bottomTicker?: BottomTickerConfig;
    warnings?: string[];
}
