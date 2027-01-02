/** Landmarks, tournaments, tutorials and announcements: from source records to web records. */
import { INPUTS, messageField, type EntryChecks, type GuidanceEntity, type Place, type WebTutorial } from '../../src/lib/contracts/guidance.ts';
import type { LabelRef, TextField, TextRow } from '../../src/lib/contracts/web.ts';
import { claimReader, type Raw, type Resolver } from './claims.ts';
import type { GuidanceRecords } from './guidance-source.ts';
import { Rejected } from './problems.ts';
import { fieldOf, later, periodsOf, recordedReader } from './recorded.ts';
import type { seenReader } from './seen.ts';
import type { standsReader } from './stands.ts';
import type { FactText } from '../../src/lib/contracts/recorded.ts';

export function projectGuidance(
	source: GuidanceRecords,
	resolver: Resolver,
	seen: ReturnType<typeof seenReader>,
	standing: ReturnType<typeof standsReader>['landmark'],
	/** Texts that are no name, title or description, and the keys of those that stand on signs. */
	phrases: { word: (key: string) => LabelRef; signs: Set<string> }
): {
	entities: GuidanceEntity[];
	/** Where a text of a tutorial belongs; undefined: no message of this tutorial has such a text. */
	message: (id: string, field: string) => { field: TextField; part: TextRow['part'] } | undefined;
} {
	const { claim, neverConfirmed, given, nameState, slot, entries } = claimReader(resolver);
	const { target } = resolver;
	const messages = new Map<string, { field: TextField; part: TextRow['part'] }>();

	const recorded = recordedReader(resolver);
	/** Texts for each kind of input are parts of one message. */
	const keysOf = ({ texts }: GuidanceRecords['tutorials'][number]) =>
		(texts.steps ?? []).flatMap((s) => s.messages).map((message) => INPUTS.flatMap((input) => message[`${input}_key`] ?? []));
	const tutorialsByText = Map.groupBy(source.tutorials.flatMap((t) => keysOf(t).flat().map((key) => ({ key, id: t.id }))), (t) => t.key);
	const knownOfLandmarks = { discovery: fieldOf(source.landmarks, 'discovery'), place: fieldOf(source.landmarks, 'place'), names: source.landmarks.some((l) => l.place?.names !== undefined) };
	const landmarks = source.landmarks.map(
		({ id, name, states, discovery, place, seen_in_game: own, inferred_from_game, stands_in }): GuidanceEntity => ({
			type: 'landmark',
			id: String(id),
			nameState: nameState(name, 'landmarks[].name'),
			location: states.location,
			discovery: states.discovery,
			facilities: states.facilities,
			...recorded.landmark({ discovery, place }, knownOfLandmarks, name.name_key, (key) =>
				(tutorialsByText.get(key) ?? []).map((t) => target('resolved', t.id, 'landmarks[].discovery', 'tutorial')),
				phrases.word
			),
			...standing({ id, stands_in }),
			...seen([own, { where: 'landmarks[]' }]),
			...seen.inferred(inferred_from_game, 'landmarks[]')
		})
	);

	/** All of the checks or none, and with them always that the order in the end is another matter. */
	const checksOf = (entry: GuidanceRecords['tournaments'][number]['entry'], where: string): EntryChecks | null => {
		const { obtained_after_start: after, length_seconds: length, better_than_own_entry: own, better } = entry;
		if ([after, length, own, better].every((v) => v == null)) return null;
		if (after !== true || !length || own !== true || !better || !entry.reasons.includes('final_ranking_not_read'))
			throw new Rejected('value_contradicts_its_state', where);
		return { lengthSeconds: length, better };
	};
	const hasActivity = { tournaments: fieldOf(source.tournaments, 'activity'), tutorials: fieldOf(source.tutorials, 'activity'), announcements: fieldOf(source.announcements, 'activity') };
	const hasScenario = fieldOf(source.announcements, 'scenario');
	const hasChecks = source.tournaments.some((t) => t.entry.better !== undefined);
	const tournaments = source.tournaments.map((t): GuidanceEntity => {
		const { entry, rewards, states } = t;
		const at = (field: string) => `tournaments[].${field}`;
		neverConfirmed(entry, at('entry'));
		neverConfirmed(rewards, at('rewards'));
		return {
			type: 'tournament',
			id: String(t.id),
			nameState: nameState(t.name, at('name')),
			described: t.description_key !== null,
			entry: claim(entry, [entry.submitted_item], at('entry'), () =>
				slot(given(entry.submitted_item, at('entry')), null, at('entry'))
			),
			...periodsOf(t.stated_periods, at('stated_periods'), resolver.problems),
			...(hasChecks && { entryChecks: checksOf(entry, at('entry')) }),
			rewards: claim(rewards, [rewards.places], at('rewards'), () =>
				given(rewards.places, at('rewards')).map((p): Place => {
					if ((p.place_kind === 'top_percent') !== p.raw_percent_flag)
						throw new Rejected('place_contradicts_its_setting', at('rewards'));
					return {
						placeKind: p.place_kind,
						number: p.place_number,
						rewards: p.entries && entries(p.entries, at('rewards'))
					};
				})
			),
			sameTitle: t.same_title.map((other) => {
				if (other.tournament_id === t.id) throw new Rejected('record_names_itself', at('same_title'));
				return {
					target: target('resolved', other.tournament_id, at('same_title'), 'tournament'),
					differsIn: other.differs_in
				};
			}),
			schedule: states.schedule,
			limits: states.limits,
			playerRequirements: states.player_requirements,
			...later('activity', hasActivity.tournaments, t.activity, (own) =>
				recorded.activity(own, new Map<string, FactText>(t.description_key === null ? [] : [[t.description_key, { field: 'description' }]]), at('activity'))
			),
			...seen([
				t.seen_in_game,
				{ where: 'tournaments[]', own: ({ index: [place, entry] }) => rewards.places?.[place!]?.entries?.[entry!]?.entry_quantity }
			]),
			...seen.inferred(t.inferred_from_game, 'tournaments[]')
		};
	});

	const tutorials = source.tutorials.map((tutorial): WebTutorial => {
		const { id, texts, hint, display_conditions: conditions, features, states, activity } = tutorial;
		const where = 'tutorials[].texts';
		neverConfirmed(texts, where);
		// What the client tests is read in full or it is not: the state has to say the same as the value.
		if (conditions.state.startsWith('confirmed') !== (conditions.conditions_state === 'tests_read'))
			resolver.problems.hold('candidate_stated_as_confirmed', 'tutorials[].display_conditions');
		if (conditions.conditions_state === 'tests_partly_read' && conditions.reasons.length === 0)
			throw new Rejected('value_contradicts_its_state', 'tutorials[].display_conditions');
		if (features) {
			const at = 'tutorials[].features';
			neverConfirmed(features, at);
			claim(features, [features.named_kinds, features.named_by_conditions ?? null, features.subject ?? null], at, () => null);
		}
		let position = 0;
		return {
			type: 'tutorial',
			id: String(id),
			texts: claim(texts, [texts.steps], where, () => {
				const steps = given(texts.steps, where);
				if (new Set(steps.map((s) => s.step)).size < steps.length) throw new Rejected('step_named_twice', where);
				return steps.map(({ step, messages: own }) => ({
					step,
					messages: own.map((message, n) => {
						const part = { kind: 'message', position: position++ } as const;
						const inputs = INPUTS.filter((input) => message[`${input}_key`] !== null);
						for (const input of inputs)
							messages.set(`${id}|step_${step}_message_${n}_${input}`, { field: messageField(input), part });
						return { position: part.position, inputs };
					})
				}));
			}),
			hint: claim<never>(hint, [hint.steps], 'tutorials[].hint', () => {
				throw new Rejected('value_contradicts_its_state', 'tutorials[].hint');
			}),
			conditions: claim(conditions, [conditions.conditions_state], 'tutorials[].display_conditions', () =>
				given(conditions.conditions_state, 'tutorials[].display_conditions')
			),
			inputKinds: states.input_kinds,
			playerGroup: states.player_group,
			// The kinds that it names say nothing to a reader; that no function is named does.
			...(features && { feature: 'not_given' as const }),
			...later('activity', hasActivity.tutorials, activity, (own) =>
				recorded.activity(
					own,
					new Map(keysOf(tutorial).flatMap((keys, message) => keys.map((key): [string, FactText] => [key, { message }]))),
					'tutorials[].activity'
				)
			)
		};
	});

	/** Neither has a value in any export. The state of the record repeats that of the claim. */
	const silent = (raw: Raw | undefined, state: 'not_given' | 'not_read', where: string) => {
		if (!raw) return state;
		claim(raw, [null], where, () => null);
		if ((raw.state === 'unknown') !== (state === 'not_read')) throw new Rejected('value_contradicts_its_state', where);
		return state;
	};
	const announcements = source.announcements.map(({ id, text, regions, period, source: from, activity, scenario, states }): GuidanceEntity => {
		// Where the text is from is what `origin` says already.
		if (from) claim(from, [from.source_kind], 'announcements[].source', () => null);
		return {
			type: 'announcement',
			id: String(id),
			text: claim(text, [text.title_key, text.description_key, text.button_key], 'announcements[].text', () => ({
				title: text.title_key !== null,
				description: text.description_key !== null,
				button: text.button_key !== null
			})),
			origin: states.origin,
			region: silent(regions, states.region, 'announcements[].regions'),
			period: silent(period, states.period, 'announcements[].period'),
			currentlyShown: states.currently_shown,
			...later('activity', hasActivity.announcements, activity, (own) => {
				const named = [activity?.participation, activity?.rules, activity?.rewards].flatMap((part) => [...(part?.texts ?? []), ...(part && 'pause_texts' in part ? (part.pause_texts ?? []) : [])]);
				const fields = (['description', 'title', 'button'] as const).flatMap((field): [string, FactText][] => (text[`${field}_key`] === null ? [] : [[text[`${field}_key`]!, { field }]]));
				const signs = named.flatMap(({ text_key: key }): [string, FactText][] => (key !== null && phrases.signs.has(key) ? [[key, { sign: phrases.word(key) }]] : []));
				return recorded.activity(own, new Map([...signs, ...fields]), 'announcements[].activity');
			}),
			...later('scenario', hasScenario, scenario, recorded.scenario)
		};
	});

	return {
		entities: [...landmarks, ...tournaments, ...tutorials, ...announcements],
		message: (id, field) => messages.get(`${id}|${field}`)
	};
}
