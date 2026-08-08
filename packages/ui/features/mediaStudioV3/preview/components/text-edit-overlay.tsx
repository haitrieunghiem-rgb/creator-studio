
import { useCallback, useEffect, useRef } from "react";
import { usePreviewViewport } from "@v3/preview/components/preview-viewport";
import { useEditor } from "@v3/editor/use-editor";
import type { TextElement } from "@v3/timeline";
import { DEFAULTS } from "@v3/timeline/defaults";
import { getElementLocalTime } from "@v3/animation";
import { resolveTransformAtTime } from "@v3/rendering/animation-values";
import { buildTransformFromParams } from "@v3/rendering";
import {
	quoteFontFamily,
	resolveTextLayout,
	type TextTransform,
} from "@v3/text/primitives";
import {
	buildTextBackgroundFromElement,
	buildTextLayoutParamsFromElement,
} from "@v3/text/measure-element";

function textTransformToCss(
	textTransform?: TextTransform,
): React.CSSProperties["textTransform"] {
	if (textTransform === "uppercase") return "uppercase";
	if (textTransform === "lowercase") return "lowercase";
	return "none";
}

export function TextEditOverlay({
	trackId,
	elementId,
	element,
	onCommit,
}: {
	trackId: string;
	elementId: string;
	element: TextElement;
	onCommit: () => void;
}) {
	const editor = useEditor();
	const viewport = usePreviewViewport();
	const divRef = useRef<HTMLDivElement>(null);
	const initialContentRef = useRef(
		buildTextLayoutParamsFromElement({ element }).content,
	);
	const committingRef = useRef(false);

	useEffect(() => {
		const div = divRef.current;
		if (!div) return;

		div.textContent = initialContentRef.current;
		div.focus();

		const range = document.createRange();
		range.selectNodeContents(div);
		range.collapse(false);
		const selection = window.getSelection();
		selection?.removeAllRanges();
		selection?.addRange(range);
	}, []);

	const commitEdit = useCallback(() => {
		if (committingRef.current) return;
		committingRef.current = true;

		const text = divRef.current?.innerText ?? initialContentRef.current;
		editor.timeline.previewElements({
			updates: [
				{
					trackId,
					elementId,
					updates: {
						params: {
							...element.params,
							content: text,
						},
					},
				},
			],
		});
		onCommit();
	}, [editor.timeline, trackId, elementId, onCommit]);

	const handleKeyDown = useCallback(
		(event: React.KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				commitEdit();
				return;
			}
			if (event.key === "Enter" && !event.shiftKey) {
				event.preventDefault();
				commitEdit();
			}
		},
		[commitEdit],
	);

	const canvasSize = editor.project.getActiveOrNull()?.settings.canvasSize;

	if (!canvasSize) return null;

	const textParams = buildTextLayoutParamsFromElement({ element });
	const currentTime = editor.playback.getCurrentTime();
	const localTime = getElementLocalTime({
		timelineTime: currentTime,
		elementStartTime: element.startTime,
		elementDuration: element.duration,
	});
	const transform = resolveTransformAtTime({
		baseTransform: buildTransformFromParams({ params: element.params }),
		animations: element.animations,
		localTime,
	});

	const displayScale = viewport.getDisplayScale();
	const canvasX = canvasSize.width / 2 + transform.position.x;
	const canvasY = canvasSize.height / 2 + transform.position.y;

	const resolvedTextLayout = resolveTextLayout({
		text: textParams,
		canvasHeight: canvasSize.height,
	});

	const lineHeight = textParams.lineHeight ?? DEFAULTS.text.lineHeight;
	const canvasLetterSpacing = textParams.letterSpacing ?? 0;
	const lineHeightPx = resolvedTextLayout.lineHeightPx;

	const bg = buildTextBackgroundFromElement({ element });
	const shouldShowBackground =
		bg.enabled && bg.color && bg.color !== "transparent";
	const fontSizeRatio = resolvedTextLayout.fontSizeRatio;
	const canvasPaddingX = shouldShowBackground
		? (bg.paddingX ?? DEFAULTS.text.background.paddingX) * fontSizeRatio
		: 0;
	const canvasPaddingY = shouldShowBackground
		? (bg.paddingY ?? DEFAULTS.text.background.paddingY) * fontSizeRatio
		: 0;

	const textColor =
		typeof element.params.color === "string"
			? element.params.color
			: "#ffffff";

	const screenFontSize = resolvedTextLayout.scaledFontSize * displayScale.x;

	return (
		<div
			className="studio-text-edit-scene pointer-events-none absolute z-30 overflow-visible"
			style={{
				left: viewport.sceneLeft,
				top: viewport.sceneTop,
				width: viewport.sceneWidth,
				height: viewport.sceneHeight,
			}}
		>
			<div
				className="pointer-events-none absolute"
				style={{
					left: canvasX * displayScale.x,
					top: canvasY * displayScale.y,
					transform: `translate(-50%, -50%) scale(${transform.scaleX}, ${transform.scaleY}) rotate(${transform.rotate}deg)`,
					transformOrigin: "center center",
				}}
			>
				<div
					ref={divRef}
					contentEditable
					suppressContentEditableWarning
					tabIndex={0}
					role="textbox"
					aria-label="Edit text"
					className="studio-text-edit-input pointer-events-auto cursor-text select-text outline-none whitespace-pre"
					style={{
						fontSize: screenFontSize,
						fontFamily: `${quoteFontFamily({ fontFamily: textParams.fontFamily })}, sans-serif`,
						fontWeight: textParams.fontWeight === "bold" ? 700 : 400,
						fontStyle: textParams.fontStyle === "italic" ? "italic" : "normal",
						textAlign: textParams.textAlign,
						textTransform: textTransformToCss(textParams.textTransform),
						letterSpacing: `${canvasLetterSpacing * displayScale.x}px`,
						lineHeight,
						color: textColor,
						caretColor: textColor,
						backgroundColor: shouldShowBackground ? bg.color : "transparent",
						minHeight: lineHeightPx * displayScale.y,
						textDecoration: textParams.textDecoration ?? "none",
						padding: shouldShowBackground
							? `${canvasPaddingY * displayScale.y}px ${canvasPaddingX * displayScale.x}px`
							: 0,
						minWidth: 1,
					}}
					onPointerDown={(event) => event.stopPropagation()}
					onBlur={(event) => {
						if (
							event.relatedTarget &&
							divRef.current?.contains(event.relatedTarget as Node)
						) {
							return;
						}
						commitEdit();
					}}
					onKeyDown={handleKeyDown}
				></div>
			</div>
		</div>
	);
}
