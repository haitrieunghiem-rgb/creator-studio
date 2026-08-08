import type { StickerProvider } from "@v3/stickers/types";
import { DefinitionRegistry } from "@v3/params/registry";

export class StickersRegistry extends DefinitionRegistry<string, StickerProvider> {
	constructor() {
		super("sticker provider");
	}
}

export const stickersRegistry = new StickersRegistry();
