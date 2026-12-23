// The views and their routes. The router and
// the navigation read this table; a new view is a new entry.

/** @typedef {import('./router.js').View} View */

/**
 * @typedef {object} Route
 * @property {string} key the route is #/<key>
 * @property {string} title the navigation label and the page title
 * @property {'views' | 'app'} group the views, or the app's own pages beside them in the navigation
 * @property {boolean} [overlay] a dialog over the view shown, which stays under it (Update)
 * @property {(context: import('./context.js').AppContext, failures?: number) => Promise<View>} load creates the view on
 *   its first visit; `failures` counts the loads of it that have failed
 */

/**
 * a view's module; after a failed load, under a new address, since some browsers (Chrome 153) keep a
 * failed import() and never ask for that address again
 * @param {string} path relative to this module
 * @param {number} [failures]
 */
const load = (path, failures) => import(failures ? `${path}?retry=${failures}` : path);

/** the route an empty or unknown hash opens */
export const DEFAULT_ROUTE = 'database';

/** @type {readonly Route[]} */
export const ROUTES = Object.freeze(/** @type {Route[]} */ ([
	{ key: 'database', title: 'Database', group: 'views', load: async (context, failures) => (/** @type {typeof import('../views/database/database-view.js')} */ (await load('../views/database/database-view.js', failures))).createDatabaseView(context) },
	{ key: 'ephemeris', title: 'Ephemeris', group: 'views', load: async (context, failures) => (/** @type {typeof import('../views/ephemeris/ephemeris-view.js')} */ (await load('../views/ephemeris/ephemeris-view.js', failures))).createEphemerisView(context) },
	{ key: 'graph', title: 'Graph', group: 'views', load: async (context, failures) => (/** @type {typeof import('../views/graph/graph-view.js')} */ (await load('../views/graph/graph-view.js', failures))).createGraphView(context) },
	{ key: 'orbit', title: 'Orbit viewer', group: 'views', load: (context, failures) => placeholder('Orbit Viewer', 'orbit', failures) },
	{ key: 'elements', title: 'Elements', group: 'views', load: async (context, failures) => (/** @type {typeof import('../views/elements/elements-view.js')} */ (await load('../views/elements/elements-view.js', failures))).createElementsView(context) },
	{ key: 'update', title: 'Update', group: 'app', overlay: true, load: async (context, failures) => (/** @type {typeof import('../views/update/update-view.js')} */ (await load('../views/update/update-view.js', failures))).createUpdateView(context) },
	{ key: 'settings', title: 'Settings', group: 'app', load: async (context, failures) => (/** @type {typeof import('../views/settings/settings-view.js')} */ (await load('../views/settings/settings-view.js', failures))).createSettingsView(context) },
	{ key: 'help', title: 'Help', group: 'app', load: async (context, failures) => (/** @type {typeof import('../views/help/help-view.js')} */ (await load('../views/help/help-view.js', failures))).createHelpView(context) }
]).map(route => Object.freeze(route)));

/**
 * a view still to be built
 * @param {string} title
 * @param {string} key
 * @param {number} [failures]
 * @returns {Promise<View>}
 */
async function placeholder(title, key, failures) {
	const { createPlaceholderView } = /** @type {typeof import('../views/placeholder-view.js')} */ (await load('../views/placeholder-view.js', failures));
	return createPlaceholderView(title, key);
}
