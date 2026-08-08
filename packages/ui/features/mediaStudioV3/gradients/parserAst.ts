import type {
	GradientAst,
	GradientOrientation,
	GradientType,
} from "./parserTypes";
import {
	error,
	getParserInput,
	matchCall,
	matchListing,
	scan,
	setParserInput,
	tokens,
} from "./parserEngine";
import { matchColorStop } from "./parserColorParse";
import {
	matchLinearOrientation,
	matchListRadialOrientations,
} from "./parserOrientationParse";

const getAst = (): Array<GradientAst> => {
	const ast = matchListDefinitions();

	if (getParserInput().length > 0) {
		error({ message: "Invalid input not EOF" });
	}

	return ast;
};

const matchListDefinitions = (): Array<GradientAst> =>
	matchListing({ matcher: matchDefinition });

const matchDefinition = (): GradientAst | undefined =>
	matchGradient({
		gradientType: "linear-gradient",
		pattern: tokens.linearGradient,
		orientationMatcher: matchLinearOrientation,
	}) ||
	matchGradient({
		gradientType: "repeating-linear-gradient",
		pattern: tokens.repeatingLinearGradient,
		orientationMatcher: matchLinearOrientation,
	}) ||
	matchGradient({
		gradientType: "radial-gradient",
		pattern: tokens.radialGradient,
		orientationMatcher: matchListRadialOrientations,
	}) ||
	matchGradient({
		gradientType: "repeating-radial-gradient",
		pattern: tokens.repeatingRadialGradient,
		orientationMatcher: matchListRadialOrientations,
	});

const matchGradient = ({
	gradientType,
	pattern,
	orientationMatcher,
}: {
	gradientType: GradientType;
	pattern: RegExp;
	orientationMatcher: () => GradientOrientation | undefined;
}): GradientAst | undefined =>
	matchCall({
		pattern,
		callback: () => {
			const orientation = orientationMatcher();
			if (orientation && !scan({ regexp: tokens.comma })) {
				error({ message: "Missing comma before color stops" });
			}

			return {
				type: gradientType,
				orientation,
				colorStops: matchListing({ matcher: matchColorStop }),
			};
		},
	});

export const parseGradient = ({
	code,
}: {
	code: string;
}): Array<GradientAst> => {
	let trimmed = code.toString().trim();
	if (trimmed.endsWith(";")) {
		trimmed = trimmed.slice(0, -1);
	}
	setParserInput({ code: trimmed });
	return getAst();
};

export const GradientParser = {
	parse: parseGradient,
};
