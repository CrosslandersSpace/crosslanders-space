<script lang="ts">
	import type { Choice } from '../talk/choices.ts';
	import PlaceIcon from './PlaceIcon.svelte';

	/**
	 * What one can ask or do next, one below the other; on a phone side by side. `go`: it leads on to something else than an answer.
	 * `list`: a name for choices that stay while the answer changes, so that the reader's place in them stays too.
	 */
	let { id, label, shown = false, list, choices }: { id?: string | undefined; label: string; /** The label is a question that all have to see. */ shown?: boolean; list?: string | undefined; choices: Choice[] } = $props();
	/** Other questions under the same name are another list. */
	const key = $derived([...choices.map((c) => c.href + c.words).join()].reduce((sum, c) => (sum * 31 + c.codePointAt(0)!) >>> 0, 7).toString(36));
</script>

{#if choices.length > 0}
	{#if shown}<p>{label}</p>{/if}
	<nav {id} class="choices" aria-label={label} data-moves data-pane={list ? 'asks' : undefined} data-key={list && `${list} ${key}`}>
		<ul>
			{#each choices as { href, words, lang, small, go, now, sign, deeper } (href + words)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
				<li class={{ deeper }}><a class={{ go, sign }} {href} {lang} aria-current={now ? 'page' : undefined}>{#if sign}<PlaceIcon id={sign} />{/if}{words}{#if small}<small>{small}</small>{/if}</a></li>
			{/each}
		</ul>
	</nav>
{/if}

<style>
	.choices {
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
	}
	p {
		font-weight: 700;
		display: table;
		margin: 0;
		padding: 0.1rem 1rem;
		border-radius: 1rem;
		color: var(--ink);
		background: var(--veil);
	}
	ul {
		display: grid;
		gap: 0.5rem;
		margin: 0;
		/* The edge below a button belongs to it, and the mark of the keyboard around it. */
		padding: 3px 3px 0.25rem;
		list-style-type: '';
	}
	li {
		margin: 0;
	}
	a {
		display: grid;
		align-content: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding: 0.35rem 1.1rem;
		border-radius: 1.5rem;
		font-weight: 700;
		line-height: 1.3;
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
	/* It belongs to the one above. */
	.deeper {
		margin-inline-start: 1.25rem;
	}
	/* More follows below the lower edge. */
	.choices:global([data-more])::after {
		content: '\25BC' / '';
		position: sticky;
		bottom: 0;
		display: block;
		width: 2.75rem;
		margin: -1.35rem 0 0 auto;
		border-radius: 1rem;
		font-size: 0.75rem;
		line-height: 1.35rem;
		text-align: center;
		pointer-events: none;
		color: var(--on-dark);
		background: var(--go);
	}
	/* A place: what it looks like is seen before its name is read. */
	ul:has(.sign) {
		grid-template-columns: repeat(auto-fill, minmax(6.25rem, 1fr));
	}
	.sign {
		align-content: start;
		justify-items: center;
		gap: 0.2rem;
		height: 100%;
		padding: 0.5rem 0.25rem;
		font-size: 0.9375rem;
		line-height: 1.25;
		text-align: center;
		word-break: auto-phrase;
		overflow-wrap: anywhere;
	}
	.sign :global(svg) {
		width: 2rem;
		fill: var(--go);
	}
	@media (max-width: 52rem) {
		ul:not(:has(.sign)) {
			display: flex;
			flex-wrap: wrap;
		}
		a {
			padding-inline: 0.75rem;
			font-size: 0.9375rem;
		}
		.deeper {
			flex: 1 0 calc(100% - 1.25rem);
		}
		/* Four in a row. */
		ul:has(.sign) {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
		.sign {
			padding-inline: 0.1rem;
			font-size: 0.8125rem;
		}
		/* There a name would not fit into a quarter. */
		@media (max-width: 22rem) {
			ul:has(.sign) {
				grid-template-columns: repeat(auto-fill, minmax(min(5.5rem, 100%), 1fr));
			}
		}
	}
	@media (max-height: 26rem) {
		.choices {
			overflow: visible;
		}
	}
	small {
		font-weight: 400;
	}
	:is(.go, [aria-current]) small {
		color: inherit;
	}
</style>
