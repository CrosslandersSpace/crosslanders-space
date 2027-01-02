/** What was read in shops and at benches, and the levels that list a thing: from the export to the records of the items. */
import type { AtLevel, Offered, OfferedIn, OfferOpening } from '../../src/lib/contracts/offered.ts';
import type { SeenFact } from '../../src/lib/contracts/seen.ts';
import type { Target } from '../../src/lib/contracts/web.ts';
import type { Resolver } from './claims.ts';
import type { GoodSource, ReadingSource } from './offered-source.ts';
import { Rejected } from './problems.ts';
import type { Source } from './source.ts';

const WHERE = 'game_readings[]';
const dayOf = ({ year, month, day }: ReadingSource['read_on'][number]) => (year * 100 + month) * 100 + day;
const distinct = <T>(all: T[]) => [...new Map(all.map((one) => [JSON.stringify(one), one])).values()];

export function offeredReader(source: Pick<Source, 'game_readings' | 'progressions'>, { target }: Resolver) {
	const readings = new Map(source.game_readings.map((r) => [r.name, r]));
	const levels = new Map(source.progressions.flatMap((p) => (p.id === undefined ? [] : [[p.id, p] as const])));
	const character = (id: number | null | undefined): Target | null => (id == null ? null : target('resolved', id, WHERE, 'character'));

	const openingOf = ({ opened_by: by }: GoodSource, reading: ReadingSource): OfferOpening | undefined => {
		if (by === null) return undefined;
		const { kind, level = null, progression_id: id = null } = by;
		if (kind === 'club_place') return { by: 'club' };
		if (kind === 'not_said') return { by: 'other' };
		if (kind === 'house_rank' || kind === 'friend_level') {
			if (level === null) throw new Rejected('value_contradicts_its_state', `${WHERE}.goods[].opened_by`);
			if (kind === 'house_rank') return { by: 'home', level };
		}
		const progression = levels.get((kind === 'friend_level' ? reading.friendship?.progression_id : id) ?? 0);
		const friend = character(progression?.character_id);
		if (friend && level !== null) return { by: 'friend', level, with: friend };
		return progression?.kind === 'house' && level !== null ? { by: 'home', level } : { by: 'other' };
	};
	const placeOf = ({ kind, name, of }: ReadingSource): Pick<OfferedIn, 'kind' | 'at' | 'machine'> => ({
		kind,
		at: character(of.character_id) ?? target(of.reference_state, of.item_id, `${WHERE}.of`, 'item'),
		...(/^vending/i.test(name) && { machine: true as const })
	});

	/** The list of the day that a thing says it stood in. */
	const listOf = (reading: ReadingSource | undefined, earlier: number | undefined) => (earlier === undefined ? reading : reading?.earlier?.[earlier]);

	const offeredIn = (item: Source['items'][number]) =>
		distinct(
			(item.in_game_readings ?? []).flatMap(({ reading: name, position, earlier }): OfferedIn[] => {
				const reading = readings.get(name);
				const good = listOf(reading, earlier)?.goods[position];
				if (!reading || good?.item_id !== item.id) throw new Rejected('reference_contradicts_its_state', 'items[].in_game_readings[]');
				// Which bench it was is only likely.
				if (reading.bench_basis === 'candidate') return [];
				// A place whose thing changes has the condition, not the thing: on another day it may stand in a place that is open.
				const opening = good.rotates ? undefined : openingOf(good, reading);
				const { added_by_quest: by, bought_once: once } = good.told ?? {};
				const quest = by && target(by.reference_state, by.quest_id, `${WHERE}.goods[].told`, 'quest');
				return [{ ...placeOf(reading), ...(good.rotates && { turns: true as const }), ...(opening && { opening }), ...(quest?.state === 'resolved' && { quest }), ...(once && { once: true as const }) }];
			})
		);
	const atLevels = (item: Source['items'][number]) =>
		distinct(
			(item.listed_at_levels ?? []).flatMap(({ progression_id: id, level, how, quantity }): AtLevel[] => {
				const progression = levels.get(id ?? 0);
				// Of the others nothing says what their levels are.
				if (id === null || !progression || progression.kind == null || progression.kind === 'unknown') return [];
				const friend = character(progression.character_id);
				return [{ how, of: target('resolved', id, 'items[].listed_at_levels[]', 'progression'), ...(friend && { with: friend }), ...(progression.kind === 'house' && { home: true as const }), level, quantity }];
			})
		);
	return {
		/** All that a shop was seen to sell. */
		sold: new Set(source.game_readings.flatMap((r) => (r.kind === 'shop' ? [r, ...(r.earlier ?? [])].flatMap((l) => l.goods.flatMap((g) => g.item_id ?? [])) : []))),
		of: (item: Source['items'][number]): Offered => {
			const [places, listed] = [offeredIn(item), atLevels(item)];
			return { ...(places.length > 0 && { offeredIn: places }), ...(listed.length > 0 && { atLevels: listed }) };
		},
		/** The same as answers, for those shops that nobody has given one about yet. A machine has no name to say. */
		seen: (item: Source['items'][number], known: SeenFact[] = []): SeenFact[] => {
			const days = new Map<ReadingSource, ReadingSource['read_on']>();
			for (const { reading, earlier } of item.in_game_readings ?? []) {
				const r = readings.get(reading);
				if (r?.kind !== 'shop' || placeOf(r).machine) continue;
				// Only the days on which this thing stood there.
				days.set(r, distinct([...(days.get(r) ?? []), ...(listOf(r, earlier)?.read_on ?? [])]));
			}
			const facts = [...days].map(([r, on]): SeenFact => ({ what: 'sold_here', of: placeOf(r).at, answers: [...on].sort((a, b) => dayOf(a) - dayOf(b)).map((reported) => ({ value: true, inFiles: null, state: 'confirmed_observation', reported })) }));
			return [...new Map(facts.map((f) => [JSON.stringify(f.of), f])).values()].filter((f) => !known.some((k) => k.what === 'sold_here' && JSON.stringify(k.of) === JSON.stringify(f.of)));
		}
	};
}
