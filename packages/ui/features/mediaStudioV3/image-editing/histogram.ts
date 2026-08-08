export interface RgbHistogram {
	red: number[];
	green: number[];
	blue: number[];
	luminance: number[];
}

export function computeRgbHistogram(data: Uint8ClampedArray): RgbHistogram {
	const histogram: RgbHistogram = {
		red: Array(256).fill(0),
		green: Array(256).fill(0),
		blue: Array(256).fill(0),
		luminance: Array(256).fill(0),
	};
	for (let index = 0; index + 3 < data.length; index += 4) {
		if (data[index + 3] === 0) continue;
		const red = data[index];
		const green = data[index + 1];
		const blue = data[index + 2];
		histogram.red[red]++;
		histogram.green[green]++;
		histogram.blue[blue]++;
		const luminance = Math.min(255, Math.max(0, Math.round(red * 0.2126 + green * 0.7152 + blue * 0.0722)));
		histogram.luminance[luminance]++;
	}
	return histogram;
}

export function toHistogramPoints({
	bins,
	width,
	height,
}: {
	bins: number[];
	width: number;
	height: number;
}): string[] {
	const max = Math.max(1, ...bins);
	return bins.map((value, index) => {
		const x = bins.length <= 1 ? 0 : index / (bins.length - 1) * width;
		const y = height - value / max * height;
		return `${x},${y}`;
	});
}
