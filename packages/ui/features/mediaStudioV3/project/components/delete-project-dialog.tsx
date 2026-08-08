import { Button } from "@v3/components/ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@v3/components/ui/dialog";
import { Label } from "@v3/components/ui/label";
import { Input } from "@v3/components/ui/input";
import { AlertTriangle } from "@ui/icons/lucide";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

export function DeleteProjectDialog({
	isOpen,
	onOpenChange,
	onConfirm,
	projectNames,
}: {
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
	onConfirm: () => void;
	projectNames: string[];
}) {
	const { t } = useTranslation();
	const count = projectNames.length;
	const isSingle = count === 1;
	const singleName = isSingle ? projectNames[0] : null;
	const [confirmation, setConfirmation] = useState("");
	const isConfirmed = confirmation === "DELETE";

	useEffect(() => {
		if (isOpen) setConfirmation("");
	}, [isOpen]);

	return (
		<Dialog open={isOpen} onOpenChange={onOpenChange}>
			<DialogContent
				className="sm:max-w-[400px]"
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					event.stopPropagation();
				}}
			>
				<DialogHeader>
					<DialogTitle className="truncate" title={singleName || undefined}>
						{t(
							singleName
								? "studio.projectUi.delete.singleTitle"
								: "studio.projectUi.delete.multiTitle",
							{ name: singleName, count },
						)}
					</DialogTitle>
				</DialogHeader>
				<DialogBody className="gap-2">
					<div className="flex items-start gap-1.5 text-kb-xs text-destructive">
						<AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
						<span>
							{t(
								singleName
									? "studio.projectUi.delete.warningSingle"
									: "studio.projectUi.delete.warningMulti",
								{ name: singleName, count },
							)}
						</span>
					</div>
					<div className="flex flex-col gap-1.5">
						<Label className="text-kb-xs text-muted-foreground">
							{t("studio.projectUi.delete.confirmLabel")}
						</Label>
						<Input
							type="text"
							value={confirmation}
							onChange={(event) => setConfirmation(event.target.value)}
							placeholder="DELETE"
							className="h-8"
							variant="destructive"
						/>
					</div>
				</DialogBody>
				<DialogFooter>
					<Button className="h-8" variant="outline" onClick={() => onOpenChange(false)}>
						{t("common.cancel")}
					</Button>
					<Button
						className="h-8"
						variant="destructive"
						disabled={!isConfirmed}
						onClick={onConfirm}
					>
						{t("studio.projectUi.delete.action")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
