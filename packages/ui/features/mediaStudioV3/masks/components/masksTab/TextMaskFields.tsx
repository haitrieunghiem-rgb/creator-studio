
import type { TextMask } from "@v3/masks/types";
import type { NumberParamDefinition } from "@v3/params";
import type { PreviewParamHandler } from "./types";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { TextFontIcon } from "@hugeicons/core-free-icons";
import { Textarea } from "@v3/components/ui/textarea";
import { FontPicker } from "@v3/components/ui/font-picker";
import { SectionField } from "@v3/components/section";
import { usePropertyDraft } from "@v3/components/editor/panels/properties/hooks/use-property-draft";
import { OcTextHeightIcon, OcTextWidthIcon } from "@v3/components/icons";
import { MaskNumberField } from "./MaskNumberField";

const LETTER_SPACING_PARAM: NumberParamDefinition = {
	key: "letterSpacing",
	label: "Letter spacing",
	type: "number",
	default: 0,
	min: -100,
	max: 500,
	step: 1,
};

const LINE_HEIGHT_PARAM: NumberParamDefinition = {
	key: "lineHeight",
	label: "Line height",
	type: "number",
	default: 1.2,
	min: 0.1,
	max: 10,
	step: 0.1,
};

export function TextMaskFields({
	mask,
	previewParam,
	onCommit,
	fontSizeParam,
}: {
	mask: TextMask;
	previewParam: PreviewParamHandler;
	onCommit: () => void;
	fontSizeParam: NumberParamDefinition;
}) {
	const content = usePropertyDraft({
		displayValue: mask.params.content,
		parse: (input) => input,
		onPreview: (value) => previewParam("content")(value),
		onCommit,
	});

	const previewNumberParam = (key: string) => (value: number) =>
		previewParam(key)(value);

	return (
		<>
			<SectionField label="Content">
				<Textarea
					value={content.displayValue}
					className="min-h-20"
					onFocus={content.onFocus}
					onChange={content.onChange}
					onBlur={content.onBlur}
				/>
			</SectionField>
			<SectionField label="Font">
				<FontPicker
					defaultValue={mask.params.fontFamily}
					onValueChange={(value) => {
						previewParam("fontFamily")(value);
						onCommit();
					}}
				/>
			</SectionField>
			<SectionField label="Size">
				<MaskNumberField
					icon={<HugeiconsIcon icon={TextFontIcon} />}
					param={fontSizeParam}
					value={mask.params.fontSize}
					onPreview={previewNumberParam("fontSize")}
					onCommit={onCommit}
				/>
			</SectionField>
			<SectionField label="Spacing">
				<div className="flex items-start gap-2">
					<MaskNumberField
						className="w-1/2"
						icon={<OcTextWidthIcon size={14} />}
						param={LETTER_SPACING_PARAM}
						value={mask.params.letterSpacing ?? 0}
						onPreview={previewNumberParam("letterSpacing")}
						onCommit={onCommit}
					/>
					<MaskNumberField
						className="w-1/2"
						icon={<OcTextHeightIcon size={14} />}
						param={LINE_HEIGHT_PARAM}
						value={mask.params.lineHeight ?? 1.2}
						onPreview={previewNumberParam("lineHeight")}
						onCommit={onCommit}
					/>
				</div>
			</SectionField>
		</>
	);
}
