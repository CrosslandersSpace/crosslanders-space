/** How the page of a dialogue is laid out. Nothing here adds an order that the game files do not prove. */
import type { DialogueLine, DialogueOption, DialogueText, DialogueVersion, ShownDialogueText } from './contracts/dialogue.ts';
import { searchKey } from './contracts/search-key.ts';

/** `id`: of the line in its version, for a link to it. */
type Placed<T> = { said: T; id: string };
export type Step =
	| ({ kind: 'line' } & Placed<DialogueLine>)
	/** `next`: what follows this answer alone. */
	| { kind: 'choice'; options: (Placed<DialogueOption> & { next: Step[] })[] }
	| { kind: 'go'; part: number }
	/** It goes on, and where is not read. */
	| { kind: 'open' }
	| { kind: 'end' };
/**
 * `number`: only to find the part. `reached`: something leads to it, or it is the beginning. `loose`: lines of the version
 * that nothing leads to.
 */
export type Part = { number: number; reached: boolean; steps: Step[] };
export type Layout = { parts: Part[]; loose: Step[][] };

/** An answer inside an answer is still easy to follow; deeper ones become parts of their own. */
const DEPTH = 2;

/** What only one line leads to stands right behind it. Everything else is a part that is linked from wherever it goes on there. */
export function layOut({ start, blocks }: { start: number | null; blocks: NonNullable<DialogueVersion['blocks']> }): Layout {
	const ways = blocks.map(() => 0);
	for (const line of blocks.flat())
		for (const to of line.after === 'block' ? [line.to] : line.after === 'choice' ? line.options.map((o) => o.to) : []) if (to !== null) ways[to]!++;

	const numbers = new Map<number, number>();
	const placed = new Set<number>();
	const waiting: number[] = [];
	const partOf = (block: number) => {
		if (!numbers.has(block)) {
			numbers.set(block, numbers.size + 1);
			waiting.push(block);
		}
		return numbers.get(block)!;
	};
	const goOn = (block: number, depth: number): Step[] => {
		if (ways[block] !== 1 || depth > DEPTH || block === start || numbers.has(block) || placed.has(block)) return [{ kind: 'go', part: partOf(block) }];
		return walk(block, depth);
	};
	const loose: Step[][] = [];
	const stepsOf = (lines: { line: DialogueLine; id: string }[], depth: number): Step[] =>
		lines.flatMap(({ line, id }): Step[] => {
			// A line of the script without a text only leads on.
			const own: Step[] = line.text === null && !line.effect ? [] : [{ kind: 'line', said: line, id }];
			if (line.after === 'choice')
				return [
					...own,
					{
						kind: 'choice',
						options: line.options.map((said, n) => ({ said, id: `${id}-${n + 1}`, next: said.to === null ? [{ kind: 'open' }] : goOn(said.to, depth + 1) }))
					}
				];
			if (line.after === 'block') return [...own, ...goOn(line.to, depth)];
			return line.after === 'next_line' ? own : [...own, { kind: line.after === 'end' ? 'end' : 'open' }];
		});
	const walk = (block: number, depth: number): Step[] => {
		placed.add(block);
		const lines = blocks[block]!.map((line, n) => ({ line, id: `${block + 1}-${n + 1}` }));
		const steps = stepsOf(lines.filter((l) => !l.line.notReached), depth);
		const left = lines.filter((l) => l.line.notReached);
		if (left.length > 0) loose.push(stepsOf(left, 0));
		return steps;
	};

	const parts: Part[] = [];
	const take = (reached: (block: number) => boolean) => {
		for (let block = waiting.shift(); block !== undefined; block = waiting.shift())
			parts.push({ number: numbers.get(block)!, reached: reached(block), steps: walk(block, 0) });
	};
	if (start !== null) partOf(start);
	take(() => true);
	// What is left has no proven way from the beginning: first what nothing leads to, then what only leads to itself.
	for (const some of [blocks.keys().filter((b) => ways[b] === 0), blocks.keys()])
		for (const block of [...some]) {
			if (placed.has(block)) continue;
			partOf(block);
			take((b) => b !== block);
		}
	return { parts, loose };
}

/** The words of a text without what the game fills in. */
export const wordsIn = (text: DialogueText): string =>
	typeof text === 'string' ? text : text.map((p) => (typeof p === 'string' ? p : p.is === 'player_forms' ? p.forms.join('/') : ' ')).join('');

/** Numbers of the texts with these words. Compared like names: see `searchKey`. */
export function findTexts(texts: (ShownDialogueText | null)[], words: string): Set<number> {
	const wanted = searchKey(words);
	return new Set(wanted === '' ? [] : texts.flatMap((t, n) => (t && searchKey(wordsIn(t.text)).includes(wanted) ? [n] : [])));
}

/** The lines and answers of a layout, in the order of the page. */
export function* linesOf(steps: Step[]): Generator<Placed<DialogueLine | DialogueOption>> {
	for (const step of steps) {
		if (step.kind === 'line') yield step;
		if (step.kind === 'choice')
			for (const option of step.options) {
				yield option;
				yield* linesOf(option.next);
			}
	}
}
