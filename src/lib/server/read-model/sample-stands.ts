import type { Stand } from '../../contracts/stands.ts';
import type { LabelRow, Target, WebEntity } from '../../contracts/web.ts';

/** Invented places: at a landmark, in several places of which one is made anew, and only the place itself. */
const to = (type: 'character' | 'item' | 'landmark', id: string): Target => ({ state: 'resolved', ref: { type, id } });
const stand = (place: Stand['place'], label: number, at: string[] = []): Stand => ({ place, name: { state: 'resolved', label }, changes: place === 'wilderness', at: at.map((id) => to('landmark', id)) });
const STANDS: Record<string, Stand[]> = {
	'2': [stand('village', 921, ['15']), stand('wilderness', 922)],
	'3': [stand('village', 921, ['15'])],
	'15': [stand('village', 921)]
};
export const withStands = (entities: WebEntity[]): WebEntity[] =>
	entities.map((e): WebEntity => {
		if (e.type === 'item' || e.type === 'character') return { ...e, stands: STANDS[e.id] ?? null };
		if (e.type === 'landmark') return { ...e, stands: STANDS[e.id] ?? null, standingThere: e.id === '15' ? [to('character', '3'), to('item', '2')] : null };
		return e;
	});
export const sampleStandLabels: LabelRow[] = [
	{ label: 921, locale: 'en', text: 'Sample village' },
	{ label: 921, locale: 'ja', text: 'サンプルの村' },
	{ label: 922, locale: 'en', text: 'Sample wilds' },
	{ label: 922, locale: 'ja', text: 'サンプルの荒野' }
];
