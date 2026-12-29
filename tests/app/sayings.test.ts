import { describe, expect, it } from 'vitest';
import { piecesOf } from '../../src/lib/talk/pieces.ts';

describe('what a resident says at once', () => {
	const long = 'あ'.repeat(60);
	it('goes on behind a question in brackets, which is a part of its sentence', () => {
		const text = `${long}。${long}。「？」の場所は、一度行くと名前がわかります。`;
		expect(piecesOf([text], 'ja')).toEqual([[`${long}。`], [`${long}。`, '「？」の場所は、一度行くと名前がわかります。']]);
	});
	it('ends behind a sentence in brackets that nothing follows', () => {
		expect(piecesOf([`「${long}？」「${long}。」`], 'ja')).toEqual([[`「${long}？」`], [`「${long}。」`]]);
	});
	it('is the same text again, put together', () => {
		for (const text of ['「どこ？」と聞く。そう！「ここ！」です。', 'One. Two? Three! "Four?" he said. 16.0.2 is it.'])
			for (const locale of ['ja', 'en'] as const) expect(piecesOf([text], locale).flat().join('')).toBe(text);
	});
});
