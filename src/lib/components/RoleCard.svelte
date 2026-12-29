<script lang="ts">
	import { roleAnchor } from '../contracts/links.ts';
	import type { Sureness } from '../claims.ts';
	import { ROLE_LIMITS, type WebGuildRole } from '../contracts/systems.ts';
	import { SEEN } from '../contracts/seen.ts';
	import type { PageContext } from '../page-context.ts';
	import { roleArgs, shownTemplate, withoutRoleLines } from '../gaps.ts';
	import { pictures } from '../pictured.ts';
	import { seenOf } from '../seen.ts';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import Mention from './Mention.svelte';
	import RecordText from './RecordText.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import TemplateText from './TemplateText.svelte';

	/** `said`: what the list has explained above its cards. */
	let { role, said = [], page }: { role: WebGuildRole; said?: Sureness[]; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const named = $derived(role.role.value);
	const pictureOf = pictures();
	const args = $derived(roleArgs(role));
	const filled = $derived(shownTemplate(page, role, 'description', null, args));
	const text = $derived(filled && withoutRoleLines(filled, role.limits !== null && role.limits !== undefined));
	const SIGNS = {
		proposals: 'M9 21h6v-2H9zm3-19a7 7 0 0 0-4 12.700V17h8v-2.300A7 7 0 0 0 12 2z',
		stashes: 'M3 4h18v5H3zm1.500 6.500h15V20h-15zM9 12.500v2h6v-2z',
		storageDeletes: 'M9 3h6l1 2h4v2H4V5h4zM5.500 8.500h13L17.500 21h-11z'
	};
</script>

<section class="card">
	<h3 id={roleAnchor(role.id)}><GameText word={page.wordOf(role)} {page} /></h3>
	<ClaimState block claim={role.role} {page} />
	{#if text}{#if text.parts.length > 0}<TemplateText template={text} {page} />{/if}{:else}<RecordText of={role} field="description" named={named?.description ?? false} {args} {page} />{/if}
	{#if named?.permissions}
		<p class="part">{m.rolePermissions}</p>
		<RecordText of={role} field="permissions" {args} {page} />
	{/if}
	{#if role.limits}
		<p class="part">{m.roleLimits}</p>
		<ul class="limits">{#each ROLE_LIMITS as limit (limit)}<li><svg viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[limit]} /></svg>{m.roleLimit[limit]} <b><Digits text={String(role.limits[limit])} {page} /></b></li>{/each}</ul>
	{:else if role.limits === null}<p class="unknown">{m.roleLimitsNotRead}</p>{/if}
	<SeenAnswers facts={seenOf(role, SEEN.guild_role)} {page} />
	{#if role.items}
		<p class="part">{page.m.recorded.roleItems}</p>
		<p class="things">{#each role.items.value?.items ?? [] as target, i (i)}<Mention {target} picture={pictureOf(target)} {page} />{/each}</p>
		<ClaimState block claim={role.items} {said} {page} />
	{:else if role.items === null}<p class="unknown">{page.m.nothingAbout(page.m.recorded.roleItems)}</p>{/if}
</section>

<style>
	.limits {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin: 0.25rem 0 0.5rem;
		padding: 0;
		list-style-type: '';
	}
	.limits svg {
		width: 1.5rem;
		height: 1.5rem;
		fill: currentColor;
	}
	.limits b {
		font-size: 1.15rem;
	}
	.limits li {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		margin: 0;
		padding: 0.3rem 0.9rem;
		border-radius: 1rem;
		background: var(--button);
	}
	.things {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		position: relative;
	}
	/* The name stands above the row from its beginning. */
	.things > :global(a) {
		position: static;
	}
</style>
