<script lang="ts">
	import { breaksOf } from '../../breaks.ts';
	import { languageOf } from '../../hints.ts';
	import { tileBreaks } from '../../languages/breaks.ts';
	import type { Tile } from '../../book/tile.ts';
	import { giverOf } from '../../givers.ts';
	import type { PageContext } from '../../page-context.ts';
	import { pictures } from '../../pictured.ts';
	import Digits from '../Digits.svelte';
	import Giver from '../Giver.svelte';
	import TargetLink from '../TargetLink.svelte';

	/** Things as in the lists of the book: the picture, the name and the number. What is no item stands after them with its name. */
	let { tiles, page }: { tiles: Tile[]; page: PageContext } = $props();
	const pictureOf = pictures();
	const itemOf = ({ target }: Tile) => {
		const ref = target.state === 'resolved' && target.ref.type === 'item' ? target.ref : null;
		const word = ref && page.wordOf(ref);
		const href = ref && page.pathOf(ref);
		return word && href ? { word, href } : null;
	};
	// Pages are made once, on the server.
	// svelte-ignore state_referenced_locally
	const all = tiles.map((tile) => ({ tile, item: itemOf(tile), who: giverOf(tile.target) }));
	const things = all.flatMap(({ tile, item }) => (item ? [{ ...tile, ...item, picture: pictureOf(tile.target) }] : []));
	const others = all.filter(({ item }) => !item);
</script>

{#if things.length > 0}
	<ul class="tiles">
		{#each things as { word, href, picture, amount, at }, i (i)}
			<li>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by entityPath -->
				<a {href}>
					{#if picture}<img src={picture.path} width={picture.width} height={picture.height} alt="" loading="lazy" />{:else}<span class="blank"></span>{/if}
					<span class="name" lang={languageOf(word, page.locale)}>{#each breaksOf(tileBreaks(word.text, word.fallback ?? page.locale)) as piece, j (j)}{#if j > 0}<wbr />{/if}{piece}{/each}</span>
					{#if amount}<b><Digits text={amount} {page} /></b>{/if}
				</a>
				{#if at?.length}<small>{#each at as target, j (j)}{j > 0 ? page.m.search.between : ''}<TargetLink {target} {page} />{/each}</small>{/if}
			</li>
		{/each}
	</ul>
{/if}
{#if others.length > 0}
	<ul class="chips">
		{#each others as { tile: { target, amount }, who }, i (i)}
			<li>{#if who?.sells}<Giver who={who.who} face={who.face} {page} />{:else}<TargetLink {target} {page} />{/if}{#if amount} <b><Digits text={amount} {page} /></b>{/if}</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		display: grid;
		gap: 0.5rem;
		margin: 0.3rem 0 0.7rem;
		padding: 0;
		list-style-type: '';
	}
	.tiles {
		grid-template-columns: repeat(auto-fill, minmax(5.4rem, 1fr));
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
	}
	li {
		min-width: 0;
		border-radius: 0.8rem;
		background: var(--page, var(--button));
	}
	.chips li {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 2.75rem;
		padding: 0.2rem 0.8rem;
	}
	.tiles a {
		position: relative;
		display: grid;
		justify-items: center;
		align-content: start;
		padding: 0.4rem 0.3rem 0.5rem;
		border-radius: 0.8rem;
		font-size: 0.8125rem;
		line-height: 1.25;
		text-align: center;
		text-decoration: none;
		color: var(--ink);
	}
	img,
	.blank {
		width: 3.4rem;
		height: 3.4rem;
		object-fit: contain;
	}
	.name {
		max-width: 100%;
		overflow-wrap: anywhere;
		text-wrap: balance;
		line-break: strict;
	}
	.tiles b {
		position: absolute;
		top: 0.3rem;
		right: 0.4rem;
		padding: 0 0.3rem;
		border-radius: 0.5rem;
		background: var(--page, var(--button));
	}
	small {
		display: block;
		padding: 0 0.3rem 0.4rem;
		text-align: center;
	}
</style>
