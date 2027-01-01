import { expect, it } from 'vitest';
import { shortened } from '../../tools/site/short-programs.ts';

it('leaves out comments on lines of their own and what stands before a line, and nothing else', () => {
	const code = ['/** About', ' * it. */', 'const A = `', '\t// Said here.', '\t#ifdef B', '\t\tfloat c = 1.0; // stays', '\t#endif', '\t/* one */', '\t/* two */ float d;', '`;', "const at = 'https://example.test//x';", ''].join('\n');
	expect(shortened(code)).toBe(['const A = `', '#ifdef B', 'float c = 1.0; // stays', '#endif', '/* two */ float d;', '`;', "const at = 'https://example.test//x';", ''].join('\n'));
});
