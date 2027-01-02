import type { AssetIndex } from '../../contracts/assets.ts';
import type { AssetSource } from './source.ts';

/** The colour of each dye that has a single one, `#rrggbb`, by its number. */
export type DyeColours = Map<string, string>;
const known = new WeakMap<AssetIndex['dyes'], DyeColours>();

export async function dyeColours(assets: AssetSource): Promise<DyeColours> {
	const { dyes: lines } = await assets.index('dyes');
	let colours = known.get(lines);
	if (!colours) {
		const all = Map.groupBy(lines, (d) => d.id);
		colours = new Map(
			[...all].flatMap(([id, dyes]) => {
				const [first, ...others] = new Set(dyes.map((d) => d.colour));
				return first && others.length === 0 ? [[id, first] as const] : [];
			})
		);
		known.set(lines, colours);
	}
	return colours;
}
