/**
 * Lists the parts of articles that an editor has to read again before a product export is shown.
 * Reads two things and writes nothing. It prints IDs and codes, never words of an article or of the game.
 * Exit code: 0 nothing to read again (there may be new information), 1 something to read or an article with a mistake, 2 the export is not accepted, 64 wrong use.
 */
import { readFile, stat } from 'node:fs/promises';
import { problemsOf, type Article } from '../../src/lib/contracts/articles.ts';
import { sampleArticles } from '../../src/lib/server/editorial/sample.ts';
import { blocksToReview } from '../../src/lib/server/editorial/show.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { shownOf } from '../../src/lib/server/editorial/stored.ts';
import { importPackage } from '../importer/import.ts';
import { folderStore } from './folder.ts';

const REASONS = {
	text_changed: 'a text of the game is another one than when it was written; the site cannot tell and still shows the part',
	text_gone: 'a text of the game is not in the export, or withheld in it; the site cannot tell and still shows the part',
	changed: 'the fact is another one than when the article was approved; the part is not shown',
	gone: 'the record is not in the export; the part is not shown',
	new_information: 'the export says more of the fact than when it was written; nothing that it said is different, and the part stays',
	name_gone: 'a thing in the text is not in the export; the text shows it as not confirmed'
};

async function readArticles(file: string): Promise<Article[]> {
	if ((await stat(file)).isDirectory()) {
		const { articles } = await folderStore(file).read();
		return (await Promise.all(articles.map(shownOf))).flatMap(({ article }) => article ?? []);
	}
	const read: unknown = JSON.parse(await readFile(file, 'utf8'));
	if (!Array.isArray(read)) throw new Error();
	return read as Article[];
}

async function run([directory, file, ...rest]: string[]): Promise<number> {
	if (!directory || directory.startsWith('-') || rest.length > 0) {
		console.error(`Usage: npm run articles:review -- <package directory> [articles.json | folder of articles]

Of a folder it takes what readers may see. npm run articles:list says what else is in it.
Without either it takes the invented samples of this repository, drafts included.`);
		return 64;
	}
	let articles: Article[];
	let mistakes: { id: string; problems: string[] }[];
	try {
		articles = file ? await readArticles(file) : sampleArticles;
		mistakes = articles.map((a) => ({ id: a.id, problems: problemsOf(a) })).filter((a) => a.problems.length > 0);
	} catch {
		// The message could have a piece of the file in it.
		console.error('Refused: the file has no list of articles.');
		return 1;
	}
	const { projection, texts, report } = await importPackage(directory).catch(() => ({ projection: null, texts: null, report: { status: 'not readable' } }));
	if (!projection || !texts) {
		console.error(`Refused: the package is ${report.status}. The command check of npm run release says why.`);
		return 2;
	}
	const sound = articles.filter((a) => !mistakes.some((m) => m.id === a.id));
	const found = await blocksToReview(sound, createMemorySource(projection), texts);
	for (const { id, problems } of mistakes) console.log(`${/^[a-z0-9-]+$/.test(id) ? id : 'an article without a valid ID'}: ${problems.join(', ')}`);
	for (const { article, block, because, sources } of found)
		console.log([
			`${article} ${block}: ${because} (${REASONS[because]})`,
			...(sources ?? []).flatMap(({ source, changed, added }) => [
				...(changed.length > 0 ? [`  source ${source} changed: ${changed.join(', ')}`] : []),
				...(added.length > 0 ? [`  source ${source} new: ${added.join(', ')}`] : [])
			])
		].join('\n'));
	const more = found.filter((b) => b.because === 'new_information').length;
	const again = found.length - more;
	console.log(`${articles.length} articles, ${mistakes.length} with a mistake, ${again} parts to read again.${more > 0 ? ` New information only: ${more} parts.` : ''}`);
	return mistakes.length + again > 0 ? 1 : 0;
}

process.exitCode = await run(process.argv.slice(2));
