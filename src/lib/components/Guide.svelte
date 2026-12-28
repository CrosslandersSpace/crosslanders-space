<script lang="ts">
	import { GUIDE_PLACES } from '../contracts/articles.ts';
	import { LOCALE_NAMES, type Locale } from '../contracts/locales.ts';
	import { viewById } from '../contracts/views.ts';
	import { filterQuery, NO_FILTER } from '../filters.ts';
	import type { PageContext } from '../page-context.ts';
	import { stopAfter, stopsOf, type Stop } from '../path-stops.ts';
	import { ALL_QUESTS, mapQuery, OPENINGS, questQuery } from '../quest-address.ts';
	import { SONGS } from '../search-address.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { GuideContent } from '../server/editorial/guide.ts';
	import type { Portrait } from '../server/editorial/stories.ts';
	import type { Choice } from '../talk/choices.ts';
	import { asksOf, firstChoices } from '../talk/first.ts';
	import { ofBlocks, say, sayArticle, sayHint, type Piece } from '../talk/sayings.ts';
	import { TALK } from '../waystation/talk.ts';
	import GameScreen from './GameScreen.svelte';
	import PathOpens from './PathOpens.svelte';
	import PathRow from './PathRow.svelte';
	import PathStepCard from './PathStepCard.svelte';
	import StepFacts from './StepFacts.svelte';
	import Talk from './Talk.svelte';
	import TalkChoices from './TalkChoices.svelte';
	import TalkScripts from './TalkScripts.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Nibbit shows the way through the first quests, one at a time, and tells about places. `here`: the address without a choice. */
	let {
		content,
		small,
		faces,
		here,
		title,
		language,
		page
	}: { content: GuideContent; small: Record<string, Picture>; faces: Record<string, Portrait>; here: string; title: string; language: 'ja' | 'en'; page: PageContext } = $props();
	const m = $derived(page.m.talk.start);
	const own = $derived(page.m.articles);
	const words = $derived(page.m.firstSteps);
	const path = $derived(content.path);
	const stops = $derived(path ? stopsOf(path) : []);
	const hrefOf = (stop: Stop) => (stop.after === null ? `${here}?show=next` : `${here}?after=${stop.after}`);
	/** Ways in for somebody who looks for one thing. */
	const TOPICS = ['G13', 'G02', 'I01V', 'G07', 'G06', 'G05'] as const;
	/** Lists that are narrowed already. What stands in them is from the game files, and their order is none of the game. */
	const quests = $derived(`/${page.locale}/${viewById('G02').path}`);
	const inputs = $derived(page.m.guidance.input);
	const lists = $derived([
		...TOPICS.map((id) => ({ href: `/${page.locale}/${viewById(id).path}`, words: viewById(id).title[language] })),
		{ href: quests + OPENINGS, words: page.m.openings.find },
		{ href: `/${page.locale}/${viewById('I01V').path}${SONGS}`, words: page.m.songs.list },
		{ href: quests + questQuery({ ...ALL_QUESTS, kind: 'campaign' }), words: own.ways.main },
		{ href: quests + questQuery({ ...ALL_QUESTS, unlock: 'completion' }), words: own.ways.completion },
		{ href: quests + questQuery({ ...ALL_QUESTS, unlock: 'recipe' }), words: `${own.ways.recipe} (${page.m.systems.mark.candidate})` },
		{ href: quests + mapQuery(null), words: own.ways.map },
		...(['keyboard', 'gamepad', 'touch'] as const).map((input) => ({
			href: `/${page.locale}/${viewById('G13').path}${filterQuery('tutorials', { ...NO_FILTER, marks: [`input:${input}`] })}`,
			words: own.ways.controls(inputs[input])
		}))
	]);

	type Step = { pieces: Piece[]; heading?: { words: string; lang?: Locale | undefined } | null; choices: Choice[]; back: string; doubts?: string[]; below?: 'step' | 'path' | 'open' | 'beside' | 'waiting' | 'lists'; stop?: Stop };
	const step = $derived.by((): Step => {
		const { ask, show, after } = content.at;
		const asked = TALK.start.asks!;
		const askOf = (id: string) => asksOf('start', [id], here, language);
		const next: Choice[] = stops.length > 0 ? [{ href: `${here}?show=next`, words: m.next, go: true }] : [];
		const more: Choice = { href: `${here}?show=more`, words: page.m.talk.world.more };
		const map: Choice = { href: `${here}?show=path`, words: m.path };
		const written = content.places.filter((p) => p.articles.length > 0);
		if (content.place !== null) {
			const articles = content.places[0]!.articles;
			const at = GUIDE_PLACES.indexOf(content.place);
			return {
				heading: articles[0] ? { words: articles[0].title, lang: articles[0].lang } : { words: own.places[content.place] },
				pieces: articles.length > 0 ? articles.flatMap((a, i) => sayArticle(a).map((piece, j) => (i > 0 && j === 0 ? { ...piece, title: a.title } : piece))) : say(own.none, language),
				choices: [GUIDE_PLACES[at - 1], GUIDE_PLACES[at + 1]].flatMap((place): Choice[] => (place ? [{ href: `${here}?place=${place}`, words: own.places[place] }] : [])),
				back: `${here}?show=places`,
				doubts: articles.map((a) => `${own.translation[a.translation](LOCALE_NAMES[a.lang])} · ${own.revision(a.revision)}`)
			};
		}
		if (ask !== null) {
			const at = asked.findIndex((a) => a.id === ask);
			return { pieces: say(asked[at]!.answer[language], language), choices: [...next, ...[1, 2].flatMap((n) => askOf(asked[(at + n) % asked.length]!.id)), more], back: here };
		}
		if (show === 'next' || after !== null) {
			const at = stopAfter(stops, after);
			const stop = stops[at];
			if (!stop) return { pieces: say(stops.length > 0 ? m.end : m.none, language), choices: [...(stops.length > 0 ? [{ href: `${quests}${questQuery({ ...ALL_QUESTS, kind: 'campaign' })}`, words: words.onward, go: true }, map] : []), more], back: here };
			const name = stop.step && page.wordOf(stop.step.ref);
			const hintOf = (line: Stop['line']) => (line ? page.hintOf(line.quest, line.goal) : null);
			const line = hintOf(stop.line);
			const text = stop.step && page.textOf(stop.step.ref, 'description');
			const description = text ? { complete: true, parts: [{ text: text.text, fallback: text.fallback, inferred: false }] } : stop.step && page.templateOf(stop.step.ref, 'description');
			const following = stops[at + 1];
			const before = stops[at - 1];
			const questPath = stop.step && page.pathOf(stop.step.ref);
			return {
				heading: name ? { words: name.text, lang: name.ours ? undefined : (name.fallback ?? page.locale) } : null,
				pieces: [
					...[...stop.before.map(hintOf), stop.wait?.line ? hintOf(stop.wait.line) : null, line].flatMap((hint) => (hint ? sayHint(hint, page.locale) : [])),
					...(description ? sayHint(description, page.locale, true) : []),
					...(stop.step?.told ?? []).flatMap(({ lang, blocks }) => ofBlocks(blocks, lang))
				],
				choices: [
					...(stop.step ? [{ href: following ? hrefOf(following) : `${here}?after=${stop.step.ref.id}`, words: m.done, go: true }] : []),
					...(before ? [{ href: hrefOf(before), words: m.before }] : []),
					map,
					...(questPath ? [{ href: questPath, words: m.quest }] : []),
					...[...new Set(stop.step?.told.map((t) => t.place))].map((place): Choice => ({ href: `${here}?place=${place}`, words: words.article(own.places[place]) }))
				],
				back: here,
				...(stop.step && { below: 'step' as const }),
				stop,
				doubts: [
					...(stop.wait || (stop.step?.days.length ?? 0) > 0 ? [words.waitNote] : []),
					...(stop.together ? [words.together] : []),
					...(stop.step?.periods?.length ? [page.m.periods.note] : []),
					words.finishedNote,
					words.sureAccept,
					...((stop.step?.opens?.value ?? []).length > 0 ? [words.sureOpens] : [])
				]
			};
		}
		if (show === 'path') return { pieces: say(stops.length > 0 ? m.pathHi : m.none, language), choices: [], back: here, ...(stops.length > 0 && { below: 'path' as const }), doubts: [words.waitNote, words.sureAccept] };
		if (show === 'places') return { pieces: say(m.placesHi, language), choices: written.map(({ place }): Choice => ({ href: `${here}?place=${place}`, words: own.places[place] })), back: here };
		// An address that somebody kept, while the path of today has none of it.
		if (show !== null && show !== 'lists' && show !== 'more' && !path?.[show === 'open' ? 'features' : show].length) return { pieces: say(own.none, language), choices: [more], back: here };
		if (show === 'open') return { pieces: say(m.openHi, language), choices: [{ href: quests + OPENINGS, words: words.allFeatures, go: true }], back: `${here}?show=more`, below: 'open', doubts: [words.sureOpens] };
		if (show === 'beside') return { pieces: say(m.besideHi, language), choices: [], back: `${here}?show=more`, below: 'beside', doubts: [words.besideNote] };
		if (show === 'waiting') return { pieces: say(m.waitingHi, language), choices: [], back: `${here}?show=more`, below: 'waiting', doubts: [words.waitNote] };
		if (show === 'lists') return { pieces: say(m.listsHi, language), choices: [], back: `${here}?show=more`, below: 'lists', doubts: [own.ways.note] };
		if (show === 'more')
			return {
				pieces: say(page.m.talk.world.moreHi, language),
				choices: [
					...['recipes', 'furniture', 'residents', 'chat'].flatMap(askOf),
					...(path && path.features.length > 0 ? [{ href: `${here}?show=open`, words: m.open }] : []),
					...(path && path.beside.length > 0 ? [{ href: `${here}?show=beside`, words: words.beside(path.beside.length) }] : []),
					...(path && path.waiting.length > 0 ? [{ href: `${here}?show=waiting`, words: words.waiting(path.waiting.length) }] : []),
					{ href: `${here}?show=lists`, words: m.lists }
				],
				back: here
			};
		return {
			pieces: say(TALK.start.hi[language], language),
			choices: firstChoices('start', here, language, page.m, { lacks: [...(stops.length > 0 ? [] : ['path' as const]), ...(written.length > 0 ? [] : ['places' as const])] }),
			back: `/${page.locale}#island`
		};
	});
	const back = $derived({ href: step.back, words: step.back.endsWith('#island') ? page.m.talk.plaza : page.m.talk.back });
	const named = (id: string) => ({ state: 'resolved' as const, ref: { type: 'quest' as const, id } });
	/** The order of the path is shown, so where it comes from belongs in the fold. */
	const ordered = $derived(path !== null && (step.below === 'path' || step.stop !== undefined));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
{#snippet below()}
	{#if step.below === 'step' && step.stop?.step}<StepFacts stop={{ ...step.stop, step: step.stop.step }} {small} {faces} {page} />
	{:else if step.below === 'path'}<PathRow {stops} {hrefOf} {page} />
	{:else if step.below === 'open'}<PathOpens path={path!} {page} />
	{:else if step.below === 'lists'}<ul class="links">{#each lists as { href, words } (href)}<li><a {href}>{words}</a></li>{/each}</ul>
	{:else if step.below === 'beside' || step.below === 'waiting'}<ul class="links">{#each path![step.below] as one (one.ref.id)}<li><PathStepCard step={one} {here} {page} /></li>{/each}</ul>
	{/if}
{/snippet}
{#snippet about()}
	{#if ordered && path}
		<p>{path.list ? words.sureOrder : words.sureNoOrder} <TargetLink target={named(path.guide.id)} {page} />{#if path.list}{page.m.search.between}<TargetLink target={named(path.list.id)} {page} />{/if}</p>
	{/if}
{/snippet}
<TalkScripts />
<GameScreen form="talk" {title} {back}>
	<Talk who={TALK.start.who[language]} pieces={step.pieces} heading={step.heading ?? null} doubts={[...(content.sample ? [own.sample] : []), ...(step.doubts ?? [])]} below={step.below ? below : undefined} {about} {page}>
		{#snippet children(end)}<TalkChoices label={page.m.talk.choices} choices={step.choices} {end} />{/snippet}
	</Talk>
</GameScreen>
