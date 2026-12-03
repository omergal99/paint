import assert from 'node:assert/strict';
import test from 'node:test';
import { positionPopup } from '../../../js/ui/PopupPositioner.js';

const createPopup = () => ({ style: { left: '', right: '', top: '' } });

test('popup positioning flips above and clamps a wide LTR popup at the viewport edges', () => {
	const popup = createPopup();
	const position = positionPopup({
		popup,
		width: 280,
		height: 120,
		anchor: { left: 270, right: 310, top: 800, bottom: 824 },
		viewportWidth: 320,
		viewportHeight: 844,
	});

	assert.deepEqual(position, {
		direction: 'up',
		left: 32,
		top: 678,
		width: 280,
		height: 120,
	});
	assert.equal(popup.style.left, '32px');
	assert.equal(popup.style.right, '');
	assert.equal(popup.style.top, '678px');
});

test('popup positioning clamps RTL alignment from a narrow viewport edge', () => {
	const popup = createPopup();
	const position = positionPopup({
		popup,
		width: 280,
		height: 80,
		anchor: { left: 4, right: 44, top: 10, bottom: 34 },
		rtl: true,
		viewportWidth: 320,
		viewportHeight: 480,
	});

	assert.deepEqual(position, {
		direction: 'down',
		left: 8,
		top: 36,
		width: 280,
		height: 80,
	});
	assert.equal(popup.style.left, '');
	assert.equal(popup.style.right, '32px');
});

test('context popup coordinates remain clamped without an anchor', () => {
	const popup = createPopup();
	const position = positionPopup({
		popup,
		width: 120,
		height: 100,
		x: 315,
		y: 835,
		viewportWidth: 320,
		viewportHeight: 844,
	});

	test('popup coordinates compensate for transformed fixed-position ancestors', () => {
		const popup = createPopup();
		const containingBlock = {
			parentElement: null,
			getBoundingClientRect: () => ({
				left: 100,
				right: 900,
				top: 40,
				bottom: 640,
			}),
		};
		popup.parentElement = containingBlock;
		popup.ownerDocument = {
			documentElement: {},
			defaultView: {
				getComputedStyle: () => ({
					transform: 'matrix(1, 0, 0, 1, 0, 0)',
					perspective: 'none',
					filter: 'none',
					contain: '',
					willChange: 'auto',
				}),
			},
		};

		const position = positionPopup({
			popup,
			width: 120,
			height: 80,
			x: 50,
			y: 60,
			viewportWidth: 320,
			viewportHeight: 480,
		});

		assert.equal(position.left, 50);
		assert.equal(position.top, 60);
		assert.equal(popup.style.left, '-50px');
		assert.equal(popup.style.top, '20px');
	});

	assert.equal(position.direction, 'below');
	assert.equal(position.left, 192);
	assert.equal(position.top, 736);
});
