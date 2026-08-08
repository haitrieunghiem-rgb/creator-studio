/**
 * commandBus/timeline-commands.ts
 * Atomic timeline element + track command definitions.
 */
import { z } from 'zod';

import { SplitElementsCommand } from '@v3/commands/timeline/element/split-elements';
import { DeleteElementsCommand } from '@v3/commands/timeline/element/delete-elements';
import { DuplicateElementsCommand } from '@v3/commands/timeline/element/duplicate-elements';
import { MoveElementCommand } from '@v3/commands/timeline/element/move-elements';
import { InsertElementCommand } from '@v3/commands/timeline/element/insert-element';
import { UpdateElementsCommand } from '@v3/commands/timeline/element/update-elements';
import { ToggleSourceAudioSeparationCommand } from '@v3/commands/timeline/element/toggle-source-audio-separation';
import { AddTrackCommand } from '@v3/commands/timeline/track/add-track';
import { RemoveTrackCommand } from '@v3/commands/timeline/track/remove-track';
import { ToggleTrackMuteCommand } from '@v3/commands/timeline/track/toggle-track-mute';
import { ToggleTrackVisibilityCommand } from '@v3/commands/timeline/track/toggle-track-visibility';

import { def, elementRefSchema, mediaTimeSchema, toMediaTime, type CommandDef } from './types';

export const timelineCommandDefs: Record<string, CommandDef> = {
  // ────────── Timeline element ──────────
  'studio.timeline.split': def(
    'studio.timeline.split',
    'Cắt clip tại 1 thời điểm. retainSide=both giữ cả 2 phần, left/right giữ 1 phía.',
    z.object({
      elements: z.array(elementRefSchema).min(1),
      splitTime: mediaTimeSchema,
      retainSide: z.enum(['both', 'left', 'right']).default('both'),
    }),
    (args) => new SplitElementsCommand({
      elements: args.elements,
      splitTime: toMediaTime(args.splitTime),
      retainSide: args.retainSide,
    }),
  ),

  'studio.timeline.delete': def(
    'studio.timeline.delete',
    'Xoá 1 hoặc nhiều clip khỏi timeline.',
    z.object({ elements: z.array(elementRefSchema).min(1) }),
    (args) => new DeleteElementsCommand({ elements: args.elements }),
  ),

  'studio.timeline.duplicate': def(
    'studio.timeline.duplicate',
    'Nhân đôi clip — copy đặt ngay sau gốc.',
    z.object({ elements: z.array(elementRefSchema).min(1) }),
    (args) => new DuplicateElementsCommand({ elements: args.elements }),
  ),

  'studio.timeline.move': def(
    'studio.timeline.move',
    'Di chuyển elements sang track/thời điểm khác. moves[]: { trackId, elementId, toTrackId, toStartTime }.',
    z.object({
      moves: z.array(z.object({}).passthrough()).min(1),
      createTracks: z.array(z.object({}).passthrough()).default([]),
    }),
    (args) => new MoveElementCommand({
      moves: args.moves as never,
      createTracks: args.createTracks as never,
    }),
  ),

  'studio.timeline.insert': def(
    'studio.timeline.insert',
    'Thêm element mới (clip/caption/sticker). element + placement dùng cấu trúc nội bộ Studio.',
    z.object({
      element: z.unknown(),
      placement: z.unknown(),
    }),
    (args) => new InsertElementCommand({
      element: args.element as never,
      placement: args.placement as never,
    }),
  ),

  'studio.timeline.update': def(
    'studio.timeline.update',
    'Cập nhật thuộc tính clip. updates[]: { trackId, elementId, patch }.',
    z.object({
      updates: z.array(z.object({
        trackId: z.string(),
        elementId: z.string(),
        patch: z.record(z.string(), z.unknown()),
      })).min(1),
    }),
    (args) => new UpdateElementsCommand({ updates: args.updates as never }),
  ),

  'studio.timeline.toggleSourceAudioSeparation': def(
    'studio.timeline.toggleSourceAudioSeparation',
    'Tách/ghép audio khỏi video source clip.',
    z.object({ trackId: z.string(), elementId: z.string() }),
    (args) => new ToggleSourceAudioSeparationCommand({
      trackId: args.trackId,
      elementId: args.elementId,
    }),
  ),

  // ────────── Track ──────────
  'studio.track.add': def(
    'studio.track.add',
    'Thêm track overlay/audio. type=overlay|audio. index optional vị trí insert.',
    z.object({
      type: z.string(),
      index: z.number().int().optional(),
    }),
    (args) => new AddTrackCommand({ type: args.type as never, index: args.index }),
  ),

  'studio.track.remove': def(
    'studio.track.remove',
    'Xoá track. Tất cả clip trong track cũng mất.',
    z.object({ trackId: z.string() }),
    (args) => new RemoveTrackCommand(args.trackId),
  ),

  'studio.track.toggleMute': def(
    'studio.track.toggleMute',
    'Mute/unmute track audio.',
    z.object({ trackId: z.string() }),
    (args) => new ToggleTrackMuteCommand(args.trackId),
  ),

  'studio.track.toggleVisibility': def(
    'studio.track.toggleVisibility',
    'Ẩn/hiện track video.',
    z.object({ trackId: z.string() }),
    (args) => new ToggleTrackVisibilityCommand(args.trackId),
  ),
};
