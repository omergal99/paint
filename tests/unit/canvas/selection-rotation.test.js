import assert from 'node:assert/strict';
import test from 'node:test';
import { renderSelectionRotation } from '../../../js/services/selection/selectionRotation.js';
import { rotateCanvasByAngle } from '../../../js/utils/transform.js';
import { rotatePathToBounds } from '../../../js/services/selection/selectionGeometry.js';

const multiply = (left, right) => [
	left[0] * right[0] + left[2] * right[1],
	left[1] * right[0] + left[3] * right[1],
	left[0] * right[2] + left[2] * right[3],
	left[1] * right[2] + left[3] * right[3],
	left[0] * right[4] + left[2] * right[5] + left[4],
	left[1] * right[4] + left[3] * right[5] + left[5],
];

const createCanvasDocument = () => {
	const canvases = [];
	const documentRef = {
		createElement(name) {
			assert.equal(name, 'canvas');
			const context = {
				transform: [1, 0, 0, 1, 0, 0],
				translate(x, y) {
					this.transform = multiply(this.transform, [1, 0, 0, 1, x, y]);
				},
				rotate(radians) {
					this.transform = multiply(this.transform, [
						Math.cos(radians), Math.sin(radians),
						-Math.sin(radians), Math.cos(radians),
						0, 0,
					]);
				},
				scale(x, y) {
					this.transform = multiply(this.transform, [x, 0, 0, y, 0, 0]);
				},
				drawImage(source, x, y) {
					const corners = [
						[x, y],
						[x + source.width, y],
						[x, y + source.height],
						[x + source.width, y + source.height],
					].map(([pointX, pointY]) => ({
						x: this.transform[0] * pointX + this.transform[2] * pointY + this.transform[4],
						y: this.transform[1] * pointX + this.transform[3] * pointY + this.transform[5],
					}));
					this.drawnBounds = {
						left: Math.min(...corners.map((point) => point.x)),
						top: Math.min(...corners.map((point) => point.y)),
						right: Math.max(...corners.map((point) => point.x)),
						bottom: Math.max(...corners.map((point) => point.y)),
					};
				},
			};
			const canvas = {
				width: 300,
				height: 150,
				getContext: () => context,
				get drawnBounds() { return context.drawnBounds; },
			};
			canvases.push(canvas);
			return canvas;
		},
	};
	return { documentRef, canvases };
};

const assertCenteredAndUncropped = (canvas) => {
	const bounds = canvas.drawnBounds;
	assert.ok(bounds.left >= -1e-8, `left edge is cropped: ${bounds.left}`);
	assert.ok(bounds.top >= -1e-8, `top edge is cropped: ${bounds.top}`);
	assert.ok(bounds.right <= canvas.width + 1e-8, `right edge is cropped: ${bounds.right}`);
	assert.ok(bounds.bottom <= canvas.height + 1e-8, `bottom edge is cropped: ${bounds.bottom}`);
	assert.ok(Math.abs((bounds.left + bounds.right) / 2 - canvas.width / 2) < 1e-8);
	assert.ok(Math.abs((bounds.top + bounds.bottom) / 2 - canvas.height / 2) < 1e-8);
};

const assertPathWithinRegion = (path, region) => {
	for (const point of path || []) {
		assert.ok(point.x >= region.x - 1e-8 && point.x <= region.x + region.w + 1e-8);
		assert.ok(point.y >= region.y - 1e-8 && point.y <= region.y + region.h + 1e-8);
	}
};

test('default selection rotation matches the initial natural-bounds behavior; fixed frame is opt-in', () => {
	const originalDocument = globalThis.document;
	const selection = {
		x: 20,
		y: 30,
		w: 40,
		h: 24,
		path: [
			{ x: 20, y: 30 },
			{ x: 60, y: 30 },
			{ x: 60, y: 54 },
			{ x: 20, y: 54 },
		],
	};
	try {
		for (const degrees of [90, 37]) {
			const { documentRef } = createCanvasDocument();
			globalThis.document = documentRef;
			const rotationState = {
				selection,
				center: { x: 40, y: 42 },
				degrees,
				baseCanvas: { width: 40, height: 24 },
			};
			const legacyCanvas = rotateCanvasByAngle(rotationState.baseCanvas, degrees);
			const legacyRegion = {
				x: rotationState.center.x - legacyCanvas.width / 2,
				y: rotationState.center.y - legacyCanvas.height / 2,
				w: legacyCanvas.width,
				h: legacyCanvas.height,
			};
			const legacyPath = rotatePathToBounds(
				selection.path,
				selection,
				legacyRegion,
				degrees,
			);
			const defaultRotation = renderSelectionRotation(rotationState);
			assert.deepEqual(
				{
					width: defaultRotation.canvas.width,
					height: defaultRotation.canvas.height,
					drawnBounds: defaultRotation.canvas.drawnBounds,
				},
				{
					width: legacyCanvas.width,
					height: legacyCanvas.height,
					drawnBounds: legacyCanvas.drawnBounds,
				},
				`default ${degrees}° canvas must match the initial implementation`,
			);
			assert.deepEqual(
				defaultRotation.region,
				{ ...legacyRegion, path: legacyPath },
				`default ${degrees}° bounds and path must match the initial implementation`,
			);
			assertCenteredAndUncropped(defaultRotation.canvas);
			assertPathWithinRegion(defaultRotation.region.path, defaultRotation.region);

			const fixedFrame = renderSelectionRotation(rotationState, { keepFrameFixed: true });
			assert.notDeepEqual(
				{ w: fixedFrame.region.w, h: fixedFrame.region.h },
				{ w: defaultRotation.region.w, h: defaultRotation.region.h },
				`opt-in ${degrees}° fixed frame must differ from legacy geometry`,
			);
			assert.deepEqual(
				{ x: fixedFrame.region.x + fixedFrame.region.w / 2, y: fixedFrame.region.y + fixedFrame.region.h / 2 },
				{ x: 40, y: 42 },
				`opt-in ${degrees}° fixed frame must stay centered on the source`,
			);
			assert.deepEqual(
				{ x: fixedFrame.region.x, y: fixedFrame.region.y, w: fixedFrame.region.w, h: fixedFrame.region.h },
				{ x: selection.x, y: selection.y, w: selection.w, h: selection.h },
			);
			assert.deepEqual(fixedFrame.region.path, selection.path);
			assert.deepEqual(
				{ w: fixedFrame.region.w, h: fixedFrame.region.h },
				{ w: fixedFrame.canvas.width, h: fixedFrame.canvas.height },
			);
			assertCenteredAndUncropped(fixedFrame.canvas);
			assertPathWithinRegion(fixedFrame.region.path, fixedFrame.region);
		}
	} finally {
		if (originalDocument === undefined) delete globalThis.document;
		else globalThis.document = originalDocument;
	}
});
