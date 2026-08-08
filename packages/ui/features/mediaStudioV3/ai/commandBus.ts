/**
 * commandBus.ts — AI command bus orchestrator.
 *
 * Public API surface (callers see zero change):
 *   COMMAND_REGISTRY, CommandName, AiCommandRequest, AiCommandResult,
 *   listCommands, getCommandSchema, executeAiCommand, undo, redo
 *
 * Implementation is split into:
 *   commandBus/types.ts             — shared types + schemas + def/buildCommand helpers
 *   commandBus/timeline-commands.ts — atomic timeline element + track defs
 *   commandBus/effect-keyframe-commands.ts — effects + keyframes + masks defs
 *   commandBus/scene-media-commands.ts     — clipboard + media + scene + bookmarks + project defs
 *   commandBus/recipe-text-audio.ts         — text/audio/fade/bookmark/multi-element recipe defs
 *   commandBus/recipe-animation.ts          — kenBurns + transition recipe defs
 */
import { z } from 'zod';
import { Command } from '@v3/commands/base-command';
import { EditorCore } from '@v3/core';

import {
  type CommandDef,
  type AiCommandRequest,
  type AiCommandResult,
  buildCommand,
} from './commandBus/types';

import { timelineCommandDefs } from './commandBus/timeline-commands';
import { effectKeyframeCommandDefs } from './commandBus/effect-keyframe-commands';
import { sceneMediaCommandDefs } from './commandBus/scene-media-commands';
import { recipeTextAudioDefs } from './commandBus/recipe-text-audio';
import { recipeAnimationDefs } from './commandBus/recipe-animation';
import { AtomicBatchCommand } from './commandBus/atomic-batch-command';

// ── Registry assembly (same insertion order as original) ─────────────────────

export const COMMAND_REGISTRY: Record<string, CommandDef> = {
  ...timelineCommandDefs,
  ...effectKeyframeCommandDefs,
  ...sceneMediaCommandDefs,
  ...recipeTextAudioDefs,
  ...recipeAnimationDefs,

  // ────────── Batch — gộp nhiều ops thành 1 undo unit, rollback khi lỗi ──────────
  // Lives here (not in recipe-text-audio) to avoid circular dep on COMMAND_REGISTRY.
  'studio.batch': {
    name: 'studio.batch',
    description:
      'Chạy nhiều commands liên tiếp như 1 undo unit. Lỗi giữa chừng sẽ rollback. ops[] mỗi item là { name, args } đúng schema từng command.',
    schema: z.object({
      ops: z.array(z.object({
        name: z.string(),
        args: z.unknown(),
      })).min(1),
    }),
    factory: (raw: unknown) => {
      const args = z.object({
        ops: z.array(z.object({ name: z.string(), args: z.unknown() })).min(1),
      }).parse(raw);
      const commands: Command[] = [];
      args.ops.forEach((op, idx) => {
        const cmd = buildCommand(COMMAND_REGISTRY, op.name, op.args);
        if (!cmd) throw new Error(`Invalid op[${idx}] "${op.name}" trong batch (unknown command hoặc args không khớp schema)`);
        commands.push(cmd);
      });
      return new AtomicBatchCommand(commands);
    },
  },
};

// ── Re-exported types ────────────────────────────────────────────────────────

export type CommandName = keyof typeof COMMAND_REGISTRY;

export type { AiCommandRequest, AiCommandResult };

// ── Public functions ─────────────────────────────────────────────────────────

export function listCommands(): Array<{ name: string; description: string }> {
  return Object.values(COMMAND_REGISTRY).map(({ name, description }) => ({
    name,
    description,
  }));
}

export function listCommandSpecs(): Array<{
  name: string;
  description: string;
  inputSchema: unknown;
}> {
  return Object.values(COMMAND_REGISTRY).map(({ name, description, schema }) => ({
    name,
    description,
    inputSchema: z.toJSONSchema(schema, {
      target: 'draft-07',
      io: 'input',
      unrepresentable: 'any',
    }),
  }));
}

export function getCommandSchema(name: string): z.ZodTypeAny | null {
  return COMMAND_REGISTRY[name]?.schema ?? null;
}

export function executeAiCommand({ name, args }: AiCommandRequest): AiCommandResult {
  const definition = COMMAND_REGISTRY[name];
  if (!definition) {
    return {
      ok: false,
      error: `Unknown command: ${name}`,
      details: { availableCommands: Object.keys(COMMAND_REGISTRY) },
    };
  }

  let instance: Command;
  try {
    instance = definition.factory(args);
  } catch (err) {
    // Log để debug (mirror buildCommand) — args sai shape từ AI thường khó truy field nào.
    console.warn(`[commandBus.executeAiCommand] ${name} args không hợp lệ:`, err, { args });
    return {
      ok: false,
      error: `Invalid args for ${name}`,
      details: err instanceof Error ? err.message : err,
    };
  }

  try {
    const editor = EditorCore.getInstance();
    editor.command.execute({ command: instance });
    return {
      ok: true,
      commandName: name,
      selectedElements: [...editor.selection.getSelectedElements()],
    };
  } catch (err) {
    console.warn(`[commandBus.executeAiCommand] ${name} execute lỗi:`, err);
    return {
      ok: false,
      error: `Execution failed for ${name}`,
      details: err instanceof Error ? err.message : err,
    };
  }
}

export function undo(): { ok: boolean } {
  const editor = EditorCore.getInstance();
  if (!editor.command.canUndo()) return { ok: false };
  editor.command.undo();
  return { ok: true };
}

export function redo(): { ok: boolean } {
  const editor = EditorCore.getInstance();
  if (!editor.command.canRedo()) return { ok: false };
  editor.command.redo();
  return { ok: true };
}
