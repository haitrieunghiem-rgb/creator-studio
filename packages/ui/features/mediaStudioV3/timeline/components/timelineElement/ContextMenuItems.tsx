import type { ComponentProps, ReactNode } from "react";
import {
	ContextMenuItem,
} from "@v3/components/ui/context-menu";
import {
	Delete02Icon,
	Copy01Icon,
	ViewIcon,
	ViewOffSlashIcon,
	VolumeHighIcon,
	VolumeOffIcon,
	VolumeMute02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { canElementBeHidden } from "@v3/timeline";
import {
	type TActionWithOptionalArgs,
	invokeAction,
} from "@v3/actions";
import type {
	TimelineElement as TimelineElementType,
} from "@v3/timeline";
import { getDisplayShortcut } from "./helpers";

// ─── ActionMenuItem ──────────────────────────────────────────────────────────

export function ActionMenuItem({
	action,
	children,
	...props
}: Omit<ComponentProps<typeof ContextMenuItem>, "onClick" | "textRight"> & {
	action: TActionWithOptionalArgs;
	children: ReactNode;
}) {
	return (
		<ContextMenuItem
			onClick={(event: React.MouseEvent) => {
				event.stopPropagation();
				invokeAction(action);
			}}
			textRight={getDisplayShortcut({ action })}
			{...props}
		>
			{children}
		</ContextMenuItem>
	);
}

// ─── CopyMenuItem ────────────────────────────────────────────────────────────

export function CopyMenuItem() {
	return (
		<ActionMenuItem
			action="copy-selected"
			data-menu-tone="cyan"
			icon={<HugeiconsIcon icon={Copy01Icon} />}
		>
			Sao chép
		</ActionMenuItem>
	);
}

// ─── MuteMenuItem ────────────────────────────────────────────────────────────

export function MuteMenuItem({
	isMultipleSelected,
	isCurrentElementSelected,
	isMuted,
}: {
	isMultipleSelected: boolean;
	isCurrentElementSelected: boolean;
	isMuted: boolean;
}) {
	const getIcon = () => {
		if (isMultipleSelected && isCurrentElementSelected) {
			return <HugeiconsIcon icon={VolumeMute02Icon} />;
		}
		return isMuted ? (
			<HugeiconsIcon icon={VolumeOffIcon} />
		) : (
			<HugeiconsIcon icon={VolumeHighIcon} />
		);
	};

	return (
		<ActionMenuItem
			action="toggle-elements-muted-selected"
			data-menu-tone="yellow"
			icon={getIcon()}
		>
			{isMuted ? "Bật tiếng" : "Tắt tiếng"}
		</ActionMenuItem>
	);
}

// ─── VisibilityMenuItem ───────────────────────────────────────────────────────

export function VisibilityMenuItem({
	element,
	isMultipleSelected,
	isCurrentElementSelected,
}: {
	element: TimelineElementType;
	isMultipleSelected: boolean;
	isCurrentElementSelected: boolean;
}) {
	const isHidden = canElementBeHidden(element) && element.hidden;

	const getIcon = () => {
		if (isMultipleSelected && isCurrentElementSelected) {
			return <HugeiconsIcon icon={ViewOffSlashIcon} />;
		}
		return isHidden ? (
			<HugeiconsIcon icon={ViewOffSlashIcon} />
		) : (
			<HugeiconsIcon icon={ViewIcon} />
		);
	};

	return (
		<ActionMenuItem
			action="toggle-elements-visibility-selected"
			data-menu-tone="green"
			icon={getIcon()}
		>
			{isHidden ? "Hiện" : "Ẩn"}
		</ActionMenuItem>
	);
}

// ─── DeleteMenuItem ───────────────────────────────────────────────────────────

export function DeleteMenuItem({
	isMultipleSelected,
	isCurrentElementSelected,
	contextLabel,
	selectedCount,
}: {
	isMultipleSelected: boolean;
	isCurrentElementSelected: boolean;
	contextLabel: string;
	selectedCount: number;
}) {
	return (
		<ActionMenuItem
			action="delete-selected"
			data-menu-tone="pink"
			variant="destructive"
			icon={<HugeiconsIcon icon={Delete02Icon} />}
		>
			{isMultipleSelected && isCurrentElementSelected
				? `Xóa ${selectedCount} đối tượng`
				: `Xóa ${contextLabel.toLocaleLowerCase("vi")}`}
		</ActionMenuItem>
	);
}

export function getTimelineElementContextLabel({
	elementType,
	trackName,
	selectedCount,
}: {
	elementType: TimelineElementType["type"];
	trackName: string;
	selectedCount: number;
}): string {
	if (selectedCount > 1) return `${selectedCount} đối tượng đã chọn`;

	switch (elementType) {
		case "video":
			return "Clip video";
		case "image":
			return "Ảnh";
		case "text":
			return "Văn bản";
		case "sticker":
			return "Sticker";
		case "graphic":
			return "Đồ họa";
		case "effect":
			return "Hiệu ứng";
		case "audio": {
			const normalizedTrackName = trackName.trim().toLocaleLowerCase("vi");
			if (normalizedTrackName.startsWith("voice") || normalizedTrackName.includes("narration")) {
				return "Voice";
			}
			if (normalizedTrackName === "bgm" || normalizedTrackName.includes("music")) {
				return "Nhạc";
			}
			return "Âm thanh";
		}
	}
}
