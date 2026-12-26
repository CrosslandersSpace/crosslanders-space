/** Game systems: from source records to web records. Like `project.ts`, it writes out every field. */
import {
	CLAIM_REASONS,
	type Building,
	type Claim,
	type ClaimReason,
	type ClaimState,
	type Festival,
	type Footprint,
	type Gained,
	type House,
	type ItemSystems,
	type Placement,
	type WebGuildRole
} from '../../src/lib/contracts/systems.ts';
import {
	PREFERENCES,
	type AcquisitionMethod,
	type EntityType,
	type LabelRef,
	type Slot,
	type Target
} from '../../src/lib/contracts/web.ts';
import { Rejected, type Problems } from './problems.ts';
import type { CostSource, EntrySource, ItemSystemsSource, SystemRecords } from './systems-source.ts';

type ReferenceState = 'resolved' | 'unavailable' | 'unresolved';
/** What `project.ts` knows about the package. */
export type Resolver = {
	/** The state and the ID must agree, and a resolved ID must be in the package. */
	target: (state: ReferenceState | null, id: number | null, where: string, ...allowed: EntityType[]) => Target;
	label: (state: LabelRef['state'], tag: string | null, where: string) => LabelRef;
	typeOf: (id: number) => EntityType | undefined;
	problems: Problems;
};

/** Codes that say nothing beyond what the page always says about the field. */
const SILENT = new Set([
	'amount_unit_unverified',
	'axes_not_checked_in_game',
	'blueprint_not_extracted',
	'floor_or_furniture_not_told_apart',
	'missing_locales',
	'no_appearance_in_client_config',
	'no_cells_given',
	'no_config_item',
	'no_contribution_setting',
	'no_key',
	'no_offering_cost',
	'no_preference_or_level',
	'no_rarity_tag',
	'no_resource_class_tag',
	'no_season_tag',
	'no_tool_stated',
	'offering_cost_beacon_total_not_in_config',
	'offering_cost_options',
	'permission_codes_not_read',
	'placement_rules_not_extracted',
	'prerequisites_not_read',
	'raw_entry_quantity_not_awarded_quantity',
	'season_tag_only_availability_not_stated',
	'several_footprints',
	'surface_not_checked_in_game'
]);

type Raw = { state: ClaimState; reasons: string[] };

export function projectSystems(
	source: SystemRecords,
	{ target, label, typeOf, problems }: Resolver
): {
	item: (id: number, own: ItemSystemsSource) => ItemSystems | undefined;
	festival: (progression: number) => Festival | undefined;
	guildRoles: WebGuildRole[];
} {
	const reasonsOf = (raw: Raw, where: string) =>
		raw.reasons.filter((r): r is ClaimReason => {
			if ((CLAIM_REASONS as readonly string[]).includes(r)) return true;
			// The list is open: the state says enough without a reason that nobody has worded yet.
			if (!SILENT.has(r)) problems.warn('unknown_reason', where);
			return false;
		});

	/** `fields`: the value as it came. All of it is null in a state without a value, and only then. */
	const claim = <T>(raw: Raw, fields: unknown[], where: string, value: () => T): Claim<T> => {
		const reasons = reasonsOf(raw, where);
		const { state } = raw;
		const empty = fields.every((f) => f === null);
		if (state === 'unknown' || state === 'not_observed' || state === 'not_applicable') {
			if (!empty) throw new Rejected('value_contradicts_its_state', where);
			return { state, value: null, reasons };
		}
		if (empty && !raw.reasons.includes('no_key')) throw new Rejected('value_contradicts_its_state', where);
		return { state, value: value(), reasons };
	};
	/** For fields that the export only ever infers: a confirmation needs a person to look at it. */
	const neverConfirmed = (raw: Raw, where: string) => {
		if (raw.state.startsWith('confirmed')) problems.hold('candidate_stated_as_confirmed', where);
	};
	/** A field that is needed whenever there is a value. */
	const given = <T>(value: T | null, where: string): T => {
		if (value === null) throw new Rejected('value_contradicts_its_state', where);
		return value;
	};
	const nameState = (raw: Raw & { name_key: string | null }, where: string): ClaimState =>
		claim(raw, [raw.name_key], where, () => null).state;

	const slot = (c: Omit<CostSource, 'quantity'>, amount: number | null, where: string): Slot => {
		const tags = c.tag_refs.map((t) => ({ role: t.role, ...label(t.reference_state, t.tag, where) }));
		const quantity = amount === null ? ({ state: 'not_given' } as const) : ({ state: 'given', value: amount } as const);
		if (c.choice !== null) {
			if (c.item_id !== null || c.reference_state !== null || tags.length > 0)
				throw new Rejected('entry_names_two_things', where);
			const items = c.choice.map((i) => target(i.reference_state, i.item_id, where, 'item'));
			return { kind: 'choice', options: items.length, items, quantity };
		}
		const item = target(c.reference_state, c.item_id, where, 'item');
		if (item.state === 'not_given' && tags.length > 0) return { kind: 'condition', tags, matches: null, quantity };
		return { kind: 'target', target: item, conditional: tags.length > 0, tags, quantity };
	};
	const costs = (options: CostSource[][] | null, where: string) =>
		(options ?? []).map((all) => all.map((c) => slot(c, c.quantity, where)));
	const entries = (list: EntrySource[], where: string) => list.map((e) => slot(e, e.entry_quantity, where));

	type SourceOf<K extends keyof ItemSystemsSource> = NonNullable<ItemSystemsSource[K]>;
	const placement = (p: SourceOf<'placement'>, where: string): Claim<Placement[]> =>
		claim(p, [p.conditions, p.surface_basis, p.limits_state], where, () =>
			given(p.conditions, where).map((c) => ({
				tags: c.placeable_tag_refs.map((t) => label(t.reference_state, t.tag, where)),
				surface: c.surface,
				surfaceState: c.surface_state,
				surfaceByTag: c.surface_by_tag.filter((s) => s !== null),
				settings: c.config_items
			}))
		);
	const footprint = (f: SourceOf<'footprint'>, where: string): Claim<Footprint> => {
		if (f.axis_basis !== 'checked_in_game') neverConfirmed(f, where);
		const fields = [f.unit, f.cells_basis, f.axis_basis, f.footprints, f.shape_state, f.rotation_state];
		return claim(f, fields, where, () => ({
			axisBasis: given(f.axis_basis, where),
			sizes: given(f.footprints, where).map(({ depth, width, height, config_items }) => ({
				depth,
				width,
				height,
				settings: config_items
			}))
		}));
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
	const gained = (list: SourceOf<'emote'>, where: string): Gained[] =>
		list.map(({ config_items, name, appearance: look, acquisition: gain }) => {
			if (look) neverConfirmed(look, `${where}[].appearance`);
			const at = `${where}[].acquisition`;
			return {
				settings: config_items,
				nameState: nameState(name, `${where}[].name`),
				appearance: look
					? claim(look, [look.named_assets], `${where}[].appearance`, () => given(look.named_assets, where))
					: null,
				acquisition: gain
					? claim(gain, [gain.ways], at, () =>
							given(gain.ways, at).map((w) => ({
								method: w.relation.slice('acquire_'.length) as AcquisitionMethod,
								viaKind: w.target_kind === 'none' ? ('not_given' as const) : w.target_kind,
								via: target(w.reference_state, w.target_id, at, ...(VIA_TYPE[w.target_kind] ?? [])),
								quantity: w.quantity === null ? { state: 'not_given' } : { state: 'given', value: w.quantity },
								level: w.level
							}))
						)
					: null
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
			if (typeOf(id) !== 'item') throw new Rejected('record_without_its_item', dataset);
		return new Map(records.map((r) => [r.id, r]));
	};
	const resources = byItem(source.resources, 'resources');
	const harvestSources = byItem(source.harvest_sources, 'harvest_sources');
	const offerings = byItem(source.offerings, 'offerings');

	type TagClaim = NonNullable<SystemRecords['resources'][number]['variants'][number]['season']>;
	const tagClaim = (raw: TagClaim | undefined, where: string) =>
		raw
			? claim(raw, [raw.tag_refs], where, () =>
					given(raw.tag_refs, where).map((t) => label(t.reference_state, t.tag, where))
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
						...label(t.reference_state, t.tag, `${where}.classes`)
					}))
				),
				season: tagClaim(v.season, `${where}.season`),
				rarity: tagClaim(v.rarity, `${where}.rarity`)
			};
		});
	const harvestSource = (id: number): ItemSystems['harvestSource'] =>
		harvestSources.get(id)?.variants.map(({ config_items, tool_setting: raw }) => {
			const where = 'harvest_sources[].variants[].tool_setting';
			return {
				settings: config_items,
				tool: claim(raw, [raw.tool], where, () => {
					const { reference_state, item_id } = given(raw.tool, where);
					return target(reference_state, item_id, where, 'item');
				})
			};
		});
	const offering = (id: number): ItemSystems['offering'] =>
		offerings.get(id)?.variants.map((v) => {
			const at = 'offerings[].variants[]';
			const recipient = (r: { recipient_id: number | null; reference_state: ReferenceState }, where: string) =>
				target(r.reference_state, r.recipient_id, where, 'character', 'item');
			const { recipients, suitability, offering_cost: cost, contribution } = v;
			if (cost) neverConfirmed(cost, `${at}.offering_cost`);
			if (contribution) neverConfirmed(contribution, `${at}.contribution`);
			return {
				settings: v.config_items,
				recipients: claim(recipients, [recipients.kinds, recipients.recipients], `${at}.recipients`, () => ({
					kinds: (recipients.kinds ?? []).map((k) => k ?? ('unknown' as const)),
					recipients: (recipients.recipients ?? []).map((r) => recipient(r, `${at}.recipients`))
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
								rewards: contribution.reward_entries && entries(contribution.reward_entries, `${at}.contribution`)
							})
						)
					: null
			};
		});

	const festivals = new Map(source.festivals.map((f) => [f.progression_id, f]));
	for (const id of festivals.keys())
		if (typeOf(id) !== 'progression') throw new Rejected('record_without_its_progression', 'festivals');

	return {
		item(id, own) {
			const at = (field: string) => `items[].${field}`;
			const found: { [K in keyof ItemSystems]: ItemSystems[K] | undefined } = {
				building: own.building && building(own.building, at('building')),
				placement: own.placement && placement(own.placement, at('placement')),
				footprint: own.footprint && footprint(own.footprint, at('footprint')),
				mount: own.mount && gained(own.mount, at('mount')),
				emote: own.emote && gained(own.emote, at('emote')),
				house: own.house && house(own.house, at('house')),
				resource: resource(id),
				harvestSource: harvestSource(id),
				offering: offering(id)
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
					: null
			};
		},
		guildRoles: source.guild_roles.map(({ id, role }) => ({
			type: 'guild_role',
			id: String(id),
			role: claim(role, [role.name_key, role.description_key, role.permissions_key], 'guild_roles[].role', () => ({
				name: role.name_key !== null,
				description: role.description_key !== null,
				permissions: role.permissions_key !== null
			}))
		}))
	};
}
