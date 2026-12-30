<script lang="ts">
	// The bundler makes one finished file of it, as it does for a worker. It runs in the page.
	import url from '../../client/records.ts?worker&url';
	import type { Locale } from '../contracts/locales.ts';

	let { locale }: { locale: Locale } = $props();
	/** One small file for each language, so that nobody loads the words of the others. */
	const WORDS = import.meta.glob<string>('../../client/words/words-*.ts', { query: '?worker&url', import: 'default', eager: true });
	const words = $derived(WORDS[`../../client/words/words-${locale}.ts`]);
</script>

<!-- What it says comes first. src/lib/server/headers.ts names the pages that may load it. -->
<svelte:head><script type="module" src={words}></script><script type="module" src={url}></script></svelte:head>

<!-- The signs of the reader's own marks, on whatever picture they stand. -->
<style>
	:global {
		.own .signs {
			display: flex;
			gap: 0.15rem;
		}
		.signs:empty {
			display: none;
		}
		li:has(> .own > .signs) {
			position: relative;
		}
		li:has(> img, > .kind-icon, > .mention) > .own > .signs {
			position: absolute;
			inset: 0.15rem 0.15rem auto auto;
			pointer-events: none;
		}
		.signs > .sign {
			display: grid;
			place-items: center;
			width: 1.35rem;
			height: 1.35rem;
			border-radius: 50%;
			color: var(--on-dark);
			background: var(--go);
		}
		.signs > .sign svg {
			width: 0.95rem;
			fill: currentColor;
		}
		/* Crossed out, so that a no does not hang on the colour alone. */
		.signs > .sign[data-noted='no'] {
			color: var(--ink);
			background: linear-gradient(135deg, var(--paper) 46%, var(--ink) 46% 54%, var(--paper) 54%);
			box-shadow: inset 0 0 0 1px var(--ink);
		}
	}
</style>
