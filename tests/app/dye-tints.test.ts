import { describe, expect, it } from 'vitest';
import { tellingOf } from '../../src/viewer/samples.ts';

describe('the colours that stand for a dye', () => {
	it('leave out what is the same in all of them', () => {
		const all = [['#aa0000', '#99aa33'], ['#0000aa', '#99aa33']];
		expect(all.map((one) => tellingOf(one, all))).toEqual([['#aa0000'], ['#0000aa']]);
	});
	it('are each there once, and never none', () => {
		expect(tellingOf(['#aa0000', '#aa0000'], [['#aa0000', '#aa0000'], ['#00aa00', '#0000aa']])).toEqual(['#aa0000']);
		expect(tellingOf(['#aa0000'], [['#aa0000']])).toEqual(['#aa0000']);
	});
});
