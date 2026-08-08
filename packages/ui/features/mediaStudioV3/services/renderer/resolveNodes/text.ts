import { getElementLocalTime } from "@v3/animation";
import { resolveColorAtTime, resolveNumberAtTime, resolveOpacityAtTime } from "@v3/animation/values";
import { resolveTransformAtTime } from "@v3/rendering/animation-values";
import {
	buildTextBackgroundFromElement,
	getTextMeasurementContext,
	measureTextElement,
} from "@v3/text/measure-element";
import type { TextNode } from "../nodes/text-node";
import type { ResolvedTextNodeState } from "../nodes/text-node";
import type { ResolveContext } from "../resolve/types";
import {
	resolveCanvas2dEffectPasses,
	resolveEffectPassGroups,
} from "../resolve/resolve-effect-passes";

export function resolveTextNode({
	node,
	context,
}: {
	node: TextNode;
	context: ResolveContext;
}): ResolvedTextNodeState | null {
	if (
		context.time < node.params.startTime ||
		context.time >= node.params.startTime + node.params.duration
	) {
		return null;
	}

	const localTime = getElementLocalTime({
		timelineTime: context.time,
		elementStartTime: node.params.startTime,
		elementDuration: node.params.duration,
	});
	const background = buildTextBackgroundFromElement({ element: node.params });

	return {
		transform: resolveTransformAtTime({
			baseTransform: node.params.transform,
			animations: node.params.animations,
			localTime,
		}),
		opacity: resolveOpacityAtTime({
			baseOpacity: node.params.opacity,
			animations: node.params.animations,
			localTime,
		}),
		textColor: resolveColorAtTime({
			baseColor:
				typeof node.params.params.color === "string"
					? node.params.params.color
					: "#ffffff",
			animations: node.params.animations,
			propertyPath: "color",
			localTime,
		}),
		backgroundColor: resolveColorAtTime({
			baseColor: background.color,
			animations: node.params.animations,
			propertyPath: "background.color",
			localTime,
		}),
		strokeWidth: resolveNumberAtTime({
			baseValue: typeof node.params.params["stroke.width"] === "number"
				? node.params.params["stroke.width"]
				: 0,
			animations: node.params.animations,
			propertyPath: "stroke.width",
			localTime,
		}),
		strokeColor: resolveColorAtTime({
			baseColor: typeof node.params.params["stroke.color"] === "string"
				? node.params.params["stroke.color"]
				: "#000000",
			animations: node.params.animations,
			propertyPath: "stroke.color",
			localTime,
		}),
		shadowBlur: resolveNumberAtTime({
			baseValue: typeof node.params.params["shadow.blur"] === "number"
				? node.params.params["shadow.blur"]
				: 0,
			animations: node.params.animations,
			propertyPath: "shadow.blur",
			localTime,
		}),
		shadowColor: resolveColorAtTime({
			baseColor: typeof node.params.params["shadow.color"] === "string"
				? node.params.params["shadow.color"]
				: "#000000",
			animations: node.params.animations,
			propertyPath: "shadow.color",
			localTime,
		}),
		shadowOffsetX: resolveNumberAtTime({
			baseValue: typeof node.params.params["shadow.offsetX"] === "number"
				? node.params.params["shadow.offsetX"]
				: 0,
			animations: node.params.animations,
			propertyPath: "shadow.offsetX",
			localTime,
		}),
		shadowOffsetY: resolveNumberAtTime({
			baseValue: typeof node.params.params["shadow.offsetY"] === "number"
				? node.params.params["shadow.offsetY"]
				: 0,
			animations: node.params.animations,
			propertyPath: "shadow.offsetY",
			localTime,
		}),
		effectPasses: resolveEffectPassGroups({
			effects: node.params.effects,
			animations: node.params.animations,
			localTime,
			width: context.renderer.width,
			height: context.renderer.height,
		}),
		canvas2dPasses: resolveCanvas2dEffectPasses({
			effects: node.params.effects,
			animations: node.params.animations,
			localTime,
			width: context.renderer.width,
			height: context.renderer.height,
		}),
		measuredText: measureTextElement({
			element: node.params,
			canvasHeight: node.params.canvasHeight,
			localTime,
			ctx: getTextMeasurementContext(),
			// Reveal slice — content gốc giữ nguyên, renderer hiện substring 0..len*progress
			revealProgress: resolveNumberAtTime({
				baseValue: typeof node.params.params.revealProgress === "number"
					? node.params.params.revealProgress
					: 1,
				animations: node.params.animations,
				propertyPath: "revealProgress",
				localTime,
			}),
		}),
		clipRect: resolveTextClipRect(node.params.params),
	};
}

/**
 * Đọc clip rect (canvas-space px) từ params phẳng. Khi `clip.enabled` truthy
 * và 4 cạnh hợp lệ → trả TextClipRect; ngược lại null (không clip).
 */
function resolveTextClipRect(params: Record<string, unknown>): {
	left: number;
	top: number;
	right: number;
	bottom: number;
} | null {
	if (!params["clip.enabled"]) return null;
	const left = Number(params["clip.left"]);
	const top = Number(params["clip.top"]);
	const right = Number(params["clip.right"]);
	const bottom = Number(params["clip.bottom"]);
	if (
		!Number.isFinite(left) ||
		!Number.isFinite(top) ||
		!Number.isFinite(right) ||
		!Number.isFinite(bottom) ||
		right <= left ||
		bottom <= top
	) {
		return null;
	}
	return { left, top, right, bottom };
}
