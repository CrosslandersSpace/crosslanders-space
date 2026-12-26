<script lang="ts">
	import type { WebGuildRole } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import GameText from './GameText.svelte';
	import TemplateText from './TemplateText.svelte';

	let { role, page }: { role: WebGuildRole; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const parts = $derived(
		(
			[
				['description', m.roleDescription],
				['permissions', m.rolePermissions]
			] as const
		).map(([field, title]) => ({
			title,
			text: page.textOf(role, field),
			template: page.templateOf(role, field),
			/** The game files name a text, but there is none that can be shown. */
			named: role.role.value?.[field] ?? false
		}))
	);
</script>

<section class="card">
	<h3><GameText word={page.wordOf(role)} {page} /></h3>
	<ClaimState block claim={role.role} {page} />
	{#each parts as part (part.title)}
		<h4>{part.title}</h4>
		<!-- A finished text in the language of the reader, or failing that whichever exists. -->
		{#if part.text && (!part.text.fallback || !part.template)}
			<p><GameText word={part.text} {page} /></p>
		{:else if part.template}
			<TemplateText template={part.template} {page} />
		{:else}
			<p class="unknown">{part.named ? page.m.unknown : page.m.gap.not_given}</p>
		{/if}
	{/each}
</section>
