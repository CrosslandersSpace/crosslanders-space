<script lang="ts">
	import type { Word } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';

	/** Links to parts of a list. `key` names the part in the address, null is the whole list. */
	let {
		label,
		all,
		choices,
		selected,
		here,
		page
	}: {
		label: string;
		all: string;
		choices: { key: string; word: Word | null; otherwise: string; count: number }[];
		selected: string | null;
		here: string;
		page: PageContext;
	} = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<nav aria-label={label}>
	<details>
		<summary>{label}</summary>
		<ul>
			<li><a href={here} aria-current={selected === null ? 'page' : undefined}>{all}</a></li>
			{#each choices as c (c.key)}
				<li>
					<a href="{here}?list={c.key}" aria-current={c.key === selected ? 'page' : undefined}
						><GameText word={c.word} otherwise={c.otherwise} {page} /> <Digits text={`(${c.count})`} {page} /></a
					>
				</li>
			{/each}
		</ul>
	</details>
</nav>
