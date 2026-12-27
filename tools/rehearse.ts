/**
 * Takes in two packages of this machine as the README describes it for a real store, on throwaway stores in the
 * memory of this process. Nothing else is asked or changed. The steps are in tests/fixtures/rehearsal.ts.
 * Exit code: 0 every step went well, 1 one did not, 2 all did and a person has something to read or decide, 64 wrong use.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const USAGE = `Usage: npm run rehearse -- <full package that is public now> <full package that is to follow>

  --list <directory>       a list of changes from the first to the second, to be loaded instead of the second
  --articles <file|folder> the approved articles, compared as by npm run articles:review`;

function readArguments() {
	try {
		const { values, positionals } = parseArgs({ allowPositionals: true, options: { list: { type: 'string' }, articles: { type: 'string' } } });
		const [previous, next] = positionals;
		if (positionals.length !== 2 || [previous, next, values.list, values.articles].some((path) => path !== undefined && !existsSync(path))) return null;
		// The tests run in the folder of the repository.
		const full = (path: string | undefined) => path && resolve(path);
		return { previous: full(previous), next: full(next), list: full(values.list), articles: full(values.articles) };
	} catch {
		return null;
	}
}

async function run(): Promise<number> {
	const given = readArguments();
	if (!given) {
		console.error(USAGE);
		return 64;
	}
	const folder = await mkdtemp(join(tmpdir(), 'space-rehearsal-'));
	try {
		const result = join(folder, 'result.json');
		const environment = Object.entries(process.env).filter(([name]) => !/^(PG|SPACE_|TEST_)/.test(name));
		const child = spawn(
			process.execPath,
			['node_modules/vitest/vitest.mjs', 'run', 'tests/integration/rehearsal.test.ts', '--reporter=dot', '--disable-console-intercept'],
			{
				cwd: fileURLToPath(new URL('../', import.meta.url)),
				env: { ...Object.fromEntries(environment), REHEARSAL: JSON.stringify({ ...given, result }) },
				stdio: ['ignore', 'inherit', 'inherit']
			}
		);
		const code = await new Promise<number | null>((done, failed) => child.on('error', failed).on('close', done));
		if (code !== 0) {
			console.error('A step did not go as it has to. Do not load this package into a real store before it is known why.');
			return 1;
		}
		const { forAPerson, pages } = JSON.parse(await readFile(result, 'utf8')) as { forAPerson: string[]; pages: number };
		console.log(`Every step went well. Pages looked at: ${pages}.`);
		if (forAPerson.length === 0) return 0;
		console.log(['For a person, before the release is public:', ...forAPerson.map((line) => `  ${line}`)].join('\n'));
		return 2;
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}

process.exitCode = await run();
