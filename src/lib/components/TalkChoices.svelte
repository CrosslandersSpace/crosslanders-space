<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Choice } from '../talk/choices.ts';
	import PlaceIcon from './PlaceIcon.svelte';

	/** What one can ask or do next. `go`: it leads on to something else than an answer. `end`: what stands at the end of the row. */
	let { id, label, shown = false, choices, end }: { id?: string | undefined; label: string; /** The label is a question that all have to see. */ shown?: boolean; choices: Choice[]; end?: Snippet } = $props();
</script>

{#if choices.length > 0}
	<nav {id} class="choices" aria-label={label}>
		{#if shown}<p>{label}</p>{/if}
		<ul>
			{#each choices as { href, words, lang, small, go, now, sign } (href + words)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
				<li><a class={{ go, sign }} {href} {lang} aria-current={now ? 'page' : undefined}>{#if sign}<PlaceIcon id={sign} />{/if}{words}{#if small}<small>{small}</small>{/if}</a></li>
			{/each}
			{#if end}<li>{@render end()}</li>{/if}
		</ul>
	</nav>
{:else if end}
	<div {id} class="choices end">{@render end()}</div>
{/if}

<style>
	.choices {
		width: 100%;
		max-height: 11rem;
		overflow-y: auto;
		scrollbar-width: thin;
	}
	p {
		font-weight: 700;
		display: table;
		margin: 0 auto 0.4rem;
		padding: 0.1rem 1rem;
		border-radius: 1rem;
		color: var(--ink);
		background: var(--veil);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
		margin: 0;
		/* The edge below a button belongs to it. */
		padding: 0 0 0.25rem;
		list-style-type: '';
	}
	li {
		margin: 0;
	}
	/* The sheet opens above it, so it keeps its place at the lower edge. */
	li:has(> :global([data-about])) {
		align-self: end;
	}
	a {
		display: grid;
		align-content: center;
		justify-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0.35rem 1.1rem;
		border-radius: 1.5rem;
		font-weight: 700;
		line-height: 1.3;
		text-align: center;
		text-decoration: none;
		color: var(--ink);
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow);
	}
	a:hover {
		background: var(--chosen);
	}
	a[aria-current] {
		color: var(--on-dark);
		background: var(--ink);
	}
	.go {
		color: var(--on-dark);
		background: var(--go);
	}
	.go:hover {
		color: var(--ink);
	}
	/* A place: what it looks like is seen before its name is read. */
	.sign {
		align-content: start;
		gap: 0.2rem;
		width: 6.75rem;
		height: 100%;
		padding: 0.5rem 0.25rem;
		font-size: 0.9375rem;
		line-height: 1.25;
		word-break: auto-phrase;
	}
	.sign :global(svg) {
		width: 2rem;
		fill: var(--go);
	}
	.end {
		display: grid;
		justify-items: center;
		padding-block-end: 0.25rem;
	}
	@media (max-width: 52rem) {
		.choices {
			max-height: 13rem;
		}
		a {
			padding-inline: 0.75rem;
			font-size: 0.9375rem;
		}
		/* Four in a row. */
		li:has(> .sign) {
			flex: 0 0 calc(25% - 0.375rem);
		}
		.sign {
			width: 100%;
			padding-inline: 0.1rem;
			font-size: 0.8125rem;
			overflow-wrap: normal;
		}
		@media (max-width: 22rem) {
			.sign {
				font-size: 0.75rem;
			}
		}
	}
	small {
		font-weight: 400;
	}
	:is(.go, [aria-current]) small {
		color: inherit;
	}
</style>
