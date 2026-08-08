
import { useMemo, useState } from "react";
import { PanelView } from "@v3/components/editor/panels/assets/views/base-panel";
import { MediaDragOverlay } from "@v3/components/editor/panels/assets/drag-overlay";
import { toast } from "sonner";
import { useEditor } from "@v3/editor/use-editor";
import { useFileUpload } from "@v3/media/use-file-upload";
import { invokeAction } from "@v3/actions";
import { processMediaAssets } from "@v3/media/processing";
import { showMediaUploadToast } from "@v3/media/upload-toast";
import {
	SelectableSurface,
	useSelectionScope,
} from "@v3/selection";
import {
	type MediaSortKey,
	useAssetsPanelStore,
} from "@v3/components/editor/panels/assets/assets-panel-store";
import { cn } from "@v3/utils/ui";
import { MediaActions } from "./media-actions";
import { MediaItemList } from "./media-item-list";
import { buildTimelineElementFromMediaAsset } from "./media-asset-draggable";
import {
	getStudioMediaImportPolicy,
	getStudioRuntimeCapabilities,
} from "@v3/compat/studio-runtime";

export function MediaView() {
	const editor = useEditor();
	const mediaFiles = useEditor((e) => e.media.getAssets());
	const activeProject = useEditor((e) => e.project.getActiveOrNull());
	const capabilities = getStudioRuntimeCapabilities();
	const { externalMediaCatalog } = capabilities;
	const importPolicy = getStudioMediaImportPolicy(capabilities);

	const {
		mediaViewMode,
		setMediaViewMode,
		highlightMediaId,
		clearHighlight,
		mediaSortBy,
		mediaSortOrder,
		setMediaSort,
	} = useAssetsPanelStore();

	const [isProcessing, setIsProcessing] = useState(false);
	const [progress, setProgress] = useState(0);

	const processFiles = async ({ files }: { files: File[] }) => {
		if (!files || files.length === 0) return;
		if (!activeProject) {
			toast.error("No active project");
			return;
		}

		setIsProcessing(true);
		setProgress(0);
		try {
			await showMediaUploadToast({
				filesCount: files.length,
				promise: async () => {
					const processedAssets = await processMediaAssets({
						files,
						onProgress: (progress: { progress: number }) =>
							setProgress(progress.progress),
					});
					for (const asset of processedAssets) {
						await editor.media.addMediaAsset({
							projectId: activeProject.metadata.id,
							asset,
						});
					}
					return {
						uploadedCount: processedAssets.length,
						assetNames: processedAssets.map((asset) => asset.name),
					};
				},
			});
		} catch (error) {
			console.error("Error processing files:", error);
		} finally {
			setIsProcessing(false);
			setProgress(0);
		}
	};

	const { isDragOver, dragProps, openFilePicker, fileInputProps } =
		useFileUpload({
			accept: importPolicy.accept,
			multiple: importPolicy.multiple,
			onFilesSelected: (files) => processFiles({ files }),
		});

	const handleRemove = ({
		event,
		ids,
	}: {
		event: React.MouseEvent;
		ids: string[];
	}) => {
		event.stopPropagation();
		if (!activeProject) return;

		invokeAction("remove-media-assets", {
			projectId: activeProject.metadata.id,
			assetIds: ids,
		});
	};

	const handleSort = ({ key }: { key: MediaSortKey }) => {
		if (mediaSortBy === key) {
			setMediaSort({
				key,
				order: mediaSortOrder === "asc" ? "desc" : "asc",
			});
		} else {
			setMediaSort({ key, order: "asc" });
		}
	};
	const handleAddToTimeline = (item: (typeof mediaFiles)[number]) => {
		editor.timeline.insertElement({
			element: buildTimelineElementFromMediaAsset({
				asset: item,
				startTime: editor.playback.getCurrentTime(),
			}),
			placement: { mode: "auto" },
		});
	};

	const filteredMediaItems = useMemo(() => {
		const filtered = mediaFiles.filter((item) => !item.ephemeral || externalMediaCatalog);

		filtered.sort((a, b) => {
			let valueA: string | number;
			let valueB: string | number;

			switch (mediaSortBy) {
				case "name":
					valueA = a.name.toLowerCase();
					valueB = b.name.toLowerCase();
					break;
				case "type":
					valueA = a.type;
					valueB = b.type;
					break;
				case "duration":
					valueA = a.duration || 0;
					valueB = b.duration || 0;
					break;
				case "size":
					valueA = a.file.size;
					valueB = b.file.size;
					break;
				default:
					return 0;
			}

			if (valueA < valueB) return mediaSortOrder === "asc" ? -1 : 1;
			if (valueA > valueB) return mediaSortOrder === "asc" ? 1 : -1;
			return 0;
		});

		return filtered;
	}, [externalMediaCatalog, mediaFiles, mediaSortBy, mediaSortOrder]);
	const orderedMediaIds = useMemo(() => {
		return filteredMediaItems.map((item) => item.id);
	}, [filteredMediaItems]);

	return (
		<>
			<input {...fileInputProps} aria-label={importPolicy.label} />

			<PanelView
				hideHeader
				actions={
					<MediaActions
						mediaViewMode={mediaViewMode}
						setMediaViewMode={setMediaViewMode}
						isProcessing={isProcessing}
						allowImport={importPolicy.enabled}
						importLabel={importPolicy.label}
						sortBy={mediaSortBy}
						sortOrder={mediaSortOrder}
						onSort={handleSort}
						onImport={openFilePicker}
					/>
				}
				className={cn(importPolicy.enabled && isDragOver && "studio-drop-zone--active")}
				contentClassName="h-full"
				{...(importPolicy.enabled ? dragProps : {})}
			>
				{(importPolicy.enabled && isDragOver) || filteredMediaItems.length === 0 ? (
					<MediaDragOverlay
						isVisible={true}
						isProcessing={isProcessing}
						progress={progress}
						onClick={importPolicy.enabled ? openFilePicker : undefined}
						label={importPolicy.enabled ? importPolicy.emptyLabel : "Thư viện project chưa có media"}
						meta={importPolicy.enabled ? importPolicy.emptyMeta : "Mở tab Thư viện bên trái để chọn thư mục media"}
					/>
				) : (
					<SelectableSurface
						ariaLabel="Assets"
						orderedIds={orderedMediaIds}
						revealId={highlightMediaId}
						onRevealComplete={clearHighlight}
					>
						<MediaScopeRegistrar />
						<MediaItemList
							items={filteredMediaItems}
							mode={mediaViewMode}
							onRemove={handleRemove}
							onAddToTimeline={handleAddToTimeline}
						/>
					</SelectableSurface>
				)}
			</PanelView>
		</>
	);
}

function MediaScopeRegistrar() {
	useSelectionScope();
	return null;
}

// Giữ re-export nội bộ nếu test/import trực tiếp từng phần.
export { MediaAssetDraggable } from "./media-asset-draggable";
export { MediaItemList } from "./media-item-list";
export { MediaPreview } from "./media-preview";
export { MediaActions } from "./media-actions";
export {
	formatDuration,
	MediaDurationBadge,
	MediaDurationLabel,
	MediaTypePlaceholder,
} from "./media-badges";
