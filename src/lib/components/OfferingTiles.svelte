<script lang="ts">
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { OfferingRow } from '../server/read-model/systems.ts';
	import Aside from './Aside.svelte';
	import PersonGifts from './PersonGifts.svelte';

	/** What one can give, by whom it is for. The page of a thing names everybody and says the rest. */
	let { offerings, small, page }: { offerings: { ref: EntityRef; variants: OfferingRow[] }[]; small: Record<string, Picture>; page: PageContext } = $props();
	const p = $derived(page.m.places.guild);
	const s = $derived(page.m.systems);
	const GROUPS = ['beacon', 'players', 'friends', 'others'] as const;
	const groupOf = (variants: OfferingRow[]): (typeof GROUPS)[number] => {
		const kinds = variants.flatMap((v) => v.recipients.value?.kinds ?? []);
		return kinds.includes('beacon') ? 'beacon'
			: kinds.includes('player') || variants.some((v) => v.recipients.value?.stated) ? 'players'
			: kinds.includes('npc') || kinds.includes('spirit') ? 'friends'
			: 'others';
	};
	const titles = $derived({ beacon: p.beaconGifts, players: p.players, friends: p.friends, others: p.others });
	/** From which friendship, and how much it counts: each once. */
	const lineOf = (variants: OfferingRow[]) =>
		[
			...new Set(
				variants.flatMap((v) => [
					...(typeof v.recipients.value?.stated?.level === 'number' ? [p.friendFrom(v.recipients.value.stated.level)] : []),
					...(v.contribution?.value && v.contribution.value.amount !== null ? [p.counts(v.contribution.value.amount)] : []),
					...(v.suitability?.value && v.suitability.value.minLevel !== null && v.suitability.value.minLevel > 1 ? [s.minLevel(v.suitability.value.minLevel)] : []),
					...(v.suitability?.value && v.suitability.value.maxLevel !== null ? [s.maxLevel(v.suitability.value.maxLevel)] : [])
				])
			)
		].join(' · ');
	const groups = $derived(GROUPS.map((group) => ({ group, some: offerings.filter((o) => groupOf(o.variants) === group) })).filter((g) => g.some.length > 0));
	const stated = $derived([...new Set(offerings.flatMap((o) => o.variants.flatMap((v) => (v.recipients.value?.stated ? [s.statedFor[v.recipients.value.stated.who](v.recipients.value.stated.level)] : []))))]);
	const twins = $derived.by(() => {
		const names = offerings.map((o) => page.nameOf(o.ref));
		return names.some((n, i) => n === null || names.indexOf(n) !== i);
	});
</script>

{#each groups as { group, some } (group)}
	<section>
		<h3>{titles[group]}</h3>
		{#if group === 'friends'}<Aside words={p.friendsNote} />{/if}
		<PersonGifts things={some.map((o) => ({ target: { state: 'resolved', ref: o.ref }, line: lineOf(o.variants) }))} {small} {page} />
	</section>
{/each}
<!-- In words what the short lines leave out. -->
{#each stated as words (words)}<Aside {words} />{/each}
{#if twins}<Aside words={page.m.unnamed(offerings.filter((o) => page.wordOf(o.ref) === null).length)} />{/if}

<style>
	h3 {
		margin: 0.9rem 0 0.35rem;
		font-size: 1rem;
	}
</style>
