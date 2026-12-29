import { error } from '@sveltejs/kit';
import { isLocale } from '../../../../lib/contracts/locales.ts';
import { viewById } from '../../../../lib/contracts/views.ts';
import { readPictures, readSmallPictures } from '../../../../lib/server/assets/shown.ts';
import { portraitsOf } from '../../../../lib/server/editorial/stories.ts';
import { readContent } from '../../../../lib/server/load.ts';
import { readPage } from '../../../../lib/server/read-model/read.ts';
import type { PageServerLoad } from './$types';

/** What the small card shows of an item that is mentioned beside another thing: read only when a reader presses it. */
export const load: PageServerLoad = async ({ params: { locale, id }, locals: { data, assets } }) => {
	if (!isLocale(locale) || !/^[1-9]\d{0,17}$/.test(id)) error(404);
	const content = await readContent(data, (source) => readPage(source, viewById('I02V'), id, locale));
	if (content?.kind !== 'entity' || content.entity.type !== 'item') error(404);
	const named = content.texts.texts.flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : []));
	const people = Object.values(content.givers ?? {}).flatMap((g) => (g.state === 'resolved' ? [g.ref.id] : []));
	const portraits = people.length > 0 ? await portraitsOf(assets) : null;
	const faces = Object.fromEntries(people.flatMap((who) => (portraits?.has(who) ? [[who, portraits.get(who)!]] : [])));
	return { givers: content.givers ?? {}, faces, item: content.entity, texts: content.texts, picture: (await readPictures(assets, [id], 240))[id] ?? null, small: await readSmallPictures(assets, named) };
};
