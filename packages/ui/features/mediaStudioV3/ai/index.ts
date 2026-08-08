import {
  COMMAND_REGISTRY,
  executeAiCommand,
  getCommandSchema,
  listCommandSpecs,
  listCommands,
  redo,
  undo,
  type AiCommandRequest,
  type AiCommandResult,
  type CommandName,
} from './commandBus';
import {
  getEditorSnapshot,
  getPlayheadMediaTime,
  selectTimelineElement,
  secondsToMediaTime,
  type EditorSnapshot,
} from './helpers';
import { effectsRegistry } from '@v3/effects';

export function listEffects(): Array<{
  type: string;
  name: string;
  category?: string;
  paramKeys: string[];
}> {
  return effectsRegistry.getAll().map((def) => ({
    type: def.type,
    name: def.name,
    category: def.category,
    paramKeys: def.params.map((p) => p.key),
  }));
}

export {
  COMMAND_REGISTRY,
  executeAiCommand,
  getCommandSchema,
  listCommands,
  listCommandSpecs,
  redo,
  undo,
  getEditorSnapshot,
  getPlayheadMediaTime,
  selectTimelineElement,
  secondsToMediaTime,
};

export type { AiCommandRequest, AiCommandResult, CommandName, EditorSnapshot };

export type StudioAiApi = {
  listCommands: typeof listCommands;
  listCommandSpecs: typeof listCommandSpecs;
  listEffects: typeof listEffects;
  getCommandSchema: typeof getCommandSchema;
  executeAiCommand: typeof executeAiCommand;
  getEditorSnapshot: typeof getEditorSnapshot;
  secondsToMediaTime: typeof secondsToMediaTime;
  getPlayheadMediaTime: typeof getPlayheadMediaTime;
  selectTimelineElement: typeof selectTimelineElement;
  undo: typeof undo;
  redo: typeof redo;
};

const api: StudioAiApi = {
  listCommands,
  listCommandSpecs,
  listEffects,
  getCommandSchema,
  executeAiCommand,
  getEditorSnapshot,
  secondsToMediaTime,
  getPlayheadMediaTime,
  selectTimelineElement,
  undo,
  redo,
};

declare global {
  // eslint-disable-next-line no-var
  var creatorStudio: StudioAiApi | undefined;
}

export function installStudioAiApi(): StudioAiApi {
  // Idempotent — multiple mounts (Library↔Studio tab toggle) chỉ assign reference;
  // không tạo singleton mới hay leak listener.
  const g = globalThis as { creatorStudio?: StudioAiApi };
  if (g.creatorStudio === api) return api;
  g.creatorStudio = api;
  return api;
}
