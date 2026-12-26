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
	return found;
}

describe('workflows', () => {
	const files = readdirSync(directory);
	it('exist', () => expect(files).toContain('ci.yml'));
	it.each(files)('%s runs only on GitHub-hosted runners without privileges', (name) => {
		expect(violations(readFileSync(new URL(name, directory), 'utf8'))).toEqual([]);
	});
});

describe('the workflow check notices', () => {
	const good = readFileSync(new URL('ci.yml', directory), 'utf8');
	it.each([
		['a self-hosted runner', 'runs-on: ubuntu-latest', 'runs-on: self-hosted'],
		['a list of labels', 'runs-on: ubuntu-latest', 'runs-on: [windows, grove-ci]'],
		['a runner chosen by an expression', 'runs-on: ubuntu-latest', 'runs-on: ${{ inputs.runner }}'],
		['another quoting', 'runs-on: ubuntu-latest', '"runs-on": custom'],
		['a privileged trigger', 'pull_request:', 'pull_request_target:'],
		['write access', 'contents: read', 'contents: write'],
		['a secret', 'run: npm ci', 'run: echo ${{ secrets.X }}'],
		['an action by tag', /@[0-9a-f]{40}/, '@v7'],
		['another workflow', 'steps:', 'uses: ./.github/workflows/other.yml']
	])('%s', (_name, from, to) => {
		expect(violations(good.replace(from, to))).not.toEqual([]);
	});
});
