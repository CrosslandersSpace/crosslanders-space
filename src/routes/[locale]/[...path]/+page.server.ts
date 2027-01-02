import { error, redirect } from '@sveltejs/kit';
import { isLocale } from '../../../lib/contracts/locales.ts';
import { entityPath } from '../../../lib/contracts/links.ts';
import { readCompared } from '../../../lib/compare-address.ts';
import { readFilter } from '../../../lib/filters.ts';
import { resolveView } from '../../../lib/contracts/views.ts';
import { readOpeningsPlace, readQuestConditions } from '../../../lib/quest-address.ts';
import { readConditions, readPlace, readShopPlace, readSongsPlace, readText } from '../../../lib/search-address.ts';
import { hasFigure, nameOfThing, readDyeSample, readLooks, readModelFacts, readMotionFacts, readPictures, readSmallPictures } from '../../../lib/server/assets/shown.ts';
import { readAllHearable, readHearable } from '../../../lib/server/assets/songs.ts';
import { itemsInWords, itemsOfQuest } from '../../../lib/server/mentioned.ts';
import { thingPath } from '../../../lib/server/book-whole.ts';
import { readContent } from '../../../lib/server/load.ts';
import { readGuide, readGuideStep } from '../../../lib/server/editorial/guide.ts';
import { readQuestionPlace, readQuestions } from '../../../lib/server/editorial/questions.ts';
import { readWorld, readWorldPlace } from '../../../lib/server/editorial/world.ts';
import { dialoguesFor } from '../../../lib/server/read-model/dialogue.ts';
import { readPeopleWithLevels, readPerson } from '../../../lib/server/read-model/person.ts';
import { readComparedItems } from '../../../lib/server/read-model/compared.ts';
import { readGoes } from '../../../lib/server/read-model/goes.ts';
import { readAround } from '../../../lib/server/read-model/around.ts';
import { readBeside, readItems } from '../../../lib/server/read-model/item-page.ts';
import { readLearn } from '../../../lib/server/read-model/learn.ts';
import { readOpenings } from '../../../lib/server/read-model/openings.ts';
import { readQuests } from '../../../lib/server/read-model/quest-list.ts';
import { isNotShown, readPage, viewOf } from '../../../lib/server/read-model/read.ts';
import { readSongs } from '../../../lib/server/read-model/songs.ts';
import { dyeColours } from '../../../lib/server/assets/dye-colours.ts';
import { readWithSections } from '../../../lib/server/read-model/systems.ts';
import { readThemes } from '../../../lib/server/read-model/themes.ts';
import { newAddress } from '../../../lib/server/old-address.ts';
import { portraitsOf, type Portrait } from '../../../lib/server/editorial/stories.ts';
import type { EntityRef, Target } from '../../../lib/contracts/web.ts';
import { withFills } from '../../../lib/server/fills.ts';
import type { PageServerLoad } from './$types';

/** Contents whose things all have their small pictures. */
const PICTURED = ['records', 'merchants', 'section', 'errands', 'quests'] as const;
const isPictured = <C extends { kind: string }>(content: C): content is Extract<C, { kind: (typeof PICTURED)[number] }> => (PICTURED as readonly string[]).includes(content.kind);

export const load: PageServerLoad = async ({ params, url, locals, route, parent }) => {
	const { data, articles, assets } = locals;
	const found = resolveView(params.path);
	const place = readPlace(url.searchParams);
	const { locale } = params;
	if (!found || !isLocale(locale) || !place) error(404);
	const { view, entityId } = found;
	const moved = entityId === null ? newAddress(view.id, url.searchParams) : null;
	if (moved !== null) redirect(308, `/${locale}/${moved}`);
	// Without a choice the way in is the book, where there is one.
	if (view.id === 'I01V' && url.search === '' && locals.book) redirect(307, `/${locale}/book`);
	// The page of a thing is in the book too.
	if (view.id === 'I02V' && locals.book && !url.searchParams.has('list') && place.page === 1) {
		const row = (await locals.book().catch(() => null))?.rows.find((r) => r.id === entityId);
		if (row) redirect(307, thingPath(locale, row));
	}
	const opens = view.id === 'G02' ? readOpeningsPlace(url.searchParams) : undefined;
	if (opens === null || (opens && place.page !== 1)) error(404);
	const songs = view.id === 'I01V' ? readSongsPlace(url.searchParams) : undefined;
	if (songs === null || (songs && place.page !== 1)) error(404);
	const step = view.id === 'G01' ? readGuideStep(url.searchParams) : undefined;
	if (step === null || (step && place.page !== 1)) error(404);
	const asking = view.id === 'C01' ? readQuestionPlace(url.searchParams) : undefined;
	if (asking === null || (asking && place.page !== 1)) error(404);
	const pictured = view.id === 'I01V' || view.id === 'I02V' ? (await assets.index('pictures')).pictures : null;
	// With the book the figure stands beside its list of clothes.
	if (view.id === 'I04V' && locals.book && (!url.searchParams.has('for') || url.searchParams.get('for') === 'outfit') && (await hasFigure(assets))) redirect(307, `/${locale}/book/fashion?fit`);
	// There is no page before the outfits. What stands behind the # goes along, so an outfit that was sent opens there.
	if (view.id === 'I04V' && !url.searchParams.has('for') && (await hasFigure(assets))) redirect(307, `${url.pathname}?for=outfit`);
	const shop = readShopPlace(url.searchParams);
	if (shop === undefined || (shop !== null && view.id !== 'G06')) error(404);
	const { release, owner, content, sections, themes, dialogues, notShown, beside, around, learn, compared, person, people, shownOn, goes } = await readContent(data, async (source) => {
		const owner = entityId === null ? view.id : await viewOf(source, view.id, entityId);
		if (owner !== view.id) return { release: source.release, owner, content: null, sections: [], themes: [], dialogues: [], notShown: false, beside: null, around: null, learn: null, compared: null, person: null, people: null, shownOn: null, goes: null };
		const list = url.searchParams.get('list');
		const { content, sections } =
			view.id === 'I01V'
				? { content: songs ? await readSongs(source, readText(url.searchParams).text, locale) : await readItems(source, readConditions(url.searchParams), locale, place, pictured, () => dyeColours(assets)), sections: [] }
				: view.id === 'G01'
					? { content: await readGuide(articles, source, locale, step), sections: [] }
				: view.id === 'G14'
					? { content: place.page === 1 ? await readWorld(articles, source, assets, readWorldPlace(url.searchParams), locale) : null, sections: [] }
				: view.id === 'C01'
					? { content: await readQuestions(articles, source, locale, asking), sections: [] }
				: view.id === 'G02'
					? {
							content: opens
								? await readOpenings(source, locale)
								: await readQuests(source, readQuestConditions(url.searchParams), locale, place.page),
							sections: []
						}
				: entityId !== null
					? { content: await readPage(source, view, entityId, locale, place.page, list), sections: [] }
					: await readWithSections(source, view, locale, place.page, list, undefined, readFilter(url.searchParams), shop);
		const notShown = !content && entityId !== null && (await isNotShown(source, view.id, entityId));
		const themes = content && entityId === null ? await readThemes(source, view.id, locale) : [];
		const beside = content?.kind === 'entity' && content.entity.type === 'item' ? await readBeside(source, content.entity.id, content.entity.kind, url.searchParams, locale, pictured, () => dyeColours(assets)) : null;
		const around = content?.kind === 'entity' ? await readAround(source, view, content.entity.type, url.searchParams, locale) : null;
		const learn = content?.kind === 'entity' && content.entity.type === 'recipe' ? await readLearn(source, content.entity, locale) : null;
		/** Laid beside each other, at the right of the list. */
		const compared = content?.kind === 'search' && view.id === 'I01V' ? await readComparedItems(source, readCompared(url.searchParams), locale) : null;
		const dyedThing = content?.kind === 'entity' && content.entity.type === 'item' && content.entity.kind === 'dye' ? await readDyeSample(source, assets, content.entity.id) : null;
		const shownOn = dyedThing === null ? null : { id: dyedThing, name: await nameOfThing(source, dyedThing, locale) };
		const goes = beside && content?.kind === 'entity' && content.entity.type === 'item' ? await readGoes(source, content.entity, locale, pictured ?? {}) : null;
		const whose = content?.kind === 'entity' && content.entity.type === 'character' ? content.entity : null;
		const open = whose && content?.kind === 'entity' ? (all: EntityRef[]) => readPerson(source, whose.id, content.progressions, whose.shops.map((s) => s.position), locale, all) : undefined;
		const people = open || (view.id === 'G05' && content?.kind === 'links') ? await readPeopleWithLevels(source, locale, open) : null;
		const person = people?.person ?? null;
		return { release: source.release, owner, content, sections, themes, person, people, dialogues: await dialoguesFor(source, content), notShown, beside, around, learn, compared, shownOn, goes };
	});
	if (entityId !== null && owner !== view.id)
		redirect(307, entityPath({ type: 'quest', id: entityId }, locale, owner === 'G04')! + url.search);
	// 404 also says that a server does not want to tell whether there is something; the page says more.
	if (notShown) error(404, { message: 'not shown', notShown });
	if (!content) error(404);
	/** The item that is open. The list alone asks for none: what belongs to one is many times as large as what finds them all. */
	const opened = view.id === 'I02V' ? entityId : null;
	const isGesture = content.kind === 'entity' && content.entity.type === 'item' && content.entity.systems?.emote !== undefined;
	const model = opened !== null ? ((await readModelFacts(assets, shownOn?.id ?? opened)) ?? (isGesture ? await readMotionFacts(assets, opened) : null)) : null;
	/** Large on the page of an item. */
	const pictures = opened !== null ? await readPictures(assets, [opened], 1024) : await readPictures(assets, compared?.things.map((c) => c.entity.id) ?? [], 240);
	const looks = opened !== null ? await readLooks(assets, opened) : [];
	const list = content.kind === 'search' || content.kind === 'songs' ? content : beside;
	const listPictures = list?.kind === 'search' ? await readPictures(assets, list.results.map((r) => r.ref.id), 160) : {};
	const shownItem = opened !== null && content.kind === 'entity' ? content : null;
	const shownItems = [...(shownItem ? [shownItem] : []), ...(compared ? [compared] : [])];
	const named = shownItems.flatMap((i) => i.texts.texts).flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : []));
	const inWords = content.kind === 'entity' && content.entity.type === 'quest' ? itemsOfQuest(content.entity) : ['guide', 'world', 'questions'].includes(content.kind) ? itemsInWords(content) : [];
	/** What the screen of a person names: gifts, rewards, goods with what they cost, and what recipes make. */
	const givenThings = content.kind === 'entity' && person ? [content.texts, person.texts].flatMap(({ texts }) => texts.flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : []))) : [];
	/** The things of the game's sets, what merchants sell and take, and what the lists of the guide name. */
	const collected = [...(isPictured(content) || (around && content.kind === 'entity') ? [content] : []), ...(around ? [around.content] : []), ...(learn ? [learn] : [])].flatMap((c) => c.texts.texts).flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : []));
	/** What one gets for them. */
	const goneTo = goes ? [...(goes.set?.things ?? []), ...goes.takers.flatMap((t) => t.things)].flatMap(({ target }) => (target.state === 'resolved' ? target.ref.id : [])) : [];
	/** What a recipe, a request or a contest asks for, and what one gets. */
	const askedFor = (content.kind === 'entity' && !['item', 'quest', 'character'].includes(content.entity.type)) || content.kind === 'section' || content.kind === 'errands' ? content.texts.texts.flatMap(({ ref, field }) => (ref.type === 'item' && field === 'name' ? [ref.id] : [])) : [];
	/** Who and what stands at a landmark. */
	const standing = content.kind === 'entity' && content.entity.type === 'landmark' ? (content.entity.standingThere ?? []) : [];
	/** What a plant likes, or the plants that like a thing: they are chosen by their looks. These few may also have a large picture, if no small one was made. */
	const liked = shownItem?.entity.type === 'item' ? [...(shownItem.entity.plant?.likes ?? []).flatMap((l) => l.examples), ...(shownItem.entity.likedBy?.examples ?? [])].flatMap((t) => (t.state === 'resolved' ? [t.ref.id] : [])) : [];
	const small = { ...(await readPictures(assets, [...liked, ...standing.flatMap((t) => (t.state === 'resolved' && t.ref.type === 'item' ? [t.ref.id] : []))], 128)), ...(await readSmallPictures(assets, [...new Set([...named, ...askedFor, ...goneTo, ...collected, ...inWords, ...givenThings, ...[...Object.values(list?.tiles ?? {}), ...(compared?.things ?? []).flatMap((c) => c.tile ?? [])].flatMap((t) => t.price?.costs.map((c) => c.target.ref.id) ?? [])])])) };
	const giver = content.kind === 'entity' && content.entity.type === 'quest' ? content.entity.giver : null;
	const givers = [...(learn ? [...learn.levels.map((l) => l.of), ...learn.prices.map((p) => p.via)] : []), ...shownItems.flatMap((i) => Object.values(i.givers ?? {})), ...(giver ? [giver] : []), ...standing, ...(content.kind === 'quests' ? [...content.rows.map((r) => r.giver), ...content.givers.map((g): Target => ({ state: 'resolved', ref: g.ref }))] : [])];
	const portraits = people || givers.length > 0 || content.kind === 'merchants' ? await portraitsOf(assets) : new Map<string, Portrait>();
	const faces = Object.fromEntries(people || content.kind === 'merchants' ? portraits : givers.flatMap((p) => (p.state === 'resolved' && portraits.has(p.ref.id) ? [[p.ref.id, portraits.get(p.ref.id)!]] : [])));
	const giverFace = (giver?.state === 'resolved' && faces[giver.ref.id]) || null;
	const hearable = opened !== null ? await readHearable(assets, opened) : null;
	const figure = view.id === 'I04V' && (await hasFigure(assets));
	const fashion = view.id === 'I04V' && url.searchParams.get('for') === 'outfit';
	const allHearable = list?.kind === 'songs' ? await readAllHearable(assets) : [];
	// The release of this content: it takes the place of the one the frame was loaded with.
	return withFills({ locals, route, parent }, { view, content, sections, themes, dialogues, person, people, model, shownOn, goes, pictures, looks, beside, around, learn, compared, listPictures, small, faces, giverFace, figure, fashion, hearable, allHearable, assetsSample: assets.sample, release, outage: null });
};
