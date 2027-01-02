<script lang="ts">
	import { sameSureness } from '../claims.ts';
	import type { ItemFacts } from '../contracts/recorded.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What the menu for selling does with an item. It is said beside the price, and is none. */
	let { menu, page }: { menu: NonNullable<ItemFacts['sellMenu']>; page: PageContext } = $props();
	const m = $derived(page.m.recorded.sellMenu);
	/** Settings that say the same have one line. */
	const lines = $derived(
		menu
			.map(({ claim }) => {
				const { listed, unlock } = claim.value ?? { listed: null, unlock: null };
				const words = listed === null ? '' : !listed ? m.notListed : unlock ? m.after[unlock.of ?? 'other'] : m.listed;
				return { claim, words, by: listed && unlock?.item.state === 'resolved' ? unlock.item : null };
			})
			.filter((l, i, all) => all.findIndex((o) => o.words === l.words && JSON.stringify(o.by) === JSON.stringify(l.by) && sameSureness(o.claim, l.claim)) === i)
	);
</script>

{#each lines as { claim, words, by }, i (i)}
	<p>{words} {#if by}{m.by}: <TargetLink target={by} {page} />{/if} <ClaimState {claim} {page} /></p>
{/each}
<Aside words={[...(lines.length > 1 ? [m.differs] : []), m.open].join(page.m.systems.space)} />
