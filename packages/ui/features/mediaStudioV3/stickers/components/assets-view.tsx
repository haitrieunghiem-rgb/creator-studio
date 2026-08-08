
import type { CSSProperties } from "react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { MapPin } from "@ui/icons/lucide";
import { Button } from "@v3/components/ui/button";
import { Input } from "@v3/components/ui/input";
import { CreatorLoadingState } from "@ui/components/CreatorLoadingState";
import { Tabs, TabsList, TabsTrigger } from "@v3/components/ui/tabs";
import { STICKER_CATEGORIES } from "@v3/stickers/categories";
import { getRegionLabel, resolveQueryToRegions } from "@v3/stickers";
import type {
	StickerBrowseSection,
	StickerCategory,
	StickerItem as StickerData,
} from "@v3/stickers";
import { useStickersStore } from "@v3/stickers/stickers-store";
import { HappyIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@v3/compat/hugeicons";
import { StickerItem } from "./sticker-item";

export function StickersView() {
	const { t } = useTranslation();
	const {
		browseContent,
		browseStickers,
		searchQuery,
		searchStickers,
		selectedCategory,
		setSearchQuery,
		setSelectedCategory,
		viewMode,
	} = useStickersStore();

	useEffect(() => {
		if (viewMode === "browse" && !browseContent) {
			void browseStickers();
		}
	}, [browseContent, browseStickers, viewMode]);

	return (
		<div className="flex h-full flex-col">
			<div className="studio-panel-toolbar border-b border-border px-2 py-1.5">
				<Input
					size="sm"
					variant="default"
					placeholder={t("studio.stickerBrowser.searchPlaceholder")}
					value={searchQuery}
					onChange={(e) => {
						setSearchQuery({ query: e.target.value });
						void searchStickers({ query: e.target.value });
					}}
					showClearIcon
					onClear={() => {
						setSearchQuery({ query: "" });
						void searchStickers({ query: "" });
					}}
					className="w-full"
					containerClassName="w-full"
				/>
			</div>

			<Tabs
				value={selectedCategory}
				onValueChange={(value) => {
					setSelectedCategory({ category: value as StickerCategory });
				}}
				variant="underline"
				className="mt-1 flex min-h-0 flex-1 flex-col"
			>
				<TabsList aria-label={t("studio.stickerBrowser.categoriesAria")}>
					{Object.keys(STICKER_CATEGORIES).map((key) => (
						<TabsTrigger className="text-kb-xs" key={key} value={key}>
							{t(`studio.stickerBrowser.categories.${key}`)}
						</TabsTrigger>
					))}
				</TabsList>
				<div className="min-h-0 flex-1 overflow-y-auto px-2 pt-2">
					<StickersContentView />
				</div>
			</Tabs>
		</div>
	);
}

function StickerGrid({
	items,
	shouldCapSize = false,
}: {
	items: StickerData[];
	shouldCapSize?: boolean;
}) {
	const gridStyle: CSSProperties & {
		"--sticker-min": string;
		"--sticker-max"?: string;
	} = {
		gridTemplateColumns: shouldCapSize
			? "repeat(auto-fill, minmax(var(--sticker-min, 64px), var(--sticker-max, 96px)))"
			: "repeat(auto-fill, minmax(var(--sticker-min, 64px), 1fr))",
		"--sticker-min": "64px",
		...(shouldCapSize ? { "--sticker-max": "96px" } : {}),
	};

	return (
		<div className="grid gap-1.5" style={gridStyle}>
			{items.map((item) => (
				<StickerItem key={item.id} item={item} shouldCapSize={shouldCapSize} />
			))}
		</div>
	);
}

function StickerRow({ items }: { items: StickerData[] }) {
	return (
		<div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hidden">
			{items.map((item) => (
				<div key={item.id} className="w-16 shrink-0">
					<StickerItem item={item} shouldCapSize containerClassName="w-full" />
				</div>
			))}
		</div>
	);
}

function EmptyView({ message }: { message: string }) {
	const { t } = useTranslation();
	return (
		<div className="flex h-full flex-col items-center justify-center gap-2 bg-background p-3">
			<HugeiconsIcon
				icon={HappyIcon}
				className="size-6 text-muted-foreground"
			/>
			<div className="flex flex-col gap-1 text-center">
				<p className="text-kb-xs font-medium">
					{t("studio.stickerBrowser.emptyTitle")}
				</p>
				<p className="text-balance text-kb-xs text-muted-foreground">
					{message}
				</p>
			</div>
		</div>
	);
}

function RegionBanner({ region }: { region: string }) {
	return (
		<div className="flex h-7 items-center gap-1.5 rounded-md border border-secondary-border bg-secondary px-2">
			<MapPin className="size-3 shrink-0 text-cyan-400" />
			<span className="text-kb-xs font-semibold text-secondary-foreground">{region}</span>
		</div>
	);
}

function StickersContentView() {
	const { t } = useTranslation();
	const {
		browseContent,
		clearRecentStickers,
		isBrowsing,
		isSearching,
		searchQuery,
		searchResults,
		selectedCategory,
		setSelectedCategory,
		viewMode,
	} = useStickersStore();

	if (viewMode === "search") {
		if (isSearching) {
			return (
				<div className="px-2 py-4">
					<CreatorLoadingState variant="skeleton" count={4} />
				</div>
			);
		}

		if (searchResults?.items.length) {
			const normalizedQuery = searchQuery.trim().toLowerCase();
			const isRegionSearch =
				selectedCategory === "flags" &&
				resolveQueryToRegions({ query: normalizedQuery }) !== null;
			const regionLabel = getRegionLabel({ query: normalizedQuery });

			return (
				<div className="flex flex-col gap-2 pb-2">
					{isRegionSearch && <RegionBanner region={regionLabel} />}
					<div className="flex items-center justify-between">
						<span className="text-kb-xs text-muted-foreground">
							{t("studio.stickerBrowser.results", {
								count: searchResults.total,
							})}
						</span>
					</div>
					<StickerGrid items={searchResults.items} />
				</div>
			);
		}

		// "all" tab search — sections are in browseContent, fall through to section rendering below
		if (selectedCategory !== "all" && searchQuery) {
			return (
				<EmptyView
					message={t("studio.stickerBrowser.notFound", {
						query: searchQuery,
					})}
				/>
			);
		}
	}

	if (isBrowsing && !browseContent) {
		return (
			<div className="px-2 py-4">
				<CreatorLoadingState variant="skeleton" count={4} />
			</div>
		);
	}

	if (!browseContent?.sections.length) {
		const categoryLabel = t(
			`studio.stickerBrowser.categories.${selectedCategory}`,
		);
		return (
			<EmptyView
				message={
					viewMode === "search"
						? t("studio.stickerBrowser.notFound", {
								query: searchQuery,
							})
						: selectedCategory === "all"
							? t("studio.stickerBrowser.noneAvailable")
							: t("studio.stickerBrowser.noneInCategory", {
									category: categoryLabel,
								})
				}
			/>
		);
	}

	return (
		<div className="flex flex-col gap-2.5 pb-2">
			{browseContent.sections.map((section) => (
				<StickerSection
					key={section.id}
					section={section}
					onClearRecent={clearRecentStickers}
					onSeeAll={(category) => {
						setSelectedCategory({ category });
					}}
				/>
			))}
		</div>
	);
}

function StickerSection({
	section,
	onClearRecent,
	onSeeAll,
}: {
	section: StickerBrowseSection;
	onClearRecent: () => void;
	onSeeAll: (category: StickerCategory) => void;
}) {
	const { t } = useTranslation();
	const categoryKey = section.id as StickerCategory;
	const sectionTitle =
		section.id === "recent"
			? t("studio.stickerBrowser.recent")
			: section.id in STICKER_CATEGORIES
				? t(`studio.stickerBrowser.categories.${categoryKey}`)
				: section.title;
	const hasHeader =
		Boolean(sectionTitle) || section.id === "recent" || section.action;

	return (
		<div className="flex flex-col gap-1.5">
			{hasHeader && (
				<div className="flex items-center justify-between gap-2">
					{sectionTitle ? (
						<p className="text-kb-xs text-muted-foreground">{sectionTitle}</p>
					) : (
						<div />
					)}

					<div className="ml-auto flex items-center gap-2">
						{section.id === "recent" && (
							<Button
								onClick={onClearRecent}
								variant="text"
								size="sm"
								className="h-auto gap-1 p-0 text-kb-2xs text-muted-foreground"
							>
								{t("studio.stickerBrowser.clear")}
							</Button>
						)}

						{section.action?.type === "see-all" && section.action.category && (
							<Button
								variant="text"
								size="sm"
								className="h-auto gap-1 p-0 text-kb-2xs text-primary"
								onClick={() => {
									onSeeAll(section.action?.category as StickerCategory);
								}}
							>
								{t("studio.stickerBrowser.seeAll")}
							</Button>
						)}
					</div>
				</div>
			)}

			{section.layout === "row" ? (
				<StickerRow items={section.items} />
			) : (
				<StickerGrid items={section.items} />
			)}
		</div>
	);
}
