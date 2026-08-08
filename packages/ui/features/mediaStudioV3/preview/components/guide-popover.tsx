
import { GUIDE_REGISTRY, getGuideById } from "@v3/guides";
import { useTranslation } from "react-i18next";
import { usePreviewStore } from "@v3/preview/preview-store";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@v3/components/ui/popover";
import { Label } from "@v3/components/ui/label";
import { Separator } from "@v3/components/ui/separator";
import { cn } from "@v3/utils/ui";

export function GridPopover({ children }: { children: React.ReactNode }) {
	const { t } = useTranslation();
	const activeGuide = usePreviewStore((state) => state.activeGuide);
	const toggleGuide = usePreviewStore((state) => state.toggleGuide);
	const activeGuideDef = getGuideById(activeGuide);
	const options = activeGuideDef?.renderOptions?.();

	return (
		<Popover>
			<PopoverTrigger asChild>{children}</PopoverTrigger>
			<PopoverContent sideOffset={8} className="w-52 px-0">
				<div className="flex flex-col gap-1.5 px-2.5">
					<Label>{t("studio.previewToolbar.guideTitle")}</Label>
					<div className="grid grid-cols-3 gap-1">
						{GUIDE_REGISTRY.map((guide) => (
							<GridItem
								key={guide.id}
								label={t(
									`studio.previewToolbar.guidesById.${guide.id}`,
									{ defaultValue: guide.label },
								)}
								preview={guide.renderPreview()}
								isSelected={activeGuide === guide.id}
								onClick={() => toggleGuide(guide.id)}
							/>
						))}
					</div>
				</div>
				{options ? (
						<div className="overflow-hidden">
							<Separator className="my-2" />
							<div className="px-2.5">{options}</div>
						</div>
				) : null}
			</PopoverContent>
		</Popover>
	);
}

function GridItem({
	label,
	preview,
	isSelected,
	onClick,
}: {
	label: string;
	preview: React.ReactNode;
	isSelected?: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-pressed={isSelected}
			className={cn(
				"flex cursor-pointer flex-col gap-1 rounded-sm px-1 py-1 hover:bg-accent",
				isSelected && "bg-primary/5! text-primary",
			)}
		>
			<div
				className={cn(
					"aspect-video bg-secondary flex items-center justify-center rounded-sm",
					isSelected && "bg-primary/5!",
				)}
			>
				{preview}
			</div>
			<span
				className={cn(
					"text-kb-2xs",
					isSelected ? "text-primary" : "text-muted-foreground",
				)}
			>
				{label}
			</span>
		</button>
	);
}
