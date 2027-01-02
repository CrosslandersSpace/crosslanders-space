<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import { giverOf } from '../givers.ts';
	import type { PageContext } from '../page-context.ts';
	import { pictures } from '../pictured.ts';
	import { WHERE } from '../where-words.ts';
	import Mention from './Mention.svelte';
	import PeopleTiles from './PeopleTiles.svelte';

	/** Who and what stands at a landmark. */
	let { there, page }: { there: Target[]; page: PageContext } = $props();
	const pictureOf = pictures();
	const named = $derived(there.flatMap((t) => (t.state === 'resolved' && page.nameOf(t.ref) ? [t] : [])));
	const people = $derived(named.filter((t) => t.ref.type === 'character'));
	const things = $derived(named.filter((t) => t.ref.type === 'item'));
	// The faces are known when the page is made.
	// svelte-ignore state_referenced_locally
	const portraits = Object.fromEntries(people.flatMap((t) => { const face = giverOf(t)?.face; return face ? [[t.ref.id, face]] : []; }));
</script>

{#if named.length > 0}
	<h2>{WHERE[page.locale].here}</h2>
	{#if people.length > 0}<PeopleTiles people={people.map((t) => t.ref)} {portraits} {page} />{/if}
	{#if things.length > 0}<div class="things">{#each things as target (target.ref.id)}<Mention {target} picture={pictureOf(target)} {page} />{/each}</div>{/if}
{/if}

<style>
	.things {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		margin-top: 0.4rem;
	}
</style>
