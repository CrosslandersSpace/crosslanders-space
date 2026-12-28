/** Many models in one file, so that they come with one request. Before gzip: the length of the list, the list, the models. */
export function pack(models: ReadonlyMap<string, Uint8Array>): Uint8Array {
	let place = 0;
	const list = JSON.stringify([...models].map(([name, { length }]) => [name, (place += length) - length, length]));
	const words = new TextEncoder().encode(list);
	const file = new Uint8Array(4 + words.length + place);
	new DataView(file.buffer).setUint32(0, words.length, true);
	file.set(words, 4);
	let at = 4 + words.length;
	for (const model of models.values()) {
		file.set(model, at);
		at += model.length;
	}
	return file;
}

/** Each with a copy of its own part: the reader of models needs it from the first byte of its buffer. */
export function unpack(file: Uint8Array): Map<string, Uint8Array<ArrayBuffer>> {
	const start = 4 + new DataView(file.buffer, file.byteOffset, file.byteLength).getUint32(0, true);
	const list = JSON.parse(new TextDecoder().decode(file.subarray(4, start))) as [name: string, place: number, length: number][];
	if (file.length !== list.reduce((sum, [, , length]) => sum + length, start)) throw new Error('not whole');
	return new Map(list.map(([name, place, length]) => [name, new Uint8Array(file.subarray(start + place, start + place + length))]));
}
