<script lang="ts">
	import { doubtMark, mergeRarities } from '../claims.ts';
	import type { Gained, ItemSystems } from '../contracts/systems.ts';
	import type { EntityRef, LabelRef, Slot, Target } from '../contracts/web.ts';
	import { spoken } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import { costsOf } from '../prices.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import Aside from './Aside.svelte';
	import PersonGifts from './PersonGifts.svelte';

	/** Things of one system of the game as tiles: below each the one line that sets it apart, or what it takes. Its own page says the rest. `twins`: names that several have. */
	let { rows, small, twins, page }: { rows: { ref: EntityRef; systems: ItemSystems }[]; small: Record<string, Picture>; twins: Set<string | null>; page: PageContext } = $props();
	const m = $derived(page.m);
	const p = $derived(m.places);
	/** A mark without a name says nothing to a player. */
	const wordOf = (label: LabelRef) => {
		if ('label' in label && label.state === 'no_text') return [];
		const word = page.labelOf(label);
		return 'text' in word ? [spoken(word)] : [];
	};
	const nameOf = (target: Target | null | undefined) => (target?.state === 'resolved' ? page.spokenOf(target.ref) : null);
	/** From whom, and from which level on. A way whose list has no name says nothing here. */
	const wayOf = (g: Gained): string[] =>
		(g.acquisition?.value ?? []).flatMap((w) => {
			const who = nameOf(w.via);
			if (w.method === 'available_from_the_start') return [m.method[w.method]];
			if (!who) return [];
			const mark = g.acquisition!.state === 'confirmed_source' ? '' : doubtMark(g.acquisition!.state, m);
			return [[who, ...(w.level === null ? [] : [`${m.level} ${w.level}`]), ...(mark ? [`(${mark})`] : [])].join(' ')];
		});
	const partsOf = (systems: ItemSystems): string[] => [
		...mergeRarities(systems.resource ?? []).resource.flatMap((r) => [
			...(r.classes.value ?? []).filter((c) => c.group === 'type' || c.group === 'tier').flatMap(wordOf),
			...(r.season?.value ?? []).flatMap(wordOf),
			...(r.rarity?.value ?? []).flatMap(wordOf)
		]),
		...(systems.harvestSource ?? []).flatMap((h) => [nameOf(h.tool.value), ...(h.steps ?? []).map((s) => { const name = nameOf(s.step); return name !== null && s.meaning ? p.tool[s.meaning](name) : name; })]).flatMap((n) => (n === null ? [] : [n])),
		...(systems.emote ?? []).flatMap((e) => (e.motion?.persons && e.motion.persons > 1 ? [p.persons(e.motion.persons)] : [])),
		...[...(systems.emote ?? []), ...(systems.mount ?? [])].flatMap(wayOf)
	];
	/** What it takes: the first of several ways, and how many there are. */
	const asked = ({ building, house }: ItemSystems): { slots: Slot[]; ways: number } | null => {
		const ways = [...(building ?? []).flatMap((b) => b.materials?.value ?? []), ...(house ?? []).flatMap((h) => h.value?.purchase ?? [])];
		const different = [...new Map(ways.map((w) => [JSON.stringify(w), w])).values()];
		return different[0]?.length ? { slots: different[0], ways: different.length } : null;
	};
	const FEW = 3;
	const things = $derived(
		rows.map(({ ref, systems }) => {
			const cost = asked(systems);
			const plain = cost && costsOf(cost.slots);
			const parts = [...new Set(partsOf(systems))];
			const line = [
				...parts.slice(0, FEW),
				...(parts.length > FEW ? [`+${parts.length - FEW}`] : []),
				...(cost && cost.ways > 1 ? [p.ways(cost.ways)] : []),
				...(page.nameOf(ref) !== null && twins.has(page.nameOf(ref)) && !small[ref.id] ? [m.systems.numberHere(ref.id)] : [])
			].join(' · ');
			return {
				target: { state: 'resolved', ref } satisfies Target,
				...(line && { line }),
				...(plain ? { price: { costs: plain, quantity: { state: 'not_given' } as const, others: false } } : cost && { pay: cost.slots })
			};
		})
	);
</script>

<PersonGifts {things} {small} all numbered {page} />
{#if things.some((t) => t.line?.includes('+') || ('pay' in t && (t.pay?.length ?? 0) > 4))}<Aside words={p.more} />{/if}
