import { fold, partsOf, unfold } from './fold.ts';

/** What is in a pack, by name. Each is made ready when it is asked for. */
export type Pack = { names: string[]; get(name: string): Uint8Array<ArrayBuffer> | undefined };

/** Bytes that are there already, `from` where in the pack: they are not written again. */
type Cut = [at: number, length: number, from: number];
/** `head`: a whole file, or what comes before the numbers of a model, `body`: those numbers, folded with these `steps`. */
type Entry = [name: string, head: number, body?: number, steps?: Record<string, number>, cuts?: Cut[]];
/** Shorter ones are found by gzip itself. */
const WORTH = 256;

/**
 * Many files in one, so that they come with one request. Before gzip: the length of the list, the list, all the heads, all
 * the bodies. The numbers of models are put in an order in which gzip finds more, and come back as they were.
 */
export function pack(files: ReadonlyMap<string, Uint8Array>): Uint8Array {
	const entries: Entry[] = [];
	const heads: Uint8Array[] = [];
	const bodies: Uint8Array[] = [];
	const known = new Map<string, number>();
	let place = 0;
	for (const [name, file] of files) {
		const parts = partsOf(file);
		if (!parts) {
			entries.push([name, file.length]);
			heads.push(file);
			continue;
		}
		const { head, model } = parts;
		const body = new Uint8Array(parts.body);
		const steps = fold(model, body);
		const cuts: Cut[] = [];
		let done = 0;
		const write = (to: number) => {
			bodies.push(body.subarray(done, to));
			place += to - done;
			done = to;
		};
		for (const { byteOffset = 0, byteLength } of [...(model.bufferViews ?? [])].sort((a, b) => (a.byteOffset ?? 0) - (b.byteOffset ?? 0))) {
			if (byteLength < WORTH || byteOffset < done) continue;
			const key = String.fromCharCode(...new Uint16Array(body.slice(byteOffset, byteOffset + (byteLength & ~1)).buffer).subarray(0, 32)) + byteLength;
			const from = known.get(key);
			const is = body.subarray(byteOffset, byteOffset + byteLength);
			write(byteOffset);
			if (from !== undefined && isSame(bodies, from, is)) {
				cuts.push([byteOffset, byteLength, from]);
				done = byteOffset + byteLength;
			} else {
				known.set(key, place);
				write(byteOffset + byteLength);
			}
		}
		write(body.length);
		entries.push([name, head.length, body.length, steps, cuts]);
		heads.push(head);
	}
	const words = new TextEncoder().encode(JSON.stringify(entries));
	const start = new Uint8Array(4);
	new DataView(start.buffer).setUint32(0, words.length, true);
	return joined([start, words, ...heads, ...bodies]);
}

function joined(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
	const all = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
	let at = 0;
	for (const part of parts) {
		all.set(part, at);
		at += part.length;
	}
	return all;
}
/** Whether these bytes stand `from` there on in what is written until now. */
function isSame(written: Uint8Array[], from: number, bytes: Uint8Array): boolean {
	let at = 0;
	for (const part of written) {
		if (at === from && part.length === bytes.length) return part.every((b, i) => b === bytes[i]);
		at += part.length;
	}
	return false;
}

export function unpack(file: Uint8Array): Pack {
	const start = 4 + new DataView(file.buffer, file.byteOffset, file.byteLength).getUint32(0, true);
	const entries = JSON.parse(new TextDecoder().decode(file.subarray(4, start))) as Entry[];
	const bodies = entries.reduce((sum, [, head]) => sum + head, start);
	const places = new Map<string, { entry: Entry; head: number; body: number }>();
	let head = start;
	let body = bodies;
	for (const entry of entries) {
		places.set(entry[0], { entry, head, body });
		head += entry[1];
		body += (entry[2] ?? 0) - (entry[4] ?? []).reduce((sum, [, length]) => sum + length, 0);
	}
	if (file.length !== body) throw new Error('not whole');
	return {
		names: [...places.keys()],
		get(name) {
			const one = places.get(name);
			if (!one) return undefined;
			const [, long, wide = 0, steps, cuts = []] = one.entry;
			// The reader of models needs it from the first byte of its buffer.
			const made = new Uint8Array(long + wide);
			made.set(file.subarray(one.head, one.head + long));
			if (!steps) return made;
			const numbers = made.subarray(long);
			let at = 0;
			let from = one.body;
			for (const [to, length, there] of [...cuts, [wide, 0, 0] as Cut]) {
				numbers.set(file.subarray(from, from + to - at), at);
				numbers.set(file.subarray(bodies + there, bodies + there + length), to);
				from += to - at;
				at = to + length;
			}
			unfold(partsOf(made)!.model, numbers, steps);
			return made;
		}
	};
}
