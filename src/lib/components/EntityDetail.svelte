<script lang="ts">
	import type { LabelRef } from '../contracts/web.ts';
	import { aimsAtCondition, onlyValues, quantityText } from '../display.ts';
	import type { PageContext } from '../page-context.ts';
	import type { GivenQuests, PageEntity, RelationGroup } from '../server/read-model/read.ts';
	import GameText from './GameText.svelte';
	import HintText from './HintText.svelte';
	import ItemSystems from './ItemSystems.svelte';
	import Matches from './Matches.svelte';
	import ObjectiveValues from './ObjectiveValues.svelte';
	import PageLinks from './PageLinks.svelte';
	import RecipeOptions from './RecipeOptions.svelte';
	import Slots from './Slots.svelte';
	import Tags from './Tags.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `here`: the address of this page without a query. */
	let {
		entity,
		given,
		here,
		page
	}: { entity: PageEntity; given: GivenQuests | null; here: string; page: PageContext } = $props();
	const m = $derived(page.m);
	/** Something can be said about accepting: named items, or a condition the export describes. */
	const acceptKnown = $derived(
		entity.type === 'character' &&
			entity.giftAccept !== null &&
			(entity.giftAccept.direct.length > 0 || (entity.giftAccept.tags ?? []).length > 0)
	);
	const description = $derived(
		page.textOf(entity, 'description') ?? page.textOf(entity, 'bio')
	);
</script>

{#snippet label(ref: LabelRef)}
	<p><GameText word={page.labelOf(ref)} {page} /></p>
{/snippet}
{#snippet heading(group: RelationGroup<string, unknown>, title: string)}
	<h3 id={group.key}>{title} ({group.total})</h3>
{/snippet}
{#snippet pages(group: RelationGroup<string, unknown>, title: string)}
	<PageLinks
		paging={group.paging}
		label={title}
		hrefOf={(n) => `${here}?list=${group.key}&page=${n}#${group.key}`}
		{m}
	/>
{/snippet}
{#snippet none()}<p class="unknown">{m.noInformation}</p>{/snippet}

{#if entity.type !== 'recipe'}<h2>{m.description}</h2>{/if}
{#if entity.type === 'recipe'}
	<RecipeOptions recipe={entity} level={2} {page} />
{:else if description}
	<p><GameText word={description} {page} /></p>
{:else}
	{@render none()}
{/if}

{#if entity.type === 'item'}
	{#each entity.classification as c, i (i)}{@render label(c.label)}{/each}
	{#if entity.systems}<ItemSystems systems={entity.systems} {page} />{/if}
	<h2>{m.acquisition}</h2>
	{#each entity.acquisition as group (group.key)}
		{@render heading(group, m.method[group.kind])}
		<ul>
			{#each group.rows as a, i (i)}
				<li>
					<TargetLink target={a.via} {page} />
					{quantityText(a.quantity, m)}
					{#if a.match === 'tags'}({m.candidate}){/if}
					{#if a.costs}
						<p class="part">{m.costs}</p>
						<Slots slots={a.costs} {page} />
					{/if}
				</li>
			{/each}
		</ul>
		{@render pages(group, m.method[group.kind])}
	{:else}{@render none()}{/each}
	<h2>{m.uses}</h2>
	{#each entity.uses as group (group.key)}
		{@render heading(group, m.use[group.kind])}
		<ul>
			{#each group.rows as u, i (i)}
				<li>
					{#if u.preference !== 'not_given'}{m.preference[u.preference]}:{/if}
					<TargetLink target={u.target} {page} />
					{#if u.use !== 'gift'}{quantityText(u.quantity, m)}{/if}
					{#if u.match === 'tags'}({m.candidate}){/if}
				</li>
			{/each}
		</ul>
		{@render pages(group, m.use[group.kind])}
	{:else}{@render none()}{/each}
	<h2>{m.sell}</h2>
	{#each entity.sell as slots, i (i)}<Slots {slots} {page} />{:else}{@render none()}{/each}
{:else if entity.type === 'quest'}
	<h2>{m.questKind}</h2>
	<p><GameText word={page.kindOf(entity.questKind)} otherwise={m.questKinds[entity.questKind]} {page} /></p>
	<h2>{m.giver}</h2>
	<p><TargetLink target={entity.giver} {page} /></p>
	<h2>{m.acceptance}</h2>
	<p class="unknown">{entity.acceptCondition === 'not_read' ? m.acceptNotRead : m.gap[entity.acceptCondition]}</p>
	<h2>{m.repeat}</h2>
	<p class="unknown">{m.gap[entity.repeatRule]}</p>
	{#if entity.errandGroup}
		<h2>{m.errandGroup}</h2>
		{@render label(entity.errandGroup)}
	{/if}
	<h2>{m.objectives}</h2>
	{#each entity.objectives as o (o.position)}
		<section class="card">
			<h3>{m.stage} {o.stage + 1} – {m.objectiveKind[o.kind]}</h3>
			<HintText quest={entity} objective={o} {page} />
			{#if !onlyValues(o)}
				<p>
					{m.target}:
					{#if aimsAtCondition(o)}{m.condition}{:else}<TargetLink target={o.target} {page} />{/if}
					{quantityText(o.quantity, m)}
				</p>
			{/if}
			<Tags tags={o.targetTags} {page} />
			<ObjectiveValues objective={o} {page} />
			{#if o.matches && o.matches.total > 0}
				<h4 id={o.matches.key}>{m.matches} ({o.matches.total})</h4>
				<Matches targets={o.matches.rows} open={o.matches.paging.page > 1} {page} />
				{@render pages(o.matches, `${m.stage} ${o.stage + 1} – ${m.objectiveKind[o.kind]}, ${m.matches}`)}
			{:else if o.matches}<p class="unknown">{m.noMatches}</p>{/if}
		</section>
	{:else}{@render none()}{/each}
	<h2>{m.completion}</h2>
	{#each entity.completionRequires ?? [] as r, i (i)}
		<p>
			{#if r.conditional}{m.condition}{:else}<TargetLink target={r.target} {page} />{/if}
			{quantityText(r.quantity, m)}
		</p>
		<Tags tags={r.tags} {page} />
	{:else}{@render none()}{/each}
	<h2>{m.rewards}</h2>
	{#each entity.rewards as slots, i (i)}<Slots {slots} {page} />{:else}{@render none()}{/each}
{:else if entity.type === 'character'}
	{#if given}
		<h2 id={given.key}>{m.givenQuests} ({given.total})</h2>
		{#if given.rows.length > 0}
			<ul class="links">
				{#each given.rows as ref (ref.id)}
					<li><TargetLink target={{ state: 'resolved', ref }} {page} /></li>
				{/each}
			</ul>
		{:else if given.total === 0}{@render none()}{/if}
		{#if given.unnamed > 0}<p>{m.unnamed(given.unnamed)}</p>{/if}
		{@render pages(given, m.givenQuests)}
	{/if}
	<h2>{m.gifts}</h2>
	{#if entity.giftAccept}
		<h3>{m.giftAccept}</h3>
		{#if entity.giftAccept.direct.length > 0}
			<ul class="links">{#each entity.giftAccept.direct as target, j (j)}<li><TargetLink {target} {page} /></li>{/each}</ul>
		{/if}
		<Tags tags={entity.giftAccept.tags} {page} />
		{#if !acceptKnown}<p class="unknown">{m.unknown}</p>{/if}
		<p class="note">{m.giftAcceptNote}</p>
	{/if}
	{#each entity.gifts ?? [] as rule, i (i)}
		<h3>{m.preference[rule.preference]}</h3>
		{#if rule.direct.length > 0}
			<ul class="links">{#each rule.direct as target, j (j)}<li><TargetLink {target} {page} /></li>{/each}</ul>
		{/if}
		<Tags tags={rule.tags} {page} />
		{#if rule.conditional}
			<p>{m.candidate}</p>
			<ul class="links">{#each rule.candidates as target, j (j)}<li><TargetLink {target} {page} /></li>{/each}</ul>
		{/if}
	{:else}{@render none()}{/each}
{/if}
