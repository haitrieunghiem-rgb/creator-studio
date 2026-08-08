import { useEffect, useRef, useState } from "react";
import { Button } from "@v3/components/ui/button";
import { useEditor } from "@v3/editor/use-editor";
import type { ImageElement } from "@v3/timeline";
import { processMediaAssets } from "@v3/media/processing";
import { buildTransformFromParams } from "@v3/rendering";
import {
	buildCenteredImageCrop,
	buildImageCropParams,
	normalizeImageCrop,
	readImageCropFromParams,
} from "@v3/image-editing/crop";
import { buildImageReplacementPatch } from "@v3/image-editing/replacement";
import { AddClipEffectCommand } from "@v3/commands/timeline/element/effects";
import { toast } from "sonner";
import { useImageEditorUiStore } from "@v3/image-editing/image-editor-ui-store";
import { removeImageBackground, type BgRemovalStatus } from "@ui/features/overlayPanels/panels/libraryRedesign/collage/bgRemoval";

const ASPECTS = [
	{ label: "Gốc", ratio: null },
	{ label: "1:1", ratio: 1 },
	{ label: "4:3", ratio: 4 / 3 },
	{ label: "16:9", ratio: 16 / 9 },
	{ label: "9:16", ratio: 9 / 16 },
] as const;

type CropDraft = { x: number; y: number; width: number; height: number };

function toDraft(element: ImageElement): CropDraft {
	const crop = readImageCropFromParams({ params: element.params });
	return {
		x: crop.left * 100,
		y: crop.top * 100,
		width: (crop.right - crop.left) * 100,
		height: (crop.bottom - crop.top) * 100,
	};
}

export function ImageEditingTab({ element, trackId }: { element: ImageElement; trackId: string }) {
	const editor = useEditor();
	const activeProject = useEditor((value) => value.project.getActiveOrNull());
	const mediaAssets = useEditor((value) => value.media.getAssets());
	const [cropDraft, setCropDraft] = useState(() => toDraft(element));
	const [isReplacing, setIsReplacing] = useState(false);
	const [bgRemovalStatus, setBgRemovalStatus] = useState<BgRemovalStatus | null>(null);
	const cropTarget = useImageEditorUiStore((state) => state.cropTarget);
	const setCropTarget = useImageEditorUiStore((state) => state.setCropTarget);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const mediaAsset = mediaAssets.find((asset) => asset.id === element.mediaId);

	useEffect(() => setCropDraft(toDraft(element)), [element]);

	const updateElement = (patch: Partial<ImageElement>) => {
		editor.timeline.updateElements({ updates: [{ trackId, elementId: element.id, patch }] });
	};

	const applyCrop = (crop: Parameters<typeof buildImageCropParams>[0]) => {
		updateElement({ params: buildImageCropParams(crop) });
	};

	const commitDraft = () => {
		const x = Math.min(99, Math.max(0, cropDraft.x));
		const y = Math.min(99, Math.max(0, cropDraft.y));
		const width = Math.min(100 - x, Math.max(1, cropDraft.width));
		const height = Math.min(100 - y, Math.max(1, cropDraft.height));
		applyCrop(normalizeImageCrop({
			left: x / 100,
			top: y / 100,
			right: (x + width) / 100,
			bottom: (y + height) / 100,
		}));
	};

	const replaceImage = async (file: File) => {
		if (!activeProject || !mediaAsset?.width || !mediaAsset.height) return;
		setIsReplacing(true);
		try {
			const [processed] = await processMediaAssets({ files: [file] });
			if (!processed || processed.type !== "image" || !processed.width || !processed.height) {
				toast.error("File thay thế phải là ảnh hợp lệ");
				return;
			}
			const added = await editor.media.addMediaAsset({
				projectId: activeProject.metadata.id,
				asset: processed,
			});
			if (!added) return;
			const replacement = buildImageReplacementPatch({
				params: element.params,
				oldSource: { width: mediaAsset.width, height: mediaAsset.height },
				newSource: { mediaId: added.id, width: processed.width, height: processed.height },
				canvasSize: activeProject.settings.canvasSize,
			});
			updateElement(replacement);
		} finally {
			setIsReplacing(false);
		}
	};

	const removeGeneralBackground = async () => {
		if (!mediaAsset?.url || bgRemovalStatus) return;
		try {
			const dataUrl = await removeImageBackground(mediaAsset.url, setBgRemovalStatus);
			const blob = await (await fetch(dataUrl)).blob();
			const baseName = mediaAsset.name.replace(/\.[^.]+$/, "") || "image";
			await replaceImage(new File([blob], `${baseName}-no-bg.png`, { type: "image/png" }));
			toast.success("Đã tách nền tổng quát và tạo bản ảnh mới");
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Tách nền tổng quát thất bại");
		} finally {
			setBgRemovalStatus(null);
		}
	};

	const transform = buildTransformFromParams({ params: element.params });
	const hasRemoveBackground = element.effects?.some((effect) => effect.type === "removeBg");
	const isCropActive = cropTarget?.trackId === trackId && cropTarget.elementId === element.id;

	return (
		<div className="flex flex-col gap-4 p-3" data-image-editing-tab>
			<input
				ref={fileInputRef}
				type="file"
				accept="image/*,.psd,application/x-photoshop,image/vnd.adobe.photoshop"
				className="sr-only"
				onChange={(event) => {
					const file = event.currentTarget.files?.[0];
					if (file) void replaceImage(file);
					event.currentTarget.value = "";
				}}
			/>
			<section className="space-y-2">
				<strong className="text-kb-xs">Nguồn ảnh</strong>
				<div className="flex items-center gap-2">
					<div className="min-w-0 flex-1">
						<div className="truncate text-kb-sm">{mediaAsset?.name ?? element.name}</div>
						<small className="text-muted-foreground">{mediaAsset?.width ?? "?"} × {mediaAsset?.height ?? "?"}</small>
					</div>
					<Button size="sm" variant="outline" disabled={isReplacing} onClick={() => fileInputRef.current?.click()}>
						{isReplacing ? "Đang thay…" : "Thay ảnh"}
					</Button>
				</div>
			</section>

			<section className="space-y-2">
				<strong className="text-kb-xs">Cắt ảnh không phá huỷ</strong>
				<Button
					type="button"
					className="w-full"
					variant={isCropActive ? "default" : "outline"}
					onClick={() => setCropTarget(isCropActive ? null : { trackId, elementId: element.id })}
				>{isCropActive ? "Xong cắt trực tiếp" : "Cắt trực tiếp trên canvas"}</Button>
				<div className="grid grid-cols-5 gap-1">
					{ASPECTS.map((aspect) => (
						<Button
							key={aspect.label}
							type="button"
							variant="outline"
							size="sm"
							disabled={!mediaAsset?.width || !mediaAsset.height}
							onClick={() => applyCrop(buildCenteredImageCrop({
								sourceWidth: mediaAsset?.width ?? 0,
								sourceHeight: mediaAsset?.height ?? 0,
								aspectRatio: aspect.ratio,
							}))}
						>{aspect.label}</Button>
					))}
				</div>
				<div className="grid grid-cols-4 gap-2">
					{(["x", "y", "width", "height"] as const).map((key) => (
						<label key={key} className="space-y-1 text-kb-xs text-muted-foreground">
							<span>{key === "width" ? "Rộng" : key === "height" ? "Cao" : key.toUpperCase()} %</span>
							<input
								type="number"
								min={key === "width" || key === "height" ? 1 : 0}
								max={100}
								value={Math.round(cropDraft[key] * 100) / 100}
								onChange={(event) => setCropDraft((current) => ({ ...current, [key]: Number(event.target.value) }))}
								onBlur={commitDraft}
								className="h-8 w-full rounded border border-border bg-background px-2 text-foreground"
							/>
						</label>
					))}
				</div>
			</section>

			<section className="space-y-2">
				<strong className="text-kb-xs">Khung & hướng</strong>
				<div className="grid grid-cols-2 gap-2">
					<Button size="sm" variant="outline" onClick={() => updateElement({ params: { "media.fit": "contain" } })}>Vừa khung</Button>
					<Button size="sm" variant="outline" onClick={() => updateElement({ params: { "media.fit": "cover" } })}>Lấp đầy</Button>
					<Button size="sm" variant="outline" onClick={() => updateElement({ params: { "transform.scaleX": -transform.scaleX } })}>Lật ngang</Button>
					<Button size="sm" variant="outline" onClick={() => updateElement({ params: { "transform.scaleY": -transform.scaleY } })}>Lật dọc</Button>
					<Button size="sm" variant="outline" onClick={() => updateElement({ params: { "transform.rotate": (transform.rotate + 90) % 360 } })}>Xoay 90°</Button>
					<Button
						size="sm"
						variant="outline"
						disabled={hasRemoveBackground}
						onClick={() => editor.command.execute({ command: new AddClipEffectCommand({ trackId, elementId: element.id, effectType: "removeBg" }) })}
					>{hasRemoveBackground ? "Đã tách nền" : "Tách nền người"}</Button>
					<Button
						size="sm"
						variant="outline"
						className="col-span-2"
						disabled={!mediaAsset?.url || !!bgRemovalStatus || isReplacing}
						onClick={() => void removeGeneralBackground()}
					>{bgRemovalStatus?.phase === "loading-model"
						? `Đang tải model${typeof bgRemovalStatus.progress === "number" ? ` · ${Math.round(bgRemovalStatus.progress * 100)}%` : ""}`
						: bgRemovalStatus?.phase === "processing" ? "Đang tách nền…" : "Tách nền mọi ảnh (AI)"}</Button>
				</div>
			</section>
		</div>
	);
}
