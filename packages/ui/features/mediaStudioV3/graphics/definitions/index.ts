import { graphicsRegistry } from "../registry";
import { arrowGraphicDefinition } from "./arrow";
import { ellipseGraphicDefinition } from "./ellipse";
import { parallelogramGraphicDefinition } from "./parallelogram";
import { polygonGraphicDefinition } from "./polygon";
import { rectangleGraphicDefinition } from "./rectangle";
import { starGraphicDefinition } from "./star";
import { paintLayerGraphicDefinition } from "./paint-layer";

const defaultGraphicDefinitions = [
	arrowGraphicDefinition,
	rectangleGraphicDefinition,
	ellipseGraphicDefinition,
	polygonGraphicDefinition,
	starGraphicDefinition,
	parallelogramGraphicDefinition,
	paintLayerGraphicDefinition,
];

export function registerDefaultGraphics(): void {
	for (const definition of defaultGraphicDefinitions) {
		if (graphicsRegistry.has(definition.id)) {
			continue;
		}
		graphicsRegistry.register({
			key: definition.id,
			definition,
		});
	}
}

export {
	arrowGraphicDefinition,
	ellipseGraphicDefinition,
	parallelogramGraphicDefinition,
	polygonGraphicDefinition,
	rectangleGraphicDefinition,
	starGraphicDefinition,
	paintLayerGraphicDefinition,
};
export { STROKE_ALIGN_PARAM } from "./shared";
