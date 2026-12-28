/** Reads what the makers of models, dyes, sounds and pictures give out: `assets.jsonl` and `files/`. It changes nothing there. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { indexOf, placeOfFile, problemOfLine, type AssetIndex, type AssetLine, type AvatarLine, type Media } from '../../src/lib/contracts/assets.ts';
import { isInstrument, isScore } from '../../src/lib/contracts/songs.ts';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { labelsOfDye } from '../../src/lib/models/labels.ts';

const at = (place: number, text: string) => (bytes: Buffer) => bytes.subarray(place, place + text.length).toString('latin1') === text;
/** How a file of this kind begins. */
const BEGINS: Record<Media, (bytes: Buffer) => boolean> = {
	'model/gltf-binary': at(0, 'glTF\x02'),
	'image/png': at(1, 'PNG\r\n'),
	'image/webp': at(8, 'WEBP'),
	'audio/mpeg': (bytes) => at(0, 'ID3')(bytes) || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0),
	'audio/mp4': at(4, 'ftyp'),
	'audio/ogg': at(0, 'OggS'),
	'application/json': at(0, '{')
};
/** What is wrong with the content of a file of a song or an instrument. */
function problemOfContent({ use }: AssetLine | AvatarLine, bytes: Buffer): string | null {
	const right = use === 'score' ? isScore : use === 'instrument' ? isInstrument : null;
	if (!right) return null;
	try {
		return right(JSON.parse(bytes.toString('utf8'))) ? null : use;
	} catch {
		return use;
	}
}
/** What a model says in words: names of its parts can be names of the game's program. */
export const wordsOfModel = (bytes: Buffer): string => bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8');

export type Release = {
	index: AssetIndex;
	/** Each file once, of the things that readers can see. */
	files: { from: string; to: string }[];
	/** The words in models, songs and instruments, to look for internal names. */
	words: string[];
	leftOut: number;
	problems: string[];
};

/** `directories`: one for each maker. Together they are one release. */
export async function readAssets(directories: string[], projection: WebProjection): Promise<Release> {
	const problems: string[] = [];
	const lines: { text: string; from: string; at: string }[] = [];
	for (const [n, from] of directories.entries())
		for (const [i, text] of (await readFile(join(from, 'assets.jsonl'), 'utf8')).split('\n').entries())
			if (text.trim() !== '') lines.push({ text, from, at: `${directories.length > 1 ? `folder ${n + 1}, ` : ''}line ${i + 1}` });
	const fine: { line: AssetLine | AvatarLine; directory: string }[] = [];
	for (const { text, from, at } of lines) {
		let line: unknown;
		try {
			line = JSON.parse(text);
		} catch {
			line = null;
		}
		const problem = problemOfLine(line);
		if (problem) problems.push(`${at}: ${problem}`);
		else fine.push({ line: line as AssetLine | AvatarLine, directory: from });
	}

	const entities = new Map(projection.entities.map((e) => [`${e.type}|${e.id}`, e]));
	const there = (ref: AssetLine['about']) => {
		const entity = entities.get(`${ref.type}|${ref.id}`);
		return entity ? labelsOfDye([entity], ref) : null;
	};
	const { index, leftOut } = indexOf(
		fine.map((f) => f.line),
		there
	);
	const files = new Map<string, Release['files'][number]>();
	const words = new Set<string>();
	for (const { line, directory } of fine) {
		if (line.use === 'skin' || (line.use !== 'pose' && there(line.about) === null)) continue;
		const place = placeOfFile(line);
		if (files.has(place)) continue;
		const from = join(directory, 'files', place);
		const bytes = await readFile(from).catch(() => null);
		if (!bytes) problems.push(`${place}: missing`);
		else if (bytes.length !== line.bytes) problems.push(`${place}: size`);
		else if (createHash('sha256').update(bytes).digest('hex') !== line.file) problems.push(`${place}: content`);
		else if (!BEGINS[line.media](bytes)) problems.push(`${place}: kind`);
		else if (problemOfContent(line, bytes)) problems.push(`${place}: not a file for ${problemOfContent(line, bytes)}`);
		else {
			files.set(place, { from, to: place });
			if (line.media === 'model/gltf-binary') words.add(wordsOfModel(bytes));
			if (line.media === 'application/json') words.add(bytes.toString('utf8'));
		}
	}
	// Of an instrument that readers can see, each file has to be there too.
	for (const { sounds } of index.instruments)
		for (const { file } of sounds) if (!files.has(placeOfFile({ file, media: 'audio/mp4' }))) problems.push(`${file}: sounds of an instrument are missing`);
	return { index, files: [...files.values()], words: [...words], leftOut, problems };
}
