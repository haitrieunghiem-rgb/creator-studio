/**
 * commandBus/recipe-animation.ts
 * High-level recipe commands: Ken Burns zoom, slide/zoom transitions,
 * dip-to-color transition.
 */
import { z } from 'zod';

import { Command } from '@v3/commands/base-command';
import { BatchCommand } from '@v3/commands/batch-command';
import { EditorCore } from '@v3/core';

import { AddClipEffectCommand } from '@v3/commands/timeline/element/effects/add-effect';
import { UpdateClipEffectParamsCommand } from '@v3/commands/timeline/element/effects/update-effect-params';
import { UpsertKeyframeCommand } from '@v3/commands/timeline/element/keyframes/upsert-keyframe';
import { UpsertEffectParamKeyframeCommand } from '@v3/commands/timeline/element/keyframes/upsert-effect-param-keyframe';

import { type MediaTime, ZERO_MEDIA_TIME, addMediaTime, mediaTimeFromSeconds, subMediaTime } from '@v3/wasm';

import { def, elementRefSchema, mediaTimeSchema, toMediaTime, type CommandDef } from './types';

export const recipeAnimationDefs: Record<string, CommandDef> = {
  'studio.kenBurnsZoom': def(
    'studio.kenBurnsZoom',
    'Ken Burns zoom: scaleX+scaleY từ scaleFrom→scaleTo trong khoảng từ startTime→endTime của element. Tạo 4 keyframe (scaleX×2, scaleY×2).',
    z.object({
      element: elementRefSchema,
      scaleFrom: z.number().positive(),
      scaleTo: z.number().positive(),
      startTime: mediaTimeSchema,
      endTime: mediaTimeSchema,
    }),
    (args) => {
      const startT = toMediaTime(args.startTime);
      const endT = toMediaTime(args.endTime);
      const kf = (path: string, time: MediaTime, value: number) =>
        new UpsertKeyframeCommand({
          trackId: args.element.trackId,
          elementId: args.element.elementId,
          propertyPath: path as never,
          time,
          value: value as never,
          interpolation: 'linear' as never,
        });
      return new BatchCommand([
        kf('transform.scaleX', startT, args.scaleFrom),
        kf('transform.scaleX', endT, args.scaleTo),
        kf('transform.scaleY', startT, args.scaleFrom),
        kf('transform.scaleY', endT, args.scaleTo),
      ]);
    },
  ),

  // ────────── Transitions ──────────
  'studio.transition.slideIn': def(
    'studio.transition.slideIn',
    'Slide element vào màn hình từ axis (left/right/up/down) trong durationSec, bắt đầu tại fromTime (default 0). Tạo 2 keyframe transform.positionX hoặc Y.',
    z.object({
      element: elementRefSchema,
      durationSec: z.number().positive(),
      axis: z.enum(['left', 'right', 'up', 'down']),
      fromTime: mediaTimeSchema.optional(),
    }),
    (args) => {
      const startTime = args.fromTime ? toMediaTime(args.fromTime) : ZERO_MEDIA_TIME;
      const endTime = addMediaTime({
        a: startTime,
        b: mediaTimeFromSeconds({ seconds: args.durationSec }),
      });
      const canvas = EditorCore.getInstance().project.getActiveOrNull()?.settings.canvasSize;
      const w = canvas?.width ?? 1920;
      const h = canvas?.height ?? 1080;
      const offsets: Record<typeof args.axis, { path: 'transform.positionX' | 'transform.positionY'; from: number }> = {
        left: { path: 'transform.positionX', from: -w },
        right: { path: 'transform.positionX', from: w },
        up: { path: 'transform.positionY', from: -h },
        down: { path: 'transform.positionY', from: h },
      };
      const { path, from } = offsets[args.axis];
      const kf = (time: MediaTime, value: number) =>
        new UpsertKeyframeCommand({
          trackId: args.element.trackId,
          elementId: args.element.elementId,
          propertyPath: path as never,
          time,
          value: value as never,
          interpolation: 'linear' as never,
        });
      return new BatchCommand([kf(startTime, from), kf(endTime, 0)]);
    },
  ),

  'studio.transition.slideOut': def(
    'studio.transition.slideOut',
    'Slide element ra khỏi màn hình theo axis (left/right/up/down) trong durationSec, kết thúc tại endTime. Tạo 2 keyframe transform.positionX hoặc Y.',
    z.object({
      element: elementRefSchema,
      durationSec: z.number().positive(),
      axis: z.enum(['left', 'right', 'up', 'down']),
      endTime: mediaTimeSchema,
    }),
    (args) => {
      const endT = toMediaTime(args.endTime);
      const durationTime = mediaTimeFromSeconds({ seconds: args.durationSec });
      const rawStart = subMediaTime({ a: endT, b: durationTime });
      const startTime = (Number(rawStart) < Number(ZERO_MEDIA_TIME)) ? ZERO_MEDIA_TIME : rawStart;
      const canvas = EditorCore.getInstance().project.getActiveOrNull()?.settings.canvasSize;
      const w = canvas?.width ?? 1920;
      const h = canvas?.height ?? 1080;
      const offsets: Record<typeof args.axis, { path: 'transform.positionX' | 'transform.positionY'; to: number }> = {
        left: { path: 'transform.positionX', to: -w },
        right: { path: 'transform.positionX', to: w },
        up: { path: 'transform.positionY', to: -h },
        down: { path: 'transform.positionY', to: h },
      };
      const { path, to } = offsets[args.axis];
      const kf = (time: MediaTime, value: number) =>
        new UpsertKeyframeCommand({
          trackId: args.element.trackId,
          elementId: args.element.elementId,
          propertyPath: path as never,
          time,
          value: value as never,
          interpolation: 'linear' as never,
        });
      return new BatchCommand([kf(startTime, 0), kf(endT, to)]);
    },
  ),

  'studio.transition.zoomIn': def(
    'studio.transition.zoomIn',
    'Zoom element từ scaleFrom (default 0.5) lên 1.0 trong durationSec bắt đầu tại fromTime. Tạo 4 keyframe transform.scaleX/Y.',
    z.object({
      element: elementRefSchema,
      durationSec: z.number().positive(),
      scaleFrom: z.number().positive().default(0.5),
      fromTime: mediaTimeSchema.optional(),
    }),
    (args) => {
      const startTime = args.fromTime ? toMediaTime(args.fromTime) : ZERO_MEDIA_TIME;
      const endTime = addMediaTime({
        a: startTime,
        b: mediaTimeFromSeconds({ seconds: args.durationSec }),
      });
      const kf = (path: 'transform.scaleX' | 'transform.scaleY', time: MediaTime, value: number) =>
        new UpsertKeyframeCommand({
          trackId: args.element.trackId,
          elementId: args.element.elementId,
          propertyPath: path as never,
          time,
          value: value as never,
          interpolation: 'linear' as never,
        });
      return new BatchCommand([
        kf('transform.scaleX', startTime, args.scaleFrom),
        kf('transform.scaleX', endTime, 1),
        kf('transform.scaleY', startTime, args.scaleFrom),
        kf('transform.scaleY', endTime, 1),
      ]);
    },
  ),

  'studio.transition.zoomOut': def(
    'studio.transition.zoomOut',
    'Zoom element từ 1.0 xuống scaleTo (default 0.5) trong durationSec kết thúc tại endTime. Tạo 4 keyframe transform.scaleX/Y.',
    z.object({
      element: elementRefSchema,
      durationSec: z.number().positive(),
      scaleTo: z.number().positive().default(0.5),
      endTime: mediaTimeSchema,
    }),
    (args) => {
      const endT = toMediaTime(args.endTime);
      const durationTime = mediaTimeFromSeconds({ seconds: args.durationSec });
      const rawStart = subMediaTime({ a: endT, b: durationTime });
      const startTime = (Number(rawStart) < Number(ZERO_MEDIA_TIME)) ? ZERO_MEDIA_TIME : rawStart;
      const kf = (path: 'transform.scaleX' | 'transform.scaleY', time: MediaTime, value: number) =>
        new UpsertKeyframeCommand({
          trackId: args.element.trackId,
          elementId: args.element.elementId,
          propertyPath: path as never,
          time,
          value: value as never,
          interpolation: 'linear' as never,
        });
      return new BatchCommand([
        kf('transform.scaleX', startTime, 1),
        kf('transform.scaleX', endT, args.scaleTo),
        kf('transform.scaleY', startTime, 1),
        kf('transform.scaleY', endT, args.scaleTo),
      ]);
    },
  ),

  'studio.transition.dipColor': def(
    'studio.transition.dipColor',
    'Dip-to-color transition: thêm tint effect (color = black/white/custom) lên element và animate amount 0→100→0 quanh midTime. Dùng cho cross-cut giữa 2 cảnh — đặt cùng midTime trên outgoing+incoming clip.',
    z.object({
      element: elementRefSchema,
      color: z.string().default('#000000'),
      durationSec: z.number().positive(),
      midTime: mediaTimeSchema,
    }),
    (args) => {
      const midT = toMediaTime(args.midTime);
      const halfDuration = mediaTimeFromSeconds({ seconds: args.durationSec / 2 });
      const startTime = subMediaTime({ a: midT, b: halfDuration });
      const endTime = addMediaTime({ a: midT, b: halfDuration });
      const startClamped =
        Number(startTime) < Number(ZERO_MEDIA_TIME) ? ZERO_MEDIA_TIME : startTime;
      const addEffect = new AddClipEffectCommand({
        trackId: args.element.trackId,
        elementId: args.element.elementId,
        effectType: 'tint',
      });
      // The effect id is generated by the command at execute-time; the keyframe
      // commands below need to reference it. AddClipEffectCommand exposes
      // `getEffectId()` after execute, but we're building a BatchCommand here
      // so we use a deferred capture: BatchCommand runs sequentially, and we
      // chain a small "linker" command that wires keyframes once the effect id
      // is known. Cleaner: wrap the keyframe creation in a Command subclass
      // that reads addEffect.getEffectId() at execute time.
      class LinkDipKeyframes extends Command {
        private kfCommands: UpsertEffectParamKeyframeCommand[] = [];
        execute() {
          const effectId = addEffect.getEffectId();
          if (!effectId) return undefined;
          const buildKf = (time: MediaTime, value: number) =>
            new UpsertEffectParamKeyframeCommand({
              trackId: args.element.trackId,
              elementId: args.element.elementId,
              effectId,
              paramKey: 'amount',
              time,
              value: value as never,
              interpolation: 'linear' as never,
            });
          const updateColor = new UpdateClipEffectParamsCommand({
            trackId: args.element.trackId,
            elementId: args.element.elementId,
            effectId,
            params: { color: args.color, amount: 0 },
          });
          this.kfCommands = [
            buildKf(startClamped, 0),
            buildKf(midT, 100),
            buildKf(endTime, 0),
          ];
          updateColor.execute();
          for (const kf of this.kfCommands) kf.execute();
          return undefined;
        }
        undo(): void {
          for (let i = this.kfCommands.length - 1; i >= 0; i--) {
            this.kfCommands[i].undo();
          }
        }
      }
      return new BatchCommand([addEffect, new LinkDipKeyframes()]);
    },
  ),
};
