/**
 * Danh sách keyframe của clip đang chọn — nhảy playhead, chọn, xóa.
 * Curve chi tiết: nút Easing trên timeline toolbar (graph editor).
 */
import { useMemo } from "react";
import { useEditor } from "@v3/editor/use-editor";
import { getElementKeyframes } from "@v3/animation";
import type { ElementKeyframe } from "@v3/animation/types";
import type { TimelineElement } from "@v3/timeline";
import { getPropertyLabel } from "@v3/timeline/components/expanded-layout";
import { useKeyframeSelection } from "@v3/timeline/hooks/element/use-keyframe-selection";
import { addMediaTime, mediaTimeToSeconds } from "@v3/wasm";
import { formatNumberForDisplay } from "@v3/utils/math";
import { cn } from "@v3/utils/ui";
import { Delete02Icon, PlayIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { toast } from "sonner";

function formatKeyframeValue(kf: ElementKeyframe): string {
	if (typeof kf.value === "number") {
		return formatNumberForDisplay({ value: kf.value, fractionDigits: 2 });
	}
	if (typeof kf.value === "boolean") return kf.value ? "true" : "false";
	return String(kf.value ?? "");
}

function formatLocalTimeSec(time: ElementKeyframe["time"]): string {
	const sec = mediaTimeToSeconds({ time: time as never });
	return `${sec.toFixed(2)}s`;
}

export function KeyframesTab({
	element,
	trackId,
}: {
	element: TimelineElement;
	trackId: string;
}) {
	const editor = useEditor();
	const { setKeyframeSelection, isKeyframeSelected } = useKeyframeSelection();

	const keyframes = useMemo(
		() =>
			getElementKeyframes({ animations: element.animations }).sort((a, b) => {
				const ta = mediaTimeToSeconds({ time: a.time as never });
				const tb = mediaTimeToSeconds({ time: b.time as never });
				return ta - tb;
			}),
		[element.animations],
	);

	const seekToKeyframe = (kf: ElementKeyframe) => {
		const globalTime = addMediaTime({ a: element.startTime, b: kf.time });
		editor.playback.seek({ time: globalTime });
		setKeyframeSelection({
			keyframes: [
				{
					trackId,
					elementId: element.id,
					propertyPath: kf.propertyPath,
					keyframeId: kf.id,
				},
			],
		});
	};

	const removeKeyframe = (kf: ElementKeyframe) => {
		editor.timeline.removeKeyframes({
			keyframes: [
				{
					trackId,
					elementId: element.id,
					propertyPath: kf.propertyPath,
					keyframeId: kf.id,
				},
			],
		});
		toast.success("Đã xóa keyframe");
	};

	if (keyframes.length === 0) {
		return (
			<div className="p-3 text-kb-2xs leading-snug text-muted-foreground">
				<p>Clip chưa có keyframe.</p>
				<p className="mt-2">
					Bật nút ◆ cạnh thuộc tính (Transform, Opacity, Volume…) khi playhead nằm
					trong clip, hoặc dùng ticker / Ken Burns ở tab Mẫu nhanh.
				</p>
				<p className="mt-2">
					Đã có keyframe trên timeline → mở rộng clip (mũi tên) để sửa trực tiếp.
					Curve easing: nút biểu đồ trên thanh timeline.
				</p>
			</div>
		);
	}

	return (
		<div className="flex flex-col gap-2 p-2">
			<p className="text-kb-2xs text-muted-foreground">
				{keyframes.length} keyframe · click hàng để nhảy playhead · curve: toolbar timeline
			</p>
			<ul className="space-y-1">
				{keyframes.map((kf) => {
					const ref = {
						trackId,
						elementId: element.id,
						propertyPath: kf.propertyPath,
						keyframeId: kf.id,
					};
					const selected = isKeyframeSelected({ keyframe: ref });
					return (
						<li
							key={`${kf.propertyPath}:${kf.id}`}
							className={cn(
								"flex items-center gap-1 rounded-md border border-border bg-card pr-1",
								selected && "border-primary/50 bg-primary/5",
							)}
						>
							<button
								type="button"
								onClick={() => seekToKeyframe(kf)}
								className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-kb-2xs hover:bg-secondary/80"
							>
								<HugeiconsIcon
									icon={PlayIcon}
									className="size-3 shrink-0 text-muted-foreground"
								/>
								<span className="min-w-0 flex-1 truncate">
									<span className="font-medium text-foreground">
										{getPropertyLabel(kf.propertyPath)}
									</span>
									<span className="text-muted-foreground">
										{" "}
										· {formatLocalTimeSec(kf.time)} · {formatKeyframeValue(kf)}
									</span>
								</span>
							</button>
							<button
								type="button"
								onClick={() => removeKeyframe(kf)}
								className="grid size-7 shrink-0 place-items-center rounded text-muted-foreground hover:bg-destructive-muted hover:text-destructive"
								title="Xóa keyframe"
								aria-label="Xóa keyframe"
							>
								<HugeiconsIcon icon={Delete02Icon} className="size-3.5" />
							</button>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
