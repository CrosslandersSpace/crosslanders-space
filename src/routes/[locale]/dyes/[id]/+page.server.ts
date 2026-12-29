import { error } from '@sveltejs/kit';
import { isLocale } from '../../../../lib/contracts/locales.ts';
import { byColour } from '../../../../lib/colours.ts';
import { dyeColours } from '../../../../lib/server/assets/dye-colours.ts';
import { readShown } from '../../../../lib/server/assets/shown.ts';
import { readContent } from '../../../../lib/server/load.ts';
import type { PageServerLoad } from './$types';

/** The dyes that fit each part of a thing, by their colour: read only when a reader wants to try them. */
export const load: PageServerLoad = async ({ params: { locale, id }, locals: { data, assets } }) => {
	if (!isLocale(locale) || !/^[1-9]\d{0,17}$/.test(id)) error(404);
	const shown = await readContent(data, (source) => readShown(source, assets, id, locale));
	const places = shown?.models[0]?.places.filter((p, i, all) => p.dyes.length > 0 && all.findIndex((q) => q.place === p.place) === i) ?? [];
	if (!shown || places.length === 0) error(404);
	const colours = await dyeColours(assets);
	const order = (a: string, b: string) => {
		const [one, two] = [colours.get(a), colours.get(b)];
		return one && two ? byColour(one, two) || Number(a) - Number(b) : Number(!one) - Number(!two) || Number(a) - Number(b);
	};
	return {
		id,
		name: shown.name,
		places: places.map(({ place, dyes }) => ({ place, dyes: [...dyes].sort(order).map((dye) => ({ id: dye, name: shown.dyes[dye]!.name, colour: colours.get(dye) ?? null })) }))
	};
};
