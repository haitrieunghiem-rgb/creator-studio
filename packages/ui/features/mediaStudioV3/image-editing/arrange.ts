export type ArrangeOperation =
	| "align-left"
	| "align-center"
	| "align-right"
	| "align-top"
	| "align-middle"
	| "align-bottom"
	| "distribute-horizontal"
	| "distribute-vertical";

export type ArrangeItem = {
	trackId: string;
	elementId: string;
	positionX: number;
	positionY: number;
	bounds: { cx: number; cy: number; width: number; height: number; rotation: number };
};

export type ArrangeUpdate = {
	trackId: string;
	elementId: string;
	positionX: number;
	positionY: number;
};

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };

function axisAlignedBox(item: ArrangeItem): Box {
	const radians = item.bounds.rotation * Math.PI / 180;
	const width = Math.abs(item.bounds.width * Math.cos(radians))
		+ Math.abs(item.bounds.height * Math.sin(radians));
	const height = Math.abs(item.bounds.width * Math.sin(radians))
		+ Math.abs(item.bounds.height * Math.cos(radians));
	return {
		left: item.bounds.cx - width / 2,
		right: item.bounds.cx + width / 2,
		top: item.bounds.cy - height / 2,
		bottom: item.bounds.cy + height / 2,
		width,
		height,
	};
}

function selectionBox(items: ArrangeItem[], canvasSize: { width: number; height: number }): Box {
	if (items.length === 1) {
		return { left: 0, top: 0, right: canvasSize.width, bottom: canvasSize.height, width: canvasSize.width, height: canvasSize.height };
	}
	const boxes = items.map(axisAlignedBox);
	const left = Math.min(...boxes.map((box) => box.left));
	const top = Math.min(...boxes.map((box) => box.top));
	const right = Math.max(...boxes.map((box) => box.right));
	const bottom = Math.max(...boxes.map((box) => box.bottom));
	return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function moveTo(item: ArrangeItem, cx: number, cy: number): ArrangeUpdate {
	return {
		trackId: item.trackId,
		elementId: item.elementId,
		positionX: item.positionX + cx - item.bounds.cx,
		positionY: item.positionY + cy - item.bounds.cy,
	};
}

function distribute(items: ArrangeItem[], horizontal: boolean): ArrangeUpdate[] {
	if (items.length < 3) return items.map((item) => moveTo(item, item.bounds.cx, item.bounds.cy));
	const entries = items.map((item) => ({ item, box: axisAlignedBox(item) })).sort((a, b) => (
		horizontal ? a.box.left - b.box.left : a.box.top - b.box.top
	));
	const first = entries[0].box;
	const last = entries[entries.length - 1].box;
	const span = horizontal ? last.right - first.left : last.bottom - first.top;
	const occupied = entries.reduce((sum, entry) => sum + (horizontal ? entry.box.width : entry.box.height), 0);
	const gap = (span - occupied) / (entries.length - 1);
	let cursor = horizontal ? first.left : first.top;
	return entries.map(({ item, box }) => {
		const size = horizontal ? box.width : box.height;
		const center = cursor + size / 2;
		cursor += size + gap;
		return moveTo(item, horizontal ? center : item.bounds.cx, horizontal ? item.bounds.cy : center);
	});
}

export function buildArrangeUpdates({
	items,
	operation,
	canvasSize,
}: {
	items: ArrangeItem[];
	operation: ArrangeOperation;
	canvasSize: { width: number; height: number };
}): ArrangeUpdate[] {
	if (items.length === 0) return [];
	if (operation === "distribute-horizontal") return distribute(items, true);
	if (operation === "distribute-vertical") return distribute(items, false);

	const target = selectionBox(items, canvasSize);
	return items.map((item) => {
		const box = axisAlignedBox(item);
		let cx = item.bounds.cx;
		let cy = item.bounds.cy;
		if (operation === "align-left") cx += target.left - box.left;
		if (operation === "align-center") cx = target.left + target.width / 2;
		if (operation === "align-right") cx += target.right - box.right;
		if (operation === "align-top") cy += target.top - box.top;
		if (operation === "align-middle") cy = target.top + target.height / 2;
		if (operation === "align-bottom") cy += target.bottom - box.bottom;
		return moveTo(item, cx, cy);
	});
}
