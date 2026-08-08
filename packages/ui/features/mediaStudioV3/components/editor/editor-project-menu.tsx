import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FaDiscord } from "react-icons/fa6";
import Link from "@v3/compat/next-link";
import Image from "@v3/compat/next-image";
import { useRouter } from "@v3/compat/next-navigation";
import { isCreatorEmbeddedStudio } from "@v3/compat/studio-runtime";
import { RenameProjectDialog } from "@v3/project/components/rename-project-dialog";
import { DeleteProjectDialog } from "@v3/project/components/delete-project-dialog";
import { StudioProjectPickerDialog } from "@v3/project/components/studio-project-picker-dialog";
import { ShortcutsDialog } from "@v3/actions/components/shortcuts-dialog";
import { BRAND_NAME, DEFAULT_LOGO_URL } from "@v3/site/brand";
import { SOCIAL_LINKS } from "@v3/site/social";
import { useEditor } from "@v3/editor/use-editor";
import { CommandIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import {
	FolderOpen,
	LogOut,
	Pencil,
	Plus,
	Trash2,
} from "@ui/icons/lucide";
import { toast } from "sonner";
import { Button } from "../ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "../ui/dropdown-menu";

export function EditorProjectMenu({
	allowProjectNavigation,
}: {
	allowProjectNavigation: boolean;
}) {
	const { t } = useTranslation();
	const [openDialog, setOpenDialog] = useState<
		"delete" | "rename" | "shortcuts" | "open" | null
	>(null);
	const embedded = isCreatorEmbeddedStudio();
	const [isExiting, setIsExiting] = useState(false);
	const router = useRouter();
	const editor = useEditor();
	const activeProject = useEditor((value) => value.project.getActiveOrNull());

	const handleExit = async () => {
		if (isExiting) return;
		setIsExiting(true);

		try {
			await editor.project.prepareExit();
			if (embedded) {
				const newId = await editor.project.createNewProject({
					name: t("studio.projectUi.header.untitled"),
				});
				await editor.project.loadProject({ id: newId });
				return;
			}
			editor.project.closeProject();
			router.push("/projects");
		} catch (error) {
			console.error("Failed to prepare project exit:", error);
			if (!embedded) {
				editor.project.closeProject();
				router.push("/projects");
			}
		} finally {
			setIsExiting(false);
		}
	};

	const handleSaveProjectName = async (newName: string) => {
		const name = newName.trim();
		if (!activeProject || !name || name === activeProject.metadata.name) {
			setOpenDialog(null);
			return;
		}

		try {
			await editor.project.renameProject({
				id: activeProject.metadata.id,
				name,
			});
		} catch (error) {
			toast.error(t("studio.projectUi.header.renameFailed"), {
				description:
					error instanceof Error
						? error.message
						: t("studio.projectUi.header.retry"),
			});
		} finally {
			setOpenDialog(null);
		}
	};

	const handleDeleteProject = async () => {
		if (!activeProject) return;

		try {
			await editor.project.deleteProjects({
				ids: [activeProject.metadata.id],
			});
			router.push("/projects");
		} catch (error) {
			toast.error(t("studio.projectUi.header.deleteFailed"), {
				description:
					error instanceof Error
						? error.message
						: t("studio.projectUi.header.retry"),
			});
		} finally {
			setOpenDialog(null);
		}
	};

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						variant="ghost"
						size="icon"
						className="size-[26px] rounded-md p-0 hover:bg-transparent"
						title={BRAND_NAME}
					>
						{DEFAULT_LOGO_URL ? (
							<span className="grid size-[26px] place-items-center overflow-hidden rounded-md bg-primary text-kb-2xs font-bold text-primary-foreground">
								<Image
									src={DEFAULT_LOGO_URL}
									alt={t("studio.projectUi.header.projectThumbnail")}
									width={26}
									height={26}
									className="size-[26px] object-cover"
								/>
							</span>
						) : (
							<span className="grid size-[26px] place-items-center rounded-md">
								<svg
									viewBox="0 0 64 64"
									className="size-[22px]"
									xmlns="http://www.w3.org/2000/svg"
									aria-hidden
								>
									<mask id="kg-moon-mark">
										<rect width="64" height="64" fill="#000" />
										<circle cx="32" cy="32" r="23" fill="#fff" />
										<circle cx="43" cy="24" r="20" fill="#000" />
									</mask>
									<circle cx="32" cy="32" r="23" fill="#fff" mask="url(#kg-moon-mark)" />
									<circle cx="43" cy="19" r="3.6" fill="#fff" />
								</svg>
							</span>
						)}
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="start" className="z-100 w-44">
					{embedded && allowProjectNavigation ? (
						<DropdownMenuItem
							onClick={() => setOpenDialog("open")}
							icon={<FolderOpen className="text-sky-400" />}
						>
							{t("studio.projectUi.header.openProject")}
						</DropdownMenuItem>
					) : null}
					{allowProjectNavigation ? (
						<DropdownMenuItem
							onClick={handleExit}
							disabled={isExiting}
							icon={
								embedded
									? <Plus className="text-emerald-400" />
									: <LogOut className="text-amber-400" />
							}
						>
							{t(
								embedded
									? "studio.projectUi.header.newProject"
									: "studio.projectUi.header.exitProject",
							)}
						</DropdownMenuItem>
					) : null}
					<DropdownMenuSeparator />
					<DropdownMenuItem
						disabled={!activeProject}
						onClick={() => setOpenDialog("rename")}
						icon={<Pencil className="text-violet-400" />}
					>
						{t("studio.projectUi.header.renameProject")}
					</DropdownMenuItem>
					<DropdownMenuItem
						disabled={!activeProject}
						onClick={() => setOpenDialog("delete")}
						icon={<Trash2 />}
						variant="destructive"
					>
						{t("studio.projectUi.header.deleteProject")}
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					<DropdownMenuItem
						onClick={() => setOpenDialog("shortcuts")}
						icon={
							<HugeiconsIcon
								icon={CommandIcon}
								className="text-amber-400"
							/>
						}
					>
						{t("studio.projectUi.header.shortcuts")}
					</DropdownMenuItem>
					<DropdownMenuItem
						asChild
						icon={<FaDiscord className="size-4! text-indigo-400" />}
					>
						<Link
							href={SOCIAL_LINKS.discord}
							target="_blank"
							rel="noopener noreferrer"
						>
							Discord
						</Link>
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<RenameProjectDialog
				isOpen={openDialog === "rename"}
				onOpenChange={(isOpen) => setOpenDialog(isOpen ? "rename" : null)}
				onConfirm={handleSaveProjectName}
				projectName={activeProject?.metadata.name || ""}
			/>
			<DeleteProjectDialog
				isOpen={openDialog === "delete"}
				onOpenChange={(isOpen) => setOpenDialog(isOpen ? "delete" : null)}
				onConfirm={handleDeleteProject}
				projectNames={[activeProject?.metadata.name || ""]}
			/>
			<ShortcutsDialog
				isOpen={openDialog === "shortcuts"}
				onOpenChange={(isOpen) => setOpenDialog(isOpen ? "shortcuts" : null)}
			/>
			{embedded && allowProjectNavigation ? (
				<StudioProjectPickerDialog
					open={openDialog === "open"}
					onOpenChange={(isOpen) => setOpenDialog(isOpen ? "open" : null)}
				/>
			) : null}
		</>
	);
}
