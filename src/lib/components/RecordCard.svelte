<script lang="ts">
	import type { WebRecipe } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import RecipeOptions from './RecipeOptions.svelte';
	import TargetLink from './TargetLink.svelte';

	let { record, page }: { record: WebRecipe; page: PageContext } = $props();
</script>

<section class="card">
	<h2><TargetLink target={{ state: 'resolved', ref: { type: 'recipe', id: record.id } }} {page} /></h2>
	<RecipeOptions recipe={record} level={3} {page} />
</section>
