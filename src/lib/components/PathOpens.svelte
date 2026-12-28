<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import { namedBy } from '../path-needs.ts';
	import type { FirstSteps } from '../server/editorial/first-steps.ts';
	import FeatureName from './FeatureName.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What somebody can do afterwards, by the quests and levels around which it opens. */
	let { path, page }: { path: FirstSteps; page: PageContext } = $props();
	const m = $derived(page.m.firstSteps);
	const entries = $derived(path.parts.flatMap((p) => p.entries));
	/** What the game names and somebody can go for. All the rest is on the page of the openings. */
	const features = $derived(path.features.filter(({ feature }) => namedBy(page, feature.name) !== null));
	/** Of one quest all together, in the order of the path. The game gives one name to several. */
	const byQuest = $derived.by(() => {
		const order = entries.map((e) => e.step?.ref.id);
		const placeOf = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
		const all = features.flatMap(({ feature, by }) =>
			by.flatMap(({ opener, state }) => (!('level' in opener) && opener.target.state === 'resolved' ? [{ feature, state, ref: opener.target.ref }] : []))
		);
		return [...Map.groupBy(all, (o) => o.ref.id).values()]
			.map((some) => ({ ref: some[0]!.ref, state: some[0]!.state, opens: [...new Map(some.map(({ feature }) => [namedBy(page, feature.name), feature])).values()] }))
			.sort((a, b) => placeOf(a.ref.id) - placeOf(b.ref.id));
	});
	/** Of one track of levels all together, from the lowest. */
	const byLevel = $derived([
		...Map.groupBy(
			features.flatMap(({ feature, by }) => by.flatMap(({ opener }) => ('level' in opener && opener.target.state === 'resolved' ? [{ feature, level: opener.level, ref: opener.target.ref }] : []))),
			(o) => o.ref.id
		).values()
	].map((all) => all.sort((a, b) => a.level - b.level)));
</script>

{#if byQuest.length > 0}
	<ul>
		{#each byQuest as { ref, state, opens } (ref.id)}
			<li>
				<TargetLink target={{ state: 'resolved', ref }} {page} />{#if state !== 'confirmed_source'}{` (${page.m.systems.mark[state]})`}{/if}:
				{#each opens as feature, i (i)}{#if i > 0}{page.m.search.between}{/if}<strong><FeatureName name={feature.name} {page} /></strong>{#if feature.use}{` (${page.m.openings.use[feature.use]})`}{/if}{/each}
			</li>
		{/each}
	</ul>
{/if}
{#each byLevel as track (track[0]!.ref.id)}
	<p>{m.byLevel} <TargetLink target={{ state: 'resolved', ref: track[0]!.ref }} {page} /></p>
	<ul>
		{#each track as { feature, level }, i (i)}
			<li>{page.m.level} {level}: <strong><FeatureName name={feature.name} {page} /></strong>{#if feature.use}{` (${page.m.openings.use[feature.use]})`}{/if}</li>
		{/each}
	</ul>
{/each}
