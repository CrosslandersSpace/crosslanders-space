import type { Locale } from '../../contracts/locales.ts';
import type { Claim } from '../../contracts/systems.ts';
import type { SongFacts } from '../../contracts/songs.ts';
import type { Acquisition, EntityRef, WebEntity } from '../../contracts/web.ts';
import { textsOf, type PageTexts } from './read.ts';
import type { PageSource } from './source.ts';

export type SongRecord = { ref: EntityRef; song: Claim<SongFacts>; acquisition: Acquisition[] };
export type SongsContent = {
	kind: 'songs';
	/** In the order of the export; the page sorts by name. */
	songs: SongRecord[];
	texts: PageTexts;
};
export const songsIn = (entities: WebEntity[]): SongRecord[] =>
	entities.flatMap((e) => (e.type === 'item' && e.song ? [{ ref: { type: 'item' as const, id: e.id }, song: e.song, acquisition: e.acquisition }] : []));

/** All songs. A price is what somebody looks for, so it stands in the list. */
export async function readSongs(source: PageSource, locale: Locale): Promise<SongsContent> {
	const songs = await source.songs();
	return { kind: 'songs', songs, texts: await textsOf(source, songs, [], locale) };
}
