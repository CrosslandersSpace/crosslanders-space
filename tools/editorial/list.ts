/**
 * Says of every article in a folder what readers may see of it, and what can be decided about.
 * It writes nothing, and prints IDs, codes and digests, never words of an article.
 * Exit code: 0 everything can be read, 1 something cannot or an article has a mistake, 64 wrong use.
 */
import { ORIGINAL } from '../../src/lib/contracts/articles.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { contentOf, shownOf, standingOf } from '../../src/lib/server/editorial/stored.ts';
import { folderStore } from './folder.ts';

async function run([folder, ...rest]: string[]): Promise<number> {
	if (!folder || folder.startsWith('-') || rest.length > 0) {
		console.error('Usage: npm run articles:list -- <folder of articles, outside of any repository>');
		return 64;
	}
	const read = await folderStore(folder).read().catch(() => null);
	if (!read) {
		// The message could have the path in it.
		console.error('Refused: the folder cannot be read, or it is in a repository.');
		return 1;
	}
	let wrong = read.faults.length;
	for (const stored of read.articles) {
		const { id, revisions, decisions } = stored;
		const shown = await shownOf(stored);
		if (shown.article) {
			const { revision, words, outdated } = shown.article;
			const old = outdated.length > 0 ? `, out of date: ${outdated.join(' ')}` : '';
			console.log(`${id}: revision ${revision} is shown, in ${words.map((w) => w.locale).join(' ')}${old}`);
		} else {
			if (shown.because === 'mistake') wrong++;
			console.log(`${id}: not shown, ${[shown.because, ...shown.problems].join(' ')}`);
		}
		for (const one of revisions.sort((a, b) => a.revision - b.revision)) {
			const said = (subject: Parameters<typeof standingOf>[2], content: string | null) =>
				decisions ? standingOf(decisions, one.revision, subject, content) : 'unknown';
			for (const locale of LOCALES) {
				if (!one.words.some((w) => w.locale === locale)) continue;
				const content = await contentOf(id, one, locale);
				console.log(`  ${one.revision} approval ${locale}: ${said({ about: 'approval', locale }, content)} ${content ?? 'no original'}`);
			}
			const content = await contentOf(id, one, ORIGINAL);
			console.log(`  ${one.revision} publication: ${said({ about: 'publication' }, content)} ${content ?? 'no original'}`);
		}
	}
	for (const { article, revision, code } of read.faults) console.log(`${article ?? 'the folder'}${revision ? ` ${revision}` : ''}: ${code}`);
	console.log(`${read.articles.length} articles, ${wrong} with something wrong.`);
	return wrong > 0 ? 1 : 0;
}

process.exitCode = await run(process.argv.slice(2));
