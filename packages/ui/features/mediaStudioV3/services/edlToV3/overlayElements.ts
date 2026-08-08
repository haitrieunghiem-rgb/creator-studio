/**
 * Overlay element factories — intro text/dim và section title card.
 */

import type { TCanvasSize } from '../../project/types';
import type { TextElement, GraphicElement, ImageElement, VideoElement } from '../../timeline/types';
import { normalizeStudioFontFamily } from '../../text/typography';
import {
    INTRO_DIM_MAX_OPACITY,
    INTRO_HEADLINE_FONT_MAX_PX,
    INTRO_HEADLINE_FONT_MIN_PX,
    INTRO_HEADLINE_FONT_SCALE,
    INTRO_TEXT_FILL_COLOR,
    INTRO_TEXT_FONT_FAMILY,
    INTRO_TEXT_OVERLAY_TAIL_SEC,
    INTRO_TEXT_STROKE_COLOR,
    INTRO_TEXT_STROKE_WIDTH_PX,
    splitIntroOverlayLines,
} from './overlayStyle';

import {
    uid, secToTime, ZERO_MEDIA_TIME, pxToV3FontSize, clamp,
    scalarChannel,
} from './helpers';
import {
    SECTION_TITLE_CARD_DURATION_SEC,
    SECTION_TITLE_CARD_FADE_IN_SEC,
    SECTION_TITLE_CARD_FADE_OUT_SEC,
    SECTION_TITLE_BAR_HEIGHT_FRACTION,
    SECTION_TITLE_BLACK_WIDTH_FRACTION,
    SECTION_TITLE_RED_WIDTH_FRACTION,
    SECTION_TITLE_BOTTOM_MARGIN_FRACTION,
    SECTION_TITLE_FONT_HEIGHT_RATIO,
    SECTION_TITLE_RED_COLOR,
} from './types';
import { typewriterAnimation, makeVideoElement } from './baseElements';

// ── Intro overlay ──────────────────────────────────────────────────────────────

function introHeadlineFontPx(text: string, canvasSize: TCanvasSize): number {
    const basePx = clamp(
        Math.min(canvasSize.width, canvasSize.height) * INTRO_HEADLINE_FONT_SCALE,
        INTRO_HEADLINE_FONT_MIN_PX,
        INTRO_HEADLINE_FONT_MAX_PX,
    );
    const maxWidthPx = canvasSize.width * 0.9;
    const fitPx = maxWidthPx / Math.max(1, text.length * 0.52);
    return Math.max(22, Math.min(basePx, fitPx));
}

export function makeIntroTextOverlayElement(args: {
    text: string;
    sceneStartSec: number;
    sceneEndSec: number;
    canvasSize: TCanvasSize;
}): TextElement | null {
    const lines = splitIntroOverlayLines(args.text);
    if (lines.length === 0) return null;
    const sceneDurationSec = Math.max(0.1, args.sceneEndSec - args.sceneStartSec);
    const durationSec = Math.min(INTRO_TEXT_OVERLAY_TAIL_SEC, sceneDurationSec);
    const startSec = Math.max(args.sceneStartSec, args.sceneEndSec - durationSec);
    const fontPx = introHeadlineFontPx(lines[0], args.canvasSize);
    return {
        id: uid('txt'),
        type: 'text',
        name: 'Mở đầu · tiêu đề',
        duration: secToTime(durationSec),
        startTime: secToTime(startSec),
        trimStart: ZERO_MEDIA_TIME,
        trimEnd: ZERO_MEDIA_TIME,
        params: {
            content: lines.join('\n'),
            fontSize: pxToV3FontSize(fontPx, args.canvasSize.height),
            fontFamily: normalizeStudioFontFamily(INTRO_TEXT_FONT_FAMILY),
            color: INTRO_TEXT_FILL_COLOR,
            textAlign: 'center',
            fontWeight: 'bold',
            fontStyle: 'normal',
            textDecoration: 'none',
            textTransform: 'none',
            letterSpacing: 0,
            lineHeight: 1.1,
            'background.enabled': false,
            'background.color': '#000000',
            'background.cornerRadius': 0,
            'background.paddingX': 0,
            'background.paddingY': 0,
            'background.offsetX': 0,
            'background.offsetY': 0,
            'stroke.width': INTRO_TEXT_STROKE_WIDTH_PX,
            'stroke.color': INTRO_TEXT_STROKE_COLOR,
            revealProgress: 1,
            'transform.positionX': 0,
            'transform.positionY': 0,
            'transform.scaleX': 1,
            'transform.scaleY': 1,
            'transform.rotate': 0,
            opacity: 1,
            blendMode: 'normal',
        },
        // Gõ xong sớm hơn để giữ lại khoảng 1,3 giây cho người xem đọc.
        animations: typewriterAnimation(durationSec, clamp((durationSec - 1.3) / durationSec, 0.5, 0.85)),
    };
}

export function makeIntroDimElement(args: {
    sceneStartSec: number;
    sceneEndSec: number;
    canvasSize: TCanvasSize;
}): GraphicElement {
    const sceneDurationSec = Math.max(0.1, args.sceneEndSec - args.sceneStartSec);
    const durationSec = Math.min(INTRO_TEXT_OVERLAY_TAIL_SEC, sceneDurationSec);
    const startSec = Math.max(args.sceneStartSec, args.sceneEndSec - durationSec);
    const minCanvas = Math.min(args.canvasSize.width, args.canvasSize.height);
    const fadeSec = Math.min(0.6, Math.max(0.2, durationSec / 4));
    return {
        id: uid('gfx'),
        type: 'graphic',
        definitionId: 'rectangle',
        name: 'Mở đầu · nền mờ',
        duration: secToTime(durationSec),
        startTime: secToTime(startSec),
        trimStart: ZERO_MEDIA_TIME,
        trimEnd: ZERO_MEDIA_TIME,
        params: {
            fill: '#000000',
            stroke: '#000000',
            strokeWidth: 0,
            cornerRadius: 0,
            'transform.positionX': 0,
            'transform.positionY': 0,
            'transform.scaleX': args.canvasSize.width / minCanvas,
            'transform.scaleY': args.canvasSize.height / minCanvas,
            'transform.rotate': 0,
            opacity: INTRO_DIM_MAX_OPACITY,
            blendMode: 'normal',
        },
        animations: {
            opacity: scalarChannel([
                { tSec: 0, value: 0 },
                { tSec: fadeSec, value: INTRO_DIM_MAX_OPACITY },
            ]),
        },
    };
}

// ── Section title card ─────────────────────────────────────────────────────────

/**
 * Section title card — lower-third hai thanh chữ nhật:
 *   - Thanh ĐEN (chứa tên section) NẰM TRÊN, hẹp hơn.
 *   - Thanh ĐỎ CÙNG chiều cao, RỘNG hơn, ĐÈ phía SAU (z dưới) → đỏ ló 2 bên
 *     như viền (KHÔNG tách rời). Chữ ĐỎ, in đậm, ĐỨNG, to.
 * Hiện 2s đầu mỗi section GIỮA (skip section 0 Mở đầu + section cuối Kết).
 * Z-order do stageOverlayTracks quyết (đen track trên, đỏ track dưới).
 *
 * Animation: fade-in + scale 0.85→1 (0.4s) → hold → fade-out (0.4s).
 */
export function makeSectionTitleCardElements(args: {
    sectionName: string;
    sceneStartSec: number;
    canvasSize: TCanvasSize;
}): { redBar: GraphicElement; blackBar: GraphicElement; text: TextElement } {
    const cardDur   = SECTION_TITLE_CARD_DURATION_SEC;
    const fadeIn    = SECTION_TITLE_CARD_FADE_IN_SEC;
    const fadeOut   = SECTION_TITLE_CARD_FADE_OUT_SEC;
    const holdStart = fadeIn;
    const holdEnd   = cardDur - fadeOut;

    const W = args.canvasSize.width;
    const H = args.canvasSize.height;
    const minCanvas = Math.min(W, H);

    const barH   = H * SECTION_TITLE_BAR_HEIGHT_FRACTION;
    const blackW = W * SECTION_TITLE_BLACK_WIDTH_FRACTION;
    const redW   = W * SECTION_TITLE_RED_WIDTH_FRACTION;
    const bottomMargin = H * SECTION_TITLE_BOTTOM_MARGIN_FRACTION;

    // Y: gốc CENTER canvas, +Y = xuống. 2 thanh CÙNG chiều cao + CÙNG tâm (đè nhau).
    const centerY = (H / 2 - bottomMargin) - barH / 2;

    const scaleOf = (px: number) => px / minCanvas;
    const fadeOpacity = scalarChannel([
        { tSec: 0, value: 0 }, { tSec: holdStart, value: 1 },
        { tSec: holdEnd, value: 1 }, { tSec: cardDur, value: 0 },
    ]);
    const fadeScale = (peak: number) => scalarChannel([
        { tSec: 0, value: peak * 0.85 }, { tSec: holdStart, value: peak },
        { tSec: holdEnd, value: peak }, { tSec: cardDur, value: peak * 0.85 },
    ]);

    const makeBar = (opts: {
        name: string; fill: string; widthPx: number; heightPx: number; centerY: number;
    }): GraphicElement => {
        const sx = scaleOf(opts.widthPx);
        const sy = scaleOf(opts.heightPx);
        return {
            id: uid('gfx'),
            type: 'graphic',
            definitionId: 'rectangle',
            name: opts.name,
            duration: secToTime(cardDur),
            startTime: secToTime(args.sceneStartSec),
            trimStart: ZERO_MEDIA_TIME,
            trimEnd: ZERO_MEDIA_TIME,
            params: {
                fill: opts.fill,
                stroke: opts.fill,
                strokeWidth: 0,
                cornerRadius: 0,
                'transform.positionX': 0,
                'transform.positionY': opts.centerY,
                'transform.scaleX': sx,
                'transform.scaleY': sy,
                'transform.rotate': 0,
                opacity: 1,
                blendMode: 'normal',
            },
            animations: {
                opacity: fadeOpacity,
                'transform.scaleX': fadeScale(sx),
                'transform.scaleY': fadeScale(sy),
            },
        };
    };

    const redBar = makeBar({
        name: `Title card · đỏ · ${args.sectionName}`,
        fill: SECTION_TITLE_RED_COLOR,
        widthPx: redW, heightPx: barH, centerY,
    });
    const blackBar = makeBar({
        name: `Title card · đen · ${args.sectionName}`,
        fill: '#000000',
        widthPx: blackW, heightPx: barH, centerY,
    });

    // Text tên section — ĐỎ (như cũ), in đậm, ĐỨNG (không nghiêng), to — căn giữa thanh.
    const fontPx = Math.round(barH * SECTION_TITLE_FONT_HEIGHT_RATIO);
    // V3 text bbox-center cao hơn visual-center vài px (descender ngắn) → đẩy XUỐNG
    // ~0.15×font để chữ căn giữa theo CHIỀU CAO thanh (cùng tỉ lệ chuẩn dải đáy).
    const textCenterY = centerY + Math.round(fontPx * 0.15);
    const text: TextElement = {
        id: uid('txt'),
        type: 'text',
        name: `Title text · ${args.sectionName}`,
        duration: secToTime(cardDur),
        startTime: secToTime(args.sceneStartSec),
        trimStart: ZERO_MEDIA_TIME,
        trimEnd: ZERO_MEDIA_TIME,
        params: {
            content: args.sectionName.toUpperCase(),
            fontSize: pxToV3FontSize(fontPx, args.canvasSize.height),
            fontFamily: normalizeStudioFontFamily(INTRO_TEXT_FONT_FAMILY),
            color: INTRO_TEXT_FILL_COLOR,
            textAlign: 'center',
            fontWeight: 'bold',
            fontStyle: 'normal',
            textDecoration: 'none',
            textTransform: 'none',
            letterSpacing: 0,
            lineHeight: 1,
            'stroke.width': 0,
            'stroke.color': '#000000',
            'background.enabled': false,
            'background.color': '#000000',
            'background.cornerRadius': 0,
            'background.paddingX': 0,
            'background.paddingY': 0,
            'background.offsetX': 0,
            'background.offsetY': 0,
            'transform.positionX': 0,
            'transform.positionY': textCenterY,
            'transform.scaleX': 1,
            'transform.scaleY': 1,
            'transform.rotate': 0,
            opacity: 1,
            blendMode: 'normal',
        },
        animations: {
            opacity: fadeOpacity,
            'transform.scaleX': fadeScale(1),
            'transform.scaleY': fadeScale(1),
        },
    };

    return { redBar, blackBar, text };
}

/**
 * Media tiêu đề phần (`title<N>` — ảnh/video) chiếu toàn màn hình cửa sổ lead:
 * fill kín canvas (cover), tắt tiếng. Đặt dưới khung tiêu đề,
 * trên nội dung chính (z-order ở stageOverlayTracks).
 */
export function makeFullScreenTitleMediaElement(args: {
    mediaKind: 'image' | 'video';
    mediaId: string;
    startSec: number;
    durationSec: number;
    name: string;
}): ImageElement | VideoElement {
    if (args.mediaKind === 'video') {
        return makeVideoElement({
            mediaId: args.mediaId,
            startSec: args.startSec,
            durationSec: args.durationSec,
            clipStartSec: 0,
            clipEndSec: args.durationSec,
            mediaFit: 'cover',
            name: args.name,
        });
    }
    const dur = secToTime(args.durationSec);
    return {
        id: uid('img'),
        type: 'image',
        name: args.name,
        mediaId: args.mediaId,
        duration: dur,
        startTime: secToTime(args.startSec),
        trimStart: ZERO_MEDIA_TIME,
        trimEnd: ZERO_MEDIA_TIME,
        sourceDuration: dur,
        params: {
            'transform.positionX': 0,
            'transform.positionY': 0,
            'transform.scaleX': 1,
            'transform.scaleY': 1,
            'transform.rotate': 0,
            opacity: 1,
            blendMode: 'normal',
            'media.fit': 'cover',
        },
    } as ImageElement;
}
