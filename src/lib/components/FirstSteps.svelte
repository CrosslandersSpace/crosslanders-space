<script lang="ts">
	import { viewById } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';
	import { ALL_QUESTS, OPENINGS, questQuery } from '../quest-address.ts';
	import type { FirstSteps, PathEntry } from '../server/editorial/first-steps.ts';
	import { namedBy } from '../path-needs.ts';
	import FeatureName from './FeatureName.svelte';
	import HintText from './HintText.svelte';
		import PathStepCard from './PathStepCard.svelte';
	import StepEnds from './StepEnds.svelte';
	import TargetLink from './TargetLink.svelte';

	/** The way through the first quests, from the one that is next. `here`: the address of the guide. */
	let { path, here, page }: { path: FirstSteps; here: string; page: PageContext } = $props();
	const m = $derived(page.m.firstSteps);
	const quests = $derived(`/${page.locale}/${viewById('G02').path}`);
	const entries = $derived(path.parts.flatMap((p) => p.entries));
	const done = $derived(entries.slice(0, path.next));
	const waits = $derived(path.parts.filter((p) => p.wait).length);
	/** What is left, with the numbers it has on the whole path. */
	const parts = $derived.by(() => {
		let at = 0;
		let waited = 0;
		return path.parts
			.map(({ wait, entries }) => {
				if (wait) waited++;
				return { wait, again: waited > 1, rows: entries.map((entry) => ({ entry, at: at++ })).filter((r) => r.at >= path.next) };
			})
			.filter((p) => p.rows.length > 0);
	});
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
	const nameOf = ({ step }: PathEntry) => (step && page.nameOf(step.ref)) ?? page.m.unknown;
	const named = (id: string) => ({ state: 'resolved' as const, ref: { type: 'quest' as const, id } });
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves the path -->
<h2 id="next">{m.title}</h2>
{#if waits > 0 && path.next === 0}<p>{m.waits(waits)}</p>{/if}
{#if done.length > 0}
	<details>
		<summary>{m.done(done.length)}</summary>
		<ul class="links">
			<li><a href="{here}#next">{m.restart}</a></li>
			{#each done.slice(0, -1) as entry, i (i)}{#if entry.step}<li><a href="{here}?after={entry.step.ref.id}#next">{m.backTo(nameOf(entry))}</a></li>{/if}{/each}
		</ul>
	</details>
{/if}
{#each parts as { wait, again, rows } (rows[0]!.at)}
	{#if wait}
		<h3>{again ? m.waitAgain : m.wait}</h3>
		{#if wait.line}<HintText quest={wait.line.quest} objective={wait.line.goal} {page} />{/if}
		<p class="note">{m.waitNote}</p>
		{#if wait.ends}<p class="note"><StepEnds ends={wait.ends} {page} /></p>{/if}
	{/if}
	<ol class="results" start={rows[0]!.at + 1}>
		{#each rows as { entry, at } (at)}
			<li>
				{#if entry.step}
					<PathStepCard step={entry.step} line={entry.line} number={at + 1} together={entry.together} open={at === path.next} {here} {page} />
				{:else if entry.line}
					<HintText quest={entry.line.quest} objective={entry.line.goal} {page} />
				{/if}
			</li>
		{/each}
	</ol>
{:else}
	<p>{m.end}</p>
	<p class="links"><a href="{quests}{questQuery({ ...ALL_QUESTS, kind: 'campaign' })}">{m.onward}</a></p>
{/each}
<p class="note">{m.finishedNote}</p>

{#if features.length > 0}
	<h2 id="open">{m.features}</h2>
	<p class="note">{m.featuresNote}</p>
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
	<p class="links"><a href="{quests}{OPENINGS}">{m.allFeatures}</a></p>
{/if}
{#if path.beside.length > 0}
	<details>
		<summary>{m.beside(path.beside.length)}</summary>
		<p class="note">{m.besideNote}</p>
		<ul class="results">{#each path.beside as step (step.ref.id)}<li><PathStepCard {step} {here} {page} /></li>{/each}</ul>
	</details>
{/if}
{#if path.waiting.length > 0}
	<details>
		<summary>{m.waiting(path.waiting.length)}</summary>
		<ul class="results">{#each path.waiting as step (step.ref.id)}<li><PathStepCard {step} {here} {page} /></li>{/each}</ul>
	</details>
{/if}
<h2 id="sure">{m.sure}</h2>
<ul>
	<li>
		{path.list ? m.sureOrder : m.sureNoOrder}
		<TargetLink target={named(path.guide.id)} {page} />{#if path.list}{page.m.search.between}<TargetLink target={named(path.list.id)} {page} />{/if}
	</li>
	<li>{m.sureAccept}</li>
	{#if byQuest.length > 0}<li>{m.sureOpens}</li>{/if}
</ul>
