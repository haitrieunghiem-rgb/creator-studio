import { HugeiconsIcon, type HugeiconsIconProps } from "@v3/compat/hugeicons";
import { Loading03Icon } from "@hugeicons/core-free-icons";
import { cn } from "@v3/utils/ui";

function Spinner({ className, ...props }: Omit<HugeiconsIconProps, "icon">) {
	return (
		<HugeiconsIcon
			icon={Loading03Icon}
			role="status"
			aria-label="Loading"
			className={cn("size-4 kg-loading", className)}
			{...props}
		/>
	);
}

export { Spinner };
