// JSON read back from where anything may have been written, such as the browser's storage.

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>} an object, and neither null nor an array
 */
export const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * the object a JSON text holds, or null when there is no text, or it holds anything else
 * @param {string | undefined} text
 * @returns {Record<string, unknown> | null}
 */
export function parseRecord(text) {
	if (text === undefined) return null;
	try {
		const value = JSON.parse(text);
		return isRecord(value) ? value : null;
	} catch {
		return null;
	}
}
