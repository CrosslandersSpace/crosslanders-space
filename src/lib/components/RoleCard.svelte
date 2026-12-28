<script lang="ts">
	import { roleAnchor } from '../contracts/links.ts';
	import type { Sureness } from '../claims.ts';
	import { ROLE_LIMITS, type WebGuildRole } from '../contracts/systems.ts';
	import { SEEN } from '../contracts/seen.ts';
	import type { PageContext } from '../page-context.ts';
	import { roleArgs } from '../gaps.ts';
	import { seenOf } from '../seen.ts';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';
	import RecordText from './RecordText.svelte';
	import SeenAnswers from './SeenAnswers.svelte';
	import TargetLink from './TargetLink.svelte';

	/** `said`: what the list has explained above its cards. */
	let { role, said = [], page }: { role: WebGuildRole; said?: Sureness[]; page: PageContext } = $props();
	const m = $derived(page.m.systems);
	const named = $derived(role.role.value);
	const args = $derived(roleArgs(role));
</script>

<section class="card">
	<h3 id={roleAnchor(role.id)}><GameText word={page.wordOf(role)} {page} /></h3>
	<ClaimState block claim={role.role} {page} />
	<RecordText of={role} field="description" named={named?.description ?? false} {args} {page} />
	{#if named?.permissions}
		<p class="part">{m.rolePermissions}</p>
		<RecordText of={role} field="permissions" {args} {page} />
	{/if}
	{#if role.limits}
		<p class="part">{m.roleLimits}</p>
		<ul>{#each ROLE_LIMITS as limit (limit)}<li>{m.roleLimit[limit]}: <Digits text={String(role.limits[limit])} {page} /></li>{/each}</ul>
	{:else if role.limits === null}<p class="unknown">{m.roleLimitsNotRead}</p>{/if}
	<SeenAnswers facts={seenOf(role, SEEN.guild_role)} {page} />
	{#if role.items}
		<p class="part">{page.m.recorded.roleItems}</p>
		<ul class="links">{#each role.items.value?.items ?? [] as target, i (i)}<li><TargetLink {target} {page} /></li>{/each}</ul>
		<ClaimState block claim={role.items} {said} {page} />
	{:else if role.items === null}<p class="unknown">{page.m.nothingAbout(page.m.recorded.roleItems)}</p>{/if}
</section>
