/**
 * commandBus/recipe-text-audio.ts
 * High-level recipe commands: text insert/update/remove, audio insert/fade,
 * opacity fades, bookmark range, news ticker,
 * multi-element helpers (muteTracks, applyEffect, deleteEffects).
 *
 * Insertion order matches original COMMAND_REGISTRY exactly.
 */
import { z } from 'zod';

import { Command } from '@v3/commands/base-command';
import { BatchCommand } from '@v3/commands/batch-command';
import { EditorCore } from '@v3/core';
import { isBookmarkAtTime } from '@v3/timeline/bookmarks/utils';

import { InsertElementCommand } from '@v3/commands/timeline/element/insert-element';
import { DeleteElementsCommand } from '@v3/commands/timeline/element/delete-elements';
import { UpdateElementsCommand } from '@v3/commands/timeline/element/update-elements';
import { AddClipEffectCommand } from '@v3/commands/timeline/element/effects/add-effect';
import { RemoveClipEffectCommand } from '@v3/commands/timeline/element/effects/remove-effect';
import { UpsertKeyframeCommand } from '@v3/commands/timeline/element/keyframes/upsert-keyframe';
import { ToggleBookmarkCommand } from '@v3/commands/scene/toggle-bookmark';
import { ToggleTrackMuteCommand } from '@v3/commands/timeline/track/toggle-track-mute';

import { ZERO_MEDIA_TIME, addMediaTime, mediaTimeFromSeconds, subMediaTime } from '@v3/wasm';
import { DEFAULTS } from '@v3/timeline/defaults';
import { buildLibraryAudioElement } from '@v3/timeline/element-utils';
import { normalizeStudioFontFamily } from '@v3/text/typography';

import { def, elementRefSchema, mediaTimeSchema, toMediaTime, type CommandDef } from './types';

export const recipeTextAudioDefs: Record<string, CommandDef> = {
  'studio.text.insert': def(
    'studio.text.insert',
    'Thêm caption text vào timeline. Args user-friendly: text, startSec, durationSec, fontSize/color/fontFamily optional. Tự build CreateTextElement đầy đủ params từ DEFAULTS.text.',
    z.object({
      text: z.string().min(1),
      startSec: z.number().nonnegative(),
      durationSec: z.number().positive(),
      fontSize: z.number().positive().optional(),
      color: z.string().optional(),
      fontFamily: z.string().optional(),
      trackId: z.string().optional(),
    }),
    (args) => {
      const baseParams = { ...DEFAULTS.text.element.params } as Record<string, unknown>;
      baseParams.content = args.text;
      if (args.fontSize !== undefined) {
        baseParams.fontSize = Math.min(28, Math.max(18, args.fontSize));
      }
      baseParams.fontFamily = normalizeStudioFontFamily(String(baseParams.fontFamily || ''));
      if (baseParams['transform.positionY'] === 0 || baseParams['transform.positionY'] === 35) {
        baseParams['transform.positionY'] = -35;
      }
      if (args.color !== undefined) baseParams.color = args.color;
      if (args.fontFamily !== undefined) baseParams.fontFamily = normalizeStudioFontFamily(args.fontFamily);
      const element = {
        type: 'text' as const,
        name: args.text.slice(0, 30) || 'Text',
        duration: mediaTimeFromSeconds({ seconds: args.durationSec }),
        startTime: mediaTimeFromSeconds({ seconds: args.startSec }),
        trimStart: ZERO_MEDIA_TIME,
        trimEnd: ZERO_MEDIA_TIME,
        params: baseParams as never,
      };
      const placement = args.trackId
        ? { mode: 'explicit' as const, trackId: args.trackId }
        : { mode: 'auto' as const };
      return new InsertElementCommand({ element, placement } as never);
    },
  ),

  'studio.audio.insertLibrary': def(
    'studio.audio.insertLibrary',
    'Thêm audio library/URL vào timeline. Args: sourceUrl (creator-library/blob/file/http), name, startSec, durationSec.',
    z.object({
      sourceUrl: z.string().min(1),
      name: z.string().min(1),
      startSec: z.number().nonnegative().default(0),
      durationSec: z.number().positive(),
      trackId: z.string().optional(),
    }),
    (args) => {
      const element = buildLibraryAudioElement({
        sourceUrl: args.sourceUrl,
        name: args.name,
        startTime: mediaTimeFromSeconds({ seconds: args.startSec }),
        duration: mediaTimeFromSeconds({ seconds: args.durationSec }),
      });
      const placement = args.trackId
        ? { mode: 'explicit' as const, trackId: args.trackId }
        : { mode: 'auto' as const, trackType: 'audio' as const };
      return new InsertElementCommand({ element, placement } as never);
    },
  ),

  'studio.text.update': def(
    'studio.text.update',
    'Cập nhật element text — chỉ áp field được truyền (content, font, màu, start/duration).',
    z.object({
      element: elementRefSchema,
      text: z.string().min(1).optional(),
      fontSize: z.number().positive().optional(),
      color: z.string().optional(),
      fontFamily: z.string().optional(),
      startSec: z.number().nonnegative().optional(),
      durationSec: z.number().positive().optional(),
    }),
    (args) => {
      const paramsPatch: Record<string, unknown> = {};
      if (args.text !== undefined) paramsPatch.content = args.text;
      if (args.fontSize !== undefined) paramsPatch.fontSize = args.fontSize;
      if (args.color !== undefined) paramsPatch.color = args.color;
      if (args.fontFamily !== undefined) paramsPatch.fontFamily = normalizeStudioFontFamily(args.fontFamily);

      const patch: Record<string, unknown> = {};
      if (Object.keys(paramsPatch).length > 0) {
        patch.params = paramsPatch as never;
      }
      if (args.startSec !== undefined) {
        patch.startTime = mediaTimeFromSeconds({ seconds: args.startSec });
      }
      if (args.durationSec !== undefined) {
        patch.duration = mediaTimeFromSeconds({ seconds: args.durationSec });
      }

      return new UpdateElementsCommand({
        updates: [
          {
            trackId: args.element.trackId,
            elementId: args.element.elementId,
            patch: patch as never,
          },
        ],
      });
    },
  ),

  'studio.text.remove': def(
    'studio.text.remove',
    'Xóa một hoặc nhiều text/caption elements khỏi timeline.',
    z.object({
      elements: z.array(elementRefSchema).min(1),
    }),
    (args) =>
      new DeleteElementsCommand({
        elements: args.elements.map((el) => ({
          trackId: el.trackId,
          elementId: el.elementId,
        })),
      }),
  ),

  'studio.fadeIn': def(
    'studio.fadeIn',
    'Fade in opacity 0→1 trong khoảng durationSec từ startTime của element. Tạo 2 keyframe opacity. Args: elements (1 element), durationSec, fromTimeTicks (optional — mặc định startTime của element).',
    z.object({
      element: elementRefSchema,
      durationSec: z.number().positive(),
      fromTime: mediaTimeSchema.optional(),
    }),
    (args) => {
      const startTime = args.fromTime ? toMediaTime(args.fromTime) : ZERO_MEDIA_TIME;
      const endTime = addMediaTime({
        a: startTime,
        b: mediaTimeFromSeconds({ seconds: args.durationSec }),
      });
      const k1 = new UpsertKeyframeCommand({
        trackId: args.element.trackId,
        elementId: args.element.elementId,
        propertyPath: 'opacity' as never,
        time: startTime,
        value: 0 as never,
        interpolation: 'linear' as never,
      });
      const k2 = new UpsertKeyframeCommand({
        trackId: args.element.trackId,
        elementId: args.element.elementId,
        propertyPath: 'opacity' as never,
        time: endTime,
        value: 1 as never,
        interpolation: 'linear' as never,
      });
      return new BatchCommand([k1, k2]);
    },
  ),

  'studio.audio.volumeFadeIn': def(
    'studio.audio.volumeFadeIn',
    'Fade in volume (dB) −60→0 trên clip audio/video. 2 keyframe volume. Args: element, durationSec, fromTime optional.',
    z.object({
      element: elementRefSchema,
      durationSec: z.number().positive(),
      fromTime: mediaTimeSchema.optional(),
    }),
    (args) => {
      const startTime = args.fromTime ? toMediaTime(args.fromTime) : ZERO_MEDIA_TIME;
      const endTime = addMediaTime({
        a: startTime,
        b: mediaTimeFromSeconds({ seconds: args.durationSec }),
      });
      return new BatchCommand([
        new UpsertKeyframeCommand({
          trackId: args.element.trackId,
          elementId: args.element.elementId,
          propertyPath: 'volume' as never,
          time: startTime,
          value: -60 as never,
          interpolation: 'linear' as never,
        }),
        new UpsertKeyframeCommand({
          trackId: args.element.trackId,
          elementId: args.element.elementId,
          propertyPath: 'volume' as never,
          time: endTime,
          value: 0 as never,
          interpolation: 'linear' as never,
        }),
      ]);
    },
  ),

  'studio.audio.volumeFadeOut': def(
    'studio.audio.volumeFadeOut',
    'Fade out volume (dB) 0→−60. Args: element, durationSec, endTime (local ticks).',
    z.object({
      element: elementRefSchema,
      durationSec: z.number().positive(),
      endTime: mediaTimeSchema,
    }),
    (args) => {
      const endTime = toMediaTime(args.endTime);
      const durationTime = mediaTimeFromSeconds({ seconds: args.durationSec });
      const rawStart = subMediaTime({ a: endTime, b: durationTime });
      const startTime =
        Number(rawStart) < Number(ZERO_MEDIA_TIME) ? ZERO_MEDIA_TIME : rawStart;
      return new BatchCommand([
        new UpsertKeyframeCommand({
          trackId: args.element.trackId,
          elementId: args.element.elementId,
          propertyPath: 'volume' as never,
          time: startTime,
          value: 0 as never,
          interpolation: 'linear' as never,
        }),
        new UpsertKeyframeCommand({
          trackId: args.element.trackId,
          elementId: args.element.elementId,
          propertyPath: 'volume' as never,
          time: endTime,
          value: -60 as never,
          interpolation: 'linear' as never,
        }),
      ]);
    },
  ),

  'studio.fadeOut': def(
    'studio.fadeOut',
    'Fade out opacity 1→0 trong khoảng durationSec kết thúc tại endTime. Tạo 2 keyframe opacity. Nếu durationSec > endTime, startTime clamp về 0.',
    z.object({
      element: elementRefSchema,
      durationSec: z.number().positive(),
      endTime: mediaTimeSchema,
    }),
    (args) => {
      const endTime = toMediaTime(args.endTime);
      const durationTime = mediaTimeFromSeconds({ seconds: args.durationSec });
      // Clamp: nếu durationSec > endTime thì underflow → dùng ZERO_MEDIA_TIME
      const rawStart = subMediaTime({ a: endTime, b: durationTime });
      const startTime = (Number(rawStart) < Number(ZERO_MEDIA_TIME))
        ? ZERO_MEDIA_TIME
        : rawStart;
      const k1 = new UpsertKeyframeCommand({
        trackId: args.element.trackId,
        elementId: args.element.elementId,
        propertyPath: 'opacity' as never,
        time: startTime,
        value: 1 as never,
        interpolation: 'linear' as never,
      });
      const k2 = new UpsertKeyframeCommand({
        trackId: args.element.trackId,
        elementId: args.element.elementId,
        propertyPath: 'opacity' as never,
        time: endTime,
        value: 0 as never,
        interpolation: 'linear' as never,
      });
      return new BatchCommand([k1, k2]);
    },
  ),

  'studio.bookmarkRange': def(
    'studio.bookmarkRange',
    'Đánh 2 bookmark cho 1 đoạn (start + end). Skip nếu time đã có bookmark — KHÔNG xoá bookmark có sẵn (ToggleBookmark idempotent fix).',
    z.object({
      startTime: mediaTimeSchema,
      endTime: mediaTimeSchema,
    }),
    (args) => {
      const startT = toMediaTime(args.startTime);
      const endT = toMediaTime(args.endTime);
      const scene = EditorCore.getInstance().scenes.getActiveSceneOrNull();
      const existing = scene?.bookmarks ?? [];
      const ops: Command[] = [];
      if (!isBookmarkAtTime({ bookmarks: existing, frameTime: startT })) {
        ops.push(new ToggleBookmarkCommand(startT));
      }
      if (!isBookmarkAtTime({ bookmarks: existing, frameTime: endT })) {
        ops.push(new ToggleBookmarkCommand(endT));
      }
      // BatchCommand([]) là no-op an toàn — vẫn push history entry rỗng
      return new BatchCommand(ops);
    },
  ),

  'studio.muteTracks': def(
    'studio.muteTracks',
    'Mute nhiều audio tracks cùng lúc — wrap nhiều ToggleTrackMute thành 1 undo unit.',
    z.object({
      trackIds: z.array(z.string()).min(1),
    }),
    (args) => new BatchCommand(
      args.trackIds.map((id) => new ToggleTrackMuteCommand(id)),
    ),
  ),

  'studio.applyEffectToMany': def(
    'studio.applyEffectToMany',
    'Thêm cùng 1 effect vào nhiều elements — vd "apply blur to all clips in track A".',
    z.object({
      elements: z.array(elementRefSchema).min(1),
      effectType: z.string(),
    }),
    (args) => new BatchCommand(
      args.elements.map((el) => new AddClipEffectCommand({
        trackId: el.trackId,
        elementId: el.elementId,
        effectType: args.effectType,
      })),
    ),
  ),

  'studio.deleteEffectsFromMany': def(
    'studio.deleteEffectsFromMany',
    'Xoá effect khỏi nhiều elements cùng lúc. Mỗi item là { trackId, elementId, effectId }.',
    z.object({
      targets: z.array(z.object({
        trackId: z.string(),
        elementId: z.string(),
        effectId: z.string(),
      })).min(1),
    }),
    (args) => new BatchCommand(
      args.targets.map((t) => new RemoveClipEffectCommand(t)),
    ),
  ),

  'studio.text.newsTicker': def(
    'studio.text.newsTicker',
    'News ticker — text chạy ngang dưới đáy màn hình (như thời sự VTV/CNN). Tự insert text element + 2 keyframe positionX scroll từ phải→trái trong durationSec. Args: text (UPPERCASE auto), startSec, durationSec (thường = scene total). Optional: scrollSec (thời gian 1 lượt chạy hết, default 8), bgColor (default đen), color (default trắng), fontSize, verticalRatio (vị trí Y, default 0.45 = gần đáy).',
    z.object({
      text: z.string().min(1),
      startSec: z.number().nonnegative(),
      durationSec: z.number().positive(),
      scrollSec: z.number().positive().default(8),
      bgColor: z.string().default('#000000'),
      color: z.string().default('#ffffff'),
      fontSize: z.number().positive().default(7),
      verticalRatio: z.number().min(0).max(0.5).default(0.45),
      trackId: z.string().optional(),
    }),
    (args) => {
      const canvas = EditorCore.getInstance().project.getActiveOrNull()?.settings.canvasSize;
      const canvasW = canvas?.width ?? 1920;
      const canvasH = canvas?.height ?? 1080;

      // Position Y: verticalRatio 0.45 → đẩy text xuống 90% chiều cao canvas (gần đáy).
      // Param transform.positionY trong scaled-coord (canvas/2 = center). Bottom = +canvasH/2.
      const positionY = canvasH * args.verticalRatio;

      // Bắt đầu vị trí X = +canvasW (ngoài rìa phải), kết thúc = -canvasW (ngoài rìa trái)
      const startX = canvasW;
      const endX = -canvasW;

      // Build text element params từ DEFAULTS
      const baseParams = { ...DEFAULTS.text.element.params } as Record<string, unknown>;
      baseParams.content = args.text;
      baseParams.fontSize = args.fontSize;
      baseParams.color = args.color;
      baseParams.textAlign = 'left';
      baseParams.fontWeight = 'bold';
      // Keep the Studio default font.
      baseParams.textTransform = 'uppercase';
      // Background bar full-width (visually = thanh đen ngang)
      baseParams['background.enabled'] = true;
      baseParams['background.color'] = args.bgColor;
      baseParams['background.paddingX'] = 60;
      baseParams['background.paddingY'] = 18;
      baseParams['background.cornerRadius'] = 0;
      baseParams['transform.positionX'] = startX;
      baseParams['transform.positionY'] = positionY;

      const elementId = `ticker-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const element = {
        type: 'text' as const,
        id: elementId,
        name: `Ticker: ${args.text.slice(0, 30)}`,
        duration: mediaTimeFromSeconds({ seconds: args.durationSec }),
        startTime: mediaTimeFromSeconds({ seconds: args.startSec }),
        trimStart: ZERO_MEDIA_TIME,
        trimEnd: ZERO_MEDIA_TIME,
        params: baseParams as never,
      };
      const placement = args.trackId
        ? { mode: 'explicit' as const, trackId: args.trackId }
        : { mode: 'auto' as const };

      // Track ID dùng cho keyframes — InsertElementCommand resolve trackId thực khi execute.
      const insertCmd = new InsertElementCommand({ element, placement } as never);

      class LinkTickerKeyframes extends Command {
        private kfCommands: UpsertKeyframeCommand[] = [];
        execute() {
          // Fallback: dùng trackId từ args (nếu user pass explicit) hoặc resolve qua scene
          // sau insert — element.id stable, scan tracks tìm element.
          let resolvedTrackId = args.trackId ?? '';
          if (!resolvedTrackId) {
            const scene = EditorCore.getInstance().scenes.getActiveSceneOrNull();
            const allTracks = scene
              ? [scene.tracks.main, ...(scene.tracks.overlay ?? []), ...(scene.tracks.audio ?? [])]
              : [];
            for (const t of allTracks) {
              if ((t as { elements?: Array<{ id: string }> }).elements?.some((e) => e.id === elementId)) {
                resolvedTrackId = t.id;
                break;
              }
            }
          }
          if (!resolvedTrackId) return undefined;

          const startT = mediaTimeFromSeconds({ seconds: args.startSec });
          const endT = mediaTimeFromSeconds({ seconds: args.startSec + args.durationSec });
          // Số lần scroll trong durationSec
          const loops = Math.max(1, Math.floor(args.durationSec / args.scrollSec));
          for (let i = 0; i <= loops; i++) {
            const ratio = i / loops;
            const t = addMediaTime({
              a: startT,
              b: mediaTimeFromSeconds({ seconds: ratio * args.durationSec }),
            });
            // Alternating: each loop reset to startX, end at endX
            // Step interpolation cho keyframe đầu mỗi loop (jump back), linear cho cuối
            const isLoopStart = i % 2 === 0;
            const value = isLoopStart ? startX : endX;
            const interp = i === 0 ? 'linear' : (isLoopStart ? 'step' : 'linear');
            this.kfCommands.push(
              new UpsertKeyframeCommand({
                trackId: resolvedTrackId,
                elementId,
                propertyPath: 'transform.positionX' as never,
                time: t,
                value: value as never,
                interpolation: interp as never,
              }),
            );
          }
          // Đảm bảo keyframe cuối ở endTime = endX
          this.kfCommands.push(
            new UpsertKeyframeCommand({
              trackId: resolvedTrackId,
              elementId,
              propertyPath: 'transform.positionX' as never,
              time: endT,
              value: endX as never,
              interpolation: 'linear' as never,
            }),
          );
          for (const kf of this.kfCommands) kf.execute();
          return undefined;
        }
        undo(): void {
          for (let i = this.kfCommands.length - 1; i >= 0; i--) {
            this.kfCommands[i].undo();
          }
        }
      }

      return new BatchCommand([insertCmd, new LinkTickerKeyframes()]);
    },
  ),
};
