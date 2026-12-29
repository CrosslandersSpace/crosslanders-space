<script lang="ts">
	import { shopAnchor, shopPath } from '../contracts/links.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { Merchant } from '../server/read-model/read.ts';
	import PersonSign from './PersonSign.svelte';
	import ShownIn from './ShownIn.svelte';
	import WordText from './WordText.svelte';

	/** Merchants as tiles: the face, the name, and what they take. `current`: the shop that is open. `anchors`: addresses of old lead here. */
	let { merchants, faces, small, current = null, anchors = false, page }: { merchants: Merchant[]; faces: Record<string, Picture>; small: Record<string, Picture>; current?: number | null; anchors?: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	const shown = $derived(
		merchants.map(({ position, places, merchant, name, currencies }) => {
			const label = name?.state === 'resolved' ? page.labelOf(name) : null;
			return {
				position,
				places,
				word: label && 'text' in label ? label : merchant.state === 'resolved' ? page.wordOf(merchant.ref) : null,
				face: merchant.state === 'resolved' && merchant.ref.type === 'character' ? faces[merchant.ref.id] : undefined,
				coins: currencies.flatMap((t) => (t.state === 'resolved' && small[t.ref.id] ? [{ id: t.ref.id, picture: small[t.ref.id]!, word: page.nameOf(t.ref) ?? '' }] : []))
			};
		})
	);
</script>

<ul class="merchants" data-tiles>
	{#each shown as { position, places, word, face, coins } (position)}
		<li>
			{#if anchors}{#each places as place (place)}<span id={shopAnchor(place)}></span>{/each}{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by shopPath -->
			<a href={shopPath(position, page.locale)} aria-current={current !== null && places.includes(current) ? 'page' : undefined}>
				<span class="face">{#if face}<img src={face.path} width={face.width} height={face.height} alt="" loading="lazy" />{:else}<PersonSign of="buys" />{/if}</span>
				<span class="who">
					<b>{#if word}<WordText {word} {page} /><ShownIn languages={[word.fallback]} {page} />{:else}{m.places.merchants.nameless}{/if}</b>
					{#if coins.length > 0}<span class="coins">{#each coins as { id, picture, word: coin } (id)}<img src={picture.path} width={picture.width} height={picture.height} alt={coin} title={coin} loading="lazy" />{/each}</span>{/if}
				</span>
			</a>
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 12.5rem), 1fr));
		gap: 0.4rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		margin: 0;
	}
	a {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		height: 100%;
		min-height: 3.5rem;
		overflow: hidden;
		border-radius: 0.9rem;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
	a:is(:hover, [aria-current]) {
		background: var(--chosen);
	}
	a[aria-current] {
		box-shadow: inset 0 0 0 2px var(--ink);
	}
	.face {
		display: grid;
		flex: none;
		place-items: center;
		align-self: stretch;
		width: 3.5rem;
	}
	.face img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: top;
	}
	.who {
		min-width: 0;
		padding: 0.35rem 0.5rem 0.35rem 0;
		font-size: 0.875rem;
		line-height: 1.25;
	}
	.coins {
		display: flex;
		flex-wrap: wrap;
		gap: 0.15rem;
		margin-block-start: 0.15rem;
	}
	.coins img {
		width: 1.25rem;
		height: 1.25rem;
		object-fit: contain;
	}
</style>
