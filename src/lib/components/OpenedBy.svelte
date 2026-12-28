<script lang="ts">
	import type { Gate } from '../contracts/openings.ts';
	import type { Claim } from '../contracts/systems.ts';
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import { OPENINGS } from '../quest-address.ts';
	import ClaimState from './ClaimState.svelte';
	import FeatureName from './FeatureName.svelte';
	import Fold from './Fold.svelte';
	import Openers from './Openers.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What the game keeps closed about a thing or a person, and what opens it. */
	let { claims, fold = false, page }: { claims: Claim<Gate>[]; fold?: boolean; page: PageContext } = $props();
	const m = $derived(page.m.openings);
	const gates = $derived(claims.flatMap((claim) => (claim.value ? [{ claim, gate: claim.value }] : [])));
</script>

{#snippet all()}
<ul>
	{#each gates as { claim, gate: { what, needs, by } }, i (i)}
		<li>
			{m.what[what]}{#if needs}: {m.needs}
				{#if 'name' in needs}<FeatureName name={needs.name} {page} />{:else}<TargetLink target={needs.item} {page} />{/if}{/if}
			<ClaimState {claim} {page} />
			{#if by.length > 0}
				<p class="part">{m.unlockedBy}:</p>
				<Openers {by} {page} />
			{/if}
		</li>
	{/each}
</ul>
<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the path of a view -->
<p class="links"><a href="/{page.locale}/{viewById('G02').path}{OPENINGS}">{m.find}</a></p>
{/snippet}
{#if fold}<Fold id="part-opened-by" title={m.openedBy}>{@render all()}</Fold>{:else}<h2 id="part-opened-by">{m.openedBy}</h2>{@render all()}{/if}
