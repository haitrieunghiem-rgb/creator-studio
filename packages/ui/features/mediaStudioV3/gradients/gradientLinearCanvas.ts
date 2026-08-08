import type { GradientAst, GradientOrientation } from "./parser";
import { normalizeColorStops } from "./colorStops";

type LinearPoints = {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
	length: number;
};

export const drawLinearGradient = ({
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
	const { x0, y0, x1, y1, length } = resolveLinearPoints({
		width,
		height,
		orientation: gradient.orientation,
	});
	const canvasGradient = ctx.createLinearGradient(x0, y0, x1, y1);
	const colorStops = normalizeColorStops({
		colorStops: gradient.colorStops,
		gradientLength: length,
	});

	for (const stop of colorStops) {
		canvasGradient.addColorStop(stop.offset, stop.color);
	}

	ctx.fillStyle = canvasGradient;
	ctx.fillRect(0, 0, width, height);
};

const resolveLinearPoints = ({
	width,
	height,
	orientation,
}: {
	width: number;
	height: number;
	orientation: GradientOrientation | undefined;
}): LinearPoints => {
	const angle = resolveLinearAngle({ orientation });
	const radians = (angle * Math.PI) / 180;
	const dx = Math.sin(radians);
	const dy = -Math.cos(radians);
	const centerX = width / 2;
	const centerY = height / 2;
	const halfLength = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
	const x0 = centerX - dx * halfLength;
	const y0 = centerY - dy * halfLength;
	const x1 = centerX + dx * halfLength;
	const y1 = centerY + dy * halfLength;
	const length = Math.hypot(x1 - x0, y1 - y0);

	return { x0, y0, x1, y1, length };
};

const resolveLinearAngle = ({
	orientation,
}: {
	orientation: GradientOrientation | undefined;
}): number => {
	if (!orientation) {
		return 180;
	}

	if (!Array.isArray(orientation)) {
		if (orientation.type === "angular") {
			return Number.parseFloat(orientation.value);
		}

		if (orientation.type === "directional") {
			return angleFromDirectional({ value: orientation.value });
		}
	}

	return 180;
};

const angleFromDirectional = ({ value }: { value: string }): number => {
	const normalized = value.toLowerCase().replace("to", "").trim();
	const parts = normalized.split(/\s+/).filter(Boolean);
	let dx = 0;
	let dy = 0;

	for (const part of parts) {
		if (part === "left") {
			dx = -1;
		}
		if (part === "right") {
			dx = 1;
		}
		if (part === "top") {
			dy = -1;
		}
		if (part === "bottom") {
			dy = 1;
		}
	}

	if (dx === 0 && dy === 0) {
		return 180;
	}

	const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
	return (angle + 360) % 360;
};
