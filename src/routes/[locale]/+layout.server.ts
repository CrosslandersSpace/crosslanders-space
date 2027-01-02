import { error } from '@sveltejs/kit';
import { isLocale } from '../../lib/contracts/locales.ts';
import { readRelease } from '../../lib/server/load.ts';
import { resolveView } from '../../lib/contracts/views.ts';
import { readSongsPlace } from '../../lib/search-address.ts';
import { placeBehind } from '../../lib/waystation/places.ts';
import { readStills } from '../../lib/server/assets/waystation.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ params, locals, url }) => {
	if (!isLocale(params.locale)) error(404);
	const { path } = params as { path?: string };
	const behind = placeBehind(path ? (resolveView(path)?.view.id ?? null) : null, readSongsPlace(url.searchParams) === true);
	const [release, near] = await Promise.all([readRelease(locals.data), readStills(locals.assets, behind)]);
	/** Nothing stands on plain paper: the whole Waystation, if this place has no picture of its own yet. */
	const stills = near.wide.length > 0 || behind === 'home' ? near : await readStills(locals.assets, 'home');
	return { locale: params.locale, ...release, stills };
};
