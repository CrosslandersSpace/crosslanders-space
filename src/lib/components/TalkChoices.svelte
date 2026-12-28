<script lang="ts">
	import type { Choice } from '../talk/choices.ts';

	/** What one can ask or do next. `go`: it leads on to something else than an answer. */
	let { id, label, shown = false, choices }: { id?: string | undefined; label: string; /** The label is a question that all have to see. */ shown?: boolean; choices: Choice[] } = $props();
</script>

{#if choices.length > 0}
	<nav {id} class="choices" aria-label={label}>
		{#if shown}<p>{label}</p>{/if}
		<ul>
			{#each choices as { href, words, lang, small, go, now } (href + words)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves the path -->
				<li><a class={{ go }} {href} {lang} aria-current={now ? 'page' : undefined}>{words}{#if small}<small>{small}</small>{/if}</a></li>
			{/each}
		</ul>
	</nav>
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
	small {
		font-weight: 400;
	}
	:is(.go, [aria-current]) small {
		color: inherit;
	}
</style>
