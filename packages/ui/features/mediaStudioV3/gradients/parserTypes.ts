type GradientType =
	| "linear-gradient"
	| "repeating-linear-gradient"
	| "radial-gradient"
	| "repeating-radial-gradient";

type DirectionalOrientation = { type: "directional"; value: string };
type AngularOrientation = { type: "angular"; value: string };
type LinearOrientation = DirectionalOrientation | AngularOrientation;

export type Distance =
	| { type: "%"; value: string }
	| { type: "position-keyword"; value: string }
	| { type: "calc"; value: string }
	| { type: "px"; value: string }
	| { type: "em"; value: string };

type PositionValue = { x?: Distance; y?: Distance };
export type Position = { type: "position"; value: PositionValue };

type ExtentKeyword = { type: "extent-keyword"; value: string };

type ShapeValue = "circle" | "ellipse";
export type Shape = {
	type: "shape";
	value: ShapeValue;
	style?: Distance | ExtentKeyword | Position;
	at?: Position;
};

type DefaultRadial = { type: "default-radial"; at: Position };

type RadialOrientation =
	| Shape
	| (ExtentKeyword & { at?: Position })
	| DefaultRadial;

export type GradientOrientation = LinearOrientation | Array<RadialOrientation>;

export type Color =
	| { type: "hex"; value: string }
	| { type: "literal"; value: string }
	| { type: "rgb"; value: Array<string> }
	| { type: "rgba"; value: Array<string> }
	| { type: "hsl"; value: [string, string, string] }
	| { type: "hsla"; value: [string, string, string, string] }
	| { type: "var"; value: string };

export type ColorStop = Color & { length?: Distance };

export type GradientAst = {
	type: GradientType;
	orientation: GradientOrientation | undefined;
	colorStops: Array<ColorStop>;
};

export type { GradientType, LinearOrientation, RadialOrientation };
