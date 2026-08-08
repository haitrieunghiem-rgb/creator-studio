import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Layers, Plus, Check, Trash2, Pencil } from "@ui/icons/lucide";
import { useEditor } from "@v3/editor/use-editor";
import { Button } from "../ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuLabel,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "../ui/context-menu";
import { toast } from "sonner";
import { showConfirm } from "@core/utils/confirmModal";

/**
 * Nút cảnh + dropdown trên top bar Studio.
 * - List scenes, click → switchToScene
 * - "Thêm cảnh" tạo scene mới với tên mặc định
 * - Inline rename + delete cho mỗi item
 *
 * Đặt cạnh "Lịch sử" trong [editor-header.tsx].
 */
export function ScenesDropdown() {
	const { t } = useTranslation();
	const editor = useEditor();
	const scenes = useEditor((e) => e.scenes.getScenes());
	const activeScene = useEditor((e) => e.scenes.getActiveSceneOrNull());
	const [renamingId, setRenamingId] = useState<string | null>(null);
	const [renameDraft, setRenameDraft] = useState("");

	const handleSwitch = async (sceneId: string) => {
		try {
			await editor.scenes.switchToScene({ sceneId });
		} catch (err) {
			toast.error(t("studio.scenes.switchFailed"), {
				description: err instanceof Error ? err.message : String(err),
			});
		}
	};

	const handleCreate = async () => {
		try {
			const name = t("studio.scenes.defaultName", {
				count: scenes.length + 1,
			});
			await editor.scenes.createScene({ name, isMain: false });
		} catch (err) {
			toast.error(t("studio.scenes.createFailed"), {
				description: err instanceof Error ? err.message : String(err),
			});
		}
	};

	const handleDelete = async (sceneId: string, name: string) => {
		if (scenes.length <= 1) {
			toast.error(t("studio.scenes.lastScene"));
			return;
		}
		if (!(await showConfirm({
			message: t("studio.scenes.deleteConfirm", { name }),
			confirmText: t("studio.scenes.deleteConfirmAction"),
			danger: true,
		}))) return;
		try {
			await editor.scenes.deleteScene({ sceneId });
		} catch (err) {
			toast.error(t("studio.scenes.deleteFailed"), {
				description: err instanceof Error ? err.message : String(err),
			});
		}
	};

	const commitRename = async (sceneId: string) => {
		const newName = renameDraft.trim();
		setRenamingId(null);
		if (!newName) return;
		try {
			await editor.scenes.renameScene({ sceneId, name: newName });
		} catch (err) {
			toast.error(t("studio.scenes.renameFailed"), {
				description: err instanceof Error ? err.message : String(err),
			});
		}
	};

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className="relative size-7 shrink-0"
					title={t("studio.scenes.trigger", { count: scenes.length })}
					aria-label={t("studio.scenes.trigger", { count: scenes.length })}
				>
					<Layers className="size-3.5" />
					{scenes.length > 0 ? (
						<span className="absolute -right-0.5 -top-0.5 flex min-w-[14px] items-center justify-center rounded-full bg-secondary px-0.5 text-kb-2xs font-medium tabular-nums leading-none text-muted-foreground">
							{scenes.length}
						</span>
					) : null}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-52 z-100">
				{scenes.length === 0 ? (
					<div className="px-2 py-2 text-kb-xs text-muted-foreground">
						{t("studio.scenes.empty")}
					</div>
				) : (
					scenes.map((scene) => {
						const isActive = scene.id === activeScene?.id;
						const isRenaming = renamingId === scene.id;
						return (
							<ContextMenu key={scene.id} modal={false}>
								<ContextMenuTrigger asChild>
									<div
										className={
											isActive
												? "group flex h-8 items-center gap-1.5 bg-secondary px-2 text-kb-xs"
												: "group flex h-8 items-center gap-1.5 px-2 text-kb-xs hover:bg-accent"
										}
									>
										{isActive ? (
											<Check className="size-3 shrink-0 text-primary" />
										) : (
											<span className="size-3 shrink-0" />
										)}
										{isRenaming ? (
											<input
												autoFocus
												value={renameDraft}
												onChange={(e) => setRenameDraft(e.target.value)}
												onKeyDown={(e) => {
													if (e.key === "Enter") commitRename(scene.id);
													else if (e.key === "Escape") setRenamingId(null);
												}}
												onBlur={() => commitRename(scene.id)}
												className="flex-1 min-w-0 h-5 rounded border border-border bg-background px-1 text-kb-xs outline-none focus:border-primary"
											/>
										) : (
											<button
												type="button"
												onClick={() => !isActive && handleSwitch(scene.id)}
												className="flex-1 min-w-0 truncate text-left"
											>
												{scene.name}
											</button>
										)}
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												setRenameDraft(scene.name);
												setRenamingId(scene.id);
											}}
											className="shrink-0 flex size-5 items-center justify-center rounded text-muted-foreground opacity-0 hover:bg-secondary hover:text-foreground group-hover:opacity-100"
											title={t("studio.scenes.rename")}
											aria-label={t("studio.scenes.renameAria", {
												name: scene.name,
											})}
										>
											<Pencil className="size-3" />
										</button>
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												handleDelete(scene.id, scene.name);
											}}
											disabled={scenes.length <= 1}
											className="shrink-0 flex size-5 items-center justify-center rounded text-muted-foreground opacity-0 hover:bg-destructive-muted hover:text-destructive group-hover:opacity-100 disabled:opacity-30 disabled:hover:bg-transparent"
											title={
												scenes.length <= 1
													? t("studio.scenes.lastScene")
													: t("studio.scenes.delete")
											}
											aria-label={t("studio.scenes.deleteAria", {
												name: scene.name,
											})}
										>
											<Trash2 className="size-3" />
										</button>
									</div>
								</ContextMenuTrigger>
								<ContextMenuContent
									className="min-w-44! w-44"
									data-scene-context-menu={scene.id}
								>
									<ContextMenuLabel className="min-w-0 gap-2">
										<span className="shrink-0">{t("studio.scenes.scene")}</span>
										<span className="min-w-0 truncate text-kb-2xs font-normal text-muted-foreground">
											{scene.name}
										</span>
									</ContextMenuLabel>
									<ContextMenuSeparator />
									<ContextMenuItem
										disabled={isActive}
										data-menu-tone="cyan"
										icon={<Layers />}
										onClick={() => void handleSwitch(scene.id)}
									>
										{isActive
											? t("studio.scenes.active")
											: t("studio.scenes.open")}
									</ContextMenuItem>
									<ContextMenuItem
										data-menu-tone="violet"
										icon={<Pencil />}
										onClick={() => {
											setRenameDraft(scene.name);
											setRenamingId(scene.id);
										}}
									>
										{t("studio.scenes.rename")}
									</ContextMenuItem>
									<ContextMenuSeparator />
									<ContextMenuItem
										disabled={scenes.length <= 1}
										data-menu-tone="pink"
										icon={<Trash2 />}
										variant="destructive"
										onClick={() => void handleDelete(scene.id, scene.name)}
									>
										{t("studio.scenes.delete")}
									</ContextMenuItem>
								</ContextMenuContent>
							</ContextMenu>
						);
					})
				)}
				<DropdownMenuSeparator />
				<DropdownMenuItem
					onClick={handleCreate}
					icon={<Plus className="size-3.5 text-emerald-400" />}
				>
					{t("studio.scenes.add")}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
