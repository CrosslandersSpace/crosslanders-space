import type { AssetIndex } from '../../contracts/assets.ts';
import type { AssetSource } from './source.ts';

/** The colour of each dye that has a single one, `#rrggbb`, by its number. */
export type DyeColours = Map<string, string>;
const known = new WeakMap<AssetIndex, DyeColours>();

export async function dyeColours(assets: AssetSource): Promise<DyeColours> {
	const index = await assets.index();
	let colours = known.get(index);
	if (!colours) {
		const all = Map.groupBy(index.dyes, (d) => d.id);
		colours = new Map(
			[...all].flatMap(([id, dyes]) => {
				const [first, ...others] = new Set(dyes.map((d) => d.colour));
				return first && others.length === 0 ? [[id, first] as const] : [];
			})
		);
		known.set(index, colours);
	}
	return colours;
}
