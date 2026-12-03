const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

const getFixedContainingBlock = (popup) => {
	const view = popup?.ownerDocument?.defaultView;
	const documentElement = popup?.ownerDocument?.documentElement;
	for (let ancestor = popup?.parentElement; ancestor && ancestor !== documentElement; ancestor = ancestor.parentElement) {
		const style = view?.getComputedStyle?.(ancestor);
		if (!style) continue;
		const containment = style.contain || '';
		const willChange = style.willChange || '';
		if (style.transform !== 'none'
			|| style.perspective !== 'none'
			|| style.filter !== 'none'
			|| /\b(paint|layout|strict|content)\b/.test(containment)
			|| /\b(transform|perspective|filter)\b/.test(willChange)) {
			return ancestor.getBoundingClientRect();
		}
	}
	return null;
};

export const positionPopup = ({
	popup,
	width = popup?.getBoundingClientRect?.().width || 0,
	height = popup?.getBoundingClientRect?.().height || 0,
	x,
	y,
	anchor = null,
	parentBounds = null,
	placement = 'below',
	rtl = false,
	viewportWidth = globalThis.innerWidth || 0,
	viewportHeight = globalThis.innerHeight || 0,
	margin = 8,
} = {}) => {
	if (!popup?.style) return null;

	const anchorBounds = typeof anchor?.getBoundingClientRect === 'function'
		? anchor.getBoundingClientRect()
		: anchor;
	let requestedX = Number.isFinite(x) ? x : 0;
	let requestedY = Number.isFinite(y) ? y : 0;
	let direction = placement;

	if (anchorBounds && placement === 'submenu') {
		const canOpenLeft = anchorBounds.left - width - 2 >= margin;
		const canOpenRight = anchorBounds.right + 2 + width <= viewportWidth - margin;
		const openLeft = rtl ? canOpenLeft : !canOpenRight && canOpenLeft;
		requestedX = openLeft ? anchorBounds.left - width - 2 : anchorBounds.right + 2;
		requestedY = parentBounds?.top
			? Math.max(parentBounds.top, anchorBounds.top)
			: anchorBounds.top;
		direction = openLeft ? 'left' : 'right';
	} else if (anchorBounds) {
		const openAbove = viewportHeight - anchorBounds.bottom < height + margin
			&& anchorBounds.top >= height + margin;
		requestedX = rtl ? anchorBounds.right - width : anchorBounds.left;
		requestedY = openAbove ? anchorBounds.top - height - 2 : anchorBounds.bottom + 2;
		direction = openAbove ? 'up' : 'down';
	}

	const left = Math.round(clamp(requestedX, margin, viewportWidth - width - margin));
	const top = Math.round(clamp(requestedY, margin, viewportHeight - height - margin));
	const containingBlock = getFixedContainingBlock(popup);
	const localLeft = containingBlock ? left - containingBlock.left : left;
	const localTop = containingBlock ? top - containingBlock.top : top;
	const localRight = containingBlock
		? containingBlock.right - left - width
		: viewportWidth - left - width;
	popup.style.left = '';
	popup.style.right = '';
	popup.style.left = rtl ? '' : `${Math.round(localLeft)}px`;
	popup.style.right = rtl ? `${Math.round(localRight)}px` : '';
	popup.style.top = `${Math.round(localTop)}px`;
	return { direction, left, top, width, height };
};
