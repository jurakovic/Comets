import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFilter } from '../../../../app/js/core/comets/filter.js';
import { filterText } from '../../../../app/js/core/comets/filter-text.js';
import { instantToJd } from '../../../../app/js/core/time/julian.js';

/** @param {string} instant UTC */
const jd = instant => String(instantToJd(Date.parse(`${instant}Z`)));

test('a filter says its property, compare, value and unit', () => {
	for (const [key, compare, text, expected] of /** @type {const} */ ([
		['CurrentMag', 'lessThan', '16', 'Current magnitude < 16'],
		['CurrentMag', 'equals', '-0.50', 'Current magnitude = -0.5'],
		['q', 'greaterThan', '1.500', 'Perihelion distance > 1.5 AU'],
		['P', 'lessThan', '20.', 'Period < 20 years'],
		['i', 'greaterThan', '90', 'Inclination > 90°'],
		['full', 'contains', ' halley, encke ', 'Full name contains halley, encke'],
		['full', 'doesNotContain', 'atlas', 'Full name does not contain atlas'],
		['id', 'startsWith', 'C/', 'Designation starts with C/'],
		['name', 'endsWith', 'NEAT', 'Discoverer ends with NEAT'],
		['Tn', 'greaterThan', jd('2026-09-01T00:00:00'), 'Perihelion date > 01.09.2026.'],
		['Tn', 'lessThan', jd('2026-10-18T06:07:08'), 'Perihelion date < 18.10.2026. 06:07:08']
	])) assert.equal(filterText(createFilter(key, { compare, text })), expected);
});

test('the value is left open while there is none, as before the digits of a negative number', () => {
	assert.equal(filterText(createFilter('CurrentMag')), 'Current magnitude < …');
	assert.equal(filterText(createFilter('CurrentMag', { text: '-' })), 'Current magnitude < …');
	assert.equal(filterText(createFilter('q')), 'Perihelion distance < … AU');
	assert.equal(filterText(createFilter('full', { text: '  ' })), 'Full name contains …');
});
