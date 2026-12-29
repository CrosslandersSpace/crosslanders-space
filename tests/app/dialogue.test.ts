import { describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { dialoguePath } from '../../src/lib/contracts/links.ts';
import { MESSAGES, messagesFor } from '../../src/lib/messages.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { sampleDialogueTexts } from '../../src/lib/server/read-model/sample-dialogues.ts';
import { pageAddress, viewName } from '../../src/lib/server/page-address.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { changed, openPage } from '../fixtures/pages.ts';

const flat = (words: string) => words.replace(/\s+/g, ' ').trim();
const m = MESSAGES.en;
const open = async (query = '', data?: Parameters<typeof openPage>[1], locale = 'en', quest = '4') => {
	const page = await openPage(`/${locale}/dialogue/${quest}${query}`, data);
	return { ...page, main: elements(page.body, 'main')[0]!, text: flat(textOf(elements(page.body, 'main')[0]!)) };
};
const hrefs = (page: { body: Parameters<typeof elements>[0] }) => elements(page.body, 'a').map((a) => a.attributes.href);
/** The conversations. The fold at the end is none. */
const talksIn = (main: Parameters<typeof elements>[0]) => elements(main, 'details').filter((d) => !('data-about' in d.attributes));
/** Every invented line, as far as it is only words. */
const LINES = sampleDialogueTexts.flatMap((t) => t.texts.flatMap((text) => (typeof text === 'string' ? [text] : (text ?? []).flatMap((p) => (typeof p === 'string' && p.trim().length > 6 ? [p.trim()] : [])))));

describe('the dialogue of a quest', () => {
	it('stands closed, with who speaks, the answers and where they lead', async () => {
		const { main, status, text, title } = await open();
		expect(status).toBe(200);
		expect(title).toContain(m.dialogue.title);
		const talks = talksIn(main);
		expect(talks).toHaveLength(2);
		for (const talk of talks) expect(talk.attributes).not.toHaveProperty('open');
		const lines = elements(talks[0]!, 'strong').map((s) => flat(textOf(s)));
		expect(lines).toContain(m.dialogue.player);
		expect(text).toContain('Shall we count the invented pebbles?');
		const links = elements(talks[0]!, 'a').map((a) => a.attributes.href!);
		expect(links.length).toBeGreaterThan(1);
		const ids = elements(main, 'h3').map((h) => h.attributes.id);
		for (const href of links) expect(ids).toContain(href.slice(1));
	});
	it('says what is not proven, and what it is that is read here', async () => {
		const { text } = await open();
		const { dialogue: d } = m;
		for (const line of [d.original, d.styles, d.spoiler, d.notOrdered, d.severalVersions(3), d.noStart, d.noScript, d.notReached, d.loose, d.openEnd, d.effect, d.noText, d.formsNote, d.speakerUnknown, d.partsNote])
			expect(text).toContain(line);
		expect(text).toContain('him/her/them');
		expect(text).toContain(`[${d.playerName}]`);
	});
	it('has only words of the game behind the edge, and marks what is none', async () => {
		const { main } = await open();
		const said = elements(main, 'div').filter((e) => e.attributes.class?.split(' ').includes('said'));
		expect(said.length).toBeGreaterThan(10);
		const { dialogue: d } = m;
		for (const ours of [d.player, d.speakerUnknown, d.effect, d.noText, d.answers]) for (const one of said) expect(flat(textOf(one))).not.toContain(ours);
	});
	it('opens all at once on request, and nothing else', async () => {
		const { main } = await open('?open=all');
		for (const talk of talksIn(main)) expect(talk.attributes).toHaveProperty('open');
		expect((await open('?open=some')).status).toBe(404);
	});
	it('is searched by words, which opens and marks what has them without quoting it', async () => {
		const page = await open('?q=PEBBLES');
		const [first, second] = talksIn(page.main);
		expect(first!.attributes).toHaveProperty('open');
		expect(second!.attributes).not.toHaveProperty('open');
		expect(elements(page.main, 'mark').map((x) => flat(textOf(x)))).toEqual(['Shall we count the invented pebbles?']);
		const found = elements(page.main, 'div').find((e) => e.attributes.id === 'found')!;
		expect(flat(textOf(found))).toBe(`${m.dialogue.found(1, 'PEBBLES')} ${m.dialogue.match(1)}`);
		const target = elements(found, 'a')[0]!.attributes.href!.slice(1);
		expect(['li', 'div'].flatMap((name) => elements(first!, name)).filter((e) => e.attributes.id === target)).toHaveLength(1);
		expect(flat((await open('?q=nowhere')).text)).toContain(m.dialogue.found(0, 'nowhere'));
	});
	it('says of each text which language it is in', async () => {
		const page = await open('', undefined, 'ja');
		const english = elements(page.main, 'span').filter((e) => e.attributes.lang === 'en').map((e) => flat(textOf(e)));
		// The Japanese one is missing, and only this one is replaced.
		expect(english).toContain('Another time.');
		expect(english).not.toContain('Yes, one by one.');
		expect(page.text).toContain('はい、ひとつずつ。');
		// All in one other language: said once.
		const german = await open('', undefined, 'de');
		const { shownIn } = messagesFor('de').messages;
		expect(german.text).toContain(shownIn);
		for (const talk of elements(german.main, 'ol')) expect(textOf(talk)).not.toContain(shownIn);
	});
	it.each(LOCALES)('has a page in %s', async (locale) => {
		expect((await openPage(dialoguePath('4', locale))).status).toBe(200);
	});
	it.each(['999', '81', '0', 'x'])('there is none of %s', async (quest) => expect((await open('', undefined, 'en', quest)).status).toBe(404));

	it('is linked from the quest, and from who speaks in it', async () => {
		expect(hrefs(await openPage('/en/guide/tasks/4'))).toContain('/en/dialogue/4');
		expect(hrefs(await openPage('/en/guide/people/3'))).toContain('/en/dialogue/4');
		expect(hrefs(await openPage('/en/guide/quests/81')).filter((h) => h?.includes('/dialogue/'))).toEqual([]);
	});
	it('gives no line to any other page, nor to the head of its own', async () => {
		for (const path of ['/en/guide/tasks/4', '/en/guide/people/3', '/en/guide/tasks', '/en/guide/quests', '/en/search?q=invented', '/en/search?q=pebbles', '/en/world/story', '/en/dialogue/4?q=pebbles']) {
			const { body, title, data } = await openPage(path);
			for (const line of LINES) {
				expect(title).not.toContain(line);
				if (path.includes('/dialogue/')) continue;
				expect(textOf(body), path).not.toContain(line);
				expect(JSON.stringify(data), path).not.toContain(line);
			}
		}
	});
	it('takes the word that the dialogue has for a speaker, and links the person', async () => {
		const page = await open('', undefined, 'en', '5');
		const label = sample.labels.find((l) => l.label === 3 && l.locale === 'en')!.text;
		const link = elements(page.main, 'a').find((a) => a.attributes.href === '/en/guide/people/3')!;
		expect(flat(textOf(link))).toBe(label);
	});
	it('does not break without a dialogue of a quest', async () => {
		const none = changed((copy) => (copy.dialogues = []));
		expect((await openPage('/en/dialogue/4', none)).status).toBe(404);
		expect(hrefs(await openPage('/en/guide/tasks/4', none)).filter((h) => h?.includes('/dialogue/'))).toEqual([]);
	});
	it('is a page of its own for what is kept, and what a reader looked for is not kept', () => {
		const at = (query: string, quest = '4') => ({ route: '/[locale]/dialogue/[quest]', params: { locale: 'ja', quest }, url: new URL(`http://localhost/ja/dialogue/${quest}${query}`) });
		expect(viewName(at(''))).toBe('dialogue');
		expect(pageAddress(at(''))).toMatchObject({ address: '/ja/dialogue/4' });
		expect(pageAddress(at('?open=all'))).toMatchObject({ address: '/ja/dialogue/4?open=all' });
		for (const query of ['?q=word', '?page=2', '?a=1']) expect(pageAddress(at(query)), query).toBeNull();
		expect(pageAddress(at('', 'x'))).toBeNull();
	});
});
