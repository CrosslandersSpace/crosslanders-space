/** Facts that later exports add to records: from source records to web records. Every field is written out here. */
import type {
	Dye,
	DyeCondition,
	GiftXp,
	QuestCandidates,
	StateTexts
} from '../../src/lib/contracts/details.ts';
import type { LabelRef } from '../../src/lib/contracts/web.ts';
import { claimReader, type Resolver } from './claims.ts';
import type { CandidatesSource, DyeSource, GiftXpSource, StatusSource } from './details-source.ts';
import { Rejected } from './problems.ts';

type Condition = NonNullable<DyeSource[number]['settings']['accepts']>[number];
/** `words`: a text without a public ID, by its key. */
export function projectDetails(resolver: Resolver, words: (key: string) => LabelRef) {
	const { claim, neverConfirmed, given } = claimReader(resolver);
	const { target, label } = resolver;

	const condition = (c: Condition, where: string): DyeCondition => {
		if (c.choice !== null && (c.item_id !== null || c.reference_state !== null)) throw new Rejected('entry_names_two_things', where);
		const one = target(c.reference_state, c.item_id, where, 'item');
		return {
			things: c.choice ? c.choice.map((i) => target(i.reference_state, i.item_id, where, 'item')) : one.state === 'not_given' ? [] : [one],
			tags: c.tag_refs.map((t) => ({ role: t.role, ...label(t.reference_state, t.tag, where, t.target_ref) }))
		};
	};
	const conditions = (list: Condition[] | null, where: string) => (list ?? []).map((c) => condition(c, where));

	const dye = (list: DyeSource): Dye[] =>
		list.map(({ config_items, settings: s, default_dye: first }) => {
			const where = 'items[].dye[].settings';
			const at = 'items[].dye[].default_dye';
			return {
				settings: config_items,
				dyeing: claim(s, [s.accepts, s.accent_accepts, s.parts, s.palette], where, () => ({
					accepts: conditions(s.accepts, where),
					accent: conditions(s.accent_accepts, where),
					parts: (s.parts ?? []).map((p) => ({
						part: p.part,
						accepts: conditions(p.accepts, where),
						first: p.default_dye && target(p.default_dye.reference_state, p.default_dye.item_id, where, 'item')
					})),
					dye: s.palette && s.palette.tag_refs.map((t) => label(t.reference_state, t.tag, where, t.target_ref))
				})),
				first: first
					? claim(first, [first.dye], at, () => {
							const { reference_state, item_id } = given(first.dye, at);
							return target(reference_state, item_id, at, 'item');
						})
					: null
			};
		});

	const giftXp = (raw: GiftXpSource): GiftXp => {
		const where = 'characters[].gift_xp';
		neverConfirmed(raw, where);
		const table = (rows: GiftXpSource['base']) =>
			(rows ?? []).map((r) => ({ label: label(r.reference_state, r.tag, where, r.target_ref), xp: r.xp }));
		return claim(raw, [raw.base, raw.favorite, raw.like_percent, raw.dislike_percent], where, () => ({
			base: table(raw.base),
			favorite: table(raw.favorite),
			likePercent: raw.like_percent,
			dislikePercent: raw.dislike_percent
		}));
	};

	const stateTexts = (raw: StatusSource): StateTexts => {
		const where = 'progressions[].status_messages';
		if (raw.list_use !== 'client_program') neverConfirmed(raw, where);
		return claim(raw, [raw.lists, raw.list_use, raw.raw_number_meaning], where, () =>
			given(raw.lists, where).map(({ levels }) => ({
				levels: levels.map((l) => ({
					level: l.level,
					title: l.header_key === null ? null : words(l.header_key),
					body: l.body_key === null ? null : words(l.body_key)
				}))
			}))
		);
	};

	/** A field that the export does not have stays away. One without a value is null. */
	const quest = (raw: CandidatesSource): QuestCandidates => {
		const { recipe_unlock: recipes, accept_candidate: accept, repeat_rule: repeat, refresh } = raw;
		for (const [name, field] of Object.entries({ recipe_unlock: recipes, accept_candidate: accept, repeat_rule: repeat, refresh }))
			if (field) neverConfirmed(field, `quests[].${name}`);
		const where = 'quests[].recipe_unlock';
		return {
			...(recipes !== undefined && {
				recipeUnlocks:
					recipes &&
					claim(recipes, [recipes.entries], where, () =>
						given(recipes.entries, where).map((e) => ({
							item: target(e.reference_state, e.item_id, where, 'item'),
							recipe: target(e.recipe.reference_state, e.recipe.recipe_id, where, 'recipe')
						}))
					)
			}),
			...(accept !== undefined && {
				acceptCandidate:
					accept && claim(accept, [accept.basis, accept.condition], 'quests[].accept_candidate', () => given(accept.basis, 'quests[].accept_candidate'))
			}),
			...(repeat !== undefined && {
				repeatWords: repeat && claim(repeat, [repeat.basis, repeat.label, repeat.rule], 'quests[].repeat_rule', () => [repeat.label ?? 'unknown'])
			}),
			...(refresh !== undefined && {
				refreshWords:
					refresh &&
					claim(refresh, [refresh.period_labels, refresh.refresh_time], 'quests[].refresh', () => [
						...new Set(given(refresh.period_labels, 'quests[].refresh').map((p) => p.label ?? ('unknown' as const)))
					])
			})
		};
	};
	return { dye, conditions, giftXp, stateTexts, quest };
}
