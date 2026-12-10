import { APP_VERSION } from './version.js';

// Release notes are intentionally English-only. Keep each shipped version's
// copy here so publishing notes does not require updating every UI locale.
export const RELEASE_NOTES = Object.freeze([
	{
		version: APP_VERSION,
		date: '2026-11-28',
		highlights: [
			'Keep more room for drawing with a compact Ribbon and a clearer History layout.',
			'Manage Ribbon visibility and order from Settings, with redundant controls removed.',
			'Fix text commit anchoring to canvas-space origin instead of scaled DOM rect.',
			'Fix checkbox rows to keep empty whitespace inert and expose explicit hit targets.',
			'Fix settings search to keep typed text intact and report only deepest matched areas.',
			'Fix canvas loading mask to cover #overlay-canvas and hide resize handles until release.',
			'Fix dialog headers to share in-flow content with uniform shell padding.',
			'Fix submenus to pin on click, preview on hover, and show an open indicator.',
			'Fix Brush Studio Advanced section toggle styling when open.'
		],
	},
	{
		version: '1.9.1',
		date: '2026-11-28',
		highlights: [
			'Resize the whole canvas and image together; Undo restores the original bounds, with quick size and scale presets.',
			'Build a personal Custom Actions toolbar with drag-and-drop, reorderable actions, and one- or two-column and icon-only layouts.',
			'Reorder ribbon groups and choose a responsive layout, with clearer Pan controls for touch and narrow screens.',
			'Improve selection workflows with rectangle/free-form modes, deselect, and region-aware image adjustments.',
		],
	},
	{
		version: '1.8.0',
		date: '2026-10-02',
		highlights: [
			'Selection moves are now a single undo step, with no double-press.',
			'Selection handles stay the same on-screen size at every zoom level.',
			'Copy, cut and paste behave the same from the keyboard and the ribbon.',
			'Selection frame, handle size and colours are configurable, with a preview mode.',
		],
	},
	{
		version: '1.7.0',
		date: '2026-09-22',
		highlights: [
			'Better language support and a more consistent interface.',
			'Smoother drawing, export, and history workflows.',
			'More dependable offline use and app updates.',
		],
	},
	{
		version: '1.6.1',
		date: '2026-09-20',
		highlights: [
			'Empty text placement stays in Text mode until text is actually entered.',
			'Settings remembers the last tab while closing with a clean URL.',
			'Offline preparation now verifies and warms every current app feature.',
			'Offline shell coverage now follows the app import graph in release checks.',
		],
	},
	{
		version: '1.6.0',
		date: '2026-09-19',
		highlights: [
			'Reliable menus with viewport-aware placement and outside-click/Escape closing.',
			'Independent opacity controls, transparent color support, and safer shape placement.',
			'History and Settings improvements with keyboard-friendly tabs and Ribbon controls.',
			'Recent text history, optional text selection, and movable text-layer selections.',
			'Hand/Pan navigation, responsive Ribbon layouts, and install/update controls for the offline app.',
		],
	},
	{
		version: '1.5.0',
		date: '2026-09-01',
		highlights: [
			'Shapes gallery with fill modes, arrows, V/X marks.',
			'Shared line/text size control with presets.',
			'IndexedDB history with auto-save modes and export.',
			'Settings window with Ribbon sections, History, and About.',
			'Offline support through a service worker.',
		],
	},
]);

export const getReleaseNotes = () => { return RELEASE_NOTES; }
export const getAppVersion = () => { return APP_VERSION; }
