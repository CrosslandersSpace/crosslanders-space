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
		const without = {
			...marked,
			entities: marked.entities.filter((e) => e !== landmark).map((e) => JSON.parse(JSON.stringify(e), (_, v: { ref?: { type: string; id: string } } | null) =>
				v?.ref?.type === 'landmark' && v.ref.id === landmark.id ? { state: 'unavailable' } : v) as typeof e),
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

	it('nowhere have its name or a link to it, in any language', async () => {
		await publish(marked);
		const cache: CategoryCache = {};
		const ids = marked.entities.flatMap((e) => entityPath(e, 'en', e.type === 'quest' && e.errandGroup !== null && e.errandGroup.state !== 'not_given') ?? []);
		const paths = (locale: string) => [
			`/${locale}`, ...VIEWS.map((v) => `/${locale}/${v.path}`), ...ids.map((p) => p.replace('/en/', `/${locale}/`)),
			`/${locale}/search?q=${SECRET}`, `/${locale}/search?q=${SECRET.toLowerCase()}&type=item`, `/${locale}/search?q=${ITEM}`, `/${locale}/items?q=${SECRET}`,
			`/${locale}/guide/quests?map=1`, `/${locale}/guide/economy?list=${ITEM}`, `/${locale}/guide/crafting?by=material&q=${SECRET}`,
			`/${locale}/guide/start?place=village`, `/${locale}/guide/world?article=sample-tale`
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
		expect(page.html).toContain(m.notShown.name(named.id));
		expect(page.html).toContain(m.notShown.texts);
		// Another text of it is still there.
		expect(page.html).toContain(`${SECRET} description en`);
		expect(page.html).not.toContain(`${SECRET} name`);
		const other = await ask(`/en/items/${nameless.id}`);
		expect(other.html).toContain(m.nameless(nameless.id));
		expect(other.html).not.toContain(m.notShown.texts);
		const list = await ask('/en/items');
		expect(list.html).toContain(m.notShown.name(named.id));
		expect(list.html).toContain(m.nameless(nameless.id));
		expect(list.html).toContain(m.notShown.names(1));
		expect(list.html).toContain(m.unnamed(1));
		expect(list.html).toContain(m.notListed(1));
		// The three words are different ones, in both languages of the interface.
		for (const language of ['en', 'ja'] as const) {
			const { messages } = messagesFor(language);
			expect(new Set([messages.notShown.name('1'), messages.nameless('1'), messages.gap.not_shown, messages.gap.no_text, messages.gap.unresolved]).size).toBe(5);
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
