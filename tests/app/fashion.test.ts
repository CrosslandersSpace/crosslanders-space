import { describe, expect, it } from 'vitest';
import { newBoard, type Board } from '../../src/lib/boards/model.ts';
import { dress, dyed, ofBoard, putOn, rankOf, takeOff, wornOf } from '../../src/lib/boards/outfit.ts';
import { fashionEn, fashionJa } from '../../src/lib/messages-fashion.ts';

const COVERS: Record<string, string[]> = { 1: ['torso'], 2: ['torso', 'legs'], 3: ['legs'], 4: ['hat'] };
const covers = (id: string) => COVERS[id] ?? null;
const ids = (worn: { id: string }[]) => worn.map((w) => w.id).join();
const bare = (...all: string[]) => all.map((id) => ({ id, dyes: {} }));

describe('an outfit', () => {
	it('loses what is worn on the same part when something is put on', () => {
		expect(ids(putOn(bare('1', '3', '4'), '2', covers))).toBe('4,2');
		expect(ids(putOn(bare('2', '4'), '1', covers))).toBe('4,1');
	});
	it('keeps what has no model, as nobody knows its part', () => {
		expect(ids(putOn(bare('9'), '1', covers))).toBe('9,1');
		expect(ids(putOn(bare('1'), '9', covers))).toBe('1,9');
	});
	it('takes a dye, gives it back, and loses a thing', () => {
		const red = dyed(bare('1', '3'), '1', 'item', '7');
		expect(red).toEqual([{ id: '1', dyes: { item: '7' } }, { id: '3', dyes: {} }]);
		expect(dyed(red, '1', 'item', null)).toEqual(bare('1', '3'));
		expect(ids(takeOff(red, '1'))).toBe('3');
	});
	it('from a board has the first of each part, and a thing once', () => {
		expect(ids(wornOf(bare('1', '2', '3', '3', '9'), covers))).toBe('1,3,9');
	});
});

describe('an outfit that is saved into a board', () => {
	let count = 0;
	const key = () => `new-${++count}`;
	const board: Board = {
		...newBoard('b', 'Walk', 'outfit', ''),
		pieces: [
			{ key: 'x', type: 'item', id: '1', note: 'mine', colours: { item: '7' } },
			{ key: 'y', type: 'item', id: '2' },
			{ key: 'z', type: 'item', id: '4' }
		]
	};
	it('opens again as it was saved', () => {
		const before = wornOf(ofBoard(board), covers);
		const worn = putOn(before, '2', covers);
		const after = dress(worn, before.map((w) => w.id), key)(board);
		expect(wornOf(ofBoard(after), covers)).toEqual(worn);
	});
	it('leaves what was not worn and all notes, and takes away only what was taken off', () => {
		const before = wornOf(ofBoard(board), covers);
		expect(ids(before)).toBe('1,4');
		const after = dress([{ id: '1', dyes: {} }, { id: '3', dyes: { item: '8' } }], ['1', '4'], key)(board);
		expect(after.pieces).toEqual([
			{ key: 'x', type: 'item', id: '1', note: 'mine' },
			{ key: 'new-1', type: 'item', id: '3', colours: { item: '8' } },
			{ key: 'y', type: 'item', id: '2' }
		]);
	});
});

it('has the groups of clothes as one gets dressed, those with nothing to be seen on the figure last', () => {
	const groups: Record<string, string[][]> = {
		glasses: [['glasses']],
		unseen: [],
		hats: [['hat'], ['hat'], ['head']],
		whole: [['torso', 'legs'], ['torso', 'legs'], ['torso']],
		shoes: [['feet'], ['legs', 'feet']],
		tops: [['torso'], ['torso'], ['torso', 'legs']],
		unnamed: [[]],
		trousers: [['legs']]
	};
	const order = Object.keys(groups).sort((a, b) => rankOf(groups[a]!) - rankOf(groups[b]!));
	expect(order).toEqual(['tops', 'whole', 'trousers', 'shoes', 'hats', 'glasses', 'unnamed', 'unseen']);
});

it('has the same words in both languages', () => {
	expect(Object.keys(fashionJa)).toEqual(Object.keys(fashionEn));
});
