import { useCallback, useEffect, useMemo } from "react";
import { useEditor } from "@v3/editor/use-editor";
import { usePreviewViewport } from "@v3/preview/components/preview-viewport";
import { getMaskDefinition } from "@v3/masks";
import {
	getVisibleElementsWithBounds,
	type ElementBounds,
} from "@v3/preview/element-bounds";
import type { Mask, MaskInteractionResult } from "@v3/masks/types";
import type { MaskableElement } from "@v3/timeline";
import { isMaskableElement } from "@v3/timeline/element-utils";
import { DEFAULT_CANVAS_SIZE } from "@v3/canvas/sizes";
import { isMaskSelectionForElement } from "./maskHandleShared";

export interface SelectedWithMask {
	trackId: string;
	elementId: string;
	element: MaskableElement;
	mask: Mask;
	bounds: ElementBounds;
}

export function useMaskHandleSelection() {
	const editor = useEditor();
	const viewport = usePreviewViewport();

	const tracks = useEditor(
		(e) => e.timeline.getPreviewTracks() ?? e.scenes.getActiveScene().tracks,
	);
	const currentTime = useEditor((e) => e.playback.getCurrentTime());
	const mediaAssets = useEditor((e) => e.media.getAssets());
	const canvasSize = useEditor(
		(e) =>
			e.project.getActiveOrNull()?.settings.canvasSize ?? DEFAULT_CANVAS_SIZE,
	);
	const selectedElements = useEditor((e) => e.selection.getSelectedElements());
	const selectedMaskPointSelection = useEditor((e) =>
		e.selection.getSelectedMaskPointSelection(),
	);

	const elementsWithBounds = getVisibleElementsWithBounds({
		tracks,
		currentTime,
		canvasSize,
		mediaAssets,
	});

	const selectedWithMask: SelectedWithMask | null =
		selectedElements.length === 1
			? (() => {
					const sel = selectedElements[0];
					const entry = elementsWithBounds.find(
						(item) =>
							item.trackId === sel.trackId && item.elementId === sel.elementId,
					);
					if (!entry) return null;
					if (!isMaskableElement(entry.element)) return null;
					const element = entry.element;
					const masks = element.masks ?? [];
					if (masks.length === 0) return null;
					const activeMaskId = masks.some((mask) =>
						isMaskSelectionForElement({
							trackId: entry.trackId,
							elementId: entry.elementId,
							maskId: mask.id,
							selection: selectedMaskPointSelection,
						}),
					)
						? selectedMaskPointSelection?.maskId
						: masks[0].id;
					const mask =
						masks.find((candidate) => candidate.id === activeMaskId) ??
						masks[0];
					return { ...entry, element, mask };
				})()
			: null;

	const { handles: baseHandlePositions, overlays }: MaskInteractionResult =
		selectedWithMask
			? (() => {
					const def = getMaskDefinition(selectedWithMask.mask.type);
					const { x: scaleX, y: scaleY } = viewport.getDisplayScale();
					const displayScale = (scaleX + scaleY) / 2;
					return def.interaction.getInteraction({
						params: selectedWithMask.mask.params,
						bounds: selectedWithMask.bounds,
						displayScale,
						scaleX,
						scaleY,
					});
				})()
			: { handles: [], overlays: [] };

	const selectedPointIds = new Set(
		selectedWithMask &&
			isMaskSelectionForElement({
				trackId: selectedWithMask.trackId,
				elementId: selectedWithMask.elementId,
				maskId: selectedWithMask.mask.id,
				selection: selectedMaskPointSelection,
			})
			? (selectedMaskPointSelection?.pointIds ?? [])
			: [],
	);

	const handlePositions = baseHandlePositions.map((handle) => {
		if (handle.id.kind !== "anchor") {
			return handle;
		}
		return {
			...handle,
			isSelected: selectedPointIds.has(handle.id.pointId),
		};
	});

	const customMaskPointIds = useMemo(
		() =>
			selectedWithMask?.mask.type === "freeform"
				? handlePositions
						.filter((h) => h.kind === "point")
						.map((h) => {
							return h.id.kind === "anchor" ? h.id.pointId : null;
						})
						.filter((id): id is string => id !== null)
				: [],
		[handlePositions, selectedWithMask?.mask.type],
	);
	const isCreatingFreeformPathMask =
		selectedWithMask?.mask.type === "freeform" &&
		(!selectedWithMask.mask.params.closed || customMaskPointIds.length === 0);

	useEffect(() => {
		if (!selectedMaskPointSelection) {
			return;
		}
		if (
			!selectedWithMask ||
			selectedWithMask.mask.type !== "freeform" ||
			!isMaskSelectionForElement({
				trackId: selectedWithMask.trackId,
				elementId: selectedWithMask.elementId,
				maskId: selectedWithMask.mask.id,
				selection: selectedMaskPointSelection,
			})
		) {
			editor.selection.clearMaskPointSelection();
			return;
		}

		const availablePointIds = new Set(customMaskPointIds);
		const nextSelectedPointIds = selectedMaskPointSelection.pointIds.filter(
			(pointId) => availablePointIds.has(pointId),
		);
		if (
			nextSelectedPointIds.length === selectedMaskPointSelection.pointIds.length
		) {
			return;
		}
		if (nextSelectedPointIds.length === 0) {
			editor.selection.clearMaskPointSelection();
			return;
		}

		editor.selection.setSelectedMaskPoints({
			selection: {
				...selectedMaskPointSelection,
				pointIds: nextSelectedPointIds,
			},
		});
	}, [
		customMaskPointIds,
		editor.selection,
		selectedMaskPointSelection,
		selectedWithMask,
	]);

	const updateFreeformPathMaskPointSelection = useCallback(
		({
			pointId,
			toggleSelection,
		}: {
			pointId: string;
			toggleSelection: boolean;
		}) => {
			if (!selectedWithMask || selectedWithMask.mask.type !== "freeform") {
				return;
			}

			const isSelectionForCurrentMask = isMaskSelectionForElement({
				trackId: selectedWithMask.trackId,
				elementId: selectedWithMask.elementId,
				maskId: selectedWithMask.mask.id,
				selection: selectedMaskPointSelection,
			});
			const currentPointIds = isSelectionForCurrentMask
				? (selectedMaskPointSelection?.pointIds ?? [])
				: [];
			const nextPointIds = toggleSelection
				? currentPointIds.includes(pointId)
					? currentPointIds.filter(
							(currentPointId) => currentPointId !== pointId,
						)
					: [...currentPointIds, pointId]
				: [pointId];

			if (nextPointIds.length === 0) {
				editor.selection.clearMaskPointSelection();
				return;
			}

			editor.selection.setSelectedMaskPoints({
				selection: {
					trackId: selectedWithMask.trackId,
					elementId: selectedWithMask.elementId,
					maskId: selectedWithMask.mask.id,
					pointIds: nextPointIds,
				},
			});
		},
		[editor.selection, selectedMaskPointSelection, selectedWithMask],
	);

	return {
		canvasSize,
		selectedWithMask,
		handlePositions,
		overlays,
		customMaskPointIds,
		isCreatingFreeformPathMask,
		updateFreeformPathMaskPointSelection,
	};
}
