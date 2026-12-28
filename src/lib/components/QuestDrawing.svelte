<script lang="ts">
	import { EDGE_KINDS, type QuestEdge } from '../contracts/quest-relations.ts';
	import { leads } from '../contracts/quest-graph.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import { languageOf } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import { BOX_PADDING, draw, RING, wrap } from '../quest-drawing.ts';
	import type { QuestMapContent } from '../server/read-model/quest-list.ts';

	/** A picture without styles or scripts. The list that follows it says the same. `markOf`: what tells equal names apart. */
	let {
		group,
		chosen,
		markOf,
		page
	}: {
		group: NonNullable<QuestMapContent['group']>;
		chosen: string | null;
		markOf: (ref: EntityRef) => string | null;
		page: PageContext;
	} = $props();
	const m = $derived(page.m);
	/**
	 * A kind has its letter and its pattern everywhere, so that neither colour nor pattern alone says it. An arrowhead
	 * is only for what leads on. A guidance has a ring at the quest that it points to.
	 */
	const LOOK: Record<QuestEdge['kind'], { letter: string; dash: string | undefined }> = {
		completion_requires: { letter: 'A', dash: undefined },
		guide_step: { letter: 'B', dash: '10 4' },
		narrative_transition: { letter: 'C', dash: '12 4 2 4' },
		unknown: { letter: '?', dash: '2 6' }
	};
	const kinds = $derived(
		EDGE_KINDS.filter((k) => group.edges.some((e) => e.kind === k))
	);
	/** With the stage of a guidance, which is no order of the quests in it. */
	const markOfLine = ({ kind, stage }: Pick<QuestEdge, 'kind' | 'stage'>) =>
		(kinds.length > 1 ? LOOK[kind].letter : '') + (stage === null ? '' : String(stage + 1));
	const texts = $derived(
		new Map(
			group.columns.flat().map(({ ref }) => {
				const word = page.wordOf(ref);
				const open = group.unnamed.find((u) => u.id === ref.id);
				const notes = [
					ref.id === chosen ? `(${m.questMap.chosen})` : '',
					word ? '' : m.gap.no_text,
					markOf(ref) ?? '',
					open ? m.questMap.moreOnPage(open.count) : ''
				].filter((n) => n !== '');
				const name = word ? wrap(word.text) : [];
				return [ref.id, { word, name, notes, lines: [...name, ...notes.flatMap(wrap)], href: word && page.pathOf(ref) }] as const;
			})
		)
	);
	const drawing = $derived(
		draw({ columns: group.columns.map((c) => c.map((q) => q.ref.id)) }, group.edges, (id) => texts.get(id)!.lines.length)
	);
	/** The style sheet does the rest, so that it needs no script. It is a choice for looking and goes nowhere. */
	const SIZES = ['usual', 'fit', 'large'] as const;
	const boxes = $derived(drawing.boxes.map((b) => ({ ...b, text: texts.get(b.id)! })));
</script>

{#snippet box({ text, ...b }: (typeof boxes)[number])}
	<rect x={b.x} y={b.y} width={b.width} height={b.height} rx="6" class={b.id === chosen ? 'chosen' : undefined} />
	{#if text.name.length > 0}
		<text lang={text.word ? languageOf(text.word, page.locale) : undefined}
			>{#each text.name as line, i (i)}<tspan x={b.x + BOX_PADDING} y={b.lines[i]}>{line}</tspan>{/each}</text
		>
	{/if}
	{#if text.lines.length > text.name.length}
		<text class="mark"
			>{#each text.lines.slice(text.name.length) as line, i (i)}<tspan x={b.x + BOX_PADDING} y={b.lines[text.name.length + i]}>{line}</tspan
				>{/each}</text
		>
	{/if}
{/snippet}

<p class="part">{m.questMap.legend}</p>
<ul class="legend">
	{#each kinds as kind (kind)}
		<li>
			<svg width="56" height="20" viewBox="0 0 56 20" aria-hidden="true">
				<path class="line" d="M2 14H{leads({ kind }) ? 46 : 54}" stroke-dasharray={LOOK[kind].dash} />
				{#if leads({ kind })}<path class="head" d="M54 14l-8 -5v10z" />{/if}
				{#if kind === 'guide_step'}<circle class="ring" cx={54 - RING} cy="14" r={RING} />{/if}
				{#if kinds.length > 1}<text class="letter" x="22" y="11">{LOOK[kind].letter}</text>{/if}
			</svg>
			<span>{m.questMap.line[kind]}</span>
		</li>
	{/each}
</ul>
<fieldset class="size">
	<legend>{m.questMap.size.title}</legend>
	{#each SIZES as size (size)}
		<label class="choice"><input type="radio" name="size" value={size} checked={size === 'usual'} autocomplete="off" /> {m.questMap.size[size]}</label>
	{/each}
</fieldset>
<!-- The keyboard has to be able to move it sideways. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="drawing" role="region" aria-label={m.questMap.drawing} tabindex="0">
	<svg width={drawing.width} height={drawing.height} viewBox="0 0 {drawing.width} {drawing.height}" role="group" aria-label={m.questMap.map}>
		<g aria-hidden="true">
			{#each drawing.lines as line, i (i)}
				<path class="line" d={line.path} stroke-dasharray={LOOK[line.kind].dash} />
				{#if line.head}<path class="head" d={line.head} />{/if}
				{#if line.ring}<circle class="ring" cx={line.ring.x} cy={line.ring.y} r={RING} />{/if}
			{/each}
			{#each drawing.lines as line, i (i)}
				{#if markOfLine(line) !== ''}
					<text class="letter" text-anchor="middle" x={line.middle.x} y={line.middle.y + 5}>{markOfLine(line)}</text>
				{/if}
			{/each}
		</g>
		{#each boxes as b (b.id)}
			{#if b.text.href}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
				<a href={b.text.href}>{@render box(b)}</a>
			{:else}<g>{@render box(b)}</g>{/if}
		{/each}
	</svg>
</div>
