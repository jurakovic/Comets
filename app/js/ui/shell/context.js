// What the composition root hands each view when it is created: the ports a view uses itself (the
// clock, the geolocator), the services and the shell's own parts. INTERNALS.md, The shell.

/**
 * @typedef {object} AppContext
 * @property {import('../../services/ports.js').Clock} clock
 * @property {import('../../services/ports.js').Geolocator} geolocator Use my location's position
 * @property {import('../../services/settings.js').SettingsService} settings
 * @property {import('../../services/database.js').DatabaseService} database
 * @property {import('../../services/selection.js').SelectionService} selection
 * @property {import('../../services/chosen-comet.js').ChosenCometService} chosenComet
 * @property {import('../../services/observations.js').ObservationsService} observations
 * @property {import('../../services/jobs.js').JobsService} jobs
 * @property {import('../../services/update.js').UpdateService} update
 * @property {import('../../services/ui-state.js').UiStateService} uiState
 * @property {import('./shortcuts.js').CommandRegistry} commands
 * @property {import('./dialogs.js').Dialogs} dialogs
 * @property {import('./notifications.js').Notify} notify
 * @property {import('../../lib/store.js').ReadableStore<string>} lastUpdate how long ago the last
 *   update was, as the navigation shows it
 * @property {(hash: string) => void} openRoute navigates to a route (`#/orbit`), as a link to it does
 * @property {() => void} leaveOverlay closes a dialog route (Update), back to the view under it
 */

export {};
