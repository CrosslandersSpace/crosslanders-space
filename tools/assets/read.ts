/** Reads what the makers of models, dyes, sounds and pictures give out: `assets.jsonl` and `files/`. It changes nothing there. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { indexOf, isOfFigure, isOfWaystation, placeOfFile, problemOfLine, type AssetIndex, type AnyLine, type Media, type PictureLine, formOfPicture } from '../../src/lib/contracts/assets.ts';
import { CALENDAR, coloursIn, inSeason, isSeasonTable, type Seasonal, type SeasonName, type SeasonTable } from '../../src/lib/season.ts';
import { isInstrument, isScore } from '../../src/lib/contracts/songs.ts';
import type { EntityRef, WebProjection } from '../../src/lib/contracts/web.ts';
import { unpack } from '../../src/lib/waystation/pack.ts';
import { colourOf } from './colour.ts';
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
	'application/json': at(0, '{'),
	'application/gzip': at(0, '\x1f\x8b')
};
/** What is wrong with the content of a file of a song or an instrument, or of the colours of the seasons. */
function problemOfContent(use: AnyLine['use'] | null, bytes: Buffer): string | null {
	const right = use === 'score' ? isScore : use === 'instrument' ? isInstrument : use === 'season' ? isSeasonTable : null;
	if (!right) return null;
	try {
		return right(JSON.parse(bytes.toString('utf8'))) ? null : use;
	} catch {
		return use;
	}
}
/** What a model says in words: names of its parts can be names of the game's program. */
export const wordsOfModel = (bytes: Buffer): string => bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8');

/** The colours of the seasons that its materials ask for. */
const seasonalIn = (bytes: Buffer): string[] => ((JSON.parse(wordsOfModel(bytes)) as { materials?: { extras?: { season?: Seasonal } }[] }).materials ?? []).flatMap(({ extras }) => (extras?.season ? coloursIn(extras.season) : []));

export type Release = {
	index: AssetIndex;
	/** Each file once, of the things that readers can see. */
	files: { from: string; to: string }[];
	/** The words in models, songs and instruments, to look for internal names. */
	words: string[];
	leftOut: number;
	problems: string[];
};

/**
 * `directories`: one for each maker. Together they are one release. `only`: for a site that is made for one season, which
 * gets only the pictures of it. null: all of them, and each page takes its own.
 */
export async function readAssets(directories: string[], projection: WebProjection, only: SeasonName | null = null): Promise<Release> {
	const problems: string[] = [];
	const lines: { text: string; from: string; at: string }[] = [];
	for (const [n, from] of directories.entries())
		for (const [i, text] of (await readFile(join(from, 'assets.jsonl'), 'utf8')).split('\n').entries())
			if (text.trim() !== '') lines.push({ text, from, at: `${directories.length > 1 ? `folder ${n + 1}, ` : ''}line ${i + 1}` });
	const made: { line: AnyLine; directory: string }[] = [];
	for (const { text, from, at } of lines) {
		let line: unknown;
		try {
			line = JSON.parse(text);
		} catch {
			line = null;
		}
		const problem = problemOfLine(line);
		if (problem) problems.push(`${at}: ${problem}`);
		else made.push({ line: line as AnyLine, directory: from });
	}

	// Of pictures made for other seasons than the only one not even the files go on.
	const isPicture = ({ line }: (typeof made)[number]) => line.use === 'picture';
	const taken = new Map([...new Set(only ? [only] : CALENDAR.map((c) => c.season))].map((season) => {
		const { kept, lost } = inSeason(made.filter(isPicture), ({ line }) => `${line.about.type} ${line.about.id}, ${formOfPicture(line as PictureLine)}`, ({ line }) => (line as PictureLine).season, season);
		if (lost.length > 0) problems.push(`no picture for ${season}: ${lost.length}, the first ${lost[0]}`);
		return [season, new Set(kept)] as const;
	}));
	const fine = only ? made.filter((f) => !isPicture(f) || taken.get(only)!.has(f)) : made;

	const entities = new Map(projection.entities.map((e) => [`${e.type}|${e.id}`, e]));
	const there = (ref: EntityRef) => {
		const entity = entities.get(`${ref.type}|${ref.id}`);
		return entity ? labelsOfDye([entity], ref) : null;
	};
	const { index, leftOut } = indexOf(
		fine.map((f) => f.line),
		there
	);
	index.only = only;
	const files = new Map<string, Release['files'][number]>();
	const words = new Set<string>();
	/** The colours of the seasons that models ask for, and one that does. */
	const asked = new Map<string, string>();
	let table: SeasonTable | null = null;
	const wanted = fine.flatMap(({ line, directory }) => {
		if (line.use === 'skin' || line.use === 'no_model' || line.use === 'light' || line.use === 'turn' || line.use === 'view') return [];
		if (line.use === 'face') {
			const { eyes, mouth, brows } = line;
			const pictures = [eyes, mouth, brows.left, brows.right].map((sheet) => ({ ...sheet, media: 'image/png' as const }));
			return [...pictures, { ...brows, media: 'model/gltf-binary' as const }].map((file) => ({ line: file, directory }));
		}
		if (line.use === 'particles') return Object.values(line.pictures).map((file) => ({ line: file, directory }));
		if (line.use === 'flame') return [line.shape, line.noise].map((file) => ({ line: file, directory }));
		if (line.use !== 'sign' && line.use !== 'season' && !isOfFigure(line) && !isOfWaystation(line) && there(line.about) === null) return [];
		const more = line.use === 'model' ? line.with_hat : line.use === 'dye' ? line.pattern : undefined;
		return [{ line, directory }, ...(more ? [{ line: { ...more, media: line.media }, directory }] : [])];
	});
	for (const { line, directory } of wanted) {
		const place = placeOfFile(line);
		const use = 'use' in line ? line.use : null;
		if (files.has(place)) continue;
		const from = join(directory, 'files', place);
		const bytes = await readFile(from).catch(() => null);
		if (!bytes) problems.push(`${place}: missing`);
		else if (bytes.length !== line.bytes) problems.push(`${place}: size`);
		else if (createHash('sha256').update(bytes).digest('hex') !== line.file) problems.push(`${place}: content`);
		else if (!BEGINS[line.media](bytes)) problems.push(`${place}: kind`);
		else if (problemOfContent(use, bytes)) problems.push(`${place}: not a file for ${use}`);
		else {
			files.set(place, { from, to: place });
			if (line.media === 'model/gltf-binary') {
				words.add(wordsOfModel(bytes));
				for (const name of seasonalIn(bytes)) asked.set(name, place);
			}
			if (use === 'season') table = JSON.parse(bytes.toString('utf8')) as SeasonTable;
			if (line.media === 'application/gzip') {
				const pack = unpack(gunzipSync(bytes));
				for (const name of pack.names) if (!/^(photo|flame)\b/.test(name)) words.add(wordsOfModel(Buffer.from(pack.get(name)!)));
			}
			if (line.media === 'application/json') words.add(bytes.toString('utf8'));
		}
	}
	const strips = new Map(fine.flatMap(({ line }) => (line.use === 'dye' ? [[line.file, line] as const] : [])));
	const read = async (file: string) => {
		const from = files.get(placeOfFile({ file, media: 'image/png' }))?.from;
		return from === undefined ? null : readFile(from);
	};
	for (const dye of index.dyes) {
		const [strip, pattern] = [await read(dye.file), dye.pattern && (await read(dye.pattern))];
		if (strip) dye.colour = colourOf(strip, pattern || null, strips.get(dye.file)?.for === 'clothing');
	}
	// The light of a thing holds for one file of its model. With another release it would be lost without a word.
	const models = new Set(fine.flatMap(({ line }) => (line.use === 'model' ? [line.file] : [])));
	const strange = Object.keys(index.lamps).filter((file) => !models.has(file));
	if (strange.length > 0) problems.push(`light for models of another release: ${strange.length} of ${Object.keys(index.lamps).length}, the first ${strange[0]}`);
	const turning = Object.keys(index.turns).filter((file) => !models.has(file));
	if (turning.length > 0) problems.push(`turning parts for models of another release: ${turning.length} of ${Object.keys(index.turns).length}, the first ${turning[0]}`);
	const seen = Object.keys(index.views).filter((key) => !index.models[key]);
	if (seen.length > 0) problems.push(`views of things without a model: ${seen.length} of ${Object.keys(index.views).length}, the first ${seen[0]}`);
	// A file that several things share is not the one of a thing that has another. Then the thing would have no light, and others one that is not theirs.
	const filesOfThing = new Map<string, Set<string>>();
	const keyOf = ({ type, id }: { type: string; id: string }) => `${type} ${id}`;
	for (const { line } of fine) {
		if (line.use !== 'model') continue;
		const own = filesOfThing.get(keyOf(line.about)) ?? new Set();
		filesOfThing.set(keyOf(line.about), own.add(line.file));
	}
	for (const { line } of fine) {
		if (line.use !== 'light' && line.use !== 'turn') continue;
		const own = filesOfThing.get(keyOf(line.about));
		// What no model has is told above.
		if (own && models.has(line.model) && !own.has(line.model)) problems.push(`${line.use === 'light' ? 'light' : 'turning parts'} of ${keyOf(line.about)}: for ${line.model}, which is none of the models of this ${line.about.type}`);
	}
	// Without the table a model has the colours that are in it, which are those of spring.
	const unknown = [...asked].filter(([name]) => !table || !Object.hasOwn(table.colours, name));
	if (unknown.length > 0) problems.push(`colours of the seasons: ${unknown.length} are missing, the first ${unknown[0]![0]} of ${unknown[0]![1]}`);
	const heads = Object.keys(index.faces).filter((file) => !models.has(file));
	if (heads.length > 0) problems.push(`faces for models of another release: ${heads.length}, the first ${heads[0]}`);
	const rest = index.poses.find((p) => p.id === 'rest')?.file;
	const moving = Object.values(index.motions).filter((m) => m.skeleton !== rest).length;
	if (moving > 0) problems.push(`movements for another figure: ${moving}`);
	for (const { flames } of Object.values(index.lamps)) for (const { kind } of flames) if (!index.flames[kind] && !Object.values(index.effects).some((e) => e.kind === kind && e.when === 'on')) problems.push(`flame ${kind}: missing`);
	// Of an instrument that readers can see, each file has to be there too.
	for (const { sounds } of index.instruments)
		for (const { file } of sounds) if (!files.has(placeOfFile({ file, media: 'audio/mp4' }))) problems.push(`${file}: sounds of an instrument are missing`);
	return { index, files: [...files.values()], words: [...words], leftOut, problems };
}
