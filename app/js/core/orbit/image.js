// The orbit viewer's image: what saves it, and in which format, and the file's name.
import { stampedFileName } from '../format/dates.js';
import { JPEG, PNG } from '../format/images.js';

/** @typedef {import('../format/images.js').ImageFormat} ImageFormat */

/** what saves it, by the label: PNG first, which `Ctrl/⌘+S` writes too, or JPEG */
export const IMAGE_ACTIONS = Object.freeze([
	Object.freeze({ label: 'Save image', format: PNG }),
	Object.freeze({ label: 'Save as JPEG', format: JPEG })
]);

/** what shows when there is no image to save (`OrbitViewerControl.Save`) */
export const NOT_CAPTURED = 'The orbit panel could not be captured.';

/** the file's name, before its time stamp (`OrbitViewerControl.SaveCapturedImage`) */
const FILE_PREFIX = 'Comets_OrbitViewer';

/**
 * the file's name, in the local time of the save (`Comets_OrbitViewer_2026-10-18_140501.png`)
 * @param {import('../time/calendar.js').DateParts} local
 * @param {Readonly<ImageFormat>} format
 * @returns {string}
 */
export function orbitFileName(local, format) {
	return stampedFileName(FILE_PREFIX, local, format.extension);
}
