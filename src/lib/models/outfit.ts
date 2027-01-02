import type { DyePlace, Shine } from '../contracts/assets.ts';
import type { Dyed, Look, Model, ModelFile, Person } from './scene.ts';

/** Without one of these a person has a hole. */
const NEEDED = ['head', 'torso', 'legs', 'feet'];

/** With something for every part of the body where nothing is worn. A part is never covered twice. */
export function filled(worn: Model[], fills: Model[]): Model[] {
	const all = [...worn];
	const isCovered = (part: string) => all.some((m) => m.covers.includes(part));
	for (const part of NEEDED) {
		const fill = isCovered(part) ? undefined : fills.find((f) => f.covers.includes(part) && !f.covers.some(isCovered));
		if (fill) all.push(fill);
	}
	return all;
}

/**
 * What of these is worn: the first that wants a part of the body has it. `null` in `covers`: there is no model.
 * The answer has for each its place in the list of the one that is worn instead of it, or itself.
 */
export function wear(covers: (string[] | null)[]): (number | null)[] {
	const on: number[] = [];
	return covers.map((parts, i) => {
		if (!parts) return null;
		const instead = on.find((other) => covers[other]!.some((part) => parts.includes(part)));
		if (instead !== undefined) return instead;
		on.push(i);
		return i;
	});
}

export type Colouring = { path: string; pattern: boolean };
/** `isPattern`: the alpha of the picture says where, not the columns. */
export type Shining = { glow: Shine; isPattern: boolean };
/** The files that a look needs, each with the pictures of colours for its materials, null for its own, and what of them glows. */
export function filesOf({ things }: Look, find: (id: string) => { models: Model[]; dyes: Record<string, Dyed> }, person: Person | null): { file: ModelFile; colours: Map<number, Colouring | null>; shining: Map<number, Shining> }[] {
	const chosen = things.map(({ id, model, dyes }) => ({ shown: find(id), model: find(id).models[model]!, dyes }));
	const models = filled(
		chosen.map((c) => c.model),
		person?.fills ?? []
	);
	const hat = person !== null && models.some((m) => m.covers.includes('hat'));
	return models.map((model, i) => {
		const file = (hat && model.withHat) || model;
		// The chosen ones come first, in their order.
		const { shown, dyes } = chosen[i] ?? {};
		const dyeAt = (place: DyePlace) => shown?.dyes[dyes?.[place] ?? ''];
		const pattern = dyeAt('item')?.pattern;
		return {
			file,
			colours: new Map<number, Colouring | null>([
				...file.places.map(({ place, material }) => [material, dyeAt(place) ? { path: dyeAt(place)!.path, pattern: false } : null] as const),
				...file.pattern.map((material) => [material, pattern ? { path: pattern, pattern: true } : null] as const)
			]),
			shining: new Map<number, Shining>([
				...file.places.flatMap(({ place, material }) => {
					const dye = dyeAt(place);
					const glow = dye ? dye.glow : file.glow;
					return glow ? [[material, { glow, isPattern: false }] as const] : [];
				}),
				...file.pattern.flatMap((material) => {
					const dye = dyeAt('item');
					return dye?.pattern && dye.glow ? [[material, { glow: dye.glow, isPattern: true }] as const] : [];
				})
			])
		};
	});
}
