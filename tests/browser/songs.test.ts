/**
 * The player of songs in a real browser, with the invented tune of the sample data (`npm run build`).
 * Runs only with TEST_BROWSER, because it needs that build and Chrome or Edge.
 */
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { songsEn as m } from '../../src/lib/messages-songs.ts';
import { openBrowser, type Browser, type Tab } from '../fixtures/browser.ts';
import { openPreview } from '../fixtures/preview.ts';

const PATIENCE = 120_000;
/** What one looks at: the model of the thing, and the face of whoever gives it. */
const seen = (address: string) => /\.(glb|png)$/.test(address);
/** On the card of the song itself, or the first of a list. */
const hear = `(document.querySelector('[data-pane=thing] [data-hear]') ?? document.querySelector('[data-hear]'))`;
/** What one sets stands among the details of the card while its own song plays. */
const part = (name: string) => `document.querySelector(':is([data-song], [data-fine]) [data-part="${name}"]')`;
describe.runIf(process.env.TEST_BROWSER)('the player of songs', () => {
	let site: Awaited<ReturnType<typeof openPreview>>;
	let browser: Browser;
	beforeAll(async () => {
		[site, browser] = await Promise.all([openPreview(), openBrowser()]);
	}, PATIENCE);
	afterAll(async () => {
		await browser?.close();
		await site?.close();
	}, PATIENCE);

	const visit = async (path = '/en/items/2', prepare?: (tab: Tab) => Promise<unknown>) => {
		const tab = await browser.tab({ apart: true });
		await prepare?.(tab);
		await tab.open(site.origin + path);
		await tab.until(`${hear} && !${hear}.hidden`);
		return tab;
	};
	const listen = async (tab: Tab) => {
		await tab.run(`${hear}.click()`);
		await tab.until(`'playing' in (document.querySelector('[data-song]')?.dataset ?? {})`);
		await tab.run(`document.querySelector('[data-tab=about]')?.click(); document.querySelector('[data-fine]').open = true`);
	};
	const choose = (tab: Tab, selector: string, value: string, event = 'input') =>
		tab.run(`((e) => { e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('${event}', { bubbles: true })); })(document.querySelector('${selector}'))`);
	const second = async (tab: Tab) => tab.run<number>(`Number(${part('seek')}.value)`);

	it('loads nothing and makes no sound before the reader asks', { timeout: PATIENCE }, async () => {
		const tab = await visit('/en/items/2', (tab) => tab.send('Page.addScriptToEvaluateOnNewDocument', { source: 'const Own = AudioContext; window.made = 0; window.AudioContext = class extends Own { constructor(...a) { super(...a); made++; } };' }));
		expect(tab.sent.filter((r) => /\d\/assets\/|\/songs\/|play-/.test(r.url) && !seen(r.url))).toEqual([]);
		expect(await tab.run('made')).toBe(0);
		await listen(tab);
		expect(await tab.run('made')).toBe(1);
		// The notes and one instrument: the melody alone needs no file of sounds.
		expect(tab.sent.filter((r) => /\/assets\//.test(r.url) && !r.url.includes('/_app/') && !seen(r.url)).map((r) => r.url.split('.').at(-1))).toEqual(['json', 'json']);
		await tab.close();
	});

	it('plays, stops, jumps, and goes back to the beginning at the end', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await listen(tab);
		expect(await tab.run(`[${part('play')}.textContent, ${hear}.dataset.playing]`)).toEqual([m.pause, 'true']);
		await tab.run(`${hear}.focus()`);
		await tab.until(`Number(${part('seek')}.value) > 0.5`);
		await tab.key(' ');
		await tab.until(`${part('play')}.textContent === ${JSON.stringify(m.play)}`);
		const stopped = await second(tab);
		await new Promise((done) => setTimeout(done, 600));
		expect(await second(tab)).toBe(stopped);
		await choose(tab, '[data-part=seek]', '6.5');
		expect(await tab.run(`${part('now')}.textContent`)).toBe('0:06 / 0:07');
		await tab.run(`${part('play')}.click()`);
		await tab.until(`${part('play')}.textContent === ${JSON.stringify(m.play)} && Number(${part('seek')}.value) === 0`);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('has the parts of the song with fitting instruments, and loads their sounds when they are to be heard', { timeout: PATIENCE }, async () => {
		const tab = await visit();
		await listen(tab);
		const rows = `[...document.querySelectorAll('[data-fine] .row')].map((r) => [r.querySelector('[data-name]').textContent, r.querySelector('input').checked, r.querySelector('select').options.length])`;
		expect(await tab.run(rows)).toEqual([[m.part.melody, true, 1], [m.part.bass, false, 1], [m.part.rhythm, false, 1]]);
		const pressed = `['solo', 'all'].map((p) => document.querySelector('[data-fine] [data-part=' + p + ']').getAttribute('aria-pressed'))`;
		expect(await tab.run(pressed)).toEqual(['true', 'false']);
		await tab.run(`${part('all')}.click()`);
		expect(await tab.run(pressed)).toEqual(['false', 'true']);
		await tab.until(`[...document.querySelectorAll('[data-fine] .row [role=status]')].every((s) => s.textContent === '')`);
		expect(tab.sent.filter((r) => r.url.endsWith('.m4a'))).toHaveLength(1);
		for (const [name, value] of [['speed', '150'], ['volume', '40']]) await choose(tab, `[data-part=${name}]`, value!);
		expect(await tab.run(`[${part('rate')}.textContent, ${part('loud')}.textContent]`)).toEqual(['150%', '40%']);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('fits on the smallest phone, with parts that a finger can hit', { timeout: PATIENCE }, async () => {
		const tab = await visit('/ja/items/2');
		await listen(tab);
		expect(await tab.run('document.documentElement.scrollWidth <= document.documentElement.clientWidth')).toBe(true);
		const small = `[...document.querySelectorAll(':is([data-song], [data-fine]) :is(button, select, input[type=range], .row label)')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 43.5).length`;
		expect(await tab.run(small)).toBe(0);
		await tab.close();
	});

	it.each([[1366, 650], [390, 760]])('at %i by %i the card shows play, bar and length at once, scrolls in one place at most, and has speed and parts among its details', { timeout: PATIENCE }, async (width, height) => {
		const tab = await browser.tab({ apart: true });
		await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
		await tab.open(`${site.origin}/ja/items/2`);
		await tab.until(`${hear} && !${hear}.hidden`);
		await tab.run(`${hear}.click()`);
		await tab.until(`document.querySelector('[data-song]')?.dataset.playing === 'true'`);
		const seen = (selector: string) => tab.run<boolean>(`((e) => { const r = e?.getBoundingClientRect(); return !!e?.checkVisibility() && r.height > 0 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) !== null && [e.closest('[data-pane]').getBoundingClientRect()].every((b) => r.top >= b.top - 1 && r.bottom <= b.bottom + 1); })(document.querySelector('${selector}'))`);
		expect(await Promise.all(['.tune [data-hear]', '.tune .length', '.tune [data-part=seek]'].map(seen))).toEqual([true, true, true]);
		const scrolling = `[...document.querySelectorAll(':is([data-pane=thing], [data-pane=facts]), :is([data-pane=thing], [data-pane=facts]) *')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).length`;
		expect(await tab.run<number>(scrolling)).toBeLessThanOrEqual(1);
		expect(await tab.run(`${part('speed')}.checkVisibility()`)).toBe(false);
		await tab.run(`document.querySelector('[data-tab=about]').scrollIntoView({ block: 'center' })`);
		const at = await tab.run<{ x: number; y: number }>(`((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 }))(document.querySelector('[data-tab=about]').getBoundingClientRect())`);
		for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
		await tab.until(`${part('speed')}.checkVisibility() && document.querySelector('[data-tab-body=about]').contains(${part('speed')})`);
		expect(await tab.run<number>(scrolling)).toBeLessThanOrEqual(1);
		expect(tab.complaints).toEqual([]);
		await tab.close();
	});

	it('says so when the notes or the sounds do not come, and can try again', { timeout: PATIENCE }, async () => {
		const block = (tab: Tab, urls: string[]) => tab.send('Network.setBlockedURLs', { urls });
		const tab = await visit('/en/items/2', (tab) => block(tab, ['*/assets/*']));
		await tab.run(`${hear}.click()`);
		await tab.until(`${part('status')}?.textContent === ${JSON.stringify(m.failed)}`);
		await block(tab, ['*.m4a']);
		await listen(tab);
		await tab.run(`${part('all')}.click()`);
		await tab.until(`[...document.querySelectorAll('[data-fine] .row [role=status]')].at(-1).textContent === ${JSON.stringify(m.missing)}`);
		await tab.close();
		const page = await (await fetch(`${site.origin}/en/items/2`)).text();
		expect(page).toContain(m.off);
	});

	describe('in the list', () => {
		const LIST = '/en/items?songs=all';
		const all = async (tab: Tab, path = LIST) => {
			await tab.open(site.origin + path);
			await tab.until(`${hear} && !${hear}.hidden`);
		};
		it('one press plays a song, another stops it, and nothing is loaded before', { timeout: PATIENCE }, async () => {
			const tab = await browser.tab({ apart: true });
			await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: 'const Own = AudioContext; window.made = []; window.AudioContext = class extends Own { constructor(...a) { super(...a); made.push(this); } };' });
			await all(tab);
			expect(tab.sent.filter((r) => /\d\/assets\/|\/songs\/|play-/.test(r.url) && !seen(r.url))).toEqual([]);
			expect(await tab.run('made.length')).toBe(0);
			await tab.run(`${hear}.focus()`);
			await tab.key('Enter');
			await tab.until(`Number(${part('seek')}?.value) > 0.3`);
			const said = `[${hear}.dataset.playing, ${hear}.getAttribute('aria-label') === ${JSON.stringify(m.pauseSong)}.replace('{song}', ${hear}.dataset.name), document.activeElement === ${hear}]`;
			expect(await tab.run(said)).toEqual(['true', true, true]);
			await tab.key('Enter');
			await tab.until(`${hear}.dataset.playing === 'false'`);
			expect(await tab.run('made.length')).toBe(1);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
		it('another song takes the place of the one that plays, also while that is on its way', { timeout: PATIENCE }, async () => {
			const tab = await browser.tab({ apart: true });
			// The sample has one song: a second row for it.
			await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `const Own = AudioContext; window.made = []; window.AudioContext = class extends Own { constructor(...a) { super(...a); made.push(this); } };
				document.addEventListener('readystatechange', () => { const row = document.querySelector('[data-keys]'); if (document.readyState === 'interactive') { const other = row.cloneNode(true); other.querySelector('[data-hear]').dataset.hear += '?other'; row.after(other); } });` });
			await all(tab);
			const state = `[...document.querySelectorAll('[data-hear]')].map((b) => b.dataset.playing)`;
			await tab.run(`document.querySelectorAll('[data-hear]').forEach((b) => b.click())`);
			await tab.until(`${state}[1] === 'true'`);
			await tab.until(`made.map((c) => c.state).join() === 'closed,running'`);
			expect(await tab.run(state)).toEqual(['false', 'true']);
			await tab.run(`${hear}.click()`);
			await tab.until(`${state}.join() === 'true,false' && made.map((c) => c.state).join() === 'closed,closed,running'`);
			expect(await tab.run(`document.querySelectorAll('[data-song]').length`)).toBe(1);
			expect(tab.complaints).toEqual([]);
			await tab.close();
		});
		it('says so when a song does not come, and a new press tries again', { timeout: PATIENCE }, async () => {
			const tab = await browser.tab({ apart: true });
			await tab.send('Network.setBlockedURLs', { urls: ['*/songs/*'] });
			await all(tab);
			await tab.run(`${hear}.click()`);
			await tab.until(`${part('status')}?.textContent === ${JSON.stringify(m.failed)}`);
			await tab.send('Network.setBlockedURLs', { urls: [] });
			await tab.run(`${hear}.click()`);
			await tab.until(`${hear}.dataset.playing === 'true'`);
			await tab.close();
		});
		it('is narrowed while somebody types, and the address keeps it', { timeout: PATIENCE }, async () => {
			const tab = await browser.tab({ apart: true });
			await all(tab);
			await choose(tab, '[data-songs] [name=q]', 'zzz');
			const seen = `[...document.querySelectorAll('[data-keys]')].filter((r) => r.checkVisibility()).length`;
			expect(await tab.run(`[${seen}, document.querySelector('[data-songs] [data-part=found]').textContent, location.search]`)).toEqual([0, m.nothing, '?songs=all&q=zzz']);
			await choose(tab, '[data-songs] [name=q]', '');
			expect(await tab.run(`[${seen}, location.search]`)).toEqual([1, '?songs=all']);
			await tab.close();
		});
		it.each([320, 390])('fits on a phone of %i px with everything open, with parts that a finger can hit', { timeout: PATIENCE }, async (width) => {
			const tab = await browser.tab({ apart: true });
			await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
			await all(tab, '/ja/items?songs=all');
			await tab.run(`${hear}.click()`);
			await tab.until(`${hear}.dataset.playing === 'true'`);
			await tab.run(`document.querySelectorAll('main details').forEach((d) => (d.open = true))`);
			expect(await tab.run('document.documentElement.scrollWidth <= document.documentElement.clientWidth')).toBe(true);
			const small = `[...document.querySelectorAll('[data-pane=list] :is(button, select, summary, input[type=range], input[type=search], .row label)')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML)`;
			expect(await tab.run(small)).toEqual([]);
			await tab.close();
		});
	});

	it('turns notes into sound at their time and pitch, without a sum that is too loud', { timeout: PATIENCE }, async () => {
		const tab = await browser.tab({ apart: true });
		// A page of the site does not let a script like this one in.
		await tab.open('data:text/html,');
		// The module needs nothing from others but types.
		const code = stripTypeScriptTypes(await readFile('src/lib/songs/engine.ts', 'utf8'));
		// The note ends at 1.5 s. Its level goes down for `release` and follows for 6 times `ease`: silence from 1.9 s.
		const heard = await tab.run<{ first: number; pitch: number; low: number; after: number; peaks: number[]; bent: number; left: number }>(`(async () => {
			const { Band, songOf } = await (async (source) => { const address = URL.createObjectURL(new Blob([source], { type: 'text/javascript' })); return import(address); })(${JSON.stringify(code)});
			const score = { version: 1, ppq: 100, tempo: [0, 1000000], end: 400, parts: [{ part: 'melody', notes: [50, 100, 69] }, ...[40, 14, 2, 1].map((n) => ({ part: 'bass', notes: Array.from({ length: n }, () => [0, 300, 45]).flat() }))] };
			const settings = { version: 1, kind: 'waves', range: [36, 84], filters: [], waves: [{ times: 1, gain: 1, shape: [[1, 0]] }], attack: 0.01, decay: 0.1, hold: 0.6, release: 0.1, fall: 1, ease: 0.05, gain: 1 };
			const draw = async (which) => {
				const ctx = new OfflineAudioContext(1, 4 * 48000, 48000);
				const band = new Band(ctx, songOf(score));
				const part = band.song.parts[which];
				for (const note of part.notes) band.play(part, { settings, files: [] }, note, note.from);
				const data = (await ctx.startRendering()).getChannelData(0);
				await new Promise((done) => setTimeout(done, 50));
				return { data, left: band.voices.size };
			};
			const { data, left } = await draw(0);
			let rises = 0;
			for (let i = 0.7 * 48000; i < 1.2 * 48000; i++) if (data[i - 1] < 0 && data[i] >= 0) rises++;
			const most = (from, to) => data.subarray(from * 48000, to * 48000).reduce((a, x) => Math.max(a, Math.abs(x)), 0);
			const [forty, fourteen, two, one] = [await draw(1), await draw(2), await draw(3), await draw(4)].map((d) => d.data);
			const bent = two.reduce((a, x, i) => Math.max(a, Math.abs(x - 2 * one[i])), 0);
			return { bent, first: data.findIndex((x) => Math.abs(x) > 1e-3) / 48000, pitch: rises / 0.5, low: most(1, 1.4), after: most(1.95, 4), left, peaks: [forty, fourteen].map((d) => d.reduce((a, x) => Math.max(a, Math.abs(x)), 0)) };
		})()`);
		expect(Math.abs(heard.first - 0.5)).toBeLessThan(0.02);
		expect(Math.abs(heard.pitch - 440)).toBeLessThanOrEqual(2);
		expect(heard.low).toBeGreaterThan(0.05);
		expect([heard.after, heard.left]).toEqual([0, 0]);
		// 40 equal notes at once, and 14: no song of the game has more, over all of its parts.
		for (const peak of heard.peaks) expect(peak).toBeLessThan(1);
		// Below the limit two notes are twice one note.
		expect(heard.bent).toBeLessThan(1e-5);
		await tab.close();
	});
});
