/**
 * Bảng khai báo param theo element type — data thuần (§11 miễn trừ data table;
 * tách file riêng để registryLookup giữ logic lookup/read/write).
 */
import { MIN_TRANSFORM_SCALE } from "@v3/animation/transform";
import type { BlendMode } from "@v3/rendering";
import type { ElementType } from "@v3/timeline";
import { DEFAULTS } from "@v3/timeline/defaults";
import { VOLUME_DB_MAX, VOLUME_DB_MIN } from "@v3/timeline/audio-constants";
import {
	CORNER_RADIUS_MAX,
	CORNER_RADIUS_MIN,
} from "@v3/text/background";

import {
	DefinitionRegistry,
	type ElementParamDefinition,
} from "./registryCore";

const BLEND_MODE_OPTIONS: Array<{ value: BlendMode; label: string }> = [
	{ value: "normal", label: "Bình thường" },
	{ value: "darken", label: "Tối" },
	{ value: "multiply", label: "Nhân" },
	{ value: "color-burn", label: "Cháy màu" },
	{ value: "lighten", label: "Sáng" },
	{ value: "screen", label: "Phản xạ" },
	{ value: "plus-lighter", label: "Cộng nhẹ" },
	{ value: "color-dodge", label: "Né màu" },
	{ value: "overlay", label: "Phủ" },
	{ value: "soft-light", label: "Sáng nhẹ" },
	{ value: "hard-light", label: "Sáng mạnh" },
	{ value: "difference", label: "Khác biệt" },
	{ value: "exclusion", label: "Loại trừ" },
	{ value: "hue", label: "Sắc độ" },
	{ value: "saturation", label: "Bão hoà" },
	{ value: "color", label: "Màu" },
	{ value: "luminosity", label: "Độ sáng" },
];

const visualElementParams: ElementParamDefinition[] = [
	{
		key: "transform.positionX",
		label: "Vị trí X",
		type: "number",
		default: DEFAULTS.element.transform.position.x,
		min: -100_000,
		step: 1,
	},
	{
		key: "transform.positionY",
		label: "Vị trí Y",
		type: "number",
		default: DEFAULTS.element.transform.position.y,
		min: -100_000,
		step: 1,
	},
	{
		key: "transform.scaleX",
		label: "Co dãn X",
		type: "number",
		default: DEFAULTS.element.transform.scaleX,
		min: MIN_TRANSFORM_SCALE,
		step: 0.01,
	},
	{
		key: "transform.scaleY",
		label: "Co dãn Y",
		type: "number",
		default: DEFAULTS.element.transform.scaleY,
		min: MIN_TRANSFORM_SCALE,
		step: 0.01,
	},
	{
		key: "transform.rotate",
		label: "Xoay",
		type: "number",
		default: DEFAULTS.element.transform.rotate,
		min: -360,
		max: 360,
		step: 1,
	},
	{
		key: "opacity",
		label: "Trong suốt",
		type: "number",
		default: DEFAULTS.element.opacity,
		min: 0,
		max: 1,
		step: 0.01,
	},
	{
		key: "blendMode",
		label: "Chế độ trộn",
		type: "select",
		default: DEFAULTS.element.blendMode,
		keyframable: false,
		options: BLEND_MODE_OPTIONS,
	},
];

const audioElementParams: ElementParamDefinition[] = [
	{
		key: "volume",
		label: "Âm lượng",
		type: "number",
		default: DEFAULTS.element.volume,
		min: VOLUME_DB_MIN,
		max: VOLUME_DB_MAX,
		step: 0.01,
	},
	{
		key: "muted",
		label: "Tắt tiếng",
		type: "boolean",
		default: false,
		keyframable: false,
	},
];

const textElementParams: ElementParamDefinition[] = [
	{
		key: "content",
		label: "Nội dung",
		type: "text",
		default: "Default text",
		keyframable: false,
	},
	{
		key: "fontFamily",
		label: "Phông chữ",
		type: "font",
		default: "Arial",
		keyframable: false,
	},
	{
		key: "fontSize",
		label: "Cỡ chữ",
		type: "number",
		default: 15,
		min: 1,
		step: 1,
	},
	{
		key: "color",
		label: "Màu chữ",
		type: "color",
		default: "#ffffff",
	},
	{
		key: "textAlign",
		label: "Căn lề",
		type: "select",
		default: "center",
		keyframable: false,
		options: [
			{ value: "left", label: "Trái" },
			{ value: "center", label: "Giữa" },
			{ value: "right", label: "Phải" },
		],
	},
	{
		key: "fontWeight",
		label: "Độ đậm",
		type: "select",
		default: "normal",
		keyframable: false,
		options: [
			{ value: "normal", label: "Thường" },
			{ value: "bold", label: "Đậm" },
		],
	},
	{
		key: "fontStyle",
		label: "Kiểu chữ",
		type: "select",
		default: "normal",
		keyframable: false,
		options: [
			{ value: "normal", label: "Thường" },
			{ value: "italic", label: "Nghiêng" },
		],
	},
	{
		key: "textDecoration",
		label: "Trang trí chữ",
		type: "select",
		default: "none",
		keyframable: false,
		options: [
			{ value: "none", label: "Không" },
			{ value: "underline", label: "Gạch dưới" },
			{ value: "line-through", label: "Gạch ngang" },
		],
	},
	{
		key: "textTransform",
		label: "Biến đổi chữ",
		type: "select",
		default: "uppercase",
		keyframable: false,
		options: [
			{ value: "none", label: "Giữ nguyên" },
			{ value: "uppercase", label: "IN HOA" },
			{ value: "lowercase", label: "thường" },
		],
	},
	{
		key: "letterSpacing",
		label: "Khoảng cách chữ",
		type: "number",
		default: DEFAULTS.text.letterSpacing,
		min: -100,
		step: 0.1,
	},
	{
		key: "lineHeight",
		label: "Chiều cao dòng",
		type: "number",
		default: DEFAULTS.text.lineHeight,
		min: 0.1,
		step: 0.1,
	},
	{
		key: "background.enabled",
		label: "Bật nền",
		type: "boolean",
		default: DEFAULTS.text.background.enabled,
		keyframable: false,
	},
	{
		key: "background.color",
		label: "Màu nền",
		type: "color",
		default: DEFAULTS.text.background.color,
		dependencies: [{ param: "background.enabled", equals: true }],
	},
	{
		key: "background.cornerRadius",
		label: "Bo góc nền",
		type: "number",
		default: DEFAULTS.text.background.cornerRadius,
		min: CORNER_RADIUS_MIN,
		max: CORNER_RADIUS_MAX,
		step: 1,
		dependencies: [{ param: "background.enabled", equals: true }],
	},
	{
		key: "background.paddingX",
		label: "Padding nền X",
		type: "number",
		default: DEFAULTS.text.background.paddingX,
		min: 0,
		step: 1,
		dependencies: [{ param: "background.enabled", equals: true }],
	},
	{
		key: "background.paddingY",
		label: "Padding nền Y",
		type: "number",
		default: DEFAULTS.text.background.paddingY,
		min: 0,
		step: 1,
		dependencies: [{ param: "background.enabled", equals: true }],
	},
	{
		key: "background.offsetX",
		label: "Lệch nền X",
		type: "number",
		default: DEFAULTS.text.background.offsetX,
		min: -100_000,
		step: 1,
		dependencies: [{ param: "background.enabled", equals: true }],
	},
	{
		key: "background.offsetY",
		label: "Lệch nền Y",
		type: "number",
		default: DEFAULTS.text.background.offsetY,
		min: -100_000,
		step: 1,
		dependencies: [{ param: "background.enabled", equals: true }],
	},
	{
		key: "stroke.width",
		label: "Độ dày viền",
		type: "number",
		default: 0,
		min: 0,
		max: 30,
		step: 0.5,
	},
	{
		key: "stroke.color",
		label: "Màu viền",
		type: "color",
		default: "#000000",
	},
	{
		key: "shadow.blur",
		label: "Bóng mờ",
		type: "number",
		default: 0,
		min: 0,
		max: 60,
		step: 1,
	},
	{
		key: "shadow.color",
		label: "Màu bóng",
		type: "color",
		default: "#000000",
	},
	{
		key: "shadow.offsetX",
		label: "Bóng lệch ngang",
		type: "number",
		default: 0,
		min: -30,
		max: 30,
		step: 1,
	},
	{
		key: "shadow.offsetY",
		label: "Bóng lệch dọc",
		type: "number",
		default: 0,
		min: -30,
		max: 30,
		step: 1,
	},
	{
		key: "revealProgress",
		label: "Hiện dần (đánh máy)",
		type: "number",
		default: 1,
		min: 0,
		max: 1,
		step: 0.01,
	},
];

export const elementParamRegistry = new DefinitionRegistry<
	ElementType,
	readonly ElementParamDefinition[]
>("element params");

elementParamRegistry.register({
	key: "video",
	definition: [...visualElementParams, ...audioElementParams],
});
elementParamRegistry.register({ key: "image", definition: visualElementParams });
elementParamRegistry.register({
	key: "text",
	definition: [...textElementParams, ...visualElementParams],
});
elementParamRegistry.register({
	key: "sticker",
	definition: visualElementParams,
});
elementParamRegistry.register({
	key: "graphic",
	definition: visualElementParams,
});
elementParamRegistry.register({ key: "audio", definition: audioElementParams });
elementParamRegistry.register({ key: "effect", definition: [] });
