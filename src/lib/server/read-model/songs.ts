import type { Locale } from '../../contracts/locales.ts';
import type { Claim } from '../../contracts/systems.ts';
import type { SongFacts } from '../../contracts/songs.ts';
import { searchKey } from '../../contracts/search-key.ts';
import type { Acquisition, EntityRef, TextRow, WebEntity } from '../../contracts/web.ts';
import { textsOf, type PageTexts } from './read.ts';
import type { PageSource } from './source.ts';
import { tilesFrom, type Tile } from './tiles.ts';

export type SongRecord = { ref: EntityRef; song: Claim<SongFacts>; acquisition: Acquisition[]; /** In all languages. */ names: string[] };
export type SongsContent = {
	kind: 'songs';
	/** In the order of the export; the page sorts by name. */
	songs: (Omit<SongRecord, 'names'> & { /** The names in the form in which they are compared. */ keys: string[]; found: boolean })[];
	/** What was looked for. */
	text: string;
	/** What they cost, by their numbers. */
	tiles: Record<string, Tile>;
	texts: PageTexts;
};
export function songsIn(entities: WebEntity[], texts: TextRow[]): SongRecord[] {
	const songs = entities.flatMap((e) => (e.type === 'item' && e.song ? [{ ...e, song: e.song }] : []));
	const names = new Map(songs.map((e) => [e.id, new Set<string>()]));
	for (const t of texts) if (t.ref.type === 'item' && t.field === 'name' && t.part === null) names.get(t.ref.id)?.add(t.text);
	return songs.map((e) => ({ ref: { type: 'item', id: e.id }, song: e.song, acquisition: e.acquisition, names: e.nameWithheld ? [] : [...names.get(e.id)!] }));
}

/** All songs, also those that `text` does not find: the page hides them. A price is what somebody looks for, so it stands in the list. */
export async function readSongs(source: PageSource, text: string, locale: Locale): Promise<SongsContent> {
	const key = text && searchKey(text);
	const songs = (await source.songs()).map(({ names, ...song }) => {
		const keys = [...new Set(names.map(searchKey))].sort();
		return { ...song, keys, found: keys.some((k) => k.includes(key)) || key === '' };
	});
	const { of } = tilesFrom(await source.tiles());
	const tiles = Object.fromEntries(songs.flatMap(({ ref: { id } }) => (of.has(id) ? [[id, of.get(id)!]] : [])));
	return { kind: 'songs', text, songs, tiles, texts: await textsOf(source, [songs, tiles], [], locale) };
}
