import type { Claim } from '../../contracts/systems.ts';
import type { EntityRef, Target, WebEntity } from '../../contracts/web.ts';
import { entityKey } from './lists.ts';
import type { Backlink, BacklinkKind } from './source.ts';

type Named = Target | { state: string } | null | undefined;

/** The entity that a record names → what names it, in the order of the export. As in postgres.ts. */
export function indexBacklinks(entities: WebEntity[]): Map<string, Partial<Record<BacklinkKind, Backlink[]>>> {
	const index = new Map<string, Partial<Record<BacklinkKind, Backlink[]>>>();
	const add = (kind: BacklinkKind, target: Named, by: WebEntity, only: EntityRef['type'][], more: Partial<Backlink> = {}) => {
		if (!target || !('ref' in target) || !only.includes(target.ref.type)) return;
		const key = entityKey(target.ref);
		const kinds = index.get(key) ?? {};
		index.set(key, kinds);
		const rows = (kinds[kind] ??= []);
		// A record that names it twice is one record.
		if (rows.at(-1)?.ref.id !== by.id) rows.push({ ref: { type: by.type, id: by.id }, state: null, at: null, ...more });
	};
	const claimed = <T>(claim: Claim<T>, targetsOf: (value: T) => Named[], use: (target: Named, state: Claim<T>['state']) => void) => {
		if (claim.value !== null) for (const target of targetsOf(claim.value)) use(target, claim.state);
	};
	let at = 0;
	for (const e of entities) {
		if (e.type === 'quest') {
			// The page of a person lists the quests that they give already.
			const isGiver = (t: Named) => !!t && 'ref' in t && e.giver.state === 'resolved' && entityKey(t.ref) === entityKey(e.giver.ref);
			for (const { target, things } of e.objectives) {
				// The uses of an item have the quests that aim at it already.
				if (!isGiver(target)) add('quest', target, e, ['character']);
				for (const thing of things ?? [])
					if ('target' in thing && !isGiver(thing.target)) add('quest', thing.target, e, ['character', 'item']);
			}
			for (const { target } of e.completionRequires ?? []) add('completion', target, e, ['quest']);
		} else if (e.type === 'item') {
			for (const o of e.systems?.offering ?? [])
				claimed(o.recipients, (v) => v.recipients, (t, state) => add('offering', t, e, ['character'], { state }));
			for (const h of e.systems?.harvestSource ?? [])
				claimed(h.tool, (tool) => [tool], (t, state) => add('harvest', t, e, ['item'], { state }));
		} else if (e.type === 'tournament') {
			claimed(e.rewards, (places) => places.flatMap((p) => p.rewards ?? []).map((slot) => (slot.kind === 'target' ? slot.target : null)), (t, state) =>
				add('tournament', t, e, ['item'], { state })
			);
		} else if (e.type === 'collection') {
			for (const target of e.items ?? []) add('collection', target, e, ['item'], { at });
			for (const { target } of e.rewards ?? []) add('collection_reward', target, e, ['item'], { at });
			at++;
		}
	}
	return index;
}
