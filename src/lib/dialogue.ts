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
	/** What follows stands behind the choice for all of its answers. */
	| { kind: 'joined' }
	/** What follows stands behind a choice, and an answer of that does not say where it leads. */
	| { kind: 'after_open' }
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

/** What only one line leads to stands right behind it, and so does what all answers of one choice lead to, and nothing else. Everything else is a part that is linked from wherever it goes on there. */
export function layOut({ start, blocks }: { start: number | null; blocks: NonNullable<DialogueVersion['blocks']> }): Layout {
	const ways = blocks.map(() => 0);
	for (const line of blocks.flat())
		for (const to of line.after === 'block' ? [line.to] : line.after === 'choice' ? line.options.map((o) => o.to) : []) if (to !== null) ways[to]!++;

	const placed = new Set<number>();
	const loose: Step[][] = [];
	/** Until all is placed, `part` is the number of the block. */
	const goOn = (block: number, depth: number): Step[] =>
		ways[block] !== 1 || depth > DEPTH || block === start || placed.has(block) ? [{ kind: 'go', part: block }] : walk(block, depth);
	const stepsOf = (lines: { line: DialogueLine; id: string }[], depth: number): Step[] =>
		lines.flatMap(({ line, id }, n): Step[] => {
			// A line of the script without a text only leads on.
			const own: Step[] = line.text === null && !line.effect ? [] : [{ kind: 'line', said: line, id }];
			if (line.after === 'choice') {
				const options = line.options.map((said, i) => ({ said, id: `${id}-${i + 1}`, next: said.to === null ? [{ kind: 'open' } as const] : goOn(said.to, depth + 1) }));
				if (n < lines.length - 1) return [...own, { kind: 'choice', options }, ...(line.options.some((o) => o.to === null) ? [{ kind: 'after_open' } as const] : [])];
				const ends = options.map(({ next }) => next.at(-1)!);
				const [end] = ends;
				const common = end?.kind === 'go' && ends.every((e) => e.kind === 'go' && e.part === end.part) ? end.part : null;
				if (common === null || ways[common] !== options.length || common === start || placed.has(common)) return [...own, { kind: 'choice', options }];
				const answers = options.map((o) => ({ ...o, next: o.next.slice(0, -1) }));
				return [...own, { kind: 'choice', options: answers }, { kind: 'joined' }, ...walk(common, depth)];
			}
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

	const numbers = new Map<number, number>();
	const parts: Part[] = [];
	let seen = 0;
	/** The part that begins with this block, and every other one that it leads to. */
	const take = (first: number, known: boolean) => {
		const waiting = [first];
		numbers.set(first, numbers.size + 1);
		const number = (steps: Step[]) => {
			for (const step of steps) {
				if (step.kind === 'choice') for (const { next } of step.options) number(next);
				if (step.kind !== 'go') continue;
				if (!numbers.has(step.part)) {
					numbers.set(step.part, numbers.size + 1);
					waiting.push(step.part);
				}
				step.part = numbers.get(step.part)!;
			}
		};
		for (let block = waiting.shift(); block !== undefined; block = waiting.shift()) {
			const part = { number: numbers.get(block)!, reached: known || block !== first, steps: walk(block, 0) };
			parts.push(part);
			number(part.steps);
			for (; seen < loose.length; seen++) number(loose[seen]!);
		}
	};
	if (start !== null) take(start, true);
	// What is left has no proven way from the beginning: first what nothing leads to, then what only leads to itself.
	for (const some of [blocks.keys().filter((b) => ways[b] === 0), blocks.keys()]) for (const block of [...some]) if (!placed.has(block)) take(block, false);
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
