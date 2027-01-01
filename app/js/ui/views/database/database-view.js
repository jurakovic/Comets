// The Database view (`FormDatabase`): the app-wide selection as a table, its columns, sort and filters, the
// search of it, Reset and Delete, the selected comet's details and orbit, and an empty state that offers the
// download. INTERNALS.md, Views.
import { DEFAULT_COLUMNS, fitColumns, headingSort, narrowColumns, wideColumns } from '../../../core/comets/columns.js';
import { databaseTitle } from '../../../core/comets/counts.js';
import { matchingComets } from '../../../core/comets/find.js';
import { selectedAfterChange } from '../../../core/comets/selection.js';
import { createSortMenu } from '../../components/sort-menu.js';
import { el } from '../../dom.js';
import { createColumnsMenu } from './columns-menu.js';
import { createCometDetails } from './comet-details.js';
import { createCometOrbit } from './comet-orbit.js';
import { createCometSearch } from './comet-search.js';
import { createCometTable } from './comet-table.js';
import { createFilterChips } from './filter-chips.js';

/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../services/selection.js').Selection} Selection */

/** the empty database's action, and the Update route it opens */
const DOWNLOAD_ACTION = 'Download comet elements';
const DOWNLOAD_ROUTE = '#/update?download';

/** the Orbit viewer's route, which the link over the orbit and a comet opened in the table show */
const VIEWER_ROUTE = '#/orbit';

/** the Settings view's route, where the location is set */
const SETTINGS_ROUTE = '#/settings';

/** a window with room for the details' groups together, in place of their tabs */
const TOGETHER = '(width >= 1200px)';

/** a window whose table has two columns, the comets' names and the value the sort menu sorts by */
const NARROW = '(width < 720px)';

/** the title until the stored database has been read */
const LOADING_TITLE = 'Database';

/**
 * the question Delete asks when its setting is on (`SettingsBase.ValidateCometDelete`)
 * @param {Comet} comet
 * @returns {string}
 */
function deleteQuestion(comet) {
	return `Do you really want to delete ${comet.full}`;
}

/**
 * @param {import('../../shell/context.js').AppContext} context
 * @returns {import('../../shell/router.js').View}
 */
export function createDatabaseView({ selection, database, settings, observations, uiState, dialogs, clock, openRoute }) {
	const title = el('h1', { id: 'view-title-database' });
	const details = createCometDetails({ value: observations.value, clock, observer: () => settings.settings.get().location, orbit: createCometOrbit(VIEWER_ROUTE) });
	// followed while the view is hidden too, when the window may change as well
	const room = matchMedia(TOGETHER);
	room.addEventListener('change', () => details.setTogether(room.matches));
	details.setTogether(room.matches);
	const narrow = matchMedia(NARROW);
	const chosenColumns = () => uiState.columns() ?? DEFAULT_COLUMNS;
	const search = createCometSearch({ onSearch: searchAgain, onEnter: goToFound });
	const table = createCometTable({
		label: 'Comets',
		value: observations.value,
		columns: width => (narrow.matches ? fitColumns(narrowColumns(selection.state.get().sort), width, 2) : fitColumns(wideColumns(chosenColumns(), observations.offers), width)),
		onSelect(comet) {
			searched = false;
			choose(comet);
		},
		onActivate: () => openRoute(VIEWER_ROUTE),
		onSort: column => selection.sort(headingSort(selection.state.get().sort, column)),
		field: search.field
	});
	const sortMenu = createSortMenu({ sort: () => selection.state.get().sort, onSort: sort => selection.sort(sort), offers: observations.offers });
	const columnsMenu = createColumnsMenu({
		chosen: chosenColumns,
		offers: observations.offers,
		settingsRoute: SETTINGS_ROUTE,
		onChoose: keys => {
			uiState.setColumns(keys);
			table.arrange();
		}
	});
	const filters = createFilterChips({ now: clock.now, timeZone: clock.timeZone, offers: observations.offers, onFilters: selection.filter });
	const resetButton = el('button', { type: 'button', class: 'button' }, 'Reset');
	const deleteButton = el('button', { type: 'button', class: 'button' }, 'Delete');
	const downloadLink = el('a', { class: 'button button--primary', href: DOWNLOAD_ROUTE }, DOWNLOAD_ACTION);
	const empty = el('div', { class: 'database-view__empty', hidden: true },
		el('p', {}, 'The database is empty.'), downloadLink);
	const body = el('div', { class: 'database-view__body database-view__body--table' }, table.element, details.element);
	const element = el('section', { class: 'database-view', 'data-view': 'database', 'aria-labelledby': 'view-title-database' },
		el('header', { class: 'database-view__header' },
			title,
			el('div', { class: 'database-view__tools' }, columnsMenu.element, resetButton, deleteButton)),
		el('div', { class: 'database-view__bar' }, search.element, sortMenu.element, filters.element), empty, body);

	/** @type {Comet | null} the comet selected, kept while it is in the selection, also where the search hides it */
	let selected = null;
	/** where the comet being deleted is, for the one selected after it @type {{ inTable: number, inAll: number } | null} */
	let deletedAt = null;
	/** whether the text was typed since a comet was last chosen, so that Enter chooses the first one it finds */
	let searched = false;
	/** what the search last found @type {{ comets: ReadonlyArray<Comet>, text: string, found: ReadonlyArray<Comet> }} */
	let last = { comets: [], text: '', found: [] };

	/** @param {Comet | null} comet */
	function choose(comet) {
		selected = comet;
		details.show(comet);
		deleteButton.disabled = comet === null;
	}

	/** the comets in the table: of the selection, those the search finds; the same list while neither changes */
	function found() {
		const { comets } = selection.state.get();
		const text = search.text();
		if (text === '') return comets;
		if (comets !== last.comets || text !== last.text) last = { comets, text, found: matchingComets(comets, text) };
		return last.found;
	}

	/** the comets found, the one selected marked where it is among them */
	function showFound() {
		const comets = found();
		table.show(comets, selected ? comets.indexOf(selected) : -1, selection.state.get().sort);
	}

	/** the text typed: the selection, the details and the other views stay as they are */
	function searchAgain() {
		searched = search.text() !== '';
		showFound();
	}

	function clearSearch() {
		search.clear();
		searched = false;
	}

	/** Enter in the search: to the table, on the first comet found, or the one the keys have gone on to */
	function goToFound() {
		const [first] = found();
		if (!first) return;
		if (searched) {
			searched = false;
			choose(first);
			showFound();
		}
		table.focus();
	}

	/** @param {Readonly<Selection>} state */
	function render({ comets, total, filters: current }) {
		filters.show(current);
		// before the load the table is empty for want of the stored comets, which may be there
		const { loaded } = database.state.get();
		title.textContent = loaded ? databaseTitle(comets.length, total) : LOADING_TITLE;
		element.setAttribute('aria-busy', String(!loaded));
		const emptyDatabase = loaded && total === 0;
		empty.hidden = !emptyDatabase;
		body.hidden = emptyDatabase;
		// the load replaces the filters, so they wait for it, as an empty database has nothing to filter or find
		const nothing = !loaded || total === 0;
		filters.setDisabled(nothing);
		search.setDisabled(nothing);
		if (nothing) clearSearch();
		selected = selectedAfterChange(comets, found(), deletedAt ? null : selected, deletedAt ?? { inTable: 0, inAll: 0 });
		deletedAt = null;
		showFound();
		choose(selected);
	}

	async function remove() {
		const comet = selected;
		if (!comet) return;
		if (settings.settings.get().showDeleteCometConfirmation && !await dialogs.confirm({ message: deleteQuestion(comet), owner: element })) return;
		// the database changes at once, and the table with it, before the write
		deletedAt = { inTable: table.index(), inAll: selection.state.get().comets.indexOf(comet) };
		const done = database.remove(comet);
		deletedAt = null;
		table.focus();
		await done;
	}

	/** the columns to choose, or in a narrow window, which has too few headings to sort by, the sort menu */
	function followWidth() {
		for (const { menu, shows } of [{ menu: sortMenu, shows: narrow.matches }, { menu: columnsMenu, shows: !narrow.matches }]) {
			const focused = menu.element.contains(document.activeElement);
			menu.close();
			menu.element.hidden = !shows;
			if (focused && !shows) table.focus();
		}
		table.arrange();
	}

	narrow.addEventListener('change', followWidth);
	followWidth();
	resetButton.addEventListener('click', () => {
		clearSearch();
		selection.reset();
	});
	deleteButton.addEventListener('click', () => { remove(); });

	/** closes the menus, the live block's date presets among them, and the filter editor */
	function closeMenus() {
		sortMenu.close();
		columnsMenu.close();
		filters.close();
		details.close();
	}

	/** @type {(() => void) | null} */
	let unsubscribe = null;
	return {
		element,
		show() {
			unsubscribe ??= selection.state.subscribe(render);
			render(selection.state.get());
			table.start();
			details.start();
		},
		hide() {
			// a date editor or Delete's question open over the view would stay over the next one, where OK
			// or Yes still acts, and a menu or the filter editor come back with the view
			closeMenus();
			dialogs.dismiss(element);
			// a search is for finding a comet, and the view comes back with all of them
			if (search.text() !== '') {
				clearSearch();
				showFound();
			}
			table.stop();
			details.stop();
			unsubscribe?.();
			unsubscribe = null;
		},
		find() {
			closeMenus();
			search.focus();
		}
	};
}
