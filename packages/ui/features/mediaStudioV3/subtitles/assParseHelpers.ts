export function parseAssFormat({ line }: { line: string }): string[] {
	return line
		.slice(line.indexOf(":") + 1)
		.split(",")
		.map((field) => field.trim().toLowerCase());
}

export function splitAssFields({
	value,
	expectedFieldCount,
}: {
	value: string;
	expectedFieldCount: number;
}): string[] {
	if (expectedFieldCount <= 1) {
		return [value];
	}

	const result: string[] = [];
	let current = "";

	for (const character of value) {
		if (character === "," && result.length < expectedFieldCount - 1) {
			result.push(current.trim());
			current = "";
			continue;
		}

		current += character;
	}

	result.push(current.trim());
	return result;
}

export function mapFieldsToRecord<T extends object>({
	fields,
	values,
}: {
	fields: string[];
	values: string[];
}): T {
	const record = {} as Record<string, string | undefined>;

	for (let index = 0; index < fields.length; index++) {
		record[fields[index]] = values[index];
	}

	return record as T;
}

export function parseAssTimestamp({ input }: { input: string | undefined }): number {
	if (!input) {
		return Number.NaN;
	}

	const match = input.trim().match(/^(\d+):(\d{2}):(\d{2})[.](\d{1,2}|\d{3})$/);
	if (!match) {
		return Number.NaN;
	}

	const [, hours, minutes, seconds, fraction] = match;
	const parsedHours = Number.parseInt(hours, 10);
	const parsedMinutes = Number.parseInt(minutes, 10);
	const parsedSeconds = Number.parseInt(seconds, 10);
	const parsedMilliseconds = Number.parseInt(fraction.padEnd(3, "0"), 10);

	return (
		parsedHours * 3600 +
		parsedMinutes * 60 +
		parsedSeconds +
		parsedMilliseconds / 1000
	);
}

export function stripAssText({ input }: { input: string }): {
	text: string;
	hadInlineTags: boolean;
} {
	const hadInlineTags = /\{[^}]*\}/.test(input);
	const text = input
		.replace(/\{[^}]*\}/g, "")
		.replace(/\\N/gi, "\n")
		.replace(/\\h/g, " ")
		.replace(/\\n/g, "\n")
		.trim();

	return {
		text,
		hadInlineTags,
	};
}
