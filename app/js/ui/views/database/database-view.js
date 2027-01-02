// The Database view (`FormDatabase`): the app-wide selection as a table, in which the comet for the whole app
// is chosen, its columns, sort and filters, the search of it, Reset and Delete, the chosen comet's details and
// orbit, and an empty state that offers the download. INTERNALS.md, Views.
import { DEFAULT_COLUMNS, fitColumns, headingSort, narrowColumns, wideColumns } from '../../../core/comets/columns.js';
import { databaseTitle } from '../../../core/comets/counts.js';
import { matchingComets } from '../../../core/comets/find.js';
import { chosenAfterDelete } from '../../../core/comets/selection.js';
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
export function createDatabaseView({ selection, database, chosenComet, settings, observations, uiState, dialogs, clock, openRoute }) {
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
			chosenComet.choose(comet);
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

	/** whether the text was typed since a comet was last chosen, so that Enter chooses the first one it finds */
	let searched = false;
	/** what the search last found @type {{ comets: ReadonlyArray<Comet>, text: string, found: ReadonlyArray<Comet> }} */
	let last = { comets: [], text: '', found: [] };

	/** the comets in the table: of the selection, those the search finds; the same list while neither changes */
	function found() {
		const { comets } = selection.state.get();
		const text = search.text();
		if (text === '') return comets;
		if (comets !== last.comets || text !== last.text) last = { comets, text, found: matchingComets(comets, text) };
		return last.found;
	}

	/** the chosen comet's place in the table, -1 where the filters or the search hide it */
	function chosenIndex() {
		const comet = chosenComet.state.get();
		return comet ? found().indexOf(comet) : -1;
	}

	/** the comets found, the chosen one marked where it is among them */
	const showFound = () => table.show(found(), chosenIndex(), selection.state.get().sort);

	/** the chosen comet, in the details also where the table hides it @param {Comet | null} comet */
	function showChosen(comet) {
		table.select(chosenIndex());
		details.show(comet);
		deleteButton.disabled = comet === null;
	}

	/** the text typed: the selection, the chosen comet and the other views stay as they are */
	function searchAgain() {
		searched = search.text() !== '';
		showFound();
	}

	function clearSearch() {
		search.clear();
		searched = false;
	}

	/** Enter in the search: to the table, on the first comet found, or the one chosen from those found since */
	function goToFound() {
		const [first] = found();
		if (!first) return;
		// the one chosen since may have been hidden by a filter
		if (searched || (search.text() !== '' && chosenIndex() < 0)) {
			searched = false;
			chosenComet.choose(first);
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
		showFound();
	}

	async function remove() {
		const comet = chosenComet.state.get();
		if (!comet) return;
		if (settings.settings.get().showDeleteCometConfirmation && !await dialogs.confirm({ message: deleteQuestion(comet), owner: element })) return;
		// the one in its place is chosen first, while the lists still have both
		const next = chosenAfterDelete([found(), selection.state.get().comets, database.state.get().comets], comet);
		if (next) chosenComet.choose(next);
		// the database changes at once, and the table with it, before the write
		const done = database.remove(comet);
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

	/** @type {ReadonlyArray<() => void> | null} */
	let following = null;
	return {
		element,
		show() {
			following ??= [selection.state.subscribe(render), chosenComet.state.subscribe(showChosen)];
			render(selection.state.get());
			showChosen(chosenComet.state.get());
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
			following?.forEach(stop => stop());
			following = null;
		},
		find() {
			closeMenus();
			search.focus();
		}
	};
}
