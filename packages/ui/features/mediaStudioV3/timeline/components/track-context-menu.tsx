import {
	Delete02Icon,
	TaskAdd02Icon,
	ViewIcon,
	ViewOffSlashIcon,
	VolumeHighIcon,
	VolumeOffIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import {
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuLabel,
	ContextMenuSeparator,
} from "@v3/components/ui/context-menu";
import { useEditor } from "@v3/editor/use-editor";
import { invokeAction } from "@v3/actions";
import {
	canTrackBeHidden,
	canTrackHaveAudio,
	type TimelineTrack,
	type TrackType,
} from "@v3/timeline";
import { TrackVolumeContextMenuSection } from "./track-volume-context-menu";

export function getTrackContextLabel({
	trackType,
	trackName,
}: {
	trackType: TrackType;
	trackName: string;
}): string {
	switch (trackType) {
		case "video":
			return "Track video";
		case "text":
			return "Track văn bản";
		case "graphic":
			return "Track đồ họa";
		case "effect":
			return "Track hiệu ứng";
		case "audio": {
			const normalizedName = trackName.trim().toLocaleLowerCase("vi");
			if (normalizedName.startsWith("voice") || normalizedName.includes("narration")) {
				return "Track voice";
			}
			if (normalizedName === "bgm" || normalizedName.includes("music")) {
				return "Track nhạc";
			}
			return "Track âm thanh";
		}
	}
}

export function TrackContextMenuContent({
	track,
	mainTrackId,
}: {
	track: TimelineTrack;
	mainTrackId?: string | null;
}) {
	const editor = useEditor();
	const activeMainTrackId = useEditor(
		(currentEditor) => currentEditor.scenes.getActiveSceneOrNull()?.tracks.main.id,
	);
	const protectedMainTrackId = mainTrackId ?? activeMainTrackId;

	return (
		<ContextMenuContent className="w-56">
			<ContextMenuLabel className="min-w-0 gap-2">
				<span className="shrink-0">
					{getTrackContextLabel({ trackType: track.type, trackName: track.name })}
				</span>
				<span className="min-w-0 truncate text-kb-2xs font-normal text-muted-foreground">
					{track.name}
				</span>
			</ContextMenuLabel>
			<ContextMenuSeparator />
			{canTrackHaveAudio(track) ? (
				<TrackVolumeContextMenuSection trackId={track.id} />
			) : null}
			<ContextMenuItem
				data-menu-tone="cyan"
				icon={<HugeiconsIcon icon={TaskAdd02Icon} />}
				onClick={(event) => {
					event.stopPropagation();
					invokeAction("paste-copied");
				}}
			>
				Dán tại playhead
			</ContextMenuItem>
			{canTrackHaveAudio(track) ? (
				<ContextMenuItem
					data-menu-tone="yellow"
					icon={
						<HugeiconsIcon
							icon={track.muted ? VolumeOffIcon : VolumeHighIcon}
						/>
					}
					onClick={(event) => {
						event.stopPropagation();
						editor.timeline.toggleTrackMute({ trackId: track.id });
					}}
				>
					{track.muted ? "Bật tiếng track" : "Tắt tiếng track"}
				</ContextMenuItem>
			) : null}
			{canTrackBeHidden(track) ? (
				<ContextMenuItem
					data-menu-tone="green"
					icon={
						<HugeiconsIcon
							icon={track.hidden ? ViewOffSlashIcon : ViewIcon}
						/>
					}
					onClick={(event) => {
						event.stopPropagation();
						editor.timeline.toggleTrackVisibility({ trackId: track.id });
					}}
				>
					{track.hidden ? "Hiện track" : "Ẩn track"}
				</ContextMenuItem>
			) : null}
			{track.id !== protectedMainTrackId ? (
				<>
					<ContextMenuSeparator />
					<ContextMenuItem
						data-menu-tone="pink"
						icon={<HugeiconsIcon icon={Delete02Icon} />}
						onClick={(event) => {
							event.stopPropagation();
							editor.timeline.removeTrack({ trackId: track.id });
						}}
						variant="destructive"
					>
						Xóa track
					</ContextMenuItem>
				</>
			) : null}
		</ContextMenuContent>
	);
}
