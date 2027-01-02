import type { BookData } from '../lib/server/book.ts';
import type { BookRow } from '../lib/book/make.ts';

/*
 * A dye has no shape: beside the list stands a thing in its colour. The thing stays when another dye is pressed, and only
 * its colour changes. Which dyes a thing takes is known as soon as it was shown once; the others are shown as they are.
 */
export function openSamples(stage: HTMLElement, samples: NonNullable<BookData['samples']>, refused: () => void) {
	const picked = new Map<string, string>();
	const takes = new Map<string, Set<string>>();
	let wanted: BookRow | null = null;
	const selects = () => [...stage.querySelectorAll<HTMLSelectElement>('[data-part="places"] select')];
	const paint = () => {
		const thing = stage.querySelector<HTMLElement>('[data-look-of]')?.dataset.lookOf;
		if (!wanted || !thing || selects().length === 0) return;
		takes.set(thing, new Set(selects().flatMap((s) => [...s.options].map((o) => o.value))));
		if (!takes.get(thing)!.has(wanted.id)) return refused();
		for (const select of selects()) {
			// Of the places of a thing the one that takes this dye, and the others as they come.
			const value = [...select.options].some((o) => o.value === wanted!.id) ? wanted.id : '';
			if (select.value === value) continue;
			select.value = value;
			select.dispatchEvent(new Event('change', { bubbles: true }));
		}
	};
	// It says that it is there just before one can ask it.
	stage.addEventListener('model-look', () => setTimeout(paint), { capture: true });
	const placeOf = (row: BookRow) => {
		const [section = '', part] = row.in?.[0] ?? [];
		return part && samples[`${section}.${part}`] ? `${section}.${part}` : section;
	};
	const of = (row: BookRow): readonly string[] => {
		const all = samples[placeOf(row)] ?? [];
		// Things of one section take the same dyes: what one of them refuses the reader need not try on all.
		return all.some((thing) => takes.get(thing)?.has(row.id) === false) ? [] : all;
	};
	return {
		/** The things that take this dye, as far as one knows. */
		of,
		now(row: BookRow): string | undefined {
			const [all, last] = [of(row), picked.get(placeOf(row))];
			return last !== undefined && all.includes(last) ? last : all[0];
		},
		pick: (row: BookRow, thing: string) => void picked.set(placeOf(row), thing),
		/** After the thing was asked for. */
		dye(row: BookRow) {
			wanted = row;
			stage.dataset.asked = '';
			paint();
		},
		end: () => void (wanted = null)
	};
}
