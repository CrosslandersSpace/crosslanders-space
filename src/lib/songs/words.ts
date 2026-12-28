import type { SongPart } from '../contracts/songs.ts';
import type { SongMessages } from '../messages-songs.ts';

/** What the script of the player asks this site for. */
export type ForPlayer = {
	score: string;
	instruments: { id: string; name: string; /** The language of the name. */ lang: string | null; path: string; beat: boolean; first: SongPart[]; sounds: { path: string; bytes: number }[] }[];
};
/** `3:07` */
export const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
/** The words that the script of the player shows, on its place in the page. `player`: the address of that script. */
export const playerWords = (t: SongMessages, player: string) => ({
	'data-player': player,
	'data-loading': t.loading,
	'data-failed': t.failed,
	'data-play': t.play,
	'data-pause': t.pause,
	'data-instrument': t.instrument,
	'data-getting': t.getting,
	'data-missing': t.missing,
	'data-parts': JSON.stringify(t.part)
});
