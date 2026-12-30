import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { plainOf, together, wordsOf } from '../../src/lib/languages/apart.ts';
import { INTERFACE, PLAZA } from '../../src/lib/languages/index.ts';
import { withoutWords } from '../../tools/test-site/without-words.ts';

type Tree = Record<string, unknown>;
const others = LOCALES.filter((l) => l !== 'ja' && l !== 'en');
const shown = (words: unknown) => JSON.stringify(sorted(words));
const sorted = (value: unknown): unknown =>
	typeof value === 'function' ? String(value) : Array.isArray(value) ? value.map(sorted) : typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : value;

const source = (path: string) => readFile(new URL(`../../src/lib/languages/${path}.ts`, import.meta.url), 'utf8');
/** What such a file exports, by the name. */
async function run(code: string): Promise<Record<string, Tree>> {
	const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replace(/from '(\.\.\/[\w-]+\.ts)'/g, (_, path: string) => `from '${new URL(path, new URL('../../src/lib/languages/', import.meta.url)).href}'`);
	return { ...((await import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)) as Record<string, Tree>) };
}

describe.each(others)('the words of %s', (locale) => {
	it('are the same again when the code without plain texts gets them from the file', async () => {
		for (const path of [locale, `script/${locale}`]) {
			const code = await source(path);
			const cut = withoutWords(code);
			// Both by the same compiler, so that a function is the same text.
			const [all, left] = [await run(code), await run(cut)];
			expect(Object.keys(left)).toEqual(Object.keys(all));
			for (const name of Object.keys(all)) expect(shown(together(left[name]!, JSON.parse(JSON.stringify(plainOf(all[name]!))) as Tree)), name).toBe(shown(all[name]));
			// What is written twice is hardly any.
			expect(cut.length, path).toBeLessThan(code.length / 2);
		}
		expect(shown(wordsOf(locale))).toBe(shown({ interface: plainOf(INTERFACE[locale]!), plaza: plainOf(PLAZA[locale]!) }));
	});
});

it('leaves functions, and the texts that they use', () => {
	const cut = withoutWords("const one = 'one';\nexport const a = { b: 'x', c: { d: `y`, e: ['z'], f: (n: number) => `${n} ${one}` }, g: 'last' } satisfies object;\nconst k = { m: 'stays' };");
	expect(cut).not.toMatch(/'x'|`y`|'z'|'last'/);
	expect(cut).toContain("const one = 'one'");
	expect(cut).toContain('f: (n: number) =>');
	expect(cut).toContain("m: 'stays'");
	const f = () => '';
	expect(plainOf({ a: 'x', f, c: { f, d: ['y'] } })).toEqual({ a: 'x', c: { d: ['y'] } });
});
