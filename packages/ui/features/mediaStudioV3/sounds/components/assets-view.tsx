import { Tabs, TabsContent, TabsList, TabsTrigger } from "@v3/components/ui/tabs";
import { SavedSoundsList } from "./saved-sounds-list";
import { SoundEffectsList } from "./sound-effects-list";

export function SoundsView() {
	return (
		<div className="flex h-full flex-col">
			<Tabs defaultValue="sound-effects" className="flex h-full flex-col">
				<div className="studio-panel-toolbar border-b border-border px-2 py-1.5">
					<TabsList className="h-7">
						<TabsTrigger value="sound-effects">Hiệu ứng âm</TabsTrigger>
						<TabsTrigger value="saved">Đã lưu</TabsTrigger>
					</TabsList>
				</div>
				<TabsContent
					value="sound-effects"
					className="mt-0 flex min-h-0 flex-1 flex-col p-5 pt-0"
				>
					<SoundEffectsList />
				</TabsContent>
				<TabsContent
					value="saved"
					className="mt-0 flex min-h-0 flex-1 flex-col p-5 pt-0"
				>
					<SavedSoundsList />
				</TabsContent>
			</Tabs>
		</div>
	);
}

export { AudioItem } from "./audio-item";
export { useSoundPreview } from "./use-sound-preview";
export { SoundEffectsList } from "./sound-effects-list";
export { SavedSoundsList } from "./saved-sounds-list";
