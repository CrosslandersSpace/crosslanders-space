<script lang="ts">
	import { spoken } from '../hints.ts';
	import { said } from '../languages/plaza.ts';
	import { LOCALE_NAMES, type Locale } from '../contracts/locales.ts';
	import { inLanguage } from '../languages/mark.ts';
	import { searchKey } from '../contracts/search-key.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { QuestionsContent, ShownQuestion } from '../server/editorial/questions.ts';
	import type { Choice } from '../talk/choices.ts';
	import { firstChoices, listOf } from '../talk/first.ts';
	import { say, sayArticle, type Piece } from '../talk/sayings.ts';
	import { TALK } from '../waystation/talk.ts';
	import GameScreen from './GameScreen.svelte';
	import Talk from './Talk.svelte';
	import TalkChoices from './TalkChoices.svelte';
	import TalkScripts from './TalkScripts.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Marj answers what many ask. The answers are of this site; the place of the players is not open, and she says so. */
	let { content, here, title, language, page }: { content: QuestionsContent; here: string; title: string; language: Locale; page: PageContext } = $props();
	const m = $derived(page.m.talk);
	const own = $derived(page.m.questions);

	const wordsOf = (q: ShownQuestion) =>
		searchKey([q.title, ...[q.summary, ...(q.sections ?? []).flatMap((s) => s.blocks)].flatMap((b) => (b.kind === 'text' ? b.parts.map((p) => (typeof p === 'string' ? p : p.target.state === 'resolved' ? (page.nameOf(p.target.ref) ?? '') : '')) : []))].join(''));

	type Step = { pieces: Piece[]; choices: Choice[]; /** The topics, and not what was found. */ asks?: boolean; back: string; /** The name of the thing that the way back leads to. */ toThing?: string; heading?: { words: string; lang?: Locale | undefined }; doubts?: string[]; asked?: ShownQuestion };
	const step = $derived.by((): Step => {
		const { ask, topic, show, text } = content.place;
		const all = content.topics.flatMap((t) => t.questions);
		const toQuestion = (q: ShownQuestion): Choice => ({ href: `${here}?ask=${q.id}`, words: q.title, lang: q.lang, now: q.id === ask });
		const asked = all.find((q) => q.id === ask);
		/** The topics, and the questions of the one that is open below it. */
		const open = content.topics.find((t) => t.topic === topic || (asked && t.questions.includes(asked)));
		const choices = firstChoices('questions', here, language, page.m, { topics: content.topics.map((t) => t.topic) }).flatMap((choice, i) =>
			content.topics[i] === open ? [{ ...choice, now: !asked }, ...open!.questions.map((q) => ({ ...toQuestion(q), deeper: true }))] : [choice]
		);
		if (asked)
			return {
				pieces: sayArticle(asked),
				choices,
				asks: true,
				back: here,
				asked,
				heading: { words: m.questions.ours },
				doubts: asked.translation === 'outdated' || asked.translation === 'missing' ? [page.m.articles.translation[asked.translation](inLanguage(LOCALE_NAMES[asked.lang], asked.lang))] : []
			};
		if (topic) return { pieces: say(open ? m.questions.topicHi(own.topic[topic]) : own.none, language), choices, asks: true, back: here };
		if (show === 'players') return { pieces: say(m.questions.playersHi, language), choices, asks: true, back: here };
		if (content.at) {
			const thing = content.at.state === 'resolved' ? content.at.ref : null;
			const word = thing && page.wordOf(thing);
			const path = thing && page.pathOf(thing);
			const found = all.filter((q) => content.about.includes(q.id));
			return {
				pieces: [...(thing?.type === 'quest' ? say(m.questions.hintFirst, language) : []), ...say(found.length > 0 ? m.questions.aboutFound(found.length) : m.questions.aboutNone, language)],
				choices: [...found.map(toQuestion), { href: here, words: m.questions.more }],
				back: path ?? here,
				...(word && { heading: { words: word.text, lang: word.ours ? undefined : (word.fallback ?? page.locale) }, ...(path && { toThing: spoken(word) }) })
			};
		}
		if (text) {
			const parts = text.split(/\s+/u).map(searchKey).filter((p) => p !== '');
			const found = all.filter((q) => content.about.includes(q.id) || (parts.length > 0 && parts.every((p) => wordsOf(q).includes(p))));
			return { pieces: say(found.length > 0 ? m.questions.found(found.length) : m.questions.nothing, language), choices: [...found.map(toQuestion), { href: here, words: m.questions.more }], back: here };
		}
		const hi = said(TALK.questions.hi, language);
		return { pieces: say(all.length > 0 ? hi : `${hi} ${own.none}`, language), choices, asks: true, back: `/${page.locale}#island` };
	});
	const back = $derived({ href: step.back, words: step.toThing ?? (step.back.endsWith('#island') ? m.plaza : m.back) });
</script>

{#snippet sources()}
	{#if step.asked}
		<p class="part">{own.source}</p>
		<ul>{#each step.asked.sources as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}</ul>
	{/if}
{/snippet}
<TalkScripts />
<GameScreen form="talk" {title} {back}>
	<Talk who={said(TALK.questions.who, language)} heading={step.heading ?? null} pieces={step.pieces} doubts={[...(content.sample ? [page.m.articles.sample] : []), ...(step.doubts ?? [])]} about={sources} {page}>
		<TalkChoices id={content.place.text || content.at ? 'found' : undefined} label={m.choices} list={step.asks ? listOf('questions') : undefined} choices={step.choices} />
		{#if content.topics.length > 0}
			<form action="{here}#found" role="search" aria-label={m.questions.search}>
				<label class="raw" for="ask-for">{m.questions.search}</label>
				<input id="ask-for" type="search" name="q" value={content.place.text ?? ''} maxlength={MAX_TEXT} placeholder={m.questions.search} />
				<button>{m.questions.find}</button>
			</form>
		{/if}
	</Talk>
</GameScreen>

<style>
	form {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
		width: min(26rem, 100%);
	}
	input,
	button {
		min-height: 2.75rem;
		border: 0;
		border-radius: 1.4rem;
		font: inherit;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
	}
	input {
		flex: 1 1 8rem;
		min-width: 0;
		padding: 0 1.1rem;
	}
	button {
		flex: none;
		padding: 0 1.2rem;
		font-weight: 700;
		color: var(--on-dark);
		background: var(--go);
	}
</style>
