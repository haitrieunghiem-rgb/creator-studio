/**
 * commandBus/effect-keyframe-commands.ts
 * Atomic effect, keyframe, and mask command definitions.
 */
import { z } from 'zod';

import { AddClipEffectCommand } from '@v3/commands/timeline/element/effects/add-effect';
import { RemoveClipEffectCommand } from '@v3/commands/timeline/element/effects/remove-effect';
import { ReorderClipEffectsCommand } from '@v3/commands/timeline/element/effects/reorder-effect';
import { ToggleClipEffectCommand } from '@v3/commands/timeline/element/effects/toggle-effect';
import { UpdateClipEffectParamsCommand } from '@v3/commands/timeline/element/effects/update-effect-params';
import { UpsertKeyframeCommand } from '@v3/commands/timeline/element/keyframes/upsert-keyframe';
import { RemoveKeyframeCommand } from '@v3/commands/timeline/element/keyframes/remove-keyframe';
import { RetimeKeyframeCommand } from '@v3/commands/timeline/element/keyframes/retime-keyframe';
import { UpsertEffectParamKeyframeCommand } from '@v3/commands/timeline/element/keyframes/upsert-effect-param-keyframe';
import { RemoveEffectParamKeyframeCommand } from '@v3/commands/timeline/element/keyframes/remove-effect-param-keyframe';
import { UpdateScalarKeyframeCurveCommand } from '@v3/commands/timeline/element/keyframes/update-scalar-keyframe-curve';
import { RemoveMaskCommand } from '@v3/commands/timeline/element/masks/remove-mask';
import { ToggleMaskInvertedCommand } from '@v3/commands/timeline/element/masks/toggle-mask-inverted';
import { InsertFreeformPathMaskPointCommand } from '@v3/commands/timeline/element/masks/insert-custom-mask-point';
import { DeleteFreeformPathMaskPointsCommand } from '@v3/commands/timeline/element/masks/delete-custom-mask-points';

import { def, elementRefSchema, mediaTimeSchema, toMediaTime, type CommandDef } from './types';

export const effectKeyframeCommandDefs: Record<string, CommandDef> = {
  // ────────── Effects ──────────
  'studio.effect.add': def(
    'studio.effect.add',
    'Thêm effect (blur, glow, motion, color, ...) vào clip. effectType là id effect registered.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      effectType: z.string(),
    }),
    (args) => new AddClipEffectCommand(args),
  ),

  'studio.effect.remove': def(
    'studio.effect.remove',
    'Xoá effect khỏi clip.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      effectId: z.string(),
    }),
    (args) => new RemoveClipEffectCommand(args),
  ),

  'studio.effect.reorder': def(
    'studio.effect.reorder',
    'Đổi thứ tự stack effects trên clip.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      fromIndex: z.number().int().nonnegative(),
      toIndex: z.number().int().nonnegative(),
    }),
    (args) => new ReorderClipEffectsCommand(args),
  ),

  'studio.effect.toggle': def(
    'studio.effect.toggle',
    'Bật/tắt 1 effect mà không xoá nó.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      effectId: z.string(),
    }),
    (args) => new ToggleClipEffectCommand(args),
  ),

  'studio.effect.updateParams': def(
    'studio.effect.updateParams',
    'Cập nhật giá trị tham số effect (intensity, color, ...).',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      effectId: z.string(),
      params: z.record(z.string(), z.unknown()),
    }),
    (args) => new UpdateClipEffectParamsCommand({
      trackId: args.trackId,
      elementId: args.elementId,
      effectId: args.effectId,
      params: args.params as never,
    }),
  ),

  // ────────── Keyframes ──────────
  'studio.keyframe.upsert': def(
    'studio.keyframe.upsert',
    'Thêm hoặc cập nhật keyframe trên 1 property (scale/opacity/position/...). interpolation=linear|step|bezier.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      propertyPath: z.unknown(),
      time: mediaTimeSchema,
      value: z.unknown(),
      interpolation: z.string().optional(),
      keyframeId: z.string().optional(),
    }),
    (args) => new UpsertKeyframeCommand({
      trackId: args.trackId,
      elementId: args.elementId,
      propertyPath: args.propertyPath as never,
      time: toMediaTime(args.time),
      value: args.value as never,
      interpolation: args.interpolation as never,
      keyframeId: args.keyframeId,
    }),
  ),

  'studio.keyframe.remove': def(
    'studio.keyframe.remove',
    'Xoá 1 keyframe.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      propertyPath: z.unknown(),
      keyframeId: z.string(),
      valueAtPlayhead: z.unknown().nullable(),
    }),
    (args) => new RemoveKeyframeCommand({
      trackId: args.trackId,
      elementId: args.elementId,
      propertyPath: args.propertyPath as never,
      keyframeId: args.keyframeId,
      valueAtPlayhead: args.valueAtPlayhead as never,
    }),
  ),

  'studio.keyframe.retime': def(
    'studio.keyframe.retime',
    'Di chuyển keyframe sang thời điểm khác.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      propertyPath: z.unknown(),
      keyframeId: z.string(),
      nextTime: mediaTimeSchema,
    }),
    (args) => new RetimeKeyframeCommand({
      trackId: args.trackId,
      elementId: args.elementId,
      propertyPath: args.propertyPath as never,
      keyframeId: args.keyframeId,
      nextTime: toMediaTime(args.nextTime),
    }),
  ),

  'studio.keyframe.updateCurve': def(
    'studio.keyframe.updateCurve',
    'Cập nhật bezier curve của 1 scalar keyframe.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      propertyPath: z.unknown(),
      componentKey: z.string(),
      keyframeId: z.string(),
      patch: z.record(z.string(), z.unknown()),
    }),
    (args) => new UpdateScalarKeyframeCurveCommand({
      trackId: args.trackId,
      elementId: args.elementId,
      propertyPath: args.propertyPath as never,
      componentKey: args.componentKey,
      keyframeId: args.keyframeId,
      patch: args.patch as never,
    }),
  ),

  'studio.keyframe.upsertEffectParam': def(
    'studio.keyframe.upsertEffectParam',
    'Thêm/cập nhật keyframe cho tham số effect (animated effect param).',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      effectId: z.string(),
      paramKey: z.string(),
      time: mediaTimeSchema,
      value: z.unknown(),
      interpolation: z.string().optional(),
      keyframeId: z.string().optional(),
    }),
    (args) => new UpsertEffectParamKeyframeCommand({
      trackId: args.trackId,
      elementId: args.elementId,
      effectId: args.effectId,
      paramKey: args.paramKey,
      time: toMediaTime(args.time),
      value: args.value as never,
      interpolation: args.interpolation as never,
      keyframeId: args.keyframeId,
    }),
  ),

  'studio.keyframe.removeEffectParam': def(
    'studio.keyframe.removeEffectParam',
    'Xoá keyframe của 1 effect param.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      effectId: z.string(),
      paramKey: z.string(),
      keyframeId: z.string(),
    }),
    (args) => new RemoveEffectParamKeyframeCommand(args),
  ),

  // ────────── Masks ──────────
  'studio.mask.remove': def(
    'studio.mask.remove',
    'Xoá mask khỏi clip.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      maskId: z.string(),
    }),
    (args) => new RemoveMaskCommand(args),
  ),

  'studio.mask.toggleInverted': def(
    'studio.mask.toggleInverted',
    'Đảo ngược mask (hiện ngoài/trong vùng).',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      maskId: z.string(),
    }),
    (args) => new ToggleMaskInvertedCommand(args),
  ),

  'studio.mask.insertPoint': def(
    'studio.mask.insertPoint',
    'Thêm 1 điểm vào freeform path mask.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      maskId: z.string(),
      segmentIndex: z.number().int(),
      canvasPoint: z.object({ x: z.number(), y: z.number() }),
      bounds: z.unknown(),
    }),
    (args) => new InsertFreeformPathMaskPointCommand({
      trackId: args.trackId,
      elementId: args.elementId,
      maskId: args.maskId,
      segmentIndex: args.segmentIndex,
      canvasPoint: args.canvasPoint,
      bounds: args.bounds as never,
    }),
  ),

  'studio.mask.deletePoints': def(
    'studio.mask.deletePoints',
    'Xoá 1 hoặc nhiều điểm trên freeform path mask.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      maskId: z.string(),
      pointIds: z.array(z.string()).min(1),
    }),
    (args) => new DeleteFreeformPathMaskPointsCommand(args),
  ),
};
