/**
 * MixerView — mini audio mixer: mute + volume (dB) per track.
 * Volume áp cho mọi clip audio/video trên track (fader track-level).
 */
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { PanelView } from "@v3/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@v3/editor/use-editor";
import {
	canElementHaveAudio,
	canTrackHaveAudio,
	type AudioElement,
	type VideoElement,
	type TimelineTrack,
	type TScene,
} from "@v3/timeline";
import { getDbFromLinePos, getLinePosFromDb } from "@v3/timeline/audio-display";
import {
	getElementVolume,
	hasAnimatedVolume,
} from "@v3/timeline/audio-state";
import { Volume2 } from "@ui/icons/lucide";
import { cn } from "@v3/utils/ui";
import {
	formatNumberForDisplay,
	getFractionDigitsForStep,
	isNearlyEqual,
} from "@v3/utils/math";

const VOLUME_STEP = 0.1;
const VOLUME_FRACTION_DIGITS = getFractionDigitsForStep({ step: VOLUME_STEP });

/** Mute icon inline — lucide selective export không có VolumeOff. */
function VolumeOffIcon({ className }: { className?: string }) {
	return (
		<svg
			className={className}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d="M11 5L6 9H2v6h4l5 4z" />
			<line x1="23" y1="9" x2="17" y2="15" />
			<line x1="17" y1="9" x2="23" y2="15" />
		</svg>
	);
}

type AudioCapable = AudioElement | VideoElement;

function getTrackAudioElements(track: TimelineTrack): AudioCapable[] {
	return (track.elements ?? []).filter((el): el is AudioCapable =>
		canElementHaveAudio(el),
	);
}

function getTrackVolumeSummary(elements: AudioCapable[]): {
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

function findTrackById(scene: TScene, trackId: string): TimelineTrack | null {
	const all = [
		scene.tracks.main,
		...(scene.tracks.overlay ?? []),
		...(scene.tracks.audio ?? []),
	];
	return all.find((t) => t.id === trackId) ?? null;
}

function TrackMixerRow({ trackId }: { trackId: string }) {
	const { t } = useTranslation();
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
			const nextDb = getDbFromLinePos({ percent });
			applyVolumePreview(nextDb);
		},
		[applyVolumePreview],
	);

	const onSliderPointerDown = useCallback(() => {
		startDbRef.current = summary.db;
		lastDbRef.current = summary.db;
		hasChangedRef.current = false;
		setIsDragging(true);
	}, [summary.db]);

	const onSliderPointerUp = useCallback(() => {
		finishDrag(true);
	}, [finishDrag]);

	const volumeLabel = `${formatNumberForDisplay({
		value: summary.db,
		fractionDigits: VOLUME_FRACTION_DIGITS,
	})} dB${summary.mixed ? ` · ${t("studio.mixer.mixed")}` : ""}`;

	if (!track || audioElements.length === 0) {
		return null;
	}

	const isMuted = "muted" in track ? track.muted : false;
	const elementCount = track.elements?.length ?? 0;
	const sliderPercent = getLinePosFromDb({ db: summary.db });

	return (
		<div
			className={cn(
				"rounded-md border border-border bg-card px-2 py-1.5",
				isMuted && "opacity-60",
			)}
		>
			<div className="flex items-center gap-2">
				<button
					type="button"
					onClick={() => editor.timeline.toggleTrackMute({ trackId: track.id })}
					className={cn(
						"grid size-8 shrink-0 place-items-center rounded-md transition-colors",
						"bg-secondary hover:bg-accent",
						isMuted ? "text-rose-400" : "text-emerald-400",
					)}
					title={
						isMuted ? t("studio.mixer.unmute") : t("studio.mixer.mute")
					}
					aria-label={
						isMuted
							? t("studio.mixer.unmuteTrack")
							: t("studio.mixer.muteTrack")
					}
				>
					{isMuted ? <VolumeOffIcon className="size-4" /> : <Volume2 className="size-4" />}
				</button>
				<div className="min-w-0 flex-1">
					<div className="truncate text-kb-xs font-medium text-foreground">
						{track.name ||
							t("studio.mixer.trackFallback", {
								id: track.id.slice(-4),
							})}
					</div>
					<div className="text-kb-2xs text-muted-foreground">
						{t("studio.mixer.trackSummary", {
							count: elementCount,
							volume: volumeLabel,
						})}
					</div>
				</div>
			</div>
			<div className="mt-1.5 flex items-center gap-2 pl-10">
				<input
					type="range"
					min={0}
					max={100}
					step={0.5}
					value={sliderPercent}
					disabled={isMuted}
					onPointerDown={onSliderPointerDown}
					onPointerUp={onSliderPointerUp}
					onPointerCancel={() => finishDrag(false)}
					onInput={onSliderInput}
					className={cn(
						"h-1.5 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-40",
						isDragging && "opacity-90",
					)}
					aria-label={t("studio.mixer.trackVolume", {
						name: track.name || track.id,
					})}
				/>
			</div>
			{summary.hasKeyframes && (
				<p className="mt-1 pl-10 text-kb-2xs text-caution/90">
					{t("studio.mixer.keyframeWarning")}
				</p>
			)}
		</div>
	);
}

export function MixerView() {
	const { t } = useTranslation();
	const scene = useEditor((e) => e.scenes.getActiveSceneOrNull());

	if (!scene) {
		return (
			<PanelView hideHeader>
				<p className="py-6 text-center text-kb-xs text-muted-foreground">
					{t("studio.mixer.noScene")}
				</p>
			</PanelView>
		);
	}

	const allTracks = [
		scene.tracks.main,
		...(scene.tracks.overlay ?? []),
		...(scene.tracks.audio ?? []),
	];
	const audibleTracks = allTracks.filter((t) => canTrackHaveAudio(t));
	const tracksWithAudio = audibleTracks.filter(
		(t) => getTrackAudioElements(t).length > 0,
	);

	if (tracksWithAudio.length === 0) {
		return (
			<PanelView hideHeader>
				<p className="py-6 text-center text-kb-xs text-muted-foreground">
					{t("studio.mixer.noAudioClips")}
				</p>
			</PanelView>
		);
	}

	return (
		<PanelView hideHeader>
			<div className="space-y-1.5">
				{tracksWithAudio.map((track) => (
					<TrackMixerRow key={track.id} trackId={track.id} />
				))}
			</div>
		</PanelView>
	);
}
