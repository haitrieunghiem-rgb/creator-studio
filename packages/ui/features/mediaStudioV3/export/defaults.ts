import type { ExportOptions } from "./index";

export const DEFAULT_EXPORT_OPTIONS = {
	format: "mp4",
	// very_high giữ chi tiết tốt hơn cho cảnh chuyển động nhanh ở 1080×1920.
	quality: "very_high",
	includeAudio: true,
} satisfies ExportOptions;
