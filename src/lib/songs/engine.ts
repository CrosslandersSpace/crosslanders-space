import type { Instrument, Score, ScorePart, SongPart, Zone } from '../contracts/songs.ts';

/** `from` and `to` in seconds of the song. `string`: its place among notes that begin together. `before` and `next`: what is played before and after them. */
export type Note = { from: number; to: number; note: number; string: number; before: Pick<Note, 'from' | 'to'> | null; next: number };
type Change = [at: number, value: number];
export type PlayedPart = { part: SongPart; notes: Note[]; bend: Change[]; tone: Change[] };
export type Song = { seconds: number; parts: PlayedPart[]; beats: Note[] };
/** `late`: how far the browser has moved the sounds in the file. */
export type Sound = { settings: Instrument; files: { buffer: AudioBuffer; late: number }[] };

/** The seconds of a tick, with all changes of the tempo. */
export function clockOf({ tempo, ppq }: Pick<Score, 'tempo' | 'ppq'>): (tick: number) => number {
	const steps: { tick: number; at: number; pace: number }[] = [];
	for (let i = 0; i < tempo.length; i += 2) {
		const last = steps.at(-1);
		steps.push({ tick: tempo[i]!, at: last ? last.at + (tempo[i]! - last.tick) * last.pace : 0, pace: tempo[i + 1]! / 1e6 / ppq });
	}
	return (tick) => {
		const step = steps.findLast((s) => s.tick <= tick) ?? steps[0]!;
		return step.at + (tick - step.tick) * step.pace;
	};
}

type Plain = Pick<Note, 'from' | 'to' | 'note'>;
const inRow = (notes: Plain[]): Note[] => {
	let string = 0;
	let before: Plain | null = null;
	const row = notes.map((n, i): Note => {
		const last = notes[i - 1];
		if (last?.from === n.from) string = Math.min(3, string + 1);
		else [string, before] = [0, last ?? null];
		return { ...n, string, before: before && { from: before.from, to: before.to }, next: Infinity };
	});
	for (let i = row.length - 2; i >= 0; i--) row[i]!.next = row[i + 1]!.from > row[i]!.from ? row[i + 1]!.from : row[i + 1]!.next;
	return row;
};
export function songOf(score: Score): Song {
	const at = clockOf(score);
	const changes = (raw: number[] = []) => raw.flatMap((tick, i): Change[] => (i % 2 === 0 ? [[at(tick), raw[i + 1]!]] : []));
	const partOf = ({ part, notes: raw, bend, tone }: ScorePart): PlayedPart => {
		const notes: Plain[] = [];
		let tick = 0;
		for (let i = 0; i < raw.length; i += 3) {
			tick += raw[i]!;
			notes.push({ from: at(tick), to: at(tick + raw[i + 1]!), note: raw[i + 2]! });
		}
		return { part, notes: inRow(notes), bend: changes(bend), tone: changes(tone) };
	};
	const beats: Plain[] = [];
	for (let tick = 0; tick < score.end; tick += score.ppq) {
		// Hands are never quite together. Always the same for the same song.
		const late = ((at(tick + score.ppq / 2) - at(tick)) / 8) * ((((tick / score.ppq) * 7919) % 97) / 97);
		beats.push({ from: at(tick) + late, to: at(tick) + 0.2, note: 0 });
	}
	return { seconds: at(score.end), parts: score.parts.map(partOf), beats: inRow(beats) };
}

export const foldInto = (note: number, [lowest, highest]: [number, number]) => {
	while (note < lowest) note += 12;
	while (note > highest) note -= 12;
	return note;
};
/** The last one that begins at the note or below it. */
export const zoneOf = (zones: Zone[], note: number) => zones.reduce((best, z, i) => (z.root <= note ? i : best), 0);
const valueAt = (changes: Change[], at: number, first: number) => changes.findLast((c) => c[0] <= at)?.[1] ?? first;

/** Some browsers leave silence before the first sound of a file. The files have a short tone at a known place, which tells it. */
export function lateness(buffer: Pick<AudioBuffer, 'getChannelData' | 'sampleRate'>, mark: number): number {
	const data = buffer.getChannelData(0);
	const rate = buffer.sampleRate;
	const size = Math.floor(0.004 * rate);
	const tone = Array.from({ length: size }, (_, i) => Math.sin((2 * Math.PI * 2000 * i) / rate) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1))));
	let best = 0;
	let place = 0;
	for (let k = 0; k < (mark + 0.13) * rate && k + size < data.length; k++) {
		let like = 0;
		for (let i = 0; i < size; i++) like += data[k + i]! * tone[i]!;
		if (like > best) [best, place] = [like, k];
	}
	return best === 0 ? 0 : place / rate - mark;
}

type Shape = Pick<Extract<Instrument, { kind: 'waves' }>, 'attack' | 'decay' | 'hold' | 'release' | 'fall' | 'ease'>;
/** The game sets the level of a wave once in so many seconds, and has straight lines between. */
const STEP = 256 / 48_000;
/**
 * The level of a note over time, as [seconds, level]: up in a straight line, down to `hold`, and to nothing after it is let go.
 * On the way down the level follows its aim with a delay (`ease`), as in the game.
 */
export function levels({ attack, decay, hold, release, fall, ease }: Shape, held: number, first: number): [at: number, level: number][] {
	const up = Math.min(attack, held);
	const top = first + ((1 - first) * up) / attack;
	const line: [number, number][] = [[0, first], [up, top]];
	const near = 1 - Math.exp(-STEP / ease);
	let level = top;
	let let_go = top;
	const last = held + release + 6 * ease;
	for (let at = up + STEP; at < last; at += STEP) {
		const after = at - held;
		if (after <= 0) let_go = level;
		const aim = after <= 0 ? 1 - (1 - hold) * Math.min(1, (at - up) / decay) : after < release ? let_go * (1 - (after / release) ** fall) : 0;
		level += (aim - level) * near;
		line.push([at, level]);
	}
	return [...line, [last + STEP, 0]];
}
/** Of a line of levels, the one at a time. */
export function levelAt(line: [at: number, level: number][], at: number): number {
	const i = line.findIndex((p) => p[0] > at);
	if (i <= 0) return i === 0 ? line[0]![1] : 0;
	const [a, b] = [line[i - 1]!, line[i]!];
	return a[1] + ((b[1] - a[1]) * (at - a[0])) / (b[0] - a[0]);
}

type Voice = { part: PlayedPart; sources: AudioScheduledSourceNode[]; tail: GainNode };
const LEVEL = 0.45;
/** Of the sum of all parts. */
const MASTER = 0.5;
/** Where the limit begins to work, and what it never gives out more than. */
const [BEGINS, MOST] = [0.9, 0.99];
/** Larger sums give out the same as this one. */
const WIDEST = 4;
/** Out of a sum of up to `WIDEST`: the same up to `BEGINS`, then ever less more, without a corner. */
export function limit(): Float32Array<ArrayBuffer> {
	// So many that `BEGINS` is close to a point, and between points the line is straight.
	const half = WIDEST * 320;
	return Float32Array.from({ length: 2 * half + 1 }, (_, i) => {
		const sum = ((i - half) / half) * WIDEST;
		const size = Math.abs(sum);
		return size <= BEGINS ? sum : Math.sign(sum) * (BEGINS + (MOST - BEGINS) * Math.tanh((size - BEGINS) / (MOST - BEGINS)));
	});
}

/** Turns notes into sound. It knows nothing of time beyond the note it is given, so it can also be drawn into a buffer. */
export class Band {
	readonly ctx: BaseAudioContext;
	readonly song: Song;
	readonly voices = new Set<Voice>();
	/** After everything: how loud the reader wants it. */
	readonly volume: GainNode;
	readonly #out: GainNode;
	readonly #waves = new Map<unknown, PeriodicWave>();
	readonly #filters = new Map<Sound, AudioNode>();
	readonly #turns = new WeakMap<PlayedPart, { sound: Sound; take: Map<Note, number> }>();
	constructor(ctx: BaseAudioContext, song: Song) {
		this.ctx = ctx;
		this.song = song;
		this.#out = ctx.createGain();
		this.#out.gain.value = MASTER / WIDEST;
		// Against a sum that no speaker can play. Every other sum goes through as it is.
		const stop = ctx.createWaveShaper();
		stop.curve = limit();
		this.volume = ctx.createGain();
		this.#out.connect(stop).connect(this.volume).connect(ctx.destination);
	}

	notesOf = (part: PlayedPart, { settings }: Sound) => (settings.range ? part.notes : this.song.beats);
	#pitch = ({ settings: { range } }: Sound, { note }: Note) => (range ? foldInto(note, range) : note);

	#chain(settings: Instrument, to: AudioNode): AudioNode {
		for (const f of [...settings.filters].reverse()) {
			const node = this.ctx.createBiquadFilter();
			node.type = f.type;
			node.frequency.value = f.frequency;
			node.gain.value = f.gain;
			if ('q' in f) node.Q.value = f.q;
			else if (f.type === 'peaking') {
				// From its width in octaves.
				const w = (2 * Math.PI * f.frequency) / 48_000;
				node.Q.value = 1 / (2 * Math.sinh(((Math.LN2 / 2) * f.width * w) / Math.sin(w)));
			}
			node.connect(to);
			to = node;
		}
		return to;
	}
	/** Which take of its zone a note has. By its place in the song, so that it sounds the same after a jump. */
	#take(part: PlayedPart, sound: Sound, note: Note, zones: Zone[]): number {
		let turns = this.#turns.get(part);
		if (turns?.sound !== sound) {
			turns = { sound, take: new Map() };
			const count = new Map<number, number>();
			for (const n of this.notesOf(part, sound)) {
				const zone = zoneOf(zones, this.#pitch(sound, n));
				const turn = (count.get(zone) ?? -1) + 1;
				count.set(zone, turn);
				turns.take.set(n, turn);
			}
			this.#turns.set(part, turns);
		}
		return turns.take.get(note) ?? 0;
	}
	#wave(partials: [strength: number, phase: number][]): PeriodicWave {
		let wave = this.#waves.get(partials);
		if (!wave) {
			const sum = partials.reduce((all, [strength]) => all + strength, 0);
			const real = new Float32Array(partials.length + 1);
			const imag = new Float32Array(partials.length + 1);
			for (const [i, [strength, phase]] of partials.entries()) {
				real[i + 1] = (strength / sum) * Math.sin((phase * Math.PI) / 180);
				imag[i + 1] = (strength / sum) * Math.cos((phase * Math.PI) / 180);
			}
			this.#waves.set(partials, (wave = this.ctx.createPeriodicWave(real, imag, { disableNormalization: true })));
		}
		return wave;
	}

	/** `when`: of the context. `rate`: how fast the song goes. */
	play(part: PlayedPart, sound: Sound, note: Note, when: number, rate = 1): void {
		const { ctx } = this;
		const { settings } = sound;
		const held = (note.to - note.from) / rate;
		const pitch = this.#pitch(sound, note);
		const tail = ctx.createGain();
		const sources: AudioScheduledSourceNode[] = [];
		const bent = (detune: AudioParam) => {
			if (part.bend.length === 0) return;
			const cents = (value: number) => ((value - 8192) / 8192) * 200;
			detune.setValueAtTime(cents(valueAt(part.bend, note.from, 8192)), when);
			for (const [at, value] of part.bend) if (at > note.from && at < note.to) detune.setTargetAtTime(cents(value), when + (at - note.from) / rate, 0.004);
		};
		if (settings.kind === 'waves') {
			const top = settings.gain * LEVEL;
			// In the game one voice plays all notes of a part: a note begins at the level that the one before it still has.
			const { before } = note;
			const first = before ? levelAt(levels(settings, (before.to - before.from) / rate, 0), (note.from - before.from) / rate) : 0;
			const line = levels(settings, held, first);
			const until = (note.next - note.from) / rate;
			const end = when + Math.min(line.at(-1)![0], until + STEP);
			const shape = ctx.createGain();
			// Two voices, so the pitch changes in one step of the level.
			shape.gain.setValueAtTime(0, when);
			for (const [at, level] of line) if (at > 0 && at < until) shape.gain.linearRampToValueAtTime(top * (at < STEP ? level * (at / STEP) : level), when + at);
			if (until < line.at(-1)![0]) shape.gain.linearRampToValueAtTime(top * levelAt(line, until), when + until);
			shape.gain.linearRampToValueAtTime(0, end);
			shape.connect(tail).connect(this.#out);
			const to = this.#chain(settings, shape);
			for (const wave of settings.waves) {
				const source = ctx.createOscillator();
				if (wave.shape === 'triangle') source.type = 'triangle';
				else source.setPeriodicWave(this.#wave(wave.shape));
				source.frequency.value = 440 * 2 ** ((pitch - 69) / 12) * wave.times;
				bent(source.detune);
				const gain = ctx.createGain();
				gain.gain.value = wave.gain;
				source.connect(gain).connect(to);
				source.start(when);
				source.stop(end);
				sources.push(source);
			}
		} else {
			const { banks } = settings;
			const tone = (valueAt(part.tone, note.from, 0) / 127) * (banks.length - 1);
			const first = Math.min(Math.floor(tone), Math.max(0, banks.length - 2));
			const take = this.#take(part, sound, note, banks[0]!.zones);
			let dry = false;
			for (const [index, share] of [[first, 1 - (tone - first)], [first + 1, tone - first]] as const) {
				const bank = banks[index];
				const file = bank && sound.files[bank.file];
				if (!file || share <= 0) continue;
				const zone = bank.zones[zoneOf(bank.zones, pitch)]!;
				dry = zone.dry === true;
				const [from, length] = zone.takes[take % zone.takes.length]!;
				const speed = settings.unpitched ? 1 : 2 ** ((pitch - zone.root) / 12);
				const release = zone.release ?? settings.release;
				const top = (LEVEL * share * (zone.gain ?? 1)) / bank.scale;
				const stop = Math.min(when + held + release, when + length / speed);
				const last = stop - 0.003;
				const level = (after: number) => {
					const fallen = settings.fall ? Math.max(0.5, 1 - (0.5 * after) / settings.fall) : 1;
					const left = after > held ? Math.max(0, 1 - (after - held) / release) : 1;
					return top * fallen * left ** (settings.fall ? 2 : 1);
				};
				const gain = ctx.createGain();
				gain.gain.setValueAtTime(top, when);
				const points = settings.fall ? [settings.fall, held, ...[0.25, 0.5, 0.75, 1].map((p) => held + release * p)] : [held, held + release];
				for (const after of [...new Set(points)].sort((a, b) => a - b)) if (when + after < last) gain.gain.linearRampToValueAtTime(level(after), when + after);
				gain.gain.linearRampToValueAtTime(level(last - when), last);
				gain.gain.linearRampToValueAtTime(0, stop);
				const source = ctx.createBufferSource();
				source.buffer = file.buffer;
				source.playbackRate.value = speed;
				bent(source.detune);
				source.connect(gain).connect(tail);
				source.start(when, Math.max(0, from + file.late));
				source.stop(stop);
				sources.push(source);
			}
			if (sources.length === 0) return;
			let filters = this.#filters.get(sound);
			if (!filters) this.#filters.set(sound, (filters = this.#chain(settings, this.#out)));
			tail.connect(dry ? this.#out : filters);
		}
		const voice: Voice = { part, sources, tail };
		this.voices.add(voice);
		let left = sources.length;
		for (const source of sources)
			source.onended = () => {
				if (--left > 0) return;
				this.voices.delete(voice);
				tail.disconnect();
			};
	}
	/** Ends what sounds, without a click. */
	hush(part?: PlayedPart): void {
		const now = this.ctx.currentTime;
		for (const voice of this.voices) {
			if (part && voice.part !== part) continue;
			voice.tail.gain.cancelScheduledValues(now);
			voice.tail.gain.setTargetAtTime(0, now, 0.01);
			for (const source of voice.sources) source.stop(now + 0.08);
		}
	}
}

/** One part in the player. `sound` null: it is not loaded. */
export type Row = { part: PlayedPart; on: boolean; sound: Sound | null; next: number };
/** Keeps time: a little ahead of it, the notes are given to the band. */
export class Playing {
	readonly rows: Row[];
	readonly band: Band;
	readonly #changed: () => void;
	playing = false;
	rate = 1;
	#at = 0;
	#since = 0;
	#timer: ReturnType<typeof setInterval> | undefined;
	constructor(band: Band, rows: Row[], changed: () => void) {
		this.band = band;
		this.rows = rows;
		this.#changed = changed;
	}
	/** Seconds of the song. */
	get at(): number {
		return this.playing ? Math.min(this.band.song.seconds, this.#at + Math.max(0, this.band.ctx.currentTime - this.#since) * this.rate) : this.#at;
	}
	#aim(row: Row, at: number): void {
		const notes = row.sound ? this.band.notesOf(row.part, row.sound) : [];
		const next = notes.findIndex((n) => n.from >= at - 1e-6);
		row.next = next < 0 ? notes.length : next;
	}
	#fill = (): void => {
		const now = this.band.ctx.currentTime;
		// Longer than the second that browsers put between two calls of a page that is not seen.
		const until = this.#at + (now + 1.6 - this.#since) * this.rate;
		for (const row of this.rows) {
			if (!row.on || !row.sound) continue;
			const notes = this.band.notesOf(row.part, row.sound);
			const { settings } = row.sound;
			for (; row.next < notes.length && notes[row.next]!.from < until; row.next++) {
				const note = notes[row.next]!;
				const strum = settings.kind === 'sounds' ? settings.strum * note.string : 0;
				this.band.play(row.part, row.sound, note, Math.max(now, this.#since + (note.from - this.#at) / this.rate) + strum, this.rate);
			}
		}
		if (this.at >= this.band.song.seconds) this.pause(0);
	};
	play(): void {
		if (this.playing) return;
		if (this.#at >= this.band.song.seconds) this.#at = 0;
		this.#since = this.band.ctx.currentTime + 0.06;
		for (const row of this.rows) this.#aim(row, this.#at);
		this.playing = true;
		this.#timer = setInterval(this.#fill, 200);
		this.#fill();
		this.#changed();
	}
	pause(at = this.at): void {
		if (!this.playing) return;
		this.#at = at;
		this.playing = false;
		clearInterval(this.#timer);
		this.band.hush();
		this.#changed();
	}
	#anew(change: () => void): void {
		const was = this.playing;
		this.pause();
		change();
		if (was) this.play();
		else this.#changed();
	}
	seek = (at: number) => this.#anew(() => (this.#at = Math.min(this.band.song.seconds, Math.max(0, at))));
	speed = (rate: number) => this.#anew(() => (this.rate = rate));
	/** Something about a row is another: only that one begins anew. */
	change(row: Row, what: Partial<Pick<Row, 'on' | 'sound'>>): void {
		Object.assign(row, what);
		if (this.playing) {
			this.band.hush(row.part);
			this.#aim(row, this.at + 0.05 * this.rate);
			this.#fill();
		}
		this.#changed();
	}
}
