<script lang="ts">
	import { claimWords } from '../claims.ts';
	import type { Offering } from '../contracts/systems.ts';
	import { PREFERENCES } from '../contracts/web.ts';
	import { aside } from '../doubts.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import CostOptions from './CostOptions.svelte';
	import Digits from './Digits.svelte';
	import Matches from './Matches.svelte';
	import Slots from './Slots.svelte';

	/** `giftsBelow`: where the same preferences stand on this page already. */
	let {
		offering: o,
		giftsBelow = null,
		page
	}: { offering: Offering[number]; giftsBelow?: string | null; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const isAside = aside() !== null;
	const between = $derived(page.m.search.between);
	const stated = $derived(o.suitability?.value?.preferences ?? []);
	const groups = $derived([
		...PREFERENCES.map((word) => ({
			title: page.m.preference[word],
			targets: stated.filter((p) => p.preferences.includes(word)).map((p) => p.recipient)
		})),
		{ title: m.noPreference, targets: stated.filter((p) => p.preferences.length === 0).map((p) => p.recipient) }
	]);
	/** One sentence for all of which the game files say nothing, instead of a heading for each. */
	const silent = $derived(
		(
			[
				[m.recipients, o.recipients],
				[m.suitability, o.suitability],
				[m.offeringCost, o.cost],
				[m.contribution, o.contribution]
			] as const
		)
			.filter(([, claim]) => claim?.state === 'not_observed')
			.map(([title]) => title)
	);
</script>

{#if !o.recipients.value && isAside}<Aside about={m.recipients} words={claimWords(o.recipients, page.m)} />
{:else if o.recipients.state !== 'not_observed'}
	<h3>{m.recipients}</h3>
	{#if o.recipients.value}
		{#if o.recipients.value.kinds.length > 0 || !o.recipients.value.stated}
			<p>{m.kinds}: {o.recipients.value.kinds.map((k) => m.recipientKinds[k]).join(between) || page.m.gap.not_given}</p>
		{/if}
		{#if o.recipients.value.stated}<p>{m.statedFor[o.recipients.value.stated.who](o.recipients.value.stated.level)}</p>{/if}
		{#if o.recipients.value.recipients.length > 0}<Matches targets={o.recipients.value.recipients} {page} />{/if}
	{/if}
	<ClaimState block claim={o.recipients} {page} />
{/if}
{#if o.suitability && !o.suitability.value && isAside}<Aside about={m.suitability} words={claimWords(o.suitability, page.m)} />
{:else if o.suitability && o.suitability.state !== 'not_observed'}
	<h3>{m.suitability}</h3>
	{#if o.suitability.value}
		{#if o.suitability.value.minLevel !== null}<p>{m.minLevel(o.suitability.value.minLevel)}</p>{/if}
		{#if o.suitability.value.maxLevel !== null}<p>{m.maxLevel(o.suitability.value.maxLevel)}</p>{/if}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an address on this page -->
		{#if giftsBelow}<p><a href={giftsBelow}>{page.m.sameAsGifts}</a></p>{/if}
		{#each groups as { title, targets } (title)}
			{#if targets.length > 0 && (!giftsBelow || title === m.noPreference)}
				<!-- Of whom nothing is known, not even a name, is no heading of a screen. -->
				{#if !isAside || targets.some((t) => t.state === 'resolved')}<h4>{title}</h4>{/if}
				<Matches {targets} about={title} {page} />
			{/if}
		{/each}
	{/if}
	<ClaimState block claim={o.suitability} {page} />
{/if}
{#if o.cost && !o.cost.value && isAside}<Aside about={m.offeringCost} words={claimWords(o.cost, page.m)} />
{:else if o.cost?.state === 'not_applicable'}
	<p>{m.offeringCost}: <ClaimState claim={o.cost} {page} /></p>
{:else if o.cost && o.cost.state !== 'not_observed'}
	<h3>{m.offeringCost}</h3>
	{#if o.cost.value}<CostOptions options={o.cost.value} pictured {page} />{/if}
	<ClaimState block claim={o.cost} {page} />
{/if}
{#if o.contribution && !o.contribution.value && isAside}<Aside about={m.contribution} words={claimWords(o.contribution, page.m)} />
{:else if o.contribution && o.contribution.state !== 'not_observed'}
	<h3>{m.contribution}</h3>
	{#if o.contribution.value}
		{#if o.contribution.value.amount !== null}
			<p><Digits text={(o.contribution.value.unit === 'recipient_progression_points' ? m.progressPoints : m.amount)(o.contribution.value.amount)} {page} /></p>
		{/if}
		{#if o.contribution.value.rewards}
			<h4>{page.m.rewards}</h4>
			<Slots slots={o.contribution.value.rewards} raw {page} />
			<Aside words={m.rawNote} />
		{/if}
	{/if}
	<ClaimState block claim={o.contribution} {page} />
{/if}
{#if silent.length > 0 && !isAside}<p class="claim" data-state="not_observed">{m.silent(silent.join(between))}</p>{/if}
