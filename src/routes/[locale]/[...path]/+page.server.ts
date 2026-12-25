import { error } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { resolveView } from '../../../lib/contracts/views.ts';
import { readPage } from '../../../lib/server/read-model/read.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const found = resolveView(params.path);
	if (!found || !isLocale(params.locale)) error(404);
	const content = readPage(found.view, found.entityId, params.locale);
	if (!content) error(404);
	return { view: found.view, content };
};
