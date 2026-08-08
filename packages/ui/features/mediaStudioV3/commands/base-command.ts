import type { EditorSelectionPatch } from "@v3/selection/editor-selection";
import type { ElementRef } from "@v3/timeline/types";

export interface CommandResult {
	selection?: EditorSelectionPatch;
	applyRipple?: boolean;
}

export function createElementSelectionResult(
	selectedElements: ElementRef[],
): CommandResult {
	return {
		selection: {
			selectedElements,
			selectedKeyframes: [],
			keyframeSelectionAnchor: null,
			selectedMaskPoints: null,
		},
	};
}

export abstract class Command {
	abstract execute(): CommandResult | undefined;

	undo(): void {
		throw new Error("Undo not implemented for this command");
	}

	redo(): CommandResult | undefined {
		return this.execute();
	}
}
