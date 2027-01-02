/** Songs and instruments: from source records to web records. */
import type { InstrumentFacts, SongFacts } from '../../src/lib/contracts/songs.ts';
import type { Claim } from '../../src/lib/contracts/systems.ts';
import { claimReader, type Resolver } from './claims.ts';
import { Rejected } from './problems.ts';
import type { InstrumentSource, SongSource } from './songs-source.ts';

export function songsReader(resolver: Resolver) {
	const { claim, given } = claimReader(resolver);
	const known = <R extends { state: 'confirmed_source' | 'unresolved'; reasons: string[] }>({ state, reasons }: R) => ({ state: state === 'unresolved' ? ('unknown' as const) : state, reasons });
	const song = (raw: SongSource): Claim<SongFacts> => {
		const where = 'items[].song';
		const { seconds = null, beats_per_minute: pace = null, tempo_changes: changes = null, parts = null } = raw;
		return claim(known(raw), [seconds, pace, changes, parts], where, () => {
			const value = { seconds: given(seconds, where), beatsPerMinute: given(pace, where), tempoChanges: given(changes, where), parts: given(parts, where) };
			if (!(value.seconds > 0 && value.beatsPerMinute > 0) || value.parts.length === 0) throw new Rejected('value_contradicts_its_state', where);
			return value;
		});
	};
	const instrument = (raw: InstrumentSource): Claim<InstrumentFacts> => {
		const where = 'items[].instrument';
		const parts = raw.preferred_parts ?? null;
		return claim(known(raw), [parts], where, () => ({ parts: given(parts, where) }));
	};
	return { song, instrument };
}
