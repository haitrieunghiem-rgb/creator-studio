/**
 * Clipboard-adjacent duplication helper for TimelineManager.
 */
import type { EditorCore } from "@v3/core";
import { DuplicateElementsCommand } from "@v3/commands/timeline";

export function execDuplicateElements(
	editor: EditorCore,
	{
		elements,
	}: {
		elements: { trackId: string; elementId: string }[];
	},
): { trackId: string; elementId: string }[] {
	const command = new DuplicateElementsCommand({ elements });
	editor.command.execute({ command });
	return command.getDuplicatedElements();
}
