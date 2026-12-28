<script lang="ts">
	import type { SeenLimit } from '../contracts/recorded.ts';
	import type { WebItem } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';

	/** The limit that the game files give, and what it was seen to be in the game. Without that, both meanings stay open. */
	let { item, page }: { item: Pick<WebItem, 'maxStack' | 'checkedLimit'>; page: PageContext } = $props();
	const m = $derived(page.m.item);
	const format = $derived(new Intl.DateTimeFormat(page.m.tag, { dateStyle: 'long', timeZone: 'UTC' }));
	const dayOf = ({ reported: { year, month, day } }: SeenLimit) => format.format(new Date(Date.UTC(year, month - 1, day)));
	/** Reports of the same are one sentence with all their days. */
	const sentences = (seen: SeenLimit[]) =>
		[...Map.groupBy(seen, (s) => `${s.meaning} ${s.value}`).values()].map((same) => ({ ...same[0]!, days: [...new Set(same.map(dayOf))].join(page.m.search.between) }));
	const checks = $derived(
		(item.checkedLimit ?? []).map(({ state, reasons, seen, partly }) => ({
			state,
			words: [...sentences(seen).map((s) => m.limitSeen(s, state === 'confirmed_observation', s.days)), ...reasons.map((r) => m.limitDiffers[r]), ...(partly ? [m.limitPartly] : [])].join(page.m.systems.space)
		}))
	);
</script>

<p>{[m.limit(item.maxStack), ...(checks.length === 0 ? [m.limitOpen] : [])].join(page.m.systems.space)}</p>
{#each checks as { state, words }, i (i)}
	<p class="claim" data-state={state}>{words}</p>
{/each}
