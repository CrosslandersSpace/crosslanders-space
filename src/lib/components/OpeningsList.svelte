<script lang="ts">
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { OpenedFeature, OpeningsContent } from '../server/read-model/openings.ts';
	import Aside from './Aside.svelte';
	import FeatureFacts from './FeatureFacts.svelte';
	import FeatureName from './FeatureName.svelte';
	import Openers from './Openers.svelte';
	import PageParts from './PageParts.svelte';
	import TargetLink from './TargetLink.svelte';

	/** From what somebody wants to the level or quest that opens it. `here`: the address of the list of the quests. */
	let { content, here, page }: { content: OpeningsContent; here: string; page: PageContext } = $props();
	const m = $derived(page.m.openings);
	const nameOf = ({ feature }: OpenedFeature) => {
		const word = feature.name.state === 'resolved' ? page.labelOf(feature.name) : null;
		return word && 'text' in word ? word.text : null;
	};
	/** By name, and what has none at the end. */
	const byName = <T,>(all: T[], name: (one: T) => string | null) =>
		all
			.map((one) => ({ one, text: name(one) }))
			.sort((a, b) => Number(a.text === null) - Number(b.text === null) || (a.text ?? '').localeCompare(b.text ?? '', page.locale))
			.map(({ one }) => one);
	const ofRef = ({ ref }: { ref: EntityRef }) => page.nameOf(ref);
	const features = $derived(byName(content.features, nameOf));
	/** The game gives one name to several: the better stock of each shop, for one. They share a card. */
	const named = $derived([...Map.groupBy(features.filter((f) => nameOf(f) !== null), (f) => nameOf(f)!).values()]);
	const nameless = $derived(features.filter((f) => nameOf(f) === null));
	const items = $derived(byName(content.items, ofRef));
	const gated = $derived(byName(content.gated, ofRef));
	const open = $derived(byName(content.open, ofRef));
	const hasNumbers = $derived(features.some((f) => (f.feature.opens ?? []).length > 0));
</script>

{#snippet facts({ feature, by, needed }: OpenedFeature)}
	<p class="part">{m.unlockedBy}:</p>
	<Openers {by} {page} />
	<FeatureFacts {feature} {page} />
	{#if needed.length > 0}
		<p class="part">{m.needed}:</p>
		<ul>
			{#each needed as { ref, what, state }, i (i)}
				<li><TargetLink target={{ state: 'resolved', ref }} {page} /> – {m.what[what]}{#if state !== 'confirmed_source'}{` (${page.m.systems.mark[state]})`}{/if}</li>
			{/each}
		</ul>
	{/if}
{/snippet}
{#snippet card(all: OpenedFeature[])}
	<section class="card">
		<h3><FeatureName name={all[0]!.feature.name} {page} />{#if all.length > 1}{` (${all.length})`}{/if}</h3>
		{#if all.length === 1}
			{@render facts(all[0]!)}
		{:else}
			<ul>{#each all as one, i (i)}<li>{@render facts(one)}</li>{/each}</ul>
		{/if}
	</section>
{/snippet}

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<p class="links"><a href={here}>{page.m.questMap.list}</a></p>
<Aside words={m.note} />
<PageParts
	parts={[
		['features', m.features, features.length > 0],
		['items', m.items, items.length > 0],
		['gated', m.gated, gated.length > 0],
		['open', m.open, open.length > 0]
	]}
	{page}
/>
{#if features.length > 0}
	<h2 id="features">{m.features} ({features.length})</h2>
	{#if hasNumbers}<Aside words={m.partNote} />{/if}
	<div class="cards">{#each named as all, i (i)}{@render card(all)}{/each}</div>
	{#if nameless.length > 0}
		<details>
			<summary>{m.allUnnamed(nameless.length)}</summary>
			<div class="cards">{#each nameless as one, i (i)}{@render card([one])}{/each}</div>
		</details>
	{/if}
{/if}
{#if items.length > 0}
	<h2 id="items">{m.items} ({items.length})</h2>
	<ul class="links">
		{#each items as { ref, by } (ref.id)}<li><TargetLink target={{ state: 'resolved', ref }} {page} /><Openers {by} {page} /></li>{/each}
	</ul>
{/if}
{#if gated.length > 0}
	<h2 id="gated">{m.gated} ({gated.length})</h2>
	<ul class="links">
		{#each gated as { ref, what, by }, i (i)}
			<li><TargetLink target={{ state: 'resolved', ref }} {page} /> – {m.what[what]}<Openers {by} {page} /></li>
		{/each}
	</ul>
{/if}
{#if open.length > 0}
	<h2 id="open">{m.open} ({open.length})</h2>
	<details>
		<summary>{page.m.more(open.length)}</summary>
		<ul class="links">
			{#each open as { ref } (`${ref.type}|${ref.id}`)}<li><TargetLink target={{ state: 'resolved', ref }} {page} /></li>{/each}
		</ul>
	</details>
{/if}
{#if features.length + items.length + gated.length + open.length === 0}<p class="unknown">{page.m.unknown}</p>{/if}
