import * as React from "react";

import { cn } from "@v3/utils/ui";

const Textarea = React.forwardRef<
	HTMLTextAreaElement,
	React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => {
	return (
		<textarea
			className={cn(
				"file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground bg-white/5 dark:bg-white/10 backdrop-blur-md border border-white/10 dark:border-white/20 flex min-h-[60px] w-full rounded-xl px-3 py-2 resize-none text-kb-lg shadow-inner outline-none transition-all duration-300 hover:bg-white/10 dark:hover:bg-white/20 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-kb-md text-foreground",
				"focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/30",
				"aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
				className,
			)}
			ref={ref}
			{...props}
		/>
	);
});
Textarea.displayName = "Textarea";

export { Textarea };
