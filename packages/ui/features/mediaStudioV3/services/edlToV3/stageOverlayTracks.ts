/**
 * Stage: build overlay tracks — captions, intro overlay và title cards.
 */

import type { SceneEntry } from '../../types/autoEditEdl';
import type {
    TextElement,
    GraphicElement,
    ImageElement,
    VideoElement,
    VideoTrack,
    OverlayTrack,
} from '../../timeline/types';
import { uid, finiteNumber } from './helpers';
import { makeCaptionElement } from './baseElements';
import {
    makeIntroTextOverlayElement,
    makeIntroDimElement,
    makeSectionTitleCardElements,
    makeFullScreenTitleMediaElement,
} from './overlayElements';
import type { TCanvasSize } from '../../project/types';

export interface OverlayTracksBuildResult {
    overlayTracks: OverlayTrack[];
    captionElements: TextElement[];
    introTextElements: TextElement[];
    introDimElements: GraphicElement[];
    titleCardBgElements: GraphicElement[];
    titleCardTextElements: TextElement[];
    titleMediaElements: Array<ImageElement | VideoElement>;
}

export function buildOverlayTracks(
    sortedScenes: SceneEntry[],
    canvasSize: TCanvasSize,
    getOrCreateMediaId: (filePath: string, kind: 'video' | 'audio' | 'image', name: string) => string,
): OverlayTracksBuildResult {
    // ── Build caption overlay tracks ──────────────────────────────────────────
    // Mỗi scene có thể có nhiều captions — gom tất cả vào 1 TextTrack
    const captionElements: TextElement[] = [];
    const introTextElements: TextElement[] = [];
    const introDimElements: GraphicElement[] = [];
    for (const scene of sortedScenes) {
        if (scene.introTextOverlay?.text) {
            const sceneStartSec = finiteNumber(scene.startSec, 0);
            const sceneEndSec = Math.max(sceneStartSec + 0.1, finiteNumber(scene.endSec, sceneStartSec + 0.1));
            const introTextElement = makeIntroTextOverlayElement({
                text: scene.introTextOverlay.text,
                sceneStartSec,
                sceneEndSec,
                canvasSize,
            });
            if (introTextElement) {
                introTextElements.push(introTextElement);
                introDimElements.push(makeIntroDimElement({
                    sceneStartSec,
                    sceneEndSec,
                    canvasSize,
                }));
            }
        }
        if (!scene.captions?.length) continue;
        const sceneStartAbs = finiteNumber(scene.startSec, 0);
        const sceneEndAbs = Math.max(sceneStartAbs + 0.05, finiteNumber(scene.endSec, sceneStartAbs + 0.05));
        const sceneDurAbs = sceneEndAbs - sceneStartAbs;
        for (let ci = 0; ci < scene.captions.length; ci++) {
            const rawCaption = scene.captions[ci];
            const capStart = Math.max(0, finiteNumber(rawCaption.startSec, 0));
            const capDur = Math.max(0.05, finiteNumber(rawCaption.durationSec, 0.05));
            // keywordCaptionAgent đôi khi ra timing dư (startSec gần/vượt
            // sectionDur). Skip nếu caption bắt đầu sau khi scene đã hết;
            // clamp duration nếu lấn qua scene end để caption KHÔNG hiện sau
            // khi video tắt.
            if (capStart >= sceneDurAbs - 0.05) continue;
            const clampedDur = Math.min(capDur, Math.max(0.05, sceneDurAbs - capStart));
            const safeCaption = clampedDur === capDur
                ? rawCaption
                : { ...rawCaption, durationSec: clampedDur };
            captionElements.push(makeCaptionElement({
                caption: safeCaption,
                sceneStartSec: scene.startSec,
                canvasSize,
                name: `Caption S${scene.sectionIndex + 1}.${ci + 1}`,
            }));
        }
    }

    const overlayTracks: OverlayTrack[] = [];
    if (introTextElements.length > 0) {
        overlayTracks.push({
            id: uid('track'),
            name: 'Mở đầu · tiêu đề',
            type: 'text',
            elements: introTextElements,
            hidden: false,
        });
    }
    if (captionElements.length > 0) {
        overlayTracks.push({
            id: uid('track'),
            name: 'Captions',
            type: 'text',
            elements: captionElements,
            hidden: false,
        });
    }

    // ── Title cards + media tiêu đề 2s đầu cho section giữa (skip Mở đầu + Kết) ──
    // Section có `title<N>` (titleLeadIn) → cửa sổ lead [startSec−lead, startSec]
    // chiếu media full-screen + khung tiêu đề; voice và caption giữ ở startSec.
    // Section không có title media thì card hiện 2 giây tại startSec.
    const titleCardRedElements: GraphicElement[] = [];
    const titleCardBlackElements: GraphicElement[] = [];
    const titleCardTextElements: TextElement[] = [];
    const titleMediaElements: Array<ImageElement | VideoElement> = [];
    for (let si = 0; si < sortedScenes.length; si++) {
        if (si === 0 || si === sortedScenes.length - 1) continue;
        const scene = sortedScenes[si];
        const sectionName = String(scene.sectionRole || '').trim();
        if (!sectionName) continue;
        const lead = Math.max(0, finiteNumber(scene.titleLeadIn?.durationSec, 0));
        const cardStartSec = Math.max(0, finiteNumber(scene.startSec, 0) - lead);
        const { redBar, blackBar, text } = makeSectionTitleCardElements({
            sectionName,
            sceneStartSec: cardStartSec,
            canvasSize,
        });
        titleCardRedElements.push(redBar);
        titleCardBlackElements.push(blackBar);
        titleCardTextElements.push(text);
        const media = scene.titleLeadIn;
        if (media?.mediaPath && lead > 0) {
            const kind = media.mediaKind === 'video' ? 'video' : 'image';
            titleMediaElements.push(makeFullScreenTitleMediaElement({
                mediaKind: kind,
                mediaId: getOrCreateMediaId(media.mediaPath, kind, `Tiêu đề S${scene.sectionIndex + 1}`),
                startSec: cardStartSec,
                durationSec: lead,
                name: `Tiêu đề phần S${scene.sectionIndex + 1}`,
            }));
        }
    }
    // Z-order V3: track ĐẦU array = TOP. Stack (trên→dưới): tên section > thanh ĐEN
    // > thanh ĐỎ (đè sau, ló 2 bên) > media tiêu đề > captions > video chính.
    // unshift theo thứ tự NGƯỢC (media → đỏ → đen → chữ).
    if (titleMediaElements.length > 0) {
        overlayTracks.unshift({
            id: uid('track'),
            name: 'Tiêu đề phần · media',
            type: 'video',
            elements: titleMediaElements,
            muted: true,
            hidden: false,
        } as VideoTrack as OverlayTrack);
    }
    if (titleCardRedElements.length > 0) {
        overlayTracks.unshift({
            id: uid('track'),
            name: 'Title card · đỏ',
            type: 'graphic',
            elements: titleCardRedElements,
            hidden: false,
        });
    }
    if (titleCardBlackElements.length > 0) {
        overlayTracks.unshift({
            id: uid('track'),
            name: 'Title card · đen',
            type: 'graphic',
            elements: titleCardBlackElements,
            hidden: false,
        });
    }
    if (titleCardTextElements.length > 0) {
        overlayTracks.unshift({
            id: uid('track'),
            name: 'Title card · tên section',
            type: 'text',
            elements: titleCardTextElements,
            hidden: false,
        });
    }

    if (introDimElements.length > 0) {
        overlayTracks.push({
            id: uid('track'),
            name: 'Mở đầu · nền mờ',
            type: 'graphic',
            elements: introDimElements,
            hidden: false,
        });
    }
    return {
        overlayTracks,
        captionElements,
        introTextElements,
        introDimElements,
        titleCardBgElements: [...titleCardRedElements, ...titleCardBlackElements],
        titleCardTextElements,
        titleMediaElements,
    };
}
