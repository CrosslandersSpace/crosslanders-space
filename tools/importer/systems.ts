/** Game systems: from source records to web records. Like `project.ts`, it writes out every field. */
import type { Dye, DyeCondition } from '../../src/lib/contracts/details.ts';
import {
	FOOTPRINT_TURNS,
	HOLDING_SIDES,
	SEEN_AS,
	SEEN_ON,
	type AmountUnit,
	type Building,
	type Claim,
	type Emote,
	type Festival,
	type Footprint,
	type Gained,
	type House,
	type ItemSystems,
	type Mount,
	type Placement,
	type RoleLimits,
	type Seen,
	type Support,
	type WebGuildRole
} from '../../src/lib/contracts/systems.ts';
import {
	PREFERENCES,
	type AcquisitionMethod,
	type EntityType
} from '../../src/lib/contracts/web.ts';
import { claimReader, type ReferenceState, type Resolver } from './claims.ts';
import type { ConditionSource, DyeSource } from './details-source.ts';
import { Rejected } from './problems.ts';
import { fieldOf, later, recordedReader } from './recorded.ts';
import type { ItemSystemsSource, SystemRecords } from './systems-source.ts';

export function projectSystems(
	source: SystemRecords,
	resolver: Resolver,
	{ dye, conditions }: { dye: (list: DyeSource) => Dye[]; conditions: (list: ConditionSource[], where: string) => DyeCondition[] }
): {
	item: (id: number, own: ItemSystemsSource) => ItemSystems | undefined;
	festival: (progression: number) => Festival | undefined;
	guildRoles: WebGuildRole[];
} {
	const { claim, neverConfirmed, given, nameState, costs, entries } = claimReader(resolver);
	const { target, label, typeOf, problems } = resolver;
	const recorded = recordedReader(resolver);

	/** A unit is what a screen of the client shows: it comes with an amount and with the reason that says so. */
	const amountUnit = (c: { amount: number | null; amount_unit: AmountUnit | null; reasons: string[] }, where: string): AmountUnit | null => {
		if (c.amount_unit === 'recipient_progression_points' && (c.amount === null || !c.reasons.includes('amount_as_shown_award_not_observed')))
			throw new Rejected('value_contradicts_its_state', where);
		return c.amount === null ? null : (c.amount_unit ?? 'unknown');
	};
	type SourceOf<K extends keyof ItemSystemsSource> = NonNullable<ItemSystemsSource[K]>;
	const support = (c: NonNullable<SourceOf<'placement'>['conditions']>[number], where: string): Support[] => {
		const all = c.support!;
		// It says something about each setting, and only where the program was read.
		if (c.surface_state !== 'read_in_client' || all.length === 0 || all.reduce((n, s) => n + s.config_items, 0) !== c.config_items)
			throw new Rejected('value_contradicts_its_state', where);
		return all.map((s) => {
			const [allowed, excluded] = [s.allowed ?? [], s.excluded ?? []];
			if ((s.items === 'selected') !== allowed.length + excluded.length > 0 || new Set(s.holds).size !== s.holds.length)
				throw new Rejected('value_contradicts_its_state', where);
			return {
				ground: s.ground,
				selected: s.items === 'any' ? null : { allowed: conditions(allowed, where), excluded: conditions(excluded, where) },
				enough: s.enough,
				holds: HOLDING_SIDES.filter((side) => s.holds.includes(side)),
				settings: s.config_items
			};
		});
	};
	const placement = (p: Omit<SourceOf<'placement'>, 'stands_on_in_set_pieces'>, where: string): Claim<Placement[]> =>
		claim(p, [p.conditions, p.surface_basis, p.limits_state], where, () =>
			given(p.conditions, where).map((c) => {
				// What was read in the program has a side, and nothing else says so.
				const read = c.surface_state === 'read_in_client';
				if (read !== (p.surface_basis === 'client_program') || (read && c.surface === null)) throw new Rejected('value_contradicts_its_state', where);
				if (c.support) neverConfirmed(p, where);
				if (!read && c.surface !== null && c.surface !== 'wall' && c.surface !== 'ceiling') problems.hold('unknown_value', where);
				return {
					tags: c.placeable_tag_refs.map((t) => label(t.reference_state, t.tag, where, t.target_ref)),
					surface: c.surface,
					surfaceState: c.surface_state,
					surfaceByTag: c.surface_by_tag.filter((s) => s !== null),
					settings: c.config_items,
					...(c.support && { support: support(c, where) })
				};
			})
		);
	const footprint = (f: SourceOf<'footprint'>, where: string): Claim<Footprint> => {
		if (f.axis_basis !== 'checked_in_game' && f.axis_basis !== 'read_in_client') neverConfirmed(f, where);
		const fields = [f.unit, f.cells_basis, f.axis_basis, f.footprints, f.shape ?? null, f.shape_state, f.rotation_state];
		// Both were read, and then each size has its turns, or neither was.
		const read = f.shape_state === 'read_in_client';
		const whole = (turns: string[] | undefined) => (read ? !!turns?.length && new Set(turns).size === turns.length : turns === undefined);
		if (read !== (f.rotation_state === 'read_in_client') || read !== (f.shape != null) || !(f.footprints ?? []).every((s) => whole(s.turns)))
			throw new Rejected('value_contradicts_its_state', where);
		return claim(f, fields, where, () => ({
			axisBasis: given(f.axis_basis, where),
			...(f.shape && { shape: f.shape }),
			sizes: given(f.footprints, where).map(({ depth, width, height, config_items, turns }) => ({
				depth,
				width,
				height,
				settings: config_items,
				...(turns && { turns: FOOTPRINT_TURNS.filter((t) => turns.includes(t)) })
			}))
		}));
	};
	/** In the order of the words. What was never seen is left out. */
	const seen = <K extends string>(names: readonly K[], raw: { counts: Map<string, number> } | undefined, has: boolean, where: string): Seen<K> | undefined => {
		if (!raw) return undefined;
		if (!has) throw new Rejected('value_contradicts_its_state', where);
		const value = names.flatMap((how) => (raw.counts.get(how) ? { how, times: raw.counts.get(how)! } : []));
		return value.length > 0 ? { state: 'candidate', value, reasons: ['seen_in_set_pieces_is_no_rule'] } : undefined;
	};
	const building = (list: SourceOf<'building'>, where: string): Building[] =>
		list.map((b) => ({
			settings: b.config_items,
			nameState: nameState(b.name, `${where}[].name`),
			materials: b.materials
				? claim(b.materials, [b.materials.options], `${where}[].materials`, () =>
						costs(b.materials!.options, `${where}[].materials`)
					)
				: null,
			placement: b.placement ? placement(b.placement, `${where}[].placement`) : null
		}));

	const VIA_TYPE: Partial<Record<string, EntityType[]>> = {
		merchant: ['character', 'item'],
		recipe: ['recipe'],
		progression: ['progression'],
		bundle: ['item'],
		quest: ['quest']
	};
	const gained = (list: (SourceOf<'emote'> | SourceOf<'mount'>)[number][], where: string): Gained[] =>
		list.map(({ config_items, name, appearance: look, acquisition: gain }) => {
			// The names of files alone prove nothing about the look. What was read from them does, for itself.
			if (look && !look.definition) neverConfirmed(look, `${where}[].appearance`);
			const at = `${where}[].acquisition`;
			// A text states the reward of the level; it is sure where the condition of the gesture names the same level. The condition alone never is.
			const inferred = (gain?.ways ?? []).filter((w) => w.relation === 'level_text_states_the_reward' || w.relation === 'gate_asks_for_the_level');
			if (gain && inferred.length > 0) {
				if (gain.reasons.includes('level_inferred_from_its_text_and_the_table_name') || inferred.some((w) => w.relation === 'gate_asks_for_the_level')) neverConfirmed(gain, at);
				if (inferred.some((w) => w.target_kind !== 'progression' || w.level === null)) throw new Rejected('value_contradicts_its_state', at);
			}
			for (const w of gain?.ways ?? []) {
				if (w.relation === 'level_opens' && (w.target_kind !== 'progression' || !w.level)) throw new Rejected('value_contradicts_its_state', at);
				if ((w.target_kind === null) !== (w.relation === 'available_from_the_start')) throw new Rejected('value_contradicts_its_state', at);
				if (w.relation === 'available_from_the_start' && (w.target_id !== null || w.reference_state !== null || w.level !== null || w.quantity !== null)) throw new Rejected('value_contradicts_its_state', at);
			}
			return {
				settings: config_items,
				nameState: nameState(name, `${where}[].name`),
				appearance: look
					? claim(look, [look.named_assets], `${where}[].appearance`, () => given(look.named_assets, where))
					: null,
				acquisition: gain
					? claim(gain, [gain.ways], at, () =>
							given(gain.ways, at).map((w) => ({
								method:
									w.relation === 'available_from_the_start'
										? w.relation
										: w.relation === 'level_text_states_the_reward'
										? ('reward_table' as const)
										: w.relation === 'gate_asks_for_the_level' || w.relation === 'level_opens'
										? ('level_unlock' as const)
										: (w.relation.slice('acquire_'.length) as AcquisitionMethod),
								viaKind: w.target_kind ?? ('not_given' as const),
								via: target(w.reference_state, w.target_id, at, ...((w.target_kind && VIA_TYPE[w.target_kind]) ?? [])),
								quantity: w.quantity === null ? { state: 'not_given' } : { state: 'given', value: w.quantity },
								level: w.level
							}))
						)
					: null
			};
		});
	const emotes = (list: SourceOf<'emote'>, where: string): Emote[] =>
		gained(list, where).map((g, i) => {
			const definition = list[i]!.appearance?.definition;
			if (!definition) return g;
			const { play, parts, synced_to_music: music = null, persons = null } = definition;
			if (persons === 0) throw new Rejected('value_contradicts_its_state', where);
			return {
				...g,
				motion: {
					play,
					parts: parts.map(({ phase, seconds }) => ({ phase, seconds })),
					...(persons !== null && { persons }),
					...(music !== null && { music })
				}
			};
		});
	const mounts = (list: SourceOf<'mount'>, where: string): Mount[] =>
		gained(list, where).map((g, i) => {
			const { movement } = list[i]!;
			if (!movement || movement.state === 'not_recorded') return g;
			const { state, reasons } = movement;
			const at = `${where}[].movement`;
			return {
				...g,
				movement: claim<never>({ state, reasons }, [movement.values], at, () => {
					throw new Rejected('value_contradicts_its_state', at);
				})
			};
		});
	const house = (list: SourceOf<'house'>, where: string): House[] =>
		list.map((h) => {
			const fields = [h.name_key, h.number, h.number_state, h.purchase_options];
			return {
				settings: h.config_items,
				...claim(h, fields, where, () => {
					if ((h.number_state === 'given_raw') !== (h.number !== null))
						throw new Rejected('quantity_contradicts_its_state', where);
					return {
						number: h.number === null ? { state: 'not_given' as const } : { state: 'given' as const, value: h.number },
						purchase: costs(h.purchase_options, where)
					};
				})
			};
		});

	const byItem = <R extends { id: number }>(records: R[], dataset: string) => {
		for (const { id } of records)
			if (typeOf(id) !== 'item') throw new Rejected('record_without_its_item', dataset, String(id));
		return new Map(records.map((r) => [r.id, r]));
	};
	const resources = byItem(source.resources, 'resources');
	const harvestSources = byItem(source.harvest_sources, 'harvest_sources');
	const offerings = byItem(source.offerings, 'offerings');

	type TagClaim = NonNullable<SystemRecords['resources'][number]['variants'][number]['season']>;
	const tagClaim = (raw: TagClaim | undefined, where: string) =>
		raw
			? claim(raw, [raw.tag_refs], where, () =>
					given(raw.tag_refs, where).map((t) => label(t.reference_state, t.tag, where, t.target_ref))
				)
			: null;
	const resource = (id: number): ItemSystems['resource'] =>
		resources.get(id)?.variants.map((v) => {
			const where = 'resources[].variants[]';
			if (v.season) neverConfirmed(v.season, `${where}.season`);
			return {
				settings: v.config_items,
				classes: claim(v.classes, [v.classes.tag_refs], `${where}.classes`, () =>
					given(v.classes.tag_refs, where).map((t) => ({
						group: t.group ?? ('unknown' as const),
						...label(t.reference_state, t.tag, `${where}.classes`, t.target_ref)
					}))
				),
				season: tagClaim(v.season, `${where}.season`),
				rarity: tagClaim(v.rarity, `${where}.rarity`)
			};
		});
	const harvestSource = (id: number): ItemSystems['harvestSource'] =>
		harvestSources.get(id)?.variants.map(({ config_items, tool_setting: raw }) => {
			const where = 'harvest_sources[].variants[].tool_setting';
			const steps = raw.steps ?? null;
			// A step that stops nobody has a reason that says so, and no other step has.
			if ((steps ?? []).some((s) => s.meaning === null) !== raw.reasons.includes('tool_step_lists_no_lower_step')) throw new Rejected('value_contradicts_its_state', where);
			return {
				settings: config_items,
				tool: claim(raw, [raw.tool, steps], where, () => {
					const { reference_state, item_id } = given(raw.tool, where);
					return target(reference_state, item_id, where, 'item');
				}),
				...(steps?.length && { steps: steps.map((s) => ({ step: target(s.reference_state, s.item_id, `${where}.steps[]`, 'item'), meaning: s.meaning })) })
			};
		});
	/** Said by a text alone. That its level is not the one of the settings is said, and neither is corrected. */
	const statedRecipient = ({ recipients, suitability }: SystemRecords['offerings'][number]['variants'][number], where: string) => {
		const who = recipients.stated_recipient ?? null;
		const level = recipients.stated_friend_level ?? null;
		const set = suitability?.min_level ?? null;
		const says = (reason: string) => recipients.reasons.includes(reason);
		if (
			(who === null && level !== null) ||
			(who !== null) !== says('recipient_only_stated_in_a_text') ||
			(level !== null && set !== null && level !== set) !== says('stated_level_differs_from_setting')
		)
			throw new Rejected('value_contradicts_its_state', where);
		if (who === null) return undefined;
		neverConfirmed(recipients, where);
		return { who, level };
	};
	const offering = (id: number): ItemSystems['offering'] =>
		offerings.get(id)?.variants.map((v) => {
			const at = 'offerings[].variants[]';
			const recipient = (r: { recipient_id: number | null; reference_state: ReferenceState }, where: string) =>
				target(r.reference_state, r.recipient_id, where, 'character', 'item');
			const { recipients, suitability, offering_cost: cost, contribution } = v;
			if (cost) neverConfirmed(cost, `${at}.offering_cost`);
			if (contribution) neverConfirmed(contribution, `${at}.contribution`);
			const stated = statedRecipient(v, `${at}.recipients`);
			return {
				settings: v.config_items,
				recipients: claim(recipients, [recipients.kinds, recipients.recipients], `${at}.recipients`, () => ({
					kinds: (recipients.kinds ?? []).map((k) => k ?? ('unknown' as const)),
					recipients: (recipients.recipients ?? []).map((r) => recipient(r, `${at}.recipients`)),
					...(stated && { stated })
				})),
				suitability: suitability
					? claim(
							suitability,
							[suitability.preferences, suitability.min_level, suitability.max_level],
							`${at}.suitability`,
							() => ({
								preferences: (suitability.preferences ?? []).map((p) => ({
									recipient: recipient(p, `${at}.suitability`),
									preferences: PREFERENCES.filter((word) => p[word])
								})),
								minLevel: suitability.min_level,
								maxLevel: suitability.max_level
							})
						)
					: null,
				cost: cost ? claim(cost, [cost.options], `${at}.offering_cost`, () => costs(cost.options, `${at}.offering_cost`)) : null,
				contribution: contribution
					? claim(
							contribution,
							[contribution.amount, contribution.amount_unit, contribution.reward_entries],
							`${at}.contribution`,
							() => ({
								amount: contribution.amount,
								unit: amountUnit(contribution, `${at}.contribution`),
								rewards: contribution.reward_entries && entries(contribution.reward_entries, `${at}.contribution`)
							})
						)
					: null
			};
		});

	const hasPeriod = fieldOf(source.festivals, 'period');
	const hasItems = fieldOf(source.guild_roles, 'role_items');
	const hasLimits = source.guild_roles.some(({ role }) => role.daily_limits !== undefined);
	type RoleSource = SystemRecords['guild_roles'][number];
	const limitsOf = (role: RoleSource['role'], states: RoleSource['states']): RoleLimits | null => {
		const limits = role.daily_limits ?? null;
		if ((limits !== null) !== (states.daily_limits === 'read_in_client')) throw new Rejected('value_contradicts_its_state', 'guild_roles[].role.daily_limits');
		return limits && { proposals: limits.NumDailyProposals, stashes: limits.NumDailyStashes, storageDeletes: limits.NumDailyStorageDeletes };
	};
	const festivals = new Map(source.festivals.map((f) => [f.progression_id, f]));
	for (const id of festivals.keys())
		if (typeOf(id) !== 'progression') throw new Rejected('record_without_its_progression', 'festivals', String(id));

	return {
		item(id, own) {
			const at = (field: string) => `items[].${field}`;
			const found: { [K in keyof ItemSystems]: ItemSystems[K] | undefined } = {
				building: own.building && building(own.building, at('building')),
				placement: own.placement && placement(own.placement, at('placement')),
				footprint: own.footprint && footprint(own.footprint, at('footprint')),
				seenOn: seen(SEEN_ON, own.placement?.stands_on_in_set_pieces, !!own.placement?.conditions, at('placement')),
				seenAs: seen(SEEN_AS, own.footprint?.boxes_in_set_pieces, !!own.footprint?.footprints, at('footprint')),
				mount: own.mount && mounts(own.mount, at('mount')),
				emote: own.emote && emotes(own.emote, at('emote')),
				house: own.house && house(own.house, at('house')),
				resource: resource(id),
				harvestSource: harvestSource(id),
				offering: offering(id),
				dye: own.dye && dye(own.dye)
			};
			const present = Object.entries(found).filter(([, value]) => value !== undefined);
			return present.length > 0 ? (Object.fromEntries(present) as ItemSystems) : undefined;
		},
		festival(progression) {
			const f = festivals.get(progression);
			if (!f) return undefined;
			const { progression: levels, rewards } = f;
			return {
				nameState: nameState(f.name, 'festivals[].name'),
				levels: levels
					? claim(levels, [levels.levels], 'festivals[].progression', () => given(levels.levels, 'festivals[].progression'))
					: null,
				rewards: rewards
					? claim(rewards, [rewards.levels], 'festivals[].rewards', () =>
							given(rewards.levels, 'festivals[].rewards').map((l) => ({
								level: l.level,
								entries: entries(l.entries, 'festivals[].rewards')
							}))
						)
					: null,
				...later('period', hasPeriod, f.period, recorded.period)
			};
		},
		guildRoles: source.guild_roles.map(({ id, role, role_items: items, states }) => ({
			type: 'guild_role',
			id: String(id),
			role: claim(role, [role.name_key, role.description_key, role.permissions_key], 'guild_roles[].role', () => ({
				name: role.name_key !== null,
				description: role.description_key !== null,
				permissions: role.permissions_key !== null
			})),
			...(hasLimits && { limits: limitsOf(role, states) }),
			...later('items', hasItems, items, recorded.roleItems)
		}))
	};
}
