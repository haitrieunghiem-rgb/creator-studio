import { useState } from "react";
import { usePreviewViewport } from "@v3/preview/components/preview-viewport";
import { usePreviewInteraction } from "@v3/preview/hooks/use-preview-interaction";
import type { SnapLine } from "@v3/preview/preview-snap";
import { TransformHandles } from "./transform-handles";
import { MaskHandles } from "./mask-handles";
import { SnapGuides } from "./snap-guides";
import { TextEditOverlay } from "./text-edit-overlay";
import { usePropertiesStore } from "@v3/components/editor/panels/properties/stores/properties-store";
import { useEditor } from "@v3/editor/use-editor";
import { useStudioLuminaToolStore } from "@v3/components/editor/studio-lumina-tool-store";
import { QuickDrawDraft } from "@v3/quick-tools/QuickDrawDraft";
import { QuickToolsPalette } from "@v3/quick-tools/QuickToolsPalette";
import { useQuickToolDraw } from "@v3/quick-tools/use-quick-tool-draw";
import { CropHandles } from "./crop-handles";
import { RulerOverlay } from "./ruler-overlay";
import { GroupTransformHandles } from "./group-transform-handles";

export function PreviewInteractionOverlay() {
	const [snapLines, setSnapLines] = useState<SnapLine[]>([]);
	const editor = useEditor();
	const viewport = usePreviewViewport();
	const selectedElements = useEditor((e) => e.selection.getSelectedElements());
	const activeTabPerType = usePropertiesStore((s) => s.activeTabPerType);
	const luminaTool = useStudioLuminaToolStore((state) => state.activeTool);
	const quickDraw = useQuickToolDraw();

	const selectedRef =
		selectedElements.length === 1 ? selectedElements[0] : null;
	const activeTrack = selectedRef
		? editor.timeline.getTrackById({ trackId: selectedRef.trackId })
		: null;
	const activeElement =
		activeTrack?.elements.find(
			(element) => element.id === selectedRef?.elementId,
		) ?? null;
	const isMaskMode = activeElement
		? activeTabPerType[activeElement.type] === "masks"
		: false;

	const {
		onContextMenu,
		onPointerDown,
		onPointerMove,
		onPointerUp,
		onDoubleClick,
		editingText,
		commitTextEdit,
	} = usePreviewInteraction({
		onSnapLinesChange: setSnapLines,
		isMaskMode,
	});

	const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
		if (quickDraw.onPointerDown(event)) return;
		if (viewport.handlePanPointerDown({ event, allowPrimary: luminaTool === "hand" })) {
			return;
		}

		onPointerDown(event);
	};

	const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
		if (quickDraw.onPointerMove(event)) return;
		if (viewport.handlePanPointerMove({ event })) {
			return;
		}

		onPointerMove(event);
	};

	const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
		if (quickDraw.onPointerUp(event)) return;
		if (viewport.handlePanPointerUp({ event })) {
			return;
		}

		onPointerUp(event);
	};

	const handlePointerCancel = (event: React.PointerEvent<HTMLDivElement>) => {
		if (quickDraw.onPointerCancel(event)) return;
		handlePointerUp(event);
	};

	return (
		<div className="absolute inset-0">
			<div
				className={`absolute inset-0 ${editingText ? "pointer-events-none" : "pointer-events-auto"}`}
				role="application"
				aria-label="Preview canvas"
				style={{
					cursor: quickDraw.activeTool
						? "crosshair"
						: viewport.isPanning
						? "grabbing"
						: luminaTool === "hand" && viewport.canPan
							? "grab"
							: viewport.canPan
								? "default"
							: undefined,
				}}
				onPointerDown={handlePointerDown}
				onPointerMove={handlePointerMove}
				onPointerUp={handlePointerUp}
				onPointerCancel={handlePointerCancel}
				onContextMenu={onContextMenu}
				onDoubleClick={onDoubleClick}
				onDragStart={(e) => e.preventDefault()}
			/>
			<RulerOverlay />
			<CropHandles />
			{quickDraw.activeTool ? null : editingText ? (
				<TextEditOverlay
					trackId={editingText.trackId}
					elementId={editingText.elementId}
					element={editingText.element}
					onCommit={commitTextEdit}
				/>
			) : isMaskMode ? (
				<MaskHandles onSnapLinesChange={setSnapLines} />
			) : (
				<>
					<TransformHandles onSnapLinesChange={setSnapLines} />
					<GroupTransformHandles />
				</>
			)}
			<QuickDrawDraft draft={quickDraw.draft} />
			<SnapGuides lines={snapLines} />
			<QuickToolsPalette />
		</div>
	);
}
