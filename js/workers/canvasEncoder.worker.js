const encode = async ({ bitmap, type, quality, backgroundColor }) => {
	const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
	const context = canvas.getContext('2d');
	if (backgroundColor) {
		context.fillStyle = backgroundColor;
		context.fillRect(0, 0, canvas.width, canvas.height);
	}
	context.drawImage(bitmap, 0, 0);
	bitmap.close?.();
	return canvas.convertToBlob({ type, quality });
};

self.onmessage = async (event) => {
	const { requestId, bitmap, type, quality, backgroundColor } = event.data;
	postMessage({ requestId, phase: 'received' });
	try {
		const blob = await encode({ bitmap, type, quality, backgroundColor });
		postMessage({ requestId, phase: 'response', ok: true, blob });
	} catch (error) {
		bitmap?.close?.();
		postMessage({ requestId, phase: 'response', ok: false, error: String(error?.message || error) });
	}
};
