
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@v3/components/ui/sheet";
import { Button } from "@v3/components/ui/button";
import { Check, ListCheck, Pencil, Plus, Trash2 } from "@ui/icons/lucide";
import { cn } from "@v3/utils/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogDescription,
	DialogFooter,
	DialogTrigger,
} from "@v3/components/ui/dialog";
import { canDeleteScene, getMainScene } from "@v3/timeline/scenes";
import { toast } from "sonner";
import { useEditor } from "@v3/editor/use-editor";

export function ScenesView({ children }: { children: React.ReactNode }) {
	const { t } = useTranslation();
	const editor = useEditor();
	const scenes = editor.scenes.getScenes();
	const currentScene = editor.scenes.getActiveScene();
	const [isSelectMode, setIsSelectMode] = useState(false);
	const [selectedScenes, setSelectedScenes] = useState<Set<string>>(new Set());
	const [renamingId, setRenamingId] = useState<string | null>(null);
	const [renameDraft, setRenameDraft] = useState("");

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

	const startRename = (sceneId: string, currentName: string) => {
		setRenamingId(sceneId);
		setRenameDraft(currentName);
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

	const handleSceneSwitch = async (sceneId: string) => {
		if (isSelectMode) {
			toggleSceneSelection({ sceneId });
			return;
		}

		try {
			await editor.scenes.switchToScene({ sceneId });
		} catch (error) {
			toast.error(t("studio.scenes.switchFailed"), {
				description:
					error instanceof Error ? error.message : String(error),
			});
		}
	};

	const toggleSceneSelection = ({ sceneId }: { sceneId: string }) => {
		setSelectedScenes((prev) => {
			const newSet = new Set(prev);
			if (newSet.has(sceneId)) {
				newSet.delete(sceneId);
			} else {
				newSet.add(sceneId);
			}
			return newSet;
		});
	};

	const handleSelectMode = () => {
		setIsSelectMode(!isSelectMode);
		setSelectedScenes(new Set());
	};

	const handleDeleteSelected = async () => {
		for (const sceneId of selectedScenes) {
			const scene = scenes.find((scene) => scene.id === sceneId);
			if (!scene) {
				continue;
			}

			const { canDelete } = canDeleteScene({ scene });
			if (!canDelete) {
				toast.error(t("studio.scenes.sheet.mainDelete"));
				continue;
			}

			try {
				await editor.scenes.deleteScene({ sceneId });
			} catch (error) {
				toast.error(t("studio.scenes.deleteFailed"), {
					description:
						error instanceof Error ? error.message : String(error),
				});
			}
		}
		setSelectedScenes(new Set());
		setIsSelectMode(false);
	};

	const isMainSceneSelected = (() => {
		const mainScene = getMainScene({ scenes });
		return Boolean(mainScene?.id && selectedScenes.has(mainScene.id));
	})();

	return (
		<Sheet>
			<SheetTrigger asChild>{children}</SheetTrigger>
			<SheetContent className="studio-sheet-content border-border bg-card">
				<SheetHeader>
					<SheetTitle>
						{isSelectMode
							? t("studio.scenes.sheet.selectTitle", {
									count: selectedScenes.size,
								})
							: t("studio.scenes.sheet.title")}
					</SheetTitle>
					<SheetDescription>
						{isSelectMode
							? t("studio.scenes.sheet.selectDescription")
							: t("studio.scenes.sheet.description")}
					</SheetDescription>
				</SheetHeader>
				<div className="flex flex-col gap-2 py-2">
					<div className="flex items-center gap-2">
						{!isSelectMode && (
							<Button
								className="h-8 rounded-md"
								variant="default"
								size="sm"
								onClick={handleCreate}
							>
								<Plus />
								{t("studio.scenes.sheet.create")}
							</Button>
						)}
						<Button
							className="h-8 rounded-md"
							variant={isSelectMode ? "default" : "outline"}
							size="sm"
							onClick={handleSelectMode}
						>
							<ListCheck />
							{isSelectMode
								? t("studio.scenes.sheet.cancel")
								: t("studio.scenes.sheet.select")}
						</Button>
						{isSelectMode && (
							<DeleteDialog
								count={selectedScenes.size}
								onDelete={handleDeleteSelected}
								disabled={
									isMainSceneSelected || selectedScenes.size === 0
								}
								trigger={
									<Button
										className="h-8 rounded-md"
										variant="destructive"
										disabled={
											isMainSceneSelected || selectedScenes.size === 0
										}
										size="sm"
									>
										<Trash2 />
										{t("studio.scenes.sheet.deleteSelected", {
											count: selectedScenes.size,
										})}
									</Button>
								}
							/>
						)}
					</div>
					{scenes.length === 0 ? (
						<div className="text-kb-xs text-muted-foreground">
							{t("studio.scenes.empty")}
						</div>
					) : (
						<div className="space-y-1">
							{scenes.map((scene) => {
								const isRenaming = renamingId === scene.id;
								if (isRenaming) {
									return (
										<input
											key={scene.id}
											autoFocus
											value={renameDraft}
											onChange={(e) => setRenameDraft(e.target.value)}
											onBlur={() => commitRename(scene.id)}
											onKeyDown={(e) => {
												if (e.key === "Enter") commitRename(scene.id);
												else if (e.key === "Escape") setRenamingId(null);
											}}
											className="h-8 w-full rounded-md border border-primary bg-background px-2 text-kb-xs text-foreground outline-none"
										/>
									);
								}
								return (
									<div key={scene.id} className="flex items-center gap-1">
										<Button
											variant="outline"
											className={cn(
												"h-8 min-w-0 flex-1 justify-between font-normal",
												currentScene?.id === scene.id &&
													!isSelectMode &&
													"border-primary !text-primary",
												isSelectMode &&
													selectedScenes.has(scene.id) &&
													"bg-accent border-border",
											)}
											onClick={() => handleSceneSwitch(scene.id)}
											onDoubleClick={() => !isSelectMode && startRename(scene.id, scene.name)}
										>
											<span className="min-w-0 truncate">{scene.name}</span>
											<div className="flex items-center gap-2">
												{((isSelectMode && selectedScenes.has(scene.id)) ||
													(!isSelectMode && currentScene?.id === scene.id)) && (
													<Check className="size-4" />
												)}
											</div>
										</Button>
										{!isSelectMode && (
											<Button
												variant="ghost"
												size="icon"
												className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
												onClick={() => startRename(scene.id, scene.name)}
												title={t("studio.scenes.sheet.renameHint")}
												aria-label={t("studio.scenes.renameAria", {
													name: scene.name,
												})}
											>
												<Pencil className="size-3.5" />
											</Button>
										)}
									</div>
								);
							})}
						</div>
					)}
				</div>
			</SheetContent>
		</Sheet>
	);
}

function DeleteDialog({
	count,
	onDelete,
	disabled,
	trigger,
}: {
	count: number;
	onDelete: () => void;
	disabled?: boolean;
	trigger: React.ReactNode;
}) {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);

	const handleDelete = () => {
		onDelete();
		setOpen(false);
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>{trigger}</DialogTrigger>
			<DialogContent className="max-w-sm">
				<DialogHeader>
					<DialogTitle>
						{t("studio.scenes.sheet.deleteDialogTitle")}
					</DialogTitle>
					<DialogDescription>
						{t("studio.scenes.sheet.deleteDialogDescription", { count })}
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button
						variant="outline"
						size="sm"
						className="h-8"
						onClick={() => setOpen(false)}
					>
						{t("studio.scenes.sheet.cancel")}
					</Button>
					<Button
						variant="destructive"
						size="sm"
						className="h-8"
						onClick={handleDelete}
						disabled={disabled}
					>
						{t("studio.scenes.deleteConfirmAction")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
