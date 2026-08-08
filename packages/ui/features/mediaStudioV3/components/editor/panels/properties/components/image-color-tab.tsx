import { useEffect, useState } from "react";
import type { ImageElement } from "@v3/timeline";
import { useEditor } from "@v3/editor/use-editor";
import { useElementPreview } from "@v3/timeline/hooks/use-element-preview";
import { effectsRegistry } from "@v3/effects";
import { AddClipEffectCommand } from "@v3/commands/timeline/element/effects";
import { Button } from "@v3/components/ui/button";
import { PropertyParamField } from "./property-param-field";
import { computeRgbHistogram, toHistogramPoints, type RgbHistogram } from "@v3/image-editing/histogram";

const ADVANCED_EFFECTS = [
	{ type: "levels", label: "Levels" },
	{ type: "toneCurve", label: "Curves" },
	{ type: "advancedHsl", label: "HSL" },
	{ type: "selectiveColor", label: "Selective" },
] as const;

function useImageHistogram(url: string | undefined): RgbHistogram | null {
	const [histogram, setHistogram] = useState<RgbHistogram | null>(null);
	useEffect(() => {
		let cancelled = false;
		setHistogram(null);
		if (!url) return;
		const image = new Image();
		image.onload = () => {
			if (cancelled) return;
			const scale = Math.min(1, 256 / Math.max(1, image.naturalWidth, image.naturalHeight));
			const canvas = document.createElement("canvas");
			canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
			canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
			const context = canvas.getContext("2d", { willReadFrequently: true });
			if (!context) return;
			try {
				context.drawImage(image, 0, 0, canvas.width, canvas.height);
				setHistogram(computeRgbHistogram(context.getImageData(0, 0, canvas.width, canvas.height).data));
			} catch {
				setHistogram(null);
			}
		};
		image.src = url;
		return () => {
			cancelled = true;
			image.onload = null;
		};
	}, [url]);
	return histogram;
}

function Histogram({ histogram }: { histogram: RgbHistogram | null }) {
	if (!histogram) return <div className="grid h-24 place-items-center text-kb-xs text-muted-foreground">Chưa đọc được histogram nguồn.</div>;
	return (
		<svg viewBox="0 0 256 96" className="h-24 w-full rounded border border-border bg-black" aria-label="Histogram RGB nguồn">
			<polyline points={toHistogramPoints({ bins: histogram.luminance, width: 256, height: 96 }).join(" ")} fill="none" stroke="#d4d4d8" strokeWidth="1" opacity="0.65" />
			<polyline points={toHistogramPoints({ bins: histogram.red, width: 256, height: 96 }).join(" ")} fill="none" stroke="#ef4444" strokeWidth="1" />
			<polyline points={toHistogramPoints({ bins: histogram.green, width: 256, height: 96 }).join(" ")} fill="none" stroke="#22c55e" strokeWidth="1" />
			<polyline points={toHistogramPoints({ bins: histogram.blue, width: 256, height: 96 }).join(" ")} fill="none" stroke="#3b82f6" strokeWidth="1" />
		</svg>
	);
}

export function ImageColorTab({ element, trackId }: { element: ImageElement; trackId: string }) {
	const editor = useEditor();
	const mediaAssets = useEditor((value) => value.media.getAssets());
	const mediaUrl = mediaAssets.find((asset) => asset.id === element.mediaId)?.url;
	const histogram = useImageHistogram(mediaUrl);
	const { renderElement, previewUpdates, commit } = useElementPreview<ImageElement>({
		trackId,
		elementId: element.id,
		fallback: element,
	});
	const effects = element.effects ?? [];
	const renderEffects = renderElement.effects ?? effects;
	const advancedEffects = effects.filter((effect) => ADVANCED_EFFECTS.some(({ type }) => type === effect.type));

	const previewParam = (effectId: string, key: string, value: number | string | boolean) => {
		previewUpdates({
			effects: renderEffects.map((effect) => effect.id === effectId
				? { ...effect, params: { ...effect.params, [key]: value } }
				: effect),
		});
	};

	return (
		<div className="flex flex-col gap-4 p-3" data-image-color-tab>
			<section className="space-y-2">
				<div>
					<strong className="text-kb-xs">Histogram nguồn</strong>
					<p className="text-kb-xs text-muted-foreground">RGB trước effect; dùng để đặt black/white point.</p>
				</div>
				<Histogram histogram={histogram} />
			</section>
			<section className="space-y-2">
				<div>
					<strong className="text-kb-xs">Điều chỉnh không phá huỷ</strong>
					<p className="text-kb-xs text-muted-foreground">Mỗi mục là một effect có thể đổi thứ tự, tắt hoặc xóa trong tab Hiệu ứng.</p>
				</div>
				<div className="grid grid-cols-2 gap-2">
					{ADVANCED_EFFECTS.map(({ type, label }) => (
						<Button
							key={type}
							size="sm"
							variant="outline"
							disabled={effects.some((effect) => effect.type === type)}
							onClick={() => editor.command.execute({ command: new AddClipEffectCommand({ trackId, elementId: element.id, effectType: type }) })}
						>+ {label}</Button>
					))}
				</div>
			</section>
			{advancedEffects.map((effect) => {
				const definition = effectsRegistry.get(effect.type);
				const renderParams = renderEffects.find((item) => item.id === effect.id)?.params ?? effect.params;
				return (
					<section key={effect.id} className="space-y-3 rounded border border-border p-3">
						<div className="flex items-center justify-between gap-2">
							<strong className="text-kb-xs">{definition.name}</strong>
							<Button size="sm" variant="ghost" onClick={() => editor.timeline.removeClipEffect({ trackId, elementId: element.id, effectId: effect.id })}>Xóa</Button>
						</div>
						{definition.params.map((param) => (
							<PropertyParamField
								key={param.key}
								param={param}
								value={renderParams[param.key] ?? param.default}
								onPreview={(value) => previewParam(effect.id, param.key, value)}
								onCommit={commit}
							/>
						))}
					</section>
				);
			})}
		</div>
	);
}
