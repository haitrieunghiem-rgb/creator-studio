import { toast } from "sonner";
import {
	ArrowLeftRight,
	ArrowUpRight,
	Brush,
	Circle,
	Clock,
	Copy,
	Eye,
	EyeOff,
	Eraser,
	Highlighter,
	LayoutGrid,
	Maximize2,
	MousePointerClick,
	PictureInPicture2,
	Rows3,
	Square,
	Type,
	Wand2,
} from "@ui/icons/lucide";
import { useEditor } from "@v3/editor/use-editor";
import { useStudioLuminaToolStore } from "@v3/components/editor/studio-lumina-tool-store";
import {
	applyAutoPan,
	applyKenBurns,
	duplicateSelected,
	insertQuickText,
	setSelectedAnnotationDuration,
} from "./quick-menu-actions";
import { applyVideoLayout } from "./video-layout-actions";
import type { VideoLayoutPreset } from "./video-layout-model";
import type { QuickDrawTool } from "./quick-tool-model";
import { useQuickToolStore } from "./quick-tool-store";
import { QuickToolIllustration } from "./QuickToolIllustration";

const DRAW_TOOLS: Array<{
	tool: QuickDrawTool;
	label: string;
	icon: React.ReactNode;
}> = [
	{ tool: "paint-brush", label: "Cọ vẽ", icon: <Brush /> },
	{ tool: "paint-eraser", label: "Tẩy paint layer", icon: <Eraser /> },
	{ tool: "clone-stamp", label: "Clone stamp", icon: <Copy /> },
	{ tool: "healing-brush", label: "Healing brush", icon: <Highlighter /> },
	{ tool: "marquee-rectangle", label: "Chọn chữ nhật", icon: <Square /> },
	{ tool: "marquee-ellipse", label: "Chọn ellipse", icon: <Circle /> },
	{ tool: "lasso-mask", label: "Lasso tự do", icon: <MousePointerClick /> },
	{ tool: "ellipse", label: "Tròn đỏ", icon: <Circle /> },
	{ tool: "ellipse-blink", label: "Tròn đỏ nhấp nháy", icon: <Circle /> },
	{ tool: "rectangle", label: "Chữ nhật đỏ", icon: <Square /> },
	{ tool: "rectangle-blink", label: "Chữ nhật đỏ nhấp nháy", icon: <Square /> },
	{ tool: "arrow", label: "Mũi tên đỏ", icon: <ArrowUpRight /> },
	{ tool: "highlight-rectangle", label: "Tô sáng", icon: <Highlighter /> },
	{ tool: "underline", label: "Gạch chân", icon: <Highlighter /> },
	{ tool: "redact-rectangle", label: "Che nội dung", icon: <EyeOff /> },
	{ tool: "spotlight-ellipse", label: "Spotlight tròn", icon: <Eye /> },
	{ tool: "spotlight-rectangle", label: "Spotlight chữ nhật", icon: <MousePointerClick /> },
	{ tool: "blur-region", label: "Làm mờ vùng", icon: <EyeOff /> },
	{ tool: "pixelate-region", label: "Pixelate vùng", icon: <Square /> },
	{ tool: "zoom-region", label: "Zoom vào vùng rồi trở lại", icon: <Maximize2 /> },
	{ tool: "motion-path", label: "Đường chuyển động", icon: <ArrowUpRight /> },
];

const LAYOUTS: Array<{ preset: VideoLayoutPreset; label: string; required: number }> = [
	{ preset: "split-fill", label: "Trái / phải · Fill", required: 2 },
	{ preset: "split-fit", label: "Trái / phải · Fit", required: 2 },
	{ preset: "split-reverse", label: "Đảo trái / phải", required: 2 },
	{ preset: "stack", label: "Trên / dưới", required: 2 },
	{ preset: "pip-top-right", label: "PIP góc trên", required: 2 },
	{ preset: "pip-bottom-right", label: "PIP góc dưới", required: 2 },
	{ preset: "grid-3", label: "Lưới 3 video", required: 3 },
	{ preset: "grid-4", label: "Lưới 4 video", required: 4 },
];

const itemClass = "quick-tools-panel__item";
const sectionClass = "quick-tools-panel__section";

export function QuickToolsPalette() {
	const activeTool = useQuickToolStore((state) => state.activeTool);
	const panelOpen = useQuickToolStore((state) => state.panelOpen);
	const panelHostAvailable = useQuickToolStore((state) => state.panelHostAvailable);
	const setPanelOpen = useQuickToolStore((state) => state.setPanelOpen);
	const setActiveTool = useQuickToolStore((state) => state.setActiveTool);

	return (
		<div
			data-quick-tools-boundary
			className="pointer-events-none absolute left-3 top-3 z-100 flex items-start gap-2"
		>
			<button
					type="button"
					data-quick-tools-trigger
					className="studio-pressable pointer-events-auto flex size-7 items-center justify-center rounded-md border border-white/10 bg-[#111216] p-0 text-foreground hover:border-white/20 hover:bg-[#18191e]"
					aria-label="Công cụ nhanh"
					title="Công cụ nhanh"
					aria-expanded={panelOpen}
					onClick={() => setPanelOpen(!panelOpen)}
				>
					<Wand2 className="size-4 text-[var(--studio-accent)]" />
			</button>
			{activeTool ? (
				<button type="button" className="studio-pressable pointer-events-auto h-7 rounded-md border border-white/10 bg-[#111216] px-2 text-[10px] text-muted-foreground" onClick={() => setActiveTool(null)}>
					Esc · Hủy
				</button>
			) : null}
			{panelOpen && !panelHostAvailable ? (
				<div data-quick-tools-menu data-layout="compact-scroll" className="studio-overlay-popover pointer-events-auto absolute left-0 top-9 max-h-[70vh] w-72 overflow-y-auto">
					<QuickToolsPanel />
				</div>
			) : null}
		</div>
	);
}

export function QuickToolsPanel() {
	const editor = useEditor();
	const activeTool = useQuickToolStore((state) => state.activeTool);
	const setActiveTool = useQuickToolStore((state) => state.setActiveTool);
	const setPanelOpen = useQuickToolStore((state) => state.setPanelOpen);
	const brushColor = useQuickToolStore((state) => state.brushColor);
	const brushSize = useQuickToolStore((state) => state.brushSize);
	const setBrushColor = useQuickToolStore((state) => state.setBrushColor);
	const setBrushSize = useQuickToolStore((state) => state.setBrushSize);
	const cloneSource = useQuickToolStore((state) => state.cloneSource);
	const setCloneSource = useQuickToolStore((state) => state.setCloneSource);
	const setLuminaTool = useStudioLuminaToolStore((state) => state.setActiveTool);
	const selectedElements = useEditor((value) => value.selection.getSelectedElements());
	const selectedVideoCount = editor.timeline.getElementsWithTracks({ elements: selectedElements })
		.filter(({ element }) => element.type === "video").length;
	const activate = (tool: QuickDrawTool) => {
		setLuminaTool("select");
		setActiveTool(tool);
	};
	const run = (result: { ok: true } | { ok: false; reason: string }, success: string) => {
		if (result.ok) toast.success(success);
		else toast.error(result.reason);
	};

	return (
		<section className="quick-tools-panel" data-quick-tools-panel aria-label="Công cụ nhanh">
			<header className="quick-tools-panel__header">
				<div><Wand2 /><span><strong>Công cụ nhanh</strong><small>Chọn rồi thao tác trực tiếp trên preview</small></span></div>
				<button type="button" onClick={() => setPanelOpen(false)} aria-label="Đóng công cụ nhanh">×</button>
			</header>
			<div className="quick-tools-panel__scroll">
						<div className={sectionClass}>Vẽ & vùng chọn</div>
						<div className="mx-1 mb-2 grid grid-cols-[1fr_auto] items-center gap-2 rounded border border-border p-2 text-kb-xs">
							<label className="flex items-center gap-2">Cỡ cọ
								<input type="range" min={1} max={200} value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))} className="min-w-0 flex-1" />
								<span className="w-8 text-right tabular-nums">{brushSize}</span>
							</label>
							<input type="color" value={brushColor} onChange={(event) => setBrushColor(event.target.value)} aria-label="Màu cọ" className="size-7 rounded border border-border bg-transparent" />
							<div className="col-span-2 flex items-center justify-between text-muted-foreground">
								<span>Clone/Healing: {cloneSource ? "đã có điểm nguồn" : "click đầu để đặt nguồn"}</span>
								{cloneSource ? <button type="button" className="text-foreground underline" onClick={() => setCloneSource(null)}>Đặt lại</button> : null}
							</div>
						</div>
						<div className="quick-tools-panel__illustration-grid">
						{DRAW_TOOLS.map(({ tool, label, icon }) => (
							<button
								type="button"
								role="menuitem"
								key={tool}
								data-quick-tool={tool}
								data-active={activeTool === tool ? 'true' : undefined}
								className={itemClass}
								onClick={() => activate(tool)}
							>
								<QuickToolIllustration tool={tool} />
								<span>{icon}{label}</span>
							</button>
						))}
						</div>
						<div className="mx-1 my-1.5 h-px bg-border" />
						<div className={sectionClass}>Chú thích nhanh</div>
						<div className="grid grid-cols-3 gap-0.5">
							<button type="button" role="menuitem" data-quick-tool="text" className={itemClass} onClick={() => run(insertQuickText({ editor, preset: "text" }), "Đã thêm chữ tại playhead.")}><Type />Chữ</button>
							<button type="button" role="menuitem" data-quick-tool="callout" className={itemClass} onClick={() => run(insertQuickText({ editor, preset: "callout" }), "Đã thêm callout.")}><MousePointerClick />Callout</button>
							<button type="button" role="menuitem" data-quick-tool="number" className={itemClass} onClick={() => run(insertQuickText({ editor, preset: "number" }), "Đã thêm số thứ tự.")}><Circle />Số</button>
						</div>
						<div className="mx-1 my-1.5 h-px bg-border" />
						<div className={sectionClass}>Timeline</div>
						<div className="grid grid-cols-3 gap-0.5">
							<button type="button" role="menuitem" data-quick-tool="duplicate" className={itemClass} onClick={() => run(duplicateSelected({ editor }), "Đã nhân bản đối tượng chọn.")}><Copy />Nhân bản</button>
							<button type="button" role="menuitem" data-quick-tool="duration-2" className={itemClass} onClick={() => run(setSelectedAnnotationDuration({ editor, seconds: 2 }), "Đã đặt thời lượng 2 giây.")}><Clock />2 giây</button>
							<button type="button" role="menuitem" data-quick-tool="duration-5" className={itemClass} onClick={() => run(setSelectedAnnotationDuration({ editor, seconds: 5 }), "Đã đặt thời lượng 5 giây.")}><Clock />5 giây</button>
						</div>
						<div className="mx-1 my-1.5 h-px bg-border" />
						<div className={sectionClass}>Bố cục video</div>
						<div className="grid grid-cols-2 gap-0.5">
							{LAYOUTS.map(({ preset, label, required }) => (
								<button key={preset} type="button" role="menuitem" data-quick-tool={preset} disabled={selectedElements.length !== required || selectedVideoCount !== required} className={itemClass} onClick={() => run(applyVideoLayout({ editor, preset }), `Đã áp bố cục ${label}.`)}>
									{preset.startsWith("pip-") ? <PictureInPicture2 /> : preset === "stack" ? <Rows3 /> : <LayoutGrid />}{label}
								</button>
							))}
						</div>
						<div className="mx-1 my-1.5 h-px bg-border" />
						<div className={sectionClass}>Chuyển động</div>
						<div className="grid grid-cols-3 gap-0.5">
							<button type="button" role="menuitem" data-quick-tool="ken-burns" className={itemClass} onClick={() => run(applyKenBurns({ editor }), "Đã thêm Ken Burns.")}><Maximize2 />Ken Burns</button>
							<button type="button" role="menuitem" data-quick-tool="pan-ltr" className={itemClass} onClick={() => run(applyAutoPan({ editor, direction: "left-to-right" }), "Đã thêm pan trái sang phải.")}><ArrowLeftRight />Pan →</button>
							<button type="button" role="menuitem" data-quick-tool="pan-rtl" className={itemClass} onClick={() => run(applyAutoPan({ editor, direction: "right-to-left" }), "Đã thêm pan phải sang trái.")}><ArrowLeftRight />Pan ←</button>
						</div>
			</div>
		</section>
	);
}
