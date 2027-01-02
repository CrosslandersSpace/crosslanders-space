/** One record or text that an operator takes from every reader and gives back. That whole pages agree is in pages.test.ts. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { VIEWS } from '../../src/lib/contracts/views.ts';
import { withoutWithdrawn } from '../../src/lib/contracts/conceal.ts';
import { LABEL_GAPS, type WebProjection } from '../../src/lib/contracts/web.ts';
import { messagesFor } from '../../src/lib/messages.ts';
import { sampleArticleSource } from '../../src/lib/server/editorial/sample.ts';
import { createStoreReader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import type { CategoryCache } from '../../src/lib/server/read-model/store-search.ts';
import type { ImportReport } from '../../tools/importer/import.ts';
import { approveRelease, loadRelease, publishRelease, readPointer, removeRelease, rollbackRelease } from '../../tools/importer/store.ts';
import { liftWithdrawal, listWithdrawals, withdrawRecord, type Subject } from '../../tools/importer/withdrawals.ts';
import { as, asOwner, emptyDatabase, openDatabase, visitor, type Role, type TestDatabase } from '../fixtures/database.ts';
import type { FoundIndex } from '../../src/lib/contracts/found.ts';
import type { NameIndex } from '../../src/lib/contracts/names.ts';
import { chosenOf, thingsOf } from '../../src/lib/records/overview.ts';
import type { OwnRecord } from '../../src/lib/records/model.ts';
import { memoryPages, visit, type Visit } from '../fixtures/visit.ts';
import { textOf, whole } from '../fixtures/withdrawn.ts';

let db: TestDatabase;
beforeAll(async () => {
	db = await openDatabase();
}, 60_000);
beforeEach(() => emptyDatabase(db));
afterAll(() => db.close());

let count = 0;
async function load(projection: WebProjection): Promise<string> {
	const projectedRecords: Record<string, number> = {};
	for (const { type } of [...projection.entities, ...projection.shops]) projectedRecords[type] = (projectedRecords[type] ?? 0) + 1;
	const sha256 = String(++count).padStart(64, '0');
	const report = {
		status: 'accepted',
		fingerprint: sha256,
		manifest: { sha256, releaseKey: null, legacy: false, schemaVersion: 1, datasetRevision: 1, gameVersion: null },
		projectedRecords
	} as unknown as ImportReport;
	await as(db, 'space_importer');
	const { release } = await loadRelease(db, { report, projection });
	await asOwner(db);
	return release;
}
async function operate<T>(task: () => Promise<T>, role: Role = 'space_operator'): Promise<T> {
	await as(db, role);
	try {
		return await task();
	} finally {
		await asOwner(db);
	}
}
async function publish(projection: WebProjection): Promise<string> {
	const release = await load(projection);
	await operate(async () => {
		await approveRelease(db, release);
		await publishRelease(db, release, (await readPointer(db, 'public')).generation);
	});
	return release;
}
const REASON = 'the reason of the operator';
const withdraw = (subject: Subject) => operate(() => withdrawRecord(db, subject, REASON));
const lift = (number: string) => operate(() => liftWithdrawal(db, number, 'it may be shown again'));
const store = (between?: Parameters<typeof visitor>[1], cache?: CategoryCache) => createStoreReader(async () => visitor(db, between), cache);
const ask = (address: string, options: Visit = {}, cache?: CategoryCache) => visit(address, store(undefined, cache), options);

const ITEM = sample.entities.find((e) => e.type === 'item')!.id;
const PAGE = `/en/items/${ITEM}`;
/** The sample, with a word in every text of this item that nothing else has, in every language. */
const SECRET = 'Qwortz';
const marked: WebProjection = {
	...sample,
	release: { gameVersion: '1.0' },
	texts: [
		...sample.texts.filter((t) => t.ref.type !== 'item' || t.ref.id !== ITEM),
		...LOCALES.flatMap((locale) =>
			(['name', 'description'] as const).map((field) => ({ ref: { type: 'item' as const, id: ITEM }, part: null, field, locale, text: `${SECRET} ${field} ${locale}` }))
		)
	]
};
const HIDING = ['entity', 'localized_text', 'text_template', 'search_entry', 'reference'];
/** Every row that visitors could ever read, as the owner sees it. */
async function stored(withMarks: boolean) {
	const all: Record<string, unknown[]> = {};
	for (const table of [...HIDING, 'shop', 'label', 'quest_kind', 'release'])
		all[table] = (await db.query<{ row: unknown }>(`select to_jsonb(t) ${withMarks ? '' : `- 'withdrawn'`} as row from game.${table} t order by 1`)).rows;
	return all;
}
const hiddenRows = async () =>
	Object.fromEntries(
		await Promise.all(HIDING.map(async (t) => [t, (await db.query<{ n: number }>(`select count(*)::integer as n from game.${t} where withdrawn`)).rows[0]!.n] as const))
	);

describe('a withdrawal', () => {
	it('hides the rows and changes nothing else, and lifting it gives back exactly what there was', async () => {
		await publish(marked);
		const [before, unmarked] = [await stored(true), await stored(false)];
		const number = await withdraw(whole('item', ITEM));
		expect(await stored(false)).toEqual(unmarked);
		const hidden = await hiddenRows();
		expect(hidden).toMatchObject({ entity: 1, localized_text: 2 * LOCALES.length, search_entry: LOCALES.length });
		expect(hidden.reference).toBeGreaterThan(0);
		await as(db, 'anon');
		for (const table of HIDING)
			expect((await db.query(`select from game.${table} t where to_jsonb(t) ->> 'entity_id' = $1 and to_jsonb(t) ->> 'entity_type' = 'item'
				or 'item ' || $1 in (to_jsonb(t) ->> 'from_type' || ' ' || (to_jsonb(t) ->> 'from_id'), to_jsonb(t) ->> 'to_type' || ' ' || (to_jsonb(t) ->> 'to_id'))`, [ITEM])).rows, table).toEqual([]);
		await asOwner(db);
		await lift(number);
		expect(await stored(true)).toEqual(before);
	});

	it('keeps who, when and why for the operator, and nobody else can ask for the list', async () => {
		await publish(marked);
		const number = await withdraw(textOf('item', ITEM, 'description'));
		expect(await operate(() => listWithdrawals(db))).toMatchObject([
			{ withdrawal: number, ref: { type: 'item', id: ITEM }, field: 'description', part: null, reason: REASON, withdrawnAt: expect.stringMatching(/UTC$/), lifted: null }
		]);
		await lift(number);
		expect(await operate(() => listWithdrawals(db))).toMatchObject([{ reason: REASON, lifted: { reason: 'it may be shown again' } }]);
		// Who did it is in the table, and in no output of a command.
		const { rows } = await db.query('select withdrawn_by, lifted_by from ops.withdrawal');
		expect(rows).toEqual([{ withdrawn_by: expect.stringMatching(/./), lifted_by: expect.stringMatching(/./) }]);
		for (const role of ['anon', 'space_importer'] as const)
			for (const sql of [
				'select from ops.withdrawal',
				`select ops.withdraw_record('item', '${ITEM}', null, null, null, 'why not')`,
				`select ops.lift_withdrawal(1, 'why not')`,
				`select ops.is_withdrawn('item', '${ITEM}')`,
				'update game.entity set withdrawn = false'
			])
				await expect(operate(() => db.query(sql), role), `${role}: ${sql}`).rejects.toMatchObject({ code: '42501' });
	});

	it('of a dialogue leaves its quest, and that of the quest takes both', async () => {
		await publish({ ...sample, release: { gameVersion: '1.0' } });
		const rows = async () => {
			await as(db, 'anon');
			const { rows } = await db.query<{ n: number }>(`select ((select count(*) from game.dialogue where quest_id = '4') + (select count(*) from game.dialogue_text where quest_id = '4'))::integer as n`);
			await asOwner(db);
			return rows[0]!.n;
		};
		const [talk, quest, person] = ['/en/dialogue/4', '/en/guide/tasks/4', '/en/guide/people/3'];
		const linked = async (address: string) => (await ask(address)).html.includes('"href":"/en/dialogue/4"');
		expect(await rows()).toBe(3);
		expect((await ask(talk)).status).toBe(200);
		expect([await linked(quest), await linked(person)]).toEqual([true, true]);

		const only = await withdraw(textOf('quest', '4', 'dialogue'));
		expect(await rows()).toBe(0);
		const gone = await ask(talk);
		expect(gone.status).toBe(404);
		expect(gone.html).not.toContain('invented pebbles');
		expect((await ask(quest)).status).toBe(200);
		expect([await linked(quest), await linked(person)]).toEqual([false, false]);
		// The other one stays.
		expect((await ask('/en/dialogue/5')).status).toBe(200);

		const all = await withdraw(whole('quest', '4'));
		await lift(only);
		expect(await rows()).toBe(0);
		expect((await ask(talk)).status).toBe(404);
		await lift(all);
		expect(await rows()).toBe(3);
		expect((await ask(talk)).status).toBe(200);
		// Only a quest has one.
		await expect(withdraw(textOf('item', ITEM, 'dialogue'))).rejects.toMatchObject({ code: 'unknown_text' });
		await expect(withdraw(textOf('quest', '81', 'dialogue'))).rejects.toMatchObject({ code: 'unknown_text' });
	});

	it('is refused for what is not there, twice, or without a reason', async () => {
		await publish(marked);
		const code = (code: string) => ({ code });
		await expect(withdraw(whole('item', '999999'))).rejects.toMatchObject(code('unknown_record'));
		await expect(withdraw(whole('quest', ITEM))).rejects.toMatchObject(code('unknown_record'));
		await expect(withdraw(textOf('item', ITEM, 'bio'))).rejects.toMatchObject(code('unknown_text'));
		await expect(withdraw(textOf('item', ITEM, 'name', { kind: 'objective', position: 1 }))).rejects.toMatchObject(code('unknown_text'));
		await expect(operate(() => withdrawRecord(db, whole('item', ITEM), ' '))).rejects.toMatchObject(code('reason_missing'));
		await expect(lift('1')).rejects.toMatchObject(code('not_withdrawn'));
		const number = await withdraw(whole('item', ITEM));
		await expect(withdraw(whole('item', ITEM))).rejects.toMatchObject(code('already_withdrawn'));
		await lift(number);
		await expect(lift(number)).rejects.toMatchObject(code('not_withdrawn'));
		expect(await hiddenRows()).toEqual(Object.fromEntries(HIDING.map((t) => [t, 0])));
	});

	it('of a record and of its text hold each for itself', async () => {
		await publish(marked);
		const name = await withdraw(textOf('item', ITEM, 'name'));
		const all = await withdraw(whole('item', ITEM));
		await lift(all);
		expect(await hiddenRows()).toEqual({ entity: 0, localized_text: LOCALES.length, text_template: 0, search_entry: LOCALES.length, reference: 0 });
		const again = await withdraw(whole('item', ITEM));
		await lift(name);
		expect((await ask(PAGE)).status).toBe(404);
		await lift(again);
		expect((await ask(PAGE)).html).toContain(`${SECRET} name en`);
	});

	it('of both ends of a reference is over only when both are lifted', async () => {
		await publish(marked);
		const { from, to } = (await db.query<{ from: string; to: string }>(
			`select from_type || '/' || from_id as "from", to_type || '/' || to_id as "to" from game.reference
			where from_type || from_id <> to_type || to_id order by position limit 1`
		)).rows[0]!;
		const subject = (key: string) => whole(...(key.split('/') as [never, string]));
		const row = async () =>
			(await db.query<{ withdrawn: boolean }>(`select bool_and(withdrawn) as withdrawn from game.reference where from_type || '/' || from_id = $1 and to_type || '/' || to_id = $2`, [from, to])).rows[0]!.withdrawn;
		const [a, b] = [await withdraw(subject(from)), await withdraw(subject(to))];
		await lift(a);
		expect(await row()).toBe(true);
		await lift(b);
		expect(await row()).toBe(false);
	});
});

describe('the next releases', () => {
	it('are loaded with it, whichever is shown, until it is lifted', async () => {
		const first = await publish(marked);
		const number = await withdraw(whole('item', ITEM));
		const next = { ...marked, release: { gameVersion: '2.0' } };
		const second = await publish(next);
		expect((await ask(PAGE)).html).toContain(messagesFor('en').messages.notShown.page);
		const waiting = await load({ ...marked, release: { gameVersion: '3.0' } });
		expect((await db.query('select from game.entity where withdrawn')).rows).toHaveLength(3);
		await operate(async () => rollbackRelease(db, 'public', first, (await readPointer(db, 'public')).generation));
		expect((await ask(PAGE)).status).toBe(404);
		// Loaded again after its data was removed.
		await operate(async () => rollbackRelease(db, 'public', second, (await readPointer(db, 'public')).generation));
		expect((await ask(PAGE)).status).toBe(404);
		await lift(number);
		expect((await ask(PAGE)).status).toBe(200);
		expect((await db.query('select from game.entity where withdrawn')).rows).toEqual([]);
		expect(waiting).not.toBe(second);
	}, 60_000);

	it('that do not have the record say that there is none, and an older one cannot be removed around it', async () => {
		const first = await publish(marked);
		await withdraw(whole('landmark', sample.entities.find((e) => e.type === 'landmark')!.id));
		const landmark = sample.entities.find((e) => e.type === 'landmark')!;
		const path = entityPath(landmark, 'en')!;
		expect((await ask(path)).html).toContain(messagesFor('en').messages.notShown.title);
		const entities = marked.entities.filter((e) => e !== landmark).map((e) => JSON.parse(JSON.stringify(e), (_, v: { ref?: { type: string; id: string } } | null) =>
				v?.ref?.type === 'landmark' && v.ref.id === landmark.id ? { state: 'unavailable' } : v) as typeof e);
		// An import has no words that no record uses.
		const used = new Set([...JSON.stringify([entities, marked.shops]).matchAll(/"label":(\d+)/g)].map((l) => Number(l[1])));
		const without = {
			...marked,
			entities,
			labels: marked.labels.filter((l) => used.has(l.label)),
			texts: marked.texts.filter((t) => t.ref.type !== 'landmark' || t.ref.id !== landmark.id)
		};
		await publish(without);
		const page = await ask(path);
		expect(page.status).toBe(404);
		expect(page.html).toContain(messagesFor('en').messages.notFound);
		expect(page.html).not.toContain(messagesFor('en').messages.notShown.title);
		await publish({ ...without, release: { gameVersion: '9.0' } });
		await operate(() => removeRelease(db, first, 1));
		expect(await operate(() => listWithdrawals(db))).toHaveLength(1);
	}, 60_000);
});

describe('the pages', () => {
	const m = messagesFor('en').messages;

	it('say that the record is not shown, without why, and nobody may keep that', async () => {
		await publish(marked);
		await withdraw(whole('item', ITEM));
		for (const locale of LOCALES) {
			const { pages, kept } = memoryPages();
			const page = await ask(`/${locale}/items/${ITEM}`, { pages });
			const { notShown, notFound } = messagesFor(locale).messages;
			expect(page.status).toBe(404);
			expect(page.tag).toBeNull();
			expect(kept.size).toBe(0);
			expect(page.html).toContain(notShown.title);
			expect(page.html).toContain(notShown.page);
			expect(page.html).not.toContain(notFound);
			for (const word of [REASON, SECRET, 'withdraw']) expect(page.html).not.toContain(word);
		}
		// Neither a page of a list that is not there, nor another thing.
		expect((await ask('/en/items/999999')).html).toContain(m.notFound);
	});

	it('that were kept are not given out any more, not even to a browser that has one', async () => {
		await publish(marked);
		const { pages, kept } = memoryPages();
		const first = await ask(PAGE, { pages });
		expect(first.html).toContain(SECRET);
		expect((await ask(PAGE, { pages })).made).toBe(0);
		const number = await withdraw(whole('item', ITEM));
		const later = await ask(PAGE, { pages, request: { headers: { 'if-none-match': first.tag! } } });
		expect(later).toMatchObject({ status: 404, tag: null, made: 1 });
		expect(later.html).not.toContain(SECRET);
		expect(kept.size).toBe(1);
		await lift(number);
		expect(await ask(PAGE, { pages, request: { headers: { 'if-none-match': first.tag! } } })).toMatchObject({ status: 200, made: 1, html: first.html });
	});

	it('of others that were kept lose it too, and those that do not name it stay the same', async () => {
		await publish(marked);
		const { pages, kept } = memoryPages();
		const addresses = ['/en/items', '/en/guide/crafting', '/en/guide/help'];
		const before = new Map<string, Awaited<ReturnType<typeof ask>>>();
		for (const a of addresses) before.set(a, await ask(a, { pages }));
		expect(kept.size).toBe(addresses.length);
		expect(before.get('/en/items')!.html).toContain(SECRET);
		const number = await withdraw(whole('item', ITEM));
		for (const a of addresses) {
			const { html, tag } = before.get(a)!;
			const now = await ask(a, { pages, request: { headers: { 'if-none-match': tag! } } });
			expect(now, a).toMatchObject({ status: 200, made: 1 });
			expect(now.html, a).not.toContain(SECRET);
			if (!html.includes(SECRET)) expect(now.html, a).toBe(html);
			// Kept again, as it is now.
			expect(await ask(a, { pages }), a).toMatchObject({ made: 0, html: now.html });
		}
		await lift(number);
		for (const a of addresses) expect((await ask(a, { pages })).html, a).toBe(before.get(a)!.html);
	}, 60_000);

	describe('of the own records of a reader', () => {
		const item = sample.entities.find((e) => e.type === 'item' && e.id === ITEM)!;
		const recipe = sample.entities.find((e) => e.type === 'recipe')!;
		const target = (id: string) => ({ state: 'resolved', ref: { type: 'item', id } }) as const;
		/** Item 9001 has a name of its own, and there is a recipe for it and one for the marked item. */
		const both: WebProjection = {
			...marked,
			entities: [
				...marked.entities,
				{ ...item, id: '9001' },
				{ ...recipe, id: '9101', output: target(ITEM) } as typeof recipe,
				{ ...recipe, id: '9102', output: target('9001') } as typeof recipe
			],
			texts: [...marked.texts, { ref: { type: 'item', id: '9001' }, part: null, field: 'name', locale: 'en', text: 'Second Qworple' }]
		};
		const read = async <T>(path: string) => {
			const { pages, kept } = memoryPages();
			const answer = await ask(path, { pages });
			// Without a tag it is sent with `no-store`.
			expect(answer, path).toMatchObject({ status: 200, tag: null });
			expect(kept.size, path).toBe(0);
			return { text: answer.html, index: JSON.parse(answer.html) as T };
		};
		const listed = ({ names }: NameIndex, type: 'item' | 'recipe') => names[type].map(([id]) => id);

		it('the names have neither what is withdrawn nor what makes it, and of a withdrawn name only the number', async () => {
			await publish(both);
			const before = await read<NameIndex>('/en/names');
			expect(listed(before.index, 'item')).toEqual(expect.arrayContaining([ITEM, '9001']));
			expect(listed(before.index, 'recipe')).toEqual(expect.arrayContaining(['9101', '9102']));
			const numbers = [await withdraw(whole('item', ITEM)), await withdraw(textOf('item', '9001', 'name'))];
			for (const locale of LOCALES) {
				const { text, index } = await read<NameIndex>(`/${locale}/names`);
				for (const word of [SECRET, 'Qworple', REASON]) expect(text).not.toContain(word);
				expect([...listed(index, 'item'), ...index.withheld.item, ...index.emotes]).not.toContain(ITEM);
				for (const [type, id] of [['item', '9001'], ['recipe', '9101'], ['recipe', '9102']] as const) {
					expect(listed(index, type)).not.toContain(id);
					expect(index.withheld[type]).toContain(id);
				}
			}
			for (const number of numbers) await lift(number);
			expect((await read('/en/names')).text).toBe(before.text);
		}, 60_000);

		it('all results of a search are without it, and say of a withdrawn name what the page says', async () => {
			await publish(both);
			const before = await read<FoundIndex>('/en/found');
			await withdraw(whole('item', ITEM));
			await withdraw(textOf('item', '9001', 'name'));
			for (const locale of LOCALES)
				for (const query of ['', `?q=${SECRET}`, '?q=Qworple', `?q=${ITEM}`, '?q=9001']) {
					const { text, index } = await read<FoundIndex>(`/${locale}/found${query}`);
					for (const word of [SECRET, 'Qworple', REASON]) expect(text).not.toContain(word);
					const ids = index.items.map((i) => i.id);
					expect(ids).not.toContain(ITEM);
					expect(ids.includes('9001'), query).toBe(query === '' || query === '?q=9001');
					const { notShown } = messagesFor(locale).messages;
					for (const i of index.items) if (i.id === '9001') expect(i.name).toEqual({ text: notShown.name, language: null });
					if (query === '') expect(ids).toHaveLength(before.index.items.length - 1);
				}
		}, 60_000);

		it('a record of the reader is about the same thing again when a release has it back', async () => {
			const without: WebProjection = {
				...both,
				entities: both.entities.filter((e) => !(e.type === 'item' && e.id === '9001') && !(e.type === 'recipe' && e.id === '9102')),
				texts: both.texts.filter((t) => t.ref.id !== '9001' && t.ref.id !== '9102')
			};
			const mine = [ITEM, '9001'].map((id) => ({ type: 'item', id, owned: true, changed: '2030-01-07T10:00:00.000Z' }) as OwnRecord);
			const noted = structuredClone(mine);
			const gone = async () =>
				chosenOf(mine, thingsOf((await read<NameIndex>('/en/names')).index), { type: null, category: null, state: 'gone', favorite: false }).map((r) => r.id);
			const first = await publish(both);
			expect(await gone()).toEqual([]);
			await publish(without);
			expect(await gone()).toEqual(['9001']);
			await operate(async () => rollbackRelease(db, 'public', first, (await readPointer(db, 'public')).generation));
			expect(await gone()).toEqual([]);
			expect(mine).toEqual(noted);
		});

		it('a record about it stays with the reader, without a name and as something the site does not show', async () => {
			await publish(both);
			const mine = [ITEM, '9001', '2'].map((id) => ({ type: 'item', id, owned: true, changed: '2030-01-07T10:00:00.000Z' }) as OwnRecord);
			const gone = { type: null, category: null, state: 'gone', favorite: false } as const;
			expect(chosenOf(mine, thingsOf((await read<NameIndex>('/en/names')).index), gone)).toEqual([]);
			await withdraw(whole('item', ITEM));
			await withdraw(textOf('item', '9001', 'name'));
			const things = thingsOf((await read<NameIndex>('/en/names')).index);
			expect(chosenOf(mine, things, gone)).toEqual([mine[0]]);
			expect(things.get('item:9001')).toMatchObject({ name: null, withheld: true });
			expect(chosenOf(mine, things, { ...gone, state: null })).toEqual(mine);
			// The words speak of this site, not of the game: they do not say that it no longer has it.
			for (const [language, site, game] of [['en', 'on this site', /game/i], ['ja', 'このサイト', /ゲーム/]] as const) {
				const said = messagesFor(language).messages.records.goneThing('1');
				expect(said).toContain(site);
				expect(said).not.toMatch(game);
			}
		});
	});

	it('of a building do not name a withdrawn material, and those of the material not a withdrawn building', async () => {
		const building = sample.entities.find((e) => e.type === 'item' && e.systems?.building !== undefined)!;
		await publish(marked);
		const [house, material] = [`/en/items/${building.id}`, PAGE];
		expect(JSON.stringify(building)).toContain(`"ref":{"type":"item","id":"${ITEM}"}`);
		expect(building.id).not.toBe(ITEM);
		expect((await ask(house)).html).toContain(SECRET);
		expect((await ask(material)).html).toContain(`/en/items/${building.id}`);
		const number = await withdraw(whole('item', ITEM));
		const page = await ask(house);
		expect(page.status).toBe(200);
		expect(page.html).not.toContain(SECRET);
		expect(page.html).not.toMatch(new RegExp(`/items/${ITEM}(?!\\d)`));
		expect(page.html).toContain(m.gap.not_shown);
		await lift(number);
		await withdraw(whole('item', building.id));
		const left = await ask(material);
		expect(left.status).toBe(200);
		expect(left.html).not.toMatch(new RegExp(`/items/${building.id}(?!\\d)`));
	});

	it('of a dye and of a recipe as a reward have no link to a withdrawn thing, on either side', async () => {
		await publish({ ...sample, release: { gameVersion: '1.0' } });
		const [dye, dyed, quest] = ['/en/items/1', '/en/items/2', '/en/guide/tasks/4'];
		const links = async (path: string, to: string) => (await ask(path)).html.includes(`"${to}"`);
		for (const [path, to] of [[dye, dyed], [dyed, dye], [dyed, quest], [quest, dyed]] as const) expect(await links(path, to), `${path} ${to}`).toBe(true);
		const first = await withdraw(whole('item', '1'));
		expect(await links(dyed, dye)).toBe(false);
		expect((await ask(dyed)).html).toContain(m.gap.not_shown);
		await lift(first);
		const second = await withdraw(whole('item', '2'));
		for (const path of [dye, quest]) {
			expect((await ask(path)).status).toBe(200);
			expect(await links(path, dyed), path).toBe(false);
		}
		await lift(second);
		await withdraw(whole('quest', '4'));
		expect(await links(dyed, quest)).toBe(false);
	});

	it('nowhere have its name or a link to it, in any language', async () => {
		await publish(marked);
		const cache: CategoryCache = {};
		const ids = marked.entities.flatMap((e) => entityPath(e, 'en', e.type === 'quest' && e.errandGroup !== null && e.errandGroup.state !== 'not_given') ?? []);
		const paths = (locale: string) => [
			`/${locale}`, ...VIEWS.map((v) => `/${locale}/${v.path}`), ...ids.map((p) => p.replace('/en/', `/${locale}/`)),
			`/${locale}/search?q=${SECRET}`, `/${locale}/search?q=${SECRET.toLowerCase()}&type=item`, `/${locale}/search?q=${ITEM}`, `/${locale}/items?q=${SECRET}`,
			`/${locale}/guide/economy?list=${ITEM}`, `/${locale}/guide/economy?shop=0`, `/${locale}/guide/crafting?by=material&q=${SECRET}`,
			`/${locale}/guide/start?ask=friendship`, `/${locale}/guide/world?article=sample-tale`
		];
		const look = async (locale: string) => {
			const with_: string[] = [];
			let fine = 0;
			for (const path of new Set(paths(locale))) {
				const { html, status } = await ask(path, { articles: sampleArticleSource }, cache);
				// What was searched for stands in the form again.
				const found = html.replaceAll(new RegExp(`"value":"${SECRET}"`, 'gi'), '').replaceAll(new RegExp(`"title":"[^"]*"`, 'g'), '');
				if (status === 200) fine++;
				if (new RegExp(`${SECRET} (name|description)`).test(found) || new RegExp(`/items/${ITEM}(?!\\d)`).test(found)) with_.push(path);
			}
			expect(fine).toBeGreaterThan(20);
			return with_;
		};
		expect((await look('en')).length).toBeGreaterThan(5);
		await withdraw(whole('item', ITEM));
		for (const locale of LOCALES) expect((await look(locale)).filter((p) => p !== `/${locale}/items/${ITEM}`), locale).toEqual([]);
	}, 120_000);

	it('tell a withdrawn name from one that is not confirmed and from one that is not for readers', async () => {
		const named = sample.entities.find((e) => e.type === 'item')!;
		const nameless = { ...named, id: '9001' };
		const withheld = { ...named, id: '9002', nameWithheld: true as const };
		await publish({
			...marked,
			entities: [...marked.entities, nameless, withheld]
		});
		await withdraw(textOf('item', named.id, 'name'));
		const page = await ask(PAGE);
		expect(page.status).toBe(200);
		expect(page.html).toContain(m.notShown.name);
		expect(page.html).toContain(m.notShown.texts);
		// Another text of it is still there.
		expect(page.html).toContain(`${SECRET} description en`);
		expect(page.html).not.toContain(`${SECRET} name`);
		const other = await ask(`/en/items/${nameless.id}`);
		expect(other.html).toContain(m.nameless);
		expect(other.html).not.toContain(m.notShown.texts);
		const list = await ask('/en/items');
		expect(list.html).toContain(m.notShown.name);
		expect(list.html).toContain(m.nameless);
		expect(list.html).toContain(m.notShown.names(1));
		expect(list.html).toContain(m.unnamed(1));
		expect(list.html).toContain(m.notListed(1));
		// These words are different ones, in both languages of the interface. A name that is not confirmed is called the same
		// wherever it is missing: of a thing itself (`nameless`) and of what is named elsewhere (`no_text`).
		for (const language of ['en', 'ja'] as const) {
			const { messages } = messagesFor(language);
			expect(messages.nameless.toLowerCase()).toBe(messages.gap.no_text.toLowerCase());
			expect(new Set([messages.notShown.name, messages.gap.not_shown, messages.gap.no_text, messages.gap.unresolved]).size).toBe(4);
		}
	});

	it('are of one moment, wherever in a request something is withdrawn', async () => {
		const address = '/en/items';
		const seen = new Set<string>();
		let steps = 1;
		await publish(marked);
		const before = (await ask(address)).html;
		const number = await withdraw(whole('item', ITEM));
		const after = (await ask(address)).html;
		expect(after).not.toBe(before);
		await lift(number);
		for (let step = 0; step <= steps; step++) {
			let n = 0;
			let given = '';
			const { html } = await visit(address, store(async () => {
				if (n++ === step) given = await withdraw(whole('item', ITEM));
			}));
			steps = Math.max(steps, n);
			expect([before, after], String(step)).toContain(html);
			seen.add(html);
			if (given) await lift(given);
		}
		expect(steps).toBeGreaterThan(4);
		expect(seen.size).toBe(2);
	}, 60_000);
});

describe('taking withdrawn things out of a record', () => {
	const gone = [{ type: 'item', id: '7' }] as const;
	const ref = { type: 'item', id: '7' };
	const other = { type: 'item', id: '8' };

	it('leaves only that there is something that is not shown', () => {
		const record = {
			target: { state: 'resolved', ref }, kept: { state: 'resolved', ref: other },
			args: [{ state: 'resolved', basis: 'inferred', ref }], marks: [{ group: 'tool', ref }, { group: 'tool', ref: other }],
			output: ref, empty: [null], same: { type: 'quest', id: '7' }
		};
		expect(withoutWithdrawn(record, [...gone])).toEqual({
			target: { state: 'not_shown' }, kept: { state: 'resolved', ref: other },
			args: [{ state: 'not_shown' }], marks: [{ group: 'tool', ref: other }],
			output: 'not_shown', empty: [null], same: { type: 'quest', id: '7' }
		});
	});
	it('does nothing when nothing is withdrawn', () => {
		const record = { target: { state: 'resolved', ref } };
		expect(withoutWithdrawn(record, [])).toBe(record);
	});
	it('is not a word that an export can use', () => {
		expect(LABEL_GAPS).not.toContain('not_shown');
	});
});
