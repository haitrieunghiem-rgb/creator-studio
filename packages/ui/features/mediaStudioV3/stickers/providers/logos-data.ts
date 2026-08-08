/** Curated brand logos — slug khớp Simple Icons (cdn.simpleicons.org). */
export type LogoGroupId = "social" | "tech" | "entertainment";

export interface LogoRecord {
	slug: string;
	name: string;
	group: LogoGroupId;
	/** Màu thương hiệu (hex không #) — optional cho CDN. */
	brandColor?: string;
}

export const LOGO_GROUPS: Record<LogoGroupId, string> = {
	social: "Mạng xã hội",
	tech: "Công nghệ",
	entertainment: "Giải trí",
};

export const LOGOS: LogoRecord[] = [
	{ slug: "youtube", name: "YouTube", group: "social", brandColor: "FF0000" },
	{ slug: "tiktok", name: "TikTok", group: "social" },
	{ slug: "instagram", name: "Instagram", group: "social", brandColor: "E4405F" },
	{ slug: "facebook", name: "Facebook", group: "social", brandColor: "0866FF" },
	{ slug: "x", name: "X (Twitter)", group: "social" },
	{ slug: "discord", name: "Discord", group: "social", brandColor: "5865F2" },
	{ slug: "telegram", name: "Telegram", group: "social", brandColor: "26A5E4" },
	{ slug: "google", name: "Google", group: "tech", brandColor: "4285F4" },
	{ slug: "apple", name: "Apple", group: "tech" },
	{ slug: "linkedin", name: "LinkedIn", group: "tech", brandColor: "0A66C2" },
	{ slug: "github", name: "GitHub", group: "tech" },
	{ slug: "spotify", name: "Spotify", group: "tech", brandColor: "1DB954" },
	{ slug: "nvidia", name: "NVIDIA", group: "tech", brandColor: "76B900" },
	{ slug: "android", name: "Android", group: "tech", brandColor: "3DDC84" },
	{ slug: "netflix", name: "Netflix", group: "entertainment", brandColor: "E50914" },
];
