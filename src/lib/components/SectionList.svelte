<script lang="ts">
	import { legendOf, sameSureness, saysNoWay, type Sureness } from '../claims.ts';
	import { hasGaps, roleArgs } from '../gaps.ts';
	import type { PageContext } from '../page-context.ts';
	import type { SectionContent } from '../server/read-model/systems.ts';
	import EventList from './EventList.svelte';
	import ListedList from './ListedList.svelte';
	import CurrencyRow from './CurrencyRow.svelte';
	import GoodsList from './GoodsList.svelte';
	import GuidanceList from './GuidanceList.svelte';
	import ItemSystems from './ItemSystems.svelte';
	import Legend from './Legend.svelte';
	import RoleCard from './RoleCard.svelte';
	import Slots from './Slots.svelte';
	import SystemRow from './SystemRow.svelte';
	import TargetLink from './TargetLink.svelte';

	let { content, page }: { content: SectionContent; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const NOTES = {
		goods: null,
		currencies: null,
		sales: null,
		resources: 'resource',
		harvest: 'harvestSource',
		buildings: 'building',
		houses: 'house',
		offerings: null,
		emotes: 'emote',
		mounts: 'mount',
		roles: null,
		events: null,
		shared_goals: null,
		bounties: null,
		signs: null,
		chat_expressions: null,
		controls: null,
		settings: null,
		tournaments: null,
		landmarks: null,
		tutorials: null,
		announcements: null
	} as const;
	const note = $derived(NOTES[content.section]);
	/** What many rows of this page have in common, for each thing that the rows say. */
	const legends = $derived.by((): { title: string; said: Sureness[] }[] => {
		if (content.section === 'offerings') {
			const all = content.offerings.flatMap((o) => o.variants);
			return [
				{ title: m.recipients, said: legendOf(all.map((v) => v.recipients)) },
				{ title: m.contribution, said: legendOf(all.map((v) => (v.contribution?.value ? v.contribution : null))) }
			];
		}
		if (content.section === 'roles') return [{ title: page.m.recorded.roleItems, said: legendOf(content.roles.map((r) => r.items)) }];
		if (!('rows' in content)) return [];
		const all = content.rows.map((r) => r.systems);
		const building = all.flatMap((s) => s.building ?? []);
		const resource = all.flatMap((s) => s.resource ?? []);
		return [
			{ title: m.materials, said: legendOf(building.map((b) => b.materials)) },
			{ title: m.putOn, said: legendOf(building.map((b) => b.placement)) },
			{ title: m.season, said: legendOf(resource.map((r) => r.season)) },
			{ title: m.rarity, said: legendOf(resource.map((r) => r.rarity)) },
			{ title: m.tool, said: legendOf(all.flatMap((s) => s.harvestSource ?? []).map((h) => h.tool)) },
			{ title: m.acquisition, said: legendOf(all.flatMap((s) => [...(s.emote ?? []), ...(s.mount ?? [])]).map((e) => e.acquisition)) }
		];
	});
	const leftOut = $derived('rows' in content && content.section === 'emotes' && content.rows.some((r) => r.systems.emote?.some((e) => saysNoWay(e, said))));
	/** Names that several rows of this page have. */
	const twins = $derived.by(() => {
		const refs = 'rows' in content ? content.rows : content.section === 'offerings' ? content.offerings : content.section === 'sales' ? content.sales : content.section === 'currencies' ? content.currencies : [];
		const names = refs.map((r) => page.nameOf(r.ref));
		return new Set(names.filter((n, i) => n !== null && names.indexOf(n) !== i));
	});
	const said = $derived(legends.flatMap((l) => l.said));
	/** One line for each explanation, whatever it is about. */
	const lines = $derived(
		said
			.filter((claim, i) => said.findIndex((s) => sameSureness(s, claim)) === i)
			.map((claim) => ({ claim, titles: legends.filter((l) => l.said.some((s) => sameSureness(s, claim))).map((l) => l.title) }))
	);
	/** Further notes, only where a row of this page gives a reason for them. */
	const more = $derived.by(() => {
		if (content.section === 'offerings') {
			const all = content.offerings.flatMap((o) => o.variants);
			return [
				all.some((v) => v.recipients.value?.kinds.includes('beacon') || v.contribution?.value?.rewards) ? m.notes.offering : '',
				all.some((v) => v.contribution?.value) ? m.contributionUnit : '',
				all.some((v) => v.contribution?.value?.rewards) ? m.rawNote : ''
			];
		}
		if (content.section === 'roles') {
			const shown = content.roles.flatMap((r) => [[r, 'description'] as const, ...(r.role.value?.permissions ? [[r, 'permissions'] as const] : [])]);
			return [
				m.rolePermissionsNote,
				hasGaps(page, shown.map(([r, field]) => [r, field, null, roleArgs(r)])) ? m.template : '',
				content.roles.some((r) => r.limits) ? m.roleLimitsNote : '',
				content.roles.some((r) => r.limits === undefined) ? page.m.questMap.notInRelease(m.roleLimits) : '',
				content.roles.some((r) => r.items === undefined) ? page.m.questMap.notInRelease(page.m.recorded.roleItems) : ''
			];
		}
		if (content.section === 'buildings') {
			const placed = content.rows.flatMap((r) => r.systems.building ?? []).flatMap((b) => b.placement?.value ?? []);
			const read = placed.filter((p) => p.surfaceState === 'read_in_client');
			return [
				placed.some((p) => p.surfaceState === 'not_read') ? m.surfaceNotRead : '',
				...(read.length > 0 ? [m.clientSurface, m.placementOpen(read.some((p) => p.surface === 'ground' && !p.support), read.some((p) => p.tags.length > 0))] : [])
			];
		}
		return [];
	});
</script>

<h2>{m.sections[content.section]}</h2>
<p class="note">{m.basis}</p>
{#if note}<p class="note">{m.notes[note]}</p>{/if}
{#each more.filter((w) => w !== '') as words (words)}<p class="note">{words}</p>{/each}
{#each lines as line, i (i)}<Legend {...line} {page} />{/each}
{#if leftOut}<p class="note">{m.withoutLine(m.acquisition)}</p>{/if}
{#if 'records' in content}
	<GuidanceList records={content.records} {page} />
{:else if content.section === 'events'}
	<EventList events={content.events} {page} />
{:else if 'listed' in content}
	<ListedList section={content.section} records={content.listed} {page} />
{:else if content.section === 'goods'}
	<GoodsList goods={content.goods} filter={content.filter!} {page} />
{:else if content.section === 'currencies'}
	<p class="note">{page.m.filter.currency.note}</p>
	<ul>
		{#each content.currencies as entry (entry.ref.id)}<CurrencyRow {entry} twin={twins.has(page.nameOf(entry.ref))} {page} />{/each}
	</ul>
{:else if content.section === 'sales'}
	<p class="note">{[page.m.filter.salesNote, ...(content.sales.some((s) => s.sell.length > 1) ? [page.m.filter.salesOptions] : [])].join(m.space)}</p>
	<ul>
		{#each content.sales as s (s.ref.id)}
			<li>
				<TargetLink target={{ state: 'resolved', ref: s.ref }} {page} />
				{#if page.wordOf(s.ref) === null || twins.has(page.nameOf(s.ref))}<span class="unknown">{m.numberHere(s.ref.id)}</span>{/if}
				{#each s.sell as slots, i (i)}
					{#if s.sell.length > 1}<p class="part">{m.option(i + 1)}</p>{/if}
					<Slots {slots} {page} />
				{/each}
			</li>
		{/each}
	</ul>
{:else if content.section === 'roles'}
	{#each content.roles as role (role.id)}<RoleCard {role} {said} {page} />{/each}
{:else if content.section === 'offerings'}
	<ul class="links">
		{#each content.offerings as o (o.ref.id)}<SystemRow of={o.ref} twin={twins.has(page.nameOf(o.ref))} offering={o.variants} {said} {page} />{/each}
	</ul>
{:else if content.section === 'buildings' || content.section === 'houses'}
	{#each content.rows as row (row.ref.id)}
		<section class="card">
			<h3><TargetLink target={{ state: 'resolved', ref: row.ref }} {page} /></h3>
			<ItemSystems systems={row.systems} listed {said} {page} />
		</section>
	{/each}
{:else}
	<ul class="links">
		{#each content.rows as row (row.ref.id)}<SystemRow of={row.ref} twin={twins.has(page.nameOf(row.ref))} systems={row.systems} {said} {page} />{/each}
	</ul>
{/if}
