import { useContext, useMemo } from "react";
import { useEditor } from "@v3/editor/use-editor";
import { AudioWaveform, WAVEFORM_GAIN_SAMPLE_COUNT } from "../audio-waveform";
import { AudioVolumeLine } from "../audio-volume-line";
import { buildWaveformSourceKey } from "@v3/media/waveform-summary";
import { buildWaveformGainSamples } from "@v3/timeline/audio-state";
import { TICKS_PER_SECOND } from "@v3/wasm";
import { TIMELINE_TRACK_THEME } from "../theme";
import { cn } from "@v3/utils/ui";
import { Mic, Music2 } from "@ui/icons/lucide";
import type { ReactNode } from "react";
import type { AudioElement } from "@v3/timeline";
import { PixelsPerSecondContext } from "./PixelsPerSecondContext";
import { MediaElementHeader } from "./MediaElementHeader";

function getAudioTimelineLeading(name?: string | null): ReactNode {
	const n = String(name || "").toLowerCase();
	const iconClass = "size-3.5 shrink-0 text-white/95";
	if (/bgm|music|nhạc|beat/.test(n)) {
		return <Music2 className={iconClass} strokeWidth={2} aria-hidden />;
	}
	if (/voice|giọng|short\s*\d|s\d|voc/.test(n)) {
		return <Mic className={iconClass} strokeWidth={2} aria-hidden />;
	}
	return <Music2 className={cn(iconClass, "opacity-70")} strokeWidth={2} aria-hidden />;
}

export function AudioElementContent({
	element,
	trackId,
}: {
	element: AudioElement;
	trackId: string;
}) {
	const pixelsPerSecond = useContext(PixelsPerSecondContext);
	if (pixelsPerSecond === null) {
		throw new Error(
			"AudioElementContent must be rendered inside PixelsPerSecondContext.Provider",
		);
	}
	const mediaAssets = useEditor((e) => e.media.getAssets());
	const mediaAsset =
		element.sourceType === "upload"
			? (mediaAssets.find((asset) => asset.id === element.mediaId) ?? null)
			: null;

	const audioBuffer =
		element.sourceType === "library" ? element.buffer : undefined;
	const audioUrl =
		element.sourceType === "library" ? element.sourceUrl : mediaAsset?.url;
	const sourceFile =
		element.sourceType === "upload" ? mediaAsset?.file : undefined;
	const sourceKey =
		element.sourceType === "upload"
			? buildWaveformSourceKey({ kind: "media", id: element.mediaId })
			: buildWaveformSourceKey({ kind: "library", id: element.sourceUrl });
	const mediaLabel = mediaAsset?.name ?? element.name;
	const audioLeading = getAudioTimelineLeading(mediaLabel);
	const gainSamples = useMemo(
		() =>
			buildWaveformGainSamples({
				element,
				count: WAVEFORM_GAIN_SAMPLE_COUNT,
			}),
		[element],
	);
	if (audioBuffer || audioUrl || sourceFile) {
		return (
			<div className="group/audio relative size-full">
				<MediaElementHeader
					name={mediaLabel}
					leading={audioLeading}
					hasFade={false}
				/>
				<div className="absolute inset-0 overflow-hidden">
					<AudioWaveform
						sourceKey={sourceKey}
						sourceFile={sourceFile}
						audioBuffer={audioBuffer}
						audioUrl={audioUrl}
						gainSamples={gainSamples}
						pixelsPerSecond={pixelsPerSecond}
						clipDurationSec={element.duration / TICKS_PER_SECOND}
						retime={element.retime}
						sourceStartSec={element.trimStart / TICKS_PER_SECOND}
						color={TIMELINE_TRACK_THEME.audio.waveformColor}
					/>
					<AudioVolumeLine element={element} trackId={trackId} />
				</div>
			</div>
		);
	}

	// Không có source (clip voice/TTS chưa render, asset chưa nạp…) → KHÔNG để clip
	// thành "dải một màu". Vẫn dựng header + vân-sóng giả.
	return (
		<div className="group/audio relative size-full">
			<MediaElementHeader name={element.name} leading={audioLeading} hasFade={false} />
			<div className="absolute inset-0 overflow-hidden">
				<div className="studio-waveform-fallback" aria-hidden />
			</div>
			<AudioVolumeLine element={element} trackId={trackId} />
		</div>
	);
}
