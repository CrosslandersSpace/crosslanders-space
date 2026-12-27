/** Adds what the export says about characters, and what the set pieces say about furniture. Everything is invented. */
import type { Fixture } from './package.ts';
import { withRecorded } from './recorded.ts';
import { claim } from './systems.ts';

type Row = Record<string, unknown>;
const text = (states_it: boolean): Row => ({ kind: states_it ? 'game_text' : 'definition_text', states_it, text_key: 'IntNature', reference_state: 'resolved' });
const hint = (kind: string): Row => ({ kind, states_it: false });
export const nature = (attribute: string, state: string, evidence_class: string | null, evidence: Row[] | null, reasons: string[] = []): Row =>
	claim(state, { attribute, evidence_class, evidence }, reasons, evidence ? 'resolved' : 'not_applicable');
export const relation = (kind: string, character_id: number | null, quests: number[], over: Row = {}): Row => ({
	...claim(
		'confirmed_source',
		{
			attribute: 'I30.05',
			relation: kind,
			evidence_class: 'config_reference',
			character: { character_id, reference_state: character_id === null ? 'unresolved' : 'resolved' },
			quests: quests.map((quest_id) => ({ quest_id, reference_state: 'resolved' })),
			quests_not_in_package: 1
		},
		character_id === null ? ['other_without_character_binding'] : [],
		character_id === null ? 'unresolved' : 'resolved'
	),
	...over
});
export const sharedName = (...ids: number[]): Row =>
	claim(
		'candidate',
		{
			attribute: 'I30.05',
			relation: 'shares_name_key_with',
			evidence_class: 'same_name_key',
			characters: ids.map((character_id) => ({ character_id, reference_state: 'resolved' })),
			same_figure: 'not_stated'
		},
		['same_name_key_identity_not_stated'],
		'resolved'
	);

/** Character 21 gives quest 31, in whose texts 21, 22 and somebody without an ID speak. Its objectives do not name 22. */
export function withLore(f: Fixture): void {
	withRecorded(f);
	const d = f.datasets;
	const [person, stranger] = d.characters!;
	const [one] = d.quests!;
	Object.assign(one!, { giver: 'int_trader', giver_id: 21, ...(one!.giver_ref !== undefined && { giver_ref: { type: 'character', reference_state: 'resolved', ref: { dataset: 'characters', id: 21, field: 'name' } } }) });
	one!.connections = claim('confirmed_source', { attribute: 'I30.04', connections_of: 'quest', evidence_class: 'config_reference', shown_by: ['speaker_refs', 'completion_requires'] }, ['speaker_without_character_binding'], 'unresolved');
	Object.assign(person!, {
		person: nature('I30.02', 'confirmed_source', 'game_text', [hint('tag'), text(true), text(false)]),
		connections: [claim('confirmed_source', { attribute: 'I30.04', connections_of: 'friendship', evidence_class: 'config_reference', progression: { progression_id: 51, reference_state: 'resolved' } }, ['text_not_checked'], 'resolved')],
		relations: [relation('speaks_in_quest_of', 22, [31]), relation('speaks_in_quest_of', null, [31]), relation('target_in_quest_of', 22, [31]), sharedName(22)]
	});
	stranger!.spirit = nature('I30.03', 'candidate', 'tag', [hint('tag'), hint('internal_name')], ['only_an_unexplained_tag_says_it']);
	const lamp = d.items![1]!;
	lamp.placement.stands_on_in_set_pieces = { state: 'candidate', counts: { furniture: 2, no_item: 3 } };
	lamp.footprint.boxes_in_set_pieces = { state: 'candidate', counts: { as_given: 4, quarter_turn: 1, same_either_way: 0, differs: 0, turn_agrees: 5, turn_contradicts: 0 } };
}
