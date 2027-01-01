import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { shortened } from '../../tools/site/short-programs.ts';

it('leaves out comments on lines of their own and what stands before a line, and nothing else', () => {
	const code = ['/** About', ' * it. */', 'const A = `', '\t// Said here.', '\t#ifdef B', '\t\tfloat c = 1.0; // stays', '\t#endif', '\t/* one */', '\t/* two */ float d;', '`;', "const at = 'https://example.test//x';", ''].join('\n');
	expect(shortened(code)).toBe(['const A = `', '#ifdef B', 'float c = 1.0; // stays', '#endif', '/* two */ float d;', '`;', "const at = 'https://example.test//x';", ''].join('\n'));
});

it('leaves out nothing that the 3D view looks for in its own programs', () => {
	const sources = readdirSync('src/viewer').map((file) => readFileSync(`src/viewer/${file}`, 'utf8'));
	expect(sources.length).toBeGreaterThan(5);
	// No text is cut or found at a comment: written in a pattern or in a text.
	for (const source of sources) expect(source).not.toMatch(/\b(?:replace|replaceAll|split|indexOf|includes|match)\((?:['"`]|\/)(?:\/\/|\/\*|\\\/\\[/*])/);
});
