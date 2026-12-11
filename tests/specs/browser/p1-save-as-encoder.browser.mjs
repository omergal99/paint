import assert from 'node:assert/strict';
import { browserTest, clickVisible, paint } from './p1-browser-context.mjs';

browserTest({
	id: 'p1-save-as-encoder',
	name: 'Save As PNG and JPEG use asynchronous OffscreenCanvas encoding',
	category: 'e2e-feature',
	device: 'Desktop',
	viewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
}, async ({ browser: session, step }) => {
	await paint.open({
		width: 1280,
		height: 800,
		deviceScaleFactor: 1,
		query: '?debugFreeze=1',
	});
	await session.waitForFunction('document.querySelector("#paint-canvas")?.width > 0');
	await session.evaluate(`window.__paintTestWrites = [];
		document.addEventListener('click', (event) => {
			const link = event.target.closest?.('a[download]');
			if (!link) return;
			event.preventDefault();
		}, true);`);
	await session.evaluate(`window.showSaveFilePicker = async () => ({
		name: 'headed-test.png',
		createWritable: async () => ({
			write: async (blob) => window.__paintTestWrites.push({ type: blob.type, size: blob.size }),
			close: async () => {},
		}),
	})`);

	const exportFormat = async (format) => {
		const previousResponses = await session.evaluate(`window.paintDiagnostics.getEntries()
			.filter((entry) => entry.category === 'canvas' && entry.event === 'offscreen-encoding-complete').length`);
		await step(`${format} open File actions`, () => clickVisible('#btn-file-more'));
		await step(`${format} open Save As submenu`, () => clickVisible('#btn-save'));
		await step(`${format} select export format`, () => clickVisible(`.save-menu [data-export-format="${format}"]`));
		await step(`${format} wait for async encoder`, () => session.waitForFunction(`window.paintDiagnostics?.getEntries()
			.filter((entry) => entry.category === 'canvas' && entry.event === 'offscreen-encoding-complete').length > ${previousResponses}`));
		const entries = await session.evaluate('window.paintDiagnostics.getEntries()');
		const response = entries.filter((entry) => (
			entry.category === 'canvas' && entry.event === 'offscreen-encoding-complete'
		)).at(-1);
		assert.ok(response?.detail.blobSize > 0, `${format} encoder returns a non-empty image`);
		assert.equal(response.detail.type, format === 'jpeg' ? 'image/jpeg' : 'image/png');
		assert.ok(entries.some((entry) => (
			entry.category === 'canvas'
			&& entry.event === 'offscreen-encoding-start'
			&& entry.detail.operationId === response.detail.operationId
		)), `${format} encoding starts asynchronously`);
		assert.ok(!entries.some((entry) => (
			entry.category === 'canvas'
			&& entry.event === 'worker-request-dispatched'
			&& entry.detail.operationId === response.detail.operationId
		)), `${format} avoids the blocking ImageBitmap worker transfer`);
		if (format === 'jpeg') {
			const exportStart = entries.find((entry) => (
				entry.category === 'export'
				&& entry.event === 'save-as-start'
				&& entry.detail.format === 'jpeg'
			));
			assert.ok(entries.some((entry) => (
				entry.category === 'export'
				&& entry.event === 'download-click'
				&& entry.detail.operationId === exportStart?.detail.operationId
			)));
		} else {
			assert.ok(await session.evaluate('window.__paintTestWrites.some((item) => item.type === "image/png" && item.size > 0)'));
		}
	};

	await step('JPEG is composed and encoded asynchronously', () => exportFormat('jpeg'));
	await step('Toast removal leaves the app responsive', async () => {
		await session.evaluate('new Promise((resolve) => setTimeout(resolve, 3500))');
		assert.equal(await session.evaluate('document.querySelector("#paint-canvas")?.width > 0'), true);
	});
	await step('PNG is encoded asynchronously', () => exportFormat('png'));
});