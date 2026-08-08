import { Button } from "@v3/components/ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@v3/components/ui/dialog";
import { Input } from "@v3/components/ui/input";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Label } from "@v3/components/ui/label";

export function RenameProjectDialog({
	isOpen,
	onOpenChange,
	onConfirm,
	projectName,
}: {
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
	onConfirm: (newName: string) => void;
	projectName: string;
}) {
	const { t } = useTranslation();
	const [name, setName] = useState(projectName);

	const handleOpenChange = (open: boolean) => {
		if (open) {
			setName(projectName);
		}
		onOpenChange(open);
	};

	return (
		<Dialog open={isOpen} onOpenChange={handleOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t("studio.projectUi.rename.title")}</DialogTitle>
				</DialogHeader>

				<DialogBody className="gap-2">
					<Label className="text-kb-xs">
						{t("studio.projectUi.rename.label")}
					</Label>
					<Input
						value={name}
						onChange={(e) => setName(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								onConfirm(name);
							}
						}}
						placeholder={t("studio.projectUi.rename.placeholder")}
						className="h-8"
					/>
				</DialogBody>

				<DialogFooter>
					<Button
						variant="outline"
						onClick={(e) => {
							e.preventDefault();
							e.stopPropagation();
							onOpenChange(false);
						}}
					>
						{t("common.cancel")}
					</Button>
					<Button className="h-8" onClick={() => onConfirm(name)}>
						{t("studio.projectUi.rename.action")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
