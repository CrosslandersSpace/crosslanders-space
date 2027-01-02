import type { EntityRef } from '../contracts/web.ts';
import type { PageContext } from '../page-context.ts';

/** By name; what has none comes last. */
export const byName = <S extends { ref: EntityRef }>(songs: S[], page: PageContext): S[] =>
	songs
		.map((song) => ({ song, name: page.nameOf(song.ref) }))
		.sort((a, b) => Number(a.name === null) - Number(b.name === null) || (a.name ?? '').localeCompare(b.name ?? '', page.locale))
		.map((s) => s.song);
