/** Barrel — public API giữ nguyên; logic tách clip / track / project. */
import { useEditor } from "@v3/editor/use-editor";
import { useElementSelection } from "@v3/timeline/hooks/element/use-element-selection";
import { useKeyframeSelection } from "@v3/timeline/hooks/element/use-keyframe-selection";
import { useTimelineStore } from "@v3/timeline/timeline-store";
import { useEditorActionsClip } from "./useEditorActionsClip";
import { useEditorActionsTrack } from "./useEditorActionsTrack";
import { useEditorActionsProject } from "./useEditorActionsProject";

export function useEditorActions() {
	const editor = useEditor();
	const { selectedElements, setElementSelection } = useElementSelection();
	const { selectedKeyframes, clearKeyframeSelection } = useKeyframeSelection();
	const selectedMaskPointSelection = useEditor((e) =>
		e.selection.getSelectedMaskPointSelection(),
	);
	const rippleEditingEnabled = useTimelineStore((s) => s.rippleEditingEnabled);

	useEditorActionsProject({ editor });
	useEditorActionsTrack({
		editor,
		selectedElements,
		selectedKeyframes,
		selectedMaskPointSelection,
		setElementSelection,
	});
	useEditorActionsClip({
		editor,
		selectedElements,
		selectedKeyframes,
		selectedMaskPointSelection,
		clearKeyframeSelection,
		rippleEditingEnabled,
	});
}
