import { describe, expect, it } from 'vitest';
import { figureIn } from '../../src/client/figure.ts';

const there = { poses: [{ id: 'stand' }, { id: 'sit' }], skins: [{ id: 'skin-1' }, { id: 'skin-2' }] };

describe('the figure as the reader wants it', () => {
	it('is the usual one until something is chosen', () => {
		expect(figureIn({}, there)).toEqual({ pose: 'stand', skin: null });
	});
	it('takes what was chosen, each by itself', () => {
		expect(figureIn({ skin: 'skin-2' }, there)).toEqual({ pose: 'stand', skin: 'skin-2' });
		expect(figureIn({ pose: 'sit' }, there)).toEqual({ pose: 'sit', skin: null });
	});
	it('is the usual one where a thing does not have what was chosen', () => {
		expect(figureIn({ pose: 'dance', skin: 'skin-9' }, there)).toEqual({ pose: 'stand', skin: null });
	});
});
