/** Makes the files of the public test site. Nothing is sent anywhere. */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, readFile, readdir, rm, writeFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as bundle, type Alias } from 'vite';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { bookProblems, type BookSource } from '../../src/lib/contracts/book.ts';
import type { AssetIndex } from '../../src/lib/contracts/assets.ts';
import { problemsOf, publishedOf, type Article } from '../../src/lib/contracts/articles.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { blocksToReview } from '../../src/lib/server/editorial/show.ts';
import { filesOf, type FileName } from '../../src/lib/test-site/files.ts';
import { CONTACT } from '../../src/lib/messages-rights.ts';
import { wordsOf } from '../../src/lib/languages/apart.ts';
import { isLater, wordsFile } from '../../src/lib/test-site/names.ts';
import { TEST_WORDS } from '../../src/lib/test-site/words.ts';
import { importPackage } from '../importer/import.ts';
import { seasonAt } from '../../src/lib/season.ts';
import { withoutCovered } from '../assets/fewer.ts';
import { readAssets, type Release } from '../assets/read.ts';
import { NO_SERVER } from './no-server.ts';
import { internalWords, leaksIn } from './leaks.ts';
import { withoutUnseen } from './unseen.ts';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
/** Ignored by Git: it has the data of the game. */
export const OUT = join(ROOT, 'dist/test-site');
export const CONFIG = join(OUT, 'wrangler.json');
/** The only Worker that these tools know. */
export const NAME = 'crosslanders-space-test';
/** Of the free plan of Cloudflare: https://developers.cloudflare.com/workers/platform/limits/ (read on 2026-12-28). */
const MOST = { files: 20_000, bytes: 25 * 1024 * 1024 };
/** Here it stops, while there is still room to mend something. */
const STOP = 19_500;

/** In bytes. Of the scripts only those of the scene, of the models and of the reader's own records are larger. */
const LARGE = 80_000;

export class Refused extends Error {}

/** In the page itself, so that it can say what is wrong as soon as it is there: nothing else has to come. */
type Own = { script: string; style: string };
const digest = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
const headers = (own: Own) => `/*
  X-Robots-Tag: noindex, nofollow
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'none'; script-src 'self' ${digest(own.script)}; style-src 'self' ${digest(own.style)}; img-src data:; connect-src 'self'; worker-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
/_app/immutable/*
  Cache-Control: public, max-age=31536000, immutable
/_test/data/*
  Cache-Control: public, max-age=31536000, immutable
/assets/*
  Cache-Control: public, max-age=31536000, immutable
  Cross-Origin-Resource-Policy: same-origin
`;

/** What the first page can ask for before the worker is there. Filled in when it is known. */
const NOTHING_AHEAD = '{"data":{},"files":[]}';
const page = (kind: 'start' | 'broken' | 'paused', own: Own) => `<!doctype html>
<html lang="en" data-kind="${kind}">
	<head>
		<meta charset="utf-8" />
		<meta name="viewport" content="width=device-width, initial-scale=1" />
		<meta name="robots" content="noindex, nofollow" />
		<title>Crosslanders’ Space – Test</title>
		<link rel="icon" href="data:," />
		<style>${own.style}</style>
		<script type="application/json" id="words">${JSON.stringify(TEST_WORDS).replaceAll('<', '\\u003c')}</script>
		<script type="application/json" id="ahead">${NOTHING_AHEAD}</script>
		<script type="module">${own.script}</script>
	</head>
	<body>
		<h1>Crosslanders’ Space</h1>
		<p><strong data-part="mark">${TEST_WORDS.en.mark}</strong></p>
		<p data-part="note">${TEST_WORDS.en.note}</p>
		<p role="status" data-part="says"></p>
		<noscript>${Object.entries(TEST_WORDS)
			.map(([locale, m]) => `<p lang="${locale}">${m.noScript}</p>`)
			.join('')}</noscript>
		<p><a href="mailto:${CONTACT}">${CONTACT}</a></p>
		<div data-part="way-out" hidden><button type="button" data-part="again">${TEST_WORDS.en.again}</button><p data-part="again-note"></p></div>
	</body>
</html>
`;

/** One script in one file. */
async function script(out: string, entry: string, to: string, more: { define?: Record<string, string>; alias?: Alias[] } = {}): Promise<void> {
	const folder = join(out, 'files', to, '..');
	await bundle({
		root: ROOT,
		configFile: false,
		envDir: false,
		publicDir: false,
		logLevel: 'error',
		define: { 'process.env.NODE_ENV': '"production"', ...more.define },
		resolve: { alias: more.alias ?? [] },
		build: {
			outDir: folder,
			emptyOutDir: false,
			copyPublicDir: false,
			target: 'es2022',
			rollupOptions: { input: join(ROOT, entry), output: { format: 'iife', entryFileNames: to.split('/').at(-1)! } }
		}
	});
}

async function frame(out: string, kind: 'start' | 'paused'): Promise<void> {
	await rm(out, { recursive: true, force: true });
	await mkdir(join(out, 'files/_test/data'), { recursive: true });
	const made = join(out, 'files/_test/start.js');
	await script(out, 'src/test-site/start.ts', '_test/start.js');
	const own = {
		script: (await readFile(made, 'utf8')).replaceAll('\r', '').replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--'),
		style: (await readFile(join(ROOT, 'src/test-site/start.css'), 'utf8')).replaceAll('\r', '')
	};
	await rm(made);
	await writeFile(join(out, 'files/index.html'), page(kind, own));
	await writeFile(join(out, 'files/_test/broken.html'), page('broken', own));
	await writeFile(join(out, 'files/_headers'), headers(own));
	// No code of its own, no database, no address but the one that every Worker gets.
	const config = {
		name: NAME,
		compatibility_date: '2026-12-17',
		assets: { directory: './files', not_found_handling: 'single-page-application' },
		workers_dev: true,
		preview_urls: false,
		observability: { enabled: false }
	};
	await writeFile(join(out, 'wrangler.json'), JSON.stringify(config, null, '\t'));
}

async function sizes(out: string): Promise<{ files: number; bytes: number; largest: number }> {
	const all = await readdir(join(out, 'files'), { recursive: true, withFileTypes: true });
	const lengths = await Promise.all(all.filter((f) => f.isFile()).map(async (f) => (await stat(join(f.parentPath, f.name))).size));
	const found = { files: lengths.length, bytes: lengths.reduce((a, b) => a + b, 0), largest: Math.max(...lengths) };
	const problem = tooMuch(found);
	if (problem) throw new Refused(problem);
	return found;
}
/** Why the free plan would not take it, or soon not any more. */
export function tooMuch({ files, largest }: { files: number; largest: number }): string | null {
	if (files > STOP) return `too many files: ${files}. The free plan takes ${MOST.files}, and the build stops above ${STOP}. Leave out pictures that nobody needs so large (tools/assets/fewer.ts)`;
	if (largest > MOST.bytes) return `a file is too large for the free plan: ${largest} bytes of ${MOST.bytes}`;
	return null;
}

/** The site that says that it is paused, and a worker that takes the one of the readers away. */
export async function buildPaused(out = OUT) {
	await frame(out, 'paused');
	await script(out, 'src/test-site/off.ts', 'sw.js');
	return sizes(out);
}

type Wanted = {
	/** The product export, or the invented one of the tests. */
	directory: string;
	articles?: string | undefined;
	/** What the makers of models, dyes, sounds and pictures give out. */
	assets?: string[] | undefined;
	/** A folder with `book.json` and the pictures of its first page. */
	book?: string | undefined;
	out?: string;
	/** With the code that was built last. */
	built?: boolean;
	say?: (words: string) => void;
};
/** The name of a file is its digest. A part of it is enough to tell some ten thousand apart, and a list of them is a quarter as long. */
const SHORT = 16;
export function withShortNames<R extends Pick<Release, 'index' | 'files'>>(release: R): R {
	const digest = /[0-9a-f]{64}/;
	const all = new Set(release.files.flatMap(({ to }) => digest.exec(to)?.[0] ?? []));
	const short = (name: string) => name.slice(0, SHORT);
	if (new Set([...all].map(short)).size < all.size) throw new Refused('two files would have the same short name');
	const index = JSON.parse(JSON.stringify(release.index).replace(/"([0-9a-f]{64})"/g, (text, name: string) => (all.has(name) ? `"${short(name)}"` : text))) as AssetIndex;
	return { ...release, index, files: release.files.map(({ from, to }) => ({ from, to: to.replace(digest, short) })) };
}

/** The pictures get names of their content, as all files that are kept for ever. */
export async function readBook(folder: string): Promise<{ source: BookSource; files: { from: string; to: string }[] }> {
	const source = JSON.parse(await readFile(join(folder, 'book.json'), 'utf8')) as BookSource;
	const wrong = bookProblems(source);
	if (wrong.length > 0) throw new Refused(`the book: ${wrong.slice(0, 20).join(', ')}`);
	const names = new Map<string, string>();
	for (const { file } of Object.values(source.tiles).flat()) {
		if (!names.has(file)) names.set(file, `${createHash('sha256').update(await readFile(join(folder, file))).digest('hex').slice(0, SHORT)}.webp`);
	}
	const tiles = Object.fromEntries(Object.entries(source.tiles).map(([kind, pictures]) => [kind, pictures.map((p) => ({ ...p, file: names.get(p.file)! }))]));
	return { source: { ...source, tiles }, files: [...names].map(([file, to]) => ({ from: join(folder, file), to })) };
}

export async function buildSite({ directory, articles: file, assets: made, book: bound, out = OUT, built = false, say = () => {} }: Wanted) {
	const { projection: whole, texts, report } = await importPackage(directory);
	if (!whole || !texts) throw new Refused(`the package is ${report.status}`);
	const book = bound === undefined ? null : await readBook(bound);
	const projection = withoutUnseen(whole, book?.source.unseen ?? []);

	// Ordinary articles need no approval. The condition is that nothing in them is another thing in this release.
	const articles = file === undefined ? [] : (JSON.parse(await readFile(file, 'utf8')) as Article[]);
	const mistakes = articles.filter((a) => problemsOf(a).length > 0).map((a) => a.id);
	const old = (await blocksToReview(articles, createMemorySource(projection), texts)).filter((f) => f.because !== 'new_information');
	if (mistakes.length + old.length > 0) throw new Refused(`articles to read again: ${[...mistakes, ...old.map((f) => `${f.article}/${f.block} ${f.because}`)].join(', ')}`);
	const read = articles.map((a) => ({ ...a, words: a.words.map((w) => (w.approval === 'draft' && w.revision === a.revision ? { ...w, approval: 'approved' as const } : w)) }));
	const assets = made === undefined ? null : withShortNames(withoutCovered(await readAssets(made, projection, seasonAt(Date.now()))));
	if (assets && assets.problems.length > 0) throw new Refused(`files of models: ${assets.problems.slice(0, 20).join(', ')}`);
	const { files, parts } = await filesOf(projection, read.flatMap((a) => publishedOf(a) ?? []), assets?.index, undefined, book?.source);
	for (const locale of LOCALES) {
		const name = wordsFile(locale);
		if (name) files.set(name, wordsOf(locale));
	}
	if (assets) say(`${assets.files.length} files of models, dyes, sounds and pictures; ${assets.leftOut} lines about things that are not in the release; ${assets.saved} pictures left out, because a model or a sharper small one stands in their place`);

	const found = await leaksIn(new Map<string, unknown>([...files, ['models', assets?.words ?? []], ['parts', parts]]), await internalWords(directory, whole), join(ROOT, 'src'));
	if (found.length > 0) throw new Refused(`internal names in the files: ${found.slice(0, 20).join(', ')}`);
	say(`${files.size} files of the release and ${parts.filter((p) => p.length > 0).length} parts of its names, no internal name in them`);

	if (!built) {
		const { status, stderr } = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'test-site'], {
			cwd: ROOT,
			encoding: 'utf8',
			env: { ...process.env, VITEST: undefined }
		});
		if (status !== 0) throw new Error(stderr);
	}
	await frame(out, 'start');
	const server = join(ROOT, '.cloudflare/output/v1/workers/default');
	await cp(join(server, 'assets/_app'), join(out, 'files/_app'), { recursive: true });

	for (const { from, to } of assets?.files ?? []) {
		await mkdir(join(out, 'files/assets', to, '..'), { recursive: true });
		await cp(from, join(out, 'files/assets', to));
	}

	for (const { from, to } of book?.files ?? []) {
		await mkdir(join(out, 'files/assets/book'), { recursive: true });
		await cp(from, join(out, 'files/assets/book', to));
	}

	const data: Partial<Record<FileName, string>> = {};
	for (const [name, content] of files) {
		const text = JSON.stringify(content);
		data[name] = `/_test/data/${name}.${createHash('sha256').update(text).digest('hex').slice(0, 16)}.json`;
		await writeFile(join(out, 'files', data[name]), text);
	}
	const folder = `/_test/data/parts.${createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 16)}/`;
	await mkdir(join(out, 'files', folder));
	for (const [number, rows] of parts.entries()) if (rows.length > 0) await writeFile(join(out, 'files', folder, `${number}.json`), JSON.stringify(rows));
	const app = join(out, 'files/_app');
	const own = (await readdir(app, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => '/_app/' + relative(app, join(f.parentPath, f.name)).replaceAll('\\', '/'));
	const isLarge = new Map(await Promise.all(own.sort().map(async (path) => [path, (await stat(join(out, 'files', path))).size > LARGE] as const)));
	/** What the scripts of the records say, by language: a page brings its own. */
	const words = Object.fromEntries(own.flatMap((path) => { const [, locale] = /\/words-(.+)-[^/]{8}\.js$/.exec(path) ?? []; return locale ? [[locale, path]] : []; }));
	if (Object.keys(words).length !== LOCALES.length) throw new Refused(`words of ${Object.keys(words).length} languages`);
	const version = { data, parts: folder, words, files: own.filter((path) => !isLarge.get(path) && !Object.values(words).includes(path)), large: own.filter((path) => isLarge.get(path)) };
	const start = join(out, 'files/index.html');
	await writeFile(start, (await readFile(start, 'utf8')).replace(NOTHING_AHEAD, JSON.stringify({ data: Object.fromEntries(Object.entries(data).filter(([name]) => !isLater(name))), files: version.files })));
	const worker = (id: string) =>
		script(out, 'src/test-site/worker.ts', 'sw.js', {
			define: { __VERSION__: JSON.stringify({ id, ...version }) },
			alias: [
				{ find: 'site-server', replacement: join(server, 'bundle/index.js') },
				{ find: 'cloudflare:workers', replacement: join(ROOT, 'src/test-site/workers.ts') },
				{ find: 'node:async_hooks', replacement: join(ROOT, 'src/test-site/nothing.ts') },
				...NO_SERVER
			]
		});
	// The mark of the version is made of everything in it.
	await worker('-');
	const id = createHash('sha256').update(await readFile(join(out, 'files/sw.js'))).digest('hex').slice(0, 16);
	await worker(id);
	const all = await sizes(out);
	say(`${all.files} files in all; the build stops above ${STOP}`);
	return { id, release: projection.release, ...all };
}
