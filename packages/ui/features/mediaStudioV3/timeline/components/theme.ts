import type { TrackType } from "@v3/timeline";

export const TIMELINE_AUDIO_WAVEFORM_COLOR = "rgba(255, 255, 255, 0.7)";

// Hex màu loại track: SSOT tại styles/studio-tokens.css (--studio-track-*).
// Tham chiếu qua var() để đổi 1 chỗ lan toàn timeline.
export const TIMELINE_TRACK_THEME: Record<
	TrackType,
	{
		elementClassName: string;
		waveformColor?: string;
	}
> = {
	video: { elementClassName: "transparent" },
	text: { elementClassName: "bg-[var(--studio-track-text,#5DBAA0)]" },
	audio: {
		elementClassName: "studio-timeline-audio-clip",
		waveformColor: TIMELINE_AUDIO_WAVEFORM_COLOR,
	},
	graphic: { elementClassName: "bg-[var(--studio-track-graphic,#BA5D7A)]" },
	effect: { elementClassName: "bg-[var(--studio-track-effect,#5d93ba)]" },
} as const;

export const SELECTED_TRACK_ROW_CLASS = "bg-accent";
export const DEFAULT_TIMELINE_BOOKMARK_COLOR = "#009dff";

export function getTimelineElementClassName({
	type,
}: {
	type: TrackType;
}): string {
	return TIMELINE_TRACK_THEME[type].elementClassName.trim();
}

/** Voice / BGM / short — accent khác trên timeline. */
export function getTimelineAudioAccentClass(name?: string | null): string {
	const n = String(name || "").toLowerCase();
	if (/bgm|music|nhạc|beat/.test(n)) return "studio-timeline-audio-clip--bgm";
	if (/voice|giọng|short\s*\d|s\d|voc/.test(n)) {
		return "studio-timeline-audio-clip--voice";
	}
	return "studio-timeline-audio-clip--default";
}
