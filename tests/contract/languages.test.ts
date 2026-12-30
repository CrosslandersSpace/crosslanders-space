import { describe, expect, it } from 'vitest';
import { LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import { searchKey } from '../../src/lib/contracts/search-key.ts';
import { softBreaks, tileBreaks } from '../../src/lib/languages/breaks.ts';
import { filled, placesOf } from '../../src/lib/languages/fill.ts';
import { GAME_WORDS } from '../../src/lib/languages/game-words.ts';
import { INTERFACE, OPEN } from '../../src/lib/languages/index.ts';
import { BEGIN, END, inLanguage, isMarked, marked, unmarked } from '../../src/lib/languages/mark.ts';
import { said } from '../../src/lib/languages/plaza.ts';
import { said as inScript } from '../../src/client/said.ts';
import { MESSAGES, messagesFor } from '../../src/lib/messages.ts';
import { inTheirLanguage } from '../../src/lib/server/their-language.ts';
import { say } from '../../src/lib/talk/sayings.ts';
import { PLACES } from '../../src/lib/waystation/places.ts';
import { FOLK, TALK } from '../../src/lib/waystation/talk.ts';

const OTHERS = LOCALES.filter((l) => l !== 'en' && l !== 'ja');
/** The languages that somebody has begun. */
const BEGUN = OTHERS.filter((l) => INTERFACE[l]);
const ALL = placesOf(MESSAGES.en).filter((p) => p !== 'tag' && p !== 'site');
const isOpen = (place: string) => OPEN.some((o) => place === o || place.startsWith(`${o}.`));
/** A name can have a point in it, such as `quest.giver`. */
const at = (words: unknown, place: string): unknown => {
	if (place === '') return words;
	if (typeof words !== 'object' || words === null) return undefined;
	const key = Object.keys(words).find((k) => place === k || place.startsWith(`${k}.`));
	return key === undefined ? undefined : at((words as Record<string, unknown>)[key], place.slice(key.length + 1));
};
/** Everything that is said on the plaza and in the menu, with its language. */
const PLAZA_WORDS = [
	...VIEWS.map((v) => v.title),
	...PLACES.flatMap((p) => [p.title, p.line]),
	...Object.values(TALK).flatMap((t) => [t.who, t.hi, ...(t.asks ?? []).flatMap((a) => [a.ask, a.answer]), ...(t.folk ? [t.folk.ask, t.folk.answer] : []), ...t.doors.map((d) => d.words)]),
	...FOLK.flatMap((f) => [f.who, f.about])
];

describe('the words of the interface', () => {
	it('are counted for each language', () => {
		const counts = Object.fromEntries(OTHERS.map((l) => [l, [placesOf(INTERFACE[l] ?? {}).length, PLAZA_WORDS.filter((w) => !isMarked(said(w, l))).length]]));
		console.log(`All words: ${ALL.length}, on the plaza: ${PLAZA_WORDS.length}. Translated: ${Object.entries(counts).map(([l, [words, plaza]]) => `${l} ${words} + ${plaza}`).join(', ')}`);
		for (const l of BEGUN) expect(counts[l], l).toEqual([expect.any(Number), PLAZA_WORDS.length]);
		// What one language has, all have: a word of an open part too.
		for (const l of BEGUN) expect(placesOf(INTERFACE[l]!).sort(), l).toEqual(placesOf(INTERFACE.de!).sort());
		for (const l of BEGUN) expect(ALL.filter((p) => at(INTERFACE[l]!, p) === undefined && !isOpen(p)), l).toEqual([]);
	});

	it('are open only where there is such a word', () => {
		for (const place of OPEN) expect(ALL.some((p) => p === place || p.startsWith(`${place}.`)), place).toBe(true);
	});

	it.each(BEGUN)('take and use the same things as in English: %s', (l) => {
		for (const place of placesOf(INTERFACE[l]!)) {
			const [english, own] = [at(MESSAGES.en, place), at(INTERFACE[l]!, place)];
			expect(typeof own, place).toBe(typeof english);
			// Their order is that of the language.
			if (typeof english === 'string') expect((own as string).match(/\{\w+\}/g)?.sort(), place).toEqual(english.match(/\{\w+\}/g)?.sort());
			// A word that is there and says nothing would be worse than an English one. Between two words there can be only a sign.
			if (typeof own === 'string' && english !== '' && english !== ' ') expect(own.trim(), place).not.toBe('');
			// Only what is written for one language alone may leave something out, such as whether there is one or there are several.
			if (typeof own === 'function') expect(own.length, place).toBeLessThanOrEqual((english as () => void).length);
			// Signs of the program and spaces at the ends.
			if (typeof own === 'string' && !/^[\s,]|[\s,]$|^$/.test(english as string)) expect(own, place).toBe(own.trim());
		}
	});

	it('of a language that nobody has begun are English and marked', () => {
		const rest = OTHERS.find((l) => !INTERFACE[l]);
		if (!rest) return;
		const m = messagesFor(rest).messages;
		expect([m.skip, m.search.count(3), m.footer.rights[0]]).toEqual([MESSAGES.en.skip, MESSAGES.en.search.count(3), MESSAGES.en.footer.rights[0]].map((w) => marked(w!)));
		expect(said(TALK.start.hi, rest)).toBe(marked(TALK.start.hi.en));
	});

	it.each(LOCALES)('come to the script in one language only, that of the page: %s', async (l) => {
		await import(`../../src/client/words/words-${l}.ts`);
		const { records, boards, fashion } = messagesFor(l).messages;
		expect(placesOf(inScript())).toEqual(placesOf({ records, boards, fashion }));
		for (const place of placesOf(inScript())) {
			const [script, page] = [at(inScript(), place), at({ records, boards, fashion }, place)];
			// A page has them as they are, or as a function around them.
			if (typeof script === 'string') expect(page, place).toBe(script);
		}
		// What both a page and the script say is the same.
		const m = messagesFor(l).messages;
		expect([m.nameless, m.namelessLabel, m.shownIn, m.alikeLabels(2)]).toEqual([records.nameless, records.namelessLabel, records.shownIn, records.alikeLabels(2)]);
	});

	it('take the words of the game where it has them', () => {
		// The interface inflects them: the beginning of each part is enough. A script without spaces has no such parts.
		const start = (part: string) => (/[\u3040-\ud7af]/.test(part) || part.length < 4 ? part : part.slice(0, part.length > 7 ? -3 : part.length > 5 ? -2 : -1));
		for (const l of BEGUN) {
			const plain = (words: string) => words.toLocaleLowerCase(l === 'tr' ? 'tr' : undefined);
			const source = placesOf(INTERFACE[l]!).map((p) => at(INTERFACE[l]!, p)).map((w) => (typeof w === 'function' ? w.toString() : String(w)));
			const all = plain([...source, ...PLAZA_WORDS.map((w) => said(w, l))].join('\n'));
			// A name of three letters is no beginning to look for.
			const missing = Object.entries(GAME_WORDS).filter(([, own]) => own[l] && !plain(own[l]).split(/[\s’]+/).filter((p) => p.length > 2 || start(p) === p).every((p) => all.includes(start(p))));
			expect(missing.map(([word]) => word), l).toEqual([]);
		}
	});

	it('are taken one by one', () => {
		const all = { a: 'one', b: { c: 'two', d: (n: number) => `${n} things`, e: ['x', 'y'] } };
		const some = filled(all, { b: { d: (n: number) => `${n} Dinge` } });
		expect([some.a, some.b.c, some.b.d(2), some.b.e]).toEqual([marked('one'), marked('two'), '2 Dinge', [marked('x'), marked('y')]]);
	});
});

describe('a page with words that are still English', () => {
	const page = (body: string) => inTheirLanguage(body);
	const en = marked;
	it('says so at each of them', () => {
		expect(page(`<p>${en('One')}</p>`)).toBe('<p lang="en">One</p>');
		expect(page(`<p class="a"><!---->${en('One')}<!----></p>`)).toBe('<p class="a" lang="en"><!---->One<!----></p>');
		expect(page(`<p>Eins ${en('two')} drei</p>`)).toBe('<p>Eins <span lang="en">two</span> drei</p>');
		expect(page(`<p lang="ko">${en('One')}</p>`)).toBe('<p lang="ko"><span lang="en">One</span></p>');
		expect(page(`<p>${en('One')}<br>${en('two')}</p>`)).toBe('<p><span lang="en">One</span><br><span lang="en">two</span></p>');
	});
	it('leaves alone what stands in the middle of one', () => {
		expect(page(`<p>${BEGIN}Recipe: <b lang="de">Lampe</b> and more${END}</p>`)).toBe('<p><span lang="en">Recipe: </span><b lang="de">Lampe</b><span lang="en"> and more</span></p>');
		expect(page(`<p>${en(`${en('One')} two`)}</p>`)).toBe('<p lang="en">One two</p>');
	});
	it('takes the signs out where nothing can say it', () => {
		expect(page(`<img alt="${en('a > b')}"><script>"${en('x')}<p>"</script><title>${en('T')} – x</title>`)).toBe('<img alt="a > b"><script>"x<p>"</script><title>T – x</title>');
		expect(page(`<select><option value="1">${en('One')}</option><option>Zwei ${en('two')}</option></select>`)).toBe('<select><option value="1" lang="en">One</option><option>Zwei two</option></select>');
	});
	it('has the notice only then, and not for the words of the law at the bottom', () => {
		const notice = '<p class="s" data-partly>Einiges ist Englisch.</p>';
		expect(page(`<header>${notice}</header><p>Alles</p>`)).toBe('<header></header><p>Alles</p>');
		expect(page(`<header>${notice}</header><p>Alles</p><footer>${notice}<p>${en('Law')}</p></footer>`)).toBe('<header></header><p>Alles</p><footer><p lang="en">Law</p></footer>');
		expect(page(`<header>${notice}</header><p>${en('Some')}</p>`)).toBe(`<header>${notice}</header><p lang="en">Some</p>`);
	});
	it('has the notice for what is in sight, and not for what is folded, hidden or the title of the window', () => {
		const has = (html: string) => page(`<p data-partly>!</p>${html}`).includes('data-partly');
		const word = `<p>${en('Some')}</p>`;
		for (const html of [`<title>${en('Some')}</title>`, `<div hidden>${word}</div>`, `<details><summary>Mehr</summary><div>${word}</div></details>`, `<template>${word}</template>`]) expect(has(html), html).toBe(false);
		for (const html of [word, `<details><summary>${en('More')}</summary>x</details>`, `<details class="a" open><summary>Mehr</summary>${word}</details>`, `<details><summary>x</summary>y</details>${word}`, `<p title="not hidden ">${en('Some')}</p>`]) expect(has(html), html).toBe(true);
	});
	it('says the language of a name of the game that is put together with our words, and has no notice for it', () => {
		const notice = '<p data-partly>Einiges ist Englisch.</p>';
		expect(page(`${notice}<h1>Lied: ${inLanguage('Lamp', 'en')}</h1><p title="${inLanguage('灯', 'ja')} 2">${inLanguage('灯', 'ja')}</p>`)).toBe('<h1>Lied: <span lang="en">Lamp</span></h1><p title="灯 2" lang="ja">灯</p>');
		expect(page(`<p>${en(`Meet ${inLanguage('灯', 'ja')} here`)}</p>`)).toBe('<p><span lang="en">Meet </span><span lang="ja">灯</span><span lang="en"> here</span></p>');
		expect(inLanguage('Lampe', null)).toBe('Lampe');
		expect(LOCALES.map((l) => unmarked(inLanguage('x', l)))).toEqual(LOCALES.map(() => 'x'));
	});
	it('keeps every piece of a long saying marked', () => {
		const long = 'A long sentence that goes on for a while and says nothing at all of any use to anybody here. '.repeat(4).trim();
		const pieces = say(marked(long), 'de' as Locale);
		expect(pieces.length).toBeGreaterThan(1);
		const words = pieces.flatMap((p) => ('parts' in p ? p.parts : [])).filter((p) => typeof p === 'string');
		for (const part of words) expect(isMarked(part)).toBe(true);
		expect(words.map(unmarked).join('')).toBe(long);
	});
});

describe('a very long German name', () => {
	it('can break where two words meet, and is found all the same', () => {
		const name = softBreaks('Alter Beobachtungsfensterrahmen', 'de');
		expect(name).toBe('Alter Beobachtungs\u00adfensterrahmen');
		expect(searchKey(name)).toBe(searchKey('Alter Beobachtungsfensterrahmen'));
		expect(softBreaks('Alter Beobachtungsfensterrahmen', 'en')).toBe('Alter Beobachtungsfensterrahmen');
		expect(softBreaks('Allzweckjacke', 'de', 12)).toBe('Allzweck\u00adjacke');
		// Short enough for a line of a phone.
		expect(softBreaks('Leitungsrohr', 'de')).toBe('Leitungsrohr');
	});
	it('can break with a hyphen on a small tile in every word that is longer than a line', () => {
		const shown = (name: string, language = 'de') => tileBreaks(name, language).replaceAll('\u00ad', '|');
		expect(shown('Gartenversteck')).toBe('Garten|versteck');
		expect(shown('Eingelassene Tür')).toBe('Eingelassene Tür');
		expect(shown('Hineingelassene Tür')).toBe('Hineinge|lassene Tür');
		expect(shown('Extraordinario farol', 'es')).toBe('Extraor|dinario farol');
		expect(shown('ペーパーバスケット', 'ja')).toBe('ペーパーバスケット');
		expect(searchKey(tileBreaks('Hineingelassene Tür', 'de'))).toBe(searchKey('Hineingelassene Tür'));
	});
});
