import { useEffect } from "react";

/**
 * Creator Studio luôn dùng giao diện tối và accent riêng của sản phẩm.
 */
export type StudioTheme = "light" | "dark";

/** Fallback khi không đọc được store (SSR/headless). */
export const STUDIO_THEME: StudioTheme = "dark";

/** Theme giao diện Studio cố định ở chế độ tối. */
export const STUDIO_UI_THEME: StudioTheme = "dark";

export function getStudioUiTheme(): StudioTheme {
	return STUDIO_UI_THEME;
}

export const STUDIO_ACCENT_DEFAULT = "#ff4d8d";

/** Theme app hiện tại (không-hook) — dùng trong effect/callback. */
export function getAppStudioTheme(): StudioTheme {
	return STUDIO_THEME;
}

export function useStudioTheme(): StudioTheme {
	return STUDIO_THEME;
}

export function applyStudioThemeToDocument(
	theme: StudioTheme = getStudioUiTheme(),
): void {
	if (typeof document === "undefined") return;
	document.documentElement.setAttribute("data-theme", theme);
	document.documentElement.style.colorScheme = theme;
	document.body?.setAttribute("data-theme", theme);
}

export function applyStudioAccentCssVars(
	target: HTMLElement,
	_theme: StudioTheme = getStudioUiTheme(),
): void {
	const accent = `var(--creator-brand-pink, ${STUDIO_ACCENT_DEFAULT})`;
	const fg = "var(--creator-accent-fg, #ffffff)";
	const soft = `color-mix(in srgb, ${accent} 16%, transparent)`;
	const text = `color-mix(in srgb, ${accent}, #ffffff 18%)`;
	const glow = `color-mix(in srgb, ${accent} 22%, transparent)`;

	const vars: Record<string, string> = {
		"--studio-accent": accent,
		"--studio-accent-hover": `color-mix(in srgb, ${accent}, #ffffff 14%)`,
		"--studio-accent-soft": soft,
		"--studio-accent-text": text,
		"--studio-glow-accent": glow,
		"--primary": accent,
		"--primary-muted": soft,
		"--ring": accent,
		"--kb-accent": accent,
		"--kb-accent-solid": accent,
		"--kb-accent-solid-fg": fg,
		"--kb-accent-soft": soft,
		"--kb-accent-text": text,
		"--studio-rail-active": accent,
		"--studio-rail-active-bg": soft,
		"--sidebar-primary": accent,
		"--sidebar-ring": accent,
		"--chart-1": accent,
	};
	for (const [key, value] of Object.entries(vars)) {
		target.style.setProperty(key, value);
	}
}

export function syncStudioAccentScope(theme: StudioTheme = getStudioUiTheme()): void {
	if (typeof document === "undefined") return;
	document.querySelectorAll(".media-studio-v3-root").forEach((node) => {
		if (node instanceof HTMLElement) applyStudioAccentCssVars(node, theme);
	});
}

export function useStudioAccentSync(): void {
	useEffect(() => {
		syncStudioAccentScope(STUDIO_UI_THEME);
	}, []);
}
