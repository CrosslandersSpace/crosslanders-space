import type { Target } from '../contracts/web.ts';
import type { Locale } from '../contracts/locales.ts';
import type { BookRow } from '../book/make.ts';
import { readSmallPictures } from './assets/shown.ts';
import { portraitsOf } from './editorial/stories.ts';
import { readContent } from './load.ts';
import { dialoguesFor } from './read-model/dialogue.ts';
import { readGoes } from './read-model/goes.ts';
import { readWhole } from './read-model/read.ts';

/** So many others of its set stand with it. */
const OTHERS = 60;
/** The number of a thing in an address. */
export const NUMBER = /^[1-9]\d{0,17}$/;
/** The page of a thing in the book. A dye, a recipe or a find is there under its own kind. */
export const thingPath = (locale: Locale, { kind, id }: Pick<BookRow, 'kind' | 'id'>) => `/${locale}/book/${kind}/${id}`;

/** All that the site has about a thing, with the pictures of what it names. null: there is none. */
export async function readWholeThing({ data, assets }: App.Locals, id: string, locale: Locale, page = 1, list: string | null = null) {
	const { pictures } = await assets.index('pictures');
	const found = await readContent(data, async (source) => {
		const content = await readWhole(source, id, locale, page, list);
		return content && { content, dialogues: await dialoguesFor(source, content), goes: await readGoes(source, content.entity, locale, pictures, OTHERS) };
	});
	if (!found) return null;
	const { content, goes } = found;
	const named = [content.texts, ...(goes ? [goes.texts] : [])].flatMap(({ texts }) => texts.flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : [])));
	const people = [...Object.values(content.givers ?? {}).flatMap((g: Target) => (g.state === 'resolved' ? [g.ref.id] : [])), ...content.texts.texts.flatMap(({ ref }) => (ref.type === 'character' ? [ref.id] : []))];
	const portraits = await portraitsOf(assets);
	return {
		...found,
		small: await readSmallPictures(assets, [...new Set(named)]),
		faces: Object.fromEntries([...new Set(people)].flatMap((who) => (portraits.has(who) ? [[who, portraits.get(who)!]] : [])))
	};
}
