import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "@ui/icons/lucide";
import { storageService } from "@v3/services/storage/service";
import type { TProjectMetadata } from "@v3/project/types";
import { useEditor } from "@v3/editor/use-editor";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@v3/components/ui/dialog";
import { Button } from "@v3/components/ui/button";
import { cn } from "@v3/utils/ui";

interface Props {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

function formatWhen(d: Date, locale: string): string {
	try {
		return d.toLocaleString(locale, {
			day: "2-digit",
			month: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
		});
	} catch {
		return "";
	}
}

export function StudioProjectPickerDialog({ open, onOpenChange }: Props) {
	const { t, i18n } = useTranslation();
	const editor = useEditor();
	const [projects, setProjects] = useState<TProjectMetadata[]>([]);
	const [loading, setLoading] = useState(false);
	const [openingId, setOpeningId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	const refresh = useCallback(async () => {
		setLoading(true);
		setError(null);
		try {
			await editor.project.loadAllProjects();
			const list = editor.project.getSavedProjects();
			setProjects(
				[...list].sort(
					(a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
				),
			);
		} catch (err) {
			setError(err instanceof Error ? err.message : t("studio.projectUi.picker.loadFailed"));
			try {
				const meta = await storageService.loadAllProjectsMetadata();
				setProjects(
					meta.sort(
						(a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
					),
				);
			} catch {
				setProjects([]);
			}
		} finally {
			setLoading(false);
		}
	}, [editor.project, t]);

	useEffect(() => {
		if (open) void refresh();
	}, [open, refresh]);

	const openProject = async (id: string) => {
		setOpeningId(id);
		setError(null);
		try {
			await editor.project.loadProject({ id });
			onOpenChange(false);
		} catch (err) {
			setError(err instanceof Error ? err.message : t("studio.projectUi.picker.openFailed"));
		} finally {
			setOpeningId(null);
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-w-md">
				<DialogHeader>
					<DialogTitle>{t("studio.projectUi.picker.title")}</DialogTitle>
				</DialogHeader>
				<DialogBody className="space-y-2">
					{error ? (
						<p className="text-destructive text-kb-xs">{error}</p>
					) : null}
					{loading ? (
						<div className="flex items-center justify-center gap-1.5 py-4 text-kb-xs text-muted-foreground">
							<Loader2 className="size-4 animate-spin" />
							{t("studio.projectUi.picker.loading")}
						</div>
					) : projects.length === 0 ? (
						<p className="py-4 text-center text-kb-xs text-muted-foreground">
							{t("studio.projectUi.picker.empty")}
						</p>
					) : (
						<ul className="max-h-64 space-y-1 overflow-auto rounded border border-border p-1">
							{projects.map((p) => {
								const busy = openingId === p.id;
								return (
									<li key={p.id}>
										<button
											type="button"
											disabled={!!openingId}
											onClick={() => { void openProject(p.id); }}
											className={cn(
												"kb-focus flex h-8 w-full items-center gap-2 rounded px-2 text-left text-kb-xs hover:bg-accent",
												busy && "opacity-60",
											)}
										>
											<span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
											<span className="shrink-0 truncate text-kb-2xs text-muted-foreground">
												{p.id.slice(0, 8)} · {formatWhen(
													p.updatedAt,
													i18n.resolvedLanguage || i18n.language,
												)}
											</span>
										</button>
									</li>
								);
							})}
						</ul>
					)}
				</DialogBody>
				<DialogFooter>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={() => { void refresh(); }}
						disabled={loading}
						className="h-8"
					>
						{t("studio.projectUi.picker.refresh")}
					</Button>
					<Button
						type="button"
						variant="secondary"
						size="sm"
						onClick={() => onOpenChange(false)}
						className="h-8"
					>
						{t("common.close")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
