/** Fields that exports got after their datasets existed. PRIVATE like `source.ts`. */
import { BUILDING_AREAS, FOUND_HOW, LIMIT_MEANINGS, LIMIT_REASONS, LIMIT_STATES, PERIOD_MEANINGS, PERIOD_SOURCES, PERIODS, SALE_UNLOCKS, TRADE_MARKS, COOPERATION_MARKS } from '../../src/lib/contracts/recorded.ts';
import { count, flag, id, ignored, key, list, nullable, object, oneOf, optional, type Decoded, type Decoder } from './decode.ts';
import { claimed, itemRef, referenceState, thing } from './claim-source.ts';
import { Rejected } from './problems.ts';

/** What no file has said so far. A value there is news, so it holds the package. */
export const nothing: Decoder<null> = (v, at, ctx) => {
	if (v !== null) ctx.problems.hold('unknown_value', at);
	return null;
};
const variants = <S extends Record<string, Decoder<unknown>>>(shape: S) => optional(list(claimed({ config_items: count, ...shape })));
const numbers = nullable(oneOf(['given_not_understood']));
const textRef = object({ text_key: nullable(key), reference_state: oneOf(['resolved', 'unavailable']) });
const texts = nullable(list(textRef));
const open = nullable(oneOf(['unknown']));

/** What a text says about how often something comes. `about`: a new word is news that holds nothing back. */
export const statedPeriods = optional(
	nullable(list(object({ period: oneOf(PERIODS), meaning: oneOf(PERIOD_MEANINGS), about: key, basis: oneOf(['text_of_the_game']), key: ignored, ref: ignored })))
);
export type PeriodsSource = Decoded<typeof statedPeriods>;

/** A field that nobody knows could change what the others mean, so it holds the package here. */
export const exactly = <S extends Record<string, Decoder<unknown>>>(shape: S): ReturnType<typeof object<S>> => {
	const inner = object(shape);
	return (v, at, ctx) => {
		const result = inner(v, at, ctx);
		if (Object.keys(v as object).some((name) => !Object.hasOwn(shape, name))) ctx.problems.hold('unknown_value', at);
		return result;
	};
};
export const day: Decoder<{ year: number; month: number; day: number }> = (v, at, ctx) => {
	const [year, month, day] = (/^\d{4}-\d\d-\d\d$/.exec(key(v, at, ctx))?.[0] ?? '').split('-').map(Number);
	const date = new Date(Date.UTC(year!, month! - 1, day));
	if (date.getUTCMonth() !== month! - 1 || date.getUTCDate() !== day) throw new Rejected('invalid_field', `${at} (line ${ctx.line})`);
	return { year: year!, month: month!, day };
};
/** What `max_stack` of the item is: seen in the running game, or read from the program of the client. */
const checkedLimit = list(
	exactly({
		state: oneOf(LIMIT_STATES),
		reasons: list(oneOf(LIMIT_REASONS)),
		references: oneOf(['not_applicable']),
		meaning: nullable(oneOf(LIMIT_MEANINGS)),
		config_items: count,
		/** `by`: a role. Another one may have seen it in another way. It stays here. */
		observed: list(exactly({ by: oneOf(['Owner']), reported_on: day, value: count, meaning: oneOf(LIMIT_MEANINGS) }))
	})
);

export const itemFacts = {
	max_stack_meaning: optional(checkedLimit),
	purchase_condition: variants({ condition: nothing }),
	/** `gift_menu`: null if the program was not read. Absent in older exports. */
	trade_marks: variants({ marks: nullable(list(oneOf(TRADE_MARKS))), gift_menu: optional(nullable(flag)) }),
	sell_menu: variants({ listed: nullable(flag), after_unlock: nullable(itemRef), unlock_of: nullable(oneOf(SALE_UNLOCKS)) }),
	cooperation: variants({ mark: nullable(oneOf(COOPERATION_MARKS)), effect_state: nullable(oneOf(['not_given'])) }),
	/** Fields of the config item, with the key of the text. The words themselves are texts of the glossary. */
	how_to_use: optional(nullable(list(claimed({ config_items: count, text_key: nullable(key), reference_state: oneOf(['resolved', 'unavailable']) })))),
	inspect_texts: optional(nullable(list(object({ config_items: count, texts: list(textRef) }))))
};
export const respawn = variants({ interval: nothing });

const selected = exactly({
	/** Which things these are: no page says it yet. */
	matches: ignored, tag_refs: thing.tag_refs });
export const progressionFacts = {
	building_limits: optional(
		claimed({
			area: nullable(oneOf(BUILDING_AREAS)),
			managed: nullable(list(selected)),
			limits: nullable(
				list(
					exactly({
						tag_refs: thing.tag_refs,
						/** Which things these are, and what the game calls them: no page says it yet. */
						matches: ignored,
						name: ignored,
						levels: list(exactly({ from_level: count, number: count })),
						none_remaining: textRef,
						placement: textRef,
						storage: textRef
					})
				)
			)
		})
	),
	beacon_states: optional(
		claimed({
			states: nullable(
				list(
					object({
						header_key: nullable(key),
						body_key: nullable(key),
						shown_in: list(object({ list: nullable(count), level: count }))
					})
				)
			),
			list_use: nullable(oneOf(['unknown', 'client_program'])),
			current_state: nothing
		})
	),
	friend_levels: optional(
		claimed({
			basis: nullable(oneOf(['progression_levels'])),
			points_basis: nullable(oneOf(['per_level'])),
			point_unit: open
		})
	)
};

export const roleItems = optional(claimed({ items: nullable(list(itemRef)), numbers_state: numbers }));

const days: Decoder<number> = (v, at, ctx) => {
	const n = count(v, at, ctx);
	if (n === 0) throw new Rejected('invalid_field', `${at} (line ${ctx.line})`);
	return n;
};
export const festivalPeriod = optional(
	claimed({
		lengths: nullable(list(object({ value: days, unit: oneOf(['day']), stated_by: list(oneOf(PERIOD_SOURCES)) }))),
		length_of: nullable(oneOf(['festival'])),
		start: nothing,
		end: nothing,
		time_zone: nothing,
		realm: nothing
	})
);

const activity = <K extends string>(...kinds: K[]) =>
	optional(
		object({
			definition_kind: oneOf(kinds),
			name: optional(claimed({ name_key: nullable(key) })),
			participation: optional(claimed({ basis: nullable(oneOf(['entry'])), texts, pause_texts: texts })),
			rules: optional(claimed({ texts, numbers_state: numbers })),
			rewards: optional(claimed({ basis: nullable(oneOf(['rewards'])), texts }))
		})
	);
export const tournamentActivity = activity('tournament', 'event');
export const tutorialActivity = activity('tutorial');
export const announcementActivity = activity('event');
export const scenario = optional(claimed({ linked_by: nullable(oneOf(['internal_name'])), timer_heading: nullable(textRef) }));

export const landmarkFacts = {
	discovery: optional(
		claimed({
			condition: nullable(oneOf(FOUND_HOW)),
			box_cells: nullable(list(object({ cells: days }))),
			box_use: optional(nullable(oneOf(['unknown', 'discovers']))),
			axis_basis: optional(nullable(oneOf(['not_given']))),
			general_texts: texts,
			settings_state: optional(numbers)
		})
	),
	place: optional(
		claimed({ place_type: nullable(oneOf(['landmark'])), name_key: nullable(key), name_count: nullable(count), names: optional(texts) })
	)
};

export const memberGate = optional(claimed({ gate: nullable(oneOf(['cozy_club_member'])), basis: nullable(oneOf(['objective_name', 'client_program'])) }));

/** The one thing that is settled is the word of the client. It is no festival by that alone. */
export const questEvent = optional(
	claimed({
		treated_as: oneOf(['festival_quest']),
		treated_as_state: oneOf(['confirmed_source']),
		festival: nullable(
			object({
				progression_id: id,
				state: oneOf(['candidate']),
				basis: oneOf(['announcement_icon']),
				reference_state: referenceState
			})
		),
		dates: nothing
	})
);

export type ItemFactsSource = { [K in keyof typeof itemFacts]: Decoded<(typeof itemFacts)[K]> };
export type CheckedLimitSource = Decoded<typeof checkedLimit>;
export type RespawnSource = Decoded<typeof respawn>;
export type ProgressionFactsSource = { [K in keyof typeof progressionFacts]: Decoded<(typeof progressionFacts)[K]> };
export type RoleItemsSource = NonNullable<Decoded<typeof roleItems>>;
export type PeriodSource = NonNullable<Decoded<typeof festivalPeriod>>;
export type ActivitySource = NonNullable<Decoded<typeof tournamentActivity>> | NonNullable<Decoded<typeof tutorialActivity>> | NonNullable<Decoded<typeof announcementActivity>>;
export type ScenarioSource = NonNullable<Decoded<typeof scenario>>;
export type LandmarkFactsSource = { [K in keyof typeof landmarkFacts]: Decoded<(typeof landmarkFacts)[K]> };
export type QuestEventSource = NonNullable<Decoded<typeof questEvent>>;
export type MemberGateSource = NonNullable<Decoded<typeof memberGate>>;
export type TextRefSource = Decoded<typeof textRef>;
