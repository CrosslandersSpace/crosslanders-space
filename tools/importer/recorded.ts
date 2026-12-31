/** Facts that exports got later: from source records to web records. Every field is written out here. */
import type { StateTexts } from '../../src/lib/contracts/details.ts';
import { PERIOD_SUBJECTS } from '../../src/lib/contracts/recorded.ts';
import type {
	Activity,
	BeaconStates,
	BuildingLimits,
	CheckedLimit,
	FactText,
	FestivalPeriod,
	ItemFacts,
	LandmarkFacts,
	MemberGate,
	ProgressionFacts,
	RoleItems,
	SellMenu,
	SpecialActivity,
	StatedPeriod,
	Variant
} from '../../src/lib/contracts/recorded.ts';
import type { Claim } from '../../src/lib/contracts/systems.ts';
import type { LabelRef, Target } from '../../src/lib/contracts/web.ts';
import { claimReader, type Raw, type Resolver } from './claims.ts';
import { Rejected, type Problems } from './problems.ts';
import type {
	ActivitySource,
	CheckedLimitSource,
	ItemFactsSource,
	LandmarkFactsSource,
	MemberGateSource,
	PeriodSource,
	PeriodsSource,
	ProgressionFactsSource,
	QuestEventSource,
	RespawnSource,
	RoleItemsSource,
	ScenarioSource,
	TextRefSource
} from './recorded-source.ts';

/**
 * Whether the export has a field at all: then a record without it is one that the export says nothing about (null),
 * and otherwise nobody can tell (absent).
 */
export const fieldOf = <K extends string>(records: { [P in K]?: unknown }[], key: K) => records.some((r) => r[key] !== undefined);
/** For a page: absent, null or the value. */
export const later = <K extends string, S, T>(key: K, known: boolean, raw: S | null | undefined, make: (raw: S) => T) =>
	(known ? { [key]: raw == null ? null : make(raw) } : {}) as { [P in K]?: T | null };

/** Without an entry the field is left out: nothing in the texts says how often something comes. */
export function periodsOf(raw: PeriodsSource, where: string, problems: Problems): { statedPeriods?: StatedPeriod[] } {
	if (!raw?.length) return {};
	const statedPeriods = raw.map(({ period, meaning, about }): StatedPeriod => {
		// Which tournament it is stands in the record itself.
		const known = PERIOD_SUBJECTS.find((s) => s === about.replace(/^.*_(?=tournament$)/, ''));
		if (known === undefined) problems.warn('unknown_value', `${where}[].about`);
		return { period, meaning, about: known ?? 'other' };
	});
	return { statedPeriods: [...new Map(statedPeriods.map((p) => [JSON.stringify(p), p])).values()] };
}

export type KnownItemFacts = Record<Exclude<keyof ItemFactsSource, 'max_stack_meaning'> | 'respawn', boolean>;
/** The fields of the item that its number belongs to. */
type OfLimit = { max_stack: number | null; config_names: string[] };

export function recordedReader(resolver: Resolver) {
	const { claim, neverConfirmed, given, tagsOf } = claimReader(resolver);
	const { target } = resolver;

	const never = (raw: Raw, fields: unknown[], where: string): Claim<never> => {
		neverConfirmed(raw, where);
		return claim<never>(raw, fields, where, () => {
			throw new Rejected('value_contradicts_its_state', where);
		});
	};
	/** Settings that say the same need no line each. */
	const distinct = <T>(claims: T[]) => claims.filter((c, i) => claims.findIndex((o) => JSON.stringify(o) === JSON.stringify(c)) === i);

	const textOf = ({ text_key, reference_state }: TextRefSource, where: string, words: (key: string) => LabelRef): LabelRef => {
		if ((text_key === null) !== (reference_state === 'unavailable')) throw new Rejected('reference_contradicts_its_state', where);
		return text_key === null ? { state: 'unavailable' } : words(text_key);
	};
	/** The parts of a claim must say the same, or a page could call something checked that was not. */
	const checkedLimit = (all: CheckedLimitSource, { max_stack, config_names }: OfLimit): CheckedLimit[] => {
		const where = 'items[].max_stack_meaning[]';
		if (all.length === 0) throw new Rejected('value_contradicts_its_state', where);
		return all.map(({ state, reasons, meaning, observed, config_items }) => {
			const meanings = new Set(observed.map((o) => o.meaning));
			const values = new Set(observed.map((o) => o.value));
			// The number of an item with several settings is the largest of theirs, so it may be that of another one.
			const partly = all.length > 1 || config_items !== config_names.length;
			const differs = reasons.includes('observed_value_differs');
			if (state === 'confirmed_source') {
				// Of an item without a number there is nothing to say.
				if (observed.length > 0 || reasons.length > 0 || config_items === 0 || meaning === null || max_stack === null)
					throw new Rejected('value_contradicts_its_state', where);
				return { state, reasons, meaning, seen: [], ...(partly && { partly }) };
			}
			if (
				observed.length === 0 ||
				config_items === 0 ||
				(state === 'conflict') !== reasons.length > 0 ||
				// Seen in one way, it can still differ from what the program says.
				(meaning === null ? meanings.size === 1 && state !== 'conflict' : meanings.size > 1 || meaning !== observed[0]!.meaning) ||
				(meaning === null) !== reasons.includes('observed_meaning_differs') ||
				(values.size > 1 && !differs) ||
				(!partly && differs !== observed.some((o) => o.value !== max_stack))
			)
				throw new Rejected('value_contradicts_its_state', where);
			const seen = observed.map((o) => ({ meaning: o.meaning, value: o.value, reported: o.reported_on }));
			return { state, reasons, meaning, seen, ...(partly && { partly }) };
		});
	};
	const item = (raw: ItemFactsSource & OfLimit, resource: { raw: RespawnSource } | null, known: KnownItemFacts, words: (key: string) => LabelRef): ItemFacts => ({
		...(raw.max_stack_meaning && { checkedLimit: checkedLimit(raw.max_stack_meaning, raw) }),
		...later('purchaseCondition', known.purchase_condition, raw.purchase_condition, (all) =>
			distinct(all.map((c) => never(c, [c.condition], 'items[].purchase_condition[]')))
		),
		...later('tradeMarks', known.trade_marks, raw.trade_marks, (all) =>
			all.map((c) => {
				const where = 'items[].trade_marks[]';
				const giftMenu = c.gift_menu ?? null;
				// Sure is only what the program does, and it goes by this tag.
				if (giftMenu === null) neverConfirmed(c, where);
				else if (c.state !== 'confirmed_source' || giftMenu !== (c.marks ?? []).includes('tradable')) throw new Rejected('value_contradicts_its_state', where);
				return { settings: c.config_items, claim: claim(c, [c.marks], where, () => given(c.marks, where)), ...(giftMenu !== null && { giftMenu }) };
			})
		),
		...later('sellMenu', known.sell_menu, raw.sell_menu, (all) =>
			all.map((c): Variant<SellMenu> => {
				const where = 'items[].sell_menu[]';
				return {
					settings: c.config_items,
					claim: claim(c, [c.listed, c.after_unlock, c.unlock_of], where, () => {
						if (c.unlock_of !== null && c.after_unlock === null) throw new Rejected('value_contradicts_its_state', where);
						const unlock = c.after_unlock && { of: c.unlock_of, item: target(c.after_unlock.reference_state, c.after_unlock.item_id, where, 'item') };
						return { listed: given(c.listed, where), unlock };
					})
				};
			})
		),
		...later('cooperation', known.cooperation, raw.cooperation, (all) =>
			all.map((c): Variant<'cooperative_source'> => {
				const where = 'items[].cooperation[]';
				neverConfirmed(c, where);
				return { settings: c.config_items, claim: claim(c, [c.mark, c.effect_state], where, () => given(c.mark, where)) };
			})
		),
		...(resource &&
			later('respawn', known.respawn, resource.raw, (all) => distinct(all.map((c) => never(c, [c.interval], 'resources[].respawn[]'))))),
		...later('howToUse', known.how_to_use, raw.how_to_use, (all) =>
			distinct(
				all.map((c) => {
					const where = 'items[].how_to_use[]';
					return claim(c, [c.text_key], where, () => textOf(c, where, words));
				})
			)
		),
		...later('inspectTexts', known.inspect_texts, raw.inspect_texts, (all) =>
			distinct(all.flatMap((c) => c.texts.map((t) => textOf(t, 'items[].inspect_texts[]', words))))
		)
	});

	/** `texts`: the lists of the same record, which the states must repeat. */
	const progression = (
		raw: ProgressionFactsSource,
		known: Record<keyof ProgressionFactsSource, boolean>,
		texts: StateTexts | null | undefined,
		words: (key: string) => LabelRef,
		phrase: (key: string) => LabelRef
	): ProgressionFacts => ({
		...later('beaconStates', known.beacon_states, raw.beacon_states, (own): BeaconStates => {
			const where = 'progressions[].beacon_states';
			if (own.list_use !== 'client_program') neverConfirmed(own, where);
			return claim(own, [own.states, own.list_use, own.current_state], where, () =>
				given(own.states, where).map((s) => {
					const title = s.header_key === null ? null : words(s.header_key);
					const body = s.body_key === null ? null : words(s.body_key);
					for (const { list, level } of s.shown_in) {
						const row = list === null ? undefined : texts?.value?.[list]?.levels.find((l) => l.level === level);
						if (list !== null && (!row || JSON.stringify([row.title, row.body]) !== JSON.stringify([title, body])))
							throw new Rejected('state_is_not_that_of_its_text', where);
					}
					return { title, body, shownIn: s.shown_in.map(({ list, level }) => ({ list, level })) };
				})
			);
		}),
		...later('buildingLimits', known.building_limits, raw.building_limits, (own): BuildingLimits => {
			const where = 'progressions[].building_limits';
			return claim(own, [own.area, own.managed, own.limits], where, () => ({
				area: given(own.area, where),
				counted: given(own.managed, where).map((c) => tagsOf(c.tag_refs, where)),
				limits: given(own.limits, where).map((l) => {
					// A number holds until the next level that is named, so each has to be higher than the one before.
					if (l.levels.length === 0 || l.levels.some((s, i) => i > 0 && (s.from_level <= l.levels[i - 1]!.from_level || s.number <= l.levels[i - 1]!.number)))
						throw new Rejected('value_contradicts_its_state', where);
					return {
						tags: tagsOf(l.tag_refs, where),
						levels: l.levels.map((s) => ({ from: s.from_level, number: s.number })),
						full: textOf(l.none_remaining, where, phrase),
						texts: distinct([l.placement, l.storage].map((t) => textOf(t, where, phrase)))
					};
				})
			}));
		}),
		...later('friendLevels', known.friend_levels, raw.friend_levels, (own): Claim<true> => {
			const where = 'progressions[].friend_levels';
			neverConfirmed(own, where);
			return claim(own, [own.basis, own.points_basis, own.point_unit], where, () => {
				given(own.basis, where);
				return true;
			});
		})
	});

	const roleItems = (raw: RoleItemsSource): RoleItems => {
		const where = 'guild_roles[].role_items';
		neverConfirmed(raw, where);
		return claim(raw, [raw.items, raw.numbers_state], where, () => ({
			items: given(raw.items, where).map((i) => target(i.reference_state, i.item_id, where, 'item')),
			numbers: raw.numbers_state
		}));
	};

	const period = (raw: PeriodSource): FestivalPeriod => {
		const where = 'festivals[].period';
		neverConfirmed(raw, where);
		return claim(raw, [raw.lengths, raw.length_of], where, () =>
			given(raw.lengths, where).map((l) => {
				if (l.stated_by.length === 0) throw new Rejected('length_without_its_text', where);
				return { days: l.value, statedBy: l.stated_by };
			})
		);
	};

	const keyOf = (t: TextRefSource, where: string) => {
		if ((t.reference_state === 'resolved') !== (t.text_key !== null)) throw new Rejected('reference_contradicts_its_state', where);
		return t.text_key;
	};
	/** `own`: the texts of the record by their key. An activity names no other. */
	const activity = (raw: ActivitySource, own: Map<string, FactText>, where: string): Activity => {
		const place = (list: TextRefSource[] | null, at: string) =>
			distinct(
				(list ?? []).map((t): FactText => {
					const key = keyOf(t, at);
					if (key === null) return { state: 'unavailable' };
					const found = own.get(key);
					if (!found) throw new Rejected('text_of_another_record', at);
					return found;
				})
			);
		const { name, participation, rules, rewards } = raw;
		if (name) {
			// The page has the name as its title, or says that there is none.
			claim(name, [name.name_key], `${where}.name`, () => null);
		}
		const part = (
			key: 'participation' | 'rules' | 'rewards',
			own: Raw & {
				texts: TextRefSource[] | null;
				basis?: 'entry' | 'rewards' | null;
				pause_texts?: TextRefSource[] | null;
				numbers_state?: 'given_not_understood' | null;
			}
		): Activity => {
			const at = `${where}.${key}`;
			const { basis = null, texts, pause_texts: pause = null, numbers_state: numbers = null } = own;
			// A text can state something. What only raw numbers say, or what is not settled as an activity, is not confirmed.
			if (basis === 'rewards' || numbers !== null || own.reasons.includes('scope_not_decided')) neverConfirmed(own, at);
			return {
				[key]: claim(own, [basis, texts, pause, numbers], at, () => ({ basis, texts: place(texts, at), pause: place(pause, at), numbers }))
			};
		};
		return {
			...(participation && part('participation', participation)),
			...(rules && part('rules', rules)),
			...(rewards && part('rewards', rewards)),
			...([name, participation, rules, rewards].some((own) => own?.reasons.includes('scope_not_decided')) && { scopeOpen: true as const })
		};
	};

	/** `tutorials`: the records that have a text, by its key. */
	const landmark = (
		raw: LandmarkFactsSource,
		known: Record<keyof LandmarkFactsSource | 'names', boolean>,
		nameKey: string | null,
		tutorials: (key: string) => Target[],
		words: (key: string) => LabelRef
	): LandmarkFacts => ({
		...later('found', known.discovery, raw.discovery, (own): NonNullable<LandmarkFacts['found']> => {
			const where = 'landmarks[].discovery';
			const { condition, box_cells: box, box_use: use, general_texts: general, settings_state: settings = null } = own;
			// Only how it is found can be confirmed.
			if (condition === null) neverConfirmed(own, where);
			if (use === 'discovers' && (condition !== 'entering_area' || !box)) throw new Rejected('value_contradicts_its_state', where);
			return claim(own, [condition, box, general, settings], where, () => {
				if (box && box.length !== 3) throw new Rejected('box_without_three_sides', where);
				return {
					...(condition && { how: condition }),
					...(use === 'discovers' && { boxDiscovers: true as const }),
					box: box && box.map((b) => b.cells),
					// A text without a record of its own has no page to lead to.
					guidance: distinct((general ?? []).flatMap((t) => tutorials(keyOf(t, where) ?? ''))),
					settings
				};
			});
		}),
		...later('nameCount', known.place, raw.place, (own) => {
			const where = 'landmarks[].place';
			claim(own, [own.place_type, own.name_key, own.name_count], where, () => null);
			if (own.name_key !== null && own.name_key !== nameKey) throw new Rejected('name_of_another_record', where);
			return own.name_count;
		}),
		...later('placeNames', known.names, raw.place?.names, (own) => {
			const where = 'landmarks[].place.names[]';
			if (own.length !== raw.place!.name_count) throw new Rejected('value_contradicts_its_state', where);
			return own.map((t) => textOf(t, where, words));
		})
	});

	/** What the timer of the activity is called is in no export yet that has a text for it. */
	const scenario = (raw: ScenarioSource): Claim<true> => {
		const where = 'announcements[].scenario';
		neverConfirmed(raw, where);
		return claim(raw, [raw.linked_by], where, () => true as const);
	};

	const memberGate = (raw: MemberGateSource): MemberGate => {
		const where = 'quests[].member_gate';
		if (raw.basis !== 'client_program') neverConfirmed(raw, where);
		return claim(raw, [raw.gate, raw.basis], where, () => (given(raw.basis, where) === 'client_program' ? 'cozy_club_needed' : 'cozy_club_named'));
	};
	const specialActivity = (raw: QuestEventSource, isFestival: (id: number) => boolean): SpecialActivity => {
		const where = 'quests[].event';
		neverConfirmed(raw, where);
		const { festival } = raw;
		// Which festival is open must be said exactly where none is given.
		if ((festival === null) !== raw.reasons.includes('festival_quest_by_client_which_and_dates_not_in_config') || (festival && !isFestival(festival.progression_id)))
			throw new Rejected('value_contradicts_its_state', where);
		return claim(raw, [raw.treated_as], where, () => ({
			festival: festival && target(festival.reference_state, festival.progression_id, where, 'progression')
		}));
	};
	return { item, progression, roleItems, period, activity, landmark, scenario, memberGate, specialActivity };
}
