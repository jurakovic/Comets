// Hash routes to views. A view is created on its first visit and kept, so it
// keeps its state for the session. INTERNALS.md, The shell.
import { createStore, readonly } from '../../lib/store.js';

/** @typedef {import('./routes.js').Route} Route */

/** the history state's key for how many entries back from a dialog route's the last view's is */
const ENTRIES = 'overlayEntries';

/**
 * @typedef {object} View
 * @property {HTMLElement} element
 * @property {(params: URLSearchParams) => void} show runs on every navigation to the view's route,
 *   also while it is shown, with no `hide()` between: new parameters, or a dialog route over it closed
 * @property {() => void} hide runs when another view takes its place, or a dialog route closes:
 *   clocks and animation stop
 * @property {() => void} [save] what Ctrl/⌘+S runs while the view is shown
 */

/**
 * the route a location hash names (`#/graph`, `#/graph?tab=2`); any other
 * hash names the fallback and is not canonical
 * @param {string} hash
 * @param {readonly string[]} keys
 * @param {string} fallback
 * @returns {{ key: string, params: URLSearchParams, canonical: boolean }}
 */
export function parseRoute(hash, keys, fallback) {
	const match = /^#\/([a-z]+)(?:\?(.*))?$/.exec(hash);
	if (match && keys.includes(match[1])) {
		return { key: match[1], params: new URLSearchParams(match[2] ?? ''), canonical: true };
	}
	return { key: fallback, params: new URLSearchParams(), canonical: false };
}

/**
 * @param {object} options
 * @param {readonly Route[]} options.routes
 * @param {string} options.fallback the route an empty or unknown hash opens
 * @param {HTMLElement} options.outlet where the views' elements go
 * @param {import('./context.js').AppContext} options.context what a view is created with
 */
export function createRouter({ routes, fallback, outlet, context }) {
	const keys = routes.map(route => route.key);
	/** @type {Map<string, Promise<View>>} */
	const views = new Map();
	const current = createStore(/** @type {string | null} */ (null));
	/** @type {View | null} the view in the outlet */
	let shown = null;
	/** @type {View | null} a dialog route's view, over the one in the outlet */
	let overlay = null;
	/** the route of the view in the outlet */
	let underlying = fallback;
	/** @type {{ key: string, params: URLSearchParams } | null} the view navigated to last, until it shows */
	let coming = null;
	// whether a navigation from a view opened the dialog route, so that leaving it goes back to a view's
	// entry, where there is one before; otherwise leaving it replaces the hash
	let returnable = false;
	// how many history entries back from the one the hash names the last view's is: 0 on a view's own,
	// 1 on the dialog route's first, one more on each a hash change made under it (#/update, then
	// #/update?automatic), and Infinity where the app started on the dialog route, with no view's before
	let entries = 0;
	// whether leaving the dialog route is under way: by Back, which is asynchronous, and a second Back
	// would go one entry too far, or by a navigation to a view, which closes it once that view shows.
	// It stays set while a view is shown, until the next navigation to a dialog route, so it means
	// something only while one is open
	let leaving = false;
	// the hash the latest navigation followed
	let followed = '';
	let navigation = 0;

	/** @param {Route} route */
	function viewOf(route) {
		let view = views.get(route.key);
		if (!view) {
			// a failed load is not kept, so the next visit tries again
			view = route.load(context).catch(error => {
				views.delete(route.key);
				throw error;
			});
			views.set(route.key, view);
		}
		return view;
	}

	/** @param {string} key */
	function routeOf(key) {
		const route = routes.find(candidate => candidate.key === key);
		if (!route) throw new Error(`no route ${key}`);
		return route;
	}

	/**
	 * @param {View} view
	 * @param {URLSearchParams} params
	 */
	function showInOutlet(view, params) {
		if (shown !== view) {
			if (shown) {
				shown.hide();
				shown.element.hidden = true;
			}
			if (!view.element.isConnected) outlet.append(view.element);
			view.element.hidden = false;
			shown = view;
		}
		view.show(params);
	}

	/**
	 * the view to put under a dialog route: the one navigated to last if it is still to show, whose
	 * navigation the dialog route's overtakes; otherwise the default one if none is shown (a reload
	 * or a link opened the dialog route), or null, which leaves the view shown
	 */
	async function viewUnder() {
		if (coming) {
			const { key, params } = coming;
			try {
				return { key, params, view: await viewOf(routeOf(key)), overtaken: true };
			} catch {
				// the failure is its own navigation's to report
			}
		}
		if (shown) return null;
		return { key: fallback, params: new URLSearchParams(), view: await viewOf(routeOf(fallback)), overtaken: false };
	}

	/**
	 * counts a dialog route's entry, and keeps the count in its history state, where Back, Forward and
	 * a reload find it again
	 * @param {number} count for an entry that keeps none
	 */
	function countEntry(count) {
		const kept = history.state?.[ENTRIES];
		entries = typeof kept === 'number' ? kept : count;
		if (kept !== entries) history.replaceState({ ...history.state, [ENTRIES]: entries }, '');
	}

	function closeOverlay() {
		if (!overlay) return;
		const view = overlay;
		overlay = null;
		view.hide();
	}

	/**
	 * tells the navigation and the page title the route shown
	 * @param {string} key
	 */
	function announce(key) {
		document.title = `${routeOf(key).title} - Comets`;
		current.set(key);
	}

	/** @type {Promise<void>} settles when the latest navigation has, either way */
	let latest = Promise.resolve();

	/**
	 * @param {boolean} byNavigation
	 * @returns {Promise<void>} rejects when the route's view fails to load
	 */
	function navigate(byNavigation) {
		const going = go(byNavigation);
		latest = going.then(() => {}, () => {});
		return going;
	}

	/** @param {boolean} byNavigation */
	async function go(byNavigation) {
		const { key, params, canonical } = parseRoute(location.hash, keys, fallback);
		if (!canonical) history.replaceState(null, '', `#/${key}`);
		followed = location.hash;
		const route = routeOf(key);
		const previous = current.get();
		const ticket = ++navigation;
		// the entry is counted as the navigation begins: a later one may overtake it before its view
		// shows, and the entry stays
		if (route.overlay) {
			leaving = false;
			countEntry(byNavigation ? entries + 1 : Infinity);
			const [view, under] = await Promise.all([viewOf(route), viewUnder()]);
			// a later navigation has begun
			if (ticket !== navigation) return;
			if (under) {
				showInOutlet(under.view, under.params);
				underlying = under.key;
				coming = null;
			}
			if (overlay !== view) {
				// from a view: the one overtaken, the one shown, or one that failed to load since
				returnable = byNavigation && (under?.overtaken || (previous !== null && !routeOf(previous).overlay));
				closeOverlay();
				if (!view.element.isConnected) document.body.append(view.element);
				overlay = view;
			}
			view.show(params);
		} else {
			leaving = true;
			entries = 0;
			coming = { key, params };
			/** @type {View} */
			let view;
			try {
				view = await viewOf(route);
			} catch (error) {
				// the dialog route is left all the same, for the view under it
				if (overlay && ticket === navigation) {
					closeOverlay();
					announce(underlying);
				}
				throw error;
			}
			if (ticket !== navigation) return;
			closeOverlay();
			showInOutlet(view, params);
			underlying = key;
			coming = null;
		}
		announce(key);
	}

	return Object.freeze({
		/** the key of the route shown */
		current: readonly(current),
		/** the view shown, for Ctrl/⌘+S: a dialog route's over the others */
		shown: () => overlay ?? shown,
		/**
		 * follows the hash from now on, and shows the route it names
		 * @returns {Promise<void>} rejects when its view fails to load, as a later navigation reports
		 */
		start() {
			addEventListener('hashchange', () => { navigate(true).catch(reportError); });
			// where the hash stays the same there is no hashchange. A navigation to the hash followed already,
			// such as a second click on the dialog route's link while it loads, replaces the entry and drops
			// its history state, except in Chromium: the count is stored again. A jump between two of the
			// dialog route's entries with the same hash, as from the browser's history menu, reaches an entry
			// with a count of its own, in every browser: that count is taken
			addEventListener('popstate', () => { if (entries && location.hash === followed) countEntry(entries); });
			return navigate(false);
		},
		/** settles once no navigation is under way, counting those that begin while it waits */
		async idle() {
			/** @type {Promise<void>} */
			let awaited;
			do {
				awaited = latest;
				await awaited;
			} while (awaited !== latest);
		},
		/**
		 * leaves a dialog route for the view under it: Back to the last view's entry, when a navigation
		 * from a view opened it and there is one before, otherwise by replacing the hash
		 */
		leaveOverlay() {
			if (!overlay || leaving) return;
			leaving = true;
			if (returnable && entries !== Infinity) {
				history.go(-entries);
				return;
			}
			history.replaceState(null, '', `#/${underlying}`);
			go(false);
		}
	});
}
