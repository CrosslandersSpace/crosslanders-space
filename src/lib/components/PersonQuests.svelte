<script lang="ts">
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import type { PersonQuest } from '../server/read-model/person.ts';
	import PersonRewards from './PersonRewards.svelte';
	import PersonSign from './PersonSign.svelte';
	import TargetLink from './TargetLink.svelte';

	/** Quests by name, each with what finishing it gives. */
	let { quests, small, page }: { quests: PersonQuest[]; small: Record<string, Picture>; page: PageContext } = $props();
	const m = $derived(page.m.person);
</script>

<ul>
	{#each quests as { ref, friend, rewards } (ref.id)}
		<li>
			<span class="name">{#if friend}<span class="friend"><PersonSign of="friend" /><span class="raw">{m.friendQuest}: </span></span>{/if}<TargetLink target={{ state: 'resolved', ref }} {page} /></span>
			{#if rewards.length > 0}<span class="rewards"><span class="raw">{m.finished}: </span>{#each rewards as slots, i (i)}<PersonRewards {slots} {small} {page} />{/each}</span>{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		display: grid;
		width: 100%;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.75rem;
		min-width: 0;
		margin: 0;
	}
	.name {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 0.3rem;
	}
	.name > :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		overflow-wrap: anywhere;
		font-weight: 700;
		line-height: 1.3;
	}
	.friend {
		display: inline-flex;
	}
	.rewards {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 0.3rem;
	}
	/* The name of a picture at the right edge goes to the left, where there is room. */
	@media (min-width: 52.01rem) {
		.rewards :global(.mention .name) {
			inset-inline: auto 0;
		}
	}
	/* On a narrow one it lies over its row, which is as wide as there is room. */
	@media (max-width: 52rem) {
		.rewards {
			position: relative;
		}
		.rewards :global(.mention.pictured) {
			position: static;
		}
		.rewards :global(.mention.pictured .name) {
			inset-inline: 0 auto;
			max-width: 100%;
		}
	}
</style>
