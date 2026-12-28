import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { zstdDecompressSync } from 'node:zlib';
import type { WebProjection } from '../../src/lib/contracts/web.ts';

const WORDS = /[A-Za-z0-9_]{5,}/g;
/** Written as names in a program are, and no reader writes. */
const isInternal = (word: string) => /_|[a-z][A-Z]|\d/.test(word) && !/^\d+$/.test(word);

/** Words of the package that look like names of the program of the game and are in no text for readers. */
export async function internalWords(directory: string, projection: WebProjection): Promise<Set<string>> {
	const found = new Set<string>();
	const walk = (value: unknown): void => {
		if (typeof value === 'string') for (const word of value.match(WORDS) ?? []) if (isInternal(word)) found.add(word);
		if (typeof value === 'object' && value !== null) Object.values(value).forEach(walk);
	};
	for (const name of await readdir(join(directory, 'data'), { recursive: true, withFileTypes: true })) {
		if (!name.isFile()) continue;
		const packed = await readFile(join(name.parentPath, name.name));
		const lines = (name.name.endsWith('.zst') ? zstdDecompressSync(packed) : packed).toString().split('\n');
		for (const line of lines) if (line) walk(JSON.parse(line));
	}
	for (const { text } of [...projection.texts, ...projection.labels, ...projection.kinds]) for (const word of text.match(WORDS) ?? []) found.delete(word);
	for (const { segments } of projection.templates) for (const word of JSON.stringify(segments).match(WORDS) ?? []) found.delete(word);
	return found;
}

/** The internal words in the files. The words of the site's own contract are in its public code. */
export async function leaksIn(files: Map<string, unknown>, internal: Set<string>, sources: string): Promise<string[]> {
	const own = new Set<string>();
	for (const file of await readdir(sources, { recursive: true, withFileTypes: true }))
		if (file.isFile()) for (const word of (await readFile(join(file.parentPath, file.name), 'utf8')).match(WORDS) ?? []) own.add(word);
	return [...files].flatMap(([name, content]) =>
		[...new Set(JSON.stringify(content).match(WORDS) ?? [])].filter((word) => internal.has(word) && !own.has(word)).map((word) => `${name}: ${word}`)
	);
}
