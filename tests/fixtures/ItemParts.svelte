<script lang="ts">
	import GamePane from '../../src/lib/components/GamePane.svelte';
	import GameScreen from '../../src/lib/components/GameScreen.svelte';
	import ItemTabs from '../../src/lib/components/ItemTabs.svelte';
	import ItemTop from '../../src/lib/components/ItemTop.svelte';
	import { itemFacts } from '../../src/lib/item-facts.ts';
	import type { PageContext } from '../../src/lib/page-context.ts';
	import type { ItemPage } from '../../src/lib/server/read-model/read.ts';

	/** All that the screen of an item says about it, without the list and the thing itself. */
	let { entity, page }: { entity: ItemPage; page: PageContext } = $props();
	const facts = $derived(itemFacts(entity, page));
</script>

{#snippet title()}<h1>-</h1>{/snippet}
<GameScreen form="menu">
	<GamePane name="facts" key="1" label="-">
		<ItemTop item={entity} {title} {facts} {page} />
		<ItemTabs item={entity} {facts} here="/en/items/1" dialogues={[]} {page} />
	</GamePane>
</GameScreen>
