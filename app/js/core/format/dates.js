// Dates as .NET custom date formats print them, invariant culture.

/** `dd.MM.yyyy. HH:mm:ss`: date pickers, the database view, graph tooltips */
export const DATE_FULL = 'dd.MM.yyyy. HH:mm:ss';
/** `dd.MM.yyyy.`: the comet table's perihelion dates */
export const DATE_DAY = 'dd.MM.yyyy.';
/** `dd MMM yyyy HH:mm:ss`: perihelion dates in texts, date preset labels, the orbit viewer's date */
export const DATE_PERIHELION = 'dd MMM yyyy HH:mm:ss';
/** `dd.MM.yyyy HH:mm`: ephemeris rows */
export const DATE_EPHEMERIS = 'dd.MM.yyyy HH:mm';
/** `dd MMM yyyy HH:mm`: graph axis labels up to 3 days, the date in the picture of one comet's orbit */
export const DATE_GRAPH_LONG = 'dd MMM yyyy HH:mm';
/** `dd MMM yyyy`: graph axis labels over 3 days */
export const DATE_GRAPH_SHORT = 'dd MMM yyyy';
/** `yyyy-MM-dd_HHmmss`: file names */
export const DATE_FILENAME = 'yyyy-MM-dd_HHmmss';

const MONTHS = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

/**
 * @param {number} n
 * @param {number} width
 */
function pad(n, width) {
	return (n < 0 ? '-' : '') + String(Math.abs(n)).padStart(width, '0');
}

/** @type {Record<string, (parts: import('../time/calendar.js').DateParts) => string>} */
const FIELDS = {
	yyyy: parts => pad(parts.year, 4),
	MMM: parts => MONTHS[parts.month - 1],
	MM: parts => pad(parts.month, 2),
	dd: parts => pad(parts.day, 2),
	HH: parts => pad(parts.hour, 2),
	mm: parts => pad(parts.minute, 2),
	ss: parts => pad(parts.second, 2)
};

/**
 * a pattern turned into a function of date parts; fields are yyyy MMM MM dd HH mm ss, and
 * `. : - _` and spaces are literal
 * @param {string} pattern
 * @returns {(parts: import('../time/calendar.js').DateParts) => string}
 */
export function compileDateFormat(pattern) {
	/** @type {Array<string | ((parts: import('../time/calendar.js').DateParts) => string)>} */
	const pieces = [];
	const token = /yyyy|MMM|MM|dd|HH|mm|ss|[.:\-_ ]+/y;
	while (token.lastIndex < pattern.length) {
		const at = token.lastIndex;
		const match = token.exec(pattern);
		if (!match) throw new Error(`unsupported date format at ${at} in ${pattern}`);
		pieces.push(FIELDS[match[0]] ?? match[0]);
	}
	return parts => pieces.map(piece => typeof piece === 'string' ? piece : piece(parts)).join('');
}

/**
 * date parts as the pattern prints them; years ≤ 0 print as astronomical years (`-0146`)
 * @param {import('../time/calendar.js').DateParts} parts
 * @param {string} pattern
 * @returns {string}
 */
export function formatDate(parts, pattern) {
	return compileDateFormat(pattern)(parts);
}

/**
 * a saved file's name: the prefix, the local time as `yyyy-MM-dd_HHmmss`, and the extension
 * (`Comets_2026-10-18_140501.txt`)
 * @param {string} prefix
 * @param {import('../time/calendar.js').DateParts} local the local time of the save
 * @param {string} extension without its dot
 * @returns {string}
 */
export function stampedFileName(prefix, local, extension) {
	return `${prefix}_${formatDate(local, DATE_FILENAME)}.${extension}`;
}
