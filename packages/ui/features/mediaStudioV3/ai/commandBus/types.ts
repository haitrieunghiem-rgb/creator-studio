/**
 * commandBus/types.ts
 * Shared types, schemas, and builder helpers for the AI command bus.
 */
import { z } from 'zod';
import { Command } from '@v3/commands/base-command';
import { type MediaTime, mediaTime } from '@v3/wasm';
import type { ElementRef } from '@v3/timeline/types';

// ── Shared schemas ──────────────────────────────────────────────────────────

export const elementRefSchema = z.object({
  trackId: z.string(),
  elementId: z.string(),
});

export const mediaTimeSchema = z.object({
  ticks: z.number().int(),
});

// ── Helpers ─────────────────────────────────────────────────────────────────

export function toMediaTime(input: { ticks: number }): MediaTime {
  return mediaTime({ ticks: input.ticks });
}

// ── Core types ───────────────────────────────────────────────────────────────

type AnyCommand = Command;

export type CommandDef = {
  name: string;
  description: string;
  schema: z.ZodTypeAny;
  factory: (args: unknown) => AnyCommand;
};

export function def<S extends z.ZodTypeAny>(
  name: string,
  description: string,
  schema: S,
  factory: (args: z.infer<S>) => AnyCommand,
): CommandDef {
  return {
    name,
    description,
    schema,
    factory: (raw: unknown) => factory(schema.parse(raw) as z.infer<S>),
  };
}

/** Internal: build a Command instance từ {name, args} không qua executeAiCommand
 *  (để BatchCommand collect được). Trả null nếu unknown / invalid.
 *
 *  Log lý do fail (schema mismatch) để debug — trước đây catch im → BatchCommand
 *  bỏ command câm, người gọi không biết tại sao timeline thiếu element. */
export function buildCommand(
  registry: Record<string, CommandDef>,
  name: string,
  args: unknown,
): Command | null {
  const definition = registry[name];
  if (!definition) {
    console.warn(`[commandBus.buildCommand] Unknown command: ${name}`);
    return null;
  }
  try {
    return definition.factory(args);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[commandBus.buildCommand] ${name} factory fail: ${msg}`, { args });
    return null;
  }
}

// ── Public API types ─────────────────────────────────────────────────────────

export type AiCommandRequest = {
  name: string;
  args: unknown;
};

export type AiCommandResult =
  | { ok: true; commandName: string; selectedElements?: ElementRef[] }
  | { ok: false; error: string; details?: unknown };
