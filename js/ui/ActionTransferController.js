export const createActionTransferController = ({
	documentRef = globalThis.document,
	transferType,
	getSource,
	getTarget,
	onDrop,
	onTargetChange,
	effectAllowed = 'copy',
	dropEffect = 'copy',
} = {}) => {
	if (!documentRef?.addEventListener || !transferType
		|| typeof getSource !== 'function' || typeof getTarget !== 'function'
		|| typeof onDrop !== 'function') {
		throw new TypeError('Action transfer requires a document, transfer type, source, target, and drop handler.');
	}

	const eventController = new AbortController();
	let activeTarget = null;
	let activeSource = null;

	const setActiveTarget = (target, source = activeSource) => {
		if (activeTarget === target) return;
		if (activeTarget) onTargetChange?.(activeTarget, false, source);
		activeTarget = target || null;
		if (activeTarget) onTargetChange?.(activeTarget, true, source);
	};

	const carriesTransferType = (event) => (
		Array.from(event.dataTransfer?.types || []).includes(transferType)
	);

	const handleDragStart = (event) => {
		const source = getSource(event.target, event);
		if (!source?.id || !event.dataTransfer) {
			setActiveTarget(null, activeSource);
			activeSource = null;
			return;
		}
		setActiveTarget(null, activeSource);
		activeSource = source;
		event.dataTransfer.setData(transferType, source.id);
		event.dataTransfer.setData('text/plain', source.id);
		event.dataTransfer.effectAllowed = effectAllowed;
	};

	const handleDragOver = (event) => {
		const target = getTarget(event.target, event);
		if (!target || !carriesTransferType(event)) {
			setActiveTarget(null);
			return;
		}
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = dropEffect;
		setActiveTarget(target, activeSource);
	};

	const handleDrop = (event) => {
		const target = getTarget(event.target, event);
		const id = event.dataTransfer?.getData(transferType);
		if (!target || !id) return;
		event.preventDefault();
		setActiveTarget(null, activeSource);
		onDrop({ id, target, event });
	};

	const handleDragEnd = () => {
		setActiveTarget(null, activeSource);
		activeSource = null;
	};
	documentRef.addEventListener('dragstart', handleDragStart, { signal: eventController.signal });
	documentRef.addEventListener('dragover', handleDragOver, { signal: eventController.signal });
	documentRef.addEventListener('drop', handleDrop, { signal: eventController.signal });
	documentRef.addEventListener('dragend', handleDragEnd, { signal: eventController.signal });

	return Object.freeze({
		destroy() {
			eventController.abort();
			setActiveTarget(null, activeSource);
			activeSource = null;
		},
	});
};
