/** Landmarks, tournaments, tutorials and announcements: from source records to web records. */
import { INPUTS, messageField, type GuidanceEntity, type Place, type WebTutorial } from '../../src/lib/contracts/guidance.ts';
import type { TextField, TextRow } from '../../src/lib/contracts/web.ts';
import { claimReader, type Raw, type Resolver } from './claims.ts';
import type { GuidanceRecords } from './guidance-source.ts';
import { Rejected } from './problems.ts';

export function projectGuidance(
	source: GuidanceRecords,
	resolver: Resolver
): {
	entities: GuidanceEntity[];
	/** Where a text of a tutorial belongs; undefined: no message of this tutorial has such a text. */
	message: (id: string, field: string) => { field: TextField; part: TextRow['part'] } | undefined;
} {
	const { claim, neverConfirmed, given, nameState, slot, entries } = claimReader(resolver);
	const { target } = resolver;
	const messages = new Map<string, { field: TextField; part: TextRow['part'] }>();

	const landmarks = source.landmarks.map(
		({ id, name, states }): GuidanceEntity => ({
			type: 'landmark',
			id: String(id),
			nameState: nameState(name, 'landmarks[].name'),
			location: states.location,
			discovery: states.discovery,
			facilities: states.facilities
		})
	);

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
			playerRequirements: states.player_requirements
		};
	});

	const tutorials = source.tutorials.map(({ id, texts, hint, display_conditions: conditions, features, states }): WebTutorial => {
		const where = 'tutorials[].texts';
		neverConfirmed(texts, where);
		neverConfirmed(conditions, 'tutorials[].display_conditions');
		if (features) {
			const at = 'tutorials[].features';
			neverConfirmed(features, at);
			claim(features, [features.named_kinds], at, () => null);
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
			...(features && { feature: 'not_given' as const })
		};
	});

	/** Neither has a value in any export. The state of the record repeats that of the claim. */
	const silent = (raw: Raw | undefined, state: 'not_given' | 'not_read', where: string) => {
		if (!raw) return state;
		claim(raw, [null], where, () => null);
		if ((raw.state === 'unknown') !== (state === 'not_read')) throw new Rejected('value_contradicts_its_state', where);
		return state;
	};
	const announcements = source.announcements.map(({ id, text, regions, period, source: from, states }): GuidanceEntity => {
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
			currentlyShown: states.currently_shown
		};
	});

	return {
		entities: [...landmarks, ...tournaments, ...tutorials, ...announcements],
		message: (id, field) => messages.get(`${id}|${field}`)
	};
}
