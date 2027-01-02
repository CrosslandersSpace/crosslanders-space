import type { Locale } from '../../contracts/locales.ts';
import type { Feature, Gate, Opener, Unlock } from '../../contracts/openings.ts';
import type { ClaimState } from '../../contracts/systems.ts';
import type { EntityRef, WebEntity } from '../../contracts/web.ts';
import type { PageTexts } from './read.ts';
import { textsOf } from './read.ts';
import type { PageSource } from './source.ts';

/** All records that say what opens something. */
export type OpeningRecords = {
	levels: { id: string; level: number; unlocks: Unlock[] }[];
	quests: { id: string; state: ClaimState; opens: { as: 'step' | 'reward'; stage: number | null; unlock: Unlock }[] }[];
	things: { ref: EntityRef; gates: { state: ClaimState; gate: Gate }[] }[];
};
type Way = { opener: Opener; state: ClaimState };
export type OpenedFeature = {
	feature: Feature;
	/** Levels first, then quests, which are candidates. */
	by: Way[];
	/** What the game keeps closed without it. */
	needed: { ref: EntityRef; what: Gate['what']; state: ClaimState }[];
};
export type OpeningsContent = {
	kind: 'openings';
	/** Of the features that something is known to open. */
	features: OpenedFeature[];
	/** Published items that a level or a quest unlocks. */
	items: { ref: EntityRef; by: Way[] }[];
	/** Things and persons for which the level itself is asked. */
	gated: { ref: EntityRef; what: Gate['what']; state: ClaimState; by: Way[] }[];
	/** Something of them is closed, and nothing says what opens it. */
	open: { ref: EntityRef }[];
	texts: PageTexts;
};

export const openingsIn = (entities: WebEntity[]): OpeningRecords => ({
	levels: entities.flatMap((e) =>
		e.type === 'progression' ? e.levels.flatMap(({ level, unlocks }) => (unlocks.length > 0 ? [{ id: e.id, level, unlocks }] : [])) : []
	),
	quests: entities.flatMap((e) => (e.type === 'quest' && e.opens?.value ? [{ id: e.id, state: e.opens.state, opens: e.opens.value }] : [])),
	things: entities.flatMap((e) =>
		(e.type === 'item' || e.type === 'character') && e.openedBy?.length
			? [{ ref: { type: e.type, id: e.id }, gates: e.openedBy.flatMap(({ state, value }) => (value ? [{ state, gate: value }] : [])) }]
			: []
	)
});

/** Everything that is unlocked, from the feature to what opens it. In the order of the export; the page sorts by name. */
export function openedBy({ levels, quests, things }: OpeningRecords): Omit<OpeningsContent, 'kind' | 'texts'> {
	const features = new Map<string, OpenedFeature>();
	const items = new Map<string, OpeningsContent['items'][number]>();
	const add = (unlock: Unlock, way: Way) => {
		if (unlock.feature) {
			const { feature } = unlock;
			// Without a number nothing tells whether two are the same one.
			const key = 'label' in feature.name ? String(feature.name.label) : `?${features.size}`;
			const known = features.get(key);
			if (known) {
				known.by.push(way);
				known.feature = { ...known.feature, opens: known.feature.opens ?? feature.opens, use: known.feature.use ?? feature.use };
			} else features.set(key, { feature, by: [way], needed: [] });
		} else if (unlock.state === 'resolved') {
			const known = items.get(unlock.ref.id);
			if (known) known.by.push(way);
			else items.set(unlock.ref.id, { ref: unlock.ref, by: [way] });
		}
	};
	for (const { id, level, unlocks } of levels)
		for (const unlock of unlocks) add(unlock, { opener: { target: { state: 'resolved', ref: { type: 'progression', id } }, level }, state: 'confirmed_source' });
	for (const { id, state, opens } of quests)
		for (const { as, stage, unlock } of opens) add(unlock, { opener: { target: { state: 'resolved', ref: { type: 'quest', id } }, stage, as }, state });
	const gated: OpeningsContent['gated'] = [];
	const open = new Map<string, OpeningsContent['open'][number]>();
	for (const { ref, gates } of things)
		for (const { state, gate } of gates) {
			const { needs, what, by } = gate;
			if (!needs) gated.push({ ref, what, state, by });
			else if ('name' in needs) {
				const feature = 'label' in needs.name ? features.get(String(needs.name.label)) : undefined;
				if (feature) feature.needed.push({ ref, what, state });
				else if (by.length === 0) open.set(`${ref.type}|${ref.id}`, { ref });
			}
		}
	return { features: [...features.values()], items: [...items.values()], gated, open: [...open.values()] };
}
export async function readOpenings(source: PageSource, locale: Locale): Promise<OpeningsContent> {
	const content = openedBy(await source.openings());
	return { kind: 'openings', ...content, texts: await textsOf(source, content, [], locale) };
}
