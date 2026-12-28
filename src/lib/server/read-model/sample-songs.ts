import type { WebEntity } from '../../contracts/web.ts';

/** The invented lantern plays an invented tune, and the reed is a pipe. */
export const withSongs = (entities: WebEntity[]): WebEntity[] =>
	entities.map((e): WebEntity => {
		if (e.type !== 'item') return e;
		if (e.id === '1') return { ...e, song: null, instrument: { state: 'confirmed_source', value: { parts: ['melody', 'bass'] }, reasons: [] } };
		if (e.id !== '2') return { ...e, song: null, instrument: null };
		const parts = [{ part: 'melody', notes: 16 }, { part: 'bass', notes: 4 }, { part: 'rhythm', notes: 16 }, { part: 'special', notes: 1 }] as const;
		return { ...e, song: { state: 'confirmed_source', value: { seconds: 7.2, beatsPerMinute: 120, tempoChanges: true, parts: [...parts] }, reasons: [] }, instrument: null };
	});
