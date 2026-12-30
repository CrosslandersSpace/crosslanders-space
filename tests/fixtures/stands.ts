/** Adds where the maps have persons, things, shops and landmarks. Everything is invented. */
import { withGuidance } from './guidance.ts';
import type { Fixture } from './package.ts';

type Row = Record<string, unknown>;
export const stand = (kind: string, text_key: string | null, at: number[][], over: Row = {}): Row => ({
	place: { kind, text_key, reference_state: text_key === null ? 'unavailable' : 'resolved' },
	map_changes: kind === 'wilderness',
	maps_read: 2,
	maps_with_it: 1,
	maps: ['int_map_hash'],
	game_versions: ['1.2.3'],
	at: at.map((landmark_ids) => ({ landmark_ids, other_landmarks: 1, box: [12, 34] })),
	always_there: 'unknown',
	state: 'candidate',
	...over
});

/** Person 21 at the mill twice. Item 11 in a map that is made anew; item 12 has only its shop there. The mill in the village. */
export function withStands(f: Fixture): void {
	withGuidance(f);
	const d = f.datasets;
	d.glossary!.push({ key: 'IntVillage', group: 'IntGroup' }, { key: 'IntWilds', group: 'IntGroup' });
	for (const [key, text] of [['IntVillage', 'Reed Village'], ['IntWilds', 'Reed Wilds']]) d['localization/en']!.push({ dataset: 'glossary', id: key, field: 'text', key, text });
	d.characters![0]!.stands_in = [stand('village', 'IntVillage', [[81], [81], []])];
	d.items![0]!.stands_in = [stand('wilderness', 'IntWilds', [[81]])];
	d.landmarks![0]!.stands_in = [stand('village', 'IntVillage', [])];
	Object.assign(d.shops![0]!, { item_id: 12, stands_in: [stand('village', 'IntVillage', [[]])] });
}
