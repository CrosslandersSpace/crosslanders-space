/**
 * Every way to something drawn in 3D starts by itself or after one press, and then something stands in the picture.
 * The tests of the pages see only what the server sends, and not whether the script begins.
 * Runs only with TEST_BROWSER, because it needs the build and Chrome or Edge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
const q = (what: string) => `document.querySelector(${JSON.stringify(what)})`;
/** The thing of the sample as something that a person wears: the figure is the invented one of the sample. */
const GARMENT = `(() => {
	const real = fetch;
	window.fetch = async (...asked) => {
		const answer = await real(...asked);
		if (!/\\/en\\/models\\/2$/.test(answer.url)) return answer;
		const { person } = await (await real('/en/models')).json();
		const torso = person.fills.find((f) => f.covers.includes('torso'));
		return new Response(JSON.stringify({ ...(await answer.json()), person, models: [{ ...torso, places: [], pattern: [], differs: [], withHat: null, form: { stage: null, rarity: null } }] }));
	};
})()`;

/** A machine with a graphics card, or without one, whatever this one has. */
const card = (there: boolean) => `(() => {
	const real = HTMLCanvasElement.prototype.getContext;
	HTMLCanvasElement.prototype.getContext = function (kind, { failIfMajorPerformanceCaveat, ...how } = {}) {
		return failIfMajorPerformanceCaveat && !${there} ? null : real.call(this, kind, how);
	};
})()`;

describe.runIf(process.env.TEST_BROWSER)('what is drawn in 3D starts', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);
	const press = async (tab: Tab, what: string) => {
		await tab.until(`${q(what)}?.checkVisibility() ?? false`);
		const [x, y] = await tab.run<[number, number]>(`((e) => { e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getClientRects()[0]; return [r.x + r.width / 2, r.y + r.height / 2]; })(${q(what)})`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	};
	/** How much of the picture is not what stands in its corner. */
	const drawn = async (tab: Tab, canvas: string) => {
		const clip = await tab.run<object>(`((c) => { c.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const { x, y, width, height } = c.getBoundingClientRect(); return { x: x + scrollX, y: y + scrollY, width: Math.floor(width), height: Math.floor(height), scale: 1 }; })(${q(canvas)})`);
		const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip });
		return tab.run<number>(`(async () => {
			const picture = await createImageBitmap(new Blob([Uint8Array.from(atob('${data as string}'), (c) => c.charCodeAt(0))]));
			const place = new OffscreenCanvas(picture.width, picture.height).getContext('2d');
			place.drawImage(picture, 0, 0);
			const { data } = place.getImageData(0, 0, picture.width, picture.height);
			const at = (picture.width >> 1) * 4 + picture.width * 4 * 2;
			let other = 0;
			for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i] - data[at]) + Math.abs(data[i + 1] - data[at + 1]) + Math.abs(data[i + 2] - data[at + 2]) > 60) other++;
			return other / (data.length / 4);
		})()`);
	};

	it.each<[string, string, string, string | null, string | null]>([
		['the outfits, by their address', '/en/items/studio?for=outfit', '[data-fashion]', null, null],
		['the outfits, by the link on the page of the boards', '/en/items/studio?for=boards', '[data-fashion]', 'main a[href$="?for=outfit"]', null],
		['one piece of clothing', '/en/items/2', '[data-model]', null, GARMENT],
		['one piece of furniture', '/en/items/2', '[data-model]', null, null],
		['one piece of furniture, by a tile of the list', '/en/items', '[data-model]', `[data-pane='list'] .results > li > a[href^="/en/items/2"]`, null]
	])('%s', { timeout: PATIENCE }, async (_, path, place, link, change) => {
		for (const [width, height] of [[1366, 650], [390, 760]] as const) {
			const tab = await browser.tab({ apart: true });
			await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
			await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
			if (change) await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: change });
			await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: card(true) });
			await tab.open(site.origin + path);
			if (link) await press(tab, link);
			const canvas = `${place} canvas`;
			await tab.until(`${q(canvas)}?.checkVisibility() && 'shown' in ${q(canvas)}.dataset && 'still' in ${q(canvas)}.dataset`);
			expect(await drawn(tab, canvas), `${width}`).toBeGreaterThan(0.01);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		}
	});

	it('without a graphics card only after a press, because the page would stand still for seconds', { timeout: PATIENCE }, async () => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: card(false) });
		await tab.open(site.origin + '/en/items/2');
		const open = '[data-model] [data-part="open"]';
		await tab.until(`${q(open)}?.checkVisibility() ?? false`);
		expect(await tab.run(`[${q(open)}.disabled, ${q('script[data-viewer-script]')}]`)).toEqual([false, null]);
		await press(tab, open);
		await tab.until(`'shown' in (${q('[data-model] canvas')}?.dataset ?? {})`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});
});
