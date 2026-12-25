import type { Locale } from '../../src/lib/contracts/locales.ts';
import type {
	EntityRef,
	EntityType,
	Preference,
	Quantity,
	Slot,
	Target,
	TextField,
	TextRow,
	WebEntity,
	WebProjection,
	WebShop
} from '../../src/lib/contracts/web.ts';
import { Rejected, type Problems } from './problems.ts';
import type { Cost, ReferenceState, Source, SourceText } from './source.ts';

const NOT_GIVEN: Target = { state: 'not_given' };

export function quantity(value: number | null | undefined): Quantity {
	return value == null ? { state: 'not_given' } : { state: 'given', value };
}

/** Why a text is not shown, or null when it can be. */
export function textProblem(text: string): string | null {
	if (text.trim() === '') return 'empty';
	if (/\[(TEMP|DO NOT TRANSLATE)\]/i.test(text)) return 'marked_unfinished';
	if (/^[A-Za-z0-9]+(_[A-Za-z0-9]+)+$/.test(text.trim())) return 'looks_like_internal_name';
	// The export does not say what fills a placeholder; its name is internal.
	if (/\{[^{}]*\}/.test(text)) return 'unfilled_placeholder';
	return null;
}

/** Formatting and inline images are the game's own markup; only the words are kept. */
export function plainText(text: string): string {
	return text.replace(/<\/?[A-Za-z][^<>]*>|<\/>/g, '').trim();
}

type TextTarget = { ref: EntityRef; part: TextRow['part'] };

/**
 * Turns verified source records into web records. Every output field is written out here, so a
 * field that nobody mapped cannot appear. Internal names are only used to join records.
 */
export function project(
	source: Source,
	texts: Map<Locale, SourceText[]>,
	problems: Problems
): { projection: WebProjection; withheldTexts: Record<string, number>; withheldRecords: Record<string, number> } {
	const types = new Map<number, EntityType>();
	const register = (type: EntityType, records: { id?: number | undefined }[], dataset: string) => {
		for (const { id } of records) {
			if (id === undefined) continue;
			if (types.has(id)) throw new Rejected('id_used_twice', dataset);
			types.set(id, type);
		}
	};
	register('item', source.items, 'items');
	register('character', source.characters, 'characters');
	register('quest', source.quests, 'quests');
	register('recipe', source.recipes, 'recipes');
	register('progression', source.progressions, 'progressions');
	register('collection', source.collections, 'collections');

	/** For fields without a stated reference state: derived from the ID and the package only. */
	const byId = (
		id: number | null | undefined,
		named: boolean,
		where: string,
		...allowed: EntityType[]
	): Target => {
		if (id == null) return named ? { state: 'unresolved' } : NOT_GIVEN;
		const type = types.get(id);
		if (type === undefined) return { state: 'unavailable' };
		if (!allowed.includes(type)) throw new Rejected('reference_to_wrong_type', where);
		return { state: 'resolved', ref: { type, id: String(id) } };
	};

	/** For fields that state it: `resolved` must be true, and nothing else may gain an ID. */
	const stated = (
		state: ReferenceState,
		id: number | null,
		where: string,
		type: EntityType
	): Target => {
		if (state !== 'resolved') return { state };
		const target = byId(id, true, where, type);
		if (target.state !== 'resolved') throw new Rejected('resolved_reference_is_missing', where);
		return target;
	};

	const progressionByName = new Map(source.progressions.map((p) => [p.name, p]));
	const progressionTarget = (name: string | null, where: string): Target => {
		if (name === null) return NOT_GIVEN;
		const found = progressionByName.get(name);
		return found?.id === undefined
			? { state: 'unresolved' }
			: byId(found.id, true, where, 'progression');
	};

	const slot = (c: Omit<Cost, 'quantity'> & { quantity: number | null }, where: string): Slot => {
		const conditional = c.all_tags.length + c.any_tags.length + c.no_tags.length > 0;
		const amount = quantity(c.quantity);
		if (c.item !== null || c.item_id !== null)
			return {
				kind: 'target',
				target: byId(c.item_id, true, where, 'item'),
				conditional,
				quantity: amount
			};
		if (c.items !== null) return { kind: 'choice', options: c.items.length, quantity: amount };
		return conditional
			? { kind: 'condition', quantity: amount }
			: { kind: 'target', target: NOT_GIVEN, conditional, quantity: amount };
	};

	const rewardTables = new Map(source.reward_tables.map((t) => [t.name, t]));
	const rewards = (name: string, where: string): Slot[] => {
		const table = rewardTables.get(name);
		if (!table) throw new Rejected('reward_table_is_missing', where);
		return [...table.entries]
			.sort((a, b) => a.position - b.position)
			.map((e) => slot(e, 'reward_tables[].entries[]'));
	};

	const entities: WebEntity[] = [];

	for (const item of source.items)
		entities.push({
			type: 'item',
			id: String(item.id),
			maxStack: quantity(item.max_stack),
			classification: item.classification.map((c, position) => ({ position, kind: c.kind })),
			acquisition: item.acquisition.map((a) => {
				const where = 'items[].acquisition[]';
				return {
					method: a.method,
					viaKind: a.via_kind ?? 'not_given',
					via:
						a.via_kind === 'progression'
							? progressionTarget(a.via, where)
							: byId(a.via_id, a.via !== null, where, 'character', 'item', 'recipe', 'quest'),
					match: a.match ?? 'not_given',
					level: a.level,
					quantity: quantity(a.quantity),
					costs: a.costs?.map((c) => slot(c, `${where}.costs[]`)) ?? null
				};
			}),
			sell: item.sell.map((s) => s.costs.map((c) => slot(c, 'items[].sell[].costs[]'))),
			uses: item.used_in.map((u) => {
				const where = 'items[].used_in[]';
				const target =
					u.use === 'quest'
						? byId(u.quest_id, u.quest != null, where, 'quest')
						: u.use === 'gift'
							? byId(u.character_id, u.character != null, where, 'character')
							: byId(u.item_id, u.item != null, where, 'item');
				return {
					use: u.use,
					match: u.match ?? 'not_given',
					target,
					merchant: byId(u.merchant_id, u.merchant != null, where, 'character', 'item'),
					quantity: quantity(u.quantity),
					purchaseQuantity: quantity(u.purchase_quantity),
					preference: u.preference ?? 'not_given'
				};
			})
		});

	for (const character of source.characters) {
		const gifts = character.gifts;
		const rules = (preference: Preference) =>
			gifts![preference].map((r) => ({
				preference,
				direct: r.items.map((i) => byId(i.item_id, true, 'characters[].gifts', 'item')),
				candidates: r.matches.map((m) => byId(m, true, 'characters[].gifts', 'item')),
				conditional: r.all_tags.length + r.any_tags.length + r.no_tags.length > 0
			}));
		entities.push({
			type: 'character',
			id: String(character.id),
			gifts: gifts && [...rules('favorite'), ...rules('like'), ...rules('dislike')],
			progressions: character.progressions
				// Both sides must name each other; one name alone could attach a wrong progression.
				.filter((name) => {
					const agrees = progressionByName.get(name)?.character_id === character.id;
					if (!agrees) problems.warn('progression_does_not_name_character', 'characters[].progressions');
					return agrees;
				})
				.map((name) => progressionTarget(name, 'characters[].progressions'))
		});
	}

	for (const quest of source.quests)
		entities.push({
			type: 'quest',
			id: String(quest.id),
			giver: byId(quest.giver_id, quest.giver !== null, 'quests[].giver_id', 'character'),
			objectives: quest.objectives.map((o, position) => ({
				position,
				stage: o.stage,
				order: o.order,
				target:
					o.target_item !== null || o.target_item_id !== null
						? byId(o.target_item_id, true, 'quests[].objectives[]', 'item')
						: o.character !== null || o.character_id !== null
							? byId(o.character_id, true, 'quests[].objectives[]', 'character')
							: progressionTarget(o.progression, 'quests[].objectives[]'),
				level: o.level,
				quantity: quantity(o.quantity)
			})),
			completionRequires:
				quest.completion_requires?.map((r) => ({
					stage: r.stage,
					target: byId(r.quest_id, r.quest != null, 'quests[].completion_requires[]', 'quest'),
					conditional: (r.quest_tags?.length ?? 0) > 0,
					quantity: quantity(r.quantity)
				})) ?? null,
			progressions: quest.progressions.map((p) => ({
				target: progressionTarget(p.progression, 'quests[].progressions[]'),
				level: p.level
			})),
			rewards: quest.reward_tables.map((name) => rewards(name, 'quests[].reward_tables[]'))
		});

	for (const recipe of source.recipes)
		entities.push({
			type: 'recipe',
			id: String(recipe.id),
			output: byId(recipe.output_id, true, 'recipes[].output_id', 'item'),
			// The export has no output quantity. It is not 1.
			outputQuantity: quantity(null),
			options: recipe.options.map((o) => ({
				option: o.option,
				station: o.station === null ? NOT_GIVEN : { state: 'unresolved' },
				costs: o.costs.map((c) => slot(c, 'recipes[].options[].costs[]'))
			}))
		});

	let progressionsWithoutId = 0;
	for (const p of source.progressions) {
		if (p.id === undefined) {
			progressionsWithoutId++;
			continue;
		}
		entities.push({
			type: 'progression',
			id: String(p.id),
			character: byId(p.character_id, p.character !== null, 'progressions[].character_id', 'character'),
			levels: p.levels.map((l) => ({
				level: l.level,
				points: quantity(l.points),
				rewards: l.reward_table === null ? null : rewards(l.reward_table, 'progressions[].levels[]'),
				unlocks: (l.unlock_refs ?? []).map((u) =>
					stated(u.reference_state, u.item_id, 'progressions[].levels[].unlock_refs[]', 'item')
				),
				quests: (l.quest_refs ?? []).map((q) =>
					stated(q.reference_state, q.quest_id, 'progressions[].levels[].quest_refs[]', 'quest')
				)
			}))
		});
	}

	for (const c of source.collections) {
		const refs = (list: { collection_id: number | null; reference_state?: ReferenceState | undefined }[] | null) =>
			list &&
			list.map((r) =>
				r.reference_state === undefined
					? byId(r.collection_id, true, 'collections[]', 'collection')
					: stated(r.reference_state, r.collection_id, 'collections[]', 'collection')
			);
		entities.push({
			type: 'collection',
			id: String(c.id),
			kind: c.kind,
			categories: refs(c.categories),
			groups: refs(c.groups),
			members: refs(c.members),
			items:
				c.items &&
				c.items.map((i) => stated(i.reference_state, i.item_id, 'collections[].items[]', 'item')),
			rewards:
				c.rewards &&
				c.rewards.map((r) => {
					if ((r.quantity_state === 'given') !== (r.quantity !== null))
						throw new Rejected('quantity_contradicts_its_state', 'collections[].rewards[]');
					return {
						target: stated(r.reference_state, r.item_id, 'collections[].rewards[]', 'item'),
						quantity: quantity(r.quantity)
					};
				}),
			grantCondition: c.states.grant_condition
		});
	}

	const shops: WebShop[] = source.shops.map((s) => ({
		type: 'shop',
		merchant: byId(s.character_id ?? s.item_id, true, 'shops[]', 'character', 'item'),
		currencies: s.currencies.map((c) => byId(c.item_id, c.item !== null, 'shops[].currencies[]', 'item')),
		stock: s.stock.map((o) => ({
			target: byId(o.item_id, o.item !== null, 'shops[].stock[]', 'item'),
			option: o.option,
			quantity: quantity(o.quantity),
			costs: o.costs.map((c) => slot(c, 'shops[].stock[].costs[]'))
		}))
	}));

	// Texts: internal keys are replaced by the public owner, or the text is withheld.
	const owners = new Map<string, TextTarget[]>();
	const own = (dataset: string, id: string, ref: EntityRef, part: TextRow['part'] = null) => {
		const key = `${dataset}|${id}`;
		const known = owners.get(key);
		if (known) known.push({ ref, part });
		else owners.set(key, [{ ref, part }]);
	};
	const internalNames = new Set<string>();
	for (const [id, type] of types) if (type !== 'progression') own(`${type}s`, String(id), { type, id: String(id) });
	for (const p of source.progressions) {
		internalNames.add(p.name);
		if (p.id === undefined) continue;
		const ref: EntityRef = { type: 'progression', id: String(p.id) };
		own('progressions', p.name, ref);
		for (const l of p.levels)
			own('progression_levels', `${p.name}#${l.level}`, ref, { kind: 'level', position: l.level });
	}
	for (const q of source.quests)
		q.objectives.forEach((o, position) =>
			own('objectives', `${q.name}/${o.name}`, { type: 'quest', id: String(q.id) }, { kind: 'objective', position })
		);
	for (const i of source.items) {
		for (const name of i.config_names) internalNames.add(name);
		i.classification.forEach((c, position) => {
			if (c.name_key !== null)
				own('tags', c.tag, { type: 'item', id: String(i.id) }, { kind: 'classification', position });
		});
	}
	for (const list of [source.characters, source.quests, source.recipes, source.collections, source.reward_tables, source.shops])
		for (const record of list) internalNames.add(record.name);

	const fields: Record<string, Record<string, TextField>> = {
		items: { name: 'name', description: 'description' },
		characters: { name: 'name', bio: 'bio', gift_hint: 'gift_hint' },
		quests: { name: 'name', description: 'description' },
		collections: { name: 'name' },
		progressions: { name: 'name' },
		progression_levels: { name: 'name', title: 'title', description: 'description' },
		objectives: { hint: 'hint' },
		tags: { name: 'label' }
	};
	const rows: TextRow[] = [];
	const withheldTexts: Record<string, number> = {};
	const withhold = (reason: string) => (withheldTexts[reason] = (withheldTexts[reason] ?? 0) + 1);
	for (const [locale, list] of texts)
		for (const t of list) {
			if (t.dataset === 'glossary') {
				withhold('glossary_has_no_public_id');
				continue;
			}
			const field = Object.hasOwn(fields, t.dataset) ? fields[t.dataset]![t.field] : undefined;
			if (field === undefined) {
				withhold('unknown_field');
				problems.hold('unknown_text_field', `localization/${locale}`);
				continue;
			}
			const targets = owners.get(`${t.dataset}|${t.id}`);
			if (!targets) {
				withhold('owner_not_published');
				continue;
			}
			const clean = plainText(t.text);
			const problem = textProblem(clean) ?? (internalNames.has(clean) ? 'looks_like_internal_name' : null);
			if (problem) {
				withhold(problem);
				continue;
			}
			for (const target of targets) rows.push({ ...target, field, locale, text: clean });
		}

	const unused = new Set(rewardTables.keys());
	for (const q of source.quests) for (const name of q.reward_tables) unused.delete(name);
	for (const p of source.progressions)
		for (const l of p.levels) if (l.reward_table !== null) unused.delete(l.reward_table);

	return {
		projection: { entities, shops, texts: rows },
		withheldTexts,
		withheldRecords: {
			glossary: source.glossary.length,
			progressions: progressionsWithoutId,
			reward_tables_without_a_public_owner: unused.size
		}
	};
}
