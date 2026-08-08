import type { Distance, Position, Shape } from "./parserTypes";
import {
	consume,
	error,
	getParserInput,
	match,
	matchCall,
	scan,
	setParserInput,
	tokens,
} from "./parserEngine";

type DirectionalOrientation = { type: "directional"; value: string };
type AngularOrientation = { type: "angular"; value: string };
type LinearOrientation = DirectionalOrientation | AngularOrientation;

type ExtentKeyword = { type: "extent-keyword"; value: string };

type DefaultRadial = { type: "default-radial"; at: Position };

type RadialOrientation =
	| Shape
	| (ExtentKeyword & { at?: Position })
	| DefaultRadial;

type PositionValue = { x?: Distance; y?: Distance };

export const matchLinearOrientation = (): LinearOrientation | undefined => {
	const sideOrCorner = matchSideOrCorner();
	if (sideOrCorner) {
		return sideOrCorner;
	}

	const legacyDirection = match({
		type: "position-keyword",
		pattern: tokens.positionKeywords,
		captureIndex: 1,
	});
	if (legacyDirection) {
		return {
			type: "directional",
			value: legacyDirection.value,
		};
	}

	return matchAngle();
};

export const matchListRadialOrientations = ():
	| Array<RadialOrientation>
	| undefined => {
	const radialOrientation = matchRadialOrientation();
	if (!radialOrientation) {
		return undefined;
	}

	const radialOrientations: Array<RadialOrientation> = [radialOrientation];
	const lookaheadCache = getParserInput();

	if (!scan({ regexp: tokens.comma })) {
		return radialOrientations;
	}

	const nextRadial = matchRadialOrientation();
	if (!nextRadial) {
		setParserInput({ code: lookaheadCache });
		return radialOrientations;
	}

	radialOrientations.push(nextRadial);
	return radialOrientations;
};

export const matchDistance = (): Distance | undefined =>
	match({ type: "%", pattern: tokens.percentageValue, captureIndex: 1 }) ||
	matchPositionKeyword() ||
	matchCalc() ||
	matchLength();

const matchSideOrCorner = (): DirectionalOrientation | undefined =>
	match({ type: "directional", pattern: tokens.sideOrCorner, captureIndex: 1 });

const matchAngle = (): AngularOrientation | undefined =>
	match({ type: "angular", pattern: tokens.angleValue, captureIndex: 1 }) ||
	match({ type: "angular", pattern: tokens.radianValue, captureIndex: 1 });

const matchRadialOrientation = (): RadialOrientation | undefined => {
	const radialType = matchCircle() || matchEllipse();
	if (radialType) {
		radialType.at = matchAtPosition();
		return radialType;
	}

	const extent = matchExtentKeyword();
	if (extent) {
		const positionAt = matchAtPosition();
		if (positionAt) {
			return { ...extent, at: positionAt };
		}
		return extent;
	}

	const implicitEllipse = matchImplicitEllipse();
	if (implicitEllipse) {
		return implicitEllipse;
	}

	const atPosition = matchAtPosition();
	if (atPosition) {
		return { type: "default-radial", at: atPosition };
	}

	const defaultPosition = matchPositioning();
	if (defaultPosition) {
		return { type: "default-radial", at: defaultPosition };
	}

	return undefined;
};

const matchImplicitEllipse = (): Shape | undefined => {
	const lookaheadCache = getParserInput();

	const width = matchDistance();
	if (!width) {
		return undefined;
	}

	const height = matchDistance();
	if (!height) {
		setParserInput({ code: lookaheadCache });
		return undefined;
	}

	const atPos = matchAtPosition();
	if (!atPos) {
		setParserInput({ code: lookaheadCache });
		return undefined;
	}

	return {
		type: "shape",
		value: "ellipse",
		style: { type: "position", value: { x: width, y: height } },
		at: atPos,
	};
};

const matchCircle = (): Shape | undefined => {
	const circle = match({
		type: "shape",
		pattern: /^(circle)/i,
		captureIndex: 0,
	}) as Shape | undefined;

	if (!circle) {
		return undefined;
	}

	circle.style = matchLength() || matchExtentKeyword();
	circle.value = "circle";
	return circle;
};

const matchEllipse = (): Shape | undefined => {
	const ellipse = match({
		type: "shape",
		pattern: /^(ellipse)/i,
		captureIndex: 0,
	}) as Shape | undefined;

	if (!ellipse) {
		return undefined;
	}

	ellipse.style = matchPositioning() || matchDistance() || matchExtentKeyword();
	ellipse.value = "ellipse";
	return ellipse;
};

const matchExtentKeyword = (): ExtentKeyword | undefined =>
	match({
		type: "extent-keyword",
		pattern: tokens.extentKeywords,
		captureIndex: 1,
	});

const matchAtPosition = (): Position | undefined => {
	if (!match({ type: "position", pattern: /^at/, captureIndex: 0 })) {
		return undefined;
	}

	const positioning = matchPositioning();
	if (!positioning) {
		error({ message: "Missing positioning value" });
	}

	return positioning;
};

const matchPositioning = (): Position | undefined => {
	const location = matchCoordinates();

	if (!location.x && !location.y) {
		return undefined;
	}

	return {
		type: "position",
		value: location,
	};
};

const matchCoordinates = (): PositionValue => ({
	x: matchDistance(),
	y: matchDistance(),
});

const matchPositionKeyword = (): Distance | undefined =>
	match({
		type: "position-keyword",
		pattern: tokens.positionKeywords,
		captureIndex: 1,
	});

const matchCalc = (): Distance | undefined =>
	matchCall({
		pattern: tokens.calcValue,
		callback: () => {
			const parserInput = getParserInput();
			let openParenCount = 1;
			let index = 0;

			while (openParenCount > 0 && index < parserInput.length) {
				const char = parserInput.charAt(index);
				if (char === "(") {
					openParenCount++;
				} else if (char === ")") {
					openParenCount--;
				}
				index++;
			}

			if (openParenCount > 0) {
				error({ message: "Missing closing parenthesis in calc() expression" });
			}

			const calcContent = parserInput.slice(0, index - 1);
			consume({ size: index - 1 });

			return {
				type: "calc",
				value: calcContent,
			};
		},
	});

const matchLength = (): Distance | undefined =>
	match({ type: "px", pattern: tokens.pixelValue, captureIndex: 1 }) ||
	match({ type: "em", pattern: tokens.emValue, captureIndex: 1 });
