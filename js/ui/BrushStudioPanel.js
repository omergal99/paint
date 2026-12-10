import { BRUSH_TIP_OPTIONS, BUILT_IN_BRUSH_PRESETS } from '../tools/BrushState.js';
import { createBrushStrokeRenderer } from '../tools/BrushStrokeRenderer.js';
import { BRUSH_EXAMPLE_GRIDS, brushExampleInputValue, brushExampleValueLabel } from '../tools/BrushExamples.js';
import { COLOR_PALETTES, hexToHsl, withSaturation, withLightness } from '../utils/color.js';
import { t } from '../i18n/messages.js';
import { applySectionState } from './RibbonMirror.js';

const DEFAULT_STAMP_NEUTRAL_COLORS = Object.freeze(['#3f3f3f', '#c3c3c3', '#ffffff']);
const STAMP_COLOR_LIMIT = 30;
const ADDITIONAL_STAMP_COLOR_COUNT = 12;
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const MAX_BRUSH_SIZE = 300;

const getBrushTipExtentScale = ({
	tipShape,
	roundness = 1,
	angle = 0,
	angleJitter = 0,
} = {}) => {
	if (tipShape !== 'square' && tipShape !== 'diamond') return 1;
	const shapeScale = tipShape === 'diamond' ? Math.SQRT2 : 1;
	const widthScale = shapeScale * Math.max(0.05, Math.min(1, Number(roundness) || 1));
	const heightScale = shapeScale;
	if (Number(angleJitter) > 0) return Math.hypot(widthScale, heightScale);
	const radians = (Number(angle) * Math.PI) / 180;
	return Math.abs(Math.sin(radians)) * widthScale + Math.abs(Math.cos(radians)) * heightScale;
};

export const getAdditionalStampColors = ({ palette = [] } = {}) => {
	const activePalette = new Set(palette
		.filter((hex) => typeof hex === 'string' && HEX_COLOR_PATTERN.test(hex))
		.map((hex) => hex.toLowerCase()));
	return [...new Set(COLOR_PALETTES.flat()
		.filter((hex) => !activePalette.has(hex.toLowerCase())
			&& (hexToHsl(hex)?.s ?? 0) >= 10))]
		.slice(0, ADDITIONAL_STAMP_COLOR_COUNT);
};

export const getStampColorOptions = ({
	palette = [],
	additionalColors = [],
	selectedColors = [],
} = {}) => {
	const coloredPalette = [...palette, ...additionalColors]
		.filter((hex) => typeof hex === 'string'
			&& HEX_COLOR_PATTERN.test(hex)
			&& (hexToHsl(hex)?.s ?? 0) >= 10)
		.map((hex) => hex.toLowerCase());
	const selected = selectedColors
		.filter((hex) => typeof hex === 'string' && HEX_COLOR_PATTERN.test(hex))
		.map((hex) => hex.toLowerCase());
	return [...new Set([...DEFAULT_STAMP_NEUTRAL_COLORS, ...coloredPalette, ...selected])];
};

const RANGE_FIELDS = Object.freeze([
	{ field: 'size', min: 1, max: MAX_BRUSH_SIZE, scale: 1, unit: 'px', label: 'ui.brushSize' },
	{ field: 'alpha', min: 0, max: 100, scale: 100, unit: '%', label: 'ui.brushOpacity' },
	{ field: 'flow', min: 0, max: 100, scale: 100, unit: '%', label: 'ui.brushFlow' },
	{ field: 'hardness', min: 0, max: 100, scale: 100, unit: '%', label: 'ui.brushHardness' },
	{ field: 'spacing', min: 5, max: 200, scale: 100, unit: '%', label: 'ui.brushSpacing' },
	{ field: 'stabilizer', min: 0, max: 100, scale: 100, unit: '%', label: 'ui.brushStabilizer' },
	{ field: 'roundness', min: 5, max: 100, scale: 100, unit: '%', label: 'ui.brushRoundness' },
	{ field: 'angle', min: 0, max: 360, scale: 1, unit: '°', label: 'ui.brushAngle' },
	{ field: 'angleJitter', min: 0, max: 100, scale: 100, unit: '%', label: 'ui.brushAngleJitter' },
	{ field: 'scatter', min: 0, max: 100, scale: 100, unit: '%', label: 'ui.brushScatter' },
	{ field: 'texture', min: 0, max: 100, scale: 100, unit: '%', label: 'ui.brushTexture' },
]);

export const SLIDER_OWNED_IDS = Object.freeze(RANGE_FIELDS.map((entry) => entry.field));

const makeBrushIcon = (shape) => {
	const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	icon.setAttribute('viewBox', '0 0 20 20');
	icon.setAttribute('class', 'icon size4');
	icon.setAttribute('aria-hidden', 'true');
	const customPaths = {
		star: 'M10 1.5 12.4 7.2 18.6 7.7 13.9 11.8 15.4 18 10 14.6 4.6 18 6.1 11.8 1.4 7.7 7.6 7.2Z',
		octopus: 'M4.6 9a5.4 5.4 0 0 1 10.8 0v1l2.2 3.2-1.6 1-1.8-2.2-1.2 3.2-1.5-.6-.8-2.5-.8 2.5-1.5.6-1.2-3.2-1.8 2.2-1.6-1L4.6 10Z',
		heart: 'M10 18 2.8 10.8a4.3 4.3 0 0 1 6.1-6.1L10 5.8l1.1-1.1a4.3 4.3 0 0 1 6.1 6.1Z',
		flower: 'M10 9C5.4 9 5 5.1 7.4 3.8 9 2.9 10 5 10 7c0-2 1-4.1 2.6-3.2C15 5.1 14.6 9 10 9Zm1 1c0-4.6 3.9-5 5.2-2.6 1 1.6-1.1 2.6-3.1 2.6 2 0 4.1 1 3.1 2.6C15 17 11 16.6 11 12Zm-2 0c0 4.6-3.9 5-5.2 2.6-1-1.6 1.1-2.6 3.1-2.6-2 0-4.1-1-3.1-2.6C5 6 9 6.4 9 11Zm1 1c4.6 0 5 3.9 2.6 5.2C11 18.1 10 16 10 14c0 2-1 4.1-2.6 3.2C5 16 5.4 12 10 12Z',
		clover: 'M10 9C6 9 5.6 5.6 7.5 4.2 9.2 3 10.5 5.2 10 7c-.5-1.8.8-4 2.5-2.8C14.4 5.6 14 9 10 9Zm1 1c0-4 3.4-4.4 4.8-2.5 1.2 1.7-1 3-2.8 2.5 1.8-.5 4 .8 2.8 2.5C14.4 15.4 11 15 11 11Zm-2 0c0 4-3.4 4.4-4.8 2.5-1.2-1.7 1-3 2.8-2.5-1.8.5-4-.8-2.8-2.5C5.6 5.6 9 6 9 10Zm1 1h1v5h-1z',
		cloud: 'M4.1 15.5a3.1 3.1 0 0 1-.2-6.2A5.2 5.2 0 0 1 14 8a3.8 3.8 0 0 1 1.4 7.5Z',
		moon: 'M14.8 2.7a7.8 7.8 0 1 0 2.5 14.5A8.1 8.1 0 0 1 14.8 2.7Z',
		lightning: 'M11.5 1.5 4 11h4.8l-.6 7.5L16 8.8h-4.7Z',
		leaf: 'M17.5 2.5C8 2.7 3 6.2 3 12a5.5 5.5 0 0 0 5.5 5.5c5.8 0 9.3-5 9-15Z M5 15 14 6',
		teardrop: 'M10 2C8.5 5.5 4 9.2 4 13a6 6 0 0 0 12 0c0-3.8-4.5-7.5-6-11Z',
		hexagon: 'M5.2 3.5h9.6L19 10l-4.2 6.5H5.2L1 10Z',
		cross: 'M7 2h6v5h5v6h-5v5H7v-5H2V7h5Z',
		paw: 'M6.1 9.1a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm7.8 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4ZM3.4 13a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6Zm13.2 0a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6ZM10 10c-2.7 0-5.3 3.5-5.3 5.6a2 2 0 0 0 2.6 1.9l2.7-.7 2.7.7a2 2 0 0 0 2.6-1.9C15.3 13.5 12.7 10 10 10Z',
		sun: 'M10 1.5 11.4 5l3-2-1 3.6 3.7-.1-2.5 2.8 3.4 1.5-3.5 1.1 1.8 3.2-3.5-.9-.3 3.7-2.5-2.8-2.5 2.8-.3-3.7-3.5.9 1.8-3.2-3.5-1.1 3.4-1.5-2.5-2.8 3.7.1-1-3.6 3 2Z',
	};
	const customPath = customPaths[shape] || null;
	const element = document.createElementNS(
		'http://www.w3.org/2000/svg',
		customPath ? 'path'
			: shape === 'round' || shape === 'soft' ? 'circle'
			: shape === 'ellipse' ? 'ellipse'
			: shape === 'line' ? 'line'
				: 'rect',
	);
	if (customPath) {
		element.setAttribute('d', customPath);
	} else if (shape === 'round' || shape === 'soft') {
		element.setAttribute('cx', '10');
		element.setAttribute('cy', '10');
		element.setAttribute('r', shape === 'soft' ? '7' : '5');
	} else if (shape === 'ellipse') {
		element.setAttribute('cx', '10');
		element.setAttribute('cy', '10');
		element.setAttribute('rx', '7');
		element.setAttribute('ry', '4');
	} else if (shape === 'line') {
		element.setAttribute('x1', '3');
		element.setAttribute('y1', '10');
		element.setAttribute('x2', '17');
		element.setAttribute('y2', '10');
		element.setAttribute('stroke-width', '3');
	} else {
		element.setAttribute('x', '4');
		element.setAttribute('y', '4');
		element.setAttribute('width', '12');
		element.setAttribute('height', '12');
		if (shape === 'diamond') element.setAttribute('transform', 'rotate(45 10 10)');
	}
	element.setAttribute('fill', shape === 'soft' || customPath ? 'currentColor' : 'none');
	element.setAttribute('stroke', 'currentColor');
	icon.append(element);
	return icon;
};

const makeRenameIcon = () => {
	const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	icon.setAttribute('viewBox', '0 0 20 20');
	icon.setAttribute('class', 'icon size4');
	icon.setAttribute('aria-hidden', 'true');
	const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	path.setAttribute('d', 'm3 14.5-.8 3.3 3.3-.8L16 7.5 12.5 4 3 14.5Zm8.5-9 3.5 3.5');
	path.setAttribute('fill', 'none');
	path.setAttribute('stroke', 'currentColor');
	path.setAttribute('stroke-linecap', 'round');
	path.setAttribute('stroke-linejoin', 'round');
	icon.append(path);
	return icon;
};

const fieldLabel = (key) => {
	const label = document.createElement('label');
	label.dataset.brushI18n = key;
	label.textContent = t(key);
	return label;
};

export const createBrushStudioPanel = ({
	brushState,
	getPrimaryColor,
	setPrimaryColor,
	getPalette,
	activateBrush,
} = {}) => ({
	kind: 'custom',
	mount(host) {
		host.classList.add('brush-studio');
		host.dataset.tag = 'sidebar-mirror-brush-studio';

		const previewFrame = document.createElement('div');
		previewFrame.className = 'brush-studio-preview-frame';
		const preview = document.createElement('canvas');
		preview.width = 520;
		preview.height = 300;
		preview.className = 'brush-studio-preview';
		preview.dataset.tag = 'dom-canvas-brush-studio-preview';
		preview.setAttribute('role', 'img');
		preview.setAttribute('aria-label', t('ui.brushStrokePreview'));
		previewFrame.append(preview);
		host.append(previewFrame);

		const createCheckRow = ({
			rowTag,
			inputId,
			inputTag,
			inputData = {},
			labelKey,
			labelTag,
		}) => {
			const row = document.createElement('div');
			row.className = 'brush-studio-check';
			if (rowTag) row.dataset.tag = rowTag;
			const input = document.createElement('input');
			input.id = inputId;
			input.type = 'checkbox';
			if (inputTag) input.dataset.tag = inputTag;
			Object.entries(inputData).forEach(([key, value]) => {
				input.dataset[key] = value;
			});
			const label = document.createElement('label');
			label.htmlFor = input.id;
			label.dataset.brushI18n = labelKey;
			if (labelTag) label.dataset.tag = labelTag;
			label.textContent = t(labelKey);
			row.append(input, label);
			return { row, input };
		};

		const controlsSection = applySectionState(document.createElement('details'), 'brush-studio-controls');
		controlsSection.className = 'brush-studio-controls-section';
		controlsSection.dataset.tag = 'brush-studio-controls-section';
		const controlsSummary = document.createElement('summary');
		controlsSummary.className = 'brush-studio-section-summary';
		controlsSummary.dataset.brushI18n = 'ui.brushOptions';
		controlsSummary.textContent = t('ui.brushOptions');
		const controls = document.createElement('div');
		controls.className = 'brush-studio-controls';
		controls.dataset.tag = 'brush-studio-controls';
		RANGE_FIELDS.forEach(({ field, min, max, scale, unit, label: labelKey }) => {
			const row = document.createElement('div');
			row.className = 'brush-studio-control';
			const label = fieldLabel(labelKey);
			const output = document.createElement('output');
			output.dataset.brushValue = field;
			output.setAttribute('data-i18n-ignore', '');
			const input = document.createElement('input');
			input.id = `brush-studio-${field}`;
			input.type = 'range';
			input.min = String(min);
			input.max = String(max);
			input.step = field === 'size' ? '1' : '1';
			input.dataset.brushControl = field;
			input.dataset.tag = `brush-studio-${field}`;
			label.htmlFor = input.id;
			input.setAttribute('aria-label', t(labelKey));
			row.append(label, output, input);
			controls.append(row);
		});
		controlsSection.append(controlsSummary, controls);
		host.append(controlsSection);

		const tipSection = applySectionState(document.createElement('details'), 'brush-studio-tip-shape');
		tipSection.className = 'brush-studio-choice-group';
		tipSection.dataset.tag = 'brush-studio-choice-group';
		const tipSummary = document.createElement('summary');
		tipSummary.className = 'brush-studio-section-summary';
		tipSummary.dataset.brushI18n = 'ui.brushTipShape';
		tipSummary.dataset.tag = 'brush-studio-tip-shape-summary';
		tipSummary.textContent = t('ui.brushTipShape');
		const tipChoices = document.createElement('div');
		tipChoices.className = 'brush-studio-tip-choices';
		tipChoices.dataset.tag = 'brush-studio-tip-choices';
		const initialTipOrder = brushState.get().tipOrder || BRUSH_TIP_OPTIONS;
		initialTipOrder.forEach((shape) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.className = 'brush-studio-tip';
			button.dataset.brushTip = shape;
			button.dataset.tag = `brush-studio-tip-${shape}`;
			button.draggable = true;
			button.title = t(`ui.brushTip${shape[0].toUpperCase()}${shape.slice(1)}`);
			button.dataset.brushI18nTitle = `ui.brushTip${shape[0].toUpperCase()}${shape.slice(1)}`;
			button.setAttribute('aria-label', button.title);
			button.append(makeBrushIcon(shape));
			tipChoices.append(button);
		});
		tipSection.append(tipSummary, tipChoices);
		// Per-stamp tip picking previews like any other advanced option: the
		// renderer walks BRUSH_TIP_OPTIONS when this is on.
		const { row: multipleShapesRow } = createCheckRow({
			rowTag: 'brush-studio-multiple-shapes-row',
			inputId: 'brush-studio-multiple-shapes-checkbox',
			inputTag: 'brush-studio-multiple-shapes',
			inputData: { brushMultipleShapes: '' },
			labelKey: 'ui.brushMultipleShapes',
			labelTag: 'brush-studio-multiple-shapes-label',
		});
		const { row: randomShapeRow } = createCheckRow({
			rowTag: 'brush-studio-random-shape-row',
			inputId: 'brush-studio-random-shape-checkbox',
			inputTag: 'brush-studio-random-shape',
			inputData: { brushRandomShape: '' },
			labelKey: 'ui.brushRandomShape',
			labelTag: 'brush-studio-random-shape-label',
		});
		tipSection.append(multipleShapesRow, randomShapeRow);
		host.append(tipSection);

		const dynamics = document.createElement('div');
		dynamics.className = 'brush-studio-dynamics';
		const { row: randomSizeRow } = createCheckRow({
			rowTag: 'brush-studio-random-size-row',
			inputId: 'brush-studio-random-size-checkbox',
			inputTag: 'brush-studio-random-size',
			inputData: { brushRandomSize: '' },
			labelKey: 'ui.brushRandomSize',
		});
		dynamics.append(randomSizeRow);
		[
			['pressureSize', 'ui.brushPressureSize'],
			['pressureFlow', 'ui.brushPressureFlow'],
		].forEach(([field, labelKey]) => {
			const { row, input } = createCheckRow({
				rowTag: `brush-studio-dynamics-${field}-row`,
				inputId: `brush-studio-dynamics-${field}-checkbox`,
				inputTag: `brush-studio-dynamics-${field}`,
				inputData: { brushDynamic: field },
				labelKey,
			});
			dynamics.append(row);
		});
		[
			['speedSize', 'ui.brushSpeedSize'],
			['speedFlow', 'ui.brushSpeedFlow'],
		].forEach(([field, labelKey]) => {
			const row = document.createElement('label');
			row.className = 'brush-studio-dynamic-range';
			const text = document.createElement('span');
			text.textContent = t(labelKey);
			const output = document.createElement('output');
			output.dataset.brushValue = field;
			output.setAttribute('data-i18n-ignore', '');
			const input = document.createElement('input');
			input.type = 'range';
			input.min = '0';
			input.max = '100';
			input.dataset.brushDynamic = field;
			input.dataset.tag = `brush-studio-dynamics-${field}`;
			row.append(text, output, input);
			dynamics.append(row);
		});
		host.append(dynamics);

		const examplesSection = document.createElement('section');
		examplesSection.className = 'brush-studio-examples';
		examplesSection.dataset.tag = 'dom-section-brush-studio-examples';
		const examplesHeading = document.createElement('h4');
		examplesHeading.dataset.brushI18n = 'ui.brushExamples';
		examplesHeading.textContent = t('ui.brushExamples');
		examplesHeading.hidden = true;
		// Rows the Studio already owns as a range slider (RANGE_FIELDS) are
		// duplicate controls; collapse them under one "Advanced" disclosure so the
		// blend/colour-mode rows stay visible without scrolling. One source of
		// truth per property is preserved - these write the same BrushState field.
		const SLIDER_OWNED_IDS = new Set(['size', 'alpha', 'flow', 'hardness', 'spacing', 'scatter', 'texture']);
		const advancedSection = applySectionState(
			document.createElement('details'),
			'brush-studio-advanced',
			{ defaultOpen: false },
		);
		advancedSection.className = 'brush-studio-advanced-section';
		advancedSection.dataset.tag = 'brush-studio-advanced-section';
		const advancedRows = document.createElement('div');
		advancedRows.className = 'brush-studio-advanced-rows';
		advancedRows.dataset.tag = 'brush-studio-advanced-rows';
		advancedRows.id = 'brush-studio-advanced-rows';
		const advancedToggle = document.createElement('summary');
		advancedToggle.className = 'brush-studio-section-summary brush-studio-advanced-toggle';
		advancedToggle.dataset.tag = 'brush-studio-advanced-toggle';
		advancedToggle.setAttribute('aria-controls', advancedRows.id);
		const advancedArrow = document.createElement('span');
		advancedArrow.className = 'menu-arrow';
		advancedArrow.setAttribute('aria-hidden', 'true');
		advancedArrow.textContent = '▾';
		const advancedLabel = document.createElement('span');
		advancedLabel.dataset.brushI18n = 'ui.mirrorAdvanced';
		advancedLabel.textContent = t('ui.mirrorAdvanced');
		advancedToggle.append(advancedArrow, advancedLabel);
		advancedSection.append(advancedToggle, advancedRows);
		examplesSection.append(advancedSection);
		const exampleRows = new Map();
		BRUSH_EXAMPLE_GRIDS.forEach((grid) => {
			if (grid.kind === 'color') return;
			const row = document.createElement('div');
			row.className = 'brush-studio-example-row';
			row.dataset.tag = `brush-example-${grid.id}`;
			// Numeric rows show the live value in a number input first, then the
			// quick buttons; mode rows (blend/colour mode) stay button-only.
			const numeric = grid.kind === 'color'
				|| (grid.kind === 'brush' && !['blendMode', 'colorMode'].includes(grid.field));
			const head = document.createElement('div');
			head.className = 'brush-studio-example-head';
			const label = document.createElement(numeric ? 'label' : 'span');
			label.className = 'brush-studio-example-label';
			label.dataset.brushI18n = grid.labelKey;
			label.textContent = t(grid.labelKey);
			let numberInput = null;
			if (numeric) {
				numberInput = document.createElement('input');
				numberInput.type = 'number';
				numberInput.id = `brush-example-value-${grid.id}`;
				numberInput.dataset.brushExampleInput = grid.id;
				numberInput.dataset.tag = `brush-example-input-${grid.id}`;
				numberInput.min = String(grid.id === 'size' ? 1 : 0);
				numberInput.max = String(grid.id === 'size' ? MAX_BRUSH_SIZE : 100);
				numberInput.step = '1';
				numberInput.setAttribute('aria-label', t(grid.labelKey));
				label.htmlFor = numberInput.id;
				head.append(label, numberInput);
			} else {
				head.append(label);
			}
			const values = document.createElement('div');
			values.className = 'brush-example-values';
			grid.values.forEach((value) => {
				const button = document.createElement('button');
				button.type = 'button';
				button.className = 'brush-example';
				button.dataset.brushExample = grid.id;
				button.dataset.brushExampleValue = String(value);
				const resolved = brushExampleValueLabel(grid, value);
				const text = resolved.labelKey ? t(resolved.labelKey) : resolved.text;
				button.textContent = text;
				button.title = text;
				button.setAttribute('aria-label', `${t(grid.labelKey)}: ${text}`);
				if (grid.kind === 'color') button.classList.add('brush-example-color');
				values.append(button);
			});
			row.append(head, values);
			(SLIDER_OWNED_IDS.has(grid.id) || grid.id === 'blendMode' ? advancedRows : examplesSection).append(row);
			exampleRows.set(grid.id, { grid, values, input: numberInput });
		});
		host.append(examplesSection);

		// Keep colour mode and its Stamp Colors together near the tip controls.
		const colorOptions = applySectionState(
			document.createElement('details'),
			'brush-studio-color-mode',
		);
		colorOptions.className = 'brush-studio-color-options';
		colorOptions.dataset.tag = 'brush-studio-color-options';
		const colorOptionsSummary = document.createElement('summary');
		colorOptionsSummary.className = 'brush-studio-section-summary';
		colorOptionsSummary.dataset.brushI18n = 'ui.brushColorMode';
		colorOptionsSummary.dataset.tag = 'brush-studio-color-mode-summary';
		colorOptionsSummary.textContent = t('ui.brushColorMode');
		const colorOptionsContent = document.createElement('div');
		colorOptionsContent.className = 'brush-studio-color-options-content';
		const colorModeRow = examplesSection.querySelector('[data-tag="brush-example-colorMode"]');
		if (colorModeRow) colorOptionsContent.append(colorModeRow);

		// Stamp colours: select several palette colours here, then choose how
		// each stamp uses them with the colour-mode row (random/series).
		const stampColorsSection = document.createElement('section');
		stampColorsSection.className = 'brush-studio-stamp-colors';
		const stampColorsHeading = document.createElement('h4');
		stampColorsHeading.dataset.brushI18n = 'ui.brushStampColors';
		stampColorsHeading.textContent = t('ui.brushStampColors');
		const colorChips = document.createElement('div');
		colorChips.className = 'brush-color-chips';
		stampColorsSection.append(stampColorsHeading, colorChips);
		const getCurrentStampColorOptions = ({ selectedColors = [] } = {}) => {
			const palette = getPalette?.() || [];
			return getStampColorOptions({
				palette,
				additionalColors: getAdditionalStampColors({ palette }),
				selectedColors,
			});
		};
		const renderColorChips = () => {
			const state = brushState.get();
			const selected = new Set(state.colors);
			const colors = getCurrentStampColorOptions({ selectedColors: state.colors });
			colorChips.replaceChildren();
			colors.forEach((hex) => {
				const button = document.createElement('button');
				button.type = 'button';
				button.className = 'brush-color-chip';
				button.dataset.brushColor = hex;
				button.style.background = hex;
				button.title = hex;
				button.setAttribute('aria-label', `Palette color ${hex}`);
				const active = selected.has(hex);
				button.classList.toggle('active', active);
				button.setAttribute('aria-pressed', String(active));
				colorChips.append(button);
			});
		};
		const syncColorChips = (state) => {
			const selected = new Set(state.colors || []);
			colorChips.querySelectorAll('[data-brush-color]').forEach((chip) => {
				const active = selected.has(chip.dataset.brushColor);
				chip.classList.toggle('active', active);
				chip.setAttribute('aria-pressed', String(active));
			});
		};
		renderColorChips();
		// The stamp-colour picker only matters once a multi-colour mode is on;
		// keep it hidden for the default single colour so the studio stays lean.
		const syncStampColorsVisibility = (state) => {
			stampColorsSection.hidden = !(state.colorMode === 'random' || state.colorMode === 'series');
		};
		syncStampColorsVisibility(brushState.get());
		colorOptionsContent.append(stampColorsSection);
		colorOptions.append(colorOptionsSummary, colorOptionsContent);
		host.append(colorOptions);

		const refreshExampleColors = () => {
			const base = getPrimaryColor?.() || '#000000';
			exampleRows.forEach(({ grid, values }) => {
				if (grid.kind !== 'color') return;
				values.querySelectorAll('[data-brush-example]').forEach((button) => {
					const value = Number(button.dataset.brushExampleValue);
					const hex = grid.transform === 'saturation'
						? withSaturation(base, value)
						: withLightness(base, value);
					button.dataset.brushExampleColor = hex;
					button.style.background = hex;
				});
			});
		};

		const presetSection = applySectionState(
			document.createElement('details'),
			'brush-studio-presets',
			{ defaultOpen: false },
		);
		presetSection.className = 'brush-studio-presets';
		presetSection.dataset.tag = 'brush-studio-presets';
		const presetHeading = document.createElement('summary');
		presetHeading.className = 'brush-studio-section-summary';
		presetHeading.dataset.tag = 'brush-studio-presets-summary';
		presetHeading.dataset.brushI18n = 'ui.brushPresets';
		presetHeading.textContent = t('ui.brushPresets');
		const presetContent = document.createElement('div');
		presetContent.className = 'brush-studio-presets-content';
		const presetButtons = document.createElement('div');
		presetButtons.className = 'brush-studio-preset-buttons';
		BUILT_IN_BRUSH_PRESETS.forEach((preset) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.className = 'brush-studio-preset';
			button.dataset.brushPreset = preset.id;
			button.append(makeBrushIcon(preset.tipShape));
			const name = document.createElement('span');
			name.textContent = t(`ui.brushPreset${preset.id.replace(/(^|-)([a-z])/g, (_, _dash, letter) => letter.toUpperCase())}`);
			name.dataset.brushI18n = `ui.brushPreset${preset.id.replace(/(^|-)([a-z])/g, (_, _dash, letter) => letter.toUpperCase())}`;
			button.append(name);
			presetButtons.append(button);
		});
		const savePreset = document.createElement('button');
		savePreset.type = 'button';
		savePreset.className = 'brush-studio-save-preset';
		savePreset.dataset.brushI18n = 'ui.brushSavePreset';
		savePreset.textContent = t('ui.brushSavePreset');
		const customPresets = document.createElement('div');
		customPresets.className = 'brush-studio-custom-presets';
		presetContent.append(presetButtons, savePreset, customPresets);
		presetSection.append(presetHeading, presetContent);
		host.append(presetSection);

		const historySection = document.createElement('section');
		historySection.className = 'brush-studio-history';
		const historyHeading = document.createElement('h4');
		historyHeading.dataset.brushI18n = 'ui.brushHistory';
		historyHeading.textContent = t('ui.brushHistory');
		const historyButtons = document.createElement('div');
		historyButtons.className = 'brush-studio-history-buttons';
		historySection.append(historyHeading, historyButtons);
		host.append(historySection);

		const updatePresetAndHistory = (state) => {
			customPresets.replaceChildren();
			(state.presets || []).forEach((preset) => {
				const group = document.createElement('div');
				group.className = 'brush-studio-custom-preset';
				group.dataset.tag = `brush-preset-card-${preset.id}`;
				const button = document.createElement('button');
				button.type = 'button';
				button.className = 'brush-studio-preset';
				button.dataset.brushCustomPreset = preset.id;
				button.dataset.tag = `brush-preset-apply-${preset.id}`;
				button.setAttribute('aria-label', preset.name);
				button.title = preset.name;
				button.append(makeBrushIcon(preset.tipShape || 'round'));
				const label = document.createElement('span');
				label.textContent = preset.name;
				label.title = preset.name;
				label.dataset.tag = `brush-preset-label-${preset.id}`;
				button.append(label);
				const rename = document.createElement('button');
				rename.type = 'button';
				rename.className = 'brush-studio-rename-preset';
				rename.dataset.tag = `brush-preset-rename-${preset.id}`;
				rename.setAttribute('aria-label', t('common.actions.rename'));
				rename.title = t('common.actions.rename');
				rename.append(makeRenameIcon());
				const nameInput = document.createElement('input');
				nameInput.type = 'text';
				nameInput.className = 'brush-studio-preset-name-input';
				nameInput.value = preset.name;
				nameInput.maxLength = 40;
				nameInput.hidden = true;
				nameInput.dataset.tag = `brush-preset-name-input-${preset.id}`;
				nameInput.setAttribute('aria-label', t('common.actions.rename'));
				const remove = document.createElement('button');
				remove.type = 'button';
				remove.className = 'brush-studio-delete-preset';
				remove.dataset.brushDeletePreset = preset.id;
				remove.dataset.tag = `brush-preset-delete-${preset.id}`;
				remove.setAttribute('aria-label', t('common.actions.delete'));
				remove.title = t('common.actions.delete');
				const removeIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
				removeIcon.setAttribute('class', 'icon');
				removeIcon.setAttribute('viewBox', '0 0 20 20');
				removeIcon.setAttribute('aria-hidden', 'true');
				const removePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
				removePath.setAttribute('d', 'M5 5l10 10M15 5L5 15');
				removePath.setAttribute('fill', 'none');
				removePath.setAttribute('stroke', 'currentColor');
				removePath.setAttribute('stroke-width', '1.8');
				removePath.setAttribute('stroke-linecap', 'round');
				removeIcon.append(removePath);
				remove.append(removeIcon);
				group.append(button, rename, nameInput, remove);
				customPresets.append(group);
			});
			historyButtons.replaceChildren();
			(state.history || []).slice(0, 8).forEach((entry, index) => {
				const button = document.createElement('button');
				button.type = 'button';
				button.className = 'brush-studio-history-chip';
				button.dataset.brushHistory = String(index);
				button.dataset.tag = `brush-studio-history-chip-${index}`;
				button.style.setProperty('--brush-history-color', entry.color || '#000000');
				button.title = t('ui.brushHistoryTooltip', {
					size: entry.size,
					opacity: Math.round((entry.alpha || 0) * 100),
				});
				button.setAttribute('aria-label', button.title);
				button.append(makeBrushIcon(entry.tipShape || 'round'));
				historyButtons.append(button);
			});
		};

		let latestState = brushState.get();
		const update = (state) => {
			latestState = state;
			RANGE_FIELDS.forEach(({ field, scale, unit }) => {
				const input = controls.querySelector(`[data-brush-control="${field}"]`);
				const output = host.querySelector(`[data-brush-value="${field}"]`);
				const value = Math.round((state[field] || 0) * scale);
				if (input) input.value = String(value);
				if (output) output.value = `${value}${unit}`;
			});
			host.querySelectorAll('[data-brush-dynamic]').forEach((input) => {
				const field = input.dataset.brushDynamic;
				const value = state.dynamics?.[field] ?? 0;
				if (input.type === 'checkbox') input.checked = Boolean(value);
				else {
					input.value = String(Math.round(value * 100));
					const output = host.querySelector(`[data-brush-value="${field}"]`);
					if (output) output.value = `${Math.round(value * 100)}%`;
				}
			});
			host.querySelectorAll('[data-brush-multiple-shapes]').forEach((input) => {
				input.checked = Boolean(state.multipleTipShapes);
			});
			host.querySelectorAll('[data-brush-random-size]').forEach((input) => {
				input.checked = Boolean(state.randomSize);
			});
			const randomTips = new Set(state.randomTipShapes || [state.tipShape]);
			host.querySelectorAll('[data-brush-random-shape]').forEach((input) => {
				input.checked = Boolean(state.randomShape);
				const unavailable = !state.multipleTipShapes || randomTips.size < 2;
				input.disabled = unavailable;
				input.title = unavailable ? t('ui.brushRandomShapeNeedsTwo') : '';
				input.setAttribute('aria-description', unavailable ? t('ui.brushRandomShapeNeedsTwo') : '');
				if (input.parentElement) {
					input.parentElement.title = unavailable ? t('ui.brushRandomShapeNeedsTwo') : '';
				}
			});
			const tipButtons = new Map(
				[...host.querySelectorAll('[data-brush-tip]')].map((button) => [button.dataset.brushTip, button]),
			);
			(state.tipOrder || BRUSH_TIP_OPTIONS).forEach((shape) => {
				const button = tipButtons.get(shape);
				if (button) tipChoices.append(button);
			});
			host.querySelectorAll('[data-brush-tip]').forEach((button) => {
				const selected = state.multipleTipShapes
					? randomTips.has(button.dataset.brushTip)
					: button.dataset.brushTip === state.tipShape;
				button.classList.toggle('active', selected);
				button.setAttribute('aria-pressed', String(selected));
			});
			// Example rows: colour rows reflect the current primary's saturation/
			// lightness (so the active chip reads as selected), brush rows reflect
			// the state, and the number input always shows the live value.
			const primaryHsl = hexToHsl(getPrimaryColor?.() || '');
			exampleRows.forEach(({ grid, values, input }) => {
				if (grid.kind === 'color') {
					const current = primaryHsl
						? (grid.transform === 'saturation' ? primaryHsl.s : primaryHsl.l)
						: null;
					if (input && current !== null && document.activeElement !== input) {
						input.value = String(current);
					}
					values.querySelectorAll('[data-brush-example]').forEach((button) => {
						const matches = current !== null
							&& Number(button.dataset.brushExampleValue) === current;
						button.classList.toggle('active', matches);
						button.setAttribute('aria-pressed', String(matches));
					});
					return;
				}
				if (input && document.activeElement !== input) {
					const display = grid.field === 'size'
						? Math.round(state[grid.field] || 0)
						: Math.round((state[grid.field] || 0) * 100);
					input.value = String(display);
				}
				values.querySelectorAll('[data-brush-example]').forEach((button) => {
					const raw = button.dataset.brushExampleValue;
					const matches = grid.field === 'blendMode' || grid.field === 'colorMode'
						? state[grid.field] === raw
						: Number(state[grid.field]) === Number(raw);
					button.classList.toggle('active', matches);
					button.setAttribute('aria-pressed', String(matches));
				});
			});
			syncColorChips(state);
			syncStampColorsVisibility(state);
			refreshExampleColors();
			updatePresetAndHistory(state);
			renderPreview(state);
		};

		const renderPreview = (state) => {
			const size = Math.max(1, Number(state.size) || 1);
			const scatter = Math.max(0, Math.min(1, Number(state.scatter) || 0));
			const previewTips = state.multipleTipShapes
				&& Array.isArray(state.randomTipShapes)
				&& state.randomTipShapes.length
				? state.randomTipShapes
				: [state.tipShape || 'round'];
			const tipExtentScale = Math.max(...previewTips.map((tipShape) => getBrushTipExtentScale({
				tipShape,
				roundness: state.roundness,
				angle: state.angle,
				angleJitter: state.angleJitter,
			})));
			const logicalWidth = previewFrame.clientWidth;
			const logicalHeight = previewFrame.clientHeight;
			if (logicalWidth <= 0 || logicalHeight <= 0) return;
			const pixelRatio = window.devicePixelRatio || 1;
			const previewWidth = Math.max(1, Math.round(logicalWidth * pixelRatio));
			const stampExtentScale = tipExtentScale + scatter;
			const previewHeight = Math.max(1, Math.round(logicalHeight * pixelRatio));
			if (preview.width !== previewWidth) preview.width = previewWidth;
			if (preview.height !== previewHeight) preview.height = previewHeight;

			const context = preview.getContext('2d');
			if (!context) return;
			context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
			context.clearRect(0, 0, logicalWidth, logicalHeight);
			const color = getPrimaryColor?.() || '#2563eb';
			const renderer = createBrushStrokeRenderer(context, {
				...state,
				size,
				spacing: state.spacing,
			}, { color, alpha: state.alpha });
			const startX = Math.min(8, logicalWidth / 2);
			const endX = Math.max(startX, logicalWidth - startX);
			const centerY = logicalHeight / 2;
			const stampExtent = size * stampExtentScale * (state.randomSize ? 2 : 1) / 2;
			const amplitude = Math.max(0, Math.min(logicalHeight / 6, centerY - stampExtent - 2));
			const pathWidth = Math.max(1, endX - startX);
			for (let x = startX; x <= endX; x += 8) {
				const y = centerY
					+ Math.sin((x - startX) / pathWidth * Math.PI * 2) * amplitude;
				renderer.drawTo({ x, y });
			}
		};
		const previewResizeObserver = typeof ResizeObserver === 'undefined'
			? null
			: new ResizeObserver(() => renderPreview(latestState));
		previewResizeObserver?.observe(previewFrame);

		const presetPatch = (preset) => ({
			size: preset.size,
			alpha: preset.alpha,
			flow: preset.flow,
			hardness: preset.hardness,
			spacing: preset.spacing,
			tipShape: preset.tipShape,
			roundness: preset.roundness ?? 1,
			angle: preset.angle ?? 0,
			angleJitter: preset.angleJitter ?? 0,
			scatter: preset.scatter ?? 0,
			texture: preset.texture ?? 0,
			blendMode: preset.blendMode ?? 'normal',
			colorMode: preset.colorMode ?? 'single',
			colors: Array.isArray(preset.colors) ? preset.colors : [],
			multipleTipShapes: preset.multipleTipShapes ?? (preset.randomShape === true),
			randomShape: preset.randomShape ?? false,
			randomSize: preset.randomSize ?? false,
			randomTipShapes: Array.isArray(preset.randomTipShapes)
				? preset.randomTipShapes
				: [preset.tipShape || 'round'],
		});

		const beginPresetRename = (group) => {
			const label = group?.querySelector('[data-tag^="brush-preset-label-"]');
			const input = group?.querySelector('.brush-studio-preset-name-input');
			if (!label || !input) return;
			label.hidden = true;
			input.hidden = false;
			input.value = label.textContent;
			input.focus();
			input.select();
		};
		const finishPresetRename = (input, commit) => {
			const group = input.closest('.brush-studio-custom-preset');
			const label = group?.querySelector('[data-tag^="brush-preset-label-"]');
			const applyButton = group?.querySelector('[data-brush-custom-preset]');
			if (!label || !applyButton) return;
			const name = input.value.trim().slice(0, input.maxLength);
			input.hidden = true;
			label.hidden = false;
			if (!commit || !name) {
				input.value = label.textContent;
				return;
			}
			if (name === label.textContent) return;
			brushState.set({
				presets: brushState.get().presets.map((preset) => (
					preset.id === applyButton.dataset.brushCustomPreset ? { ...preset, name } : preset
				)),
			});
		};

		let draggedTip = null;
		host.addEventListener('dragstart', (event) => {
			const button = event.target.closest?.('[data-brush-tip]');
			if (!button || !host.contains(button)) return;
			draggedTip = button.dataset.brushTip;
			button.classList.add('is-dragging');
			event.dataTransfer?.setData('text/plain', draggedTip);
			if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
		});
		host.addEventListener('dragover', (event) => {
			const button = event.target.closest?.('[data-brush-tip]');
			if (!draggedTip || !button || button.dataset.brushTip === draggedTip) return;
			event.preventDefault();
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
			host.querySelectorAll('[data-brush-tip].is-drag-over').forEach((node) => {
				node.classList.remove('is-drag-over');
			});
			button.classList.add('is-drag-over');
		});
		host.addEventListener('drop', (event) => {
			const button = event.target.closest?.('[data-brush-tip]');
			if (!draggedTip || !button || button.dataset.brushTip === draggedTip) return;
			event.preventDefault();
			const nextOrder = [...(brushState.get().tipOrder || BRUSH_TIP_OPTIONS)];
			const from = nextOrder.indexOf(draggedTip);
			const to = nextOrder.indexOf(button.dataset.brushTip);
			if (from < 0 || to < 0) return;
			nextOrder.splice(from, 1);
			nextOrder.splice(to, 0, draggedTip);
			brushState.set({ tipOrder: nextOrder });
		});
		host.addEventListener('dragend', () => {
			draggedTip = null;
			host.querySelectorAll('[data-brush-tip].is-dragging, [data-brush-tip].is-drag-over')
				.forEach((button) => button.classList.remove('is-dragging', 'is-drag-over'));
		});
		host.addEventListener('input', (event) => {
			const input = event.target;
			if (input.matches?.(
				'[data-brush-control], [data-brush-dynamic], [data-brush-random-shape], [data-brush-multiple-shapes], [data-brush-random-size]',
			)) activateBrush?.();
			if (input.matches?.('[data-brush-control]')) {
				const field = input.dataset.brushControl;
				const config = RANGE_FIELDS.find((entry) => entry.field === field);
				if (config) brushState.set({ [field]: Number(input.value) / config.scale });
				return;
			}
			if (input.matches?.('[data-brush-dynamic]')) {
				const field = input.dataset.brushDynamic;
				const value = input.type === 'checkbox' ? input.checked : Number(input.value) / 100;
				brushState.set({ dynamics: { ...brushState.get().dynamics, [field]: value } });
				return;
			}
			if (input.matches?.('[data-brush-random-shape]')) {
				brushState.set({ randomShape: input.checked });
				return;
			}
			if (input.matches?.('[data-brush-random-size]')) {
				brushState.set({ randomSize: input.checked });
				return;
			}
			if (input.matches?.('[data-brush-multiple-shapes]')) {
				brushState.set({ multipleTipShapes: input.checked });
			}
		});
		// Number inputs commit on change so clearing the field mid-edit does not
		// clamp the state on every keystroke.
		host.addEventListener('change', (event) => {
			const input = event.target;
			if (!input.matches?.('[data-brush-example-input]')) return;
			const grid = BRUSH_EXAMPLE_GRIDS.find((entry) => entry.id === input.dataset.brushExampleInput);
			if (!grid) return;
			const raw = Number(input.value);
			if (!Number.isFinite(raw)) return;
			activateBrush?.();
			if (grid.kind === 'color') {
				const base = getPrimaryColor?.() || '#000000';
				const value = Math.max(0, Math.min(100, Math.round(raw)));
				setPrimaryColor?.(grid.transform === 'saturation'
					? withSaturation(base, value)
					: withLightness(base, value));
				return;
			}
			brushState.set({ [grid.field]: grid.field === 'size' ? raw : raw / 100 });
		});
		host.addEventListener('keydown', (event) => {
			const input = event.target;
			if (!input.matches?.('.brush-studio-preset-name-input')) return;
			if (event.key === 'Enter') {
				event.preventDefault();
				finishPresetRename(input, true);
			} else if (event.key === 'Escape') {
				event.preventDefault();
				finishPresetRename(input, false);
			}
		});
		host.addEventListener('focusout', (event) => {
			const input = event.target;
			if (input.matches?.('.brush-studio-preset-name-input') && !input.hidden) {
				finishPresetRename(input, true);
			}
		});
		host.addEventListener('dblclick', (event) => {
			const label = event.target.closest?.('[data-tag^="brush-preset-label-"]');
			if (!label || !host.contains(label)) return;
			event.preventDefault();
			beginPresetRename(label.closest('.brush-studio-custom-preset'));
		});
		host.addEventListener('click', (event) => {
			const button = event.target.closest?.('button');
			if (!button || !host.contains(button)) return;
			activateBrush?.();
			if (button.classList.contains('brush-studio-rename-preset')) {
				beginPresetRename(button.closest('.brush-studio-custom-preset'));
				return;
			}
			if (button.dataset.brushColor) {
				const hex = button.dataset.brushColor;
				const colors = brushState.get().colors;
				const next = colors.includes(hex)
					? colors.filter((entry) => entry !== hex)
					: [...colors, hex];
				brushState.set({ colors: next });
				return;
			}
			if (button.dataset.brushExample) {
				const grid = BRUSH_EXAMPLE_GRIDS.find((entry) => entry.id === button.dataset.brushExample);
				if (!grid) return;
				if (grid.kind === 'color') {
					const hex = button.dataset.brushExampleColor;
					if (hex) setPrimaryColor?.(hex);
					return;
				}
				const raw = button.dataset.brushExampleValue;
				if (grid.field === 'colorMode' && (raw === 'random' || raw === 'series')) {
					const currentColors = brushState.get().colors;
					brushState.set({
						colorMode: raw,
						...(currentColors.length ? {} : {
							colors: getCurrentStampColorOptions()
								.slice(0, STAMP_COLOR_LIMIT),
						}),
					});
					renderColorChips();
				} else {
					brushState.set({ [grid.field]: brushExampleInputValue(grid, raw) });
				}
				return;
			}
			const preset = BUILT_IN_BRUSH_PRESETS.find((item) => item.id === button.dataset.brushPreset);
			if (preset) {
				brushState.set(presetPatch(preset));
				return;
			}
			if (button.dataset.brushTip) {
				const shape = button.dataset.brushTip;
				const state = brushState.get();
				if (!state.multipleTipShapes) {
					brushState.set({ tipShape: shape });
					return;
				}
				const current = new Set(state.randomTipShapes || [state.tipShape]);
				if (current.has(shape) && current.size === 1) return;
				if (current.has(shape)) current.delete(shape);
				else current.add(shape);
				const nextShapes = (state.tipOrder || BRUSH_TIP_OPTIONS).filter((tip) => current.has(tip));
				brushState.set({
					randomTipShapes: nextShapes,
					tipShape: current.has(shape) ? shape : (nextShapes[0] || state.tipShape),
				});
				return;
			}
			if (button.classList.contains('brush-studio-save-preset')) {
				const state = brushState.get();
				const name = t('ui.brushCustomPreset', { number: state.presets.length + 1 });
				const custom = {
					id: `custom-${Date.now()}`,
					name,
					...presetPatch(state),
				};
				brushState.set({ presets: [custom, ...state.presets].slice(0, 20) });
				return;
			}
			if (button.dataset.brushDeletePreset) {
				brushState.set({
					presets: brushState.get().presets.filter((item) => item.id !== button.dataset.brushDeletePreset),
				});
				return;
			}
			if (button.dataset.brushCustomPreset) {
				const custom = brushState.get().presets.find((item) => item.id === button.dataset.brushCustomPreset);
				if (custom) brushState.set(presetPatch(custom));
				return;
			}
			if (button.dataset.brushHistory) {
				const entry = brushState.get().history[Number(button.dataset.brushHistory)];
				if (!entry) return;
				const { color, ...patch } = entry;
				brushState.set(patch);
				if (color) setPrimaryColor?.(color);
			}
		});
		const refreshLocale = () => {
			host.querySelectorAll('[data-brush-i18n]').forEach((node) => {
				node.textContent = t(node.dataset.brushI18n);
			});
			host.querySelectorAll('[data-brush-i18n-title]').forEach((node) => {
				const value = t(node.dataset.brushI18nTitle);
				node.title = value;
				node.setAttribute('aria-label', value);
			});
			preview.setAttribute('aria-label', t('ui.brushStrokePreview'));
			host.querySelectorAll('[data-brush-control]').forEach((input) => {
				const config = RANGE_FIELDS.find((entry) => entry.field === input.dataset.brushControl);
				if (config) input.setAttribute('aria-label', t(config.label));
			});
			host.querySelectorAll('[data-brush-example]').forEach((button) => {
				const grid = BRUSH_EXAMPLE_GRIDS.find((entry) => entry.id === button.dataset.brushExample);
				if (!grid) return;
				const resolved = brushExampleValueLabel(
					grid,
					grid.field === 'blendMode' || grid.field === 'colorMode'
						? button.dataset.brushExampleValue
						: Number(button.dataset.brushExampleValue),
				);
				const text = resolved.labelKey ? t(resolved.labelKey) : resolved.text;
				if (grid.kind === 'brush' && ['blendMode', 'colorMode'].includes(grid.field)) {
					button.textContent = text;
				}
				button.title = text;
				button.setAttribute('aria-label', `${t(grid.labelKey)}: ${text}`);
			});
			host.querySelectorAll('[data-brush-example-input]').forEach((input) => {
				const grid = BRUSH_EXAMPLE_GRIDS.find((entry) => entry.id === input.dataset.brushExampleInput);
				if (grid) input.setAttribute('aria-label', t(grid.labelKey));
			});
			update(latestState);
		};
		update(latestState);
		const unsubscribe = brushState.subscribe(update);
		window.addEventListener('paint:locale-change', refreshLocale);
		// The primary colour drives the colour-example chips and the preview, so
		// one update pass re-renders both (and their selected states).
		const refreshPreviewColor = () => update(latestState);
		window.addEventListener('paint:primary-color-change', refreshPreviewColor);
		// Palette edits (ribbon context menu, settings picker, presets) rebuild
		// the stamp-colour chips from the same source of truth.
		window.addEventListener('paint:palette-change', renderColorChips);
		return () => {
			unsubscribe();
			previewResizeObserver?.disconnect();
			window.removeEventListener('paint:locale-change', refreshLocale);
			window.removeEventListener('paint:primary-color-change', refreshPreviewColor);
			window.removeEventListener('paint:palette-change', renderColorChips);
		};
	},
});
