
import {
	ContextMenuCheckboxItem,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuLabel,
	ContextMenuPortal,
	ContextMenuRadioGroup,
	ContextMenuRadioItem,
	ContextMenuSeparator,
	ContextMenuSub,
	ContextMenuSubContent,
	ContextMenuSubTrigger,
} from "@v3/components/ui/context-menu";
import { Copy, Download, Eye, Maximize2, Scissors, Trash2, Type } from "@ui/icons/lucide";
import { usePreviewViewport } from "@v3/preview/components/preview-viewport";
import { useEditor } from "@v3/editor/use-editor";
import { useElementSelection } from "@v3/timeline/hooks/element/use-element-selection";
import { canElementBeHidden } from "@v3/timeline";
import { invokeAction, type TActionWithOptionalArgs } from "@v3/actions";
import { getTimelineElementContextLabel } from "@v3/timeline/components/timelineElement/ContextMenuItems";
import type { PreviewOverlayControl } from "@v3/preview/overlays";
import { toast } from "sonner";
import { DEFAULTS } from "@v3/timeline/defaults";
import { buildTextElement } from "@v3/timeline/element-utils";
import {
	getSelectedGraphicStrokeWidth,
	QUICK_GRAPHIC_STROKE_PRESETS,
	setSelectedGraphicStrokeWidth,
} from "@v3/quick-tools/quick-menu-actions";
import {
	applySelectedImageAppearance,
	getSelectedImageAppearancePreset,
	IMAGE_APPEARANCE_PRESETS,
	type ImageAppearancePresetId,
} from "@v3/quick-tools/image-appearance";

const STROKE_LABELS = new Map<number, string>([
	[4, "Rất mảnh"],
	[6, "Mảnh"],
	[10, "Mặc định"],
	[16, "Rất dày"],
]);

export function PreviewContextMenu({
	onToggleFullscreen,
	container,
	overlayControls,
	onOverlayVisibilityChange,
}: {
	onToggleFullscreen: () => void;
	container: HTMLElement | null;
	overlayControls: PreviewOverlayControl[];
	onOverlayVisibilityChange: (params: {
		overlayId: string;
		isVisible: boolean;
	}) => void;
}) {
	const editor = useEditor();
	const viewport = usePreviewViewport();
	const { selectedElements } = useElementSelection();
	const selectedWithTracks = selectedElements.length > 0
		? editor.timeline.getElementsWithTracks({ elements: selectedElements })
		: [];
	const selectedWithTrack = selectedElements.length === 1
		? selectedWithTracks[0] ?? null
		: null;
	const selectedElement = selectedWithTrack?.element ?? null;
	const selectionLabel = selectedWithTrack
		? getTimelineElementContextLabel({
				elementType: selectedWithTrack.element.type,
				trackName: selectedWithTrack.track.name,
				selectedCount: selectedElements.length,
			})
		: selectedElements.length > 1
			? `${selectedElements.length} đối tượng đã chọn`
			: null;
	const selectedGraphicStrokeWidth = useEditor((currentEditor) => (
		getSelectedGraphicStrokeWidth({ editor: currentEditor })
	));
	const selectedImageAppearancePreset = useEditor((currentEditor) => (
		getSelectedImageAppearancePreset({ editor: currentEditor })
	));
	const selectedStrokePreset = selectedGraphicStrokeWidth === null
		? null
		: QUICK_GRAPHIC_STROKE_PRESETS.reduce((closest, candidate) => (
			Math.abs(candidate - selectedGraphicStrokeWidth) < Math.abs(closest - selectedGraphicStrokeWidth)
				? candidate
				: closest
		));

	const handleCopySnapshot = async () => {
		const result = await editor.renderer.copySnapshot();

		if (!result.success) {
			toast.error("Không copy được ảnh chụp", {
				description: result.error ?? "Vui lòng thử lại",
			});
			return;
		}
	};

	const handleSaveSnapshot = async () => {
		const result = await editor.renderer.saveSnapshot();

		if (!result.success) {
			toast.error("Không lưu được ảnh chụp", {
				description: result.error ?? "Vui lòng thử lại",
			});
			return;
		}
	};

	const handleInsertText = () => {
		const currentTime = editor.playback.getCurrentTime();
		const element = buildTextElement({
			raw: DEFAULTS.text.element,
			startTime: currentTime,
		});
		editor.timeline.insertElement({
			element,
			placement: { mode: "auto" },
		});
	};
	const handleAction = (action: TActionWithOptionalArgs) => (
		event: React.MouseEvent,
	) => {
		event.stopPropagation();
		invokeAction(action);
	};

	return (
		<ContextMenuContent className="w-56" container={container}>
			{selectionLabel ? (
				<>
					<ContextMenuLabel>{selectionLabel}</ContextMenuLabel>
					<ContextMenuItem
						data-menu-tone="pink"
						icon={<Scissors />}
						onClick={handleAction("split")}
					>
						Cắt tại playhead
					</ContextMenuItem>
					<ContextMenuItem
						data-menu-tone="cyan"
						icon={<Copy />}
						onClick={handleAction("copy-selected")}
					>
						Sao chép
					</ContextMenuItem>
					{selectedElements.length === 1 ? (
						<ContextMenuItem
							data-menu-tone="orange"
							icon={<Copy />}
							onClick={handleAction("duplicate-selected")}
						>
							Nhân bản
						</ContextMenuItem>
					) : null}
					{selectedElement && canElementBeHidden(selectedElement) ? (
						<ContextMenuItem
							data-menu-tone="green"
							icon={<Eye />}
							onClick={handleAction("toggle-elements-visibility-selected")}
						>
							{selectedElement.hidden ? "Hiện" : "Ẩn"}
						</ContextMenuItem>
					) : null}
					<ContextMenuItem
						data-menu-tone="pink"
						icon={<Trash2 />}
						onClick={handleAction("delete-selected")}
						variant="destructive"
					>
						Xóa
					</ContextMenuItem>
					<ContextMenuSeparator />
				</>
			) : null}
			{selectedImageAppearancePreset !== undefined ? (
				<>
					<ContextMenuSub>
						<ContextMenuSubTrigger inset data-image-appearance-menu>
							Hiệu ứng xuất hiện
						</ContextMenuSubTrigger>
						<ContextMenuPortal container={container ?? undefined}>
							<ContextMenuSubContent>
								<ContextMenuRadioGroup
									value={selectedImageAppearancePreset ?? ""}
									onValueChange={(value) => {
										if (!IMAGE_APPEARANCE_PRESETS.some((preset) => preset.id === value)) return;
										const result = applySelectedImageAppearance({
											editor,
											preset: value as ImageAppearancePresetId,
										});
										if (!result.ok) toast.error(result.reason);
									}}
								>
									{IMAGE_APPEARANCE_PRESETS.map((preset) => (
										<ContextMenuRadioItem
											key={preset.id}
											value={preset.id}
											data-image-appearance-preset={preset.id}
										>
											{preset.label}
										</ContextMenuRadioItem>
									))}
								</ContextMenuRadioGroup>
							</ContextMenuSubContent>
						</ContextMenuPortal>
					</ContextMenuSub>
					<ContextMenuSeparator />
				</>
			) : null}
			{selectedStrokePreset !== null ? (
				<>
					<ContextMenuSub>
						<ContextMenuSubTrigger inset data-quick-stroke-menu>
							Độ dày nét
						</ContextMenuSubTrigger>
						<ContextMenuPortal container={container ?? undefined}>
							<ContextMenuSubContent>
								<ContextMenuRadioGroup
									value={String(selectedStrokePreset)}
									onValueChange={(value) => {
										const canvasPixels = Number(value);
										if (!QUICK_GRAPHIC_STROKE_PRESETS.some((preset) => preset === canvasPixels)) return;
										const result = setSelectedGraphicStrokeWidth({
											editor,
											canvasPixels: canvasPixels as typeof QUICK_GRAPHIC_STROKE_PRESETS[number],
										});
										if (!result.ok) toast.error(result.reason);
									}}
								>
									{QUICK_GRAPHIC_STROKE_PRESETS.map((canvasPixels) => (
										<ContextMenuRadioItem
											key={canvasPixels}
											value={String(canvasPixels)}
											data-quick-stroke-width={canvasPixels}
										>
											{STROKE_LABELS.get(canvasPixels)}
										</ContextMenuRadioItem>
									))}
								</ContextMenuRadioGroup>
							</ContextMenuSubContent>
						</ContextMenuPortal>
					</ContextMenuSub>
					<ContextMenuSeparator />
				</>
			) : null}
			<ContextMenuItem data-menu-tone="orange" icon={<Type />} onClick={handleInsertText}>
				Chèn văn bản tại playhead
			</ContextMenuItem>
			<ContextMenuSeparator />
			<ContextMenuItem data-menu-tone="cyan" icon={<Maximize2 />} onClick={viewport.fitToScreen}>
				Vừa khung hình
			</ContextMenuItem>
			<ContextMenuItem data-menu-tone="violet" icon={<Maximize2 />} onClick={onToggleFullscreen}>
				Toàn màn hình
			</ContextMenuItem>
			<ContextMenuItem data-menu-tone="green" icon={<Download />} onClick={handleSaveSnapshot}>
				Lưu ảnh chụp
			</ContextMenuItem>
			<ContextMenuItem data-menu-tone="cyan" icon={<Copy />} onClick={handleCopySnapshot}>
				Sao chép ảnh chụp
			</ContextMenuItem>
			{overlayControls.length > 0 ? <ContextMenuSeparator /> : null}
			{overlayControls.map((overlayControl) => (
				<ContextMenuCheckboxItem
					key={overlayControl.id}
					checked={overlayControl.isVisible}
					onCheckedChange={(checked) =>
						onOverlayVisibilityChange({
							overlayId: overlayControl.id,
							isVisible: !!checked,
						})
					}
				>
					{overlayControl.label}
				</ContextMenuCheckboxItem>
			))}
		</ContextMenuContent>
	);
}
