import { toast } from "sonner";
import type { EditorCore } from "@v3/core";
import { CreateSceneCommand } from "@v3/commands/scene";
import { InsertElementCommand } from "@v3/commands/timeline";
import { BatchCommand } from "@v3/commands";
import { mediaTimeFromSeconds, type MediaTime } from "@v3/wasm";
import {
	buildElementFromMedia,
	buildTextElement,
} from "@v3/timeline/element-utils";
import {
	isFcpxmlFile,
	isPremiereProjectFile,
	readFcpxml,
	readPrprojSummary,
	type FcpxmlClipRef,
	type FcpxmlSummary,
} from "./fcpxml-import";
import type { CreateTimelineElement } from "@v3/timeline";

export interface FcpxmlRouteResult {
	nonProjectFiles: File[];
	fcpxmlFiles: File[];
	prprojFiles: File[];
}

export function routeFcpxmlFiles({
	files,
}: {
	files: File[];
}): FcpxmlRouteResult {
	const nonProjectFiles: File[] = [];
	const fcpxmlFiles: File[] = [];
	const prprojFiles: File[] = [];
	for (const file of files) {
		if (isPremiereProjectFile({ file })) {
			prprojFiles.push(file);
		} else if (isFcpxmlFile({ file })) {
			fcpxmlFiles.push(file);
		} else {
			nonProjectFiles.push(file);
		}
	}
	return { nonProjectFiles, fcpxmlFiles, prprojFiles };
}

export async function importFcpxmlAndPrproj({
	files,
	editor,
}: {
	files: { fcpxmlFiles: File[]; prprojFiles: File[] };
	editor: EditorCore;
}): Promise<void> {
	for (const file of files.fcpxmlFiles) {
		try {
			await reconstructFcpxmlScene({ file, editor });
		} catch (error) {
			const message =
				error instanceof Error ? error.message : "FCPXML import failed";
			toast.error(`Couldn't import ${file.name}`, { description: message });
		}
	}
	for (const file of files.prprojFiles) {
		try {
			const summary = await readPrprojSummary({ file });
			toast.info(`Detected Premiere project "${summary.projectName}"`, {
				description: summary.hint,
				duration: 12000,
			});
		} catch (error) {
			const message =
				error instanceof Error ? error.message : "Could not read .prproj";
			toast.error(`Couldn't open ${file.name}`, { description: message });
		}
	}
}

interface MissingAssetEntry {
	clipName: string;
	assetId: string | null;
	startSec: number;
	durationSec: number;
}

/**
 * Build a new scene in the editor from an FCPXML file. Each clip becomes a
 * text placeholder with the original clip name + a colored background so the
 * user can see the cut structure at a glance. When the user later drops the
 * actual media files into the assets panel, they replace the placeholders by
 * name.
 */
export async function reconstructFcpxmlScene({
	file,
	editor,
}: {
	file: File;
	editor: EditorCore;
}): Promise<{ summary: FcpxmlSummary; missingAssets: MissingAssetEntry[] }> {
	const summary = await readFcpxml({ file });
	if (summary.clips.length === 0) {
		throw new Error("FCPXML has no clips on any spine — nothing to reconstruct.");
	}

	const existingAssetByName = new Map(
		editor.media.getAssets().map((asset) => [asset.name, asset]),
	);

	const createSceneCmd = new CreateSceneCommand({
		name: `${summary.projectName} (from FCPXML)`,
		isMain: false,
	});

	const commands: Array<CreateSceneCommand | InsertElementCommand> = [
		createSceneCmd,
	];

	const missingAssets: MissingAssetEntry[] = [];

	for (const clip of summary.clips) {
		const duration = mediaTimeFromSeconds({
			seconds: Math.max(clip.durationSec, 0.04),
		});
		const startTime = mediaTimeFromSeconds({
			seconds: Math.max(clip.startSec, 0),
		});
		if (!duration || !startTime) continue;

		const matchingAsset = findMatchingAsset({
			clip,
			summary,
			existingAssetByName,
		});

		if (matchingAsset) {
			const element = buildElementFromMedia({
				mediaId: matchingAsset.id,
				mediaType: matchingAsset.type,
				name: matchingAsset.name,
				duration,
				startTime,
			});
			commands.push(
				new InsertElementCommand({
					element,
					placement: {
						mode: "auto",
						trackType: matchingAsset.type === "audio" ? "audio" : "video",
					},
				}),
			);
			continue;
		}

		const placeholder = buildClipPlaceholder({
			clip,
			startTime,
			duration,
		});
		commands.push(
			new InsertElementCommand({
				element: placeholder,
				placement: { mode: "auto", trackType: "text" },
			}),
		);
		missingAssets.push({
			clipName: clip.name,
			assetId: clip.assetId,
			startSec: clip.startSec,
			durationSec: clip.durationSec,
		});
	}

	editor.command.execute({ command: new BatchCommand(commands) });

	const sceneId = createSceneCmd.getSceneId();
	if (sceneId) {
		try {
			await editor.scenes.switchToScene({ sceneId });
		} catch (switchErr) {
			// Scene đã tạo + clip đã insert, switch fail thì user vẫn thấy được scene trong dropdown.
			console.warn("[fcpxml] switchToScene failed:", switchErr);
			toast.warning("FCPXML import OK, nhưng chuyển scene tự động thất bại", {
				description:
					switchErr instanceof Error ? switchErr.message : String(switchErr),
				duration: 6000,
			});
		}
	}

	const linkedCount = summary.clips.length - missingAssets.length;
	if (missingAssets.length === 0) {
		toast.success(
			`FCPXML "${summary.projectName}" — ${summary.clips.length} clips linked`,
			{ duration: 8000 },
		);
	} else {
		toast.success(
			`FCPXML "${summary.projectName}" — ${linkedCount}/${summary.clips.length} linked`,
			{
				description: `${missingAssets.length} placeholder(s) waiting. Drop the missing media files to auto-link by name:\n${missingAssets
					.slice(0, 6)
					.map((m) => `• ${m.clipName}`)
					.join("\n")}${missingAssets.length > 6 ? `\n…and ${missingAssets.length - 6} more` : ""}`,
				duration: 20000,
			},
		);
	}

	return { summary, missingAssets };
}

function findMatchingAsset({
	clip,
	summary,
	existingAssetByName,
}: {
	clip: FcpxmlClipRef;
	summary: FcpxmlSummary;
	existingAssetByName: Map<string, ReturnType<EditorCore["media"]["getAssets"]>[number]>;
}): ReturnType<EditorCore["media"]["getAssets"]>[number] | null {
	if (!clip.assetId) return null;
	const asset = summary.assets.find((a) => a.id === clip.assetId);
	if (!asset) return null;
	const candidateNames = [asset.name];
	if (asset.src) {
		try {
			const url = new URL(asset.src);
			candidateNames.push(decodeURIComponent(url.pathname.split("/").pop() ?? ""));
		} catch {
			candidateNames.push(asset.src.split(/[\\/]/).pop() ?? asset.src);
		}
	}
	for (const name of candidateNames) {
		if (!name) continue;
		const match = existingAssetByName.get(name);
		if (match) return match;
	}
	return null;
}

function buildClipPlaceholder({
	clip,
	startTime,
	duration,
}: {
	clip: FcpxmlClipRef;
	startTime: MediaTime;
	duration: MediaTime;
}): CreateTimelineElement {
	return buildTextElement({
		raw: {
			name: `Missing: ${clip.name}`,
			duration,
			params: {
				content: clip.name,
				"text.color": "#ffffff",
				"text.fontSize": 36,
				"background.color":
					clip.trackKind === "audio" ? "#2a4a6a" : "#6a3a2a",
				"background.padding": 16,
			},
		},
		startTime,
	});
}
