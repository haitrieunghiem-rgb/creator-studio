import type { MediaAsset, MediaType } from "@v3/media/types";

export const SUPPORTS_AUDIO: readonly MediaType[] = ["audio", "video"];

export function mediaSupportsAudio({
	media,
}: {
	media: MediaAsset | null | undefined;
}): boolean {
	if (!media) return false;
	return SUPPORTS_AUDIO.includes(media.type);
}

export const getMediaTypeFromFile = ({
	file,
}: {
	file: File;
}): MediaType | null => {
	const { type, name } = file;

	if (type.startsWith("image/")) {
		return "image";
	}
	if (type.startsWith("video/")) {
		return "video";
	}
	if (type.startsWith("audio/")) {
		return "audio";
	}
	// MIME type sometimes absent for drag-drop on Windows — fall back to ext.
	const lower = name.toLowerCase();
	if (/\.(psd|png|jpe?g|gif|webp|bmp|svg|avif|tiff?)$/.test(lower)) {
		return "image";
	}
	if (/\.(mp4|mov|webm|mkv|avi|m4v)$/.test(lower)) {
		return "video";
	}
	if (/\.(mp3|wav|flac|ogg|m4a|aac)$/.test(lower)) {
		return "audio";
	}

	return null;
};
