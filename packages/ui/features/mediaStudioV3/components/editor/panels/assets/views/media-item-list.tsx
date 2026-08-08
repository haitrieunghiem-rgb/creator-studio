import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
} from "@v3/components/ui/context-menu";
import {
	type MediaViewMode,
} from "@v3/components/editor/panels/assets/assets-panel-store";
import type { MediaAsset } from "@v3/media/types";
import {
	SelectableItem,
	useSelection,
} from "@v3/selection";
import { cn } from "@v3/utils/ui";
import { Plus, Trash2 } from "@ui/icons/lucide";
import { MediaAssetDraggable } from "./media-asset-draggable";
import { MediaPreview } from "./media-preview";

function MediaItemWithContextMenu({
	item,
	children,
	onRemove,
	onAddToTimeline,
	readOnlyIds,
}: {
	item: MediaAsset;
	children: React.ReactNode;
	readOnlyIds: ReadonlySet<string>;
	onAddToTimeline: (item: MediaAsset) => void;
	onRemove: ({
		event,
		ids,
	}: {
		event: React.MouseEvent;
		ids: string[];
	}) => void;
}) {
	const { isSelected, selectedIds } = useSelection();
	const idsToDelete = removableMediaIds({
		ids: isSelected(item.id) ? selectedIds : [item.id],
		readOnlyIds,
	});
	const deleteLabel = idsToDelete.length > 1
		? `Gỡ ${idsToDelete.length} media khỏi project`
		: "Gỡ khỏi project";

	return (
		<ContextMenu>
			<ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
			<ContextMenuContent>
				<ContextMenuItem
					data-menu-tone="cyan"
					icon={<Plus />}
					onClick={(event: React.MouseEvent<HTMLDivElement>) => {
						event.stopPropagation();
						onAddToTimeline(item);
					}}
				>
					Thêm vào timeline tại playhead
				</ContextMenuItem>
				{idsToDelete.length > 0 ? (
					<ContextMenuItem
						data-menu-tone="pink"
						icon={<Trash2 />}
						variant="destructive"
						onClick={(event: React.MouseEvent<HTMLDivElement>) =>
							onRemove({ event, ids: idsToDelete })
						}
					>
						{deleteLabel}
					</ContextMenuItem>
				) : null}
			</ContextMenuContent>
		</ContextMenu>
	);
}

export function removableMediaIds({
	ids,
	readOnlyIds,
}: {
	ids: string[];
	readOnlyIds: ReadonlySet<string>;
}): string[] {
	return ids.filter((id) => !readOnlyIds.has(id));
}

export function MediaItemList({
	items,
	mode,
	onRemove,
	onAddToTimeline,
}: {
	items: MediaAsset[];
	mode: MediaViewMode;
	onRemove: ({
		event,
		ids,
	}: {
		event: React.MouseEvent;
		ids: string[];
	}) => void;
	onAddToTimeline: (item: MediaAsset) => void;
}) {
	const isGrid = mode === "grid";
	const readOnlyIds = new Set(items.filter((item) => item.ephemeral).map((item) => item.id));

	return (
		<div
			className={cn(
				isGrid ? "studio-media-grid grid grid-cols-2 gap-3" : "flex flex-col gap-1.5",
			)}
		>
			{items.map((item) => (
				<MediaItemWithContextMenu
					item={item}
					onRemove={onRemove}
					onAddToTimeline={onAddToTimeline}
					readOnlyIds={readOnlyIds}
					key={item.id}
				>
					<SelectableItem className={cn(!isGrid && "w-full")} id={item.id}>
						<MediaAssetDraggable
							item={item}
							preview={
								<MediaPreview
									item={item}
									variant={isGrid ? "grid" : "compact"}
								/>
							}
							variant={isGrid ? "card" : "compact"}
							isRounded={isGrid ? false : undefined}
							containerClassName={isGrid ? "w-full" : undefined}
						/>
					</SelectableItem>
				</MediaItemWithContextMenu>
			))}
		</div>
	);
}
