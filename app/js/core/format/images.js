// The formats a picture saves as.

/**
 * @typedef {object} ImageFormat
 * @property {string} type the media type a canvas encodes
 * @property {string} extension of the file, without its dot
 */

/** @type {Readonly<ImageFormat>} */
export const PNG = Object.freeze({ type: 'image/png', extension: 'png' });

/** @type {Readonly<ImageFormat>} */
export const JPEG = Object.freeze({ type: 'image/jpeg', extension: 'jpg' });
