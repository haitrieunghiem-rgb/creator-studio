import * as React from "react";
import { cn } from "@v3/utils/ui";

const ScrollArea = React.forwardRef<
	HTMLDivElement,
	React.HTMLAttributes<HTMLDivElement>
>(({ className, children, ...props }, ref) => (
	<div
		ref={ref}
		className={cn("scrollbar-thin overflow-auto overscroll-contain", className)}
		{...props}
	>
		{children}
	</div>
));
ScrollArea.displayName = "ScrollArea";

export { ScrollArea };
