<script lang="ts">
	import { LOCALE_NAMES } from '../contracts/locales.ts';
	import { searchKey } from '../contracts/search-key.ts';
	import type { PageContext } from '../page-context.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import type { QuestionsContent, ShownQuestion } from '../server/editorial/questions.ts';
	import type { Choice } from '../talk/choices.ts';
	import { FEW, firstChoices } from '../talk/first.ts';
	import { say, sayArticle, type Piece } from '../talk/sayings.ts';
	import { TALK } from '../waystation/talk.ts';
	import GameScreen from './GameScreen.svelte';
	import Talk from './Talk.svelte';
	import TalkChoices from './TalkChoices.svelte';
	import TalkScripts from './TalkScripts.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Marj answers what many ask. The answers are of this site; the place of the players is not open, and she says so. */
	let { content, here, title, language, page }: { content: QuestionsContent; here: string; title: string; language: 'ja' | 'en'; page: PageContext } = $props();
	const m = $derived(page.m.talk);
	const own = $derived(page.m.questions);

		const wordsOf = (q: ShownQuestion) =>
		searchKey([q.title, ...[q.summary, ...(q.sections ?? []).flatMap((s) => s.blocks)].flatMap((b) => (b.kind === 'text' ? b.parts.map((p) => (typeof p === 'string' ? p : p.target.state === 'resolved' ? (page.nameOf(p.target.ref) ?? '') : '')) : []))].join(''));

	type Step = { pieces: Piece[]; choices: Choice[]; back: string; doubts?: string[]; asked?: ShownQuestion; search?: boolean };
	const step = $derived.by((): Step => {
		const { ask, topic, show, text } = content.place;
		const all = content.topics.flatMap((t) => t.questions);
		const toQuestion = (q: ShownQuestion): Choice => ({ href: `${here}?ask=${q.id}`, words: q.title, lang: q.lang });
		const toTopic = (t: QuestionsContent['topics'][number]): Choice => ({ href: `${here}?topic=${t.topic}`, words: own.topic[t.topic] });
		const topics: Choice = { href: `${here}?show=topics`, words: m.questions.more };
		const players: Choice = { href: `${here}?show=players`, words: m.questions.players };
		const asked = all.find((q) => q.id === ask);
		if (asked) {
			const mine = content.topics.find((t) => t.questions.includes(asked))!;
			const at = mine.questions.indexOf(asked);
			const others = [...mine.questions.slice(at + 1), ...mine.questions.slice(0, at)].slice(0, FEW);
			return {
				pieces: sayArticle(asked),
				choices: [...others.map(toQuestion), topics],
				back: `${here}?topic=${mine.topic}`,
				asked,
				doubts: asked.translation === 'outdated' || asked.translation === 'missing' ? [page.m.articles.translation[asked.translation](LOCALE_NAMES[asked.lang])] : []
			};
		}
		if (topic) return { pieces: say(m.questions.topicHi(own.topic[topic]), language), choices: [...(content.topics.find((t) => t.topic === topic)?.questions ?? []).map(toQuestion), topics], back: here };
		if (show === 'topics') return { pieces: say(m.questions.topicsHi, language), choices: [...content.topics.map(toTopic), players], back: here, search: true };
		if (show === 'players') return { pieces: say(m.questions.playersHi, language), choices: [topics], back: here };
		if (text) {
			const parts = text.split(/\s+/u).map(searchKey).filter((p) => p !== '');
			const found = all.filter((q) => parts.length > 0 && parts.every((p) => wordsOf(q).includes(p)));
			return { pieces: say(found.length > 0 ? m.questions.found(found.length) : m.questions.nothing, language), choices: [...found.map(toQuestion), topics], back: here, search: true };
		}
		const hi = TALK.questions.hi[language];
		return {
			pieces: say(all.length > 0 ? hi : `${hi} ${own.none}`, language),
			choices: firstChoices('questions', here, language, page.m, { topics: content.topics.map((t) => t.topic) }),
			back: `/${page.locale}#island`,
			search: all.length > 0
		};
	});
	const back = $derived({ href: step.back, words: step.back.endsWith('#island') ? m.plaza : m.back });
</script>

{#snippet sources()}
	{#if step.asked}
		<p class="part">{own.source}</p>
		<ul>{#each step.asked.sources as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}</ul>
	{/if}
{/snippet}
<TalkScripts />
<GameScreen form="talk" {title} {back}>
	<Talk who={TALK.questions.who[language]} pieces={step.pieces} heading={step.asked ? { words: step.asked.title, lang: step.asked.lang } : null} doubts={[...(content.sample ? [page.m.articles.sample] : []), ...(step.doubts ?? [])]} about={sources} {page}>
		{#snippet children(end)}
			<TalkChoices id={content.place.text ? 'found' : undefined} label={m.choices} choices={step.choices} end={step.search ? undefined : end} />
			{#if step.search}
				<form action="{here}#found" role="search" aria-label={m.questions.search}>
					<label class="raw" for="ask-for">{m.questions.search}</label>
					<input id="ask-for" type="search" name="q" value={content.place.text ?? ''} maxlength={MAX_TEXT} placeholder={m.questions.search} />
					<button>{m.questions.find}</button>
					{@render end()}
				</form>
			{/if}
		{/snippet}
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
