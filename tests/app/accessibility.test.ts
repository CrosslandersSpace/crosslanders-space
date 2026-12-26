import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const css = read('src/app.css');

/** Contrast as defined by WCAG 2. */
const luminance = (hex: string) =>
	[0, 2, 4]
		.map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
		.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
		.reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string) => {
	const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
	return (light! + 0.05) / (dark! + 0.05);
};

describe('styles', () => {
	it('keep text readable on the only background there is', () => {
		expect(contrast('000000', 'ffffff')).toBeCloseTo(21);
		expect(css.match(/background[a-z-]*:/g)).toHaveLength(1);
		expect(css).toContain('background: #fff;');
		// The page asks for a light scheme, so a dark system does not change half of the colours.
		expect(css).toContain('color-scheme: light;');
		for (const name of ['text', 'quiet', 'link']) {
			const colour = new RegExp(`--${name}: #([0-9a-f]{6});`).exec(css)?.[1];
			expect(contrast(colour!, 'ffffff'), name).toBeGreaterThanOrEqual(4.5);
		}
	});
	it('contain no motion', () => {
		expect(css).not.toMatch(/animation|transition|scroll-behavior|@keyframes/);
	});
	it('do not hide the focus of a control', () => {
		expect(css).toMatch(/:is\(a, summary, input, select, button\):focus-visible \{\s*outline: 3px/);
		expect(css.match(/outline: none/g)).toHaveLength(1);
		expect(css).toMatch(/main:focus \{\s*outline: none/);
	});
});

describe('every page', () => {
	const root = new URL('../../', import.meta.url);
	const files = globSync('src/routes/**/+{page,error}.svelte', { cwd: root });
	it('has a title', () => {
		expect(files.length).toBeGreaterThanOrEqual(5);
		expect(read('src/lib/components/Failure.svelte')).toContain('<title>');
		for (const file of files) expect(read(file.replaceAll('\\', '/')), file).toMatch(/<title>|<Failure /);
	});
});
