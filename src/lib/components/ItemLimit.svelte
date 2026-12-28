<script lang="ts">
	import type { SeenLimit } from '../contracts/recorded.ts';
	import type { WebItem } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';

	/** The limit that the game files give, and what it is: read from the program, or seen in the game. Without that, both meanings stay open. That it was read there is said at the end of the page. */
	let { item, page }: { item: Pick<WebItem, 'maxStack' | 'checkedLimit'>; page: PageContext } = $props();
	const m = $derived(page.m.item);
	const short = $derived(page.m.screen.limit);
	const format = $derived(new Intl.DateTimeFormat(page.m.tag, { dateStyle: 'long', timeZone: 'UTC' }));
	const dayOf = ({ reported: { year, month, day } }: SeenLimit) => format.format(new Date(Date.UTC(year, month - 1, day)));
	/** Reports of the same are one sentence with all their days. */
	const sentences = (seen: SeenLimit[]) =>
		[...Map.groupBy(seen, (s) => `${s.meaning} ${s.value}`).values()].map((same) => ({ ...same[0]!, days: [...new Set(same.map(dayOf))].join(page.m.search.between) }));
	const checks = $derived(
		(item.checkedLimit ?? []).map(({ state, reasons, meaning, seen, partly }) => ({
			state,
			words: [
				...(state === 'confirmed_source' && meaning && item.maxStack.state === 'given' ? [short[meaning](item.maxStack.value)] : []),
				...sentences(seen).map((s) => m.limitSeen(s, state === 'confirmed_observation', s.days)),
				// Seen in one way only, it differs from the program.
				...reasons.map((r) => m.limitDiffers[r === 'observed_meaning_differs' && new Set(seen.map((s) => s.meaning)).size === 1 ? 'client' : r]),
				...(partly ? [m.limitPartly] : [])
			].join(page.m.systems.space)
		}))
	);
	/** Then one sentence says the number and what it is, on almost every page. */
	const read = $derived(checks.length === 1 && checks[0]!.state === 'confirmed_source' && !item.checkedLimit![0]!.partly);
</script>

{#if !read}<p>{[m.limit(item.maxStack), ...(checks.length === 0 ? [m.limitOpen] : [])].join(page.m.systems.space)}</p>{/if}
{#each checks as { state, words }, i (i)}
	<p class="claim" data-state={state}>{words}</p>
{/each}
