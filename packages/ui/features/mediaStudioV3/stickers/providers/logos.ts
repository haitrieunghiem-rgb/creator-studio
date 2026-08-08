import { buildStickerId, parseStickerId } from "../sticker-id";
import type {
	StickerBrowseResult,
	StickerItem,
	StickerProvider,
	StickerSearchResult,
} from "../types";
import { LOGO_GROUPS, LOGOS, type LogoRecord } from "./logos-data";

const LOGOS_PROVIDER_ID = "logos";
const DEFAULT_SEARCH_LIMIT = 60;

/** SVG trong thư mục `logos/` của frontend (offline). */
export function buildLocalLogoUrl({ slug }: { slug: string }): string {
	return `logos/${encodeURIComponent(slug.trim().toLowerCase())}.svg`;
}

/** CDN fallback khi file local chưa sync. */
export function buildCdnLogoUrl({
	slug,
	brandColor,
}: {
	slug: string;
	brandColor?: string;
}): string {
	const normalized = slug.trim().toLowerCase();
	if (brandColor) {
		return `https://cdn.simpleicons.org/${encodeURIComponent(normalized)}/${brandColor.replace(/^#/, "")}`;
	}
	return `https://cdn.simpleicons.org/${encodeURIComponent(normalized)}`;
}

function toStickerItem({ logo }: { logo: LogoRecord }): StickerItem {
	const localUrl = buildLocalLogoUrl({ slug: logo.slug });
	const cdnUrl = buildCdnLogoUrl({ slug: logo.slug, brandColor: logo.brandColor });
	return {
		id: buildStickerId({
			providerId: LOGOS_PROVIDER_ID,
			providerValue: logo.slug,
		}),
		provider: LOGOS_PROVIDER_ID,
		name: logo.name,
		previewUrl: localUrl,
		metadata: {
			slug: logo.slug,
			group: logo.group,
			fallbackPreviewUrl: cdnUrl,
		},
	};
}

function findLogoBySlug({ slug }: { slug: string }): LogoRecord | undefined {
	const normalized = slug.trim().toLowerCase();
	return LOGOS.find((l) => l.slug === normalized);
}

function filterLogosByQuery({ query }: { query: string }): LogoRecord[] {
	const q = query.trim().toLowerCase();
	if (!q) return LOGOS;
	return LOGOS.filter(
		(logo) =>
			logo.name.toLowerCase().includes(q) || logo.slug.toLowerCase().includes(q),
	);
}

export const logosProvider: StickerProvider = {
	id: LOGOS_PROVIDER_ID,
	async search({
		query,
		options,
	}: {
		query: string;
		options?: { limit?: number };
	}): Promise<StickerSearchResult> {
		const limit = options?.limit ?? DEFAULT_SEARCH_LIMIT;
		const filtered = filterLogosByQuery({ query });
		const items = filtered.slice(0, limit).map((logo) => toStickerItem({ logo }));
		return {
			items,
			total: filtered.length,
			hasMore: filtered.length > limit,
		};
	},
	async browse(): Promise<StickerBrowseResult> {
		const groupOrder = Object.keys(LOGO_GROUPS) as Array<keyof typeof LOGO_GROUPS>;
		return {
			sections: groupOrder.map((groupId) => ({
				id: groupId,
				title: LOGO_GROUPS[groupId],
				items: LOGOS.filter((l) => l.group === groupId).map((logo) =>
					toStickerItem({ logo }),
				),
				layout: "grid" as const,
			})),
		};
	},
	resolveUrl({ stickerId }: { stickerId: string }): string {
		const { providerValue } = parseStickerId({ stickerId });
		const logo = findLogoBySlug({ slug: providerValue });
		// Render/export: ưu tiên local; CDN khi chưa có file trong `logos/`.
		return logo
			? buildLocalLogoUrl({ slug: logo.slug })
			: buildLocalLogoUrl({ slug: providerValue });
	},
};
