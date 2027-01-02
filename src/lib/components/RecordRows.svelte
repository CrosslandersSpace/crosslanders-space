<script lang="ts">
	import type { PageContext } from '../page-context.ts';

	/** Places for a list in pages: see `src/client/paged.ts`. `part`: its name for the script. `label`: the ID of its heading. */
	let { part, label, tiles = false, page }: { part: string; label: string; /** They have pictures. */ tiles?: boolean; page: PageContext } = $props();
	const t = $derived(page.m.records.overview);
</script>

<div role="group" data-part={part} aria-labelledby={label}>
	<p data-part="found" role="status" tabindex="-1"></p>
	<ul class="results" data-look={tiles ? 'tiles' : undefined} data-part="rows"></ul>
	<div class="search" data-part="pages" hidden>
		<button type="button" data-part="before">{t.before}</button>
		<span data-part="number"></span>
		<button type="button" data-part="next">{t.next}</button>
	</div>
</div>
