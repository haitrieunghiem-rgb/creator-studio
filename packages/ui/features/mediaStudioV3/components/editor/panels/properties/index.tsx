
import { ScrollArea } from "@v3/components/ui/scroll-area";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@v3/components/ui/tooltip";
import { useEditor } from "@v3/editor/use-editor";
import { useElementSelection } from "@v3/timeline/hooks/element/use-element-selection";
import { usePropertiesStore } from "./stores/properties-store";
import { getPropertiesConfig } from "./registry";
import { cn } from "@v3/utils/ui";
import { EmptyView } from "./empty-view";

function PropertiesPanelShell({ children }: { children: React.ReactNode }) {
	return (
		<div className="panel studio-docked-panel flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
			<div className="studio-panel-header flex h-8 shrink-0 items-center border-b border-border px-3">
				<span className="text-kb-xs font-semibold tracking-wide text-foreground">
					Thuộc tính
				</span>
			</div>
			<div className="min-h-0 min-w-0 flex-1 overflow-hidden">{children}</div>
		</div>
	);
}

export function PropertiesPanel() {
	const editor = useEditor();
	useEditor((e) => e.scenes.getActiveSceneOrNull());
	useEditor((e) => e.media.getAssets());
	const { selectedElements } = useElementSelection();
	const { activeTabPerType, setActiveTab } = usePropertiesStore();

	if (selectedElements.length === 0) {
		return (
			<PropertiesPanelShell>
				<EmptyView />
			</PropertiesPanelShell>
		);
	}

	if (selectedElements.length > 1) {
		return (
			<PropertiesPanelShell>
				<p className="text-muted-foreground flex h-full items-center justify-center p-4 text-center text-kb-md">
					Đã chọn {selectedElements.length} phần tử.
				</p>
			</PropertiesPanelShell>
		);
	}

	const mediaAssets = editor.media.getAssets();

	const elementsWithTracks = editor.timeline.getElementsWithTracks({
		elements: selectedElements,
	});
	const elementWithTrack = elementsWithTracks[0];

	if (!elementWithTrack) return null;

	const { element, track } = elementWithTrack;
	const config = getPropertiesConfig({ element, mediaAssets });
	const visibleTabs = config.tabs;

	const storedTabId = activeTabPerType[element.type];
	const isStoredTabVisible = visibleTabs.some((t) => t.id === storedTabId);
	const activeTabId = isStoredTabVisible ? storedTabId : config.defaultTab;
	const activeTab =
		visibleTabs.find((t) => t.id === activeTabId) ?? visibleTabs[0];

	if (!activeTab) return null;

	return (
		<div className="panel studio-docked-panel flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
			<div className="studio-panel-header flex h-8 shrink-0 items-center border-b border-border px-3">
				<span className="text-kb-xs font-semibold tracking-wide text-foreground">
					Thuộc tính
				</span>
			</div>
			<div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
			<TooltipProvider delayDuration={0}>
				<div className="studio-asset-rail flex w-11 shrink-0 flex-col gap-0 border-r border-border p-0 scrollbar-hidden overflow-y-auto">
					{visibleTabs.map((tab) => (
						<Tooltip key={tab.id}>
							<TooltipTrigger asChild>
								<button
									type="button"
									onClick={() =>
										setActiveTab({
											elementType: element.type,
											tabId: tab.id,
										})
									}
									aria-label={tab.label}
									aria-current={tab.id === activeTab.id ? "page" : undefined}
									className={cn(
										"studio-pressable studio-asset-rail-btn relative flex h-10 w-full shrink-0 items-center justify-center",
										tab.id === activeTab.id && "studio-asset-rail-btn--active",
										tab.id !== activeTab.id && "text-muted-foreground",
									)}
								>
									{tab.icon}
								</button>
							</TooltipTrigger>
							<TooltipContent side="right">{tab.label}</TooltipContent>
						</Tooltip>
					))}
				</div>
			</TooltipProvider>
			<ScrollArea className="flex-1 scrollbar-hidden">
				{activeTab.content({ trackId: track.id })}
			</ScrollArea>
			</div>
		</div>
	);
}
