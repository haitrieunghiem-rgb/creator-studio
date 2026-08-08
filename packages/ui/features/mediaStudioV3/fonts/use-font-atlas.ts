import { useState, useMemo, useCallback, useEffect } from "react";
import {
	getCachedFontAtlas,
	loadFontAtlas,
	clearFontAtlasCache,
} from "@v3/fonts/google-fonts";
import type { FontAtlas } from "@v3/fonts/types";
import { SYSTEM_FONTS } from "@v3/fonts/system-fonts";

type Status = "idle" | "loading" | "error";

export function useFontAtlas({ open }: { open: boolean }) {
	const [atlas, setAtlas] = useState<FontAtlas | null>(() =>
		getCachedFontAtlas(),
	);
	const [status, setStatus] = useState<Status>(() =>
		getCachedFontAtlas() ? "idle" : "loading",
	);

	useEffect(() => {
		if (!open || atlas) return;

		let cancelled = false;
		setStatus("loading");
		loadFontAtlas().then((data) => {
			if (cancelled) return;
			if (data) {
				setAtlas(data);
			}
			setStatus("idle");
		});
		return () => {
			cancelled = true;
		};
	}, [open, atlas]);

	const retry = useCallback(() => {
		clearFontAtlasCache();
		setStatus("loading");
		loadFontAtlas().then((data) => {
			if (data) {
				setAtlas(data);
			}
			setStatus("idle");
		});
	}, []);

	const fontNames = useMemo(() => {
		const atlasFonts = atlas ? Object.keys(atlas.fonts) : [];
		return [...new Set([...atlasFonts, ...SYSTEM_FONTS])].sort();
	}, [atlas]);

	return { atlas, status, fontNames, retry };
}
