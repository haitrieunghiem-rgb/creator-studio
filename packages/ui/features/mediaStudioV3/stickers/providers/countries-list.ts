import type { CountryRecord } from './countries-meta';

import { COUNTRIES_PART_1 } from './countries-list-part1';
import { COUNTRIES_PART_2 } from './countries-list-part2';
import { COUNTRIES_PART_3 } from './countries-list-part3';

export const COUNTRIES: CountryRecord[] = [
	...COUNTRIES_PART_1,
	...COUNTRIES_PART_2,
	...COUNTRIES_PART_3,
];
