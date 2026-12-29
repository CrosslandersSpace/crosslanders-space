<script lang="ts">
	import { wayBack, type Back } from '../back.ts';
	import type { View } from '../contracts/views.ts';
	import type { PageContext } from '../page-context.ts';

	/** The way to the list: see `wayBack`. */
	let { from, view, page }: { from: Back | null; view: View; page: Pick<PageContext, 'm' | 'locale'> } = $props();
	const { href, words } = $derived(wayBack(from, view, page));
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- built by backHref -->
<p class="links"><a {href}>{words}</a></p>
