<script lang="ts">
	import type { Locale } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ShownBlock } from '../server/editorial/show.ts';
	import { quantityText } from '../display.ts';
	import { pictures } from '../pictured.ts';
	import Aim from './Aim.svelte';
	import CostOptions from './CostOptions.svelte';
	import Digits from './Digits.svelte';
	import Mention from './Mention.svelte';
	import ObjectiveNotes from './ObjectiveNotes.svelte';
	import ObjectiveValues from './ObjectiveValues.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `lang`: of the words of the article. Names of the game and the interface have their own. */
	let { block, lang, page }: { block: ShownBlock; lang: Locale; page: PageContext } = $props();
	const m = $derived(page.m.articles);
	const pictureOf = pictures();
	const value = $derived(block.kind === 'fact' ? block.fact.value : null);
</script>

{#if block.kind === 'text'}
	<p>{#each block.parts as part, i (i)}{#if typeof part === 'string'}<span {lang}>{part}</span>{:else if part.target.state === 'resolved' && part.target.ref.type === 'item'}<Mention inline target={part.target} picture={pictureOf(part.target)} {page} />{:else}<TargetLink target={part.target} {page} />{/if}{/each}</p>
	{#if !block.confirmed}<p class="note">{m.unconfirmed}</p>{/if}
{:else if block.kind === 'in_review'}
	<p class="unknown">{m.inReview[block.because]}</p>
{:else if block.kind === 'quest_connection'}
	<p class="part">{m.story}</p>
	<p><TargetLink target={block.from} {page} /> → <TargetLink target={block.to} {page} /></p>
	<p class="note">{m.storyNote}</p>
	{#if !block.confirmed}<p class="note">{m.orderUnconfirmed}</p>{/if}
{:else}
	<p class="part"><TargetLink target={block.about} {page} /> – {m.field[block.field]}</p>
	{#if value === null}
		<p class="unknown">{m.noValue[block.fact.state === 'given' ? 'unknown' : block.fact.state]}</p>
	{:else if value.kind === 'options'}
		<CostOptions options={value.options} pictured {page} />
	{:else}
		{#if value.kind === 'objectives'}<ObjectiveNotes objectives={value.rows} {page} />{/if}
		<ul>
			{#if value.kind === 'targets'}
				{#each value.rows as { target, quantity }, i (i)}
					<li>
						{#if target.state === 'resolved' && target.ref.type === 'item'}<Mention inline {target} picture={pictureOf(target)} {page} />{:else}<TargetLink {target} {page} />{/if}
						{#if quantity?.state === 'given' && quantity.value !== 1}<Digits text={quantityText(quantity, page.m)} {page} />{/if}
					</li>
				{/each}
			{:else}
				{#each value.rows as objective, i (i)}
					<li>
						{page.m.objectiveKind[objective.kind]}:
						<Aim {objective} {page} />
						<ObjectiveValues {objective} {page} listed />
					</li>
				{/each}
			{/if}
		</ul>
	{/if}
	<p class="note">{m.fromData}</p>
{/if}
