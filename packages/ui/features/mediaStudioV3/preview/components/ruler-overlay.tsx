import { useImageEditorUiStore } from "@v3/image-editing/image-editor-ui-store";
import { useEditor } from "@v3/editor/use-editor";
import { usePreviewViewport } from "./preview-viewport";

const TICKS = Array.from({ length: 11 }, (_, index) => index / 10);

export function RulerOverlay() {
	const visible = useImageEditorUiStore((state) => state.rulersVisible);
	const project = useEditor((value) => value.project.getActiveOrNull());
	const viewport = usePreviewViewport();
	if (!visible || !project) return null;
	const { width, height } = project.settings.canvasSize;
	const start = viewport.canvasToOverlay({ canvasX: 0, canvasY: 0 });
	const end = viewport.canvasToOverlay({ canvasX: width, canvasY: height });

	return (
		<div className="pointer-events-none absolute inset-0 z-10 text-[9px] text-muted-foreground" aria-hidden data-ruler-overlay>
			<div className="absolute h-5 border border-border bg-background/95" style={{ left: start.x, top: start.y - 20, width: end.x - start.x }}>
				{TICKS.map((ratio) => <span key={ratio} className="absolute bottom-0 border-l border-border pl-1" style={{ left: `${ratio * 100}%` }}>{Math.round(width * ratio)}</span>)}
			</div>
			<div className="absolute w-7 border border-border bg-background/95" style={{ left: start.x - 28, top: start.y, height: end.y - start.y }}>
				{TICKS.map((ratio) => <span key={ratio} className="absolute left-0 border-t border-border pt-0.5" style={{ top: `${ratio * 100}%`, writingMode: "vertical-rl" }}>{Math.round(height * ratio)}</span>)}
			</div>
		</div>
	);
}
