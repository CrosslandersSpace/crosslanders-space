/**
 * Songs that a player can play in the game, and the instruments. The rules of `web.ts` hold here too. The notes and the
 * sounds are no part of the records: they are files of `assets.ts`, and a song without them is only not to be heard here.
 */
import type { Claim } from './systems.ts';

/** `special`: the game has it in a few songs, and which instrument plays it is not known. */
export const SONG_PARTS = ['melody', 'lead', 'harmony', 'bass', 'rhythm', 'special'] as const;
export type SongPart = (typeof SONG_PARTS)[number];
export type SongFacts = {
	/** Played once. In the game it goes on from the beginning or from a mark. */
	seconds: number;
	/** At the start. */
	beatsPerMinute: number;
	tempoChanges: boolean;
	parts: { part: SongPart; notes: number }[];
};
/** `parts`: which one the game takes, the first that the song has. */
export type InstrumentFacts = { parts: SongPart[] };
/** null: it is none. Absent: the export has no such field. */
export type Playable = { song?: Claim<SongFacts> | null; instrument?: Claim<InstrumentFacts> | null };

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown, least = -1e6, most = 1e6): v is number => typeof v === 'number' && v >= least && v <= most;
const isWhole = (v: unknown, most = 2 ** 31): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most;
const isListOf = <T>(v: unknown, one: (x: unknown) => x is T, least = 0, most = 100_000): v is T[] =>
	Array.isArray(v) && v.length >= least && v.length <= most && v.every(one);
const hasOnly = (v: Raw, ...keys: string[]) => Object.keys(v).every((k) => keys.includes(k));

/** The notes of a song for the player. Times are ticks. */
export type Score = {
	version: 1;
	/** Ticks of a quarter note. */
	ppq: number;
	/** Tick and microseconds of a quarter note, by turns. */
	tempo: number[];
	end: number;
	parts: ScorePart[];
};
export type ScorePart = {
	part: SongPart;
	/** Three numbers a note: ticks since the start of the one before, ticks that it is held, and its number (60 is the middle C). */
	notes: number[];
	/** Tick and value (8192 is none), by turns. */
	bend?: number[];
	/** Tick and value (0 to 127), by turns: which of its sounds an instrument takes. */
	tone?: number[];
};
const whole = (v: unknown): v is number => isWhole(v);
const isPart = (v: unknown): v is SongPart => (SONG_PARTS as readonly unknown[]).includes(v);
const isScorePart = (p: unknown): p is ScorePart =>
	isRaw(p) &&
	hasOnly(p, 'part', 'notes', 'bend', 'tone') &&
	isPart(p.part) &&
	isListOf(p.notes, whole, 3) &&
	p.notes.length % 3 === 0 &&
	p.notes.every((n, i) => i % 3 !== 2 || n <= 127) &&
	[p.bend, p.tone].every((c) => c === undefined || (isListOf(c, whole, 2) && c.length % 2 === 0));
export const isScore = (v: unknown): v is Score =>
	isRaw(v) &&
	hasOnly(v, 'version', 'ppq', 'tempo', 'end', 'parts') &&
	v.version === 1 &&
	isWhole(v.ppq, 10_000) &&
	v.ppq > 0 &&
	isWhole(v.end) &&
	isListOf(v.tempo, whole, 2) &&
	v.tempo[0] === 0 &&
	v.tempo.length % 2 === 0 &&
	isListOf(v.parts, isScorePart, 1, 40);

export type Filter = { type: 'highshelf' | 'peaking' | 'lowpass'; frequency: number; gain: number } & ({ width: number } | { q: number });
/** A wave of the player: its shape by name, or by the strength and the phase in degrees of each partial. */
export type Wave = { times: number; gain: number; shape: 'triangle' | [strength: number, phase: number][] };
export type Zone = {
	/** The note at which the sound was recorded, and the lowest one it is for. */
	root: number;
	/** Start and length in seconds in the file. Taken by turns. */
	takes: [start: number, length: number][];
	gain?: number;
	/** Seconds until it is gone after its note. */
	release?: number;
	/** It does not go through the filters. */
	dry?: boolean;
};
export type Bank = {
	/** Which of the files of the instrument. */
	file: number;
	/** The file is this much louder than the sound. */
	scale: number;
	zones: Zone[];
};
/** How an instrument sounds. Made with the files, and never kept in the repository. */
export type Instrument = {
	version: 1;
	/** Notes outside move by octaves. null: it plays the beat and no notes. */
	range: [lowest: number, highest: number] | null;
	filters: Filter[];
} & (
	/** `fall`: 1 is a straight way down after a note, less than 1 a quick one at first. `ease`: how far the level is behind on the way down. `ease` is in seconds too. */
	| { kind: 'waves'; waves: Wave[]; attack: number; decay: number; hold: number; release: number; fall: number; ease: number; gain: number }
	| {
			kind: 'sounds';
			/** Its sounds are played as they are, whatever the note. */
			unpitched: boolean;
			/** Seconds from one to the next of notes that begin together. */
			strum: number;
			/** It falls to half in this time while it is held. */
			fall: number | null;
			release: number;
			/** Where the short tone stands in each file that tells how far a browser moved everything. */
			mark: number;
			/** `tone` goes from the first to the last; between two both sound. */
			banks: Bank[];
	  }
);
const isFilter = (f: unknown): f is Filter =>
	isRaw(f) &&
	['highshelf', 'peaking', 'lowpass'].includes(f.type as string) &&
	isNumber(f.frequency, 10, 20_000) &&
	isNumber(f.gain, -40, 40) &&
	(isNumber(f.width, 0.01, 10) || isNumber(f.q, -40, 40));
const isPair = (p: unknown): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((n) => isNumber(n, -360, 3600));
const isWave = (w: unknown): w is Wave =>
	isRaw(w) && isNumber(w.times, 0.1, 20) && isNumber(w.gain, 0, 4) && (w.shape === 'triangle' || isListOf(w.shape, isPair, 1, 64));
const isZone = (z: unknown): z is Zone =>
	isRaw(z) &&
	isWhole(z.root, 127) &&
	isListOf(z.takes, isPair, 1, 64) &&
	[z.gain, z.release].every((n) => n === undefined || isNumber(n, 0, 60)) &&
	(z.dry === undefined || typeof z.dry === 'boolean');
const isBank = (b: unknown): b is Bank => isRaw(b) && isWhole(b.file, 9) && isNumber(b.scale, 1e-3, 1e3) && isListOf(b.zones, isZone, 1, 128);
export const isInstrument = (v: unknown): v is Instrument =>
	isRaw(v) &&
	v.version === 1 &&
	(v.range === null || (isPair(v.range) && v.range[1] - v.range[0] >= 11)) &&
	isListOf(v.filters, isFilter, 0, 8) &&
	(v.kind === 'waves'
		? isListOf(v.waves, isWave, 1, 8) && [v.hold, v.gain].every((n) => isNumber(n, 0, 10)) && [v.attack, v.decay, v.release, v.fall, v.ease].every((n) => isNumber(n, 0.001, 10))
		: v.kind === 'sounds' &&
			typeof v.unpitched === 'boolean' &&
			[v.strum, v.release, v.mark].every((n) => isNumber(n, 0, 10)) &&
			(v.fall === null || isNumber(v.fall, 0.001, 10)) &&
			isListOf(v.banks, isBank, 1, 8));
