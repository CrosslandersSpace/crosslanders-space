<script lang="ts">
	import { ACTIVITY_PARTS, type Activity, type ActivityPart, type FactText } from '../contracts/recorded.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';

	/** What a tournament or a tutorial says about an activity: where on this page it stands. `messages`: how many texts there are. */
	let { activity, messages = 0, page }: { activity: Activity; messages?: number; page: PageContext } = $props();
	const m = $derived(page.m.recorded);
	const parts = $derived(ACTIVITY_PARTS.flatMap((key) => (activity[key] ? [{ key, claim: activity[key] }] : [])));
	const stated = $derived(parts.filter((p) => p.claim.state !== 'not_observed'));
	const silent = $derived(parts.filter((p) => p.claim.state === 'not_observed').map((p) => m.activityPart[p.key]));
	const placeOf = (text: FactText) =>
		'field' in text ? m.inDescription : 'message' in text ? (messages > 1 ? m.inMessage(text.message + 1) : m.inTexts) : m.hiddenText;
	const placesOf = (value: NonNullable<ActivityPart['value']>) => [
		...(value.basis ? [m.seeAbove(page.m.guidance[value.basis])] : []),
		...new Set(value.texts.map(placeOf))
	];
</script>

<h2>{m.activity}</h2>
{#if stated.length > 0}
	<p class="note">{m.activityNote}</p>
	<ul>
		{#each stated as { key, claim } (key)}
			<li>
				{m.activityPart[key]}: {claim.value ? placesOf(claim.value).join(page.m.search.between) : ''}
				<ClaimState {claim} {page} />
				{#if claim.value?.numbers}{m.numbers}{/if}
				{#if claim.value && claim.value.pause.length > 0}
					<p>{m.pause}: {[...new Set(claim.value.pause.map(placeOf))].join(page.m.search.between)}</p>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
{#if silent.length > 0}<p class="unknown">{page.m.systems.silent(silent.join(page.m.search.between))}</p>{/if}
