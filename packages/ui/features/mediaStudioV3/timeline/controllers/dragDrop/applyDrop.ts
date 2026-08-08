import { processMediaAssets } from "@v3/media/processing";
import { routePsdFiles } from "@v3/media/psd-layered-importer";
import { routeFcpxmlFiles } from "@v3/media/fcpxml-scene-builder";
import { showMediaUploadToast } from "@v3/media/upload-toast";
import { toElementDurationTicks } from "@v3/timeline/creation";
import { BASE_TIMELINE_PIXELS_PER_SECOND } from "@v3/timeline/scale";
import {
	buildTextElement,
	buildGraphicElement,
	buildStickerElement,
	buildElementFromMedia,
	buildLibraryAudioElement,
	buildEffectElement,
} from "@v3/timeline/element-utils";
import { AddTrackCommand, InsertElementCommand } from "@v3/commands/timeline";
import { BatchCommand } from "@v3/commands";
import { computeDropTarget } from "@v3/timeline/components/drop-target";
import type {
	TrackType,
	DropTarget,
	CreateTimelineElement,
} from "@v3/timeline";
import type { TimelineDragData } from "@v3/timeline/drag";
import type { DragDropConfig } from "./types";
import { orderedTracks } from "./helpers";
import { canImportInternalMedia } from "@v3/compat/studio-runtime";

export function insertAtTarget({
	element,
	target,
	trackType,
	config,
}: {
	element: CreateTimelineElement;
	target: DropTarget;
	trackType: TrackType;
	config: DragDropConfig;
}): void {
	if (target.isNewTrack) {
		const addTrackCmd = new AddTrackCommand({
			type: trackType,
			index: target.trackIndex,
		});
		config.executeCommand(
			new BatchCommand([
				addTrackCmd,
				new InsertElementCommand({
					element,
					placement: { mode: "explicit", trackId: addTrackCmd.getTrackId() },
				}),
			]),
		);
		return;
	}

	const tracks = orderedTracks({ sceneTracks: config.getSceneTracks() });
	const track = tracks[target.trackIndex];
	if (!track) return;
	config.insertElement({
		placement: { mode: "explicit", trackId: track.id },
		element,
	});
}

export function executeAssetDrop({
	target,
	dragData,
	config,
}: {
	target: DropTarget;
	dragData: TimelineDragData;
	config: DragDropConfig;
}): void {
	switch (dragData.type) {
		case "text":
			executeTextDrop({ target, dragData, config });
			return;
		case "graphic":
			executeGraphicDrop({ target, dragData, config });
			return;
		case "sticker":
			executeStickerDrop({ target, dragData, config });
			return;
		case "effect":
			executeEffectDrop({ target, dragData, config });
			return;
		case "media":
			executeMediaDrop({ target, dragData, config });
			return;
	}
}

function executeTextDrop({
	target,
	dragData,
	config,
}: {
	target: DropTarget;
	dragData: Extract<TimelineDragData, { type: "text" }>;
	config: DragDropConfig;
}): void {
	const element = buildTextElement({
		raw: {
			name: dragData.name ?? "",
			params: { content: dragData.content ?? "" },
		},
		startTime: target.xPosition,
	});
	insertAtTarget({ element, target, trackType: "text", config });
}

function executeStickerDrop({
	target,
	dragData,
	config,
}: {
	target: DropTarget;
	dragData: Extract<TimelineDragData, { type: "sticker" }>;
	config: DragDropConfig;
}): void {
	const element = buildStickerElement({
		stickerId: dragData.stickerId,
		name: dragData.name,
		startTime: target.xPosition,
	});
	insertAtTarget({ element, target, trackType: "graphic", config });
}

function executeGraphicDrop({
	target,
	dragData,
	config,
}: {
	target: DropTarget;
	dragData: Extract<TimelineDragData, { type: "graphic" }>;
	config: DragDropConfig;
}): void {
	const element = buildGraphicElement({
		definitionId: dragData.definitionId,
		name: dragData.name,
		startTime: target.xPosition,
		params: dragData.params,
	});
	insertAtTarget({ element, target, trackType: "graphic", config });
}

function executeMediaDrop({
	target,
	dragData,
	config,
}: {
	target: DropTarget;
	dragData: Extract<TimelineDragData, { type: "media" }>;
	config: DragDropConfig;
}): void {
	if (target.targetElement) {
		return;
	}

	const mediaAsset = config
		.getMediaAssets()
		.find((asset) => asset.id === dragData.id);
	if (!mediaAsset) return;

	const trackType: TrackType =
		dragData.mediaType === "audio" ? "audio" : "video";
	const duration = toElementDurationTicks({ seconds: mediaAsset.duration });
	const element = mediaAsset.type === "audio" && mediaAsset.ephemeral && mediaAsset.url
		? buildLibraryAudioElement({
				sourceUrl: mediaAsset.url,
				name: mediaAsset.name,
				duration,
				startTime: target.xPosition,
			})
		: buildElementFromMedia({
				mediaId: mediaAsset.id,
				mediaType: mediaAsset.type,
				name: mediaAsset.name,
				duration,
				startTime: target.xPosition,
			});
	insertAtTarget({ element, target, trackType, config });
}

function executeEffectDrop({
	target,
	dragData,
	config,
}: {
	target: DropTarget;
	dragData: Extract<TimelineDragData, { type: "effect" }>;
	config: DragDropConfig;
}): void {
	if (target.targetElement) {
		config.addClipEffect({
			trackId: target.targetElement.trackId,
			elementId: target.targetElement.elementId,
			effectType: dragData.effectType,
		});
		return;
	}

	const element = buildEffectElement({
		effectType: dragData.effectType,
		startTime: target.xPosition,
	});

	const existingEffectTrack = orderedTracks({
		sceneTracks: config.getSceneTracks(),
	}).find((track) => track.type === "effect");

	if (existingEffectTrack) {
		config.insertElement({
			placement: { mode: "explicit", trackId: existingEffectTrack.id },
			element,
		});
		return;
	}

	insertAtTarget({ element, target, trackType: "effect", config });
}

export async function executeFileDrop({
	files,
	mouseX,
	mouseY,
	config,
}: {
	files: File[];
	mouseX: number;
	mouseY: number;
	config: DragDropConfig;
}): Promise<void> {
	if (!canImportInternalMedia()) return;
	const projectId = config.getActiveProjectId();
	if (!projectId) return;

	await showMediaUploadToast({
		filesCount: files.length,
		promise: async () => {
			const { nonProjectFiles, fcpxmlFiles, prprojFiles } =
				routeFcpxmlFiles({ files });
			if (
				(fcpxmlFiles.length > 0 || prprojFiles.length > 0) &&
				config.importProjectFiles
			) {
				await config.importProjectFiles({
					fcpxmlFiles,
					prprojFiles,
				});
			}
			const { nonPsdFiles, layeredPsds } = routePsdFiles({
				files: nonProjectFiles,
			});
			if (layeredPsds.length > 0 && config.importLayeredPsds) {
				await config.importLayeredPsds({
					files: layeredPsds,
					startTime: config.getCurrentPlayheadTime(),
				});
			}
			const processedAssets = await processMediaAssets({
				files: nonPsdFiles,
			});

			for (const asset of processedAssets) {
				const createdAsset = await config.addMediaAsset({
					projectId,
					asset,
				});
				if (!createdAsset) continue;

				const duration = toElementDurationTicks({
					seconds: createdAsset.duration,
				});

				const sceneTracks = config.getSceneTracks();
				const currentTime = config.getCurrentPlayheadTime();

				const reuseMainTrackId =
					createdAsset.type !== "audio" &&
					sceneTracks.overlay.length === 0 &&
					sceneTracks.audio.length === 0 &&
					sceneTracks.main.elements.length === 0
						? sceneTracks.main.id
						: null;

				if (reuseMainTrackId) {
					config.insertElement({
						placement: { mode: "explicit", trackId: reuseMainTrackId },
						element: buildElementFromMedia({
							mediaId: createdAsset.id,
							mediaType: createdAsset.type,
							name: createdAsset.name,
							duration,
							startTime: currentTime,
						}),
					});
					continue;
				}

				const dropTarget = computeDropTarget({
					elementType: createdAsset.type,
					mouseX,
					mouseY,
					tracks: sceneTracks,
					playheadTime: currentTime,
					isExternalDrop: true,
					elementDuration: duration,
					pixelsPerSecond: BASE_TIMELINE_PIXELS_PER_SECOND,
					zoomLevel: config.zoomLevel,
				});

				const trackType: TrackType =
					createdAsset.type === "audio" ? "audio" : "video";
				insertAtTarget({
					element: buildElementFromMedia({
						mediaId: createdAsset.id,
						mediaType: createdAsset.type,
						name: createdAsset.name,
						duration,
						startTime: dropTarget.xPosition,
					}),
					target: dropTarget,
					trackType,
					config,
				});
			}

			return {
				uploadedCount: processedAssets.length,
				assetNames: processedAssets.map((asset) => asset.name),
			};
		},
	});
}
