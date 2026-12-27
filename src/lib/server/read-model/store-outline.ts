import { NO_TEXT } from '../../filters.ts';
import type { OutlinedList, Relation } from './outline.ts';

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

/** What to select, from where, in which order. */
export const OUTLINES: Record<OutlinedList, { row: string; from: string; order: string }> = {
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
	quests: {
		row: row('e.entity_id', [
			marks(`jsonb_array_elements(e.payload -> 'objectives') o (value)`, word('goal', `o.value -> 'kind'`)),
			`select ${word('unlock', `'recipe'`)} where jsonb_path_exists(e.payload, '$.recipeUnlocks.value[*]')`
		]),
		from: `from game.entity e where e.release_id = $1 and e.entity_type = 'quest'`,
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
		row: row('e.entity_id', [words('method', '$.systems.emote[*].acquisition.value[*].method')]),
		from: `from game.entity e where e.release_id = $1 and e.systems ? 'emote'`,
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
/** Things that are one of $2 at these places of the payload: each as whether it is named itself. */
const at = (record: string, path: string, named: boolean) =>
	`select ${named} as named from jsonb_path_query(${record}.payload, '${path}.ref.id') t (id) where t.id #>> '{}' = any ($2::text[])`;
/** A condition lists what meets it now; everything else in a slot is named by the record. */
const slots = (record: string, path: string) => [
	at(record, `${path}.target`, true),
	at(record, `${path}.items[*]`, true),
	at(record, `${path}.matches[*]`, false)
];
const entities = (where: string, all: string[]) => `
	select e.entity_id::text as id, e.position, h.named
	from game.entity e cross join lateral (select bool_or(n.named) as named from (${all.join(' union all ')}) n) h
	where e.release_id = $1 and ${where} and h.named is not null`;
const shops = (all: string[]) => `
	select s.position::text as id, s.position, h.named
	from game.shop s cross join lateral (select bool_or(n.named) as named from (${all.join(' union all ')}) n) h
	where s.release_id = $1 and h.named is not null`;
const gifts = (which: string) =>
	entities(OF_PEOPLE, [
		at('e', `$.gifts[*] ? (${which}).direct[*]`, true),
		at('e', `$.gifts[*] ? (${which}).candidates[*]`, false)
	]);

/** What an objective names itself, and what only meets a condition of one. */
const GOALS = [
	at('e', '$.objectives[*].target', true),
	at('e', '$.objectives[*].things[*].target', true),
	at('e', '$.objectives[*].targetMatches[*]', false)
];

/** Rows of `id`, `position` and `named`, one for each record that names one of the things $2. */
export const HOLDERS: Record<Relation, string> = {
	recipe_material: `
		select r.from_id::text as id, min(e.position) as position, bool_or(r.condition ->> 'kind' is distinct from 'condition') as named
		from game.reference r
		join game.entity e on e.release_id = $1 and e.entity_type = r.from_type and e.entity_id = r.from_id
		where r.release_id = $1 and r.kind = 'recipe' and r.to_type = 'item' and r.to_id = any ($2::text[])
		group by r.from_id`,
	gift_liked: gifts('@.preference != "dislike"'),
	gift_disliked: gifts('@.preference == "dislike"'),
	errand_reward: entities(OF_ERRANDS, slots('e', '$.rewards[*][*]')),
	errand_goal: entities(OF_ERRANDS, GOALS),
	quest_goal: entities(`e.entity_type = 'quest'`, GOALS),
	quest_unlock: `
		select r.from_id::text as id, min(e.position) as position, true as named
		from game.reference r
		join game.entity e on e.release_id = $1 and e.entity_type = r.from_type and e.entity_id = r.from_id
		where r.release_id = $1 and r.kind = 'recipe_unlock' and r.to_type = 'item' and r.to_id = any ($2::text[])
		group by r.from_id`,
	shop_merchant: `
		select s.position::text as id, s.position, true as named
		from game.shop s where s.release_id = $1 and s.merchant_ref ->> 'id' = any ($2::text[])`,
	shop_offer: shops([at('s', '$.stock[*].target', true)]),
	shop_cost: shops(slots('s', '$.stock[*].costs[*]')),
	building_material: entities(`e.systems ? 'building'`, slots('e', '$.systems.building[*].materials.value[*][*]')),
	offering_recipient: `
		select r.from_id::text as id, min(e.position) as position, true as named
		from game.reference r
		join game.entity e on e.release_id = $1 and e.entity_type = r.from_type and e.entity_id = r.from_id
		where r.release_id = $1 and r.kind = 'offering' and r.to_type = 'character' and r.to_id = any ($2::text[])
		group by r.from_id`,
	tournament_reward: entities(OF_TOURNAMENTS, slots('e', '$.rewards.value[*].rewards[*]'))
};
