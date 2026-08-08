export type Tokens = {
	linearGradient: RegExp;
	repeatingLinearGradient: RegExp;
	radialGradient: RegExp;
	repeatingRadialGradient: RegExp;
	sideOrCorner: RegExp;
	extentKeywords: RegExp;
	positionKeywords: RegExp;
	pixelValue: RegExp;
	percentageValue: RegExp;
	emValue: RegExp;
	angleValue: RegExp;
	radianValue: RegExp;
	startCall: RegExp;
	endCall: RegExp;
	comma: RegExp;
	hexColor: RegExp;
	literalColor: RegExp;
	rgbColor: RegExp;
	rgbaColor: RegExp;
	varColor: RegExp;
	calcValue: RegExp;
	variableName: RegExp;
	number: RegExp;
	hslColor: RegExp;
	hslaColor: RegExp;
};

export const tokens: Tokens = {
	linearGradient: /^(-(webkit|o|ms|moz)-)?(linear-gradient)/i,
	repeatingLinearGradient:
		/^(-(webkit|o|ms|moz)-)?(repeating-linear-gradient)/i,
	radialGradient: /^(-(webkit|o|ms|moz)-)?(radial-gradient)/i,
	repeatingRadialGradient:
		/^(-(webkit|o|ms|moz)-)?(repeating-radial-gradient)/i,
	sideOrCorner:
		/^to (left (top|bottom)|right (top|bottom)|top (left|right)|bottom (left|right)|left|right|top|bottom)/i,
	extentKeywords:
		/^(closest-side|closest-corner|farthest-side|farthest-corner|contain|cover)/,
	positionKeywords: /^(left|center|right|top|bottom)/i,
	pixelValue: /^(-?(([0-9]*\.[0-9]+)|([0-9]+\.?)))px/,
	percentageValue: /^(-?(([0-9]*\.[0-9]+)|([0-9]+\.?)))%/,
	emValue: /^(-?(([0-9]*\.[0-9]+)|([0-9]+\.?)))em/,
	angleValue: /^(-?(([0-9]*\.[0-9]+)|([0-9]+\.?)))deg/,
	radianValue: /^(-?(([0-9]*\.[0-9]+)|([0-9]+\.?)))rad/,
	startCall: /^\(/,
	endCall: /^\)/,
	comma: /^,/,
	hexColor: /^#([0-9a-fA-F]+)/,
	literalColor: /^([a-zA-Z]+)/,
	rgbColor: /^rgb/i,
	rgbaColor: /^rgba/i,
	varColor: /^var/i,
	calcValue: /^calc/i,
	variableName: /^(--[a-zA-Z0-9-,\s#]+)/,
	number: /^(([0-9]*\.[0-9]+)|([0-9]+\.?))/,
	hslColor: /^hsl/i,
	hslaColor: /^hsla/i,
};

let input = "";

export const getParserInput = (): string => input;

export const setParserInput = ({ code }: { code: string }): void => {
	input = code;
};

export const error = ({ message }: { message: string }): never => {
	const err = new Error(`${input}: ${message}`);
	(err as Error & { source?: string }).source = input;
	throw err;
};

export const matchCall = <T>({
	pattern,
	callback,
}: {
	pattern: RegExp;
	callback: (captures: RegExpExecArray) => T;
}): T | undefined => {
	const captures = scan({ regexp: pattern });

	if (!captures) {
		return undefined;
	}

	if (!scan({ regexp: tokens.startCall })) {
		error({ message: "Missing (" });
	}

	const result = callback(captures);

	if (!scan({ regexp: tokens.endCall })) {
		error({ message: "Missing )" });
	}

	return result;
};

export const matchListing = <T>({
	matcher,
}: {
	matcher: () => T | undefined;
}): Array<T> => {
	const captures = matcher();
	const result: Array<T> = [];

	if (!captures) {
		return result;
	}

	result.push(captures);
	while (scan({ regexp: tokens.comma })) {
		const nextCapture = matcher() ?? error({ message: "One extra comma" });
		result.push(nextCapture);
	}

	return result;
};

export const match = <TType extends string>({
	type,
	pattern,
	captureIndex,
}: {
	type: TType;
	pattern: RegExp;
	captureIndex: number;
}): { type: TType; value: string } | undefined => {
	const captures = scan({ regexp: pattern });
	if (!captures) {
		return undefined;
	}

	return {
		type,
		value: captures[captureIndex],
	};
};

export const scan = ({ regexp }: { regexp: RegExp }): RegExpExecArray | null => {
	const blankCaptures = /^[\n\r\t\s]+/.exec(input);
	if (blankCaptures) {
		consume({ size: blankCaptures[0].length });
	}

	const captures = regexp.exec(input);
	if (captures) {
		consume({ size: captures[0].length });
	}

	return captures;
};

export const consume = ({ size }: { size: number }): void => {
	input = input.slice(size);
};
