
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
	type KeyboardShortcut,
	useKeyboardShortcutsHelp,
} from "@v3/actions/use-keyboard-shortcuts-help";
import { useKeybindingsStore } from "@v3/actions/keybindings-store";
import { Button } from "@v3/components/ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@v3/components/ui/dialog";

export function ShortcutsDialog({
	isOpen,
	onOpenChange,
}: {
	isOpen: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { t } = useTranslation();
	const [recordingShortcut, setRecordingShortcut] =
		useState<KeyboardShortcut | null>(null);

	const {
		updateKeybinding,
		removeKeybinding,
		getKeybindingString,
		validateKeybinding,
		getKeybindingsForAction,
		setIsRecording,
		resetToDefaults,
		isRecording,
	} = useKeybindingsStore();

	const { shortcuts } = useKeyboardShortcutsHelp();

	const categories = Array.from(new Set(shortcuts.map((s) => s.category)));

	useEffect(() => {
		if (!isRecording || !recordingShortcut) return;

		const handleKeyDown = (e: KeyboardEvent) => {
			e.preventDefault();
			e.stopPropagation();

			const keyString = getKeybindingString(e);
			if (keyString) {
				const conflict = validateKeybinding({
					key: keyString,
					action: recordingShortcut.action,
				});
				if (conflict) {
					const action = t(
						`studio.shortcutsDialog.actions.${conflict.existingAction}`,
						{ defaultValue: conflict.existingAction },
					);
					toast.error(t("studio.shortcutsDialog.conflict", {
						key: keyString,
						action,
					}));
					setRecordingShortcut(null);
					setIsRecording(false);
					return;
				}

				const oldKeys = getKeybindingsForAction(recordingShortcut.action);
				for (const key of oldKeys) {
					removeKeybinding(key);
				}

				updateKeybinding({
					key: keyString,
					action: recordingShortcut.action,
				});

				setIsRecording(false);
				setRecordingShortcut(null);
			}
		};

		const handleClickOutside = () => {
			setRecordingShortcut(null);
			setIsRecording(false);
		};

		document.addEventListener("keydown", handleKeyDown);
		document.addEventListener("click", handleClickOutside);

		return () => {
			document.removeEventListener("keydown", handleKeyDown);
			document.removeEventListener("click", handleClickOutside);
		};
	}, [
		recordingShortcut,
		getKeybindingString,
		updateKeybinding,
		removeKeybinding,
		validateKeybinding,
		getKeybindingsForAction,
		setIsRecording,
		isRecording,
		t,
	]);

	const handleStartRecording = (shortcut: KeyboardShortcut) => {
		setRecordingShortcut(shortcut);
		setIsRecording(true);
	};

	const handleOpenChange = (open: boolean) => {
		if (!open) {
			setRecordingShortcut(null);
			setIsRecording(false);
		}
		onOpenChange(open);
	};

	return (
		<Dialog open={isOpen} onOpenChange={handleOpenChange}>
			<DialogContent className="flex max-h-[72vh] max-w-xl flex-col p-0">
				<DialogHeader>
					<DialogTitle>{t("studio.shortcutsDialog.title")}</DialogTitle>
				</DialogHeader>

				<DialogBody className="scrollbar-thin grow overflow-y-auto">
					<div className="flex flex-col gap-3">
						{categories.map((category) => (
							<div key={category} className="flex flex-col gap-0.5">
								<h3 className="px-1 text-kb-xs font-medium text-muted-foreground">
									{t(`studio.shortcutsDialog.categories.${category}`, {
										defaultValue: category,
									})}
								</h3>
								<div className="flex flex-col gap-0.5">
									{shortcuts
										.filter((shortcut) => shortcut.category === category)
										.map((shortcut) => (
											<ShortcutItem
												key={shortcut.action}
												shortcut={shortcut}
												description={t(
													`studio.shortcutsDialog.actions.${shortcut.action}`,
													{ defaultValue: shortcut.description },
												)}
												orLabel={t("studio.shortcutsDialog.or")}
												recordingTitle={t("studio.shortcutsDialog.recording")}
												editTitle={t("studio.shortcutsDialog.edit")}
												isRecording={
													shortcut.action === recordingShortcut?.action
												}
												onStartRecording={() => handleStartRecording(shortcut)}
											/>
										))}
								</div>
							</div>
						))}
					</div>
				</DialogBody>
				<DialogFooter>
					<Button
						variant="outline"
						size="sm"
						className="h-8"
						onClick={resetToDefaults}
					>
						{t("studio.shortcutsDialog.reset")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function ShortcutItem({
	shortcut,
	description,
	orLabel,
	recordingTitle,
	editTitle,
	isRecording,
	onStartRecording,
}: {
	shortcut: KeyboardShortcut;
	description: string;
	orLabel: string;
	recordingTitle: string;
	editTitle: string;
	isRecording: boolean;
	onStartRecording: (params: { shortcut: KeyboardShortcut }) => void;
}) {
	const displayKeys = shortcut.keys.filter((key: string) => {
		if (
			key.includes("Cmd") &&
			shortcut.keys.includes(key.replace("Cmd", "Ctrl"))
		)
			return false;

		return true;
	});

	return (
		<div className="flex min-h-8 items-center justify-between gap-2 rounded px-1 hover:bg-accent/50">
			<div className="flex min-w-0 flex-1 items-center gap-1.5">
				{shortcut.icon && (
					<div className="text-muted-foreground">{shortcut.icon}</div>
				)}
				<span className="truncate text-kb-xs">{description}</span>
			</div>
			<div className="flex shrink-0 items-center gap-1">
				{displayKeys.map((key: string, index: number) => (
					<div key={key} className="flex items-center gap-1">
						<div className="flex items-center gap-0.5">
							{key.split("+").map((keyPart: string, partIndex: number) => {
								const keyId = `${shortcut.id}-${index}-${partIndex}`;
								return (
									<EditableShortcutKey
										key={keyId}
										isRecording={isRecording}
										recordingTitle={recordingTitle}
										editTitle={editTitle}
										onStartRecording={() => onStartRecording({ shortcut })}
									>
										{keyPart}
									</EditableShortcutKey>
								);
							})}
						</div>
						{index < displayKeys.length - 1 && (
							<span className="text-kb-2xs text-muted-foreground">{orLabel}</span>
						)}
					</div>
				))}
			</div>
		</div>
	);
}

function EditableShortcutKey({
	children,
	isRecording,
	recordingTitle,
	editTitle,
	onStartRecording,
}: {
	children: React.ReactNode;
	isRecording: boolean;
	recordingTitle: string;
	editTitle: string;
	onStartRecording: () => void;
}) {
	const handleClick = (e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		onStartRecording();
	};

	return (
		<Button
			variant="outline"
			size="sm"
			className="h-6 min-w-6 px-1.5 font-mono text-kb-2xs"
			onClick={handleClick}
			title={isRecording ? recordingTitle : editTitle}
		>
			{children}
		</Button>
	);
}
