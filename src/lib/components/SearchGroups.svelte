<script lang="ts">
	import { iconOf } from '../item-icon.ts';
	import type { Word } from '../hints.ts';
	import type { PageContext } from '../page-context.ts';
	import { apart, groupsOf, picturedFirst } from '../result-groups.ts';
	import { categoryWords } from '../same-name.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { ResultPage, SearchResult } from '../server/read-model/search-results.ts';
	import FoundAs from './FoundAs.svelte';
	import GameText from './GameText.svelte';
	import TargetLink from './TargetLink.svelte';
	import TypeSign from './TypeSign.svelte';

	/** What the search of the whole site has found: a picture or a sign, the name, and of things with one name what tells them apart. */
	let { content, answered = false, pictures, faces, page }: { content: ResultPage; /** What the word means stands above them. */ answered?: boolean; /** Of the items. */ pictures: Record<string, Picture>; /** Of the people. */ faces: Record<string, Picture>; page: PageContext } = $props();
	const m = $derived(page.m);
	const nameOf = ({ ref }: SearchResult) => page.wordOf(ref)?.text;
	/** What can tell one from another: words of the game, or our own. */
	const factsOf = ({ categories, methods, quest }: SearchResult) => {
		const kind = quest && !quest.giver ? page.kindOf(quest.questKind) : null;
		// That something is not stated tells nothing apart.
		return [categoryWords(page, categories).filter((w) => 'text' in w), (methods ?? []).map((k): Word => ({ text: m.method[k], fallback: null, ours: true })), kind ? [kind] : []];
	};
	const plain = (r: SearchResult) => factsOf(r).map((words) => words.map((w) => ('text' in w ? w.text : '')));
	const twinsOf = (r: SearchResult, all: SearchResult[]) => apart(plain(r), all.filter((o) => o !== r && o.twin && nameOf(o) === nameOf(r)).map(plain)).map(([i, words]) => words.map((j) => factsOf(r)[i]![j]!));
	const pictureOf = ({ ref }: SearchResult) => (ref.type === 'item' ? pictures[ref.id] : ref.type === 'character' ? faces[ref.id] : undefined);
	const groups = $derived(picturedFirst(groupsOf(content), (r) => pictureOf(r) !== undefined, answered).map(({ group, all }) => ({ group, all: all.map((r) => ({ r, picture: pictureOf(r), facts: r.twin ? twinsOf(r, all) : [] })) })));
</script>

<div class="room"><div class="groups">
	{#each groups as { group, all } (group)}
		<section class={`few-${Math.min(all.length, 4)}`}>
			<h3 id="found-{group}">{group === 'quest' || group === 'errand' ? m.search.types[group] : m.search.typeFilter[group]}</h3>
			<ul class="results" aria-labelledby="found-{group}">
				{#each all as { r, picture, facts } (r.ref.id)}
					<li>
						<span class="sign">{#if picture}<img class={{ face: group === 'character' }} src={picture.path} width={picture.width} height={picture.height} alt="" loading="lazy" />{:else}<TypeSign of={group} kind={iconOf(r.kind, [])} />{/if}</span>
						<div>
							<TargetLink target={{ state: 'resolved', ref: r.ref }} card={r.ref.type === 'item'} {page} />
							{#if r.twin}
								{#each facts as words, i (i)}<p class="note">{#each words as word, j (j)}{#if j > 0}{m.search.between}{/if}<GameText {word} {page} />{/each}</p>{/each}
								{#if r.quest?.giver?.state === 'resolved'}<p class="note giver"><span class="raw">{m.giver}: </span><TypeSign of="character" /><TargetLink target={r.quest.giver} {page} /></p>{/if}
							{/if}
							{#if r.match}<div class="note as"><FoundAs match={r.match} {page} /></div>{/if}
						</div>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div></div>

<style>
	.room {
		container-type: inline-size;
	}
	h3 {
		margin: 0.4rem 0 0.1rem;
		font-size: 0.9375rem;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		gap: 0.1rem 0.75rem;
		margin: 0;
	}
	/* With much room short groups share a line. */
	@container (min-width: 64rem) {
		.groups {
			display: grid;
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: 0 0.75rem;
		}
		.few-2 {
			grid-column: span 2;
		}
		.few-3 {
			grid-column: span 3;
		}
		.few-4 {
			grid-column: 1 / -1;
		}
		.few-1 > ul {
			grid-template-columns: minmax(0, 1fr);
		}
		.few-2 > ul {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.few-3 > ul {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		.few-4 > ul {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	li {
		position: relative;
		display: grid;
		grid-template-columns: 3rem minmax(0, 1fr);
		align-items: center;
		gap: 0.6rem;
		min-height: 2.875rem;
		padding: 0 0.4rem;
		border: 0;
		border-radius: 0.9rem;
	}
	li:hover {
		background: var(--button);
	}
	.sign {
		display: grid;
		place-items: center;
	}
	.sign > :global(:is(img, svg)) {
		width: 2.75rem;
		height: 2.75rem;
		object-fit: contain;
	}
	.sign > .face {
		object-fit: cover;
		object-position: 50% 0;
		border-radius: 50%;
	}
	.sign > :global(svg) {
		width: 1.9rem;
	}
	li > div {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	li > div > :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		font-weight: 700;
		line-height: 1.3;
		text-decoration: none;
		color: var(--ink);
	}
	/* The whole line leads there. */
	li > div > :global(a)::before {
		content: '';
		position: absolute;
		inset: 0;
	}
	li > div > :global(a:hover) {
		text-decoration: underline;
	}
	.note,
	.as > :global(p) {
		margin: 0;
		font-size: 0.8125rem;
		line-height: 1.4;
	}
	.giver {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.2rem;
	}
	.giver > :global(svg) {
		flex: none;
		width: 1.1rem;
	}
	.giver > :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
	}
</style>
