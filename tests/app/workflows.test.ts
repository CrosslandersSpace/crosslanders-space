import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const directory = new URL('../../.github/workflows/', import.meta.url);

/** What a workflow of this public repository may not do. Returns the reasons. */
function violations(source: string): string[] {
	// Comments may explain a rule by naming what it forbids.
	const lines = source.split(/\r?\n/).map((l) => l.replace(/(^|\s)#.*$/, ''));
	const text = lines.join('\n');
	const found: string[] = [];
	if (/self-hosted|grove-ci/i.test(text)) found.push('names a self-hosted runner');
	const runners = text.match(/runs-on/g)?.length ?? 0;
	const allowed = lines.filter((l) => /^\s*runs-on: ubuntu-latest\s*$/.test(l)).length;
	if (runners === 0 || runners !== allowed) found.push('uses a runner other than ubuntu-latest');
	if (/pull_request_target|workflow_run|workflow_dispatch|workflow_call/.test(text))
		found.push('has a trigger that is not allowed');
	if (/\bsecrets\b/.test(text)) found.push('uses secrets');
	if (/:\s*write\b|write-all/.test(text)) found.push('asks for write access');
	if (!/^permissions:/m.test(text)) found.push('does not limit its permissions');
	for (const line of lines)
		if (/\buses\b/.test(line) && !/^\s*(- )?uses: actions\/[a-z-]+@[0-9a-f]{40}\s*$/.test(line))
			found.push('uses an action that is not from GitHub or not pinned to a commit');
	// A service of a job is a container. Nothing else needs one.
	const images = text.match(/\bimage\b/g)?.length ?? 0;
	if (images !== lines.filter((l) => /^\s*image: postgres:\d+\.\d+@sha256:[0-9a-f]{64}\s*$/.test(l)).length)
		found.push('uses an image other than the official one of PostgreSQL, or one that is not pinned');
	if (/\bcontainer\b/.test(text)) found.push('runs a job in a container');
	if (/artifact/i.test(text)) found.push('keeps files of a run');
	if (lines.filter((l) => /^    timeout-minutes: (\d|1[0-5])\s*$/.test(l)).length !== runners)
		found.push('has a job without a short time limit');
	return found;
}

describe('workflows', () => {
	const files = readdirSync(directory);
	it('exist', () => expect(files).toContain('ci.yml'));
	it.each(files)('%s runs only on GitHub-hosted runners without privileges', (name) => {
		expect(violations(readFileSync(new URL(name, directory), 'utf8'))).toEqual([]);
	});
	it('run the tests in a browser, which are skipped without their variable', () => {
		const browser = readFileSync(new URL('ci.yml', directory), 'utf8').split(/^  browser:$/m)[1];
		expect(browser).toMatch(/run: npm run build\n\s+- run: npm test -- \$\{\{ matrix\.tests \}\} --maxWorkers=\$\{\{ matrix\.workers \|\| 1 \}\} --bail=1\n\s+env:\n\s+TEST_BROWSER: 1\n\n/);
		const parts = [...browser!.matchAll(/^\s+tests: (.+)$/gm)].map(([, tests]) => tests!);
		/** What Vitest does with the words: a file is taken when its path has one of them in it. */
		const taken = (part: string, file: string) => {
			const [words, without] = part.split(' --exclude ');
			const left = without?.match(/^'tests\/browser\/\{([\w,]+)\}\.test\.ts'$/)?.[1]?.split(',') ?? [];
			return words!.split(' ').some((word) => file.includes(word)) && !left.some((name) => file === `tests/browser/${name}.test.ts`);
		};
		const tests = ['browser', 'test-site'].flatMap((folder) =>
			readdirSync(new URL(`../${folder}/`, import.meta.url))
				.filter((name) => name.endsWith('.test.ts'))
				.map((name) => `tests/${folder}/${name}`)
		);
		expect(tests.length).toBeGreaterThan(10);
		// Each of them in one part, and a new one too.
		for (const file of [...tests, 'tests/browser/new.test.ts']) expect([file, parts.filter((part) => taken(part, file)).length]).toEqual([file, 1]);
		// Another build takes the place of the first, so that these are alone.
		expect(parts).toContain('tests/test-site');
	});
	it('run the tests of the store on a server too', () => {
		// Without the variable of tests/fixtures/database.ts these tests would be skipped and the job pass.
		const store = readFileSync(new URL('ci.yml', directory), 'utf8').split(/^  store:$/m)[1];
		expect(store).toMatch(/run: npm test -- tests\/integration .*\n\s+env:\n\s+TEST_POSTGRES: postgresql:\S+@127\.0\.0\.1:5432\/postgres\n/);
		// The build that keeps pages is tested on a server that stays.
		expect(store).toMatch(
			/run: npm run build -- --mode store-kept\n\s+- run: npm test -- tests\/site .*\n\s+env:\n\s+TEST_SITE: kept\n\s+TEST_POSTGRES: \S+\n\s+- run: npm run build -- --mode store\n/
		);
		// The same for tests/site: it needs the build and all three variables, and has to be the last.
		expect(store).toMatch(
			/run: npm run build -- --mode store\n\s+- run: npm test -- tests\/site .*\n\s+env:\n\s+TEST_SITE: 1\n\s+TEST_POSTGRES: \S+\n\s+TEST_POSTGRES_SERVICE: \$\{\{ job\.services\.postgres\.id \}\}\n$/
		);
	});
});

describe('the workflow check notices', () => {
	const good = readFileSync(new URL('ci.yml', directory), 'utf8');
	const second = (from: string, to: string) => {
		const at = good.lastIndexOf(from);
		expect(at).toBeGreaterThan(good.indexOf(from));
		return good.slice(0, at) + to + good.slice(at + from.length);
	};
	it('a self-hosted runner, or no time limit, in the second job', () => {
		expect(violations(second('runs-on: ubuntu-latest', 'runs-on: self-hosted'))).not.toEqual([]);
		expect(violations(second('runs-on: ubuntu-latest', 'runs-on: windows'))).not.toEqual([]);
		expect(violations(second('    timeout-minutes: ', '    # timeout-minutes: '))).not.toEqual([]);
	});

	it.each([
		['a self-hosted runner', 'runs-on: ubuntu-latest', 'runs-on: self-hosted'],
		['a list of labels', 'runs-on: ubuntu-latest', 'runs-on: [windows, grove-ci]'],
		['a runner chosen by an expression', 'runs-on: ubuntu-latest', 'runs-on: ${{ inputs.runner }}'],
		['another quoting', 'runs-on: ubuntu-latest', '"runs-on": custom'],
		['a privileged trigger', 'pull_request:', 'pull_request_target:'],
		['write access', 'contents: read', 'contents: write'],
		['a secret', 'run: npm ci', 'run: echo ${{ secrets.X }}'],
		['an action by tag', /@[0-9a-f]{40}/, '@v7'],
		['another workflow', 'steps:', 'uses: ./.github/workflows/other.yml'],
		['an image by tag', /@sha256:[0-9a-f]{64}/, ''],
		['an image of somebody else', 'image: postgres:', 'image: somebody/postgres:'],
		['an image in another notation', 'image: postgres:', '"image": postgres:'],
		['a container', 'steps:', 'container: node:24\n    steps:'],
		['a file that is kept', 'run: npm ci', 'uses: actions/upload-artifact@3d3c42e5aac5ba805825da76410c181273ba90b1'],
		['a long time limit', 'timeout-minutes: 10', 'timeout-minutes: 100']
	])('%s', (_name, from, to) => {
		expect(violations(good.replace(from, to))).not.toEqual([]);
	});
});
