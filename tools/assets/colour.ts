import { inflateSync } from 'node:zlib';

export type Pixels = { width: number; height: number; /** Red, green, blue and opacity, each up to 255. */ at(x: number, y: number): [number, number, number, number] };

/** A PNG with 8 bits for each part of a colour, as the makers write them. null: another one. */
export function pixelsOf(png: Buffer): Pixels | null {
	const chunks = new Map<string, Buffer[]>();
	for (let at = 8; at + 12 <= png.length; ) {
		const length = png.readUInt32BE(at);
		const name = png.toString('latin1', at + 4, at + 8);
		if (!chunks.has(name)) chunks.set(name, []);
		chunks.get(name)!.push(png.subarray(at + 8, at + 8 + length));
		at += 12 + length;
	}
	const head = chunks.get('IHDR')?.[0];
	if (!head) return null;
	const [width, height] = [head.readUInt32BE(0), head.readUInt32BE(4)];
	const [bits, kind, , , interlaced] = head.subarray(8);
	const parts = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[kind!];
	if (bits !== 8 || interlaced !== 0 || parts === undefined) return null;
	const [palette, seeThrough] = [chunks.get('PLTE')?.[0], chunks.get('tRNS')?.[0]];
	const packed = inflateSync(Buffer.concat(chunks.get('IDAT') ?? []));
	const row = width * parts;
	const out = Buffer.alloc(row * height);
	for (let y = 0; y < height; y++) {
		const filter = packed[y * (row + 1)]!;
		for (let i = 0; i < row; i++) {
			const left = i >= parts ? out[y * row + i - parts]! : 0;
			const above = y > 0 ? out[(y - 1) * row + i]! : 0;
			const corner = y > 0 && i >= parts ? out[(y - 1) * row + i - parts]! : 0;
			const [a, b, c] = [Math.abs(above - corner), Math.abs(left - corner), Math.abs(left + above - 2 * corner)];
			const guess = [0, left, above, (left + above) >> 1, a <= b && a <= c ? left : b <= c ? above : corner][filter]!;
			out[y * row + i] = packed[y * (row + 1) + 1 + i]! + guess;
		}
	}
	return {
		width,
		height,
		at: (x, y) => {
			const p = out.subarray((y * width + x) * parts);
			if (kind === 3) return [palette![3 * p[0]!]!, palette![3 * p[0]! + 1]!, palette![3 * p[0]! + 2]!, seeThrough?.[p[0]!] ?? 255];
			return parts < 3 ? [p[0]!, p[0]!, p[0]!, parts === 2 ? p[1]! : 255] : [p[0]!, p[1]!, p[2]!, parts === 4 ? p[3]! : 255];
		}
	};
}

const hex = (rgb: number[]) => '#' + rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
/**
 * The colour that a dye is known by: the first of its strip, which colours the largest part of a thing, for clothing the
 * fifth, because the first ones are of the body and what is fastened to a piece; of one with a pattern the mean of that,
 * because its strip has nothing of it. null: the picture cannot be read.
 */
export function colourOf(strip: Buffer, pattern: Buffer | null, clothing = false): string | null {
	const pixels = pixelsOf(pattern ?? strip);
	if (!pixels) return null;
	if (!pattern) return clothing && pixels.width < 5 ? null : hex(pixels.at(clothing ? 4 : 0, 0).slice(0, 3));
	const sum = [0, 0, 0, 0];
	const step = Math.max(1, Math.floor(Math.min(pixels.width, pixels.height) / 64));
	for (let y = 0; y < pixels.height; y += step)
		for (let x = 0; x < pixels.width; x += step) {
			const [r, g, b, opacity] = pixels.at(x, y);
			for (const [i, part] of [r, g, b].entries()) sum[i]! += part * opacity;
			sum[3]! += opacity;
		}
	return sum[3] === 0 ? null : hex(sum.slice(0, 3).map((n) => n / sum[3]!));
}
