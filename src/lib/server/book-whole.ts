import { inUpgrade, type Upgrade } from '../contracts/book.ts';
import type { Slot, Target } from '../contracts/web.ts';
import type { Locale } from '../contracts/locales.ts';
import type { BookRow } from '../book/make.ts';
import { readSmallPictures } from './assets/shown.ts';
import { portraitsOf } from './editorial/stories.ts';
import { theBook } from './book.ts';
import { readContent } from './load.ts';
import { dialoguesFor } from './read-model/dialogue.ts';
import { readGoes } from './read-model/goes.ts';
import { readWhole, textsOf, type PageTexts } from './read-model/read.ts';
import type { PageSource } from './read-model/source.ts';

/** So many others of its set stand with it. */
const OTHERS = 60;
/** The number of a thing in an address. */
export const NUMBER = /^[1-9]\d{0,17}$/;
/** The page of a thing in the book. A dye, a recipe or a find is there under its own kind. */
export const thingPath = (locale: Locale, { kind, id }: Pick<BookRow, 'kind' | 'id'>) => `/${locale}/book/${kind}/${id}`;

type Step = { target: Target; costs: Slot[] };
export type Better = { tool: Target; grades: { target?: Target; use: number }[]; lines: Step[][]; texts: PageTexts };
/** How a tool gets better, with what each step costs. */
async function readBetter(source: PageSource, { tool, grades, lines }: Upgrade, locale: Locale): Promise<Better> {
	const target = (id: string): Target => ({ state: 'resolved', ref: { type: 'item', id } });
	const costs = new Map((await source.items(lines.flat(), { list: null, page: 1, size: 1 })).map(({ rest, acquisition }) => [rest.id, acquisition.craft?.rows[0]?.costs ?? []]));
	const better = { tool: target(tool), grades: grades.map(({ id, use }) => ({ ...(id !== undefined && { target: target(id) }), use })), lines: lines.map((line) => line.map((id): Step => ({ target: target(id), costs: costs.get(id) ?? [] }))) };
	return { ...better, texts: await textsOf(source, better, [], locale) };
}

/** All that the site has about a thing, with the pictures of what it names. null: there is none. */
export async function readWholeThing(locals: App.Locals, id: string, locale: Locale, page = 1, list: string | null = null) {
	const { data, assets } = locals;
	const { pictures } = await assets.index('pictures');
	const { upgrades = [], makings = {} } = await theBook(locals);
	const upgrade = upgrades.find((u) => inUpgrade(u).includes(id));
	const found = await readContent(data, async (source) => {
		const content = await readWhole(source, id, locale, page, list);
		return content && { content, dialogues: await dialoguesFor(source, content), goes: await readGoes(source, content.entity, locale, pictures, OTHERS), better: upgrade ? await readBetter(source, upgrade, locale) : null };
	});
	if (!found) return null;
	const { content, goes, better } = found;
	const named = [content.texts, ...(goes ? [goes.texts] : []), ...(better ? [better.texts] : [])].flatMap(({ texts }) => texts.flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : [])));
	const people = [...Object.values(content.givers ?? {}).flatMap((g: Target) => (g.state === 'resolved' ? [g.ref.id] : [])), ...content.texts.texts.flatMap(({ ref }) => (ref.type === 'character' ? [ref.id] : []))];
	const portraits = await portraitsOf(assets);
	return {
		...found,
		making: makings[id] ?? null,
		small: await readSmallPictures(assets, [...new Set(named)]),
		faces: Object.fromEntries([...new Set(people)].flatMap((who) => (portraits.has(who) ? [[who, portraits.get(who)!]] : [])))
	};
}
