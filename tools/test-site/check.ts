/** Looks at a test site as readers get it, here or on the internet. It changes nothing there. */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { openBrowser } from '../../tests/fixtures/browser.ts';
import type { Compact } from '../../src/lib/test-site/compact.ts';
import { whole } from '../../src/lib/test-site/compact.ts';
import { TEST_WORDS } from '../../src/lib/test-site/words.ts';
import { dialoguePath, entityPath } from '../../src/lib/contracts/links.ts';
import { languageOf } from '../../src/lib/browser-language.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import type { WebEntity, WebRelease } from '../../src/lib/contracts/web.ts';
import { patiently, PAUSES } from '../../src/test-site/again.ts';
import { OUT } from './build.ts';

/** `dropped`: how often no answer came and the same was asked for again, by this program, the browser or the site itself. */
export type Look = { wrong: string[]; dropped: number };
const DROPPED = 'space-test-dropped';

/** What Chrome says, without a reason, when the script of a worker did not come twice in a row. */
const NO_SCRIPT = 'An unknown error occurred when fetching the script.';
/**
 * The complaints that no cut connection explains. `dropped`: how often the site itself said in this tab that no answer
 * came. The words about the script name no reason, so they count as a cut only as often as the site said so.
 */
export function unexplained(complaints: string[], dropped: number): string[] {
	let left = dropped;
	// What stayed away for good is net::ERR_FAILED.
	return complaints.filter((c) => (c === NO_SCRIPT ? left-- <= 0 : !/404|net::ERR_(CONNECTION|SSL|QUIC|HTTP2|EMPTY|TIMED|NETWORK|SOCKET)/.test(c)));
}

const READY = `document.querySelector('.test-mark, [data-test-mark]')`;

export async function checkSite(origin: string, say: (words: string) => void = () => {}, out = OUT): Promise<Look> {
	const wrong: string[] = [];
	let dropped = 0;
	const get = (path: string, init?: RequestInit) =>
		patiently(
			async () => {
				const answer = await fetch(origin + path, init);
				return { status: answer.status, headers: answer.headers, text: await answer.text() };
			},
			() => void dropped++
		);
	const expect = (fine: boolean, what: string) => void (fine || wrong.push(what));
	const files = join(out, 'files');

	// What comes over the network is what was built.
	const worker = await readFile(join(files, 'sw.js'), 'utf8');
	const data = [...new Set(worker.match(/\/_test\/data\/[\w-]+\.[0-9a-f]{16}\.json/g))];
	expect(data.length > 0, 'the worker names no data');
	const [folder = ''] = worker.match(/\/_test\/data\/parts\.[0-9a-f]{16}\//) ?? [];
	const parts = folder === '' ? [] : (await readdir(join(files, folder))).sort();
	expect(parts.length > 0, 'the worker names no parts of the names');
	// Some of the many parts, spread over all of them.
	const some = parts.filter((_, i) => i % Math.ceil(parts.length / 20) === 0).map((name) => folder + name);
	for (const path of ['/sw.js', ...data, ...some]) {
		const answer = await get(path, { headers: { 'cache-control': 'no-cache' } });
		expect(answer.status === 200 && answer.text === (await readFile(join(files, path), 'utf8')), `${path} is not the one of this build`);
		expect(/noindex/.test(answer.headers.get('x-robots-tag') ?? ''), `${path} may be listed by search engines`);
	}
	for (const path of ['/', '/ja/items/1', '/_test/broken']) {
		const answer = await get(path);
		expect(answer.status === 200 && answer.text.includes(TEST_WORDS.en.mark) && /noindex/.test(answer.headers.get('x-robots-tag') ?? ''), `${path} does not say that it is a test version`);
		expect((answer.headers.get('content-security-policy') ?? '').includes("default-src 'none'"), `${path} has no policy`);
	}

	const records = whole<{ entities: WebEntity[]; release: WebRelease | null; told: string[] }>(JSON.parse(await readFile(join(files, data.find((d) => d.includes('/records.'))!), 'utf8')) as Compact);
	const kinds = Object.values(Object.groupBy(records.entities.filter((e) => !e.nameWithheld), (e) => e.type)).flatMap((of) => of.slice(0, 1));
	const browser = await openBrowser();
	try {
		for (const width of [375, 1280]) {
			const tab = await browser.tab({ apart: true });
			await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 1, mobile: width < 700 });
			await tab.send('Page.addScriptToEvaluateOnNewDocument', {
				source: `navigator.serviceWorker?.addEventListener('message', ({ data }) => { if (data === 'dropped') sessionStorage.setItem('${DROPPED}', Number(sessionStorage.getItem('${DROPPED}')) + 1); });`
			});
			/** The first page of a visit comes from the network, and there only the browser could ask again. */
			const open = async (address: string) => {
				for (const pause of [...PAUSES, null]) {
					await tab.open(address);
					if ((await tab.run('location.protocol')) !== 'chrome-error:') return;
					dropped++;
					if (pause !== null) await sleep(pause);
				}
				throw new Error(`${address}: no answer`);
			};
			/** Longer than the site itself keeps trying. */
			const ready = () => tab.until(READY).catch(() => tab.until(READY));
			const look = async (path: string, locale: string, status = 200) => {
				const start = Date.now();
				await open(origin + path);
				await ready();
				const found = await tab.run<{ mark: string; lang: string; title: string; wide: boolean; status: number; robots: string }>(`({
					mark: document.querySelector('.test-mark, [data-test-mark]').textContent, lang: document.documentElement.lang, title: document.querySelector('h1')?.textContent ?? '',
					wide: document.documentElement.scrollWidth > innerWidth, status: performance.getEntriesByType('navigation')[0].responseStatus,
					robots: document.querySelector('meta[name=robots]').content })`);
				const words = TEST_WORDS[locale as keyof typeof TEST_WORDS];
				expect(found.mark.includes(words.mark) && found.mark.includes(words.brief), `${path}: the mark is not there in ${locale}`);
				expect(found.lang === locale, `${path}: the language is ${found.lang}`);
				expect(found.title.trim() !== '', `${path}: no heading`);
				expect(!found.wide, `${path}: wider than the window of ${width}`);
				expect(found.status === status, `${path}: status ${found.status}`);
				expect(found.robots.includes('noindex'), `${path}: may be listed`);
				say(`${width} ${path} ${Date.now() - start} ms ${found.title.trim()}`);
			};
			// The first one is a link into the site: nothing of it is in this browser yet.
			for (const e of kinds) {
				const path = entityPath({ type: e.type, id: e.id }, 'ja', e.type === 'quest' && e.errandGroup !== null);
				if (path) await look(path, 'ja');
			}
			for (const quest of records.told.slice(0, 1)) await look(dialoguePath(quest, 'ja'), 'ja');
			for (const locale of LOCALES) await look(`/${locale}/items`, locale);
			await look('/en/search?q=a', 'en');
			await look('/en/items/999999999', 'en', 404);
			await look('/', languageOf(await tab.run<string[]>('navigator.languages')));
			const said = Number(await tab.run(`sessionStorage.getItem('${DROPPED}')`));
			dropped += said;
			const complaints = unexplained(tab.complaints, said);
			expect(complaints.length === 0, `complaints of the browser: ${complaints.slice(0, 3).join(' | ')}`);
			await tab.close();
		}
	} finally {
		await browser.close();
	}
	return { wrong, dropped };
}
