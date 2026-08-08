import type {
	Distance,
	GradientAst,
	GradientOrientation,
	Position,
	RadialOrientation,
} from "./parser";
import { normalizeColorStops } from "./colorStops";

type RadialDimensions = {
	cx: number;
	cy: number;
	rx: number;
	ry: number;
};

type PositionKeyword = "left" | "center" | "right" | "top" | "bottom";

export const drawRadialGradient = ({
	ctx,
	width,
	height,
	gradient,
}: {
	ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
	width: number;
	height: number;
	gradient: GradientAst;
}): void => {
	const { cx, cy, rx, ry } = resolveRadialDimensions({
		width,
		height,
		orientation: gradient.orientation,
	});
	const gradientLength = Math.max(rx, ry);
	const colorStops = normalizeColorStops({
		colorStops: gradient.colorStops,
		gradientLength,
	});

	if (rx === ry || ry === 0) {
		const canvasGradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
		for (const stop of colorStops) {
			canvasGradient.addColorStop(stop.offset, stop.color);
		}
		ctx.fillStyle = canvasGradient;
		ctx.fillRect(0, 0, width, height);
		return;
	}

	const scaleY = ry / rx;
	ctx.save();
	ctx.translate(cx, cy);
	ctx.scale(1, scaleY);
	const canvasGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
	for (const stop of colorStops) {
		canvasGradient.addColorStop(stop.offset, stop.color);
	}
	ctx.fillStyle = canvasGradient;
	ctx.fillRect(-cx, -cy / scaleY, width, height / scaleY);
	ctx.restore();
};

const resolveRadialDimensions = ({
	width,
	height,
	orientation,
}: {
	width: number;
	height: number;
	orientation: GradientOrientation | undefined;
}): RadialDimensions => {
	const centerFallback = { cx: width / 2, cy: height / 2 };
	const radial = Array.isArray(orientation)
		? (orientation[0] as RadialOrientation | undefined)
		: undefined;

	if (!radial) {
		const { rx, ry } = resolveRadialExtents({
			width,
			height,
			cx: centerFallback.cx,
			cy: centerFallback.cy,
			shape: "ellipse",
			extent: "farthest-corner",
		});
		return { ...centerFallback, rx, ry };
	}

	if (radial.type === "shape") {
		const { cx, cy } = resolveRadialCenter({
			width,
			height,
			position: radial.at,
		});
		const shape = radial.value;

		if (radial.style && radial.style.type === "position") {
			const xDist = radial.style.value.x;
			const yDist = radial.style.value.y;
			const rx = xDist
				? resolveEllipseDimension({ distance: xDist, axisSize: width })
				: width / 2;
			const ry = yDist
				? resolveEllipseDimension({ distance: yDist, axisSize: height })
				: height / 2;
			return { cx, cy, rx, ry };
		}

		if (radial.style && radial.style.type !== "extent-keyword") {
			const resolvedRadius = resolveDistanceInPixels({
				distance: radial.style,
				axisSize: Math.max(width, height),
			});
			if (shape === "circle") {
				return {
					cx,
					cy,
					rx: resolvedRadius ?? 0,
					ry: resolvedRadius ?? 0,
				};
			}

			const radius = resolvedRadius ?? 0;
			return { cx, cy, rx: radius, ry: radius };
		}

		const extent =
			radial.style && radial.style.type === "extent-keyword"
				? radial.style.value
				: "farthest-corner";
		const { rx, ry } = resolveRadialExtents({
			width,
			height,
			cx,
			cy,
			shape,
			extent,
		});
		return { cx, cy, rx, ry };
	}

	if (radial.type === "extent-keyword") {
		const { cx, cy } = resolveRadialCenter({
			width,
			height,
			position: radial.at,
		});
		const { rx, ry } = resolveRadialExtents({
			width,
			height,
			cx,
			cy,
			shape: "ellipse",
			extent: radial.value,
		});
		return { cx, cy, rx, ry };
	}

	const { cx, cy } = resolveRadialCenter({
		width,
		height,
		position: radial.at,
	});
	const { rx, ry } = resolveRadialExtents({
		width,
		height,
		cx,
		cy,
		shape: "ellipse",
		extent: "farthest-corner",
	});
	return { cx, cy, rx, ry };
};

const resolveRadialCenter = ({
	width,
	height,
	position,
}: {
	width: number;
	height: number;
	position?: Position;
}): { cx: number; cy: number } => {
	if (!position) {
		return { cx: width / 2, cy: height / 2 };
	}

	const normalized = normalizePositionKeywords({ position });
	const cx = resolvePositionValue({
		distance: normalized.value.x,
		axisSize: width,
		axis: "x",
	});
	const cy = resolvePositionValue({
		distance: normalized.value.y,
		axisSize: height,
		axis: "y",
	});

	return { cx, cy };
};

const normalizePositionKeywords = ({
	position,
}: {
	position: Position;
}): Position => {
	const xValue = position.value.x;
	const yValue = position.value.y;

	if (
		xValue?.type === "position-keyword" &&
		yValue?.type === "position-keyword"
	) {
		const xKeyword = xValue.value.toLowerCase() as PositionKeyword;
		const yKeyword = yValue.value.toLowerCase() as PositionKeyword;
		const xIsVertical = xKeyword === "top" || xKeyword === "bottom";
		const yIsHorizontal = yKeyword === "left" || yKeyword === "right";

		if (xIsVertical && yIsHorizontal) {
			return {
				type: "position",
				value: {
					x: { type: "position-keyword", value: yKeyword },
					y: { type: "position-keyword", value: xKeyword },
				},
			};
		}
	}

	return position;
};

const resolveRadialExtents = ({
	width,
	height,
	cx,
	cy,
	shape,
	extent,
}: {
	width: number;
	height: number;
	cx: number;
	cy: number;
	shape: "circle" | "ellipse";
	extent: string;
}): { rx: number; ry: number } => {
	const left = cx;
	const right = width - cx;
	const top = cy;
	const bottom = height - cy;

	if (shape === "circle") {
		const distances = [
			Math.hypot(left, top),
			Math.hypot(right, top),
			Math.hypot(left, bottom),
			Math.hypot(right, bottom),
		];
		if (extent === "closest-side") {
			return { rx: Math.min(left, right, top, bottom), ry: 0 };
		}
		if (extent === "farthest-side") {
			return { rx: Math.max(left, right, top, bottom), ry: 0 };
		}
		if (extent === "closest-corner") {
			return { rx: Math.min(...distances), ry: 0 };
		}
		return { rx: Math.max(...distances), ry: 0 };
	}

	if (extent === "closest-side") {
		return { rx: Math.min(left, right), ry: Math.min(top, bottom) };
	}
	if (extent === "farthest-side") {
		return { rx: Math.max(left, right), ry: Math.max(top, bottom) };
	}

	const corners = [
		{ dx: left, dy: top },
		{ dx: right, dy: top },
		{ dx: left, dy: bottom },
		{ dx: right, dy: bottom },
	];
	const sorted = corners
		.slice()
		.sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
	const chosen =
		extent === "closest-corner" ? sorted[0] : sorted[sorted.length - 1];
	return { rx: Math.abs(chosen.dx), ry: Math.abs(chosen.dy) };
};

const resolvePositionValue = ({
	distance,
	axisSize,
	axis,
}: {
	distance?: Distance;
	axisSize: number;
	axis: "x" | "y";
}): number => {
	if (!distance) {
		return axisSize / 2;
	}

	if (distance.type === "%") {
		return (Number.parseFloat(distance.value) / 100) * axisSize;
	}

	if (distance.type === "position-keyword") {
		return keywordToPosition({
			value: distance.value,
			axisSize,
			axis,
		});
	}

	if (distance.type === "px") {
		return Number.parseFloat(distance.value);
	}

	if (distance.type === "em") {
		return Number.parseFloat(distance.value) * 16;
	}

	return axisSize / 2;
};

const resolveDistanceInPixels = ({
	distance,
	axisSize,
}: {
	distance: Distance;
	axisSize: number;
}): number | null => {
	if (distance.type === "%") {
		return (Number.parseFloat(distance.value) / 100) * axisSize;
	}

	if (distance.type === "px") {
		return Number.parseFloat(distance.value);
	}

	if (distance.type === "em") {
		return Number.parseFloat(distance.value) * 16;
	}

	return null;
};

const resolveEllipseDimension = ({
	distance,
	axisSize,
}: {
	distance: Distance;
	axisSize: number;
}): number => {
	if (distance.type === "%") {
		return (Number.parseFloat(distance.value) / 100) * axisSize;
	}

	if (distance.type === "px") {
		return Number.parseFloat(distance.value);
	}

	if (distance.type === "em") {
		return Number.parseFloat(distance.value) * 16;
	}

	return axisSize / 2;
};

const keywordToPosition = ({
	value,
	axisSize,
	axis,
}: {
	value: string;
	axisSize: number;
	axis: "x" | "y";
}): number => {
	const keyword = value.toLowerCase() as PositionKeyword;

	if (keyword === "center") {
		return axisSize / 2;
	}

	if (axis === "x") {
		if (keyword === "left") {
			return 0;
		}
		if (keyword === "right") {
			return axisSize;
		}
	}

	if (axis === "y") {
		if (keyword === "top") {
			return 0;
		}
		if (keyword === "bottom") {
			return axisSize;
		}
	}

	return axisSize / 2;
};
