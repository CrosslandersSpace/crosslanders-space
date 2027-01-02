<script lang="ts">
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import { searchQuery } from '../search-address.ts';
	import type { ThemeGroup } from '../server/read-model/themes.ts';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';

	/** Ways from a theme to its items: the search has them, with everything that it can narrow further. */
	let { groups, page }: { groups: ThemeGroup[]; page: PageContext } = $props();
	const m = $derived(page.m);
	const items = $derived(`/${page.locale}/${viewById('I01V').path}`);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the path of a view -->
{#if groups.length > 0}
	<nav aria-labelledby="themes">
		<h2 id="themes">{m.boards.themes}</h2>
		{#each groups as group (group.kind)}
			<!-- Closed: together they are longer than what the page is about. -->
			<details>
				<summary><Digits text={`${m.search.kinds[group.kind]} (${group.themes.length})`} {page} /></summary>
				<ul>
					{#each group.themes as theme (theme.key)}
						<li><a href="{items}{searchQuery({ text: '', categories: [theme.key], method: null })}#found"><GameText word={theme.word} otherwise={m.namelessLabel} {page} /></a></li>
					{/each}
				</ul>
				{#if group.alike > 0}<p class="note">{m.alikeLabels(group.alike)}</p>{/if}
			</details>
		{/each}
	</nav>
{/if}
