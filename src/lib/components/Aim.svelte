<script lang="ts">
	import type { Objective, Target } from '../contracts/web.ts';
	import { aimsAtCondition, aimUnknown, onlyValues, quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import { pictures } from '../pictured.ts';
	import Digits from './Digits.svelte';
	import GroupOf from './GroupOf.svelte';
	import Mention from './Mention.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What an objective is about and how many, in one line. Nothing if only other values are stated. `matches`: all that fits a condition, if they are few enough to be here. */
	let {
		objective: o,
		matches = null,
		page
	}: { objective: Pick<Objective, 'target' | 'targetTags' | 'quantity' | 'things' | 'numbers' | 'named' | 'required'>; matches?: Target[] | null; page: PageContext } = $props();
	const m = $derived(page.m);
	const pictureOf = pictures();
	/** Only where the page has pictures: a list names it in words. */
	const picture = $derived(pictureOf(o.target));
	/** Empty where another line says how many. */
	const amount = $derived(o.required && o.quantity.state !== 'given' ? '' : quantityText(o.quantity, m));
</script>

{#if aimsAtCondition(o) && matches?.length}
	<div class="group"><GroupOf slot={{ kind: 'condition', tags: o.targetTags, matches, quantity: o.quantity }} amount={o.quantity.state === 'given' ? amount : ''} {page} />{#if o.quantity.state !== 'given' && amount}<small>{amount}</small>{/if}</div>
{:else}
{#if !onlyValues(o)}
	{#if aimsAtCondition(o)}
		{m.condition} <Digits text={amount} {page} />
	{:else if aimUnknown(o)}
		<span class="unknown">{m.systems.aimUnknown}</span>
	{:else}
		{#if picture}<Mention inline target={o.target} {picture} {page} />{:else}<TargetLink target={o.target} {page} />{/if} <Digits text={amount} {page} />
	{/if}
{/if}
<Tags tags={o.targetTags} inline {page} />
{/if}

<style>
	.group {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem;
		max-width: 100%;
		vertical-align: middle;
	}
</style>
