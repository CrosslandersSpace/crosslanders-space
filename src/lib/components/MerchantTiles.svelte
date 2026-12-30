<script lang="ts">
	import { shopAnchor, shopPath } from '../contracts/links.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { Merchant } from '../server/read-model/read.ts';
	import PersonSign from './PersonSign.svelte';
	import ShownIn from './ShownIn.svelte';
	import WordText from './WordText.svelte';

	/** Merchants as tiles: the face, the name, and what they take. `current`: the shop that is open. `list`: the currency by which they are chosen, which stays. `anchors`: addresses of old lead here. */
	let { merchants, faces, small, current = null, list = null, anchors = false, page }: { merchants: Merchant[]; faces: Record<string, Picture>; small: Record<string, Picture>; current?: number | null; list?: string | null; anchors?: boolean; page: PageContext } = $props();
	const m = $derived(page.m);
	const shown = $derived(
		merchants.map(({ position, places, merchant, name, currencies, byMerchant }) => {
			const label = !byMerchant && name?.state === 'resolved' ? page.labelOf(name) : null;
			return {
				position,
				places,
				word: label && 'text' in label ? label : merchant.state === 'resolved' ? page.wordOf(merchant.ref) : null,
				face: merchant.state === 'resolved' && merchant.ref.type === 'character' ? faces[merchant.ref.id] : undefined,
				coins: currencies.flatMap((t) => (t.state === 'resolved' && small[t.ref.id] ? [{ id: t.ref.id, picture: small[t.ref.id]!, word: page.spokenOf(t.ref) ?? '' }] : []))
			};
		})
			// Whom one knows by the face comes first.
			.sort((a, b) => Number(!a.face) - Number(!b.face))
	);
</script>

<ul class="merchants" data-tiles>
	{#each shown as { position, places, word, face, coins } (position)}
		<li>
			{#if anchors}{#each places as place (place)}<span id={shopAnchor(place)}></span>{/each}{/if}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by shopPath -->
			<a href={shopPath(position, page.locale, list)} aria-current={current !== null && places.includes(current) ? 'page' : undefined}>
				<span class="face">{#if face}<img src={face.path} width={face.width} height={face.height} alt="" loading="lazy" />{:else}<PersonSign of="buys" />{/if}</span>
				<span class="who">
					<b>{#if word}<WordText {word} narrow {page} /><ShownIn languages={[word.fallback]} {page} />{:else}{m.places.merchants.nameless}{/if}</b>
					{#if coins.length > 0}<span class="coins">{#each coins as { id, picture, word: coin } (id)}<img src={picture.path} width={picture.width} height={picture.height} alt={coin} title={coin} loading="lazy" />{/each}</span>{/if}
				</span>
			</a>
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 6.5rem), 1fr));
		gap: 0.4rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		margin: 0;
	}
	a {
		display: block;
		height: 100%;
		overflow: hidden;
		border-radius: 0.9rem;
		text-align: center;
		text-decoration: none;
		color: var(--ink);
		background: var(--button);
	}
	/* Not the colour of what is chosen: then two would look so. */
	a:hover {
		background: color-mix(in srgb, var(--ink) 12%, var(--button));
	}
	a[aria-current] {
		background: var(--chosen);
		box-shadow: inset 0 0 0 2px var(--ink);
	}
	.face {
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		background: var(--stage);
	}
	.face img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: top;
	}
	.face :global(svg) {
		width: 2.5rem;
		height: 2.5rem;
	}
	.who {
		display: block;
		padding: 0.3rem 0.35rem 0.4rem;
		font-size: 0.8125rem;
		line-height: 1.25;
		word-break: auto-phrase;
		overflow-wrap: anywhere;
	}
	.coins {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.1rem;
		margin-block-start: 0.15rem;
	}
	.coins img {
		width: 1.25rem;
		height: 1.25rem;
		object-fit: contain;
	}
</style>
