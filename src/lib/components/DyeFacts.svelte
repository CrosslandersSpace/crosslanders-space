<script lang="ts">
	import type { Dye } from '../contracts/details.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import DyeConditions from './DyeConditions.svelte';
	import Labels from './Labels.svelte';
	import TargetLink from './TargetLink.svelte';

	/** One setting of an item. Without a value it stays open whether it can be dyed, whatever the reason is. */
	let { dye, page }: { dye: Dye; page: PageContext } = $props();
	const m = $derived(page.m.details);
	const s = $derived(page.m.systems);
	const value = $derived(dye.dyeing.value);
	const takes = $derived(!!value && value.accepts.length + value.accent.length + value.parts.length > 0);
</script>

{#if value}
	{#each [{ title: m.accepts, conditions: value.accepts }, { title: m.accent, conditions: value.accent }] as { title, conditions } (title)}
		{#if conditions.length > 0}
			<p class="part">{title}</p>
			<DyeConditions {conditions} {page} />
		{/if}
	{/each}
	{#each value.parts as p (p.part)}
		<p class="part">{m.part(p.part)}</p>
		<DyeConditions conditions={p.accepts} {page} />
		{#if p.first}<p>{m.first}: <TargetLink target={p.first} {page} /></p>{/if}
	{/each}
	{#if value.parts.length > 0}<Aside words={m.partNote} />{/if}
	{#if value.dye}
		<div class="line">{#if value.dye.length > 0}{m.dyeTags}: <Labels labels={value.dye} {page} />{:else}{m.noDyeTags}{/if}</div>
	{/if}
	<ClaimState block claim={dye.dyeing} {page} />
{:else}
	<p class="claim" data-state={dye.dyeing.state}>
		{[...(dye.dyeing.reasons.length > 0 ? dye.dyeing.reasons.map((r) => s.reason[r]) : [s.state[dye.dyeing.state]]), m.dyeOpen].join(s.space)}
	</p>
{/if}
{#if dye.first?.value}
	<p>{m.first}: <TargetLink target={dye.first.value} {page} /> <ClaimState claim={dye.first} {page} /></p>
{:else if dye.first && takes}
	<p>{m.first}: <span class="claim" data-state={dye.first.state}>{dye.first.state === 'not_observed' ? s.notStated : s.state[dye.first.state]}</span></p>
{/if}
