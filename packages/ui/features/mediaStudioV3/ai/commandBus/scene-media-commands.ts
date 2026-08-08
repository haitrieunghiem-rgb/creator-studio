/**
 * commandBus/scene-media-commands.ts
 * Atomic clipboard, media, scene, bookmark, and project command definitions.
 */
import { z } from 'zod';

import { PasteCommand } from '@v3/commands/timeline/clipboard/paste';
import { PasteKeyframesCommand } from '@v3/commands/timeline/clipboard/paste-keyframes';
import { AddMediaAssetCommand } from '@v3/commands/media/add-media-asset';
import { RemoveMediaAssetCommand } from '@v3/commands/media/remove-media-asset';
import { CreateSceneCommand } from '@v3/commands/scene/create-scene';
import { DeleteSceneCommand } from '@v3/commands/scene/delete-scene';
import { RenameSceneCommand } from '@v3/commands/scene/rename-scene';
import { ToggleBookmarkCommand } from '@v3/commands/scene/toggle-bookmark';
import { RemoveBookmarkCommand } from '@v3/commands/scene/remove-bookmark';
import { MoveBookmarkCommand } from '@v3/commands/scene/move-bookmark';
import { UpdateBookmarkCommand } from '@v3/commands/scene/update-bookmark';
import { UpdateProjectSettingsCommand } from '@v3/commands/project/update-project-settings';

import { def, mediaTimeSchema, toMediaTime, type CommandDef } from './types';

export const sceneMediaCommandDefs: Record<string, CommandDef> = {
  // ────────── Clipboard ──────────
  'studio.clipboard.paste': def(
    'studio.clipboard.paste',
    'Paste clipboard elements vào timeline tại 1 thời điểm.',
    z.object({
      time: mediaTimeSchema,
      clipboardItems: z.array(z.unknown()),
    }),
    (args) => new PasteCommand({
      time: toMediaTime(args.time),
      clipboardItems: args.clipboardItems as never,
    }),
  ),

  'studio.clipboard.pasteKeyframes': def(
    'studio.clipboard.pasteKeyframes',
    'Paste keyframes clipboard vào element tại 1 thời điểm.',
    z.object({
      trackId: z.string(),
      elementId: z.string(),
      time: mediaTimeSchema,
      clipboardItems: z.array(z.unknown()),
    }),
    (args) => new PasteKeyframesCommand({
      trackId: args.trackId,
      elementId: args.elementId,
      time: toMediaTime(args.time),
      clipboardItems: args.clipboardItems as never,
    }),
  ),

  // ────────── Media ──────────
  'studio.media.add': def(
    'studio.media.add',
    'Thêm asset (video/image/audio) vào project media library.',
    z.object({
      projectId: z.string(),
      asset: z.object({
        name: z.string(),
        type: z.string(),
        size: z.number(),
        lastModified: z.number(),
        width: z.number().optional(),
        height: z.number().optional(),
        duration: z.number().optional(),
        fps: z.number().optional(),
        hasAudio: z.boolean().optional(),
      }).passthrough(),
    }),
    (args) => new AddMediaAssetCommand({
      projectId: args.projectId,
      asset: args.asset as never,
    }),
  ),

  'studio.media.remove': def(
    'studio.media.remove',
    'Xoá asset khỏi project media library.',
    z.object({
      projectId: z.string(),
      assetId: z.string(),
    }),
    (args) => new RemoveMediaAssetCommand(args),
  ),

  // ────────── Scene ──────────
  'studio.scene.create': def(
    'studio.scene.create',
    'Tạo scene mới.',
    z.object({
      name: z.string().min(1),
      isMain: z.boolean().default(false),
    }),
    (args) => new CreateSceneCommand({ name: args.name, isMain: args.isMain }),
  ),

  'studio.scene.delete': def(
    'studio.scene.delete',
    'Xoá scene.',
    z.object({ sceneId: z.string() }),
    (args) => new DeleteSceneCommand(args.sceneId),
  ),

  'studio.scene.rename': def(
    'studio.scene.rename',
    'Đổi tên scene.',
    z.object({
      sceneId: z.string(),
      newName: z.string().min(1),
    }),
    (args) => new RenameSceneCommand({ sceneId: args.sceneId, newName: args.newName }),
  ),

  // ────────── Bookmarks ──────────
  'studio.bookmark.toggle': def(
    'studio.bookmark.toggle',
    'Đánh dấu/bỏ đánh dấu 1 thời điểm trong scene.',
    z.object({ time: mediaTimeSchema }),
    (args) => new ToggleBookmarkCommand(toMediaTime(args.time)),
  ),

  'studio.bookmark.remove': def(
    'studio.bookmark.remove',
    'Xoá bookmark tại 1 thời điểm.',
    z.object({ time: mediaTimeSchema }),
    (args) => new RemoveBookmarkCommand(toMediaTime(args.time)),
  ),

  'studio.bookmark.move': def(
    'studio.bookmark.move',
    'Di chuyển bookmark sang thời điểm khác.',
    z.object({
      fromTime: mediaTimeSchema,
      toTime: mediaTimeSchema,
    }),
    (args) => new MoveBookmarkCommand({
      fromTime: toMediaTime(args.fromTime),
      toTime: toMediaTime(args.toTime),
    }),
  ),

  'studio.bookmark.update': def(
    'studio.bookmark.update',
    'Cập nhật thuộc tính bookmark (note, color).',
    z.object({
      time: mediaTimeSchema,
      updates: z.record(z.string(), z.unknown()),
    }),
    (args) => new UpdateBookmarkCommand({
      time: toMediaTime(args.time),
      updates: args.updates as never,
    }),
  ),

  // ────────── Project ──────────
  'studio.project.updateSettings': def(
    'studio.project.updateSettings',
    'Cập nhật project settings (fps, canvasSize, background, ...).',
    z.object({ updates: z.record(z.string(), z.unknown()) }),
    (args) => new UpdateProjectSettingsCommand(args.updates as never),
  ),
};
