/** Persons, spirits, connections and relations in a product export. PRIVATE like `source.ts`. */
import { count, id, key, list, nullable, object, oneOf, optional, flag, type Decoded } from './decode.ts';
import { claimed, referenceState, thing } from './claim-source.ts';

const EVIDENCE = ['game_text', 'tag', 'internal_name'] as const;
const nature = (attribute: string) =>
	optional(
		nullable(
			claimed({
				attribute: oneOf([attribute]),
				evidence_class: nullable(oneOf(EVIDENCE)),
				evidence: nullable(
					list(
						object({
							kind: oneOf([...EVIDENCE, 'definition_text']),
							states_it: flag,
							text_key: optional(nullable(key)),
							reference_state: optional(oneOf(['resolved', 'unavailable']))
						})
					)
				)
			})
		)
	);

const configReference = nullable(oneOf(['config_reference']));
const other = object({ character_id: nullable(id), reference_state: referenceState });

export const characterLore = {
	person: nature('I30.02'),
	spirit: nature('I30.03'),
	connections: optional(
		nullable(
			list(
				claimed({
					attribute: oneOf(['I30.04']),
					connections_of: nullable(oneOf(['friendship'])),
					evidence_class: configReference,
					progression: nullable(object({ progression_id: nullable(id), reference_state: referenceState }))
				})
			)
		)
	),
	relations: optional(
		nullable(
			list(
				claimed({
					attribute: oneOf(['I30.05']),
					relation: oneOf(['speaks_in_quest_of', 'target_in_quest_of', 'gives_quest_in_friendship_of', 'shares_name_key_with', 'same_key_and_looks_as_target_in']),
					evidence_class: nullable(oneOf(['config_reference', 'same_name_key', 'same_name_key_and_model'])),
					/** With quests. */
					character: optional(nullable(other)),
					quests: optional(nullable(list(object({ quest_id: id, reference_state: oneOf(['resolved']) })))),
					/** Goes no further: it is about quests that are not published. */
					quests_not_in_package: optional(nullable(count)),
					/** Of a shared name. */
					characters: optional(nullable(list(other))),
					same_figure: optional(nullable(oneOf(['not_stated']))),
					/** Whether it can tell what happens in a story. */
					spoiler: optional(nullable(flag))
				})
			)
		)
	),
	/** What is said about a gift. A thing, a person, one of several, or what has the tags. */
	gift_reactions: optional(
		nullable(
			claimed({
				reactions: nullable(
					list(
						object({
							...thing,
							/** A spirit can be meant, and that is a character. */
							character_id: optional(nullable(id)),
							choice: nullable(list(object({ item_id: nullable(id), character_id: optional(nullable(id)), reference_state: referenceState }))),
							one_of: list(list(object({ text_key: nullable(key), reference_state: oneOf(['resolved', 'unavailable']) })))
						})
					)
				)
			})
		)
	)
};

/** Which fields of the same quest have a reference. */
export const questConnections = optional(
	nullable(
		claimed({
			attribute: oneOf(['I30.04']),
			connections_of: nullable(oneOf(['quest'])),
			evidence_class: configReference,
			shown_by: nullable(list(oneOf(['giver_ref', 'speaker_refs', 'progression_levels', 'completion_requires'])))
		})
	)
);

export type CharacterLoreSource = { [K in keyof typeof characterLore]: Decoded<(typeof characterLore)[K]> };
export type NatureSource = NonNullable<CharacterLoreSource['person']>;
export type QuestConnectionsSource = Decoded<typeof questConnections>;
