import { Button } from "@v3/components/ui/button";
import { useEditor } from "@v3/editor/use-editor";
import { buildArrangeUpdates, type ArrangeOperation } from "@v3/image-editing/arrange";
import { getVisibleElementsWithBounds } from "@v3/preview/element-bounds";
import { buildTransformFromParams } from "@v3/rendering";
import { ELEMENT_GROUP_PARAM, getElementGroupId } from "@v3/timeline/element-groups";
import type { ElementRef } from "@v3/timeline";
import { generateUUID } from "@v3/utils/id";
import { toast } from "sonner";

const ARRANGE_ACTIONS: Array<{ operation: ArrangeOperation; label: string }> = [
	{ operation: "align-left", label: "Trái" },
	{ operation: "align-center", label: "Giữa X" },
	{ operation: "align-right", label: "Phải" },
	{ operation: "align-top", label: "Trên" },
	{ operation: "align-middle", label: "Giữa Y" },
	{ operation: "align-bottom", label: "Dưới" },
	{ operation: "distribute-horizontal", label: "Dàn ngang" },
	{ operation: "distribute-vertical", label: "Dàn dọc" },
];

export function StudioMultiSelectionInspector({ selectedElements }: { selectedElements: ElementRef[] }) {
	const editor = useEditor();
	const scene = useEditor((value) => value.scenes.getActiveSceneOrNull());
	const mediaAssets = useEditor((value) => value.media.getAssets());
	const currentTime = useEditor((value) => value.playback.getCurrentTime());
	const activeProject = useEditor((value) => value.project.getActiveOrNull());
	if (!scene || !activeProject) return null;

	const selected = editor.timeline.getElementsWithTracks({ elements: selectedElements });
	const selectedIds = new Set(selectedElements.map(({ elementId }) => elementId));
	const visible = getVisibleElementsWithBounds({
		tracks: scene.tracks,
		currentTime,
		canvasSize: activeProject.settings.canvasSize,
		mediaAssets,
	}).filter(({ elementId }) => selectedIds.has(elementId));
	const canArrange = visible.length === selected.length && visible.length > 0;
	const canDistribute = visible.length >= 3;
	const hasGroup = selected.some(({ element }) => getElementGroupId(element) !== null);

	const arrange = (operation: ArrangeOperation) => {
		if (!canArrange) {
			toast.error("Chỉ căn được các layer đang hiện tại playhead");
			return;
		}
		const updates = buildArrangeUpdates({
			items: visible.map((entry) => {
				const transform = buildTransformFromParams({ params: entry.element.params });
				return {
					trackId: entry.trackId,
					elementId: entry.elementId,
					positionX: transform.position.x,
					positionY: transform.position.y,
					bounds: entry.bounds,
				};
			}),
			operation,
			canvasSize: activeProject.settings.canvasSize,
		});
		editor.timeline.updateElements({
			updates: updates.map((update) => ({
				trackId: update.trackId,
				elementId: update.elementId,
				patch: { params: {
					"transform.positionX": update.positionX,
					"transform.positionY": update.positionY,
				} },
			})),
		});
	};

	const setGroup = (groupId: string) => {
		editor.timeline.updateElements({
			updates: selected.map(({ track, element }) => ({
				trackId: track.id,
				elementId: element.id,
				patch: { params: { [ELEMENT_GROUP_PARAM]: groupId } },
			})),
		});
	};

	return (
		<div className="flex h-full flex-col gap-4 overflow-y-auto p-3" data-multi-selection-inspector>
			<div>
				<strong className="text-kb-sm">{selected.length} layer đã chọn</strong>
				<p className="mt-1 text-kb-xs text-muted-foreground">Căn theo vùng chọn; một layer sẽ căn theo canvas.</p>
			</div>
			<section className="space-y-2">
				<strong className="text-kb-xs">Căn & phân bố</strong>
				<div className="grid grid-cols-2 gap-2">
					{ARRANGE_ACTIONS.map(({ operation, label }) => (
						<Button
							key={operation}
							variant="outline"
							size="sm"
							disabled={!canArrange || (operation.startsWith("distribute") && !canDistribute)}
							onClick={() => arrange(operation)}
						>{label}</Button>
					))}
				</div>
			</section>
			<section className="space-y-2">
				<strong className="text-kb-xs">Nhóm</strong>
				<div className="grid grid-cols-2 gap-2">
					<Button variant="outline" size="sm" disabled={selected.length < 2} onClick={() => setGroup(generateUUID())}>Nhóm</Button>
					<Button variant="outline" size="sm" disabled={!hasGroup} onClick={() => setGroup("")}>Bỏ nhóm</Button>
				</div>
			</section>
		</div>
	);
}
