
import type { Mask, TextMask } from "@v3/masks/types";
import type { getMaskDefinition } from "@v3/masks";

export type MasksTabProps = {
	element: import("@v3/timeline").MaskableElement;
	trackId: string;
};

export type MaskItemProps = {
	trackId: string;
	elementId: string;
	mask: Mask;
	previewParam: (key: string) => (value: number | string | boolean) => void;
	onCommit: () => void;
};

export type EmptyViewProps = {
	onAddMask: () => void;
};

export type PreviewParamHandler = (
	key: string,
) => (value: number | string | boolean) => void;

export type RegisteredMaskDefinition = ReturnType<typeof getMaskDefinition>;

export function isTextMask(mask: Mask): mask is TextMask {
	return mask.type === "text";
}
