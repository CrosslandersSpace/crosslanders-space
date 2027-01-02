import type { DyePlace } from '../lib/contracts/assets.ts';

/** What the viewer lets a page do with the colours of the thing that it shows. */
export type Dyeing = {
	/** Those that the place takes. `pattern`: it has one, and the thing shows it. */
	dyes: { id: string; name: string; pattern: boolean }[];
	place: DyePlace;
	/** Null: as it comes. */
	chosen(): string | null;
	choose(dye: string | null): void;
	/** Which of its forms is shown. */
	form(): number;
	/** Draws the thing in this colour. False: it is not shown any more. */
	draw(dye: string | null, to: HTMLCanvasElement, signal: AbortSignal): Promise<boolean>;
	/** What the dyes look like on it, the colour that covers the most first. */
	tints(): Promise<Map<string, string[]>>;
};
/** Of one of several things that are worn together. `choose`: the page dresses the figure itself. */
export type DyesOf = { id: string; at: DyePlace; dyes: { id: string; name: string }[]; choose(dye: string | null): void; give(dyeing: Dyeing): void };
export function dyeingOf(place: Element, asked: Omit<DyesOf, 'give'>): Dyeing | null {
	let given: Dyeing | null = null;
	place.dispatchEvent(new CustomEvent<DyesOf>('model-dyes-of', { detail: { ...asked, give: (dyeing) => (given = dyeing) } }));
	return given;
}
/** Asks the view in `place`. Null: nothing is shown there, or it takes no dye. */
export function dyeingIn(place: Element): Dyeing | null {
	let given: Dyeing | null = null;
	place.dispatchEvent(new CustomEvent('model-dyes', { detail: (dyeing: Dyeing) => (given = dyeing) }));
	return given;
}
