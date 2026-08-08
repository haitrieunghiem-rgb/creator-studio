
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { PanelView } from "@v3/components/editor/panels/assets/views/base-panel";
import { DraggableItem } from "@v3/components/editor/panels/assets/draggable-item";
import { effectsRegistry, EFFECT_TARGET_ELEMENT_TYPES } from "@v3/effects";
import { effectPreviewService } from "@v3/services/renderer/effect-preview";
import { useEditor } from "@v3/editor/use-editor";
import { buildEffectElement } from "@v3/timeline/element-utils";
import type { EffectDefinition, EffectCategory } from "@v3/effects/types";
import {
	Select,
	SelectTrigger,
	SelectContent,
	SelectItem,
	SelectValue,
} from "@v3/components/ui/select";
import { executeAiCommand } from "@v3/ai";
import { EditorCore } from "@v3/core";
import { useElementSelection } from "@v3/timeline/hooks/element/use-element-selection";
import { toast } from "sonner";

/**
 * Category labels (Việt) + thứ tự hiển thị filter chip.
 * Thiếu "lut" vì user thường nghĩ là "filter màu" → gộp dưới "color".
 */
const CATEGORY_LABELS: Record<EffectCategory | "all", string> = {
	all: "Tất cả",
	ai: "AI",
	color: "Màu sắc",
	blur: "Mờ",
	stylize: "Phong cách",
	distort: "Bóp méo",
	light: "Ánh sáng",
	vintage: "Cổ điển",
	glitch: "Glitch",
	lut: "LUT",
};

const CATEGORY_ORDER: Array<EffectCategory | "all"> = [
	"all", "ai", "color", "stylize", "blur", "light", "distort", "vintage", "glitch", "lut",
];

export function EffectsView({
	initialCategory = "all",
}: {
	initialCategory?: EffectCategory | "all";
} = {}) {
	const allEffects = effectsRegistry.getAll();
	const [category, setCategory] = useState<EffectCategory | "all">(initialCategory);
	const [search, setSearch] = useState("");

	// Chỉ hiện category chip cho category nào THỰC SỰ có effect (tránh tab trống)
	const availableCategories = useMemo(() => {
		const set = new Set<EffectCategory | "all">(["all"]);
		for (const e of allEffects) if (e.category) set.add(e.category);
		return CATEGORY_ORDER.filter((c) => set.has(c));
	}, [allEffects]);

	const filteredEffects = useMemo(() => {
		const q = search.trim().toLowerCase();
		return allEffects.filter((e) => {
			if (category !== "all" && e.category !== category) return false;
			if (q && !e.name.toLowerCase().includes(q) && !e.type.toLowerCase().includes(q)) return false;
			return true;
		});
	}, [allEffects, category, search]);

	return (
		<PanelView hideHeader>
			{/* Search */}
			<input
				type="text"
				value={search}
				onChange={(e) => setSearch(e.target.value)}
				placeholder="Tìm hiệu ứng…"
				className="mb-2 w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-kb-xs text-foreground outline-none focus:border-primary"
			/>
			{/* Category dropdown kính mờ với hover accent, thay cho chip row. */}
			<div className="mb-3">
				<Select
					value={category}
					onValueChange={(v) => setCategory(v as EffectCategory | "all")}
				>
					<SelectTrigger variant="outline" className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{availableCategories.map((cat) => (
							<SelectItem key={cat} value={cat}>
								{CATEGORY_LABELS[cat]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			{filteredEffects.length === 0 ? (
				<p className="py-8 text-center text-kb-xs text-muted-foreground">
					Không có hiệu ứng khớp bộ lọc.
				</p>
			) : (
				<>
					<EffectsGrid effects={filteredEffects} />
					<EffectsBatchFooter effects={filteredEffects} />
				</>
			)}
		</PanelView>
	);
}

function collectVideoClipRefs(): Array<{ trackId: string; elementId: string }> {
	const scene = EditorCore.getInstance().scenes.getActiveSceneOrNull();
	if (!scene) return [];
	const tracks = [scene.tracks.main, ...(scene.tracks.overlay ?? [])];
	const out: Array<{ trackId: string; elementId: string }> = [];
	for (const track of tracks) {
		for (const el of track.elements ?? []) {
			if (el.type === "video" || el.type === "image") {
				out.push({ trackId: track.id, elementId: el.id });
			}
		}
	}
	return out;
}

function EffectsBatchFooter({ effects }: { effects: EffectDefinition[] }) {
	const { selectedElements } = useElementSelection();
	const [effectType, setEffectType] = useState(effects[0]?.type ?? "");
	const allVideo = useMemo(() => collectVideoClipRefs(), []);

	useEffect(() => {
		if (!effects.some((e) => e.type === effectType)) {
			setEffectType(effects[0]?.type ?? "");
		}
	}, [effects, effectType]);
	const targets = selectedElements.length > 0 ? selectedElements : allVideo;
	const effectName = effects.find((e) => e.type === effectType)?.name ?? effectType;

	const applyBatch = useCallback(() => {
		if (!effectType) {
			toast.error("Chọn hiệu ứng");
			return;
		}
		if (targets.length === 0) {
			toast.error("Không có clip video/image trên timeline");
			return;
		}
		const r = executeAiCommand({
			name: "studio.applyEffectToMany",
			args: { elements: targets, effectType },
		});
		if (r.ok) toast.success(`Đã thêm “${effectName}” vào ${targets.length} clip`);
		else toast.error(r.error || "Áp hiệu ứng thất bại");
	}, [effectType, effectName, targets]);

	if (effects.length === 0) return null;

	return (
		<div className="mt-3 space-y-2 border-t border-border pt-3">
			<p className="text-kb-2xs font-medium text-muted-foreground">Áp hàng loạt (undo 1 bước)</p>
			<select
				value={effectType}
				onChange={(e) => setEffectType(e.target.value)}
				className="w-full rounded-md border border-border bg-background px-2 py-1 text-kb-2xs"
			>
				{effects.map((e) => (
					<option key={e.type} value={e.type}>
						{e.name}
					</option>
				))}
			</select>
			<button
				type="button"
				onClick={applyBatch}
				className="w-full rounded-md border border-primary/40 bg-primary/10 px-2 py-1.5 text-kb-2xs font-medium hover:bg-primary/20"
			>
				{selectedElements.length > 0
					? `Áp vào ${selectedElements.length} clip đang chọn`
					: `Áp vào tất cả clip (${allVideo.length})`}
			</button>
			<p className="text-kb-2xs text-muted-foreground">
				Chọn clip trên timeline trước nếu chỉ muốn một phần — hoặc để trống để áp mọi clip video/image.
			</p>
		</div>
	);
}

function EffectsGrid({ effects }: { effects: EffectDefinition[] }) {
	return (
		<div
			className="grid gap-2"
			style={{ gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))" }}
		>
			{effects.map((effect) => (
				<EffectItem key={effect.type} effect={effect} />
			))}
		</div>
	);
}

function EffectPreviewCanvas({ effectType }: { effectType: string }) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [isVisible, setIsVisible] = useState(
		() => typeof IntersectionObserver === "undefined",
	);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas || typeof IntersectionObserver === "undefined") return;
		const observer = new IntersectionObserver((entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			setIsVisible(true);
			observer.disconnect();
		}, { rootMargin: "120px 0px" });
		observer.observe(canvas);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		if (!isVisible) return;
		const render = () => {
			if (canvasRef.current) {
				effectPreviewService.renderPreview({
					effectType,
					params: {},
					targetCanvas: canvasRef.current,
				});
			}
		};

		render();
		return effectPreviewService.onPreviewImageReady({ callback: render });
	}, [effectType, isVisible]);

	return <canvas ref={canvasRef} className="size-full" />;
}

function EffectItem({ effect }: { effect: EffectDefinition }) {
	const editor = useEditor();

	const handleAddToTimeline = useCallback(() => {
		const currentTime = editor.playback.getCurrentTime();
		const element = buildEffectElement({
			effectType: effect.type,
			startTime: currentTime,
		});

		editor.timeline.insertElement({
			placement: { mode: "auto", trackType: "effect" },
			element,
		});
	}, [editor, effect.type]);

	const preview = <EffectPreviewCanvas effectType={effect.type} />;

	return (
		<DraggableItem
			name={effect.name}
			preview={preview}
			dragData={{
				id: effect.type,
				name: effect.name,
				type: "effect",
				effectType: effect.type,
				targetElementTypes: EFFECT_TARGET_ELEMENT_TYPES,
			}}
			onAddToTimeline={handleAddToTimeline}
			aspectRatio={1}
			isRounded
			variant="card"
			containerClassName="w-full"
		/>
	);
}
