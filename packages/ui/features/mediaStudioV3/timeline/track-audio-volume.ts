import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { useEditor } from "@v3/editor/use-editor";
import {
	canElementHaveAudio,
	type AudioElement,
	type TimelineTrack,
	type VideoElement,
	type TScene,
} from "@v3/timeline";
import { getDbFromLinePos, getLinePosFromDb } from "@v3/timeline/audio-display";
import {
	getElementVolume,
	hasAnimatedVolume,
} from "@v3/timeline/audio-state";
import { isNearlyEqual } from "@v3/utils/math";

export type AudioCapable = AudioElement | VideoElement;

export function getTrackAudioElements(track: TimelineTrack): AudioCapable[] {
	return (track.elements ?? []).filter((el): el is AudioCapable =>
		canElementHaveAudio(el),
	);
}

export function getTrackVolumeSummary(elements: AudioCapable[]): {
	db: number;
	mixed: boolean;
	hasKeyframes: boolean;
} {
	if (elements.length === 0) {
		return { db: 0, mixed: false, hasKeyframes: false };
	}
	const volumes = elements.map((el) => getElementVolume({ element: el }));
	const mixed = volumes.some(
		(v) => !isNearlyEqual({ leftValue: v, rightValue: volumes[0] }),
	);
	const db = mixed
		? volumes.reduce((a, b) => a + b, 0) / volumes.length
		: volumes[0];
	const hasKeyframes = elements.some((el) => hasAnimatedVolume({ element: el }));
	return { db, mixed, hasKeyframes };
}

export function findTrackById(scene: TScene, trackId: string): TimelineTrack | null {
	const all = [
		scene.tracks.main,
		...(scene.tracks.overlay ?? []),
		...(scene.tracks.audio ?? []),
	];
	return all.find((t) => t.id === trackId) ?? null;
}

/** Fader dB cho mọi clip audio trên track (preview + commit). */
export function useTrackVolumeSlider(trackId: string) {
	const editor = useEditor();
	const track = useEditor((e) => {
		const scene = e.scenes.getActiveSceneOrNull();
		if (!scene) return null;
		return findTrackById(scene, trackId);
	});
	const audioElements = useMemo(
		() => (track ? getTrackAudioElements(track) : []),
		[track],
	);
	const summary = useMemo(
		() => getTrackVolumeSummary(audioElements),
		[audioElements],
	);

	const startDbRef = useRef(summary.db);
	const lastDbRef = useRef(summary.db);
	const hasChangedRef = useRef(false);
	const [isDragging, setIsDragging] = useState(false);

	const applyVolumePreview = useCallback(
		(nextDb: number) => {
			if (audioElements.length === 0) return;
			if (isNearlyEqual({ leftValue: nextDb, rightValue: lastDbRef.current })) {
				return;
			}
			editor.timeline.previewElements({
				updates: audioElements.map((el) => ({
					trackId,
					elementId: el.id,
					updates: { params: { volume: nextDb } },
				})),
			});
			lastDbRef.current = nextDb;
			hasChangedRef.current = !isNearlyEqual({
				leftValue: startDbRef.current,
				rightValue: nextDb,
			});
		},
		[audioElements, editor, trackId],
	);

	const finishDrag = useCallback(
		(shouldCommit: boolean) => {
			setIsDragging(false);
			if (shouldCommit && hasChangedRef.current) {
				editor.timeline.commitPreview();
			} else {
				editor.timeline.discardPreview();
			}
			hasChangedRef.current = false;
			startDbRef.current = lastDbRef.current;
		},
		[editor],
	);

	const onSliderInput = useCallback(
		(e: FormEvent<HTMLInputElement>) => {
			const percent = Number(e.currentTarget.value);
			applyVolumePreview(getDbFromLinePos({ percent }));
		},
		[applyVolumePreview],
	);

	const onSliderPointerDown = useCallback(
		(e: React.PointerEvent) => {
			e.stopPropagation();
			startDbRef.current = summary.db;
			lastDbRef.current = summary.db;
			hasChangedRef.current = false;
			setIsDragging(true);
		},
		[summary.db],
	);

	const onSliderPointerUp = useCallback(
		(e: React.PointerEvent) => {
			e.stopPropagation();
			finishDrag(true);
		},
		[finishDrag],
	);

	const isMuted = Boolean(track && "muted" in track && track.muted);
	const sliderPercent = getLinePosFromDb({ db: summary.db });

	return {
		track,
		audioElements,
		summary,
		isMuted,
		isDragging,
		sliderPercent,
		onSliderInput,
		onSliderPointerDown,
		onSliderPointerUp,
		onSliderPointerCancel: () => finishDrag(false),
	};
}

export function useElementVolumeSlider({
	trackId,
	elementId,
}: {
	trackId: string;
	elementId: string;
}) {
	const editor = useEditor();
	const element = useEditor((e) => {
		const scene = e.scenes.getActiveSceneOrNull();
		if (!scene) return null;
		const track = findTrackById(scene, trackId);
		if (!track) return null;
		const el = track.elements.find((x) => x.id === elementId);
		return el && canElementHaveAudio(el) ? el : null;
	}) as AudioCapable | null;

	const db = element ? getElementVolume({ element }) : 0;
	const startDbRef = useRef(db);
	const lastDbRef = useRef(db);
	const hasChangedRef = useRef(false);
	const [isDragging, setIsDragging] = useState(false);

	const applyPreview = useCallback(
		(nextDb: number) => {
			if (!element) return;
			if (isNearlyEqual({ leftValue: nextDb, rightValue: lastDbRef.current })) {
				return;
			}
			editor.timeline.previewElements({
				updates: [
					{
						trackId,
						elementId,
						updates: { params: { volume: nextDb } },
					},
				],
			});
			lastDbRef.current = nextDb;
			hasChangedRef.current = !isNearlyEqual({
				leftValue: startDbRef.current,
				rightValue: nextDb,
			});
		},
		[editor, element, elementId, trackId],
	);

	const finishDrag = useCallback(
		(shouldCommit: boolean) => {
			setIsDragging(false);
			if (shouldCommit && hasChangedRef.current) {
				editor.timeline.commitPreview();
			} else {
				editor.timeline.discardPreview();
			}
			hasChangedRef.current = false;
			startDbRef.current = lastDbRef.current;
		},
		[editor],
	);

	return {
		element,
		db,
		hasKeyframes: element ? hasAnimatedVolume({ element }) : false,
		sliderPercent: getLinePosFromDb({ db }),
		isDragging,
		onSliderInput: (e: FormEvent<HTMLInputElement>) => {
			applyPreview(getDbFromLinePos({ percent: Number(e.currentTarget.value) }));
		},
		onSliderPointerDown: (e: React.PointerEvent) => {
			e.stopPropagation();
			startDbRef.current = db;
			lastDbRef.current = db;
			hasChangedRef.current = false;
			setIsDragging(true);
		},
		onSliderPointerUp: (e: React.PointerEvent) => {
			e.stopPropagation();
			finishDrag(true);
		},
		onSliderPointerCancel: () => finishDrag(false),
	};
}
