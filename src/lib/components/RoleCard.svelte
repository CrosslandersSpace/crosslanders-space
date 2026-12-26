<script lang="ts">
	import type { WebGuildRole } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import GameText from './GameText.svelte';
	import RecordText from './RecordText.svelte';

	let { role, page }: { role: WebGuildRole; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const named = $derived(role.role.value);
</script>

<section class="card">
	<h3><GameText word={page.wordOf(role)} {page} /></h3>
	<ClaimState block claim={role.role} {page} />
	<RecordText of={role} field="description" named={named?.description ?? false} {page} />
	{#if named?.permissions}
		<p class="part">{m.rolePermissions}</p>
		<RecordText of={role} field="permissions" {page} />
	{/if}
</section>
