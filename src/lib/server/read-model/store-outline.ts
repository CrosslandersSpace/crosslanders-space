import { NO_TEXT, type Deal, type FilteredList } from '../../filters.ts';
import { ACTIVITY_PARTS } from '../../contracts/recorded.ts';
import type { Relation } from './outline.ts';

/*
 * The marks and the names of `outline.ts`, asked from the store. $1 is always the release. The marks of a
 * list are the same for a whole release, so they are asked for once. Each query gives rows of the export's order.
 */

/** Marks from a JSON array, one for each of its values. */
const marks = (from: string, mark: string, where = 'true') =>
	`select ${mark} as mark from ${from} where ${where}`;
const label = (group: string, value: string) =>
	`jsonb_build_object('group', ${group}) || case when ${value} ? 'label' then jsonb_build_object('label', ${value} -> 'label', 'nameless', ${value} ->> 'state' = '${NO_TEXT}') else jsonb_build_object('word', '${NO_TEXT}') end`;
const word = (group: string, value: string) => `jsonb_build_object('group', '${group}', 'word', ${value})`;
const row = (id: string, all: string[]) =>
	`jsonb_build_object('id', ${id}, 'marks', (select coalesce(jsonb_agg(m.mark), '[]') from (${all.join(' union all ')}) m))`;
const resolved = (value: string) => `${value} ->> 'state' = 'resolved'`;
/** A label, with or without a name. */
const labelled = (value: string) => `${value} ->> 'state' in ('resolved', '${NO_TEXT}')`;

const resource = (path: string, group: string, where = 'true') =>
	marks(
		`jsonb_path_query(e.payload, '$.systems.resource[*].${path}.value[*]') v (value)`,
		label(group, 'v.value'),
		`${labelled('v.value')} and ${where}`
	);

/** Closed words at a place of the payload. One that the site does not know is no mark. */
const words = (group: string, path: string) =>
	marks(`jsonb_path_query(e.payload, '${path} ? (@ != null && @ != "unknown")') w (value)`, word(group, 'w.value'));
const unmarked = (type: string) => ({
	row: `jsonb_build_object('id', e.entity_id, 'marks', '[]'::jsonb)`,
	from: `from game.entity e where e.release_id = $1 and e.entity_type = '${type}'`,
	order: 'e.position'
});

/** What a thing is in trade, and where its record says so. */
const DEALT: [Deal, string][] = [
	['buy', `jsonb_path_exists(e.payload, '$.acquisition[*] ? (@.method == "buy")')`],
	['sell', `e.payload -> 'sell' <> '[]'`],
	['exchange', `jsonb_path_exists(e.payload, '$.uses[*] ? (@.use == "buy" && @.match != "tags")')`],
	['exchange_condition', `jsonb_path_exists(e.payload, '$.uses[*] ? (@.use == "buy" && @.match == "tags")')`]
];

/** What to select, from where, in which order. */
export const OUTLINES: Record<FilteredList, { row: string; from: string; order: string }> = {
	recipes: {
		row: row('e.entity_id', [
			marks(
				`jsonb_array_elements(i.payload -> 'classification') c (value)`,
				label(`c.value ->> 'kind'`, `(c.value -> 'label')`),
				labelled(`(c.value -> 'label')`)
			),
			marks(
				`jsonb_array_elements(e.payload -> 'options') o (value)`,
				`jsonb_build_object('group', 'station', 'ref', o.value #> '{station,ref}')`,
				resolved(`(o.value -> 'station')`)
			)
		]),
		from: `from game.entity e
			left join game.entity i on i.release_id = $1 and i.entity_type = 'item'
				and e.output_ref ->> 'type' = 'item' and i.entity_id = e.output_ref ->> 'id'
			where e.release_id = $1 and e.entity_type = 'recipe'`,
		order: 'e.position'
	},
	people: {
		row: row('e.entity_id', [
			`select ${word('role', `'gifts'`)} as mark where jsonb_path_exists(e.payload, '$.gifts[*] ? (@ != null)')`,
			`select ${word('role', `'levels'`)} where jsonb_path_exists(e.payload, '$.progressions[*]')`,
			`select ${word('role', `'quests'`)} where exists (select from game.entity q where q.release_id = $1 and q.giver_id = e.entity_id)`,
			`select ${word('role', `'shop'`)} where exists (select from game.shop s where s.release_id = $1 and s.merchant_ref ->> 'id' = e.entity_id)`
		]),
		from: `from game.entity e where e.release_id = $1 and e.entity_type = 'character'`,
		order: 'e.position'
	},
	errands: {
		row: row('e.entity_id', [
			`select ${label(`'errand_list'`, 'e.errand_group')} as mark where ${labelled('e.errand_group')}`,
			`select jsonb_build_object('group', 'quest_kind', 'questKind', e.quest_kind)`,
			marks(`jsonb_array_elements(e.payload -> 'objectives') o (value)`, word('goal', `o.value -> 'kind'`))
		]),
		from: 'from game.entity e where e.release_id = $1 and e.errand_group is not null',
		order: 'e.position'
	},
	shops: {
		row: `jsonb_build_object('id', s.position::text, 'marks', '[]'::jsonb)`,
		from: 'from game.shop s where s.release_id = $1',
		order: 's.position'
	},
	resources: {
		row: row('e.entity_id', [
			resource('classes', `v.value ->> 'group'`, `v.value ->> 'group' <> 'unknown'`),
			resource('season', `'season'`),
			resource('rarity', `'rarity'`)
		]),
		from: `from game.entity e where e.release_id = $1 and e.systems ? 'resource'`,
		order: 'e.position'
	},
	harvest: {
		row: row('e.entity_id', [
			marks(
				`jsonb_path_query(e.payload, '$.systems.harvestSource[*].tool.value') t (value)`,
				`jsonb_build_object('group', 'tool', 'ref', t.value -> 'ref')`,
				resolved('t.value')
			)
		]),
		from: `from game.entity e where e.release_id = $1 and e.systems ? 'harvestSource'`,
		order: 'e.position'
	},
	goods: {
		row: row('e.entity_id', [
			...DEALT.map(([deal, where]) => `select ${word('deal', `'${deal}'`)} as mark where ${where}`),
			`select distinct ${word('method', `a.value -> 'method'`)} from jsonb_array_elements(e.payload -> 'acquisition') a (value)`
		]),
		from: `from game.entity e where e.release_id = $1 and e.entity_type = 'item' and (${DEALT.map(([, where]) => where).join(' or ')})`,
		order: 'e.position'
	},
	sales: {
		row: row('e.entity_id', [
			marks(
				`jsonb_path_query(e.payload, '$.sell[*][*].target') t (value)`,
				`jsonb_build_object('group', 'gives', 'ref', t.value -> 'ref')`,
				resolved('t.value')
			)
		]),
		from: `from game.entity e where e.release_id = $1 and e.entity_type = 'item' and e.payload -> 'sell' <> '[]'`,
		order: 'e.position'
	},
	buildings: {
		row: row('e.entity_id', [
			marks(
				`jsonb_array_elements(e.payload -> 'classification') c (value)`,
				label(`c.value ->> 'kind'`, `(c.value -> 'label')`),
				labelled(`(c.value -> 'label')`)
			)
		]),
		from: `from game.entity e where e.release_id = $1 and e.systems ? 'building'`,
		order: 'e.position'
	},
	offerings: {
		row: row('e.entity_id', [words('recipient_kind', '$.systems.offering[*].recipients.value.kinds[*]')]),
		from: `from game.entity e where e.release_id = $1 and e.systems ? 'offering'`,
		order: 'e.position'
	},
	emotes: {
		row: row('e.entity_id', [
			words('method', '$.systems.emote[*].acquisition.value[*].method'),
			`select ${word('emote_kind', `'several'`)} where jsonb_path_exists(e.payload, '$.systems.emote[*].motion ? (@.persons > 1)')`,
			`select ${word('emote_kind', `'music'`)} where jsonb_path_exists(e.payload, '$.systems.emote[*].motion ? (@.music == true)')`
		]),
		from: `from game.entity e where e.release_id = $1 and e.systems ? 'emote'`,
		order: 'e.position'
	},
	events: {
		row: row(
			'e.entity_id',
			ACTIVITY_PARTS.map((part) => `select ${word('event_part', `'${part}'`)} as mark where jsonb_path_exists(e.payload, '$.activity.${part}.value ? (@ != null)')`)
		),
		from: `from game.entity e where e.release_id = $1 and e.entity_type = 'announcement' and jsonb_typeof(e.payload -> 'activity') = 'object'`,
		order: 'e.position'
	},
	tournaments: unmarked('tournament'),
	landmarks: unmarked('landmark'),
	tutorials: {
		row: row('e.entity_id', [words('input', '$.texts.value[*].messages[*].inputs[*]')]),
		from: `from game.entity e where e.release_id = $1 and e.entity_type = 'tutorial'`,
		order: 'e.position'
	}
};

const OF_PEOPLE = `e.entity_type = 'character'`;
const OF_TOURNAMENTS = `e.entity_type = 'tournament'`;
const OF_ERRANDS = 'e.errand_group is not null';
/** Things that are one of $2 at these places of the payload, each with whether it is named itself. */
const at = (record: string, path: string, named: boolean) =>
	`select t.id #>> '{}' as thing, ${named} as named from jsonb_path_query(${record}.payload, '${path}.ref.id') t (id) where t.id #>> '{}' = any ($2::text[])`;
/** A condition lists what meets it now; everything else in a slot is named by the record. */
const slots = (record: string, path: string) => [
	at(record, `${path}.target`, true),
	at(record, `${path}.items[*]`, true),
	at(record, `${path}.matches[*]`, false)
];
const entities = (where: string, all: string[]) => `
	select e.entity_id::text as id, e.position, h.thing, h.named
	from game.entity e cross join lateral (${all.join(' union all ')}) h
	where e.release_id = $1 and ${where}`;
const shops = (all: string[]) => `
	select s.position::text as id, s.position, h.thing, h.named
	from game.shop s cross join lateral (${all.join(' union all ')}) h
	where s.release_id = $1`;
const gifts = (which: string) =>
	entities(OF_PEOPLE, [
		at('e', `$.gifts[*] ? (${which}).direct[*]`, true),
		at('e', `$.gifts[*] ? (${which}).candidates[*]`, false)
	]);

/** What an objective names itself, and what only meets a condition of one. */
const GOALS = [
	at('e', '$.objectives[*].target', true),
	at('e', '$.objectives[*].things[*].target', true),
	at('e', '$.objectives[*].named[*] ? (@.as == "counterpart").target', true),
	at('e', '$.objectives[*].targetMatches[*]', false)
];

/** Which kind of reference says it, if every naming is one. */
const references = (kind: string, to: string, named = 'true') => `
	select r.from_id::text as id, e.position, r.to_id::text as thing, ${named} as named
	from game.reference r
	join game.entity e on e.release_id = $1 and e.entity_type = r.from_type and e.entity_id = r.from_id
	where r.release_id = $1 and r.kind = '${kind}' and r.to_type = '${to}' and r.to_id = any ($2::text[])`;

/** Rows of `id`, `position`, `thing` and `named` for the records that name one of the things $2. One can have several rows, also for one thing. */
const NAMINGS: Record<Relation, string> = {
	recipe_material: references('recipe', 'item', `r.condition ->> 'kind' is distinct from 'condition'`),
	gift_liked: gifts('@.preference != "dislike"'),
	gift_disliked: gifts('@.preference == "dislike"'),
	errand_reward: entities(OF_ERRANDS, slots('e', '$.rewards[*][*]')),
	errand_goal: entities(OF_ERRANDS, GOALS),
	quest_goal: entities(`e.entity_type = 'quest'`, GOALS),
	quest_unlock: references('recipe_unlock', 'item'),
	shop_merchant: `
		select s.position::text as id, s.position, s.merchant_ref ->> 'id' as thing, true as named
		from game.shop s where s.release_id = $1 and s.merchant_ref ->> 'id' = any ($2::text[])`,
	shop_offer: shops([at('s', '$.stock[*].target', true)]),
	shop_cost: shops(slots('s', '$.stock[*].costs[*]')),
	building_material: entities(`e.systems ? 'building'`, slots('e', '$.systems.building[*].materials.value[*][*]')),
	offering_recipient: references('offering', 'character'),
	tournament_reward: entities(OF_TOURNAMENTS, slots('e', '$.rewards.value[*].rewards[*]'))
};

/** Rows of `id`, `position` and `named`, one for each record that names one of the things $2. */
export const holdersOf = (relation: Relation) =>
	`select n.id, min(n.position) as position, bool_or(n.named) as named from (${NAMINGS[relation]}) n group by n.id`;
/** The same for each of the things. */
export const heldOf = (relation: Relation) =>
	`select n.thing, n.id, min(n.position) as position, bool_or(n.named) as named from (${NAMINGS[relation]}) n group by n.thing, n.id`;
