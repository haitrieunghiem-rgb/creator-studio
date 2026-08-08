import { appendAlpha } from "@v3/utils/color";

export const isEyeDropperSupported =
	typeof window !== "undefined" && "EyeDropper" in window;

export async function pickColorWithEyeDropper({
	alpha,
	onChange,
	onChangeEnd,
}: {
	alpha: number;
	onChange?: (value: string) => void;
	onChangeEnd?: (value: string) => void;
}) {
	if (!isEyeDropperSupported || !EyeDropper) return;
	try {
		const dropper = new EyeDropper();
		const result = await dropper.open();
		const hex = result.sRGBHex.replace("#", "").toLowerCase();
		const finalHex = appendAlpha({ rgbHex: hex, alpha });
		onChange?.(finalHex);
		onChangeEnd?.(finalHex);
	} catch {
		// user cancelled the picker
	}
}
