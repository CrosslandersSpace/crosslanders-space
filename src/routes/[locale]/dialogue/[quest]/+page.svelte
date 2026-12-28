<script lang="ts">
	import { resolve } from '$app/paths';
	import { page as address } from '$app/state';
	import DialogueSteps from '../../../../lib/components/DialogueSteps.svelte';
	import Digits from '../../../../lib/components/Digits.svelte';
	import HintText from '../../../../lib/components/HintText.svelte';
	import ShownIn from '../../../../lib/components/ShownIn.svelte';
	import WordText from '../../../../lib/components/WordText.svelte';
	import type { DialogueSpeaker } from '../../../../lib/contracts/dialogue.ts';
	import { findTexts, layOut, linesOf } from '../../../../lib/dialogue.ts';
	import type { Word } from '../../../../lib/hints.ts';
	import { messagesFor } from '../../../../lib/messages.ts';
	import { pageContext } from '../../../../lib/page-context.ts';
	import { MAX_TEXT } from '../../../../lib/search-address.ts';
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
<article data-nosnippet>
	<h1>{d.title}: {#if quest}<WordText word={quest} {page} />{:else}{title}{/if}</h1>
	{#if !data.release}<p class="note">{m.sampleData}</p>{/if}
	<p class="links"><a href={page.pathOf(content.quest)}>{d.toQuest}</a></p>
	<p>{d.spoiler}</p>
	<p class="note">{d.original}</p>
	<p class="note">{d.styles}</p>
	{#if hasForms}<p class="note">{d.formsNote}</p>{/if}
	{#if together && languages[0]}<p class="note"><ShownIn {languages} {page} /></p>{/if}
	<h2>{d.speakers}</h2>
	<ul class="links">
		{#each speakers as { word, otherwise, href }, i (i)}
			<li>
				{#if !word}<span class="unknown">{otherwise}</span>{:else if href}<a {href}><WordText {word} {page} /></a>{:else}<WordText {word} {page} />{/if}
				{#if word}<ShownIn languages={[word.fallback]} {page} />{/if}
			</li>
		{/each}
	</ul>
	<h2 id="find">{d.search}</h2>
	<form class="search" role="search" aria-labelledby="find" action="{here}#found" method="get">
		<label for="dialogue-search">{d.searchLabel}</label>
		<input
			id="dialogue-search"
			type="search"
			name="q"
			value={text}
			maxlength={MAX_TEXT}
			autocomplete="off"
			aria-describedby={data.sought.tooLong ? 'dialogue-problem dialogue-note' : 'dialogue-note'}
			aria-invalid={data.sought.tooLong ? 'true' : undefined}
		/>
		<p class="note" id="dialogue-note">{d.searchNote}</p>
		{#if data.sought.tooLong}<p id="dialogue-problem">{m.search.tooLong(MAX_TEXT)}</p>{/if}
		<button type="submit">{d.submit}</button>
	</form>
	<div id="found" tabindex="-1">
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
	<p class="links"><a href={data.all ? here : `${here}?open=all`}>{data.all ? d.closeAll : d.openAll}</a></p>

	{#each conversations as talk, c (c)}
		<h2>{talk.stage}{talk.objective ? ` – ${m.objectiveKind[talk.objective.kind]}` : ''}</h2>
		{#if talk.objective}<HintText quest={content.quest} objective={{ ...talk.objective, target: { state: 'not_given' }, targetTags: null, quantity: { state: 'not_given' } }} {page} />{/if}
		{#if !talk.ordered}<p class="note">{talk.stage === null ? d.whenOpen : d.notOrdered}</p>{/if}
		{#if talk.versions.length > 1}<p class="note">{d.severalVersions(talk.versions.length)}</p>{/if}
		<details open={data.all || talk.matches.length > 0}>
			<summary>{d.open}: {talk.stage} (<Digits text={d.lines(talk.lines)} {page} />)</summary>
			{#each talk.versions as version, v (v)}
				{#if talk.versions.length > 1}<h3>{d.version(v + 1)}</h3>{/if}
				{#if !version.layout}
					<p class="unknown">{d.noScript}</p>
				{:else}
					{#if version.start === null}<p class="note">{d.noStart}</p>{/if}
					{#if version.layout.parts.length > 1}<p class="note">{d.partsNote}</p>{/if}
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
			{/each}
		</details>
	{/each}
</article>
