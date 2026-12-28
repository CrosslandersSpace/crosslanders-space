import type { DyePlace } from '../contracts/assets.ts';
import type { Look, Model, ModelFile, Shown } from './scene.ts';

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

export type Colouring = { path: string; pattern: boolean };
/** The files that a look needs, each with the pictures of colours for its materials. null: its own. */
export function filesOf({ things, person }: Look, find: (id: string) => Shown): { file: ModelFile; colours: Map<number, Colouring | null> }[] {
	const chosen = things.map(({ id, model, dyes }) => ({ shown: find(id), model: find(id).models[model]!, dyes }));
	const fills = person ? (chosen[0]?.shown.person?.fills ?? []) : [];
	const models = filled(
		chosen.map((c) => c.model),
		fills
	);
	const hat = person !== undefined && models.some((m) => m.covers.includes('hat'));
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
			])
		};
	});
}
