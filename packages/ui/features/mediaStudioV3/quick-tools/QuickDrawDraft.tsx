import { usePreviewViewport } from "@v3/preview/components/preview-viewport";
import type { QuickDrawDraft as Draft } from "./use-quick-tool-draw";

export function QuickDrawDraft({ draft }: { draft: Draft | null }) {
	const viewport = usePreviewViewport();
	if (!draft) return null;
	const start = viewport.canvasToOverlay({ canvasX: draft.start.x, canvasY: draft.start.y });
	const end = viewport.canvasToOverlay({ canvasX: draft.end.x, canvasY: draft.end.y });
	if (draft.tool === "paint-brush" || draft.tool === "paint-eraser" || draft.tool === "clone-stamp" || draft.tool === "healing-brush" || draft.tool === "lasso-mask") {
		const points = draft.points
			.map((point) => viewport.canvasToOverlay({ canvasX: point.x, canvasY: point.y }))
			.map((point) => `${point.x},${point.y}`)
			.join(" ");
		return (
			<svg className="pointer-events-none absolute inset-0 z-20 size-full overflow-visible" aria-hidden="true">
				<polyline
					points={points}
					fill="none"
					stroke={draft.tool === "paint-eraser" ? "white" : draft.tool === "lasso-mask" ? "#38bdf8" : draft.tool === "clone-stamp" ? "#a78bfa" : draft.tool === "healing-brush" ? "#22c55e" : "#ef4444"}
					strokeWidth={draft.tool === "paint-brush" ? 3 : 2}
					strokeDasharray={draft.tool === "paint-brush" || draft.tool === "healing-brush" ? undefined : "5 4"}
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			</svg>
		);
	}
	if (draft.tool === "arrow" || draft.tool === "underline" || draft.tool === "motion-path") {
		const length = Math.hypot(end.x - start.x, end.y - start.y);
		const angle = Math.atan2(end.y - start.y, end.x - start.x) * 180 / Math.PI;
		const isArrow = draft.tool === "arrow";
		const isMotion = draft.tool === "motion-path";
		return (
			<div
				className={`pointer-events-none absolute z-20 origin-left ${isMotion ? "h-0.5 border-t-2 border-dashed border-sky-400" : isArrow ? "h-0.5 bg-red-500" : "h-1 bg-yellow-400"}`}
				style={{ left: start.x, top: start.y, width: length, transform: `rotate(${angle}deg)` }}
			>
				{isArrow || isMotion ? (
					<span className={`absolute -right-1 -top-1.5 size-0 border-y-[7px] border-l-[12px] border-y-transparent ${isMotion ? "border-l-sky-400" : "border-l-red-500"}`} />
				) : null}
			</div>
		);
	}
	const topLeft = viewport.canvasToOverlay({ canvasX: draft.bounds.x, canvasY: draft.bounds.y });
	const bottomRight = viewport.canvasToOverlay({
		canvasX: draft.bounds.x + draft.bounds.width,
		canvasY: draft.bounds.y + draft.bounds.height,
	});
	const isEllipse = draft.tool === "ellipse" || draft.tool === "ellipse-blink" || draft.tool === "spotlight-ellipse" || draft.tool === "marquee-ellipse";
	const isSelection = draft.tool === "marquee-rectangle" || draft.tool === "marquee-ellipse";
	const isEffectRegion = draft.tool === "blur-region" || draft.tool === "pixelate-region";
	const isHighlight = draft.tool === "highlight-rectangle";
	const isRedact = draft.tool === "redact-rectangle";
	const isZoom = draft.tool === "zoom-region";
	if (isZoom) {
		return (
			<div
				data-quick-zoom-draft
				aria-label="Vùng camera · 3 giây"
				className="pointer-events-none absolute z-20 border-2 border-solid"
				style={{
					left: topLeft.x,
					top: topLeft.y,
					width: Math.max(1, bottomRight.x - topLeft.x),
					height: Math.max(1, bottomRight.y - topLeft.y),
					borderColor: "#e0b84b",
					backgroundColor: "rgb(224 184 75 / 6%)",
					boxShadow: "0 0 0 9999px rgb(0 0 0 / 58%), 0 0 18px rgb(224 184 75 / 55%)",
				}}
			/>
		);
	}
	return (
		<div
			className={`pointer-events-none absolute z-20 border-2 border-dashed ${
				isSelection ? "border-sky-400 bg-sky-400/10"
					: isEffectRegion ? "border-sky-400 bg-sky-400/10"
					: isHighlight ? "border-yellow-400 bg-yellow-400/30"
						: isRedact ? "border-zinc-300 bg-black/80"
							: "border-red-500 bg-red-500/5"
			} ${isEllipse ? "rounded-full" : "rounded-sm"}`}
			style={{
				left: topLeft.x,
				top: topLeft.y,
				width: Math.max(1, bottomRight.x - topLeft.x),
				height: Math.max(1, bottomRight.y - topLeft.y),
			}}
		/>
	);
}
