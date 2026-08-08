import { useEffect, useRef, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { createPortal } from "react-dom";
import { useStudioChromeSlots } from "@ui/features/mediaStudio/shell/studioChromeContext";
import { ExportButton } from "./export-button";
import { FeedbackPopover } from "@v3/feedback/components/feedback-popover";
import {
	getStudioRuntimeCapabilities,
	isCreatorEmbeddedStudio,
} from "@v3/compat/studio-runtime";
import { toast } from "sonner";
import { useEditor } from "@v3/editor/use-editor";
import { cn } from "@v3/utils/ui";
import { ScenesDropdown } from "./ScenesDropdown";
import { EditorProjectMenu } from "./editor-project-menu";
import { frameRateToFloat } from "@v3/fps/utils";
import { PreviewTransportCompact } from "@v3/preview/components/toolbar";

export function EditorHeader({
	lumina = false,
	openExportOnMount = false,
	onProjectNameChange,
}: {
	lumina?: boolean;
	openExportOnMount?: boolean;
	onProjectNameChange?: (name: string) => void | Promise<void>;
}) {
	const embedded = isCreatorEmbeddedStudio();
	const { internalProjectNavigation } = getStudioRuntimeCapabilities();
	const chrome = useStudioChromeSlots();

	const titlebarActions = (
		<nav className="studio-editor-header-actions studio-titlebar-actions flex shrink-0 items-center gap-1">
			<ScenesDropdown />
			<ExportButton openOnMount={openExportOnMount} />
		</nav>
	);

	const header = (
		<header className="studio-editor-header flex h-[52px] shrink-0 items-center gap-3 px-3">
			<div className="flex min-w-0 flex-1 items-center gap-2.5">
				<EditorProjectMenu allowProjectNavigation={internalProjectNavigation} />
				<ProjectIdentity lumina={lumina} onProjectNameChange={onProjectNameChange} />
			</div>
			{embedded && !chrome?.rightSlot ? titlebarActions : null}
			{embedded ? (
				<FeedbackPopover />
			) : (
				<>
					{titlebarActions}
					<span className="h-5 w-px bg-border" />
					<FeedbackPopover />
				</>
			)}
		</header>
	);

	if (embedded) {
		if (!chrome) return header;
		return (
			<>
				{chrome.leftSlot ? createPortal(
					<div className="media-studio-v3-root flex h-full items-center gap-1.5" data-theme="dark">
						<EditorProjectMenu allowProjectNavigation={internalProjectNavigation} />
						<ProjectIdentity compact lumina={lumina} onProjectNameChange={onProjectNameChange} />
					</div>,
					chrome.leftSlot,
				) : null}
				{chrome.centerSlot ? createPortal(
					<div className="media-studio-v3-root flex h-full items-center" data-theme="dark">
						<PreviewTransportCompact />
					</div>,
					chrome.centerSlot,
				) : null}
				{chrome.rightSlot ? createPortal(
					<div className="media-studio-v3-root flex h-full items-center" data-theme="dark">
						{titlebarActions}
					</div>,
					chrome.rightSlot,
				) : null}
			</>
		);
	}

	return header;
}

/**
 * Project name + sub-label "WxH · fps · saved time" gộp 1 stack.
 * Click name → inline edit (giữ behavior cũ).
 */
function ProjectIdentity({
	compact = false,
	lumina = false,
	onProjectNameChange,
}: {
	compact?: boolean;
	lumina?: boolean;
	onProjectNameChange?: (name: string) => void | Promise<void>;
}) {
	const { t, i18n } = useTranslation();
	const editor = useEditor();
	const activeProject = useEditor((e) => e.project.getActiveOrNull());
	const [isEditing, setIsEditing] = useState(false);
	const inputRef = useRef<HTMLInputElement>(null);
	const originalNameRef = useRef("");
	const [, forceTick] = useState(0);
	const locale = i18n.resolvedLanguage || i18n.language;

	const projectName = activeProject?.metadata.name || "";
	const settings = activeProject?.settings;
	const updatedAt = activeProject?.metadata.updatedAt;
	const scenes = activeProject?.scenes ?? [];
	const sequenceNumber = Math.max(
		0,
		scenes.findIndex((scene) => scene.id === activeProject?.currentSceneId),
	) + 1;

	useEffect(() => {
		const timer = window.setInterval(() => {
			if (
				typeof document === "undefined" ||
				document.visibilityState === "visible"
			) {
				forceTick((value) => value + 1);
			}
		}, 30_000);
		return () => window.clearInterval(timer);
	}, []);

	const subLabel = (() => {
		const parts: string[] = [];
		if (settings?.canvasSize) {
			parts.push(`${settings.canvasSize.width} × ${settings.canvasSize.height}`);
		}
		if (settings?.fps) {
			const fpsNum = frameRateToFloat(settings.fps);
			const fpsLabel = Number.isInteger(fpsNum) ? String(fpsNum) : fpsNum.toFixed(2);
			parts.push(`${fpsLabel} fps`);
		}
		if (updatedAt) {
			parts.push(
				t("studio.projectUi.header.saved", {
					time: formatRelative(new Date(updatedAt), locale, t),
				}),
			);
		}
		return parts.join(" · ");
	})();

	const startEditing = () => {
		if (isEditing) return;
		originalNameRef.current = projectName;
		setIsEditing(true);
		requestAnimationFrame(() => inputRef.current?.select());
	};

	const saveEdit = async () => {
		if (!inputRef.current || !activeProject) return;
		const newName = inputRef.current.value.trim();
		setIsEditing(false);
		if (!newName) {
			inputRef.current.value = originalNameRef.current;
			return;
		}
		if (newName !== originalNameRef.current) {
			try {
				await editor.project.renameProject({
					id: activeProject.metadata.id,
					name: newName,
				});
				if (
					onProjectNameChange &&
					editor.project.getActiveOrNull()?.metadata.name === newName
				) {
					await onProjectNameChange(newName);
				}
			} catch (error) {
				toast.error(t("studio.projectUi.header.renameFailed"), {
					description:
						error instanceof Error
							? error.message
							: t("studio.projectUi.header.retry"),
				});
			}
		}
	};

	const handleKeyDown = (event: React.KeyboardEvent) => {
		if (event.key === "Enter") {
			event.preventDefault();
			inputRef.current?.blur();
		} else if (event.key === "Escape") {
			event.preventDefault();
			if (inputRef.current) {
				inputRef.current.value = originalNameRef.current;
				inputRef.current.setSelectionRange(0, 0);
			}
			setIsEditing(false);
			inputRef.current?.blur();
		}
	};

	if (compact) {
		const line = [projectName, subLabel].filter(Boolean).join(" · ");
		return (
			<div className={cn(
				"min-w-0 max-w-[min(42vw,320px)]",
				lumina ? "studio-lumina-project-identity flex items-center gap-1.5" : "flex items-center",
			)}>
				<input
					ref={inputRef}
					type="text"
					defaultValue={projectName}
					readOnly={!isEditing}
					onClick={startEditing}
					onBlur={saveEdit}
					onKeyDown={handleKeyDown}
					title={line}
					className={cn(
						"h-7 min-w-0 max-w-full truncate px-1 text-kb-xs font-semibold rounded-sm bg-transparent outline-none cursor-pointer hover:bg-accent hover:text-accent-foreground",
						isEditing && "ring-1 ring-ring cursor-text bg-background hover:bg-background",
					)}
				/>
				{lumina ? (
					<span>
						{"· "}
						{t("studio.projectUi.header.sequence", {
							number: String(sequenceNumber).padStart(2, "0"),
						})}
					</span>
				) : null}
			</div>
		);
	}

	return (
		<div className="flex flex-col leading-tight min-w-0">
			<input
				ref={inputRef}
				type="text"
				defaultValue={projectName}
				readOnly={!isEditing}
				onClick={startEditing}
				onBlur={saveEdit}
				onKeyDown={handleKeyDown}
				style={{ fieldSizing: "content" } as React.CSSProperties}
				className={cn(
					"h-5 px-1.5 text-kb-sm font-semibold rounded-sm bg-transparent outline-none cursor-pointer hover:bg-accent hover:text-accent-foreground",
					isEditing &&
						"ring-1 ring-ring cursor-text bg-background hover:bg-background",
				)}
			/>
			{subLabel && (
				<span className="px-1.5 text-kb-xs text-muted-foreground truncate">
					{subLabel}
				</span>
			)}
		</div>
	);
}

/** Relative saved time theo locale hiện tại. */
function formatRelative(date: Date, locale: string, t: TFunction): string {
	const ms = Date.now() - date.getTime();
	const sec = Math.floor(ms / 1000);
	if (sec < 30) return t("studio.projectUi.header.justNow");
	if (sec < 60) {
		return t("studio.projectUi.header.secondsAgo", { count: sec });
	}
	const min = Math.floor(sec / 60);
	if (min < 60) {
		return t("studio.projectUi.header.minutesAgo", { count: min });
	}
	const hr = Math.floor(min / 60);
	if (hr < 24) {
		return t("studio.projectUi.header.hoursAgo", { count: hr });
	}
	return date.toLocaleDateString(locale, {
		day: "2-digit",
		month: "2-digit",
	});
}
