<script lang="ts">
	import type { DyePlace } from '../contracts/assets.ts';
	import { entityPath } from '../contracts/links.ts';
	import type { Locale } from '../contracts/locales.ts';
	import type { Messages } from '../messages.ts';

	/** Each dye with its colour and its name. The script lets a press colour the model that stands beside it, and shows what the dye costs. */
	let { places, locale, m }: { places: { place: DyePlace; dyes: { id: string; name: string; colour: string | null }[] }[]; locale: Locale; m: Messages } = $props();
	const t = $derived(m.models);
	const wordOf = (place: DyePlace) => (place === 'item' || place === 'accent' ? t.place(place) : t.place('part-0').replace('0', place.slice(5)));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- built by entityPath -->
<div class="dyes" data-dye-tiles>
	<input type="search" data-dye-find aria-label={m.screen.dyeFind} placeholder={m.screen.dyeFind} autocomplete="off" hidden />
	{#each places as { place, dyes } (place)}
		<section data-dye-place={place} aria-label={wordOf(place)}>
			{#if places.length > 1}<h3>{wordOf(place)}</h3>{/if}
			<ul>
				<li><button type="button" data-dye="" aria-pressed="true" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" /></svg>{t.original}</button></li>
				{#each dyes as { id, name, colour } (id)}
					<li>
						<a href={entityPath({ type: 'item', id }, locale)} data-dye={id} data-card-of="/{locale}/card/{id}">
							<svg viewBox="0 0 24 24" aria-hidden="true">{#if colour}<circle cx="12" cy="12" r="11" fill={colour} />{:else}<path d="M12 1a11 11 0 0 1 0 22z" /><circle class="open" cx="12" cy="12" r="10.500" />{/if}</svg>{name}
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
	<p data-dye-none={m.screen.dyeNone} role="status"></p>
</div>

<style>
	.dyes {
		padding: 0.5rem 1rem 1rem;
		text-align: start;
	}
	[hidden] {
		display: none;
	}
	input {
		width: 100%;
		min-height: 2.75rem;
		margin: 0;
		padding-inline: 1rem;
		border: 1px solid var(--control);
		border-radius: 1.4rem;
		font: inherit;
		color: var(--ink);
		background: var(--paper);
	}
	h3 {
		margin: 0.6rem 0 0.2rem;
		font-size: 0.875rem;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
		gap: 0.3rem;
		margin: 0.4rem 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		margin: 0;
	}
	a,
	button {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		height: 100%;
		min-height: 2.75rem;
		margin: 0;
		padding: 0.25rem 0.6rem 0.25rem 0.4rem;
		border: 0;
		border-radius: 1.4rem;
		font: inherit;
		font-size: 0.8125rem;
		line-height: 1.25;
		text-align: start;
		text-decoration: none;
		word-break: auto-phrase;
		color: var(--ink);
		background: var(--button);
		cursor: pointer;
	}
	:is(a, button):hover,
	:is(a, button):global([aria-pressed='true']) {
		background: var(--chosen);
	}
	:is(a, button):global([aria-pressed='true']) {
		box-shadow: inset 0 0 0 2px var(--ink);
	}
	svg {
		flex: none;
		width: 1.8rem;
		height: 1.8rem;
		stroke: var(--ink);
		stroke-width: 1;
		fill: var(--quiet);
	}
	.open {
		fill: none;
	}
</style>
