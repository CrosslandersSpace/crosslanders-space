<script lang="ts">
	import type { Unlock } from '../contracts/openings.ts';
	import type { PageContext } from '../page-context.ts';
	import FeatureFacts from './FeatureFacts.svelte';
	import FeatureName from './FeatureName.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Something that a level or a quest unlocks: a feature with what comes with it, or an item. */
	let { unlock, page }: { unlock: Unlock; page: PageContext } = $props();
</script>

{#if unlock.feature}
	<strong><FeatureName name={unlock.feature.name} {page} /></strong>
	<FeatureFacts feature={unlock.feature} {page} />
{:else}<TargetLink target={unlock} {page} />{/if}
