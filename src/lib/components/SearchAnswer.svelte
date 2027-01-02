<script lang="ts">
	import { said } from '../languages/plaza.ts';
	import { messagesFor } from '../messages.ts';
	import type { PageContext } from '../page-context.ts';
	import { pageContext } from '../page-context.ts';
	import type { Answer } from '../server/search-answer.ts';
	import { FOLK } from '../waystation/talk.ts';
	import Mention from './Mention.svelte';
	import SmallCard from './SmallCard.svelte';
	import TargetLink from './TargetLink.svelte';
	import TypeSign from './TypeSign.svelte';
	import WhereLine from './WhereLine.svelte';
	import WordText from './WordText.svelte';

	/** What the typed word means, before all that it also stands in: of an item how to get it, of a person who it is and what they love. */
	let { answer, page: list }: { answer: Answer; /** Of the results: from there one comes back to them. */ page: PageContext } = $props();
	const page = $derived(pageContext(list.locale, messagesFor(list.locale).messages, answer.of === 'item' ? answer.card.texts : answer.texts, list.back));
	const m = $derived(page.m);
	const ref = $derived(answer.of === 'shops' ? null : { type: answer.of, id: answer.id });
	const word = $derived(ref && page.wordOf(ref));
	/** Our own words about those who live in the Crosslands. */
	const about = $derived(answer.of === 'character' ? FOLK.find((f) => said(f.who, page.locale) === word?.text)?.about : undefined);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
<div class="answer" data-answer={answer.of}>
	{#if answer.of === 'item'}
		<SmallCard item={answer.card.item} picture={answer.card.picture} small={answer.card.small} givers={answer.card.givers} faces={answer.card.faces} {page} />
	{:else if answer.of === 'shops'}
		<!-- Who sells what was asked for, and where. -->
		{#each answer.people as { ref: who, stands, face } (who.id)}
			<div class="who">
				{#if face}<img src={face.path} width={face.width} height={face.height} alt="" />{:else}<TypeSign of="character" />{/if}
				<div>
					<h2><TargetLink target={{ state: 'resolved', ref: who }} {page} /></h2>
					<p class="sells">{m.item.kinds[answer.kind]}</p>
					<WhereLine {stands} brief {page} />
				</div>
			</div>
		{/each}
	{:else}
		<div class="who">
			{#if answer.face}<img src={answer.face.path} width={answer.face.width} height={answer.face.height} alt="" />{:else}<TypeSign of="character" />{/if}
			<h2>{#if word}<WordText {word} {page} />{:else}{m.unknown}{/if}</h2>
		</div>
		<WhereLine stands={answer.stands} brief {page} />
		{#if about}<p>{said(about, page.locale)}</p>{/if}
		{#if answer.gifts.length > 0}
			<h3>{m.preference.favorite}</h3>
			<div class="gifts">{#each answer.gifts as gift (gift.id)}<Mention target={{ state: 'resolved', ref: gift }} picture={answer.small[gift.id]} {page} />{/each}</div>
		{/if}
		<a class="whole" href={ref && page.pathOf(ref)}>{m.screen.cardWhole}</a>
		{#if answer.others.length > 0}
			<details>
				<summary>{m.lore.sameName(answer.others.length)}</summary>
				<ul>{#each answer.others as other (other.id)}<li><TargetLink target={{ state: 'resolved', ref: other }} page={list} /></li>{/each}</ul>
			</details>
		{/if}
	{/if}
</div>

<style>
	.answer {
		margin: 0.5rem 0;
		padding: 0.75rem 1rem 1rem;
		border-radius: 1.6rem;
		background: var(--stage);
	}
	/* Alone in a wide window it would be a long empty bar. */
	[data-answer='shops'] {
		max-width: 32rem;
	}
	.answer > :global([data-card]) {
		max-width: none;
	}
	/* It is what was asked for, and is seen before it is read. */
	.answer :global([data-card] > .bar > img),
	.who > :global(:is(img, svg)) {
		flex: none;
		width: 5.5rem;
		height: 5.5rem;
		object-fit: contain;
	}
	.who > img {
		object-fit: cover;
		object-position: 50% 0;
		border-radius: 50%;
	}
	.answer :global([data-card] > .bar > .name),
	h2 {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 700;
		line-height: 1.3;
	}
	.who {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	p {
		margin: 0.5rem 0 0;
	}
	.who + .who {
		margin-top: 0.75rem;
	}
	h2 > :global(a) {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
	}
	.sells {
		margin: 0;
		font-size: 0.875rem;
	}
	h3 {
		margin: 0.5rem 0 0;
		font-size: 0.875rem;
	}
	.gifts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.1rem;
	}
	details {
		margin-top: 0.4rem;
		font-size: 0.875rem;
	}
	summary {
		padding: 0.6rem 0;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		margin: 0;
	}
	li > :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
	.whole {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 2.75rem;
		margin-top: 0.4rem;
		border-radius: 1.4rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
	.whole:hover {
		background: var(--chosen);
	}
</style>
