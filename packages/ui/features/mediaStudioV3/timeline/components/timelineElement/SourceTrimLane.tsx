import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useEditor } from "@v3/editor/use-editor";
import type { MediaAsset } from "@v3/media/types";
import type { ElementRef, TimelineElement, TimelineTrack, VideoElement } from "@v3/timeline";
import { buildResizeMembers } from "@v3/timeline/controllers/resize-controller";
import { computeGroupResize, type ResizeSide } from "@v3/timeline/group-resize";
import {
	roundMediaTime,
	roundFrameTicks,
	TICKS_PER_SECOND,
} from "@v3/wasm";
import type { FrameRate } from "opencut-wasm";
import {
	precisionPixelsPerSecond,
} from "@ui/features/mediaStudio/precisionTimeWindow";
import {
	buildVideoSourceSlipPatch,
	resolveVideoSourceTiming,
} from "@v3/timeline/source-timing";
import { formatNumberForDisplay } from "@v3/utils/math";

export const SOURCE_TRIM_LANE_HEIGHT = 28;
const SOURCE_TRIM_EDGE_DWELL_MS = 2_000;

export function getSourceTrimTrackHeight({
	track,
	selectedElements,
	mediaAssets,
}: {
	track: TimelineTrack;
	selectedElements: readonly ElementRef[];
	mediaAssets: readonly MediaAsset[];
}): number {
	if (selectedElements.length !== 1 || selectedElements[0]?.trackId !== track.id) return 0;
	const element = track.elements.find(({ id }) => id === selectedElements[0]?.elementId);
	if (!element || element.type !== "video") return 0;
	const media = mediaAssets.find(({ id }) => id === element.mediaId);
	return shouldShowSourceTrimLane(
		element,
		media?.type === "video" ? media.duration : undefined,
	) ? SOURCE_TRIM_LANE_HEIGHT : 0;
}

export function canStartSourceSlip(button: number): boolean {
	return button === 0 || button === 2;
}

export function shouldShowSourceTrimLane(
	element: TimelineElement,
	mediaDurationSec?: number,
): element is VideoElement {
	if (element.type !== "video") return false;
	if (!element.sourceDuration && !mediaDurationSec) return false;
	const timing = resolveVideoSourceTiming(element, mediaDurationSec);
	return (
		timing.sourceDurationSec > timing.visibleSourceSpanSec + 0.02 ||
		timing.trimStartSec > 0.02 ||
		timing.trimEndSec > 0.02
	);
}

export function SourceTrimLane({
	element,
	trackId,
	pixelsPerSecond,
	mediaDurationSec,
}: {
	element: VideoElement;
	trackId: string;
	pixelsPerSecond: number;
	mediaDurationSec?: number;
}) {
	const editor = useEditor();
	const [activeSide, setActiveSide] = useState<ResizeSide | null>(null);
	const [isPrecisionActive, setIsPrecisionActive] = useState(false);
	const precisionTimerRef = useRef<number | null>(null);
	const suppressContextMenuRef = useRef(false);
	const dragSessionRef = useRef<{
		side: ResizeSide;
		startClientX: number;
		startMembers: ReturnType<typeof buildResizeMembers>;
		initialMember: ReturnType<typeof buildResizeMembers>[number];
		fps: FrameRate;
		rate: number;
		sourceDuration: NonNullable<VideoElement["sourceDuration"]>;
		result: ReturnType<typeof computeGroupResize> | null;
	} | null>(null);
	const slipSessionRef = useRef<{
		pointerId: number | null;
		startClientX: number;
		fps: FrameRate;
		initialTrimStart: VideoElement["trimStart"];
		initialTrimEnd: VideoElement["trimEnd"];
		patch: Partial<VideoElement> | null;
		moved: boolean;
		button: number;
	} | null>(null);

	const timing = useMemo(
		() => resolveVideoSourceTiming(element, mediaDurationSec),
		[element, mediaDurationSec],
	);
	const { sourceDurationSec: sourceSec, trimStartSec, trimEndSec, visibleSourceSpanSec } = timing;
	const rate = element.retime?.rate ?? 1;
	const effectivePixelsPerSecond = isPrecisionActive
		? precisionPixelsPerSecond(pixelsPerSecond, visibleSourceSpanSec)
		: pixelsPerSecond;

	const fullWidthPx = Math.max(8, sourceSec * effectivePixelsPerSecond);
	// Border origin inside lane container is the clip start (x=0), which maps to source time = trimStartSec.
	const offsetLeftPx = -trimStartSec * effectivePixelsPerSecond;
	const windowLeftPx = trimStartSec * effectivePixelsPerSecond;
	// Visible window spans the currently used source time: duration(clip)*rate.
	const windowWidthPx = Math.max(4, visibleSourceSpanSec * effectivePixelsPerSecond);
	const sourceInLabel = formatNumberForDisplay({ value: trimStartSec, fractionDigits: 2 });
	const sourceOutLabel = formatNumberForDisplay({
		value: trimStartSec + visibleSourceSpanSec,
		fractionDigits: 2,
	});
	const sourceRangeLabel = `${sourceInLabel}s → ${sourceOutLabel}s`;

	const commitIfResizeChanged = (session: NonNullable<typeof dragSessionRef.current>) => {
		// computeGroupResize always includes patch.startTime/patch.duration and trim fields for the targeted element.
		const patch = session.result?.updates?.[0]?.patch;
		if (!patch) return;
		const initial = session.initialMember;

		const changed =
			("trimStart" in patch ? patch.trimStart !== initial.trimStart : true) ||
			("trimEnd" in patch ? patch.trimEnd !== initial.trimEnd : true) ||
			("startTime" in patch ? patch.startTime !== initial.startTime : true) ||
			("duration" in patch ? patch.duration !== initial.duration : true);

		if (!changed) return;

		editor.timeline.updateElements({
			updates: (session.result?.updates ?? []).map(({ trackId, elementId, patch }) => ({
				trackId,
				elementId,
				patch: {
					...patch,
					...(elementId === element.id ? { sourceDuration: session.sourceDuration } : {}),
				} as Partial<TimelineElement>,
			})),
		});
	};

	function stopDrag() {
		const session = dragSessionRef.current;
		dragSessionRef.current = null;
		setActiveSide(null);

		document.removeEventListener("mousemove", handleMouseMove);
		document.removeEventListener("mouseup", handleMouseUp);

		// Always clear preview first, then commit only if something changed.
		editor.timeline.discardPreview();
		if (session) commitIfResizeChanged(session);
		setIsPrecisionActive(false);
	}

	function handleMouseUp() {
		stopDrag();
	}

	function handleMouseMove(event: globalThis.MouseEvent) {
		const session = dragSessionRef.current;
		if (!session) return;

		const deltaPx = event.clientX - session.startClientX;
		const deltaSourceSec = deltaPx / effectivePixelsPerSecond;
		// Lane x-axis is in source-time; computeGroupResize expects clip-time delta.
		const deltaClipSec = session.rate === 0 ? 0 : deltaSourceSec / session.rate;

		const deltaTime = roundMediaTime({ time: deltaClipSec * TICKS_PER_SECOND });
		session.result = computeGroupResize({
			members: session.startMembers,
			side: session.side,
			deltaTime,
			fps: session.fps,
		});

		editor.timeline.previewElements({
			updates: (session.result.updates ?? []).map(({ trackId, elementId, patch }) => ({
				trackId,
				elementId,
				updates: patch as Partial<TimelineElement>,
			})),
		});
	}

	const startDrag = (side: ResizeSide, event: ReactMouseEvent) => {
		if (event.button !== 0) return;
		event.stopPropagation();
		event.preventDefault();

		const fps =
			editor.project.getActiveOrNull()?.settings.fps ?? null;
		if (!fps) return;

		const scene = editor.scenes.getActiveScene();
		const elementRef: ElementRef = { trackId: trackId, elementId: element.id };
		const sourcePatch = buildVideoSourceSlipPatch(element, mediaDurationSec, 0);
		const members = buildResizeMembers({ tracks: scene.tracks, selectedElements: [elementRef] })
			.map((member) => member.elementId === element.id ? {
				...member,
				trimStart: sourcePatch.trimStart!,
				trimEnd: sourcePatch.trimEnd!,
				sourceDuration: sourcePatch.sourceDuration,
			} : member);
		if (members.length === 0) return;

		// Discard any previous preview so undo history and visual state stay consistent.
		editor.timeline.discardPreview();

		dragSessionRef.current = {
			side,
			startClientX: event.clientX,
			startMembers: members,
			initialMember: members[0],
			fps,
			rate,
			sourceDuration: sourcePatch.sourceDuration!,
			result: null,
		};
		setActiveSide(side);

		document.addEventListener("mousemove", handleMouseMove);
		document.addEventListener("mouseup", handleMouseUp);
	};

	function stopSlip() {
		const session = slipSessionRef.current;
		slipSessionRef.current = null;
		document.removeEventListener("mousemove", handleSlipMouseMove);
		document.removeEventListener("mouseup", handleSlipMouseUp);
		editor.timeline.discardPreview();
		if (session?.moved && session.patch) {
			editor.timeline.updateElements({
				updates: [{ trackId, elementId: element.id, patch: session.patch }],
			});
			suppressContextMenuRef.current = session.button === 2;
		}
		setIsPrecisionActive(false);
	}

	function updateSlip(clientX: number) {
		const session = slipSessionRef.current;
		if (!session) return;
		const rawTicks = Math.round(
			((clientX - session.startClientX) / effectivePixelsPerSecond) * TICKS_PER_SECOND,
		);
		const deltaSourceSec = roundFrameTicks({ ticks: rawTicks, fps: session.fps }) / TICKS_PER_SECOND;
		const patch = buildVideoSourceSlipPatch(element, mediaDurationSec, deltaSourceSec);
		session.patch = patch;
		session.moved = patch.trimStart !== session.initialTrimStart || patch.trimEnd !== session.initialTrimEnd;
		editor.timeline.previewElements({
			updates: [{ trackId, elementId: element.id, updates: patch }],
		});
	}

	function handleSlipPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
		const session = slipSessionRef.current;
		if (!session || session.pointerId !== event.pointerId) return;
		updateSlip(event.clientX);
	}

	function handleSlipMouseMove(event: globalThis.MouseEvent) {
		if (slipSessionRef.current?.pointerId !== null) return;
		updateSlip(event.clientX);
	}

	function handleSlipMouseUp() {
		if (slipSessionRef.current?.pointerId !== null) return;
		stopSlip();
	}

	const beginSlip = ({
		button,
		clientX,
		pointerId,
	}: {
		button: number;
		clientX: number;
		pointerId: number | null;
	}) => {
		if (!canStartSourceSlip(button) || slipSessionRef.current) return false;
		const fps = editor.project.getActiveOrNull()?.settings.fps ?? null;
		if (!fps) return false;
		editor.timeline.discardPreview();
		const initial = buildVideoSourceSlipPatch(element, mediaDurationSec, 0);
		slipSessionRef.current = {
			pointerId,
			startClientX: clientX,
			fps,
			initialTrimStart: initial.trimStart!,
			initialTrimEnd: initial.trimEnd!,
			patch: null,
			moved: false,
			button,
		};
		return true;
	};

	const startSlip = (event: ReactPointerEvent<HTMLDivElement>) => {
		if (!beginSlip({ button: event.button, clientX: event.clientX, pointerId: event.pointerId })) return;
		event.preventDefault();
		event.stopPropagation();
		event.currentTarget.setPointerCapture?.(event.pointerId);
	};

	const startMouseSlip = (event: ReactMouseEvent<HTMLDivElement>) => {
		if (slipSessionRef.current) {
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		if (!beginSlip({ button: event.button, clientX: event.clientX, pointerId: null })) return;
		event.preventDefault();
		event.stopPropagation();
		document.addEventListener("mousemove", handleSlipMouseMove);
		document.addEventListener("mouseup", handleSlipMouseUp);
	};

	const finishSlip = (event: ReactPointerEvent<HTMLDivElement>) => {
		if (slipSessionRef.current?.pointerId !== event.pointerId) return;
		if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
			event.currentTarget.releasePointerCapture?.(event.pointerId);
		}
		stopSlip();
	};

	const schedulePrecision = () => {
		if (isPrecisionActive || dragSessionRef.current || slipSessionRef.current) return;
		if (precisionTimerRef.current !== null) return;
		precisionTimerRef.current = window.setTimeout(() => {
			if (dragSessionRef.current || slipSessionRef.current) {
				precisionTimerRef.current = null;
				return;
			}
			setIsPrecisionActive(true);
			precisionTimerRef.current = null;
		}, SOURCE_TRIM_EDGE_DWELL_MS);
	};

	const closePrecision = () => {
		if (precisionTimerRef.current !== null) window.clearTimeout(precisionTimerRef.current);
		precisionTimerRef.current = null;
		if (!dragSessionRef.current && !slipSessionRef.current) setIsPrecisionActive(false);
	};

	useEffect(() => () => {
		if (precisionTimerRef.current !== null) window.clearTimeout(precisionTimerRef.current);
		document.removeEventListener("mousemove", handleMouseMove);
		document.removeEventListener("mouseup", handleMouseUp);
		document.removeEventListener("mousemove", handleSlipMouseMove);
		document.removeEventListener("mouseup", handleSlipMouseUp);
		if (dragSessionRef.current || slipSessionRef.current) editor.timeline.discardPreview();
	}, [editor]);

	return (
		<div
			className="relative z-20 w-full overflow-visible select-none"
			style={{ height: SOURCE_TRIM_LANE_HEIGHT }}
			onMouseDown={(event) => event.stopPropagation()}
			onContextMenu={(event) => {
				if (!suppressContextMenuRef.current) return;
				suppressContextMenuRef.current = false;
				event.preventDefault();
				event.stopPropagation();
			}}
			data-source-trim-lane
			data-source-duration-sec={sourceSec}
			data-source-in-sec={trimStartSec}
			data-source-out-sec={trimStartSec + visibleSourceSpanSec}
			data-precision={isPrecisionActive ? "true" : undefined}
		>
			<div
				className="absolute top-0 h-full rounded-sm border border-dashed border-muted-foreground/35 bg-muted/25"
				style={{
					left: offsetLeftPx,
					width: fullWidthPx,
				}}
				title="Toàn bộ source"
			>
				<div
					className="absolute top-0 flex h-full touch-none cursor-grab items-center justify-center rounded-sm bg-[var(--kb-bamboo)]/28 ring-1 ring-[var(--kb-bamboo)]/70 active:cursor-grabbing"
					style={{
						left: windowLeftPx,
						width: windowWidthPx,
					}}
					onPointerDown={startSlip}
					onMouseDown={startMouseSlip}
					onPointerMove={handleSlipPointerMove}
					onPointerUp={finishSlip}
					onPointerCancel={finishSlip}
					data-source-slip-window
					aria-label={`Kéo để đổi đoạn source, giữ nguyên thời lượng clip. In ${sourceInLabel} giây, Out ${sourceOutLabel} giây.`}
					title="Kéo giữa để đổi đoạn source, giữ nguyên thời lượng clip"
				>
					<span
						className="pointer-events-none max-w-[calc(100%-56px)] truncate px-1 text-kb-2xs font-medium text-foreground"
						data-source-range-label
					>
						{sourceRangeLabel}
					</span>
				</div>

				{/* Handles: nằm đúng mép cửa sổ đang dùng (in/out). */}
				<button
					type="button"
					tabIndex={-1}
					aria-label="Đổi điểm vào source"
					onMouseDown={(e) => startDrag("left", e)}
					onMouseEnter={schedulePrecision}
					onMouseLeave={closePrecision}
					className="absolute -top-1.5 z-30 inline-flex h-[34px] w-7 cursor-w-resize items-start justify-center rounded-sm border-2 border-[var(--kb-bamboo)] bg-background pt-1 text-[9px] font-bold leading-none text-[var(--kb-bamboo)] shadow-sm hover:bg-[var(--kb-bamboo)] hover:text-primary-foreground data-[active=true]:bg-[var(--kb-bamboo)] data-[active=true]:text-primary-foreground"
					style={{ left: windowLeftPx }}
					title="Đứng 2 giây để phóng chính xác; kéo để đổi điểm vào"
					data-source-handle="in"
					data-active={activeSide === "left"}
				>
					IN
				</button>
				<button
					type="button"
					tabIndex={-1}
					aria-label="Đổi điểm ra source"
					onMouseDown={(e) => startDrag("right", e)}
					onMouseEnter={schedulePrecision}
					onMouseLeave={closePrecision}
					className="absolute -top-1.5 z-30 inline-flex h-[34px] w-7 cursor-e-resize items-start justify-center rounded-sm border-2 border-[var(--kb-bamboo)] bg-background pt-1 text-[9px] font-bold leading-none text-[var(--kb-bamboo)] shadow-sm hover:bg-[var(--kb-bamboo)] hover:text-primary-foreground data-[active=true]:bg-[var(--kb-bamboo)] data-[active=true]:text-primary-foreground"
					style={{ left: windowLeftPx + windowWidthPx, transform: "translateX(-100%)" }}
					title="Đứng 2 giây để phóng chính xác; kéo để đổi điểm ra"
					data-source-handle="out"
					data-active={activeSide === "right"}
				>
					OUT
				</button>

			</div>
			{activeSide && (
				<div className="pointer-events-none absolute inset-0" />
			)}
		</div>
	);
}
