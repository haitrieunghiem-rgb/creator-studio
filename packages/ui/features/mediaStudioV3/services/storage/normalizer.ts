/**
 * Pure normalization helpers for storage load/save.
 */
import type { Bookmark, SceneTracks } from "@v3/timeline";
import { roundMediaTime } from "@v3/wasm";
import type { FrameRate } from "opencut-wasm";
import { DEFAULT_FPS } from "@v3/fps/defaults";
import { floatToFrameRate } from "@v3/fps/utils";

/** Auto Edit EDL cũ lưu fps: 30 (number) — WASM cần { numerator, denominator }. */
export function normalizeProjectFps(fps: unknown): FrameRate {
	if (
		fps &&
		typeof fps === "object" &&
		"numerator" in fps &&
		"denominator" in fps &&
		typeof (fps as FrameRate).numerator === "number" &&
		typeof (fps as FrameRate).denominator === "number"
	) {
		return fps as FrameRate;
	}
	if (typeof fps === "number" && Number.isFinite(fps) && fps > 0) {
		return floatToFrameRate(fps);
	}
	return DEFAULT_FPS;
}

export function normalizeBookmarks({ raw }: { raw: unknown }): Bookmark[] {
	if (!Array.isArray(raw)) return [];
	return raw
		.map((item): Bookmark | null => {
			if (typeof item === "number") {
				return { time: roundMediaTime({ time: item }) };
			}
			const obj = item as Record<string, unknown>;
			if (
				typeof obj !== "object" ||
				obj === null ||
				typeof obj.time !== "number"
			) {
				return null;
			}
			return {
				time: roundMediaTime({ time: obj.time }),
				...(typeof obj.note === "string" && { note: obj.note }),
				...(typeof obj.color === "string" && { color: obj.color }),
				...(typeof obj.duration === "number" && {
					duration: roundMediaTime({ time: obj.duration }),
				}),
			};
		})
		.filter((b): b is Bookmark => b !== null);
}

export function stripAudioBuffers({ tracks }: { tracks: SceneTracks }): SceneTracks {
	return {
		...tracks,
		audio: tracks.audio.map((track) => ({
			...track,
			elements: track.elements.map((element) => {
				const { buffer: _buffer, ...rest } = element;
				return rest;
			}),
		})),
	};
}
