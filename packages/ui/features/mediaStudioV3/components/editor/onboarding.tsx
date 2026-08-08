
import { useTranslation } from "react-i18next";
import { useLocalStorage } from "@v3/services/storage/use-local-storage";
import { Button } from "../ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "../ui/dialog";

export function Onboarding() {
	const { t } = useTranslation();
	const [hasSeenOnboarding, setHasSeenOnboarding] = useLocalStorage({
		key: "hasSeenOnboarding",
		defaultValue: false,
	});

	const isOpen = !hasSeenOnboarding;

	const handleClose = () => {
		setHasSeenOnboarding({ value: true });
	};

	return (
		<Dialog open={isOpen} onOpenChange={handleClose}>
			<DialogContent className="sm:max-w-[360px]">
				<DialogHeader className="sr-only border-0 py-0 pr-0">
					<DialogTitle>{t("studio.projectUi.onboarding.title")}</DialogTitle>
				</DialogHeader>
				<DialogBody>
					<div className="space-y-2">
						<h2 className="text-kb-sm font-semibold">
							{t("studio.projectUi.onboarding.title")}
						</h2>
						<p className="text-kb-xs text-muted-foreground">
							{t("studio.projectUi.onboarding.subtitle")}
						</p>
						<Button onClick={handleClose} variant="default" className="h-8 w-full">
							{t("studio.projectUi.onboarding.start")}
						</Button>
					</div>
				</DialogBody>
			</DialogContent>
		</Dialog>
	);
}
