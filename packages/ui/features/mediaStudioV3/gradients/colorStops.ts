import type { Color, ColorStop } from "./parser";

const isTransparent = ({ color }: { color: string }): boolean => {
	const lower = color.toLowerCase().trim();
	if (lower === "transparent") {
		return true;
	}
	const rgbaMatch = lower.match(
		/^rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)$/,
	);
	return !!rgbaMatch && Number.parseFloat(rgbaMatch[1]) === 0;
};

const parseColorToRgb = ({
	color,
}: {
	color: string;
}): { r: number; g: number; b: number; a: number } | null => {
	const lower = color.toLowerCase().trim();

	const hexMatch = lower.match(/^#([0-9a-f]{3,8})$/);
	if (hexMatch) {
		const hex = hexMatch[1];
		if (hex.length === 3) {
			return {
				r: Number.parseInt(hex[0] + hex[0], 16),
				g: Number.parseInt(hex[1] + hex[1], 16),
				b: Number.parseInt(hex[2] + hex[2], 16),
				a: 1,
			};
		}
		if (hex.length === 6) {
			return {
				r: Number.parseInt(hex.slice(0, 2), 16),
				g: Number.parseInt(hex.slice(2, 4), 16),
				b: Number.parseInt(hex.slice(4, 6), 16),
				a: 1,
			};
		}
		if (hex.length === 8) {
			return {
				r: Number.parseInt(hex.slice(0, 2), 16),
				g: Number.parseInt(hex.slice(2, 4), 16),
				b: Number.parseInt(hex.slice(4, 6), 16),
				a: Number.parseInt(hex.slice(6, 8), 16) / 255,
			};
		}
	}

	const rgbMatch = lower.match(
		/^rgb\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/,
	);
	if (rgbMatch) {
		return {
			r: Number.parseFloat(rgbMatch[1]),
			g: Number.parseFloat(rgbMatch[2]),
			b: Number.parseFloat(rgbMatch[3]),
			a: 1,
		};
	}

	const rgbaMatch = lower.match(
		/^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/,
	);
	if (rgbaMatch) {
		return {
			r: Number.parseFloat(rgbaMatch[1]),
			g: Number.parseFloat(rgbaMatch[2]),
			b: Number.parseFloat(rgbaMatch[3]),
			a: Number.parseFloat(rgbaMatch[4]),
		};
	}

	return null;
};

const fixTransparentStops = ({
	stops,
}: {
	stops: Array<{ color: string; offset: number | null }>;
}): Array<{ color: string; offset: number | null }> => {
	if (stops.length === 0) {
		return stops;
	}

	const result = stops.map((stop) => ({ ...stop }));
	for (let i = 0; i < result.length; i++) {
		if (!isTransparent({ color: result[i].color })) {
			continue;
		}

		let donorColor: { r: number; g: number; b: number } | null = null;
		for (let j = i - 1; j >= 0; j--) {
			if (!isTransparent({ color: result[j].color })) {
				const parsed = parseColorToRgb({ color: result[j].color });
				if (parsed) {
					donorColor = parsed;
					break;
				}
			}
		}

		if (!donorColor) {
			for (let j = i + 1; j < result.length; j++) {
				if (!isTransparent({ color: result[j].color })) {
					const parsed = parseColorToRgb({ color: result[j].color });
					if (parsed) {
						donorColor = parsed;
						break;
					}
				}
			}
		}

		if (donorColor) {
			result[i].color =
				`rgba(${donorColor.r},${donorColor.g},${donorColor.b},0)`;
		}
	}

	return result;
};

const clamp01 = ({ value }: { value: number }): number => {
	if (value < 0) {
		return 0;
	}
	if (value > 1) {
		return 1;
	}
	return value;
};

const clampStops = ({
	stops,
}: {
	stops: Array<{ color: string; offset: number | null }>;
}): Array<{ color: string; offset: number }> => {
	return stops.map((stop) => ({
		color: stop.color,
		offset: clamp01({ value: stop.offset ?? 0 }),
	}));
};

const resolveStopOffset = ({
	stop,
	gradientLength,
}: {
	stop: ColorStop;
	gradientLength: number;
}): number | null => {
	if (!stop.length) {
		return null;
	}

	if (stop.length.type === "%") {
		return Number.parseFloat(stop.length.value) / 100;
	}

	if (stop.length.type === "px") {
		return Number.parseFloat(stop.length.value) / gradientLength;
	}

	if (stop.length.type === "em") {
		return (Number.parseFloat(stop.length.value) * 16) / gradientLength;
	}

	return null;
};

const colorToString = ({ color }: { color: Color }): string => {
	if (color.type === "hex") {
		return `#${color.value}`;
	}
	if (color.type === "literal") {
		return color.value;
	}
	if (color.type === "rgb") {
		return `rgb(${color.value.join(",")})`;
	}
	if (color.type === "rgba") {
		return `rgba(${color.value.join(",")})`;
	}
	if (color.type === "hsl") {
		return `hsl(${color.value.join(",")})`;
	}
	if (color.type === "hsla") {
		return `hsla(${color.value.join(",")})`;
	}
	return `var(${color.value})`;
};

export const normalizeColorStops = ({
	colorStops,
	gradientLength,
}: {
	colorStops: Array<ColorStop>;
	gradientLength: number;
}): Array<{ color: string; offset: number }> => {
	const mappedStops = colorStops.map((stop) => ({
		color: colorToString({ color: stop }),
		offset: resolveStopOffset({ stop, gradientLength }),
	}));

	const fixedStops = fixTransparentStops({ stops: mappedStops });
	const resolvedStops = fixedStops.map((stop) => ({ ...stop }));
	const knownIndices = resolvedStops
		.map((stop, index) => (stop.offset === null ? null : index))
		.filter((index): index is number => index !== null);

	if (knownIndices.length === 0) {
		const step = resolvedStops.length > 1 ? 1 / (resolvedStops.length - 1) : 1;
		for (let index = 0; index < resolvedStops.length; index += 1) {
			resolvedStops[index].offset = step * index;
		}
		return clampStops({ stops: resolvedStops });
	}

	const firstKnown = knownIndices[0];
	if (resolvedStops[firstKnown].offset === null) {
		resolvedStops[firstKnown].offset = 0;
	}

	for (let index = 0; index < firstKnown; index += 1) {
		const nextOffset = resolvedStops[firstKnown].offset ?? 0;
		resolvedStops[index].offset = (nextOffset * index) / firstKnown;
	}

	for (let i = 0; i < knownIndices.length - 1; i += 1) {
		const startIndex = knownIndices[i];
		const endIndex = knownIndices[i + 1];
		const startOffset = resolvedStops[startIndex].offset ?? 0;
		const endOffset = resolvedStops[endIndex].offset ?? startOffset;
		const gap = endIndex - startIndex;
		if (gap <= 1) {
			continue;
		}

		const step = (endOffset - startOffset) / gap;
		for (let index = 1; index < gap; index += 1) {
			resolvedStops[startIndex + index].offset = startOffset + step * index;
		}
	}

	const lastKnown = knownIndices[knownIndices.length - 1];
	const lastOffset = resolvedStops[lastKnown].offset ?? 1;
	if (lastKnown < resolvedStops.length - 1) {
		const gap = resolvedStops.length - 1 - lastKnown;
		const step = (1 - lastOffset) / gap;
		for (let index = 1; index <= gap; index += 1) {
			resolvedStops[lastKnown + index].offset = lastOffset + step * index;
		}
	}

	return clampStops({ stops: resolvedStops });
};
