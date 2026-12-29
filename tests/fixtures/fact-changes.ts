import type { EntityRef, Objective, Quantity, Slot, Target, WebItem, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import type { Article, SourceField } from '../../src/lib/contracts/articles.ts';
import { seenIn, blocksToReview } from '../../src/lib/server/editorial/show.ts';
import { createArticleSource } from '../../src/lib/server/editorial/source.ts';
import { readGuide } from '../../src/lib/server/editorial/guide.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { mentionsIn } from '../../src/lib/server/read-model/texts.ts';
import type { PageSource } from '../../src/lib/server/read-model/source.ts';

/* What can happen to a fact between two releases. Every source of pages must judge it the same way. */

const to = (type: EntityRef['type'], id: string): Target => ({ state: 'resolved', ref: { type, id } });
const amount = (value: number): Quantity => ({ state: 'given', value });
const NONE: Quantity = { state: 'not_given' };
const quest: EntityRef = { type: 'quest', id: '81' };
const ITEM: EntityRef = { type: 'item', id: '2' };
const LABELS: WebProjection['labels'] = [{ label: 901, locale: 'en', text: 'Wood' }, { label: 902, locale: 'en', text: 'Stone' }, { label: 903, locale: 'ja', text: '架空' }];

type Over = Partial<Objective>;
const base = sample.entities.flatMap((e) => (e.type === 'quest' ? e.objectives : []))[0]!;
const aim = (over: Over): Objective => ({ ...base, target: to('item', '1'), targetTags: [], quantity: NONE, things: null, numbers: null, ...over });
const release = (entity: EntityRef, over: Partial<WebQuest> | Partial<WebItem>): WebProjection => {
	const entities = sample.entities.map((e) => (e.type === entity.type && e.id === entity.id ? ({ ...e, ...over } as typeof e) : e));
	// A release has the labels that it uses, and no others.
	const used = new Set(mentionsIn([entities, sample.shops], []).labels);
	return { ...sample, release: { gameVersion: '1.0' }, entities, labels: [...sample.labels, ...LABELS].filter((l) => used.has(l.label)) };
};
const goals = (...over: Over[]) => release(quest, { objectives: over.map(aim) });
const counted = (value: number) => goals({ required: { value, basis: 'client' } });
const rewards = (...slots: Slot[]) => release(quest, { rewards: slots.map((s) => [s]) });
const slot = (over: object = {}): Slot => ({ kind: 'target', target: to('item', '1'), conditional: false, tags: [], quantity: amount(1), ...over }) as Slot;
const price = (cost: Slot) =>
	release(ITEM, { acquisition: [{ method: 'buy', viaKind: 'merchant', via: to('character', '3'), match: 'item', level: null, quantity: NONE, costs: [cost] }] });
const shop = (...quantities: Quantity[]) => ({
	...sample,
	release: { gameVersion: '1.0' },
	shops: [{ ...sample.shops[0]!, stock: quantities.map((quantity) => ({ ...sample.shops[0]!.stock[0]!, quantity })) }]
});
const song = (id: string) => ({ slot: 'song', subject: null, relation: 'is', target: to('item', id) }) as const;
const count = (value: number) => ({ slot: 'quantity', subject: null, quantity: amount(value), unit: 'unknown' }) as const;
const labelled = (label: number) => ({ slot: 'offered_condition', subject: null, relation: 'any', label: { state: 'resolved', label } }) as const;
const without = (projection: WebProjection, { type, id }: EntityRef): WebProjection => {
	const isOther = (ref: EntityRef) => ref.type !== type || ref.id !== id;
	const { entities, texts, templates } = projection;
	// What other records say of it leads nowhere then.
	const unresolved = <T>(value: T): T =>
		JSON.parse(JSON.stringify(value), (_, v) => (v?.state === 'resolved' && v.ref && !isOther(v.ref) ? { state: 'unresolved' } : v));
	return { ...projection, entities: unresolved(entities.filter(isOther)), texts: texts.filter((t) => isOther(t.ref)), templates: templates.filter((t) => isOther(t.ref)) };
};
/** As an export that did not have the field yet: there is not even a null. */
const cut = (projection: WebProjection, ...fields: (keyof Objective)[]) => {
	const copy = structuredClone(projection);
	for (const e of copy.entities) if (e.type === 'quest') for (const o of e.objectives) for (const f of fields) delete (o as Partial<Objective>)[f];
	return copy;
};

export type FactChange = {
	name: string;
	about: EntityRef;
	field: SourceField;
	first: WebProjection;
	next: WebProjection;
	/** null: nothing to say. */
	because: 'changed' | 'gone' | 'new_information' | null;
	/** The fields that the editors are told. */
	at?: string[];
};
const of = (field: SourceField, about: EntityRef) => (name: string, first: WebProjection, next: WebProjection, because: FactChange['because'], at?: string[]): FactChange => ({
	name, about, field, first, next, because, ...(at ? { at } : {})
});
const objectives = of('quest.objectives', quest);
const reward = of('quest.rewards', quest);
const prices = of('item.prices', ITEM);
const goods = of('character.shop', { type: 'character', id: '3' });

const plain = goals({ quantity: amount(4) });
const more = goals({ quantity: amount(4), things: [song('2')], numbers: [count(3)] });
export const FACT_CHANGES: FactChange[] = [
	objectives('nothing', more, more, null),
	objectives('a new field', cut(plain, 'things', 'numbers'), more, 'new_information', ['value.rows.0.numbers', 'value.rows.0.things']),
	objectives('a new field in which nothing is proven', plain, goals({ quantity: amount(4), things: [], numbers: [] }), null),
	objectives('a new field, and another value in an old one', plain, goals({ quantity: amount(5), numbers: [count(3)] }), 'changed', ['value.rows.0.numbers', 'value.rows.0.quantity.value']),
	objectives('a new field, and an old value gone', plain, goals({ numbers: [count(3)] }), 'changed'),
	objectives('a value where there was a gap', goals({}), goals({ quantity: amount(4) }), 'new_information', ['value.rows.0.quantity.state', 'value.rows.0.quantity.value']),
	objectives('a target where there was a gap', goals({ target: { state: 'unresolved' } }), goals({}), 'new_information', ['value.rows.0.target.ref', 'value.rows.0.target.state']),
	objectives('another gap', goals({ target: { state: 'unresolved' } }), goals({ target: { state: 'not_given' } }), null),
	objectives('a gap where there was a target', goals({}), goals({ target: { state: 'unresolved' } }), 'changed'),
	objectives('a gap where there was a number', goals({ quantity: amount(4) }), goals({}), 'changed'),
	objectives('another target', goals({}), goals({ target: to('item', '2') }), 'changed', ['value.rows.0.target.ref.id']),
	objectives('one more proven value', goals({ numbers: [count(3)] }), goals({ numbers: [count(5), count(3)] }), 'new_information', ['value.rows.0.numbers']),
	objectives('another proven value', goals({ numbers: [count(3)] }), goals({ numbers: [count(5)] }), 'changed'),
	objectives('another proven value beside a new one', goals({ numbers: [count(3)] }), goals({ numbers: [count(5), count(6)] }), 'changed'),
	objectives('a proven value gone', goals({ things: [song('1'), song('2')] }), goals({ things: [song('1')] }), 'changed'),
	objectives('all proven values gone', goals({ things: [song('1')] }), goals({ things: [] }), 'changed'),
	objectives('the field gone', more, cut(more, 'things'), 'changed', ['value.rows.0.things']),
	objectives('an old gap and its field gone', plain, cut(plain, 'things'), null),
	objectives('one more objective', goals({}), goals({}, {}), 'changed'),
	objectives('one objective less', goals({}, {}), goals({}), 'changed'),
	objectives('a new value with a label that has no English word', plain, goals({ quantity: amount(4), things: [labelled(903)] }), 'new_information'),
	objectives('another label', goals({ things: [labelled(901)] }), goals({ things: [labelled(902)] }), 'changed'),
	objectives('a label that lost its English word', goals({ things: [labelled(901)] }), goals({ things: [labelled(903)] }), 'changed'),
	objectives(
		'a nameless label that has a number now',
		goals({ targetTags: [{ role: 'any', state: 'no_text' } as never] }),
		goals({ targetTags: [{ role: 'any', state: 'no_text', label: 909 }] }),
		null
	),
	objectives('a nameless label with another role', goals({ targetTags: [{ role: 'any', state: 'no_text', label: 909 }] }), goals({ targetTags: [{ role: 'no', state: 'no_text', label: 909 }] }), 'changed'),
	objectives('a number of the quest log where the files state none', goals({}), counted(3), 'new_information', ['value.rows.0.required']),
	objectives('another number of the quest log', counted(3), counted(4), 'changed', ['value.rows.0.required.value']),
	objectives('the number of the quest log gone', counted(3), goals({}), 'changed', ['value.rows.0.required']),
	objectives('another kind of objective', goals({ kind: 'deliver' }), goals({ kind: 'craft' }), 'changed', ['value.rows.0.kind']),
	objectives('a kind that was not kept yet', cut(goals({}), 'kind'), goals({}), null),
	objectives('no record', plain, without(plain, quest), 'gone'),
	of('quest.accept_condition', quest)('a state that nobody knew', release(quest, { acceptCondition: 'unknown' }), release(quest, { acceptCondition: 'not_read' }), 'changed', ['state']),
	of('quest.giver', quest)('a value of which nothing is known any more', release(quest, { giver: to('character', '3') }), release(quest, { giver: { state: 'unresolved' } }), 'changed', ['state']),
	reward('rewards in another order that say more', rewards(slot({ quantity: NONE }), slot({ target: to('item', '2') })), rewards(slot({ target: to('item', '2') }), slot()), 'new_information'),
	// The first one says less, and could stand for both of the new ones.
	reward('rewards of which one could be either', rewards(slot({ quantity: NONE }), slot({ quantity: amount(2) })), rewards(slot({ quantity: amount(2) }), slot({ quantity: amount(3) })), 'new_information'),
	reward('one more reward', rewards(slot()), rewards(slot(), slot({ target: to('item', '2') })), 'changed'),
	reward('a reward for another one', rewards(slot(), slot({ quantity: amount(2) })), rewards(slot(), slot({ quantity: amount(3) })), 'changed'),
	prices('another price', price(slot({ quantity: amount(9) })), price(slot({ quantity: amount(8) })), 'changed'),
	prices('a condition that is described now', price(slot({ conditional: true, tags: null })), price(slot({ conditional: true, tags: [{ role: 'any', state: 'resolved', label: 901 }] })), 'new_information'),
	prices(
		'a condition that is described now, and its items not repeated',
		price({ kind: 'condition', tags: null, matches: [to('item', '1')], quantity: NONE }),
		price({ kind: 'condition', tags: [{ role: 'any', state: 'resolved', label: 901 }], matches: [], quantity: NONE }),
		'new_information'
	),
	prices('a condition', price(slot()), price(slot({ conditional: true })), 'changed'),
	goods('a quantity where there was none', shop(NONE), shop(amount(2)), 'new_information'),
	goods('goods in another order', shop(amount(1), amount(2)), shop(amount(2), amount(1)), null),
	goods('one good less', shop(amount(1), amount(2)), shop(amount(1)), 'changed')
];

export const seenOf = async (source: PageSource, { about, field }: FactChange) => (await seenIn(source, async () => null, [{ fact: { about, field } }]))[0]!;
/** What the editors are told of a sentence that was written from it, and whether readers still see it. */
export async function judge(source: PageSource, { about, field }: FactChange, seen: string) {
	const article: Article = {
		id: 'judged', view: 'G01', subject: 'friendship', revision: 1, sections: [],
		summary: { id: 'judged-summary', kind: 'text', confirmed: true, rests: [{ fact: { about, field }, seen }] },
		words: [{ locale: 'ja', revision: 1, approval: 'approved', title: 'x', titles: {}, texts: { 'judged-summary': ['x'] } }]
	};
	const [found, ...others] = await blocksToReview([article], source, async () => null);
	const guide = await readGuide(createArticleSource([article]), source, 'ja', { ask: 'friendship', show: null });
	return { others: others.length, because: found?.because ?? null, at: found?.sources?.flatMap((s) => [...s.added, ...s.changed]).sort() ?? [], shown: JSON.stringify(guide).includes('"kind":"text"') };
}
export const wantedOf = ({ because, at }: FactChange) => ({ others: 0, because, shown: because === null || because === 'new_information', ...(at ? { at: [...at].sort() } : {}) });
