/** Where the maps of the game have something: from source records to web records. Every field is written out here. */
import type { Stand } from '../../src/lib/contracts/stands.ts';
import type { LabelRef, Target } from '../../src/lib/contracts/web.ts';
import type { Resolver } from './claims.ts';
import { Rejected } from './problems.ts';
import type { StandsSource } from './stands-source.ts';

type Standing = { id: number; stands_in?: StandsSource | null };
type Shop = { character_id: number | null; item_id: number | null; stands_in?: StandsSource | null };
type Records = { characters: Standing[]; items: Standing[]; landmarks: Standing[]; shops: Shop[] };

/** The texts that name the places. */
export const placeKeys = (source: Records): string[] =>
	[source.characters, source.items, source.landmarks, source.shops].flat().flatMap((r) => (r.stands_in ?? []).flatMap((s) => s.place.text_key ?? []));

export function standsReader(source: Records, { target }: Resolver, word: (key: string) => LabelRef) {
	const known = [source.characters, source.items, source.landmarks, source.shops].some((records) => (records as { stands_in?: unknown }[]).some((r) => r.stands_in !== undefined));
	/** A shop has no page of its own: it is where who keeps it is. */
	const ofShops = new Map(source.shops.flatMap((s) => (s.stands_in?.length ? [[s.character_id ?? s.item_id, s.stands_in] as const] : [])));

	const read = (raw: StandsSource, where: string): Stand[] =>
		raw.map(({ place, map_changes: changes, at }) => {
			if ((place.reference_state === 'resolved') !== (place.text_key !== null)) throw new Rejected('reference_contradicts_its_state', where);
			// In a map that is made anew a landmark would say where it was once.
			const landmarks = changes ? [] : [...new Set(at.flatMap((a) => a.landmark_ids))];
			return {
				place: place.kind,
				name: place.text_key === null ? { state: 'unavailable' as const } : word(place.text_key),
				changes,
				at: landmarks.map((id) => target('resolved', id, where, 'landmark'))
			};
		});
	const own = (record: Standing) => (record.stands_in?.length ? record.stands_in : (ofShops.get(record.id) ?? null));
	const stands = (record: Standing, where: string): { stands?: Stand[] | null } => {
		if (!known) return {};
		const raw = own(record);
		return { stands: raw && read(raw, where) };
	};

	const there = new Map<number, Target[]>();
	for (const [type, records] of [['character', source.characters], ['item', source.items]] as const)
		for (const record of records)
			for (const landmark of new Set((own(record) ?? []).flatMap((s) => (s.map_changes ? [] : s.at.flatMap((a) => a.landmark_ids)))))
				there.set(landmark, [...(there.get(landmark) ?? []), target('resolved', record.id, `${type}s[].stands_in`, type)]);
	const landmark = (record: Standing): { stands?: Stand[] | null; standingThere?: Target[] | null } =>
		known ? { stands: record.stands_in?.length ? read(record.stands_in, 'landmarks[].stands_in') : null, standingThere: there.get(record.id) ?? null } : {};
	return { stands, landmark };
}
