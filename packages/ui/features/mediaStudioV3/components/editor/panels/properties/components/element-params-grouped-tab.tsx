/**
 * ElementParamsGroupedTab — render nhiều section (collapsible) trong cùng 1
 * properties tab. Tránh flat list dài 20 controls khó scan.
 *
 * Mỗi group filter từ paramKeys list + label tiếng Việt. Section nhớ state
 * open/close qua sectionExpandedCache trong Section component.
 */
import { resolveAnimationPathValueAtTime } from "@v3/animation";
import {
	Section,
	SectionContent,
	SectionFields,
	SectionHeader,
	SectionTitle,
} from "@v3/components/section";
import { useElementPlayhead } from "@v3/components/editor/panels/properties/hooks/use-element-playhead";
import { useKeyframedParamProperty } from "@v3/components/editor/panels/properties/hooks/use-keyframed-param-property";
import { PropertyParamField } from "@v3/components/editor/panels/properties/components/property-param-field";
import type { ParamValue, ParamValues } from "@v3/params";
import {
	getElementParams,
	readElementParamValue,
	writeElementParamValue,
	type ElementParamDefinition,
} from "@v3/params/registry";
import type { TimelineElement } from "@v3/timeline";
import type { MediaTime } from "@v3/wasm";

export interface ParamGroup {
	/** Unique key cho cache state open/close. */
	id: string;
	/** Label tiếng Việt hiển thị trên header. */
	label: string;
	/** Whitelist param keys thuộc group này. */
	paramKeys: readonly string[];
	/** Default open hay close — group nhỏ/ít dùng nên close để giảm noise. */
	defaultOpen?: boolean;
}

export function ElementParamsGroupedTab({
	element,
	trackId,
	groups,
}: {
	element: TimelineElement;
	trackId: string;
	groups: readonly ParamGroup[];
}) {
	const { localTime, isPlayheadWithinElementRange } = useElementPlayhead({
		startTime: element.startTime,
		duration: element.duration,
	});
	const allParams = getElementParams({ element });
	const baseValues = buildValues({ element, params: allParams });

	return (
		<>
			{groups.map((group) => {
				const groupParams = allParams.filter((p) => group.paramKeys.includes(p.key));
				const visibleParams = groupParams.filter((p) => isVisible({ param: p, values: baseValues }));
				if (visibleParams.length === 0) return null;

				return (
					<Section
						key={group.id}
						sectionKey={`${element.id}:group:${group.id}`}
						collapsible
						defaultOpen={group.defaultOpen ?? true}
					>
						<SectionHeader>
							<SectionTitle>{group.label}</SectionTitle>
						</SectionHeader>
						<SectionContent className="pb-3 pt-1">
							<SectionFields>
								{visibleParams.map((param) => (
									<ElementParamField
										key={param.key}
										element={element}
										trackId={trackId}
										param={param}
										baseValue={baseValues[param.key] ?? param.default}
										localTime={localTime}
										isPlayheadWithinElementRange={isPlayheadWithinElementRange}
									/>
								))}
							</SectionFields>
						</SectionContent>
					</Section>
				);
			})}
		</>
	);
}

function ElementParamField({
	element,
	trackId,
	param,
	baseValue,
	localTime,
	isPlayheadWithinElementRange,
}: {
	element: TimelineElement;
	trackId: string;
	param: ElementParamDefinition;
	baseValue: ParamValue;
	localTime: MediaTime;
	isPlayheadWithinElementRange: boolean;
}) {
	const resolvedValue = resolveAnimationPathValueAtTime({
		animations: element.animations,
		propertyPath: param.key,
		localTime,
		fallbackValue: baseValue,
	});
	const animatedParam = useKeyframedParamProperty({
		param,
		trackId,
		elementId: element.id,
		animations: element.animations,
		propertyPath: param.key,
		localTime,
		isPlayheadWithinElementRange,
		resolvedValue,
		buildBaseUpdates: ({ value }) => writeElementParamValue({ element, param, value }),
	});

	return (
		<PropertyParamField
			param={param}
			value={resolvedValue}
			onPreview={animatedParam.onPreview}
			onCommit={animatedParam.onCommit}
			keyframe={
				param.keyframable === false
					? undefined
					: {
							isActive: animatedParam.isKeyframedAtTime,
							isDisabled: !isPlayheadWithinElementRange,
							onToggle: animatedParam.toggleKeyframe,
						}
			}
		/>
	);
}

function buildValues({
	element,
	params,
}: {
	element: TimelineElement;
	params: readonly ElementParamDefinition[];
}): ParamValues {
	const values: ParamValues = {};
	for (const param of params) {
		const value = readElementParamValue({ element, param });
		if (value !== null) values[param.key] = value;
	}
	return values;
}

function isVisible({
	param,
	values,
}: {
	param: ElementParamDefinition;
	values: ParamValues;
}): boolean {
	return (param.dependencies ?? []).every((dep) =>
		areParamValuesEqual({ left: values[dep.param], right: dep.equals }),
	);
}

function areParamValuesEqual({
	left,
	right,
}: {
	left: ParamValue | undefined;
	right: ParamValue;
}): boolean {
	return left === right;
}
