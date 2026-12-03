import { rotateCanvasByAngle, rotateCanvasToFit } from '../../utils/transform.js';
import { rotatePathToBounds } from './selectionGeometry.js';

export const renderSelectionRotation = (rotationState, { keepFrameFixed = false } = {}) => {
	const { center, degrees, baseCanvas, selection } = rotationState;
	if (keepFrameFixed) {
		return {
			canvas: rotateCanvasToFit(baseCanvas, degrees, selection.w, selection.h),
			region: { ...selection, path: selection.path },
		};
	}

	const canvas = rotateCanvasByAngle(baseCanvas, degrees);
	const region = {
		x: center.x - canvas.width / 2,
		y: center.y - canvas.height / 2,
		w: canvas.width,
		h: canvas.height,
	};
	return {
		canvas,
		region: {
			...region,
			path: rotatePathToBounds(selection.path, selection, region, degrees),
		},
	};
};
