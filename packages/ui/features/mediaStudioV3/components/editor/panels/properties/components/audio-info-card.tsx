/**
 * AudioInfoCard — metadata audio/video và action do runtime owner cung cấp.
 * Waveform đầy đủ vẫn thuộc một lát cắt riêng vì cần thêm contract layout.
 */
import { mediaTimeToSeconds } from "@v3/wasm";
import { useEditor } from "@v3/editor/use-editor";
import type { AudioElement, VideoElement } from "@v3/timeline";
import { MusicNote03Icon, Time03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { StudioVoiceRetakeControl } from "./studio-voice-retake-control";

function formatSec(sec: number): string {
	if (!Number.isFinite(sec) || sec < 0) return "—";
	const m = Math.floor(sec / 60);
	const s = (sec - m * 60).toFixed(1);
	return `${m}:${s.padStart(4, "0")}`;
}

export function AudioInfoCard({
	element,
}: {
	element: AudioElement | VideoElement;
}) {
	const editor = useEditor();
	const assets = editor.media.getAssets();
	const mediaId = "mediaId" in element ? element.mediaId : undefined;
	const asset = mediaId ? assets.find((a) => a.id === mediaId) : undefined;
	const fileName = asset?.name || ("name" in element ? element.name : "") || "Audio";
	const workflowVoiceMediaId = element.type === "audio" && element.sourceType === "upload"
		? element.mediaId
		: null;

	const durationSec = mediaTimeToSeconds({ time: element.duration });
	const trimStartSec = mediaTimeToSeconds({ time: element.trimStart });
	const trimEndSec = mediaTimeToSeconds({ time: element.trimEnd });

	return (
		<div className="mx-3.5 my-3 rounded-md border border-border bg-card p-3">
			<div className="flex items-center gap-2">
				<HugeiconsIcon icon={MusicNote03Icon} className="size-4 shrink-0 text-muted-foreground" />
				<span className="truncate text-kb-xs font-medium text-foreground" title={fileName}>
					{fileName}
				</span>
			</div>
			<div className="mt-2 flex items-center gap-3 text-kb-2xs text-muted-foreground">
				<span className="flex items-center gap-1">
					<HugeiconsIcon icon={Time03Icon} className="size-3" />
					Độ dài: <span className="font-mono text-foreground">{formatSec(durationSec)}</span>
				</span>
				{(trimStartSec > 0 || trimEndSec > 0) && (
					<span>
						Cắt: {formatSec(trimStartSec)} – {formatSec(trimEndSec)}
					</span>
				)}
			</div>
			{workflowVoiceMediaId ? <StudioVoiceRetakeControl mediaId={workflowVoiceMediaId} /> : null}
		</div>
	);
}
