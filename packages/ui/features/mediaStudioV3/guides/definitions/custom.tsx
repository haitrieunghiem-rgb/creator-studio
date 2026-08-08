import { PlusSignIcon, RulerIcon } from "@hugeicons/core-free-icons";
import { useTranslation } from "react-i18next";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { Button } from "@v3/components/ui/button";
import type { GuideDefinition } from "@v3/guides/types";

function CustomGuideOptions() {
	const { t } = useTranslation();
	return (
		<div className="flex gap-2">
			<Button variant="outline" size="sm" className="flex-1">
				<HugeiconsIcon icon={PlusSignIcon} />
				{t("studio.previewToolbar.addGuideLine")}
			</Button>
		</div>
	);
}

export const customGuide = {
	id: "custom",
	label: "Custom",
	renderPreview: () => <HugeiconsIcon size={16} icon={RulerIcon} />,
	renderTriggerIcon: () => <HugeiconsIcon icon={RulerIcon} />,
	renderOverlay: () => null,
	renderOptions: () => <CustomGuideOptions />,
} as const satisfies GuideDefinition;
