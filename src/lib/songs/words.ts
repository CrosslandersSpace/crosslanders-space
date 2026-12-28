import type { SongPart } from '../contracts/songs.ts';

/** What the script of the player asks this site for. */
export type ForPlayer = {
	score: string;
	instruments: { id: string; name: string; /** The language of the name. */ lang: string | null; path: string; beat: boolean; first: SongPart[]; sounds: { path: string; bytes: number }[] }[];
};
/** `3:07` */
export const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
