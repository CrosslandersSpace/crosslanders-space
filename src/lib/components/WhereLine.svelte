<script lang="ts">
	import { doubtMark } from '../claims.ts';
	import type { Stand } from '../contracts/stands.ts';
	import type { PageContext } from '../page-context.ts';
	import { WHERE } from '../where-words.ts';
	import Aside from './Aside.svelte';
	import GameText from './GameText.svelte';
	import TargetLink from './TargetLink.svelte';
	import WaySign from './WaySign.svelte';

	/** Where somebody or something is, in one line. Nothing at all if no map has it: that does not mean "nowhere". `brief`: on a small card, where the doubt is one word. */
	let { stands, brief = false, page }: { stands: Stand[] | null | undefined; brief?: boolean; page: PageContext } = $props();
	const w = $derived(WHERE[page.locale]);
	/** A landmark without a name says no more than the place that it is in. */
	const places = $derived((stands ?? []).map((s) => ({ ...s, at: s.at.filter((t) => t.state === 'resolved' && page.nameOf(t.ref)) })));
</script>

{#if places.length > 0}
	<div class="where" data-where>
		<WaySign of="where" words={w.where} />
		<ul>
			{#each places as { place, name, changes, at } (place)}
				<li><span><GameText word={page.labelOf(name)} {page} />{#if changes}<small>{w.changes}</small>{/if}</span>{#each at as target, i (i)}<span aria-hidden="true">・</span><TargetLink {target} {page} />{/each}</li>
			{/each}
		</ul>
		{#if brief}<span class="note">{doubtMark('candidate', page.m)}</span>{/if}
	</div>
	{#if !brief}<Aside words={w.basis} />{/if}
{/if}

<style>
	.where {
		display: flex;
		align-items: center;
		gap: 0 0.6rem;
		min-height: 2.75rem;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1rem;
		min-width: 0;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		margin: 0;
	}
	li > :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
	small {
		margin-inline-start: 0.25rem;
		font-size: 0.8125rem;
		color: var(--quiet);
	}
	.note {
		flex: none;
		margin: 0;
	}
</style>
