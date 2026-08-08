
import { useEffect, useRef, useState } from "react";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@v3/components/ui/popover";
import { Button } from "@v3/components/ui/button";
import { Progress } from "@v3/components/ui/progress";
import {
	ExportOptionList,
	ExportOptionRow,
	ExportToggleRow,
} from "./export-option-rows";
import { cn } from "@v3/utils/ui";
import {
	getExportMimeType,
	getExportFileExtension,
	downloadBuffer,
} from "@v3/export";
import { Check, Copy, Download, RotateCcw } from "@ui/icons/lucide";
import type { ExportFormat, ExportQuality } from "@v3/export";
import { FPS_PRESETS } from "@v3/fps/presets";
import { floatToFrameRate, frameRateToFloat } from "@v3/fps/utils";
import {
	Section,
	SectionContent,
	SectionHeader,
	SectionTitle,
} from "@v3/components/section";
import { useEditor } from "@v3/editor/use-editor";
import { DEFAULT_EXPORT_OPTIONS } from "@v3/export/defaults";
import { toast } from "sonner";
import type { AutoEditStudioContext } from "@v3/agent/autoEditAgentPanel/types";
import { StillExportPanel } from "./still-export-panel";

async function saveExportToLibrary({
	buffer,
	filename,
	mimeType,
}: {
	buffer: ArrayBuffer;
	filename: string;
	mimeType: string;
}): Promise<{
	success: boolean;
	outputPath?: string;
	error?: string;
	cancelled?: boolean;
	libraryWarning?: string;
} | null> {
	const creator = (globalThis as any).creator;
	try {
		if (creator?.autoEdit?.saveStudioExport) {
			return await creator.autoEdit.saveStudioExport({ buffer, fileName: filename, mimeType });
		}
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : String(error),
		};
	}
	return null;
}

export function ExportButton({
	autoEditContext,
	openOnMount = false,
}: {
	autoEditContext?: AutoEditStudioContext;
	openOnMount?: boolean;
}) {
	const [isExportPopoverOpen, setIsExportPopoverOpen] = useState(false);
	const openedOnMount = useRef(false);
	const editor = useEditor();
	const activeProject = useEditor((e) => e.project.getActiveOrNull());
	const hasProject = !!activeProject;
	const isExporting = useEditor((e) => e.project.getExportState().isExporting);
	useEffect(() => {
		if (!openOnMount || !hasProject || openedOnMount.current) return;
		openedOnMount.current = true;
		setIsExportPopoverOpen(true);
	}, [hasProject, openOnMount]);

	const handlePopoverOpenChange = ({ open }: { open: boolean }) => {
		if (!open) {
			// Đang xuất → KHÔNG đóng/huỷ khi mất focus hay bấm ra ngoài: export là
			// vòng render từng frame trong renderer, chỉ nút "Huỷ" mới dừng. Trước:
			// đóng popover = cancelExport() ⇒ chuyển sang app/cửa sổ khác là mất bản
			// đang xuất. Chỉ nút Huỷ mới được dừng render.
			if (isExporting) return;
			editor.project.clearExportState();
		}
		setIsExportPopoverOpen(open);
	};

	return (
		<Popover
			open={isExportPopoverOpen}
			onOpenChange={(open) => handlePopoverOpenChange({ open })}
		>
			<PopoverTrigger asChild>
				<button
					type="button"
					className={cn(
						"studio-export-titlebar-btn studio-pressable grid size-7 shrink-0 place-items-center rounded-md",
						hasProject ? "cursor-pointer" : "cursor-not-allowed opacity-50",
					)}
					onClick={hasProject ? () => setIsExportPopoverOpen(true) : undefined}
					disabled={!hasProject}
					onKeyDown={(event) => {
						if (hasProject && (event.key === "Enter" || event.key === " ")) {
							event.preventDefault();
							setIsExportPopoverOpen(true);
						}
					}}
				>
					<Download className="size-4" strokeWidth={1.75} />
					<span className="studio-export-titlebar-label hidden" aria-hidden>Export</span>
					<span className="sr-only">Xuất</span>
				</button>
			</PopoverTrigger>
			{hasProject && (
				<ExportPopover
					autoEditContext={autoEditContext}
					onOpenChange={setIsExportPopoverOpen}
				/>
			)}
		</Popover>
	);
}

function ExportPopover({
	autoEditContext,
	onOpenChange,
}: {
	autoEditContext?: AutoEditStudioContext;
	onOpenChange: (open: boolean) => void;
}) {
	const editor = useEditor();
	const activeProject = useEditor((e) => e.project.getActiveOrNull());
	const exportState = useEditor((e) => e.project.getExportState());
	const { isExporting, progress, result: exportResult } = exportState;
	const [format, setFormat] = useState<ExportFormat>(
		DEFAULT_EXPORT_OPTIONS.format,
	);
	const [quality, setQuality] = useState<ExportQuality>(
		DEFAULT_EXPORT_OPTIONS.quality,
	);
	const [shouldIncludeAudio, setShouldIncludeAudio] = useState<boolean>(
		DEFAULT_EXPORT_OPTIONS.includeAudio ?? true,
	);
	const [exportKind, setExportKind] = useState<"video" | "image">("video");
	// FPS override — default theo project settings, user có thể override khi export
	// (vd dự án 30fps muốn xuất slow-mo 60fps, hoặc giảm 24fps cho cinematic).
	const projectFpsNum = activeProject
		? Math.round(frameRateToFloat(activeProject.settings.fps))
		: 30;
	const [fpsOverride, setFpsOverride] = useState<string>(String(projectFpsNum));

	const handleExport = async () => {
		if (!activeProject) return;
		const verifySources = (globalThis as any).creator?.autoEdit?.verifyStudioExportSources;
		if (typeof verifySources === "function") {
			try {
				await verifySources();
			} catch (error) {
				const detail = error instanceof Error ? error.message : String(error);
				toast.error(`Không thể xuất video: ${detail}`);
				return;
			}
		}

		const fpsNum = Number(fpsOverride);
		const exportFps = Number.isFinite(fpsNum) && fpsNum > 0
			? floatToFrameRate(fpsNum)
			: activeProject.settings.fps;

		const result = await editor.project.export({
			options: {
				format,
				quality,
				fps: exportFps,
				includeAudio: shouldIncludeAudio,
			},
		});

		if (result.cancelled) {
			editor.project.clearExportState();
			return;
		}

		if (result.success && result.buffer) {
			const filename = `${activeProject.metadata.name}${getExportFileExtension({ format })}`;
			const mimeType = getExportMimeType({ format });
			const saved = await saveExportToLibrary({
				buffer: result.buffer,
				filename,
				mimeType,
			});
			if (saved?.cancelled) {
				editor.project.clearExportState();
				onOpenChange(false);
				return;
			}
			let savedOutputPath: string | undefined;

			if (saved?.success && saved.outputPath) {
				savedOutputPath = saved.outputPath;
				const layoutHint =
					(saved as { exportLayout?: { autoRenderedFolder?: string } }).exportLayout
						?.autoRenderedFolder;
				const description = layoutHint
					? `${saved.outputPath}\n(Thư mục chuẩn: ${layoutHint})`
					: saved.outputPath;
				if (saved.libraryWarning) {
					toast.warning(saved.libraryWarning, { description, duration: 12_000 });
				} else {
					toast.success("Đã lưu video xuất", { description, duration: 12_000 });
				}
			} else {
				downloadBuffer({
					buffer: result.buffer,
					filename,
					mimeType,
				});
				if (saved && !saved.success) {
					toast.error(saved.error || "Không lưu được vào Library, đã tải xuống trình duyệt");
				}
			}

			editor.project.clearExportState();
			onOpenChange(false);
			if (savedOutputPath) {
				autoEditContext?.onRenderDone?.(savedOutputPath);
			}
		}
	};

	const handleCancel = () => {
		editor.project.cancelExport();
	};

	return (
		<PopoverContent
			align="end"
			side="bottom"
			sideOffset={8}
			className="studio-export-popover studio-kg-panel-enter mr-2 w-80 p-0"
			onInteractOutside={(e) => {
				// Đang xuất → giữ popover (tiến trình + nút Huỷ) khi bấm ra ngoài /
				// mất focus do chuyển app. Export vẫn chạy nền.
				if (isExporting) e.preventDefault();
			}}
			onEscapeKeyDown={(e) => {
				if (isExporting) e.preventDefault();
			}}
		>
			{exportResult && !exportResult.success ? (
				<ExportError
					error={exportResult.error || "Unknown error occurred"}
					onRetry={handleExport}
				/>
			) : (
				<>
					<div className="studio-export-popover-header flex h-9 shrink-0 items-center px-3">
						<h3 className="text-kb-xs font-semibold text-foreground">
							{isExporting ? "Đang xuất..." : "Xuất dự án"}
						</h3>
					</div>

					<div className="studio-export-popover-body flex min-h-0 flex-1 flex-col">
						{!isExporting ? (
							<div className="grid grid-cols-2 gap-1 border-b border-border p-2">
								<Button size="sm" variant={exportKind === "video" ? "default" : "ghost"} onClick={() => setExportKind("video")}>Video</Button>
								<Button size="sm" variant={exportKind === "image" ? "default" : "ghost"} onClick={() => setExportKind("image")}>Ảnh</Button>
							</div>
						) : null}
						{!isExporting && exportKind === "video" && (
							<>
								<div className="studio-export-popover-scroll flex min-h-0 flex-1 flex-col">
									<Section
										collapsible
										defaultOpen
										showTopBorder={false}
									>
										<SectionHeader className="studio-export-section-header">
											<SectionTitle className="studio-export-section-title">Định dạng</SectionTitle>
										</SectionHeader>
										<SectionContent>
											<ExportOptionList>
												<ExportOptionRow
													selected={format === "mp4"}
													label="MP4 (H.264)"
													hint="Tương thích tốt nhất"
													onSelect={() => setFormat("mp4")}
												/>
												<ExportOptionRow
													selected={format === "webm"}
													label="WebM (VP9)"
													hint="File nhỏ hơn"
													onSelect={() => setFormat("webm")}
												/>
											</ExportOptionList>
										</SectionContent>
									</Section>

									<Section collapsible defaultOpen={false}>
										<SectionHeader className="studio-export-section-header">
											<SectionTitle className="studio-export-section-title">Chất lượng</SectionTitle>
										</SectionHeader>
										<SectionContent>
											<ExportOptionList>
												<ExportOptionRow
													selected={quality === "low"}
													label="Thấp"
													hint="File nhỏ nhất"
													onSelect={() => setQuality("low")}
												/>
												<ExportOptionRow
													selected={quality === "medium"}
													label="Trung bình"
													hint="Cân bằng"
													onSelect={() => setQuality("medium")}
												/>
												<ExportOptionRow
													selected={quality === "high"}
													label="Cao"
													hint="Khuyến nghị"
													onSelect={() => setQuality("high")}
												/>
												<ExportOptionRow
													selected={quality === "very_high"}
													label="Rất cao"
													hint="File lớn nhất"
													onSelect={() => setQuality("very_high")}
												/>
											</ExportOptionList>
										</SectionContent>
									</Section>

									<Section collapsible defaultOpen={false}>
										<SectionHeader className="studio-export-section-header">
											<SectionTitle className="studio-export-section-title">FPS</SectionTitle>
										</SectionHeader>
										<SectionContent>
											<ExportOptionList>
												{FPS_PRESETS.map((preset) => (
													<ExportOptionRow
														key={preset.value}
														selected={fpsOverride === preset.value}
														label={preset.label}
														hint={
															preset.value === String(projectFpsNum)
																? "Mặc định project"
																: undefined
														}
														onSelect={() => setFpsOverride(preset.value)}
													/>
												))}
											</ExportOptionList>
										</SectionContent>
									</Section>

									<Section collapsible defaultOpen={false}>
										<SectionHeader className="studio-export-section-header">
											<SectionTitle className="studio-export-section-title">Âm thanh</SectionTitle>
										</SectionHeader>
										<SectionContent>
											<ExportToggleRow
												checked={shouldIncludeAudio}
												label="Bao gồm âm thanh"
												onToggle={setShouldIncludeAudio}
											/>
										</SectionContent>
									</Section>
								</div>

								<div className="studio-export-popover-footer p-3">
									<Button
										onClick={handleExport}
										className="studio-export-cta w-full gap-2"
									>
										<Download className="size-4" strokeWidth={1.75} />
										Xuất video
									</Button>
								</div>
							</>
						)}

						{isExporting && (
							<div className="space-y-4 p-3">
								<div className="flex flex-col gap-2">
									<div className="flex items-center justify-between text-center">
										<p className="text-muted-foreground text-kb-md">
											{Math.round(progress * 100)}%
										</p>
										<p className="text-muted-foreground text-kb-md">100%</p>
									</div>
									<Progress value={progress * 100} className="w-full" />
								</div>

								<Button
									variant="outline"
									className="w-full rounded-md"
									onClick={handleCancel}
								>
									Huỷ
								</Button>
							</div>
						)}

						{!isExporting && exportKind === "image" ? (
							<div className="studio-export-popover-scroll min-h-0 flex-1">
								<StillExportPanel onSaved={() => onOpenChange(false)} />
							</div>
						) : null}
					</div>
				</>
			)}
		</PopoverContent>
	);
}

function ExportError({
	error,
	onRetry,
}: {
	error: string;
	onRetry: () => void;
}) {
	const [copied, setCopied] = useState(false);

	const handleCopy = async () => {
		await navigator.clipboard.writeText(error);
		setCopied(true);
		setTimeout(() => setCopied(false), 1000);
	};

	return (
		<div className="space-y-4 p-3">
			<div className="flex flex-col gap-1.5">
				<p className="text-destructive text-kb-md font-medium">Xuất thất bại</p>
				<p className="text-muted-foreground text-kb-xs">{error}</p>
			</div>

			<div className="flex gap-2">
				<Button
					variant="outline"
					size="sm"
					className="h-8 flex-1 text-kb-xs"
					onClick={handleCopy}
				>
					{copied ? <Check className="text-constructive" /> : <Copy />}
					Sao chép
				</Button>
				<Button
					variant="outline"
					size="sm"
					className="h-8 flex-1 text-kb-xs"
					onClick={onRetry}
				>
					<RotateCcw />
					Thử lại
				</Button>
			</div>
		</div>
	);
}
