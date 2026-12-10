// Shared text measurement and rendering primitives.
// TextTool owns the live DOM editor; TextLayerService owns the committed layer.

export const TEXT_EDITOR_LAYOUT = Object.freeze({
	topOffsetPercent: -70,
	canvasTextOffsetPercent: -50,
	lineHeightPercent: 1.2,
});

export const getTextLineHeight = (fontSize) => Number(fontSize) * TEXT_EDITOR_LAYOUT.lineHeightPercent;

export const getTextObjectXFromAnchor = ({ anchorX = 0, width = 0, direction = 'ltr' } = {}) => (
	Number(anchorX) - (direction === 'rtl' ? Math.max(0, Number(width) || 0) + 1 : 0)
);

export const getCanvasTextOffset = (fontSize) => (
	Number(fontSize) * TEXT_EDITOR_LAYOUT.canvasTextOffsetPercent / 100
);

export const getTextStyleSet = (styles = []) => {
	if (styles instanceof Set) return new Set(styles);
	return new Set(Array.isArray(styles) ? styles : styles ? [styles] : []);
};

const mergeTextStyles = (baseStyles, range = {}) => {
	const styles = new Set([...baseStyles, ...(range.styles || [])]);
	(range.removeStyles || []).forEach((style) => styles.delete(style));
	return [...styles];
};

const buildTextLineSegments = ({ line, lineStart, baseStyles, ranges }) => {
	const segments = [{ start: 0, end: line.length, styles: [...baseStyles] }];
	ranges.forEach((range) => {
		const start = Math.max(lineStart, Number(range.start) || 0);
		const end = Math.min(lineStart + line.length, Number(range.end) || 0);
		if (end <= start) return;
		const localStart = start - lineStart;
		const localEnd = end - lineStart;
		const split = [];
		segments.forEach((segment) => {
			if (localEnd <= segment.start || localStart >= segment.end) {
				split.push(segment);
				return;
			}
			if (segment.start < localStart) split.push({ ...segment, end: localStart });
			split.push({
				start: Math.max(segment.start, localStart),
				end: Math.min(segment.end, localEnd),
				styles: mergeTextStyles(segment.styles, range),
			});
			if (segment.end > localEnd) split.push({ ...segment, start: localEnd });
		});
		segments.splice(0, segments.length, ...split);
	});

	return segments
		.map((segment) => ({ ...segment, text: line.slice(segment.start, segment.end) }))
		.filter((segment) => segment.text.length > 0);
};

export const getTextStrokeWidth = ({ fontSize, strokeWidth, styles = [] } = {}) => {
	const styleSet = getTextStyleSet(styles);
	if (!styleSet.has('outline') && !styleSet.has('black-outline')) return 0;
	const size = Math.max(1, Number(fontSize) || 16);
	const configuredWidth = strokeWidth == null ? Number.NaN : Number(strokeWidth);
	return styleSet.has('black-outline') && Number.isFinite(configuredWidth) && configuredWidth >= 0
		? configuredWidth
		: Math.max(1, size * .06);
};

export const getTextFont = ({ fontSize, fontFamily = 'Segoe UI', styles = [] } = {}) => {
	const styleSet = getTextStyleSet(styles);
	const fontStyle = styleSet.has('italic') ? 'italic' : 'normal';
	const fontWeight = styleSet.has('bold') ? '700' : '400';
	return `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
};

const colorToCss = (color = {}) => {
	const r = Math.max(0, Math.min(255, Number(color.r) || 0));
	const g = Math.max(0, Math.min(255, Number(color.g) || 0));
	const b = Math.max(0, Math.min(255, Number(color.b) || 0));
	return `rgb(${r}, ${g}, ${b})`;
};

export const measureTextObject = ({ context, object } = {}) => {
	if (!context || !object) return { width: 0, height: 0 };
	const fontSize = Math.max(1, Number(object.fontSize) || 16);
	const lines = String(object.text || '').split('\n');
	const baseStyles = getTextStyleSet(object.styles);
	const ranges = Array.isArray(object.styleRanges) ? object.styleRanges : [];
	context.save();
	let width = 0;
	let lineStart = 0;
	lines.forEach((line) => {
		const segments = buildTextLineSegments({ line, lineStart, baseStyles, ranges });
		const lineWidth = segments.reduce((sum, segment) => {
			context.font = getTextFont({
				fontSize,
				fontFamily: object.fontFamily,
				styles: segment.styles,
			});
			return sum + context.measureText(segment.text).width;
		}, 0);
		width = Math.max(width, lineWidth);
		lineStart += line.length + 1;
	});
	context.restore();
	return {
		width,
		height: Math.max(getTextLineHeight(fontSize), lines.length * getTextLineHeight(fontSize)),
	};
};

export const renderTextObject = ({ context, object } = {}) => {
	if (!context || !object || !String(object.text || '')) return false;
	const fontSize = Math.max(1, Number(object.fontSize) || 16);
	const styleSet = getTextStyleSet(object.styles);
	const lineHeight = getTextLineHeight(fontSize);
	const lines = String(object.text).split('\n');
	const ranges = Array.isArray(object.styleRanges) ? object.styleRanges : [];
	const color = colorToCss(object.color);
	const alphaValue = Number(object.color?.a);

	context.save();
	context.globalAlpha = Math.max(0, Math.min(1, Number.isFinite(alphaValue) ? alphaValue : 1));
	context.fillStyle = color;
	context.font = getTextFont({ fontSize, fontFamily: object.fontFamily, styles: object.styles });
	context.strokeStyle = styleSet.has('black-outline')
		? (/^#[\da-f]{6}$/i.test(String(object.strokeColor || '')) ? object.strokeColor : '#000')
		: color;
	const isRightToLeft = object.direction === 'rtl';
	const objectWidth = Math.max(0, Number(object.width) || 0);
	context.direction = isRightToLeft ? 'rtl' : 'ltr';
	context.textAlign = isRightToLeft ? 'right' : 'left';
	context.textBaseline = 'top';
	if (styleSet.has('shadow')) {
		context.shadowColor = 'rgba(0,0,0,.45)';
		context.shadowBlur = Math.max(2, fontSize * .12);
		context.shadowOffsetX = fontSize * .08;
		context.shadowOffsetY = fontSize * .08;
	}
	if (styleSet.has('neon')) {
		context.shadowColor = color;
		context.shadowBlur = Math.max(6, fontSize * .25);
	}
	let lineStart = 0;
	lines.forEach((line, index) => {
		const segments = buildTextLineSegments({ line, lineStart, baseStyles: styleSet, ranges });
		const measuredSegments = segments.map((segment) => {
			context.font = getTextFont({
				fontSize,
				fontFamily: object.fontFamily,
				styles: segment.styles,
			});
			return { ...segment, width: context.measureText(segment.text).width };
		});
		const lineWidth = measuredSegments.reduce((sum, segment) => sum + segment.width, 0);
		const lineX = isRightToLeft
			? Number(object.x) + Math.max(objectWidth, lineWidth) + 1
			: Number(object.x) + 1;
		const lineY = Number(object.y) + index * lineHeight;
		let offset = 0;
		measuredSegments.forEach((segment) => {
			const { text, width: segmentWidth } = segment;
			const segmentStyles = getTextStyleSet(segment.styles);
			context.font = getTextFont({ fontSize, fontFamily: object.fontFamily, styles: segmentStyles });
			const segmentX = isRightToLeft
				? lineX - offset
				: lineX + offset;
			offset += segmentWidth;
			if (segmentStyles.has('outline') || segmentStyles.has('black-outline')) {
				const strokeWidth = getTextStrokeWidth({ fontSize, strokeWidth: object.strokeWidth, styles: segmentStyles });
				if (strokeWidth > 0) {
					context.strokeStyle = segmentStyles.has('black-outline')
						? (/^#[\da-f]{6}$/i.test(String(object.strokeColor || '')) ? object.strokeColor : '#000')
						: color;
					context.lineWidth = strokeWidth;
					context.lineJoin = 'round';
					context.lineCap = 'round';
					context.strokeText(text, segmentX, lineY);
				}
			}
			context.fillText(text, segmentX, lineY);
			if (segmentStyles.has('underline')) {
				context.fillRect(
					isRightToLeft ? segmentX - segmentWidth : segmentX,
					lineY + fontSize * 1.08,
					segmentWidth,
					Math.max(1, fontSize * .06),
				);
			}
		});
		lineStart += line.length + 1;
	});
	context.restore();
	return true;
};
