import { conceal, withoutWithdrawn } from '../../src/lib/contracts/conceal.ts';
import type { EntityRef, TextField, TextRow, WebProjection } from '../../src/lib/contracts/web.ts';
import { entityKey } from '../../src/lib/server/read-model/lists.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import type { PageSource } from '../../src/lib/server/read-model/source.ts';
import { withdrawRecord, type Subject } from '../../tools/importer/withdrawals.ts';
import { as, asOwner, type TestDatabase } from './database.ts';

type TextPart = NonNullable<TextRow['part']>;

export const whole = (type: EntityRef['type'], id: string): Subject => ({ ref: { type, id }, field: null, part: null });
export const textOf = (type: EntityRef['type'], id: string, field: TextField, part: TextPart | null = null): Subject => ({ ref: { type, id }, field, part });

export async function withdrawAll(db: TestDatabase, subjects: Subject[]): Promise<string[]> {
	const numbers: string[] = [];
	await as(db, 'space_operator');
	for (const subject of subjects) numbers.push(await withdrawRecord(db, subject, 'a reason of the operator'));
	await asOwner(db);
	return numbers;
}

/** The data as if what is withdrawn had never been in it, and what the pages say about that. */
export function sourceWithout(projection: WebProjection, subjects: Subject[]): PageSource {
	const records = subjects.flatMap((s) => (s.field ? [] : [s.ref]));
	const gone = new Set(records.map(entityKey));
	const isGone = (t: { ref: EntityRef; field: TextField; part: TextPart | null }) =>
		subjects.some(
			(s) =>
				entityKey(s.ref) === entityKey(t.ref) &&
				(s.field === null || (s.field === t.field && (s.part === null || (s.part.kind === t.part?.kind && s.part.position === t.part.position))))
		);
	const { entities, shops } = conceal({ entities: projection.entities, shops: projection.shops });
	const left = {
		...projection,
		...withoutWithdrawn({ entities: entities.filter((e) => !gone.has(entityKey(e))), shops }, records),
		texts: projection.texts.filter((t) => !isGone(t)),
		templates: projection.templates.filter((t) => !isGone(t)),
		dialogues: withoutWithdrawn(conceal(projection.dialogues), records).filter(
			(d) => !isGone({ ref: { type: 'quest', id: d.quest }, field: 'dialogue', part: null }))
	};
	const memory = createMemorySource(left);
	const known = new Map(left.entities.map((e) => [entityKey(e), e]));
	/** Fields of which a text is missing, as far as the record is there. */
	const missing = (ref: EntityRef) =>
		known.has(entityKey(ref))
			? [...projection.texts, ...projection.templates]
					.filter((t) => entityKey(t.ref) === entityKey(ref) && isGone(t))
					.map((t) => (t.part ? 'part' : t.field))
			: [];
	return {
		release: memory.release,
		search: memory.search,
		resultFacts: memory.resultFacts, detail: memory.detail, items: memory.items, entities: memory.entities, facts: memory.facts, count: memory.count,
		questOutline: memory.questOutline, records: memory.records, progressions: memory.progressions,
		progressionRecords: memory.progressionRecords, errandOutline: memory.errandOutline, errands: memory.errands,
		systemItems: memory.systemItems, systemsOf: memory.systemsOf, sales: memory.sales, goods: memory.goods, outline: memory.outline,
		things: memory.things, itemMethods: memory.itemMethods, allNames: memory.allNames, holders: memory.holders, held: memory.held, shopOutline: memory.shopOutline, collectionOutline: memory.collectionOutline, shops: memory.shops, openings: memory.openings, songs: memory.songs, tiles: memory.tiles,
		withDialogue: memory.withDialogue,
		dialogue: async (quest, locale) =>
			(await memory.dialogue(quest, locale)) ?? (projection.dialogues.some((d) => d.quest === quest) ? 'not_shown' : null),
		notShown: async (ref) => gone.has(entityKey(ref)) && projection.entities.some((e) => entityKey(e) === entityKey(ref)),
		words: async (wanted, locale) => ({
			...(await memory.words(wanted, locale)),
			notShown: [...wanted.own, ...wanted.named].flatMap((ref) => {
				const fields = missing(ref);
				return fields.length > 0 ? [{ id: ref.id, name: fields.includes('name') || (ref.type === 'announcement' && fields.includes('title')) }] : [];
			})
		}),
		names: async (filter, locale, offset, limit) => {
			const all = await memory.names(filter, locale, 0, 1_000_000);
			const found = await memory.names(filter, locale, offset, limit);
			return { ...found, notShown: all.ids.slice(all.named).filter((id) => missing({ type: filter.type, id }).includes('name')) };
		}
	};
}
