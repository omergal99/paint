import { BRUSH_BLEND_COMPOSITE, BRUSH_TIP_OPTIONS } from './BrushState.js';

const parseHexColor = (value) => {
	const hex = String(value || '').trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1];
	if (!hex) return null;
	const expanded = hex.length === 3 ? [...hex].map((digit) => `${digit}${digit}`).join('') : hex;
	const number = Number.parseInt(expanded, 16);
	return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
};

const transparentColor = (color) => {
	const channels = parseHexColor(color);
	return channels ? `rgba(${channels.join(',')},0)` : 'rgba(0,0,0,0)';
};

const clamp01 = (value) => Math.max(0, Math.min(1, Number(value) || 0));

// Deterministic per-coordinate noise in [0,1). A texture mask must not depend on
// frame timing, so the grain is a pure hash of the stamp position and is
// reproducible in tests. The phase constant keeps the stroke origin from
// collapsing to a full-alpha stamp.
export const textureNoise = (x, y) => {
	const value = Math.sin(x * 12.9898 + y * 78.233 + 1) * 43758.5453;
	return value - Math.floor(value);
};

export const createBrushStrokeRenderer = (context, brush, {
	color = '#000000',
	alpha = 1,
	random = Math.random,
} = {}) => {
	const size = Math.max(1, Number(brush?.size) || 1);
	const spacing = Math.max(1, size * (Number(brush?.spacing) || 0.2));
	const tipShape = brush?.tipShape || 'round';
	const configuredHardness = Math.max(0, Math.min(1, Number(brush?.hardness ?? 1)));
	const softHardness = Math.min(configuredHardness, 0.2);
	const flow = Math.max(0, Math.min(1, Number(brush?.flow ?? 1)));
	const roundness = Math.max(0.05, Math.min(1, Number(brush?.roundness ?? 1)));
	const angle = Number.isFinite(Number(brush?.angle)) ? Number(brush.angle) : 0;
	const angleJitter = clamp01(brush?.angleJitter);
	const scatter = clamp01(brush?.scatter);
	const texture = clamp01(brush?.texture);
	const smear = clamp01(brush?.smear);
	const blendMode = BRUSH_BLEND_COMPOSITE[brush?.blendMode] || 'source-over';
	// Stamp colour sets (random/series) and per-stamp tip shapes only engage
	// when configured, so a plain brush keeps its deterministic PRNG sequence
	// and hot path untouched.
	const colorMode = brush?.colorMode || 'single';
	const stampColors = Array.isArray(brush?.colors)
		? brush.colors.filter((hex) => typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex))
		: [];
	const useStampColors = (colorMode === 'random' || colorMode === 'series') && stampColors.length > 1;
	const randomShape = brush?.randomShape === true;
	const randomSize = brush?.randomSize === true;
	const multipleTipShapes = brush?.multipleTipShapes === true || randomShape;
	const randomTipShapes = Array.isArray(brush?.randomTipShapes)
		? brush.randomTipShapes.filter((shape) => BRUSH_TIP_OPTIONS.includes(shape))
		: [tipShape];
	let tipSeriesIndex = 0;
	let seriesIndex = 0;
	const supportsEllipse = typeof context.ellipse === 'function';
	let previous = null;
	let distanceRemainder = 0;

	// Rotation jitter only advances the PRNG when it is active so a plain brush
	// stays fully deterministic and the hot path never pays for unused math.
	const resolveRotation = () => {
		const jitter = angleJitter ? (random() * 2 - 1) * angleJitter * 180 : 0;
		return ((angle + jitter) * Math.PI) / 180;
	};

	const resolveOffset = (radius) => {
		if (!scatter) return { x: 0, y: 0 };
		const reach = scatter * radius;
		return { x: (random() * 2 - 1) * reach, y: (random() * 2 - 1) * reach };
	};

	const resolveColor = () => {
		if (!useStampColors) return color;
		if (colorMode === 'series') {
			const hex = stampColors[seriesIndex % stampColors.length];
			seriesIndex += 1;
			return hex;
		}
		return stampColors[Math.floor(random() * stampColors.length) % stampColors.length];
	};

	const resolveShape = () => {
		if (!multipleTipShapes || !randomTipShapes.length) return tipShape;
		if (randomShape) {
			return randomTipShapes[Math.floor(random() * randomTipShapes.length) % randomTipShapes.length]
				|| tipShape;
		}
		const shape = randomTipShapes[tipSeriesIndex % randomTipShapes.length] || tipShape;
		tipSeriesIndex += 1;
		return shape;
	};

	const stamp = (point, stampAlpha = alpha, sizeMultiplier = 1) => {
		const randomSizeMultiplier = randomSize ? 0.5 + random() * 1.5 : 1;
		const stampSize = Math.max(1, size * sizeMultiplier * randomSizeMultiplier);
		const radius = stampSize / 2;
		const shape = resolveShape();
		const stampColor = resolveColor();
		const stampHardness = shape === 'soft' ? softHardness : configuredHardness;
		const rotation = resolveRotation();
		const offset = resolveOffset(radius);
		const x = point.x + offset.x;
		const y = point.y + offset.y;
		let stampFill = clamp01(stampAlpha * flow);
		if (texture > 0) stampFill *= 1 - texture * textureNoise(x, y);
		context.save();
		context.globalAlpha = clamp01(stampFill);
		if (blendMode !== 'source-over') context.globalCompositeOperation = blendMode;
		context.fillStyle = stampColor;
		if (shape === 'square') {
			const stampWidth = stampSize * roundness;
			if (rotation) {
				context.translate(x, y);
				context.rotate(rotation);
				context.fillRect(-stampWidth / 2, -radius, stampWidth, stampSize);
			} else {
				context.fillRect(x - stampWidth / 2, y - radius, stampWidth, stampSize);
			}
		} else if (shape === 'star') {
			context.translate(x, y);
			if (rotation) context.rotate(rotation);
			context.beginPath();
			for (let point = 0; point < 10; point += 1) {
				const angle = -Math.PI / 2 + point * Math.PI / 5;
				const reach = radius * (point % 2 === 0 ? 1 : 0.45);
				const px = Math.cos(angle) * reach;
				const py = Math.sin(angle) * reach;
				if (point === 0) context.moveTo(px, py);
				else context.lineTo(px, py);
			}
			context.closePath();
			context.fill();
		} else if (shape === 'octopus') {
			context.translate(x, y);
			if (rotation) context.rotate(rotation);
			context.beginPath();
			context.moveTo(-radius * 0.5, 0);
			context.bezierCurveTo(-radius * 0.65, -radius * 0.85,
				radius * 0.65, -radius * 0.85, radius * 0.5, 0);
			context.lineTo(radius * 0.9, radius * 0.3);
			context.lineTo(radius * 0.78, radius * 0.46);
			context.lineTo(radius * 0.56, radius * 0.14);
			context.lineTo(radius * 0.38, radius * 0.48);
			context.lineTo(radius * 0.2, radius * 0.16);
			context.lineTo(0, radius * 0.5);
			context.lineTo(-radius * 0.2, radius * 0.16);
			context.lineTo(-radius * 0.38, radius * 0.48);
			context.lineTo(-radius * 0.56, radius * 0.14);
			context.lineTo(-radius * 0.78, radius * 0.46);
			context.lineTo(-radius * 0.9, radius * 0.3);
			context.closePath();
			context.fill();
		} else if ([
			'heart', 'flower', 'clover', 'cloud', 'moon', 'lightning',
			'leaf', 'teardrop', 'hexagon', 'cross', 'paw', 'sun',
		].includes(shape)) {
			context.translate(x, y);
			if (rotation) context.rotate(rotation);
			context.beginPath();
			if (shape === 'heart') {
				context.moveTo(0, radius * 0.9);
				context.bezierCurveTo(-radius * 0.25, radius * 0.64, -radius, 0, -radius * 0.7, -radius * 0.48);
				context.bezierCurveTo(-radius * 0.42, -radius * 0.92, -radius * 0.08, -radius * 0.68, 0, -radius * 0.42);
				context.bezierCurveTo(radius * 0.08, -radius * 0.68, radius * 0.42, -radius * 0.92, radius * 0.7, -radius * 0.48);
				context.bezierCurveTo(radius, 0, radius * 0.25, radius * 0.64, 0, radius * 0.9);
			} else if (shape === 'flower') {
				for (let petal = 0; petal < 6; petal += 1) {
					const angle = petal * Math.PI / 3;
					context.moveTo(Math.cos(angle) * radius * 0.66, Math.sin(angle) * radius * 0.66);
					context.arc(
						Math.cos(angle) * radius * 0.42,
						Math.sin(angle) * radius * 0.42,
						radius * 0.3,
						0,
						Math.PI * 2,
					);
				}
			} else if (shape === 'clover') {
				for (let lobe = 0; lobe < 4; lobe += 1) {
					const angle = lobe * Math.PI / 2 + Math.PI / 4;
					context.moveTo(Math.cos(angle) * radius * 0.55, Math.sin(angle) * radius * 0.55);
					context.arc(
						Math.cos(angle) * radius * 0.34,
						Math.sin(angle) * radius * 0.34,
						radius * 0.27,
						0,
						Math.PI * 2,
					);
				}
				context.moveTo(0, radius * 0.35);
				context.lineTo(radius * 0.12, radius * 0.94);
				context.lineTo(-radius * 0.08, radius * 0.94);
				context.closePath();
			} else if (shape === 'cloud') {
				context.moveTo(-radius * 0.78, radius * 0.42);
				context.bezierCurveTo(-radius, radius * 0.34, -radius, -radius * 0.04, -radius * 0.72, -radius * 0.16);
				context.bezierCurveTo(-radius * 0.68, -radius * 0.58, -radius * 0.2, -radius * 0.7, 0, -radius * 0.4);
				context.bezierCurveTo(radius * 0.25, -radius * 0.86, radius * 0.82, -radius * 0.56, radius * 0.76, -radius * 0.12);
				context.bezierCurveTo(radius, radius * 0.02, radius * 0.9, radius * 0.48, radius * 0.52, radius * 0.48);
				context.closePath();
			} else if (shape === 'moon') {
				context.moveTo(radius * 0.6, -radius * 0.82);
				context.bezierCurveTo(-radius * 0.12, -radius * 0.72, -radius * 0.34, radius * 0.32, radius * 0.6, radius * 0.82);
				context.bezierCurveTo(-radius * 0.1, radius * 0.94, -radius * 0.9, radius * 0.52, -radius * 0.9, 0);
				context.bezierCurveTo(-radius * 0.9, -radius * 0.52, -radius * 0.1, -radius * 0.94, radius * 0.6, -radius * 0.82);
				context.closePath();
			} else if (shape === 'lightning') {
				context.moveTo(radius * 0.12, -radius);
				context.lineTo(-radius * 0.62, radius * 0.06);
				context.lineTo(-radius * 0.12, radius * 0.06);
				context.lineTo(-radius * 0.32, radius);
				context.lineTo(radius * 0.68, -radius * 0.22);
				context.lineTo(radius * 0.12, -radius * 0.22);
				context.closePath();
			} else if (shape === 'leaf') {
				context.moveTo(-radius * 0.84, radius * 0.6);
				context.bezierCurveTo(-radius * 0.82, -radius * 0.28, -radius * 0.1, -radius * 0.9, radius * 0.84, -radius * 0.82);
				context.bezierCurveTo(radius * 0.9, radius * 0.04, radius * 0.4, radius * 0.82, -radius * 0.84, radius * 0.6);
				context.closePath();
			} else if (shape === 'teardrop') {
				context.moveTo(0, -radius);
				context.bezierCurveTo(radius * 0.28, -radius * 0.48, radius, radius * 0.08, radius * 0.78, radius * 0.55);
				context.bezierCurveTo(radius * 0.52, radius, -radius * 0.52, radius, -radius * 0.78, radius * 0.55);
				context.bezierCurveTo(-radius, radius * 0.08, -radius * 0.28, -radius * 0.48, 0, -radius);
				context.closePath();
			} else if (shape === 'hexagon') {
				for (let vertex = 0; vertex < 6; vertex += 1) {
					const angle = vertex * Math.PI / 3;
					const px = Math.cos(angle) * radius;
					const py = Math.sin(angle) * radius;
					if (vertex === 0) context.moveTo(px, py);
					else context.lineTo(px, py);
				}
				context.closePath();
			} else if (shape === 'cross') {
				context.moveTo(-radius * 0.3, -radius);
				context.lineTo(radius * 0.3, -radius);
				context.lineTo(radius * 0.3, -radius * 0.3);
				context.lineTo(radius, -radius * 0.3);
				context.lineTo(radius, radius * 0.3);
				context.lineTo(radius * 0.3, radius * 0.3);
				context.lineTo(radius * 0.3, radius);
				context.lineTo(-radius * 0.3, radius);
				context.lineTo(-radius * 0.3, radius * 0.3);
				context.lineTo(-radius, radius * 0.3);
				context.lineTo(-radius, -radius * 0.3);
				context.lineTo(-radius * 0.3, -radius * 0.3);
				context.closePath();
			} else if (shape === 'paw') {
				context.arc(-radius * 0.48, -radius * 0.38, radius * 0.2, 0, Math.PI * 2);
				context.arc(radius * 0.48, -radius * 0.38, radius * 0.2, 0, Math.PI * 2);
				context.arc(-radius * 0.82, radius * 0.02, radius * 0.17, 0, Math.PI * 2);
				context.arc(radius * 0.82, radius * 0.02, radius * 0.17, 0, Math.PI * 2);
				context.moveTo(0, radius * 0.22);
				context.bezierCurveTo(-radius * 0.62, radius * 0.22, -radius * 0.7, radius, -radius * 0.2, radius * 0.78);
				context.lineTo(0, radius * 0.68);
				context.lineTo(radius * 0.2, radius * 0.78);
				context.bezierCurveTo(radius * 0.7, radius, radius * 0.62, radius * 0.22, 0, radius * 0.22);
				context.closePath();
			} else if (shape === 'sun') {
				for (let ray = 0; ray < 16; ray += 1) {
					const angle = ray * Math.PI / 8 - Math.PI / 2;
					const reach = radius * (ray % 2 === 0 ? 1 : 0.68);
					const px = Math.cos(angle) * reach;
					const py = Math.sin(angle) * reach;
					if (ray === 0) context.moveTo(px, py);
					else context.lineTo(px, py);
				}
				context.closePath();
			}
			context.fill();
		} else if (shape === 'diamond') {
			// Half-diagonal r*sqrt(2): exactly the size x size square rotated 45
			// degrees, so the diamond matches the square tip's footprint and the
			// pointer overlay's `rotate(45deg)` box stays pixel-accurate.
			const reach = radius * Math.SQRT2;
			const horizontalReach = reach * roundness;
			if (rotation || roundness < 1) {
				context.translate(x, y);
				if (rotation) context.rotate(rotation);
				context.beginPath();
				context.moveTo(0, -reach);
				context.lineTo(horizontalReach, 0);
				context.lineTo(0, reach);
				context.lineTo(-horizontalReach, 0);
			} else {
				context.beginPath();
				context.moveTo(x, y - reach);
				context.lineTo(x + reach, y);
				context.lineTo(x, y + reach);
				context.lineTo(x - reach, y);
			}
			context.closePath();
			context.fill();
		} else if (shape === 'ellipse') {
			if (rotation) context.translate(x, y);
			if (rotation) context.rotate(rotation);
			if (supportsEllipse) {
				context.beginPath();
				context.ellipse(rotation ? 0 : x, rotation ? 0 : y,
					radius * roundness, radius * 0.55, 0, 0, Math.PI * 2);
				context.fill();
			} else {
				context.fillRect(x - radius * roundness, y - radius * 0.55,
					radius * 2 * roundness, radius * 1.1);
			}
		} else if (shape === 'line') {
			if (rotation) {
				context.translate(x, y);
				context.rotate(rotation);
				context.fillRect(-radius * roundness, -radius * 0.12,
					radius * 2 * roundness, radius * 0.24);
			} else {
				context.fillRect(x - radius * roundness, y - radius * 0.12,
					radius * 2 * roundness, radius * 0.24);
			}
		} else {
			const elliptical = (roundness < 1 || rotation) && supportsEllipse;
			context.beginPath();
			if (elliptical) {
				context.ellipse(x, y, radius * roundness, radius, rotation, 0, Math.PI * 2);
			} else {
				if (stampHardness < 1 && typeof context.createRadialGradient === 'function') {
					const gradient = context.createRadialGradient(x, y, radius * stampHardness, x, y, radius);
					gradient.addColorStop(0, stampColor);
					gradient.addColorStop(Math.max(0.001, stampHardness), stampColor);
					gradient.addColorStop(1, transparentColor(stampColor));
					context.fillStyle = gradient;
				}
				context.arc(x, y, radius, 0, Math.PI * 2);
			}
			context.fill();
		}
		context.restore();
	};

	const drawTo = (point, stampAlpha = alpha, sizeMultiplier = 1) => {
		if (!previous) {
			stamp(point, stampAlpha, sizeMultiplier);
			previous = { x: point.x, y: point.y };
			return;
		}
		const dx = point.x - previous.x;
		const dy = point.y - previous.y;
		const length = Math.hypot(dx, dy);
		if (!length) return;
		// W4-04: smeared brush stroke - draw a continuous line between stamps
		if (smear > 0) {
			context.save();
			context.beginPath();
			context.moveTo(previous.x, previous.y);
			context.lineTo(point.x, point.y);
			context.lineWidth = Math.max(1, size * smear * sizeMultiplier);
			context.lineCap = 'round';
			context.lineJoin = 'round';
			context.strokeStyle = resolveColor();
			context.globalAlpha = clamp01(stampAlpha * flow);
			if (blendMode !== 'source-over') context.globalCompositeOperation = blendMode;
			context.stroke();
			context.restore();
		}
		let travelled = spacing - distanceRemainder;
		while (travelled <= length) {
			const ratio = travelled / length;
			stamp({ x: previous.x + dx * ratio, y: previous.y + dy * ratio }, stampAlpha, sizeMultiplier);
			travelled += spacing;
		}
		distanceRemainder = (distanceRemainder + length) % spacing;
		previous = { x: point.x, y: point.y };
	};

	return Object.freeze({ drawTo });
};
