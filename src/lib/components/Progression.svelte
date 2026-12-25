<script lang="ts">
	import type { WebProgression } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	let { progression, page }: { progression: WebProgression; page: PageContext } = $props();
	const m = $derived(page.m);
	const textOf = (field: 'name' | 'title', level: number) =>
		page.textOf(progression, field, { kind: 'level', position: level })?.text;
</script>

<h2>{m.progression}: {page.nameOf(progression) ?? m.unknown}</h2>
<p>{m.pointsNote}</p>
{#each progression.levels as l (l.level)}
	<section class="card">
		<h3>{textOf('name', l.level) ?? `${m.level} ${l.level}`}</h3>
		{#if textOf('title', l.level)}<p>{textOf('title', l.level)}</p>{/if}
		<p>{m.points}: {l.points.state === 'given' ? l.points.value : m.unknown}</p>
		{#if l.rewards}
			<h4>{m.rewards}</h4>
			<Slots slots={l.rewards} {page} />
		{/if}
		{#each [{ title: m.unlocks, targets: l.unlocks }, { title: m.quests, targets: l.quests }] as group (group.title)}
			{#if group.targets.length > 0}
				<h4>{group.title}</h4>
				<ul class="links">
					{#each group.targets as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}
				</ul>
			{/if}
		{/each}
	</section>
{/each}
