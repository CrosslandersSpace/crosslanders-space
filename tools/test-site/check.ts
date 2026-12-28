/** Looks at a test site as readers get it, here or on the internet. It changes nothing there. */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openBrowser } from '../../tests/fixtures/browser.ts';
import type { Compact } from '../../src/lib/test-site/compact.ts';
import { whole } from '../../src/lib/test-site/compact.ts';
import { TEST_WORDS } from '../../src/lib/test-site/words.ts';
import { dialoguePath, entityPath } from '../../src/lib/contracts/links.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import type { WebEntity, WebRelease } from '../../src/lib/contracts/web.ts';
import { OUT } from './build.ts';

const READY = `document.querySelector('.test-mark')`;

export async function checkSite(origin: string, say: (words: string) => void = () => {}): Promise<string[]> {
	const wrong: string[] = [];
	const expect = (fine: boolean, what: string) => void (fine || wrong.push(what));
	const files = join(OUT, 'files');

	// What comes over the network is what was built.
	const worker = await readFile(join(files, 'sw.js'), 'utf8');
	const data = [...new Set(worker.match(/\/_test\/data\/[\w-]+\.[0-9a-f]{16}\.json/g))];
	expect(data.length > 0, 'the worker names no data');
	for (const path of ['/sw.js', '/_test/start.js', '/_test/start.css', ...data]) {
		const answer = await fetch(origin + path, { headers: { 'cache-control': 'no-cache' } });
		expect(answer.status === 200 && (await answer.text()) === (await readFile(join(files, path), 'utf8')), `${path} is not the one of this build`);
		expect(/noindex/.test(answer.headers.get('x-robots-tag') ?? ''), `${path} may be listed by search engines`);
	}
	for (const path of ['/', '/ja/items/1', '/_test/broken']) {
		const answer = await fetch(origin + path);
		const text = await answer.text();
		expect(answer.status === 200 && text.includes(TEST_WORDS.en.mark) && /noindex/.test(answer.headers.get('x-robots-tag') ?? ''), `${path} does not say that it is a test version`);
		expect((answer.headers.get('content-security-policy') ?? '').includes("default-src 'none'"), `${path} has no policy`);
	}

	const records = whole<{ entities: WebEntity[]; release: WebRelease | null; told: string[] }>(JSON.parse(await readFile(join(files, data.find((d) => d.includes('/records.'))!), 'utf8')) as Compact);
	const kinds = Object.values(Object.groupBy(records.entities.filter((e) => !e.nameWithheld), (e) => e.type)).flatMap((of) => of.slice(0, 1));
	const browser = await openBrowser();
	try {
		for (const width of [375, 1280]) {
			const tab = await browser.tab({ apart: true });
			await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 1, mobile: width < 700 });
			const look = async (path: string, locale: string, status = 200) => {
				const start = Date.now();
				await tab.open(origin + path);
				await tab.until(READY);
				const found = await tab.run<{ mark: string; lang: string; title: string; wide: boolean; status: number; robots: string }>(`({
					mark: document.querySelector('.test-mark').textContent, lang: document.documentElement.lang, title: document.querySelector('h1')?.textContent ?? '',
					wide: document.documentElement.scrollWidth > innerWidth, status: performance.getEntriesByType('navigation')[0].responseStatus,
					robots: document.querySelector('meta[name=robots]').content })`);
				const words = TEST_WORDS[locale as keyof typeof TEST_WORDS];
				expect(found.mark.includes(words.mark) && found.mark.includes(words.note), `${path}: the mark is not there in ${locale}`);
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
			await look('/', 'en');
			expect(tab.complaints.filter((c) => !/404/.test(c)).length === 0, `complaints of the browser: ${tab.complaints.slice(0, 3).join(' | ')}`);
			await tab.close();
		}
	} finally {
		await browser.close();
	}
	return wrong;
}
