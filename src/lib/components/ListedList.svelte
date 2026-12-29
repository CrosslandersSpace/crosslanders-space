<script lang="ts">
	import { legendOf } from '../claims.ts';
	import type { ListedEntity, WebSetting } from '../contracts/listed.ts';
	import type { LabelRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ListedSection } from '../server/read-model/systems.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import ControlBoard from './ControlBoard.svelte';
	import GameText from './GameText.svelte';
	import Labels from './Labels.svelte';
	import Legend from './Legend.svelte';
	import RecordText from './RecordText.svelte';
	import StatedPeriods from './StatedPeriods.svelte';
	import TargetLink from './TargetLink.svelte';
	import Things from './Things.svelte';

	/** Shared goals, bounties, controls, settings, signs or phrases of the chat. What holds for all is said once, above them. */
	let { section, records, page }: { section: ListedSection; records: ListedEntity[]; page: PageContext } = $props();
	const m = $derived(page.m.listed);
	const NOTES = {
		shared_goals: 'sharedGoals',
		bounties: 'bounties',
		controls: 'controls',
		settings: 'settings',
		signs: 'signs',
		chat_expressions: 'expressions'
	} as const;
	const goals = $derived(records.filter((r) => r.type === 'shared_goal' || r.type === 'bounty'));
	const controls = $derived(records.filter((r) => r.type === 'control'));
	const settings = $derived(records.filter((r) => r.type === 'setting'));
	const counts = $derived(legendOf(goals.map((r) => (r.type === 'shared_goal' ? r.contribution : r.goal))));
	const isTwin = (ref: ListedEntity) => records.filter((r) => page.nameOf(r) !== null && page.nameOf(r) === page.nameOf(ref)).length > 1;

	/** By the page of the menu, in its order. A setting that is on several pages stands on each. */
	const pages = $derived.by(() => {
		const all = settings.flatMap((setting) => (setting.places.value ?? [null]).map((place) => ({ setting, place })));
		const keyOf = (category: LabelRef | undefined) => (category && 'label' in category ? category.label : null);
		return [...Map.groupBy(all, ({ place }) => keyOf(place?.category))].map(([key, rows]) => ({
			key,
			category: rows[0]!.place?.category ?? null,
			rows: rows.sort((a, b) => (a.place?.position ?? 0) - (b.place?.position ?? 0))
		}));
	});
</script>

{#snippet name(record: ListedEntity)}<GameText word={page.wordOf(record)} {page} />{#if isTwin(record)}{` ${page.m.systems.numberHere(record.id)}`}{/if}{/snippet}
{#snippet text(label: LabelRef)}<GameText word={page.labelOf(label)} {page} />{/snippet}
{#snippet described(setting: WebSetting)}{#if setting.described}<RecordText of={setting} field="description" {page} />{/if}{/snippet}

<Aside words={m[NOTES[section]]} />
{#each counts as claim (claim.state)}<Legend titles={[section === 'bounties' ? m.goal : m.contribution]} {claim} {page} />{/each}
{#if goals.some((r) => r.type === 'bounty' && r.statedPeriods)}<Aside words={page.m.periods.note} />{/if}
{#if goals.length > 0}<div class="cards">{#each goals as record (record.id)}
	<section class="card">
		<h3><TargetLink target={{ state: 'resolved', ref: { type: record.type, id: record.id } }} {page} />{#if isTwin(record)}{` ${page.m.systems.numberHere(record.id)}`}{/if}</h3>
		{#if record.type === 'bounty'}
			<StatedPeriods periods={record.statedPeriods} noted {page} />
			<p>{m.goal}: {#if record.goal.value}<TargetLink target={record.goal.value.goal} {page} />{/if} <ClaimState claim={record.goal} said={counts} {page} /></p>
		{:else}
			<p class="part">{m.contribution} <ClaimState claim={record.contribution} said={counts} {page} /></p>
			{#if record.contribution.value}<Things slots={[record.contribution.value.condition]} {page} />{/if}
		{/if}
	</section>
{/each}</div>{/if}
{#if controls.length > 0}<ControlBoard {controls} {page} />{/if}
{#each pages as { key, category, rows } (key)}
	<h3>{#if category}{@render text(category)}{:else}{m.otherSettings}{/if}</h3>
	{#each rows as { setting, place }, i (i)}
		<section class="card">
			<h4>{@render name(setting)}</h4>
			{@render described(setting)}
			<ClaimState block claim={setting.places} {page} />
			{#if place?.button}<p>{m.button}: {@render text(place.button)}</p>{/if}
			{#if place && place.options.length > 0}<div class="line">{m.options}: <Labels labels={place.options} {page} /></div>{/if}
		</section>
	{/each}
{/each}
{#each records.filter((r) => r.type === 'sign' || r.type === 'chat_expression') as record (record.id)}
	<section class="card">
		<h3>{record.type === 'sign' ? m.sign(record.id) : m.expression(record.id)}</h3>
		{#if record.type === 'sign' && record.titled}<p>{m.signTitle}: <GameText word={page.textOf(record, 'title')} otherwise={page.m.guidance.noText} {page} /></p>{/if}
		{#if record.type === 'chat_expression' && record.texts.length > 1}
			<ul>{#each record.texts as label, i (i)}<li>{@render text(label)}</li>{/each}</ul>
		{:else}
			{#each record.texts as label, i (i)}<p>{@render text(label)}</p>{/each}
		{/if}
	</section>
{/each}
