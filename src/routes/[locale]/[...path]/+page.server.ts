import { error, redirect } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { entityPath } from '../../../lib/contracts/links.ts';
import { readFilter } from '../../../lib/filters.ts';
import { resolveView } from '../../../lib/contracts/views.ts';
import { readMapPlace, readOpeningsPlace, readQuestConditions } from '../../../lib/quest-address.ts';
import { readConditions, readPlace, readSongsPlace, readText } from '../../../lib/search-address.ts';
import { hasFigure, nameOfThing, readDyeSample, readModelFacts, readPictures, readSmallPictures } from '../../../lib/server/assets/shown.ts';
import { readAllHearable, readHearable } from '../../../lib/server/assets/songs.ts';
import { readContent } from '../../../lib/server/load.ts';
import { readGuide, readGuidePlace, readGuideStep } from '../../../lib/server/editorial/guide.ts';
import { readQuestionPlace, readQuestions } from '../../../lib/server/editorial/questions.ts';
import { readWorld, readWorldPlace } from '../../../lib/server/editorial/world.ts';
import { dialoguesFor } from '../../../lib/server/read-model/dialogue.ts';
import { readPeopleWithLevels, readPerson } from '../../../lib/server/read-model/person.ts';
import { readBeside, readItems } from '../../../lib/server/read-model/item-page.ts';
import { readOpenings } from '../../../lib/server/read-model/openings.ts';
import { readQuestMap, readQuests } from '../../../lib/server/read-model/quest-list.ts';
import { isNotShown, readPage, viewOf } from '../../../lib/server/read-model/read.ts';
import { readSongs } from '../../../lib/server/read-model/songs.ts';
import { dyeColours } from '../../../lib/server/assets/dye-colours.ts';
import { readWithSections } from '../../../lib/server/read-model/systems.ts';
import { readThemes } from '../../../lib/server/read-model/themes.ts';
import { neededFor, peopleOf } from '../../../lib/path-needs.ts';
import { stopAfter, stopsOf } from '../../../lib/path-stops.ts';
import { portraitsOf, type Portrait } from '../../../lib/server/editorial/stories.ts';
import type { EntityRef } from '../../../lib/contracts/web.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals: { data, articles, assets } }) => {
	const found = resolveView(params.path);
	const place = readPlace(url.searchParams);
	const { locale } = params;
	if (!found || !isLocale(locale) || !place) error(404);
	const { view, entityId } = found;
	const map = view.id === 'G02' ? readMapPlace(url.searchParams) : undefined;
	if (map === null || (map && place.page !== 1)) error(404);
	const opens = view.id === 'G02' ? readOpeningsPlace(url.searchParams) : undefined;
	if (opens === null || (opens && (map || place.page !== 1))) error(404);
	const songs = view.id === 'I01V' ? readSongsPlace(url.searchParams) : undefined;
	if (songs === null || (songs && place.page !== 1)) error(404);
	const guide = view.id === 'G01' ? readGuidePlace(url.searchParams) : undefined;
	if (guide === null || (view.id === 'G01' && place.page !== 1)) error(404);
	const step = view.id === 'G01' ? readGuideStep(url.searchParams) : undefined;
	if (step === null) error(404);
	const asking = view.id === 'C01' ? readQuestionPlace(url.searchParams) : undefined;
	if (asking === null || (asking && place.page !== 1)) error(404);
	const pictured = view.id === 'I01V' || view.id === 'I02V' ? (await assets.index()).pictures : null;
	// There is no page before the outfits. What stands behind the # goes along, so an outfit that was sent opens there.
	if (view.id === 'I04V' && !url.searchParams.has('for') && (await hasFigure(assets))) redirect(307, `${url.pathname}?for=outfit`);
	const { release, owner, content, sections, themes, dialogues, notShown, beside, person, people, shownOn } = await readContent(data, async (source) => {
		const owner = entityId === null ? view.id : await viewOf(source, view.id, entityId);
		if (owner !== view.id) return { release: source.release, owner, content: null, sections: [], themes: [], dialogues: [], notShown: false, beside: null, person: null, people: null, shownOn: null };
		const list = url.searchParams.get('list');
		const { content, sections } =
			view.id === 'I01V'
				? { content: songs ? await readSongs(source, readText(url.searchParams).text, locale) : await readItems(source, readConditions(url.searchParams), locale, place, pictured, () => dyeColours(assets)), sections: [] }
				: view.id === 'G01'
					? { content: await readGuide(articles, source, guide ?? null, locale, step?.after, step), sections: [] }
				: view.id === 'G14'
					? { content: place.page === 1 ? await readWorld(articles, source, assets, readWorldPlace(url.searchParams), locale) : null, sections: [] }
				: view.id === 'C01'
					? { content: await readQuestions(articles, source, locale, asking), sections: [] }
				: view.id === 'G02'
					? {
							content: opens
								? await readOpenings(source, locale)
								: map
								? await readQuestMap(source, map, locale)
								: await readQuests(source, readQuestConditions(url.searchParams), locale, place.page),
							sections: []
						}
				: entityId !== null
					? { content: await readPage(source, view, entityId, locale, place.page, list), sections: [] }
					: await readWithSections(source, view, locale, place.page, list, undefined, readFilter(url.searchParams));
		const asked = entityId ?? map?.quest ?? null;
		const notShown = !content && asked !== null && (await isNotShown(source, view.id, asked));
		const themes = content && entityId === null ? await readThemes(source, view.id, locale) : [];
		const beside = content?.kind === 'entity' && content.entity.type === 'item' ? await readBeside(source, content.entity.id, content.entity.kind, url.searchParams, locale, pictured, () => dyeColours(assets)) : null;
		const dyedThing = content?.kind === 'entity' && content.entity.type === 'item' && content.entity.kind === 'dye' ? await readDyeSample(source, assets, content.entity.id) : null;
		const shownOn = dyedThing === null ? null : { id: dyedThing, name: await nameOfThing(source, dyedThing, locale) };
		const whose = content?.kind === 'entity' && content.entity.type === 'character' ? content.entity : null;
		const open = whose ? (all: EntityRef[]) => readPerson(source, whose.id, whose.progressions, whose.shops.map((s) => s.position), locale, all) : undefined;
		const people = open || (view.id === 'G05' && content?.kind === 'links') ? await readPeopleWithLevels(source, locale, open) : null;
		const person = people?.person ?? null;
		return { release: source.release, owner, content, sections, themes, person, people, dialogues: await dialoguesFor(source, content), notShown, beside, shownOn };
	});
	if (entityId !== null && owner !== view.id)
		redirect(307, entityPath({ type: 'quest', id: entityId }, locale, owner === 'G04')! + url.search);
	// 404 also says that a server does not want to tell whether there is something; the page says more.
	if (notShown) error(404, { message: 'not shown', notShown });
	if (!content) error(404);
	/** The item that is open. The list alone asks for none: what belongs to one is many times as large as what finds them all. */
	const opened = view.id === 'I02V' ? entityId : null;
	const model = opened !== null ? await readModelFacts(assets, shownOn?.id ?? opened) : null;
	/** Large on the page of an item. */
	const pictures = opened !== null ? await readPictures(assets, [opened], 1024) : {};
	const list = content.kind === 'search' || content.kind === 'songs' ? content : beside;
	const listPictures = list?.kind === 'search' ? await readPictures(assets, list.results.map((r) => r.ref.id), 160) : {};
	const shownItem = opened !== null && content.kind === 'entity' ? content : null;
	const named = shownItem?.texts.texts.flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : [])) ?? [];
	const path = content.kind === 'guide' ? content.path : null;
	const stops = path ? stopsOf(path) : [];
	const stop = content.kind === 'guide' && (content.at.show === 'next' || content.at.after !== null) ? stops[stopAfter(stops, content.at.after)]?.step : null;
	const needed = stop ? neededFor(stop).flatMap((n) => (n.target.state === 'resolved' && n.target.ref.type === 'item' ? [n.target.ref.id] : [])) : [];
	/** What the screen of a person names: gifts, rewards, goods with what they cost, and what recipes make. */
	const givenThings = content.kind === 'entity' && person ? [content.texts, person.texts].flatMap(({ texts }) => texts.flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : []))) : [];
	const small = await readSmallPictures(assets, [...new Set([...named, ...needed, ...givenThings, ...Object.values(list?.tiles ?? {}).flatMap((t) => t.price?.costs.map((c) => c.target.ref.id) ?? [])])]);
	const givers = Object.values(shownItem?.givers ?? {});
	const portraits = stop || people || givers.length > 0 ? await portraitsOf(assets) : new Map<string, Portrait>();
	const faces = Object.fromEntries(people ? portraits : [...(stop ? peopleOf(stop) : []), ...givers].flatMap((p) => (p.state === 'resolved' && portraits.has(p.ref.id) ? [[p.ref.id, portraits.get(p.ref.id)!]] : [])));
	const hearable = opened !== null ? await readHearable(assets, opened) : null;
	const figure = view.id === 'I04V' && (await hasFigure(assets));
	const fashion = view.id === 'I04V' && url.searchParams.get('for') === 'outfit';
	const allHearable = list?.kind === 'songs' ? await readAllHearable(assets) : [];
	// The release of this content: it takes the place of the one the frame was loaded with.
	return { view, content, sections, themes, dialogues, person, people, model, shownOn, pictures, beside, listPictures, small, faces, figure, fashion, hearable, allHearable, assetsSample: assets.sample, release, outage: null };
};
