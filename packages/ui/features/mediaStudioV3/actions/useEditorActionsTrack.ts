import type { EditorCore } from "@v3/core";
import { useActionHandler } from "@v3/actions/use-action-handler";
import { useTimelineStore } from "@v3/timeline/timeline-store";
import { cancelInteraction } from "@v3/editor/cancel-interaction";
import { invokeAction } from "@v3/actions";
import {
	activateScope,
	clearActiveScope,
	type ScopeEntry,
} from "@v3/selection/scope";
import { useEffect, useState } from "react";
import { useCommittedRef } from "@v3/hooks/use-committed-ref";
import type { SelectedMaskPointSelection } from "@v3/selection/editor-selection";
import type { SelectedKeyframeRef } from "@v3/animation/types";
import type { ElementRef } from "@v3/timeline";

export function useEditorActionsTrack({
	editor,
	selectedElements,
	selectedKeyframes,
	selectedMaskPointSelection,
	setElementSelection,
}: {
	editor: EditorCore;
	selectedElements: ElementRef[];
	selectedKeyframes: SelectedKeyframeRef[];
	selectedMaskPointSelection: SelectedMaskPointSelection | null;
	setElementSelection: (args: { elements: ElementRef[] }) => void;
}): void {
	const toggleSnapping = useTimelineStore((s) => s.toggleSnapping);
	const toggleRippleEditing = useTimelineStore((s) => s.toggleRippleEditing);

	const hasTimelineSelection =
		selectedElements.length > 0 ||
		selectedKeyframes.length > 0 ||
		selectedMaskPointSelection !== null;
	const hasTimelineSelectionRef = useCommittedRef(hasTimelineSelection);
	const clearTimelineSelectionRef = useCommittedRef(() => {
		editor.selection.clearSelection();
	});
	const clearTimelineActiveSelectionRef = useCommittedRef(() => {
		editor.selection.clearMostSpecificSelection();
	});
	const [timelineScope] = useState<ScopeEntry>(() => ({
		hasSelection: () => hasTimelineSelectionRef.current,
		clear: () => {
			clearTimelineSelectionRef.current();
		},
		clearActive: () => {
			clearTimelineActiveSelectionRef.current();
		},
	}));

	useEffect(() => {
		if (!hasTimelineSelection) {
			return;
		}

		return activateScope({ entry: timelineScope });
	}, [hasTimelineSelection, timelineScope]);

	useActionHandler(
		"select-all",
		() => {
			const scene = editor.scenes.getActiveScene();
			const allElements = [
				...scene.tracks.overlay,
				scene.tracks.main,
				...scene.tracks.audio,
			].flatMap((track) =>
				track.elements.map((element) => ({
					trackId: track.id,
					elementId: element.id,
				})),
			);
			setElementSelection({ elements: allElements });
		},
		undefined,
	);

	useActionHandler(
		"cancel-interaction",
		() => {
			if (!cancelInteraction()) {
				invokeAction("deselect-all");
			}
		},
		undefined,
	);

	useActionHandler(
		"deselect-all",
		() => {
			if (!clearActiveScope()) {
				editor.selection.clearMostSpecificSelection();
			}
		},
		undefined,
	);

	useActionHandler(
		"toggle-snapping",
		() => {
			toggleSnapping();
		},
		undefined,
	);

	useActionHandler(
		"toggle-ripple-editing",
		() => {
			toggleRippleEditing();
		},
		undefined,
	);
}
