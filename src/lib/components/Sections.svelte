<script lang="ts">
	import type { View } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import type { SectionLink } from '../server/read-model/systems.ts';
	import Digits from './Digits.svelte';

	/** The lists of a view. `selected` null: what the view shows besides them. */
	let {
		sections,
		selected,
		view,
		here,
		chips = false,
		slides = false,
		page
	}: { sections: SectionLink[]; selected: SectionLink['key']; view: View['id']; here: string; /** On a screen of the game: buttons in a row, without how many there are. */ chips?: boolean; /** On a phone they are one line that moves sideways: only where none of them can be the chosen one out of sight. */ slides?: boolean; page: PageContext } =
		$props();
	const m = $derived(page.m.systems);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<nav aria-label={m.nav} class={{ chips, slides }}>
	<ul>
		{#each sections as s (s.key)}
			<li>
				<a href={s.key === null ? here : `${here}?list=${s.key}`} aria-current={s.key === selected ? (chips ? 'true' : 'page') : undefined}>
					<Digits text={s.key === null ? (view in m.base ? m.base[view as keyof typeof m.base] : m.nav) : chips ? m.sections[s.key] : `${m.sections[s.key]} (${s.count})`} {page} />
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	.chips ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin: 0.25rem 0 0.5rem;
		padding: 0;
		list-style-type: '';
	}
	.chips li {
		margin: 0;
	}
	.chips a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		padding-inline: 1rem;
		border-radius: 1.4rem;
		font-size: 0.875rem;
		font-weight: 700;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
	@media (max-width: 52rem) {
		.slides {
			width: 100%;
			min-width: 0;
		}
		.slides.slides ul {
			flex-wrap: nowrap;
			margin: 0;
			padding: 0.2rem;
			overflow-x: auto;
			scrollbar-width: thin;
		}
		.slides li {
			flex: none;
		}
	}
	.chips a:hover {
		background: color-mix(in srgb, var(--ink) 12%, var(--button));
	}
	.chips a[aria-current] {
		background: var(--chosen);
		box-shadow: inset 0 0 0 2px var(--ink);
	}
</style>
