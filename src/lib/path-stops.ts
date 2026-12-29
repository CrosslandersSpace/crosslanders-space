import type { FirstSteps, GuideLine, PathPart, PathStep } from './server/editorial/first-steps.ts';

/** One place on the path where the reader stops. `before`: lines of the guidance that name no quest and lead up to it. */
export type Stop = {
	step: PathStep | null;
	line: GuideLine | null;
	together: boolean;
	before: GuideLine[];
	/** The guidance speaks of another day before it. */
	wait: PathPart['wait'];
	/** The quest before it, which the address names. null: it is the first. */
	after: string | null;
};
export function stopsOf({ parts }: FirstSteps): Stop[] {
	const stops: Stop[] = [];
	let after: string | null = null;
	let before: GuideLine[] = [];
	let wait: PathPart['wait'] = null;
	for (const part of parts) {
		wait = part.wait ?? wait;
		for (const { step, line, together } of part.entries) {
			if (!step) {
				if (line) before.push(line);
				continue;
			}
			stops.push({ step, line, together, before, wait, after });
			[before, wait, after] = [[], null, step.ref.id];
		}
	}
	// What the guidance says last leads to no quest.
	const line = before.pop();
	if (line) stops.push({ step: null, line, together: false, before, wait, after });
	return stops;
}
/** Where somebody goes on who has finished this quest. -1: at the end. null, or a quest that is not on the path: at the beginning. */
export const stopAfter = (stops: Stop[], after: string | null): number => (after !== null && stops.at(-1)?.step?.ref.id === after ? -1 : Math.max(0, stops.findIndex((s) => s.after === after)));
