import type { ComponentProps, FormEvent, PointerEvent } from "react";
import { Volume2 } from "@ui/icons/lucide";
import { cn } from "@v3/utils/ui";
import {
	ContextMenuLabel,
	ContextMenuSeparator,
} from "@v3/components/ui/context-menu";
import {
	formatNumberForDisplay,
	getFractionDigitsForStep,
} from "@v3/utils/math";
import { useTrackVolumeSlider, useElementVolumeSlider } from "../track-audio-volume";

const VOLUME_STEP = 0.1;
const VOLUME_FRACTION_DIGITS = getFractionDigitsForStep({ step: VOLUME_STEP });

function VolumeSliderBlock({
	label,
	db,
	mixed,
	hasKeyframes,
	isMuted,
	isDragging,
	sliderPercent,
	disabled,
	onSliderInput,
	onSliderPointerDown,
	onSliderPointerUp,
	onSliderPointerCancel,
}: {
	label: string;
	db: number;
	mixed: boolean;
	hasKeyframes: boolean;
	isMuted?: boolean;
	isDragging: boolean;
	sliderPercent: number;
	disabled?: boolean;
	onSliderInput: ComponentProps<"input">["onInput"];
	onSliderPointerDown: (e: PointerEvent) => void;
	onSliderPointerUp: (e: PointerEvent) => void;
	onSliderPointerCancel: () => void;
}) {
	const volumeLabel = `${formatNumberForDisplay({
		value: db,
		fractionDigits: VOLUME_FRACTION_DIGITS,
	})} dB${mixed ? " · hỗn hợp" : ""}`;

	return (
		<div
			className="px-2 py-2"
			onPointerDown={(e) => e.stopPropagation()}
			onClick={(e) => e.stopPropagation()}
		>
			<div className="mb-1.5 flex items-center gap-2 text-kb-2xs text-muted-foreground">
				<Volume2 className="size-3.5 shrink-0" aria-hidden />
				<span className="min-w-0 flex-1 truncate">{label}</span>
				<span className="tabular-nums">{volumeLabel}</span>
			</div>
			<input
				type="range"
				min={0}
				max={100}
				step={0.5}
				value={sliderPercent}
				disabled={disabled}
				onInput={onSliderInput}
				onPointerDown={onSliderPointerDown}
				onPointerUp={onSliderPointerUp}
				onPointerCancel={onSliderPointerCancel}
				className={cn(
					"studio-track-volume-slider h-1.5 w-full cursor-pointer accent-primary",
					disabled && "cursor-not-allowed opacity-40",
					isDragging && "opacity-90",
				)}
				aria-label={`Âm lượng — ${label}`}
			/>
			{hasKeyframes ? (
				<p className="mt-1 text-kb-2xs leading-snug text-caution/90">
					Clip có keyframe volume — slider đổi mức gốc.
				</p>
			) : null}
		</div>
	);
}

export function TrackVolumeContextMenuSection({ trackId }: { trackId: string }) {
	const v = useTrackVolumeSlider(trackId);
	if (!v.track || v.audioElements.length === 0) return null;

	return (
		<>
			<ContextMenuLabel className="text-kb-2xs">Âm lượng track</ContextMenuLabel>
			<VolumeSliderBlock
				label={v.track.name || "Audio"}
				db={v.summary.db}
				mixed={v.summary.mixed}
				hasKeyframes={v.summary.hasKeyframes}
				isMuted={v.isMuted}
				isDragging={v.isDragging}
				sliderPercent={v.sliderPercent}
				disabled={v.isMuted}
				onSliderInput={v.onSliderInput}
				onSliderPointerDown={v.onSliderPointerDown}
				onSliderPointerUp={v.onSliderPointerUp}
				onSliderPointerCancel={v.onSliderPointerCancel}
			/>
			<ContextMenuSeparator />
		</>
	);
}

export function ElementVolumeContextMenuSection({
	trackId,
	elementId,
	clipName,
}: {
	trackId: string;
	elementId: string;
	clipName: string;
}) {
	const v = useElementVolumeSlider({ trackId, elementId });
	if (!v.element) return null;

	return (
		<>
			<ContextMenuLabel className="text-kb-2xs">Âm lượng file âm thanh</ContextMenuLabel>
			<VolumeSliderBlock
				label={clipName}
				db={v.db}
				mixed={false}
				hasKeyframes={v.hasKeyframes}
				isDragging={v.isDragging}
				sliderPercent={v.sliderPercent}
				onSliderInput={v.onSliderInput}
				onSliderPointerDown={v.onSliderPointerDown}
				onSliderPointerUp={v.onSliderPointerUp}
				onSliderPointerCancel={v.onSliderPointerCancel}
			/>
			<ContextMenuSeparator />
		</>
	);
}
