<script lang="ts">
	import type { View } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import type { SectionLink } from '../server/read-model/systems.ts';

	/** The lists of a view. `selected` null: what the view shows besides them. */
	let {
		sections,
		selected,
		view,
		here,
		page
	}: { sections: SectionLink[]; selected: SectionLink['key']; view: View['id']; here: string; page: PageContext } =
		$props();
	const m = $derived(page.m.systems);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<nav aria-label={m.nav}>
	<ul>
		{#each sections as s (s.key)}
			<li>
				<a href={s.key === null ? here : `${here}?list=${s.key}`} aria-current={s.key === selected ? 'page' : undefined}>
					{s.key === null ? (m.base[view] ?? m.nav) : `${m.sections[s.key]} (${s.count})`}
				</a>
			</li>
		{/each}
	</ul>
</nav>
