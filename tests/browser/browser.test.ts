/** What the browser of the tests reports, and what it leaves out. Runs only with TEST_BROWSER, because it needs Chrome or Edge. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isOwnCopy, openBrowser, ownCopies, WAITS, type Browser } from '../fixtures/browser.ts';

const PATIENCE = 60_000;
const COPY = 'GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels';

describe('a complaint of the browser about its own copy of a picture', () => {
	it('is left out only where the empty page of the same browser had it, word for word', () => {
		const own = ownCopies([`[.WebGL-0x8dc003b2a00]${COPY}`, `[.WebGL-0x8dc003b2a00]${COPY} (last)`, 'Another complaint']);
		expect(isOwnCopy(`[.WebGL-0x41c]${COPY}`, own)).toBe(true);
		expect(isOwnCopy(`[.WebGL-0x41c]${COPY} (last)`, own)).toBe(true);
		for (const text of [`[.WebGL-0x41c]${COPY} of another kind`, COPY.replace('High', 'Medium'), `Before ${COPY}`, 'Another complaint']) expect(isOwnCopy(text, own), text).toBe(false);
		expect(isOwnCopy(`[.WebGL-0x41c]${COPY}`, ownCopies([]))).toBe(false);
	});
});

describe.runIf(process.env.TEST_BROWSER).each([
	['as this machine has it', false],
	['without a graphics card', true]
])('the browser of the tests, %s', (_, software) => {
	let browser: Browser;
	beforeAll(async () => {
		browser = await openBrowser({ software });
	}, PATIENCE);
	afterAll(() => browser?.close(), PATIENCE);

	/** `read`: what is done after each of some pictures. */
	const draw = (canvas: string, kind: string, read: string) => `const gl = ${canvas}.getContext('${kind}');
		const next = () => new Promise((done) => setTimeout(done, 20));
		for (let i = 0; i < 3; i++) { gl.clearColor(0, i / 3, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); ${read}; await next(); }`;
	const WAITING = 'gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))';
	const BUFFER = 'gl.bindBuffer(gl.PIXEL_PACK_BUFFER, gl.createBuffer()); gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0)';
	const complaints = async (work: string) => {
		const tab = await browser.tab({ apart: true });
		await tab.open('data:text/html,<body></body>');
		await tab.run(`(async () => { ${work} })()`);
		await new Promise((done) => setTimeout(done, 300));
		await tab.close();
		return tab.complaints;
	};
	const SHOWN = `document.body.appendChild(document.createElement('canvas'))`;

	it.each(['webgl', 'webgl2'])('reports each time that a page waits for its graphics: %s', { timeout: PATIENCE }, async (kind) => {
		const found = await complaints(draw(SHOWN, kind, WAITING));
		expect(found.filter((text) => text.startsWith(WAITS))).toHaveLength(3);
	});
	it('reports it for a worker too', { timeout: PATIENCE }, async () => {
		const inside = `(async () => { ${draw('new OffscreenCanvas(9, 9)', 'webgl2', WAITING)} postMessage(0); })()`;
		const found = await complaints(`await new Promise((done, fail) => Object.assign(new Worker('data:text/javascript,' + encodeURIComponent(${JSON.stringify(inside)})), { onmessage: done, onerror: fail }));`);
		expect(found.filter((text) => text.startsWith(WAITS))).toHaveLength(3);
	});
	it('says nothing of a page that only draws, or reads without waiting', { timeout: PATIENCE }, async () => {
		expect(await complaints(draw(SHOWN, 'webgl2', ''))).toEqual([]);
		expect(await complaints(draw(SHOWN, 'webgl2', BUFFER))).toEqual([]);
	});
	it('still reports everything else', { timeout: PATIENCE }, async () => {
		expect(await complaints(`await fetch('http://localhost:1/').catch(() => {});`)).not.toEqual([]);
	});
});
