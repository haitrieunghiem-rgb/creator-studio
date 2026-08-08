import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { InsertElementCommand } from "@v3/commands";
import { useEditor } from "@v3/editor/use-editor";
import { registerCanceller } from "@v3/editor/cancel-interaction";
import { usePreviewViewport } from "@v3/preview/components/preview-viewport";
import { usePropertiesStore } from "@v3/components/editor/panels/properties/stores/properties-store";
import { useStudioLuminaToolStore } from "@v3/components/editor/studio-lumina-tool-store";
import { buildTransformFromParams } from "@v3/rendering";
import { resolveTransformAtTime } from "@v3/rendering/animation-values";
import {
	maxMediaTime,
	subMediaTime,
	ZERO_MEDIA_TIME,
} from "@v3/wasm";
import {
	buildQuickDrawElement,
	buildZoomRegionKeyframes,
	normalizeQuickDrawBounds,
	type QuickBounds,
	type QuickDrawTool,
	type QuickPoint,
} from "./quick-tool-model";
import { useQuickToolStore } from "./quick-tool-store";
import { applyMotionPath, applyRegionalEffect } from "./quick-canvas-actions";
import { applyPaintStroke, applySelectionMask } from "./raster-actions";
import { applyImageRetouch } from "./retouch-action";

interface DrawSession {
	pointerId: number;
	tool: QuickDrawTool;
	start: QuickPoint;
	current: QuickPoint;
	points: QuickPoint[];
	sourceOnly?: boolean;
}

export interface QuickDrawDraft {
	tool: QuickDrawTool;
	start: QuickPoint;
	end: QuickPoint;
	bounds: QuickBounds;
	points: QuickPoint[];
}

function locksAspect(tool: QuickDrawTool): boolean {
	return tool === "ellipse" || tool === "ellipse-blink" || tool === "spotlight-ellipse";
}

function isPaintTool(tool: QuickDrawTool): tool is "paint-brush" | "paint-eraser" {
	return tool === "paint-brush" || tool === "paint-eraser";
}

function isSelectionTool(tool: QuickDrawTool): tool is "marquee-rectangle" | "marquee-ellipse" | "lasso-mask" {
	return tool === "marquee-rectangle" || tool === "marquee-ellipse" || tool === "lasso-mask";
}

function isRetouchTool(tool: QuickDrawTool): tool is "clone-stamp" | "healing-brush" {
	return tool === "clone-stamp" || tool === "healing-brush";
}

export function useQuickToolDraw() {
	const editor = useEditor();
	const viewport = usePreviewViewport();
	const activeTool = useQuickToolStore((state) => state.activeTool);
	const setActiveTool = useQuickToolStore((state) => state.setActiveTool);
	const brushColor = useQuickToolStore((state) => state.brushColor);
	const brushSize = useQuickToolStore((state) => state.brushSize);
	const cloneSource = useQuickToolStore((state) => state.cloneSource);
	const setCloneSource = useQuickToolStore((state) => state.setCloneSource);
	const setPropertiesTab = usePropertiesStore((state) => state.setActiveTab);
	const setLuminaTool = useStudioLuminaToolStore((state) => state.setActiveTool);
	const sessionRef = useRef<DrawSession | null>(null);
	const retouchBusyRef = useRef(false);
	const [draft, setDraft] = useState<QuickDrawDraft | null>(null);

	const canvasSize = editor.project.getActiveOrNull()?.settings.canvasSize ?? {
		width: 1920,
		height: 1080,
	};

	const clampPoint = useCallback((point: QuickPoint): QuickPoint => ({
		x: Math.min(canvasSize.width, Math.max(0, point.x)),
		y: Math.min(canvasSize.height, Math.max(0, point.y)),
	}), [canvasSize.height, canvasSize.width]);

	const updateDraft = useCallback((session: DrawSession) => {
		setDraft({
			tool: session.tool,
			start: session.start,
			end: session.current,
			bounds: normalizeQuickDrawBounds({
				start: session.start,
				end: session.current,
				canvasSize,
				lockAspect: locksAspect(session.tool),
			}),
			points: session.points,
		});
	}, [canvasSize]);

	const cancel = useCallback(() => {
		sessionRef.current = null;
		setDraft(null);
		setActiveTool(null);
	}, [setActiveTool]);

	useEffect(() => {
		if (!activeTool) return;
		return registerCanceller({ fn: cancel });
	}, [activeTool, cancel]);

	const applyZoom = useCallback(({ bounds }: { bounds: QuickBounds }) => {
		const selected = editor.selection.getSelectedElements();
		const entry = selected.length === 1
			? editor.timeline.getElementsWithTracks({ elements: selected })[0]
			: null;
		if (!entry || entry.element.type !== "video") {
			toast.error("Zoom vùng cần đúng một clip video đang được chọn.");
			return false;
		}
		const currentTime = editor.playback.getCurrentTime();
		if (
			currentTime < entry.element.startTime ||
			currentTime >= entry.element.startTime + entry.element.duration
		) {
			toast.error("Playhead phải nằm trong clip video cần zoom.");
			return false;
		}
		const localStartTime = subMediaTime({ a: currentTime, b: entry.element.startTime });
		const availableDuration = maxMediaTime({
			a: ZERO_MEDIA_TIME,
			b: subMediaTime({ a: entry.element.duration, b: localStartTime }),
		});
		const baseTransform = resolveTransformAtTime({
			baseTransform: buildTransformFromParams({ params: entry.element.params }),
			animations: entry.element.animations,
			localTime: localStartTime,
		});
		const keyframes = buildZoomRegionKeyframes({
			bounds,
			canvasSize,
			baseTransform,
			localStartTime,
			availableDuration,
		});
		if (keyframes.length === 0) {
			toast.error("Phần clip còn lại quá ngắn để zoom vào rồi zoom ra.");
			return false;
		}
		editor.timeline.upsertKeyframes({
			keyframes: keyframes.map((keyframe) => ({
				...keyframe,
				trackId: entry.track.id,
				elementId: entry.element.id,
			})),
		});
		editor.selection.clearSelection();
		editor.playback.seek({ time: currentTime });
		editor.playback.play();
		toast.success("Đã tạo và phát thử zoom vùng.");
		return true;
	}, [canvasSize, editor]);

	const commitSession = useCallback((session: DrawSession) => {
		if (session.sourceOnly) return;
		const bounds = normalizeQuickDrawBounds({
			start: session.start,
			end: session.current,
			canvasSize,
			lockAspect: locksAspect(session.tool),
		});
		if (isPaintTool(session.tool)) {
			const result = applyPaintStroke({
				editor,
				mode: session.tool === "paint-eraser" ? "erase" : "paint",
				points: session.points,
				canvasSize,
				color: brushColor,
				size: brushSize,
			});
			if (!result.ok) toast.error(result.reason);
			return;
		}
		if (isSelectionTool(session.tool)) {
			const result = applySelectionMask({ editor, tool: session.tool, points: session.points, canvasSize });
			if (!result.ok) toast.error(result.reason);
			else if (result.elementType) {
				setPropertiesTab({ elementType: result.elementType, tabId: "masks" });
				toast.success("Đã tạo vùng chọn không phá huỷ.");
			}
			return;
		}
		if (isRetouchTool(session.tool)) {
			if (!cloneSource) return;
			if (retouchBusyRef.current) {
				toast.error("Đang xử lý nét retouch trước.");
				return;
			}
			retouchBusyRef.current = true;
			void applyImageRetouch({
				editor,
				mode: session.tool === "clone-stamp" ? "clone" : "heal",
				sourcePoint: cloneSource,
				targetPoints: session.points,
				brushSize,
				canvasSize,
			}).then((result) => {
				if (!result.ok) toast.error(result.reason);
				else toast.success(session.tool === "clone-stamp" ? "Đã áp clone stamp." : "Đã healing vùng ảnh.");
			}).catch((error) => toast.error(error instanceof Error ? error.message : "Retouch thất bại.")).finally(() => {
				retouchBusyRef.current = false;
			});
			return;
		}
		if (session.tool === "zoom-region") {
			applyZoom({ bounds });
			return;
		}
		if (session.tool === "blur-region" || session.tool === "pixelate-region") {
			const result = applyRegionalEffect({
				editor,
				effectType: session.tool === "blur-region" ? "blur" : "pixelate",
				drawBounds: bounds,
				canvasSize,
			});
			if (result.ok) {
				setPropertiesTab({ elementType: "video", tabId: "masks" });
				toast.success(session.tool === "blur-region" ? "Đã làm mờ vùng video." : "Đã pixelate vùng video.");
			} else {
				toast.error(result.reason);
			}
			return;
		}
		if (session.tool === "motion-path") {
			const result = applyMotionPath({ editor, start: session.start, end: session.current });
			if (result.ok) toast.success("Đã tạo đường chuyển động thủ công.");
			else toast.error(result.reason);
			return;
		}
		const element = buildQuickDrawElement({
			tool: session.tool,
			bounds,
			canvasSize,
			startTime: editor.playback.getCurrentTime(),
			dragVector: {
				x: session.current.x - session.start.x,
				y: session.current.y - session.start.y,
			},
		});
		if (!element) return;
		editor.command.execute({
			command: new InsertElementCommand({
				element,
				placement: { mode: "auto", trackType: "graphic" },
			}),
		});
		if (session.tool === "spotlight-ellipse" || session.tool === "spotlight-rectangle") {
			setPropertiesTab({ elementType: "graphic", tabId: "masks" });
		}
	}, [applyZoom, brushColor, brushSize, canvasSize, cloneSource, editor, setPropertiesTab]);

	const onPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>): boolean => {
		if (!activeTool || event.button !== 0) return false;
		const point = viewport.screenToCanvas({ clientX: event.clientX, clientY: event.clientY });
		if (
			!point || point.x < 0 || point.y < 0 ||
			point.x > canvasSize.width || point.y > canvasSize.height
		) return false;
		setLuminaTool("select");
		event.currentTarget.setPointerCapture(event.pointerId);
		const sourceOnly = isRetouchTool(activeTool) && (!cloneSource || event.altKey);
		if (sourceOnly) {
			setCloneSource(point);
			toast.success("Đã đặt điểm nguồn. Kéo lên vùng đích để retouch; Alt+click để đặt lại.");
		}
		const session = { pointerId: event.pointerId, tool: activeTool, start: point, current: point, points: [point], sourceOnly };
		sessionRef.current = session;
		updateDraft(session);
		return true;
	}, [activeTool, canvasSize.height, canvasSize.width, cloneSource, setCloneSource, setLuminaTool, updateDraft, viewport]);

	const onPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>): boolean => {
		const session = sessionRef.current;
		if (!session || session.pointerId !== event.pointerId) return false;
		const point = viewport.screenToCanvas({ clientX: event.clientX, clientY: event.clientY });
		if (!point) return true;
		session.current = clampPoint(point);
		const previous = session.points.at(-1);
		if (!previous || Math.hypot(session.current.x - previous.x, session.current.y - previous.y) >= 2) {
			session.points = [...session.points, session.current];
		}
		updateDraft(session);
		return true;
	}, [clampPoint, updateDraft, viewport]);

	const onPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>): boolean => {
		const session = sessionRef.current;
		if (!session || session.pointerId !== event.pointerId) return false;
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}
		commitSession(session);
		sessionRef.current = null;
		setDraft(null);
		if (!isPaintTool(session.tool) && !isRetouchTool(session.tool)) setActiveTool(null);
		return true;
	}, [commitSession, setActiveTool]);

	const onPointerCancel = useCallback((event: React.PointerEvent<HTMLDivElement>): boolean => {
		if (sessionRef.current?.pointerId !== event.pointerId) return false;
		cancel();
		return true;
	}, [cancel]);

	return { activeTool, draft, onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
