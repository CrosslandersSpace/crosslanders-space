/**
 * The place for outfits in a real browser, on the site as it is built with the sample data (`npm run build`). That the
 * things of the sample are clothes is said only here. Runs only with TEST_BROWSER, because it needs that build and
 * Chrome or Edge.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { lightOn, lit, OWN } from '../../src/viewer/light.ts';
import { GRADES, seasonAt } from '../../src/lib/season.ts';
import { fashionEn as f } from '../../src/lib/messages-fashion.ts';
import { readLook } from '../../src/lib/models/scene.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { brightest, look } from '../fixtures/drawn.ts';
import { openPreview } from '../fixtures/preview.ts';
import { strip } from '../../src/lib/models/make.ts';

const PATIENCE = 120_000;
const PLACE = `document.querySelector('[data-fashion]')`;
const part = (name: string) => `${PLACE}.querySelector('[data-part="${name}"]')`;
const thing = (id: string) => `${part('things')}.querySelector('[data-id="${id}"]')`;
/** 1 is for the trunk, 2 for trunk and legs, 3 has no model. The first category is a part of an outfit and has all three. */
const CLOTHES = `(() => {
	const real = fetch;
	window.fetch = async (...asked) => {
		const answer = await real(...asked);
		const path = new URL(answer.url).pathname;
		if (path !== '/en/models' && path !== '/en/names') return answer;
		const data = await answer.json();
		if (path === '/en/names') {
			data.categories[0] = { kind: 'clothing_part', name: 'Tops' };
			for (const c of data.categories.slice(1)) if (c.kind === 'clothing_part') c.kind = 'clothing_style';
			data.names.item.push(['3', [], 'Sample Scarf']);
			data.names.item = data.names.item.map(([id, own, ...rest]) => [id, ['1', '2', '3'].includes(id) ? [0] : own.filter((c) => c !== 0), ...rest]);
			return new Response(JSON.stringify(data));
		}
		const [torso, legs] = ['torso', 'legs'].map((name) => data.person.fills.find((p) => p.covers.includes(name)));
		const places = [{ place: 'item', material: 0, dyes: [] }];
		data.models = { 1: { ...legs, places, skin: null, covers: torso.covers }, 2: { ...torso, places, skin: null, covers: ['torso', 'legs'] } };
		return new Response(JSON.stringify(data));
	};
})()`;
const NO_WEBGL = `(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...more) { return kind.startsWith('webgl') ? null : real.call(this, kind, ...more); }; })()`;

describe.runIf(process.env.TEST_BROWSER)('I04V: the place for outfits', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	const tabs: Tab[] = [];
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);
	afterEach(async () => {
		for (const tab of tabs.splice(0)) {
			expect(tab.complaints).toEqual([]);
			// What is worn is in no request but those for the models themselves.
			for (const { url, method } of tab.sent.filter((s) => !/^(data|blob):/.test(s.url))) {
				expect(method).toBe('GET');
				expect(url.slice(site.origin.length)).toMatch(/^\/(?:en|ja|de|fr|pl|pt-BR)\/(items\/studio\?for=outfit|names|pieces|models)$|^\/_app\/immutable\/[\w./-]+$|^\/assets\/[0-9a-f]{2}\/[0-9a-f]{64}\.(glb|png)$|^\/favicon\.ico$/);
			}
			await tab.close();
		}
	}, PATIENCE);
	const visit = async ({ hash = '', scripts = [] as string[], size = [390, 844], locale = 'en' } = {}) => {
		const tab = await browser.tab({ apart: true });
		tabs.push(tab);
		await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
		await tab.send('Emulation.setDeviceMetricsOverride', { width: size[0]!, height: size[1]!, deviceScaleFactor: 1, mobile: false });
		for (const source of [CLOTHES, ...scripts]) await tab.send('Page.addScriptToEvaluateOnNewDocument', { source });
		await tab.open(`${site.origin}/${locale}/items/studio?for=outfit${hash}`);
		await tab.until(`!${part('tray')}.hidden`);
		return tab;
	};
	const wearing = (tab: Tab, ...ids: string[]) => tab.until(`${PLACE}.dataset.look?.split('~')[0].replace(/\\.0(:item\\.\\d+)?/g, '') === '${ids.join('_')}'`);
	const press = (tab: Tab, what: string) => tab.run(`${what}.click()`);

	it('has the figure at once, puts things on, takes off what is in the way, and takes a step back', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await tab.until(`'shown' in ${PLACE}.querySelector('canvas').dataset`);
		await press(tab, thing('1'));
		await wearing(tab, '1');
		expect(await tab.run(`${part('chosen')}.querySelector('.links a').getAttribute('href')`)).toBe('/en/items/1');
		await press(tab, thing('2'));
		await wearing(tab, '2');
		await tab.until(`${part('status')}.textContent.startsWith(${JSON.stringify(f.instead(''))})`);
		expect(await tab.run(`[...${part('things')}.querySelectorAll('[data-id]')].map((b) => [b.dataset.id, b.ariaPressed].join())`)).toEqual(expect.arrayContaining(['1,false', '2,true', '3,false']));
		await press(tab, part('undo'));
		await wearing(tab, '1');
		// Pressed again after it was chosen, it comes off.
		await press(tab, thing('1'));
		await press(tab, thing('1'));
		await tab.until(`${PLACE}.dataset.look.startsWith('~') || ${thing('1')}.ariaPressed === 'false'`);
	});

	it.each([[1366, 650], [1366, 768], [1920, 960]])('is all in one window of %i by %i, and the line of the site covers nothing of it', { timeout: PATIENCE }, async (...size) => {
		const tab = await visit({ size });
		await tab.until(`'shown' in ${PLACE}.querySelector('canvas').dataset`);
		expect(await tab.run(`[document.documentElement.scrollHeight <= innerHeight, document.documentElement.clientWidth]`)).toEqual([true, size[0]]);
		await tab.run(`${part('status')}.textContent = 'x'`);
		expect(await tab.run(`((foot) => [...${PLACE}.querySelectorAll('button, [data-part="status"], h1, input')].filter((e) => e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.right > foot.left && r.left < foot.right && r.bottom > foot.top && r.top < foot.bottom; }).map((e) => e.outerHTML))(document.querySelector('.shell > footer').getBoundingClientRect())`)).toEqual([]);
	});

	it('saves an outfit, and saves changes into the same one', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await press(tab, thing('1'));
		await press(tab, part('save-open'));
		await tab.run(`(() => { ${part('name')}.value = 'Walk'; ${part('save-new')}.requestSubmit(); })()`);
		await tab.until(`${part('saved')}.textContent === ${JSON.stringify(f.saved('Walk'))}`);
		await tab.run(`${part('saving')}.close()`);
		await press(tab, thing('2'));
		await press(tab, part('save-open'));
		expect(await tab.run(`${part('save-again')}.textContent`)).toBe(f.saveAgain('Walk'));
		await press(tab, part('save-again'));
		await tab.until(`${part('saved')}.textContent === ${JSON.stringify(f.saved('Walk'))}`);
		expect(await tab.run(`[...${part('mine')}.querySelectorAll('button')].map((b) => b.textContent)`)).toEqual([`Walk (${f.things(1)})`]);
	});

	it('has an address that opens the same', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await tab.until(`'shown' in ${PLACE}.querySelector('canvas').dataset`);
		await press(tab, thing('2'));
		await wearing(tab, '2');
		await tab.run(`(() => { const s = ${PLACE}.querySelector('[data-place=pose]'); s.value = 'walk'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
		await tab.until(`${PLACE}.dataset.look.includes('~walk')`);
		await press(tab, part('share'));
		const address = new URL(await tab.run<string>(`${part('address')}.value`));
		expect([address.pathname, address.search]).toEqual(['/en/items/studio', '?for=outfit']);
		expect(readLook(address.hash.slice('#look='.length))).toMatchObject({ things: [{ id: '2' }], person: { pose: 'walk' } });
		const guest = await visit({ hash: address.hash });
		await wearing(guest, '2');
		expect(await guest.run(`${PLACE}.querySelector('[data-place=pose]').value`)).toBe('walk');
	});

	it('shows what glows, by day and in the dark, until a plain dye is put on', { timeout: PATIENCE }, async () => {
		const canvas = `${PLACE}.querySelector('canvas')`;
		const path = `data:image/png;base64,${Buffer.from(strip([[90, 120, 60]])).toString('base64')}`;
		const DYES = `(() => { const real = fetch; window.fetch = async (...asked) => {
			const answer = await real(...asked);
			if (new URL(answer.url || location).pathname !== '/en/models' && !String(asked[0].url ?? asked[0]).endsWith('/en/models')) return answer;
			return new Response(JSON.stringify({ ...(await answer.json()), dyes: { 7: { path: '${path}', pattern: null, accent: false, glow: { slots: [0], times: 4 } }, 8: { path: '${path}#', pattern: null, accent: false } } }));
		}; })()`;
		// 2 is what lies on the trunk.
		const seen = async (dye: string) => {
			const tab = await visit({ hash: `#look=2.0:item.${dye}~20,4,0.94~stand`, scripts: [DYES] });
			await tab.until(`'shown' in ${canvas}.dataset`);
			const chest = async () => brightest(await look(tab, canvas), [0.47, 0.53], [0.4, 0.45]);
			const day = await chest();
			await tab.run(`(delete ${canvas}.dataset.still, ${part('dark')}.click())`);
			await tab.run('new Promise((done) => setTimeout(done, 400))');
			expect(await tab.run(`[${part('dark')}.ariaPressed, ${canvas}.hasAttribute('data-dark')]`)).toEqual(['true', true]);
			return { day, dark: await chest() };
		};
		const [glowing, plain] = [await seen('7'), await seen('8')];
		expect(glowing.day).toBeGreaterThan(plain.day + 15);
		expect(glowing.dark).toBeGreaterThan(plain.day * 0.7);
		// In the light of the moon, as the numbers say.
		const mean = (light: ReturnType<typeof lightOn>, night: boolean) => lit([90 / 255, 120 / 255, 60 / 255], light, GRADES[seasonAt(Date.now())], night).reduce((sum, c) => sum + (c * 255) / 3, 0);
		expect(mean(lightOn({ night: true, own: OWN }), true)).toBeLessThan(mean(lightOn({ own: OWN }), false) * 0.9);
		expect(Math.abs(plain.dark - mean(lightOn({ night: true, own: OWN }), true))).toBeLessThan(12);
	});

	it('has the other side in the mirror, which costs nothing while one turns, and turns there with the mouse', { timeout: PATIENCE }, async () => {
		/** How often something is copied into the mirror. */
		const COUNT = `(() => { const real = CanvasRenderingContext2D.prototype.drawImage; window.copied = 0; CanvasRenderingContext2D.prototype.drawImage = function (...all) { if (this.canvas.closest?.('[data-part=mirror]')) window.copied++; return real.apply(this, all); }; })()`;
		const tab = await visit({ hash: '#look=2.0~20,4,0.94~stand', scripts: [COUNT] });
		const canvas = `${PLACE}.querySelector('canvas')`;
		const [mirror, copied] = [part('mirror'), () => tab.run<number>('copied')];
		const still = () => tab.until(`'still' in ${canvas}.dataset`);
		const turn = () => tab.run<number>(`Number(${PLACE}.dataset.look.split('~')[1].split(',')[0])`);
		await still();
		const box = await tab.run<{ x: number; y: number; width: number; height: number }>(`${mirror}.getBoundingClientRect().toJSON()`);
		expect(await tab.run(`getComputedStyle(${mirror}).visibility`)).toBe('visible');
		// Somebody stands in it, with room around. Its body ends just in the middle.
		const [middle, corner] = await tab.run<[number, number]>(`((c) => { const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height); const at = (x, y) => data[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3]; return [at(c.width / 2, c.height * 0.45), at(2, 2)]; })(${mirror}.querySelector('canvas'))`);
		expect(middle).toBeGreaterThan(200);
		expect(corner).toBe(0);
		const first = await copied();
		for (let i = 0; i < 4; i++) {
			await press(tab, `${PLACE}.querySelector('[data-step=left]')`);
			await still();
		}
		expect([await turn(), await copied()]).toEqual([320, first]);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x: box.x + box.width / 2, y: box.y + box.height / 2, button: 'left', clickCount: 1 });
		await tab.until(`copied === ${first + 1}`);
		expect(await turn()).toBe(200);
		await still();
		// Other clothes are in it too.
		await press(tab, `document.getElementById('part-0')`);
		await press(tab, thing('1'));
		await wearing(tab, '1');
		await tab.until(`copied === ${first + 2}`);
	});

	it('goes on without WebGL, with the same choices', { timeout: PATIENCE }, async () => {
		const tab = await visit({ scripts: [NO_WEBGL] });
		await tab.until(`${part('status')}.textContent !== ${JSON.stringify(f.loading)} && ${part('stage')}.hidden`);
		await press(tab, thing('1'));
		expect(await tab.run(`[${thing('1')}.ariaPressed, ${part('undo')}.disabled, ${part('flat')}.childNodes.length]`)).toEqual(['true', false, 1]);
		await press(tab, thing('3'));
		expect(await tab.run(`${part('flat')}.childNodes.length`)).toBe(2);
	});

	it('has the chosen part of the row in sight, however short the row is', { timeout: PATIENCE }, async () => {
		const tab = await visit({ size: [320, 568] });
		const row = part('parts');
		await tab.run(`${row}.style.maxWidth = '10rem'`);
		const keys = await tab.run<string[]>(`[...${row}.children].map((b) => b.id)`);
		expect(await tab.run(`${row}.scrollWidth > ${row}.clientWidth`)).toBe(true);
		for (const key of [...keys, ...keys.toReversed()]) {
			await press(tab, `document.getElementById('${key}')`);
			expect(await tab.run(`((own, all) => own.left >= all.left - 1 && (own.right <= all.right + 1 || own.width > all.width - 40))(document.getElementById('${key}').getBoundingClientRect(), ${row}.getBoundingClientRect())`), key).toBe(true);
		}
	});

	it.each([[320, 568], [390, 844], [844, 390], [1280, 800]])('fits on %i × %i, with parts that a finger can hit', { timeout: PATIENCE }, async (width, height) => {
		const tab = await visit({ size: [width, height] });
		await press(tab, thing('1'));
		expect(await tab.run('document.documentElement.scrollWidth <= document.documentElement.clientWidth')).toBe(true);
		expect(await tab.run(`[...${PLACE}.querySelectorAll('button, select, summary, input')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML.slice(0, 80))`)).toEqual([]);
		const [seen, tray] = await tab.run<{ width: number; height: number }[]>(`[${PLACE}.querySelector('.view'), ${part('tray')}].map((e) => e.getBoundingClientRect().toJSON())`);
		expect(seen!.width * seen!.height).toBeGreaterThan(tray!.width * tray!.height);
	});

	it.each(['en', 'ja', 'de', 'fr', 'pl', 'pt-BR'].flatMap((locale) => [[320, 568], [360, 740], [390, 844], [844, 390], [900, 600], [1000, 700], [1200, 800], [1265, 800], [1280, 800]].map(([width, height]) => [locale, width!, height!] as const)))('has nothing over its controls: %s, %i × %i', { timeout: PATIENCE }, async (locale, width, height) => {
		const tab = await visit({ locale, size: [width, height] });
		await tab.until(`'shown' in ${PLACE}.querySelector('canvas').dataset`);
		// Its own, what the header shows, and what is there while the figure is loaded and when it cannot be.
		const over = (state: string) => tab.run(`${part('open')}.hidden = false, ${state}, ((all) => all.flatMap((a, i) => all.slice(i + 1).filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5).map((b) => [a.text, b.text])))(
			[...${PLACE}.querySelectorAll('.view button, .tools button, h1, [data-part=open], [data-part=status]'), ...document.querySelectorAll('.shell > header :is(.site, summary, form, p, .records-link), .shell > footer')]
				.filter((e) => e.checkVisibility() && e.closest('details:not([open]) > :not(summary)') === null)
				.map((e) => { const { left, right, top, bottom } = e.getBoundingClientRect(); return { left, right, top, bottom, text: e.textContent.trim() }; }))`);
		expect(await over(`${part('status')}.textContent = ${JSON.stringify(f.loading)}`)).toEqual([]);
		expect(await over(`${part('stage')}.hidden = true, ${part('status')}.textContent = ${JSON.stringify(f.noFigure)}`)).toEqual([]);
	});
});
