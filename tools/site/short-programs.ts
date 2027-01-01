import type { Plugin } from 'vite';

/** Without the lines that hold nothing but a comment, and without what stands before a line. Each line that is left stays a line of its own. */
export const shortened = (code: string) =>
	code
		.replace(/^[ \t]*\/\*(?:(?!\*\/)[\s\S])*\*\/[ \t]*\r?\n/gm, '')
		.replace(/^[ \t]*\/\/.*\r?\n/gm, '')
		.replace(/^\t+/gm, '');

/** The programs for the graphics processor are text in the sources of the 3D view, which no tool makes shorter: readers would load their comments too. */
export const shortPrograms = (): Plugin => ({
	name: 'short-programs',
	enforce: 'pre',
	transform: (code, id) => (/\/src\/viewer\/[^/]+\.ts(\?|$)/.test(id) ? { code: shortened(code), map: null } : null)
});
