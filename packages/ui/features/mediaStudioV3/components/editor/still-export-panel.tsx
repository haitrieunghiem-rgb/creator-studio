import { useState } from "react";
import { Download } from "@ui/icons/lucide";
import { Button } from "@v3/components/ui/button";
import { useEditor } from "@v3/editor/use-editor";
import type { StillImageFormat } from "@v3/image-editing/still-export";
import { toast } from "sonner";

const FORMATS: Array<{ id: StillImageFormat; label: string }> = [
	{ id: "png", label: "PNG" },
	{ id: "jpeg", label: "JPEG" },
	{ id: "webp", label: "WebP" },
];

export function StillExportPanel({ onSaved }: { onSaved: () => void }) {
	const editor = useEditor();
	const activeProject = useEditor((value) => value.project.getActiveOrNull());
	const [format, setFormat] = useState<StillImageFormat>("png");
	const [quality, setQuality] = useState(92);
	const [scale, setScale] = useState<1 | 2 | 3>(1);
	const [transparentBackground, setTransparentBackground] = useState(false);
	const [isSaving, setIsSaving] = useState(false);
	if (!activeProject) return null;

	const supportsTransparency = format !== "jpeg";
	const width = activeProject.settings.canvasSize.width * scale;
	const height = activeProject.settings.canvasSize.height * scale;

	const save = async () => {
		setIsSaving(true);
		try {
			const result = await editor.renderer.saveStill({
				format,
				quality: quality / 100,
				scale,
				transparentBackground: supportsTransparency && transparentBackground,
			});
			if (!result.success) {
				toast.error("Không xuất được ảnh", { description: result.error });
				return;
			}
			toast.success(`Đã xuất ${format.toUpperCase()} ${width} × ${height}`);
			onSaved();
		} finally {
			setIsSaving(false);
		}
	};

	return (
		<div className="flex flex-col gap-4 p-3" data-still-export-panel>
			<section className="space-y-2">
				<strong className="text-kb-xs">Định dạng ảnh</strong>
				<div className="grid grid-cols-3 gap-2">
					{FORMATS.map((option) => (
						<Button key={option.id} size="sm" variant={format === option.id ? "default" : "outline"} onClick={() => setFormat(option.id)}>
							{option.label}
						</Button>
					))}
				</div>
			</section>
			<section className="space-y-2">
				<label className="flex items-center justify-between gap-3 text-kb-xs">
					<span>Kích thước</span>
					<select value={scale} onChange={(event) => setScale(Number(event.target.value) as 1 | 2 | 3)} className="h-8 rounded border border-border bg-background px-2">
						<option value={1}>1× · {activeProject.settings.canvasSize.width} × {activeProject.settings.canvasSize.height}</option>
						<option value={2}>2× · {activeProject.settings.canvasSize.width * 2} × {activeProject.settings.canvasSize.height * 2}</option>
						<option value={3}>3× · {activeProject.settings.canvasSize.width * 3} × {activeProject.settings.canvasSize.height * 3}</option>
					</select>
				</label>
				{format !== "png" ? (
					<label className="block space-y-1 text-kb-xs">
						<span>Chất lượng · {quality}%</span>
						<input type="range" min={40} max={100} value={quality} onChange={(event) => setQuality(Number(event.target.value))} className="w-full" />
					</label>
				) : null}
				<label className="flex items-center justify-between gap-3 text-kb-xs">
					<span>Nền trong suốt</span>
					<input type="checkbox" checked={supportsTransparency && transparentBackground} disabled={!supportsTransparency} onChange={(event) => setTransparentBackground(event.target.checked)} />
				</label>
			</section>
			<Button className="w-full gap-2" disabled={isSaving} onClick={() => void save()}>
				<Download size={15} />{isSaving ? "Đang xuất…" : "Xuất frame hiện tại"}
			</Button>
		</div>
	);
}
