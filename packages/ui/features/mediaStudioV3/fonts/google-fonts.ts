import type { FontAtlas } from "@v3/fonts/types";
import { LOCAL_FONT_FAMILIES, SYSTEM_FONTS } from "@v3/fonts/system-fonts";

const GOOGLE_FONTS_CSS = "https://fonts.googleapis.com/css2";

function publicAssetUrl(relativePath: string): string {
	const base = import.meta.env.BASE_URL ?? "/";
	return `${base}${relativePath}`.replace(/([^:]\/)\/+/g, "$1");
}

const FONT_ATLAS_PATH = publicAssetUrl("fonts/font-atlas.json");
const FONT_CHUNK_PATH_PREFIX = publicAssetUrl("fonts/font-chunk-");

export function getFontChunkUrl(chunkIndex: number): string {
	return `${FONT_CHUNK_PATH_PREFIX}${chunkIndex}.avif`;
}

const fullLoaded = new Set<string>();

let cachedAtlas: FontAtlas | null = null;
let atlasFetchPromise: Promise<FontAtlas | null> | null = null;

function encodeGoogleFontsFamily(family: string): string {
	return family.replace(/ /g, "+");
}

export function getCachedFontAtlas(): FontAtlas | null {
	return cachedAtlas;
}

export function clearFontAtlasCache(): void {
	cachedAtlas = null;
	atlasFetchPromise = null;
	fullLoaded.clear();
}

export function loadFontAtlas(): Promise<FontAtlas | null> {
	if (cachedAtlas) return Promise.resolve(cachedAtlas);
	if (atlasFetchPromise) return atlasFetchPromise;

	atlasFetchPromise = fetch(FONT_ATLAS_PATH)
		.then(async (response) => {
			const contentType = response.headers.get("content-type") ?? "";
			if (!response.ok) {
				console.warn(
					`[fontAtlas] fetch ${FONT_ATLAS_PATH} -> ${response.status}, fonts fallback system stack`,
				);
				return null;
			}
			if (!contentType.includes("json")) {
				console.warn(
					`[fontAtlas] fetch ${FONT_ATLAS_PATH} -> non-JSON (${contentType || "unknown"}), fonts fallback system stack`,
				);
				return null;
			}
			const data: FontAtlas = await response.json();
			cachedAtlas = data;
			preloadChunkImages({ atlas: data });
			return data;
		})
		.catch((err: unknown) => {
			// Atlas miss → text element render bằng system font, không crash. Vẫn cần log
			// vì user thấy preview lệch typography so với render output.
			console.warn(
				`[fontAtlas] load failed:`,
				err instanceof Error ? err.message : err,
			);
			return null;
		});

	return atlasFetchPromise;
}

function preloadChunkImages({ atlas }: { atlas: FontAtlas }): void {
	const maxChunk = Math.max(
		...Object.values(atlas.fonts).map((entry) => entry.ch),
	);
	for (let i = 0; i <= maxChunk; i++) {
		// hint browser to preload chunk images without blocking
		const img = new Image();
		img.src = getFontChunkUrl(i);
	}
}

export async function loadFullFont({
	family,
	weights = [400, 700],
}: {
	family: string;
	weights?: number[];
}): Promise<void> {
	if (fullLoaded.has(family)) return;

	const url = `${GOOGLE_FONTS_CSS}?family=${encodeGoogleFontsFamily(family)}:wght@${weights.join(";")}&display=swap`;
	const link = document.createElement("link");
	link.rel = "stylesheet";
	link.href = url;
	document.head.appendChild(link);
	await new Promise<void>((resolve) => {
		link.addEventListener("load", () => resolve(), { once: true });
		link.addEventListener("error", () => resolve(), { once: true });
	});
	// Font = trang trí. Khi offline hoặc CSP chặn fonts.googleapis.com
	// thì `document.fonts.load` reject NetworkError. CẤM để nó ném ra ngoài: caller
	// `loadFonts` được await trong `loadProjectFromStorage` → throw ở đây làm HỎNG cả
	// loadProject → editor fallback project RỖNG (timeline trống). Fail → fallback
	// system font, không crash (đồng bộ triết lý `loadFontAtlas`).
	try {
		await Promise.all(
			weights.map((weight) =>
				document.fonts.load(`${weight} 16px "${family.replace(/"/g, '\\"')}"`),
			),
		);
	} catch (err) {
		console.warn(
			`[fonts] loadFullFont "${family}" fail, fallback system:`,
			err instanceof Error ? err.message : err,
		);
	}
	fullLoaded.add(family);
}

/** Preload local @font-face resources before canvas 2D rendering. */
export async function loadLocalFont({
	family,
	weights = [400, 700],
}: {
	family: string;
	weights?: number[];
}): Promise<void> {
	if (fullLoaded.has(family)) return;

	// Xem ghi chú ở loadFullFont: KHÔNG để document.fonts.load reject (NetworkError)
	// thoát ra làm hỏng loadProject → timeline trống. Fail → fallback system font.
	try {
		await Promise.all(
			weights.map((weight) =>
				document.fonts.load(`${weight} 16px "${family.replace(/"/g, '\\"')}"`),
			),
		);
	} catch (err) {
		console.warn(
			`[fonts] loadLocalFont "${family}" fail, fallback system:`,
			err instanceof Error ? err.message : err,
		);
	}
	fullLoaded.add(family);
}

export async function loadStudioDefaultFonts(): Promise<void> {
	await Promise.all(
		[...LOCAL_FONT_FAMILIES].map((family) => loadLocalFont({ family })),
	);
}

export async function loadFonts({
	families,
}: {
	families: string[];
}): Promise<void> {
	const localFonts = families.filter((family) => LOCAL_FONT_FAMILIES.has(family));
	const googleFonts = families.filter((family) => !SYSTEM_FONTS.has(family));
	await Promise.all([
		...localFonts.map((family) => loadLocalFont({ family })),
		...googleFonts.map((family) => loadFullFont({ family })),
	]);
}
