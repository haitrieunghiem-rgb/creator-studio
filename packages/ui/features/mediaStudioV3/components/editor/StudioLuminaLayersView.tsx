import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight, ChevronUp, Copy, Eye, EyeOff, GripVertical, Lock, Unlock } from "@ui/icons/lucide";
import { DuplicateElementsCommand, TracksSnapshotCommand } from "@v3/commands";
import { useEditor } from "@v3/editor/use-editor";
import { ELEMENT_LOCKED_PARAM } from "@v3/image-editing/layer-metadata";
import { getSceneLayers, moveLayerElementBefore, moveLayerTrack, moveLayerTrackToIndex, type SceneLayer } from "@v3/image-editing/layers";
import { useElementSelection } from "@v3/timeline/hooks/element/use-element-selection";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuLabel,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@v3/components/ui/context-menu";

export function StudioLuminaLayersView() {
	const editor = useEditor();
	const scene = useEditor((value) => value.scenes.getActiveSceneOrNull());
	const currentTime = useEditor((value) => value.playback.getCurrentTime());
	const mediaAssets = useEditor((value) => value.media.getAssets());
	const { selectedElements, handleElementClick } = useElementSelection();
	const [editingKey, setEditingKey] = useState<string | null>(null);
	const [editingName, setEditingName] = useState("");
	const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
	if (!scene) return null;

	const layers = getSceneLayers({ tracks: scene.tracks, currentTime });
	const mediaById = new Map(mediaAssets.map((asset) => [asset.id, asset]));
	const selectedKeys = new Set(selectedElements.map(({ trackId, elementId }) => `${trackId}:${elementId}`));

	const moveTrack = (trackId: string, direction: "up" | "down") => {
		const after = moveLayerTrack({ tracks: scene.tracks, trackId, direction });
		if (after === scene.tracks) return;
		editor.command.execute({ command: new TracksSnapshotCommand({ before: scene.tracks, after }) });
	};
	const dropLayer = (sourceTrackId: string, sourceElementId: string, target: SceneLayer) => {
		const after = sourceTrackId === target.trackId
			? moveLayerElementBefore({ tracks: scene.tracks, trackId: sourceTrackId, elementId: sourceElementId, targetElementId: target.elementId })
			: moveLayerTrackToIndex({
				tracks: scene.tracks,
				trackId: sourceTrackId,
				targetIndex: scene.tracks.overlay.findIndex(({ id }) => id === target.trackId),
			});
		if (after !== scene.tracks) editor.command.execute({ command: new TracksSnapshotCommand({ before: scene.tracks, after }) });
	};
	const commitRename = (layer: SceneLayer) => {
		const name = editingName.trim();
		setEditingKey(null);
		if (!name || name === layer.element.name) return;
		editor.timeline.updateElements({ updates: [{
			trackId: layer.trackId,
			elementId: layer.elementId,
			patch: { name },
		}] });
	};

	return (
		<div className="flex h-full min-h-0 flex-col" data-studio-layers-view>
			<div className="border-b border-border px-3 py-2">
				<strong className="text-kb-xs">Layer tại playhead</strong>
				<p className="mt-1 text-kb-xs text-muted-foreground">Layer trên cùng nằm đầu danh sách.</p>
			</div>
			<div className="min-h-0 flex-1 overflow-y-auto p-2">
				{layers.length === 0 ? (
					<div className="grid h-full place-items-center p-4 text-center text-kb-sm text-muted-foreground">Chưa có layer hình ảnh tại playhead.</div>
				) : layers.map((layer) => {
					const selected = selectedKeys.has(`${layer.trackId}:${layer.elementId}`);
					const key = `${layer.trackId}:${layer.elementId}`;
					const media = "mediaId" in layer.element ? mediaById.get(layer.element.mediaId) : undefined;
					const name = layer.element.name || media?.name || layer.element.type;
					const trackIndex = scene.tracks.overlay.findIndex(({ id }) => id === layer.trackId);
					const groupMembers = layer.groupId ? layers.filter((item) => item.groupId === layer.groupId) : [];
					const isFirstGroupMember = !!layer.groupId && groupMembers[0]?.elementId === layer.elementId;
					const groupCollapsed = !!layer.groupId && collapsedGroups.has(layer.groupId);
					const startRename = () => {
						setEditingKey(key);
						setEditingName(name);
					};
					const toggleVisibility = () => {
						if (layer.trackHidden || layer.element.type === "effect") {
							editor.timeline.toggleTrackVisibility({ trackId: layer.trackId });
							return;
						}
						editor.timeline.updateElements({ updates: [{
							trackId: layer.trackId,
							elementId: layer.elementId,
							patch: { hidden: !layer.element.hidden },
						}] });
					};
					const toggleLock = () => {
						editor.timeline.updateElements({ updates: [{
							trackId: layer.trackId,
							elementId: layer.elementId,
							patch: {
								params: {
									...layer.element.params,
									[ELEMENT_LOCKED_PARAM]: !layer.locked,
								},
							},
						}] });
					};
					const duplicateLayer = () => {
						editor.command.execute({
							command: new DuplicateElementsCommand({
								elements: [{
									trackId: layer.trackId,
									elementId: layer.elementId,
								}],
							}),
						});
					};
					return (
						<Fragment key={key}>
							{isFirstGroupMember ? (
								<div className="mb-1 flex items-center gap-1 rounded border border-border bg-muted/40 px-1 py-1">
									<button
										type="button"
										className="grid size-7 place-items-center rounded hover:bg-muted"
										aria-label={groupCollapsed ? "Mở nhóm layer" : "Thu nhóm layer"}
										onClick={() => setCollapsedGroups((current) => {
											const next = new Set(current);
											if (layer.groupId && next.has(layer.groupId)) next.delete(layer.groupId);
											else if (layer.groupId) next.add(layer.groupId);
											return next;
										})}
									>{groupCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}</button>
									<button
										type="button"
										className="min-w-0 flex-1 truncate px-1 text-left text-kb-sm font-medium"
										onClick={() => editor.selection.setSelectedElements({ elements: groupMembers.map((item) => ({ trackId: item.trackId, elementId: item.elementId })) })}
									>Nhóm · {groupMembers.length} layer</button>
								</div>
							) : null}
							{groupCollapsed ? null : (
						<ContextMenu>
							<ContextMenuTrigger asChild>
						<div
							className={`mb-1 flex items-center gap-1 rounded border border-transparent px-1 py-1 ${layer.groupId ? "ml-4" : ""}`}
							data-selected={selected ? "true" : undefined}
							onContextMenu={() => {
								if (selected) return;
								editor.selection.setSelectedElements({
									elements: [{
										trackId: layer.trackId,
										elementId: layer.elementId,
									}],
								});
							}}
							onDragOver={(event) => layer.canReorder && event.preventDefault()}
							onDrop={(event) => {
								event.preventDefault();
								const sourceTrackId = event.dataTransfer.getData("application/x-creator-layer-track");
								const sourceElementId = event.dataTransfer.getData("application/x-creator-layer-element");
								if (sourceTrackId && sourceElementId && layer.canReorder) dropLayer(sourceTrackId, sourceElementId, layer);
							}}
						>
							<span
								className="grid size-6 shrink-0 place-items-center text-muted-foreground"
								draggable={layer.canReorder}
								aria-label="Kéo để đổi thứ tự layer"
								onDragStart={(event) => {
									event.dataTransfer.effectAllowed = "move";
									event.dataTransfer.setData("application/x-creator-layer-track", layer.trackId);
									event.dataTransfer.setData("application/x-creator-layer-element", layer.elementId);
								}}
							><GripVertical size={14} /></span>
							{media?.url ? <img src={media.url} alt="" className="size-8 shrink-0 rounded border border-border object-cover" /> : null}
							<div
								role="button"
								tabIndex={0}
								className="min-w-0 flex-1 rounded px-2 py-1 text-left hover:bg-muted"
								onClick={(event) => handleElementClick({
									trackId: layer.trackId,
									elementId: layer.elementId,
									isMultiKey: event.ctrlKey || event.metaKey,
								})}
								onDoubleClick={() => {
									startRename();
								}}
								onKeyDown={(event) => {
									if (event.key === "Enter" || event.key === " ") handleElementClick({
										trackId: layer.trackId,
										elementId: layer.elementId,
										isMultiKey: event.ctrlKey || event.metaKey,
									});
								}}
							>
								{editingKey === key ? (
									<input
										autoFocus
										className="h-6 w-full rounded border border-border bg-background px-1 text-kb-sm"
										value={editingName}
										onChange={(event) => setEditingName(event.target.value)}
										onClick={(event) => event.stopPropagation()}
										onBlur={() => commitRename(layer)}
										onKeyDown={(event) => {
											if (event.key === "Enter") commitRename(layer);
											if (event.key === "Escape") setEditingKey(null);
										}}
									/>
								) : <span className="block truncate text-kb-sm">{name}</span>}
								<small className="block truncate text-kb-xs text-muted-foreground">
									{layer.trackName}{layer.groupId ? " · Đã nhóm" : ""}{layer.locked ? " · Đã khóa" : ""}
								</small>
							</div>
							<button
								type="button"
								className="grid size-7 place-items-center rounded hover:bg-muted"
								aria-label={layer.hidden ? "Hiện layer" : "Ẩn layer"}
								onClick={toggleVisibility}
							>{layer.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
							{layer.element.type !== "effect" ? <button
								type="button"
								className="grid size-7 place-items-center rounded hover:bg-muted"
								aria-label={layer.locked ? "Mở khóa layer" : "Khóa chỉnh sửa layer trên canvas"}
								onClick={toggleLock}
							>{layer.locked ? <Lock size={14} /> : <Unlock size={14} />}</button> : null}
							<button
								type="button"
								className="grid size-7 place-items-center rounded hover:bg-muted"
								aria-label="Nhân bản layer"
								onClick={duplicateLayer}
							><Copy size={14} /></button>
							<button type="button" className="grid size-7 place-items-center rounded hover:bg-muted" aria-label="Đưa layer lên" disabled={!layer.canReorder || trackIndex <= 0} onClick={() => moveTrack(layer.trackId, "up")}><ChevronUp size={14} /></button>
							<button type="button" className="grid size-7 place-items-center rounded hover:bg-muted" aria-label="Đưa layer xuống" disabled={!layer.canReorder || trackIndex < 0 || trackIndex >= scene.tracks.overlay.length - 1} onClick={() => moveTrack(layer.trackId, "down")}><ChevronDown size={14} /></button>
						</div>
							</ContextMenuTrigger>
							<ContextMenuContent
								className="w-56"
								data-layer-context-menu={key}
							>
								<ContextMenuLabel className="min-w-0 gap-2">
									<span className="shrink-0">Layer</span>
									<span className="min-w-0 truncate text-kb-2xs font-normal text-muted-foreground">
										{name}
									</span>
								</ContextMenuLabel>
								<ContextMenuSeparator />
								<ContextMenuItem onClick={startRename}>
									Đổi tên
								</ContextMenuItem>
								<ContextMenuItem onClick={toggleVisibility}>
									{layer.hidden ? "Hiện layer" : "Ẩn layer"}
								</ContextMenuItem>
								{layer.element.type !== "effect" ? (
									<ContextMenuItem onClick={toggleLock}>
										{layer.locked ? "Mở khóa layer" : "Khóa layer"}
									</ContextMenuItem>
								) : null}
								<ContextMenuItem onClick={duplicateLayer}>
									Nhân bản layer
								</ContextMenuItem>
								<ContextMenuSeparator />
								<ContextMenuItem
									disabled={!layer.canReorder || trackIndex <= 0}
									onClick={() => moveTrack(layer.trackId, "up")}
								>
									Đưa layer lên
								</ContextMenuItem>
								<ContextMenuItem
									disabled={!layer.canReorder || trackIndex < 0 || trackIndex >= scene.tracks.overlay.length - 1}
									onClick={() => moveTrack(layer.trackId, "down")}
								>
									Đưa layer xuống
								</ContextMenuItem>
							</ContextMenuContent>
						</ContextMenu>
							)}
						</Fragment>
					);
				})}
			</div>
		</div>
	);
}
