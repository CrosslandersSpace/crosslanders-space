<script lang="ts">
	import { legendOf } from '../claims.ts';
	import { NAMED_KEYS, type ControlKey, type Device, type ListedEntity, type NamedKey, type WebSetting } from '../contracts/listed.ts';
	import type { LabelRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { ListedSection } from '../server/read-model/systems.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import Labels from './Labels.svelte';
	import Legend from './Legend.svelte';
	import RecordText from './RecordText.svelte';
	import Slots from './Slots.svelte';
	import StatedPeriods from './StatedPeriods.svelte';
	import TargetLink from './TargetLink.svelte';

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

	/** What stands on a key is the same in every language, but for those that have a name. */
	const keyText = ({ key }: ControlKey) =>
		(NAMED_KEYS as readonly string[]).includes(key) ? m.keys[key as NamedKey] : key.replace('digit_', '').toUpperCase();
	const byDevice = (keys: ControlKey[]): [Device, ControlKey[]][] => [...Map.groupBy(keys, (k) => k.device)];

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
{#each goals as record (record.id)}
	<section class="card">
		<h3><TargetLink target={{ state: 'resolved', ref: { type: record.type, id: record.id } }} {page} />{#if isTwin(record)}{` ${page.m.systems.numberHere(record.id)}`}{/if}</h3>
		{#if record.type === 'bounty'}
			<StatedPeriods periods={record.statedPeriods} noted {page} />
			<p>{m.goal}: {#if record.goal.value}<TargetLink target={record.goal.value.goal} {page} />{/if} <ClaimState claim={record.goal} said={counts} {page} /></p>
		{:else}
			<p class="part">{m.contribution} <ClaimState claim={record.contribution} said={counts} {page} /></p>
			{#if record.contribution.value}<Slots slots={[record.contribution.value.condition]} {page} />{/if}
		{/if}
	</section>
{/each}
{#if controls.length > 0}
	<table>
		<thead><tr><th scope="col">{m.control}</th><th scope="col">{m.keysTitle}</th></tr></thead>
		<tbody>
			{#each controls as record (record.id)}
				<tr>
					<th scope="row">{@render name(record)}</th>
					<td>
						{#if record.keys.value}
							<ul>
								{#each byDevice(record.keys.value) as [device, keys] (device)}
									<li>{m.devices[device]}: {#each keys as key, i (key.key)}{i > 0 ? ' / ' : ''}<kbd><Digits text={keyText(key)} {page} /></kbd>{/each}</li>
								{/each}
							</ul>
						{/if}
						<ClaimState claim={record.keys} {page} />
						{#if record.onBindingScreen === false}<span class="note">{m.notOnScreen}</span>{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}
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
