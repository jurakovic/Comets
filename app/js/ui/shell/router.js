// Hash routes to views. A view is created on its first visit and kept, so it
// keeps its state for the session. INTERNALS.md, The shell.
import { createStore, readonly } from '../../lib/store.js';

/** @typedef {import('./routes.js').Route} Route */

/**
 * the part of the Navigation API used here, which the DOM types lack
 * @typedef {{ readonly currentEntry: NavigationHistoryEntry | null, entries(): NavigationHistoryEntry[] }} HistoryList
 */

/**
 * @typedef {object} View
 * @property {HTMLElement} element
 * @property {(params: URLSearchParams) => void} show runs on every navigation to the view's route,
 *   also while it is shown, with no `hide()` between: new parameters, or a dialog route over it closed
 * @property {() => void} hide runs when another view takes its place, or a dialog route closes:
 *   clocks, animation and following the stores stop, and the view closes the dialogs and menus open
 *   over it that are not to stay open, since the router closes none
 * @property {() => void} [save] what Ctrl/⌘+S runs while the view is shown
 * @property {() => void} [find] what / runs while the view is shown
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
 * how many history entries back from a dialog route's the last view's is, or 0 where the app has none
 * before, or it names another view than the one under the dialog
 * @param {readonly Pick<NavigationHistoryEntry, 'url' | 'sameDocument'>[]} entries oldest first
 * @param {number} current the index of the one shown
 * @param {(hash: string) => boolean} isDialog whether a hash names a dialog route
 * @param {(hash: string) => boolean} isUnder whether a hash names the view under the dialog
 */
export function entriesToView(entries, current, isDialog, isUnder) {
	for (let at = current - 1; at >= 0; at--) {
		const { url, sameDocument } = entries[at];
		// going back to another document's would leave the app
		if (!sameDocument || !url) return 0;
		const { hash } = new URL(url);
		if (!isDialog(hash)) return isUnder(hash) ? current - at : 0;
	}
	return 0;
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
	/** @type {Map<string, number>} how many loads of each route's view have failed */
	const failures = new Map();
	/** @type {WeakSet<Promise<View>>} the failed loads reported, each once however many navigations wait for it */
	const reported = new WeakSet();
	const current = createStore(/** @type {string | null} */ (null));
	/** @type {View | null} the view in the outlet */
	let shown = null;
	/** @type {View | null} a dialog route's view, over the one in the outlet */
	let overlay = null;
	/** the route of the view in the outlet, or the default one while none is there */
	let underlying = fallback;
	/** @type {{ key: string, params: URLSearchParams } | null} the view navigated to last, until it shows */
	let coming = null;
	// whether a navigation from a view opened the dialog route, so that leaving it goes back to the entry
	// of the view under it, where that is the last view's before; otherwise leaving it replaces the hash
	let returnable = false;
	// whether leaving the dialog route is under way: by Back, which is asynchronous, and a second Back
	// would go one entry too far, or by a navigation to a view, which closes it once that view shows,
	// unless Esc or a press outside has closed the <dialog> itself before.
	// It stays set while a view is shown, until the next navigation to a dialog route, so it means
	// something only while one is open
	let leaving = false;
	let navigation = 0;

	/** @param {Route} route */
	function viewOf(route) {
		let view = views.get(route.key);
		if (!view) {
			// a failed load is not kept, so the next visit tries again
			view = route.load(context, failures.get(route.key)).catch(error => {
				views.delete(route.key);
				failures.set(route.key, (failures.get(route.key) ?? 0) + 1);
				throw error;
			});
			views.set(route.key, view);
		}
		return view;
	}

	/**
	 * @param {Promise<View>} loading a load that failed
	 * @param {unknown} error what it failed with
	 */
	function reportLoad(loading, error) {
		if (reported.has(loading)) return;
		reported.add(loading);
		reportError(error);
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
	 * or a link opened the dialog route), or null, which leaves the view shown, or none if the
	 * default one fails to load
	 */
	async function viewUnder() {
		const last = coming;
		if (last) {
			try {
				return { ...last, view: await viewOf(routeOf(last.key)), overtaken: true };
			} catch {
				// its own navigation reports the failure, or has reported an earlier one
			}
		}
		if (shown) return null;
		const loading = viewOf(routeOf(fallback));
		try {
			return { key: fallback, params: new URLSearchParams(), view: await loading, overtaken: false };
		} catch (error) {
			// the dialog works without it, and closing the dialog tries it again; where it was the one
			// navigated to last, its own navigation has reported that it fails
			if (last?.key !== fallback) reportLoad(loading, error);
			return null;
		}
	}

	/** @param {string} hash */
	const keyOf = hash => parseRoute(hash, keys, fallback).key;

	/**
	 * how many history entries back from the dialog route's the last view's is, or 0 where there is none or
	 * another view is under the dialog, as when that one failed to load, or Back opened the dialog from a
	 * later view. The browser's own list tells it, since no hashchange tells every entry: a navigation to
	 * the dialog's own URL fires none, though in Chromium one that an extension or a test makes adds an entry
	 */
	function entriesBack() {
		const list = /** @type {Window & { navigation?: HistoryList }} */ (window).navigation;
		// a browser without the list has none to go back to
		if (!list?.currentEntry) return 0;
		return entriesToView(list.entries(), list.currentEntry.index,
			hash => Boolean(routeOf(keyOf(hash)).overlay), hash => keyOf(hash) === underlying);
	}

	function closeOverlay() {
		if (!overlay) return;
		const view = overlay;
		overlay = null;
		view.hide();
	}

	/**
	 * tells the navigation and the page title the route shown
	 * @param {string | null} key null for none, as before the first view shows
	 */
	function announce(key) {
		document.title = key === null ? 'Comets' : `${routeOf(key).title} - Comets`;
		current.set(key);
	}

	/** @type {Promise<void>} settles when the latest navigation has, also when it failed */
	let latest = Promise.resolve();
	/** whether the latest navigation failed, so that the route the hash names isn't the one shown */
	let failed = false;

	/**
	 * the view a navigation loads, or null if it fails to load, which is reported: the route shown is then
	 * that of the view in the outlet, or none while none is there, and an open dialog route closes
	 * @param {Promise<View>} loading
	 * @param {number} ticket the navigation's
	 */
	async function arrived(loading, ticket) {
		try {
			return await loading;
		} catch (error) {
			if (ticket === navigation) {
				failed = true;
				closeOverlay();
				announce(shown ? underlying : null);
			}
			reportLoad(loading, error);
			return null;
		}
	}

	/**
	 * shows the route the hash names now, a failure reported
	 * @param {boolean} byNavigation
	 */
	function navigate(byNavigation) {
		failed = false;
		const going = go(byNavigation);
		const ticket = navigation;
		// a view that fails to load does not reject it, but one that fails to show does
		latest = going.catch(error => {
			if (ticket === navigation) failed = true;
			reportError(error);
		});
	}

	/**
	 * whether a click follows a link in this page to the address it is already at
	 * @param {MouseEvent} event
	 */
	function followsToSame(event) {
		// with a modifier the link opens elsewhere
		if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false;
		return event.target instanceof Element && event.target.closest('a')?.href === location.href;
	}

	/** @param {boolean} byNavigation */
	async function go(byNavigation) {
		const { key, params, canonical } = parseRoute(location.hash, keys, fallback);
		if (!canonical) history.replaceState(null, '', `#/${key}`);
		const route = routeOf(key);
		const previous = current.get();
		const ticket = ++navigation;
		const loading = viewOf(route);
		if (route.overlay) {
			leaving = false;
			// the view under the dialog shows with it, and also when the dialog itself fails to load
			const [under] = await Promise.all([viewUnder(), loading.catch(() => {})]);
			if (under && ticket === navigation) {
				showInOutlet(under.view, under.params);
				underlying = under.key;
				coming = null;
			}
			const view = await arrived(loading, ticket);
			// it failed to load, or a later navigation has begun
			if (!view || ticket !== navigation) return;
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
			coming = { key, params };
			const view = await arrived(loading, ticket);
			if (!view || ticket !== navigation) return;
			closeOverlay();
			showInOutlet(view, params);
			underlying = key;
			coming = null;
		}
		announce(key);
	}

	return Object.freeze({
		/** the key of the route shown, or null while none is */
		current: readonly(current),
		/** the view shown, for Ctrl/⌘+S and /: a dialog route's over the others */
		shown: () => overlay ?? shown,
		/** follows the hash from now on, and shows the route it names, a failure reported */
		start() {
			addEventListener('hashchange', () => navigate(true));
			// a link to the hash already in the address fires no hashchange, but is to try a failed load again
			addEventListener('click', event => { if (failed && followsToSame(event)) navigate(true); });
			navigate(false);
		},
		/**
		 * navigates to a route, as a link to it does: by the hash, or, where the address already has it, by
		 * trying a failed load again
		 * @param {string} hash
		 */
		open(hash) {
			if (location.hash !== hash) location.hash = hash;
			else if (failed) navigate(true);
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
		 * leaves a dialog route for the view under it: Back to that view's entry, past every one of the
		 * dialog route's, when a navigation from a view opened it and the last view's entry before is that
		 * view's, otherwise by replacing the hash, with the default view's where none is under it. While
		 * leaving it is under way, it does nothing
		 */
		leaveOverlay() {
			if (!overlay || leaving) return;
			leaving = true;
			const back = returnable ? entriesBack() : 0;
			if (back) {
				history.go(-back);
				return;
			}
			history.replaceState(null, '', `#/${underlying}`);
			// with no view under the dialog this loads the default one, which may fail again
			navigate(false);
		}
	});
}
