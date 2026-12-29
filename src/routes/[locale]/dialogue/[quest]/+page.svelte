<script lang="ts">
	import { resolve } from '$app/paths';
	import { page as address } from '$app/state';
	import AsideWords from '../../../../lib/components/Aside.svelte';
	import DialogueScript from '../../../../lib/components/DialogueScript.svelte';
	import DialogueSteps from '../../../../lib/components/DialogueSteps.svelte';
	import Digits from '../../../../lib/components/Digits.svelte';
	import GameScreen from '../../../../lib/components/GameScreen.svelte';
	import HintText from '../../../../lib/components/HintText.svelte';
	import ShownIn from '../../../../lib/components/ShownIn.svelte';
	import Talk from '../../../../lib/components/Talk.svelte';
	import TalkScripts from '../../../../lib/components/TalkScripts.svelte';
	import WordText from '../../../../lib/components/WordText.svelte';
	import type { DialogueSpeaker } from '../../../../lib/contracts/dialogue.ts';
	import { findTexts, layOut, linesOf } from '../../../../lib/dialogue.ts';
	import type { Word } from '../../../../lib/hints.ts';
	import { messagesFor } from '../../../../lib/messages.ts';
	import { pageContext } from '../../../../lib/page-context.ts';
	import { MAX_TEXT } from '../../../../lib/search-address.ts';
	import { say } from '../../../../lib/talk/sayings.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const m = $derived(messagesFor(data.locale).messages);
	const d = $derived(m.dialogue);
	const content = $derived(data.content);
	const page = $derived(pageContext(data.locale, m, content.texts));
	const quest = $derived(page.wordOf(content.quest));
	const { said } = $derived(content);
	const here = $derived(resolve('/[locale]/dialogue/[quest]', { locale: data.locale, quest: address.params.quest! }));

	/** As the dialogue writes it. That can hide on purpose who it is, so the name of the person is not said beside it. */
	const wordOf = (speaker: DialogueSpeaker): Word | null => {
		if ('player' in speaker) return { text: d.player, fallback: null, ours: true };
		const label = speaker.label && page.labelOf(speaker.label);
		if (label && 'text' in label && !label.nameless) return label;
		return speaker.state === 'resolved' ? page.wordOf(speaker.ref) : null;
	};
	const speakers = $derived(
		content.dialogue.speakers.map((speaker) => {
			const word = wordOf(speaker);
			const gone = 'state' in speaker && speaker.state === 'not_shown';
			return { word, otherwise: gone ? m.gap.not_shown : d.speakerUnknown, href: word && 'ref' in speaker ? page.pathOf(speaker.ref) : null };
		})
	);
	const names = $derived(speakers.map(({ word, otherwise }) => ({ text: word?.text ?? otherwise, lang: word && !word.ours ? (word.fallback ?? page.locale) : undefined })));

	const text = $derived(data.sought.text);
	const searched = $derived(text !== '' && !data.sought.tooLong);
	const found = $derived(searched ? findTexts(said, text) : new Set<number>());
	const conversations = $derived(
		content.dialogue.conversations.toSorted((a, b) => (a.stage ?? Infinity) - (b.stage ?? Infinity) || a.objective - b.objective).map((talk, c) => {
			const versions = talk.versions.map(({ start, blocks }, v) => {
				const at = `line-${c + 1}-${v + 1}`;
				const layout = blocks && layOut({ start, blocks });
				const lines = layout ? [...layout.parts.flatMap((p) => [...linesOf(p.steps)]), ...layout.loose.flatMap((steps) => [...linesOf(steps)])] : [];
				return { at, start, layout, lines: lines.length, matches: lines.flatMap((l) => (l.said.text !== null && found.has(l.said.text) ? [`${at}-${l.id}`] : [])) };
			});
			const objective = content.objectives.find((o) => o.position === talk.objective);
			const stage = talk.stage === null ? d.noStage : `${m.stage} ${talk.stage + 1}`;
			return { ...talk, versions, objective, stage, matches: versions.flatMap((v) => v.matches), lines: versions.reduce((n, v) => n + v.lines, 0) };
		})
	);
	const matches = $derived(conversations.flatMap((c) => c.matches));
	const LINKS = 20;
	/** The one other language of all texts, which is then said once. */
	const languages = $derived([...new Set(said.flatMap((t) => (t ? [t.fallback] : [])))]);
	const together = $derived(languages.length === 1);
	const hasForms = $derived(said.some((t) => typeof t?.text === 'object' && t.text.some((p) => typeof p === 'object' && p.is === 'player_forms')));
	const title = $derived(quest?.text ?? m.unknown);
</script>

<!-- No line of the dialogue stands in the head of the page. -->
<svelte:head><title>{d.title}: {title}{searched ? ` (${d.found(matches.length, text)})` : ''} – {m.site}</title></svelte:head>

<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath, or an address inside of this page -->
{#snippet below()}
	{#if together && languages[0]}<p>{d.allIn}<ShownIn {languages} {page} /></p>{/if}
	<div id="found" tabindex="-1">
		{#if data.sought.tooLong}<p id="dialogue-problem">{m.search.tooLong(MAX_TEXT)}</p>{/if}
		{#if searched}
			<p><Digits text={d.found(matches.length, text)} {page} /></p>
			{#if matches.length > 0}
				<ul class="links">
					{#each matches.slice(0, LINKS) as id, i (id)}<li><a href="#{id}">{d.match(i + 1)}</a></li>{/each}
				</ul>
				{#if matches.length > LINKS}<p class="note">{d.moreMatches(matches.length - LINKS)}</p>{/if}
			{/if}
		{/if}
	</div>
	{#each conversations as talk, c (c)}
		<h2>{talk.stage}{talk.objective ? ` – ${m.objectiveKind[talk.objective.kind]}` : ''}</h2>
		{#if talk.objective}<HintText quest={content.quest} objective={{ ...talk.objective, target: { state: 'not_given' }, targetTags: null, quantity: { state: 'not_given' } }} {page} />{/if}
		{#if !talk.ordered}<p class="note">{talk.stage === null ? d.whenOpen : d.notOrdered}</p>{/if}
		{#if talk.versions.length > 1}<p class="note">{d.severalVersions(talk.versions.length)}</p>{/if}
		{#each talk.versions as { at, layout }, v (v)}
			<!-- The script shows it. The number of a variant only tells it apart. -->
			{#if layout && layout.parts.length > 0}<button type="button" class="play" data-play={at} hidden>{d.play}{#if talk.versions.length > 1}: {d.version(v + 1)}{/if}</button>{/if}
		{/each}
		<details open={data.all || talk.matches.length > 0}>
			<summary>{d.open}: {talk.stage} (<Digits text={d.lines(talk.lines)} {page} />)</summary>
			{#each talk.versions as version, v (v)}
				<div id={version.at}>
				{#if talk.versions.length > 1}<h3>{d.version(v + 1)}</h3>{/if}
				{#if !version.layout}
					<p class="unknown">{d.noScript}</p>
				{:else}
					{#if version.start === null}<p class="note">{d.noStart}</p>{/if}
					{#if version.layout.parts.length > 1}<AsideWords words={d.partsNote} about={d.title} />{/if}
					{#each version.layout.parts as part (part.number)}
						{#if version.layout.parts.length > 1}<svelte:element this={talk.versions.length > 1 ? 'h4' : 'h3'} id="{version.at}-part-{part.number}">{d.part(part.number)}</svelte:element>{/if}
						{#if !part.reached && version.layout.parts.length > 1}<p class="note">{d.notReached}</p>{/if}
						<DialogueSteps steps={part.steps} at={version.at} {said} {names} {found} {together} {page} />
					{/each}
					{#if version.layout.loose.length > 0}
						<svelte:element this={talk.versions.length > 1 ? 'h4' : 'h3'}>{d.loose}</svelte:element>
						{#each version.layout.loose as steps, i (i)}<DialogueSteps {steps} at={version.at} {said} {names} {found} {together} {page} />{/each}
					{/if}
				{/if}
				</div>
			{/each}
		</details>
	{/each}
	<p class="links"><a href={data.all ? here : `${here}?open=all`}>{data.all ? d.closeAll : d.openAll}</a></p>
	<h2>{d.speakers}</h2>
	<ul class="links">
		{#each speakers as { word, otherwise, href }, i (i)}
			<li>
				{#if !word}<span class="unknown">{otherwise}</span>{:else if href}<a {href}><WordText {word} {page} /></a>{:else}<WordText {word} {page} />{/if}
				{#if word}<ShownIn languages={[word.fallback]} {page} />{/if}
			</li>
		{/each}
	</ul>
	<AsideWords words={d.original} about={d.title} />
	<AsideWords words={d.styles} about={d.title} />
	{#if hasForms}<AsideWords words={d.formsNote} about={d.title} />{/if}
{/snippet}
<TalkScripts />
<DialogueScript />
<div data-dialogue data-nosnippet>
	<GameScreen form="talk" title="{d.title}: {title}" back={{ href: page.pathOf(content.quest) ?? `/${data.locale}`, words: m.talk.back }}>
		<Talk
			who={d.title}
			heading={{ words: title, lang: quest && !quest.ours ? (quest.fallback ?? page.locale) : undefined }}
			pieces={say(d.spoiler, m.tag === 'ja' ? 'ja' : 'en')}
			doubts={data.release ? [] : [m.sampleData]}
			{below}
			{page}
		>
			{#snippet children(end)}
				<div class="answers" role="group" data-answers aria-label={d.answers} hidden></div>
				<form role="search" aria-label={d.search} action="{here}#found" method="get">
					<label class="raw" for="dialogue-search">{d.searchLabel}</label>
					<input
						id="dialogue-search"
						type="search"
						name="q"
						value={text}
						maxlength={MAX_TEXT}
						autocomplete="off"
						placeholder={d.search}
						aria-describedby={data.sought.tooLong ? 'dialogue-problem dialogue-note' : 'dialogue-note'}
						aria-invalid={data.sought.tooLong ? 'true' : undefined}
					/>
					<span class="raw" id="dialogue-note">{d.searchNote}</span>
					<button type="submit">{d.submit}</button>
					{@render end()}
				</form>
			{/snippet}
		</Talk>
	</GameScreen>
</div>

<style>
	form {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
		width: min(28rem, 100%);
	}
	input,
	button {
		min-height: 2.75rem;
		border: 0;
		border-radius: 1.4rem;
		font: inherit;
		font-weight: 700;
	}
	input {
		flex: 1 1 8rem;
		min-width: 0;
		padding: 0 1.1rem;
		font-weight: 400;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
	}
	button {
		padding: 0.35rem 1.2rem;
		color: var(--on-dark);
		background: var(--go);
	}
	.play {
		margin: 0.25rem 0.5rem 0.5rem 0;
	}
	.answers {
		flex: 0 1 auto;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
		max-width: 100%;
		max-height: 14rem;
		margin: 0;
		padding: 0 0 0.25rem;
		overflow-y: auto;
		scrollbar-width: thin;
		list-style-type: '';
	}
	.answers[hidden] {
		display: none;
	}
	/* The script makes them. */
	.answers :global(button) {
		min-height: 2.75rem;
		padding: 0.5rem 1.2rem;
		border: 0;
		border-radius: 1.4rem;
		font: inherit;
		font-weight: 700;
		text-align: start;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
	}
	.answers :global(button:hover) {
		background: var(--chosen);
	}
	/* While a conversation goes on there is nothing but its lines. */
	:global([data-screen][data-playing] .talk.full) {
		grid-template-columns: 1fr;
	}
	:global([data-screen][data-playing] .talk.full .bubble::before) {
		left: 50%;
	}
	:global([data-playing]) :global(:is(.below, [data-says] > h2)),
	:global([data-playing]) form {
		display: none;
	}
</style>
