import type { Locale } from '../contracts/locales.ts';
import { viewById } from '../contracts/views.ts';
import type { EntityRef } from '../contracts/web.ts';
import { readPictures, readSmallPictures } from './assets/shown.ts';
import type { AssetSource } from './assets/source.ts';
import { portraitsOf } from './editorial/stories.ts';
import { readPage } from './read-model/read.ts';
import type { PageSource } from './read-model/source.ts';

/** What the small card says of an item. null: there is no such item. */
export async function readCard(source: PageSource, assets: AssetSource, id: string, locale: Locale) {
	const content = await readPage(source, viewById('I02V'), id, locale);
	if (content?.kind !== 'entity' || content.entity.type !== 'item') return null;
	const named = content.texts.texts.flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : []));
	const people = Object.values(content.givers ?? {}).flatMap((g) => (g.state === 'resolved' ? [g.ref.id] : []));
	return {
		givers: content.givers ?? {},
		faces: await facesOf(assets, people),
		item: content.entity,
		texts: content.texts,
		picture: (await readPictures(assets, [id], 240))[id] ?? null,
		small: await readSmallPictures(assets, named)
	};
}
export type Card = NonNullable<Awaited<ReturnType<typeof readCard>>>;

/** The portraits that there are of these people. */
export async function facesOf(assets: AssetSource, people: EntityRef['id'][]) {
	const portraits = people.length > 0 ? await portraitsOf(assets) : null;
	return Object.fromEntries(people.flatMap((who) => (portraits?.has(who) ? [[who, portraits.get(who)!]] : [])));
}
