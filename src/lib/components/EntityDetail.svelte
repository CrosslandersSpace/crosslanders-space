<script lang="ts">
	import type { WebEntity } from '../contracts/web.ts';
	import { quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import Slots from './Slots.svelte';
	import TargetLink from './TargetLink.svelte';

	let { entity, page }: { entity: WebEntity; page: PageContext } = $props();
	const m = $derived(page.m);
	const description = $derived(
		page.textOf(entity, 'description') ?? page.textOf(entity, 'bio')
	);
</script>

{#snippet none()}<p class="unknown">{m.noInformation}</p>{/snippet}

<h2>{m.description}</h2>
{#if description}
	<p lang={description.fallback}>
		{description.text}
		{#if description.fallback}<small>[{description.fallback}]</small>{/if}
	</p>
{:else}
	{@render none()}
{/if}

{#if entity.type === 'item'}
	{#each entity.classification as c (c.position)}
		<p>
			{page.textOf(entity, 'label', { kind: 'classification', position: c.position })?.text ??
				m.unknown}
		</p>
	{/each}
	<h2>{m.acquisition}</h2>
	{#each entity.acquisition as a, i (i)}
		<section>
			<h3>{m.method[a.method]}</h3>
			<p>
				<TargetLink target={a.via} {page} />
				{quantityText(a.quantity, m)}
				{#if a.match === 'tags'}({m.candidate}){/if}
			</p>
			{#if a.costs}
				<h4>{m.costs}</h4>
				<Slots slots={a.costs} {page} />
			{/if}
		</section>
	{:else}{@render none()}{/each}
	<h2>{m.uses}</h2>
	{#each entity.uses as u, i (i)}
		<p>
			{u.preference === 'not_given' ? m.use[u.use] : `${m.use[u.use]}: ${m.preference[u.preference]}`}
			– <TargetLink target={u.target} {page} />
			{#if u.use !== 'gift'}{quantityText(u.quantity, m)}{/if}
			{#if u.match === 'tags'}({m.candidate}){/if}
		</p>
	{:else}{@render none()}{/each}
	<h2>{m.sell}</h2>
	{#each entity.sell as slots, i (i)}<Slots {slots} {page} />{:else}{@render none()}{/each}
{:else if entity.type === 'quest'}
	<h2>{m.giver}</h2>
	<p><TargetLink target={entity.giver} {page} /></p>
	<h2>{m.acceptance}</h2>
	<p class="unknown">{m.unknown}</p>
	<h2>{m.objectives}</h2>
	{#each entity.objectives as o (o.position)}
		<p>
			{m.stage}
			{o.stage + 1}: {page.textOf(entity, 'hint', { kind: 'objective', position: o.position })?.text ??
				m.unknown}
			– <TargetLink target={o.target} {page} />
			{quantityText(o.quantity, m)}
		</p>
	{:else}{@render none()}{/each}
	<h2>{m.completion}</h2>
	{#each entity.completionRequires ?? [] as r, i (i)}
		<p>
			{#if r.conditional}{m.condition}{:else}<TargetLink target={r.target} {page} />{/if}
			{quantityText(r.quantity, m)}
		</p>
	{:else}{@render none()}{/each}
	<h2>{m.rewards}</h2>
	{#each entity.rewards as slots, i (i)}<Slots {slots} {page} />{:else}{@render none()}{/each}
{:else if entity.type === 'character'}
	<h2>{m.gifts}</h2>
	{#each entity.gifts ?? [] as rule, i (i)}
		<h3>{m.preference[rule.preference]}</h3>
		{#if rule.direct.length > 0}
			<ul>{#each rule.direct as target, j (j)}<li><TargetLink {target} {page} /></li>{/each}</ul>
		{/if}
		{#if rule.conditional}
			<p>{m.candidate}</p>
			<ul>{#each rule.candidates as target, j (j)}<li><TargetLink {target} {page} /></li>{/each}</ul>
		{/if}
	{:else}{@render none()}{/each}
{/if}
