// The Database view (`FormDatabase`): the app-wide selection as a table, its columns, sort, filters,
// Reset and Delete, the selected comet's details and orbit, and an empty state that offers the download.
// INTERNALS.md, Views.
import { DEFAULT_COLUMNS, fitColumns, headingSort, narrowColumns, wideColumns } from '../../../core/comets/columns.js';
import { databaseTitle } from '../../../core/comets/counts.js';
import { indexAfterChange } from '../../../core/comets/selection.js';
import { createFiltersPanel } from '../../components/filters-panel.js';
import { createSortMenu } from '../../components/sort-menu.js';
import { el } from '../../dom.js';
import { createColumnsMenu } from './columns-menu.js';
import { createCometDetails } from './comet-details.js';
import { createCometOrbit } from './comet-orbit.js';
import { createCometTable } from './comet-table.js';

/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../services/selection.js').Selection} Selection */
/** @typedef {import('../../../core/comets/filter.js').Filter} Filter */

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
	const table = createCometTable({
		label: 'Comets',
		value: observations.value,
		columns: width => (narrow.matches ? fitColumns(narrowColumns(selection.state.get().sort), width, 2) : fitColumns(wideColumns(chosenColumns(), observations.offers), width)),
		onSelect: choose,
		// closes the filters, as a double click does on the desktop, and otherwise opens the Orbit viewer
		onActivate: () => (filtersOpen ? showFilters(false, true) : openRoute(VIEWER_ROUTE)),
		onSort: column => selection.sort(headingSort(selection.state.get().sort, column))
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
	const filters = createFiltersPanel({
		filters: selection.state.get().filters,
		now: clock.now,
		timeZone: clock.timeZone,
		offers: observations.offers,
		apply: applyFilters,
		onClose: () => showFilters(false, true)
	});
	filters.element.id = 'database-filters';
	filters.element.hidden = true;
	const filtersArrow = el('span', { 'aria-hidden': 'true' }, '▼');
	const filtersButton = el('button', { type: 'button', class: 'button', 'aria-expanded': 'false', 'aria-controls': filters.element.id }, 'Filters ', filtersArrow);
	const resetButton = el('button', { type: 'button', class: 'button' }, 'Reset');
	const deleteButton = el('button', { type: 'button', class: 'button' }, 'Delete');
	const downloadLink = el('a', { class: 'button button--primary', href: DOWNLOAD_ROUTE }, DOWNLOAD_ACTION);
	const empty = el('div', { class: 'database-view__empty', hidden: true },
		el('p', {}, 'The database is empty.'), downloadLink);
	const body = el('div', { class: 'database-view__body database-view__body--table' }, table.element, details.element, filters.element);
	// focusable, so that a click on an empty part of the view keeps the focus in it, where Esc closes
	// the filters panel, rather than on the body
	const element = el('section', { class: 'database-view', 'data-view': 'database', 'aria-labelledby': 'view-title-database', tabindex: '-1' },
		el('header', { class: 'database-view__header' },
			title,
			el('div', { class: 'database-view__tools' }, sortMenu.element, columnsMenu.element, filtersButton, resetButton, deleteButton)),
		empty, body);

	/** @type {Comet | null} the comet selected, kept while it is in the table */
	let selected = null;
	/** @type {number | null} the index Delete keeps, for the selection that follows it */
	let deletedAt = null;
	/** whether the filters panel is shown in the details' place */
	let filtersOpen = false;
	/** @type {ReadonlyArray<Filter>} the selection's filters the panel last followed */
	let shownFilters = selection.state.get().filters;
	/** whether the panel is applying its own rows, which it already shows */
	let applying = false;

	/**
	 * the panel's rows applied to the selection; rows that do not validate leave it as it was
	 * @param {ReadonlyArray<Filter>} rows
	 */
	function applyFilters(rows) {
		applying = true;
		try {
			return selection.filter(rows);
		} finally {
			applying = false;
		}
	}

	/**
	 * the filters panel in the details' place, or the details back
	 * @param {boolean} open
	 * @param {boolean} [focus] gives the focus to the Filters button, as a close from the panel or the table needs
	 */
	function showFilters(open, focus = false) {
		filtersOpen = open;
		filters.element.hidden = !open;
		details.element.hidden = open;
		filtersButton.setAttribute('aria-expanded', String(open));
		filtersArrow.textContent = open ? '▲' : '▼';
		if (focus) filtersButton.focus();
	}

	/** @param {Comet | null} comet */
	function choose(comet) {
		selected = comet;
		details.show(comet);
		deleteButton.disabled = comet === null;
	}

	/** @param {Readonly<Selection>} state */
	function render({ comets, total, filters: current, sort }) {
		// filters set elsewhere (Reset, an import, the load) replace the panel's rows
		if (current !== shownFilters) {
			shownFilters = current;
			if (!applying) filters.setFilters(current);
		}
		// before the load the table is empty for want of the stored comets, which may be there
		const { loaded } = database.state.get();
		title.textContent = loaded ? databaseTitle(comets.length, total) : LOADING_TITLE;
		element.setAttribute('aria-busy', String(!loaded));
		const emptyDatabase = loaded && total === 0;
		empty.hidden = !emptyDatabase;
		body.hidden = emptyDatabase;
		// the load replaces the filters, so they wait for it, as an empty database has none to set
		filtersButton.disabled = !loaded || total === 0;
		const index = indexAfterChange(comets, deletedAt === null ? selected : null, deletedAt ?? 0);
		deletedAt = null;
		table.show(comets, index, sort);
		choose(table.selected());
	}

	async function remove() {
		const comet = table.selected();
		if (!comet) return;
		if (settings.settings.get().showDeleteCometConfirmation && !await dialogs.confirm({ message: deleteQuestion(comet), owner: element })) return;
		// the database changes at once, and the table with it, before the write
		deletedAt = table.index();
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
	filtersButton.addEventListener('click', () => showFilters(!filtersOpen));
	// Esc closes the filters panel from anywhere in the view, as on the desktop
	element.addEventListener('keydown', event => {
		if (event.key !== 'Escape' || !filtersOpen || event.defaultPrevented) return;
		event.preventDefault();
		showFilters(false, true);
	});
	resetButton.addEventListener('click', () => selection.reset());
	deleteButton.addEventListener('click', () => { remove(); });

	/** @type {(() => void) | null} */
	let unsubscribe = null;
	return {
		element,
		show() {
			unsubscribe ??= selection.state.subscribe(render);
			// the location is set in another view
			filters.offer();
			render(selection.state.get());
			table.start();
			details.start();
		},
		hide() {
			// a date editor or Delete's question open over the view would stay over the next one, where OK
			// or Yes still acts, and a menu come back with the view; the filters panel stays open
			sortMenu.close();
			columnsMenu.close();
			filters.closeEditor();
			dialogs.dismiss(element);
			table.stop();
			details.stop();
			unsubscribe?.();
			unsubscribe = null;
		}
	};
}
